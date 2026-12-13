import * as THREE from 'three';
import type { AudioManager } from '../audio';
import type { PlayerCollisionContext } from './playerController';
import type { KitchenRoomResult } from '../kitchenBuilder';
import type { Act1RoomResult, AABB2D } from '../roomBuilder';
import {
  disposeLivingRoomCctvVideo,
  playLivingRoomCctvVideo,
  setLivingRoomCctvPaused,
} from '../rooms/livingRoomBuilder';
import type { GamePhase, Language } from '../types';
import type { ZoneManager } from '../zoneManager';
import type { InventorySystem } from './inventorySystem';
import { playVoiceCue } from './voiceDialogueManager';

export type NonEuclideanStage =
  | 'idle'
  | 'portal_open'
  | 'tease'
  | 'fading_to_cctv'
  | 'playing_cctv'
  | 'shutting_off'
  | 'completed';

export interface NonEuclideanContext {
  scene: THREE.Scene;
  camera: THREE.Camera;
  room: Act1RoomResult;
  kitchen: KitchenRoomResult;
  zoneManager: ZoneManager;
  audio: AudioManager;
  inventorySystem: InventorySystem;
  playerPos: THREE.Vector3;
  maxAnisotropy: number;
  getLanguage: () => Language;
  getAudioOptions: () => { sfxVolume: number; muted: boolean };
  onPortalOpened: () => void;
  onBehindDoorLocked: () => void;
  onCctvDoorSoundCue?: (doorAnchor: THREE.Object3D | null) => void;
  onTvJumpscareStart?: () => void;
  onTvJumpscareUpdate?: (elapsed: number, dt: number) => void;
  onTvJumpscareEnd?: () => void;
  onSequenceCompleted: () => void;
}

const _camDir = new THREE.Vector3();
const _toDoor = new THREE.Vector3();
const _toTv = new THREE.Vector3();
const _tvWorldPos = new THREE.Vector3();
const _doorWorldPos = new THREE.Vector3();

// Offset aligning Living Room doorway (0, 0.35, -6.0) seamlessly onto Kitchen doorway (4.4, 0.35, -12.58)
const PORTAL_SHIFT_X = 4.4;
const PORTAL_SHIFT_Z = -6.58;
const PORTAL_DOOR_Z = -12.58;

const CRT_TRIGGER_RADIUS_M = 2.5;
const THEME_TV_DUCK_FADE_SEC = 0.4;
const THEME_TV_RESTORE_FADE_SEC = 0.55;

/**
 * Self-contained controller for the post-Kitchen Non-Euclidean Living Room transition,
 * melancholic theme playback, TV static -> /video/old_man_cctv.mp4 sequence, and door unlock.
 */
export class NonEuclideanLivingRoomController {
  private ctx: NonEuclideanContext;
  private stage: NonEuclideanStage = 'idle';
  private cctvElapsed = 0;
  private kitchenSurgeFinished = false;
  private kitchenDoorSlammedOnSurge = false;
  private illusionThemeStarted = false;
  private behindDoorLocked = false;
  private cctvStarted = false;
  private cctvDoorUnlockFired = false;
  private paintingsSolved = false;
  private tvDoorSoundFired = false;
  private tvScarePhase:
    | 'waiting_door_sound'
    | 'waiting_look_away'
    | 'waiting_look_back'
    | 'silhouette_stare'
    | 'scare_active'
    | 'done' = 'waiting_door_sound';
  private tvScareTimer = 0;
  private confusionTimer = -1;
  private staticFadeOutTimer = -1;
  private heartConditionMode = false;
  private shiftedColliders: AABB2D[] = [];

  public setHeartConditionMode(enabled: boolean): void {
    this.heartConditionMode = enabled;
  }

  // Detached Kitchen Door Group (kept visible while Hallway zone is culled during portal_open)
  private kitchenDoorGroup: THREE.Object3D | null = null;
  private kitchenDoorOriginalParent: THREE.Object3D | null = null;

  // Living Room Exit Door handles (allows cleanly keeping door open after CCTV even if Act 1 slammed)
  private livingDoorGroup: THREE.Object3D | null = null;
  private livingDoorHingePivot: THREE.Object3D | null = null;
  private livingDoorProxy: THREE.Object3D | null = null;
  private livingDoorJambs: THREE.Object3D[] = [];
  private livingDoorAngle = 0;

  // Track any Living Room lights/targets parented outside livingRoomGroup so portal shift moves them too
  private shiftedExternalObjects: Array<{ obj: THREE.Object3D; origPos: THREE.Vector3 }> = [];

  constructor(ctx: NonEuclideanContext) {
    this.ctx = ctx;
    this.shiftedColliders = this.ctx.room.colliders.map((b) => ({
      minX: b.minX + PORTAL_SHIFT_X,
      maxX: b.maxX + PORTAL_SHIFT_X,
      minZ: b.minZ + PORTAL_SHIFT_Z,
      maxZ: b.maxZ + PORTAL_SHIFT_Z,
    }));
  }

  public getStage(): NonEuclideanStage {
    return this.stage;
  }

  public isActive(): boolean {
    return this.stage !== 'idle' && this.stage !== 'completed';
  }

  public isPortalOpen(): boolean {
    return this.stage === 'portal_open';
  }

  public isInsideNonEuclideanLivingRoom(): boolean {
    if (this.stage === 'portal_open') {
      return this.ctx.playerPos.z > PORTAL_DOOR_Z;
    }
    return (
      this.stage === 'tease' ||
      this.stage === 'fading_to_cctv' ||
      this.stage === 'playing_cctv' ||
      this.stage === 'shutting_off'
    );
  }

  public isLivingRoomDoorLocked(): boolean {
    return (
      this.behindDoorLocked &&
      this.stage !== 'completed'
    );
  }

  public isCompleted(): boolean {
    return this.stage === 'completed';
  }

  public hasCompletedTvSequence(): boolean {
    return (
      this.tvScarePhase === 'done' ||
      this.stage === 'shutting_off' ||
      this.stage === 'completed'
    );
  }

  public notifyPaintingsPuzzleSolved(): void {
    this.paintingsSolved = true;
    if (this.stage === 'completed') return;
    if (
      (this.stage === 'shutting_off' || this.tvScarePhase === 'done') &&
      this.behindDoorLocked
    ) {
      if (!this.cctvDoorUnlockFired) {
        this.cctvDoorUnlockFired = true;
        this.unlockHallwayDoorKeepingCctv();
      }
    }
  }

  private lastCctvPausedState: boolean | null = null;

  private syncCctvPaused(paused: boolean): void {
    if (this.lastCctvPausedState === paused) return;
    this.lastCctvPausedState = paused;
    setLivingRoomCctvPaused(this.ctx.room.livingRoomGroup, paused);
  }

  public restoreCompletedState(): void {
    this.stage = 'completed';
    this.lastCctvPausedState = null;
    this.kitchenSurgeFinished = true;
    this.kitchenDoorSlammedOnSurge = true;
    this.behindDoorLocked = false;
    this.cctvStarted = true;
    this.cctvDoorUnlockFired = true;
    this.paintingsSolved = true;
    this.tvDoorSoundFired = true;
    this.tvScarePhase = 'done';
    this.ctx.onTvJumpscareEnd?.();
    this.ctx.room.showTvShadowSilhouette(false);
    this.ctx.room.setCctvHoldStaticAfterEnd(false);
    this.ctx.audio.setLivingIllusionThemeDucked(false, 0.2);
    void this.ctx.audio.fadeOutLivingIllusionTheme(0.2);
    this.ctx.audio.setNonEuclideanLivingRoomActive(false);
  }

  public notifyCctvDoorSoundCue(): void {
    if (this.stage !== 'playing_cctv' || this.tvDoorSoundFired) return;
    this.tvDoorSoundFired = true;

    if (!this.behindDoorLocked) {
      this.checkBehindDoorTurnLock(0.35);
    }

    const doorAnchor = this.behindDoorLocked
      ? this.ctx.room.hallwayDoorAudioAnchor
      : (this.kitchenDoorGroup ?? this.ctx.room.hallwayDoorAudioAnchor);

    this.ctx.onCctvDoorSoundCue?.(doorAnchor);

    if (this.tvScarePhase === 'waiting_door_sound') {
      this.tvScarePhase = 'waiting_look_away';
      this.tvScareTimer = 0;
    }
  }

  public canTriggerFromKitchenExit(): boolean {
    if (this.stage !== 'idle') return false;
    const sinkState = this.ctx.kitchen.sinkPuzzle.state;
    return (
      this.ctx.inventorySystem.hasStairwellKey() &&
      sinkState.stairwellKeyTaken &&
      (this.kitchenSurgeFinished ||
        this.kitchenDoorSlammedOnSurge ||
        !sinkState.climaxSurgeActive ||
        !this.ctx.room.isKitchenDoorOpen())
    );
  }

  public getGroundHeightAt(z: number): number {
    if (this.stage === 'portal_open') {
      if (z <= PORTAL_DOOR_Z) {
        return this.ctx.room.groundHeightAt(-6.0);
      }
      return this.ctx.room.groundHeightAt(z - PORTAL_SHIFT_Z);
    }
    return this.ctx.room.groundHeightAt(z);
  }

  public adjustCollisionContext(ctx: PlayerCollisionContext): PlayerCollisionContext {
    if (this.stage !== 'portal_open') return ctx;
    return {
      ...ctx,
      roomColliders: this.shiftedColliders,
      exitDoorOpen: true,
      kitchenDoorOpen: true,
    };
  }

  /**
   * Monitors the Kitchen cabinet surge so the Kitchen exit door closes at the surge climax
   * (or if the player approaches the doorway), ensuring opening the door reveals the Living Room sightline.
   */
  public monitorKitchenExit(phase: GamePhase, inKitchen: boolean): void {
    if (this.stage !== 'idle' || phase !== 'playing') return;

    const sinkState = this.ctx.kitchen.sinkPuzzle.state;
    if (!sinkState.stairwellKeyTaken) return;

    if (!sinkState.climaxSurgeActive) {
      this.kitchenSurgeFinished = true;
    }

    if (
      inKitchen &&
      !this.kitchenDoorSlammedOnSurge &&
      this.ctx.room.isKitchenDoorOpen() &&
      (!sinkState.climaxSurgeActive ||
        sinkState.climaxSurgeElapsed >= 2.3 ||
        this.ctx.playerPos.z >= -12.95)
    ) {
      this.kitchenDoorSlammedOnSurge = true;
      this.ctx.room.toggleKitchenDoor();
      if (this.heartConditionMode) {
        this.ctx.audio.playDoorAjarCreak();
      } else {
        this.ctx.audio.playDoorSlamLock(4.4, 1.55, -12.58);
      }
    }
  }

  /**
   * Opens the Kitchen exit door seamlessly onto the Living Room (aligned doorway-to-doorway),
   * letting the player look straight in and walk through on their own feet with zero teleport.
   */
  public openSeamlessPortalFromKitchen(): void {
    if (this.stage !== 'idle') return;

    this.stage = 'portal_open';
    this.cctvElapsed = 0;
    this.kitchenSurgeFinished = true;
    this.illusionThemeStarted = false;
    this.behindDoorLocked = false;
    this.cctvStarted = false;
    this.cctvDoorUnlockFired = false;
    this.paintingsSolved = false;
    this.tvDoorSoundFired = false;
    this.tvScarePhase = 'waiting_door_sound';
    this.tvScareTimer = 0;
    this.confusionTimer = -1;
    this.staticFadeOutTimer = -1;

    const { room, zoneManager, audio, scene } = this.ctx;

    this.resolveDoorHandles();

    // 1. Suppress normal Act 1 / Hallway / Study ambient tracks
    audio.setNonEuclideanLivingRoomActive(true);

    // 2. Detach ONLY the Kitchen Door child object (never hallwayGroup itself!) onto scene
    //    so the swinging door stays visible while the rest of the Hallway zone is culled
    if (
      this.kitchenDoorGroup &&
      this.kitchenDoorGroup !== room.hallwayGroup &&
      !this.kitchenDoorOriginalParent
    ) {
      this.kitchenDoorOriginalParent = this.kitchenDoorGroup.parent;
      scene.attach(this.kitchenDoorGroup);
    }

    // 3. Disable Hallway (removes hallSouthLeg2 wall & dark corridor blocking sightline),
    //    keep Kitchen active behind player, and enable Living Room shifted onto the doorway
    zoneManager.setZoneActive('hallway', false);
    room.setHallwayVisible(false);
    if (this.kitchenDoorGroup && this.kitchenDoorGroup !== room.hallwayGroup) {
      this.kitchenDoorGroup.visible = true;
    }

    room.roomGroup.visible = true;
    room.resetForNonEuclideanReturn();
    zoneManager.setZoneActive('living_room', true);
    room.setLivingRoomVisible(true);
    room.livingRoomGroup.visible = true;
    room.livingRoomGroup.position.set(PORTAL_SHIFT_X, 0, PORTAL_SHIFT_Z);
    room.livingRoomGroup.updateMatrixWorld(true);
    room.dustMaterial.uniforms.uMoonCenter.value.set(
      -2.8 + PORTAL_SHIFT_X,
      1.4,
      0.95 + PORTAL_SHIFT_Z,
    );

    // 4. Swing Kitchen Door wide open so player looks straight into the moonlit Living Room
    if (!room.isKitchenDoorOpen()) {
      room.toggleKitchenDoor();
    }
    audio.playDoorAjarCreak();

    // 5. Temporarily hide unshifted Living Room exit door/jambs while Living Room is portal-shifted
    this.setUnshiftedDoorVisible(false);

    // 6. Keep existing Living Room lighting/moonlight unchanged and active at the shifted coordinates
    room.setMenuPreviewTVGlow(false);
    room.setRoomBlackout(false);
    room.setCurtainsClosed(false);
    room.setMirrorSpotIntensity(0);
    room.setMirrorVultureOpacity(0);
    this.shiftExternalLivingLights(true);

    // 7. Keep TV showing static shader + tv_static.mp3 initially until Narrator's confusion dialogue finishes
    room.triggerTVOn();
    const tv = room.tvPosition;
    void audio.startTvStaticLoop(tv.x + PORTAL_SHIFT_X, tv.y, tv.z + PORTAL_SHIFT_Z);

    this.ctx.onPortalOpened();
  }

  public showLockedDoorFeedback(): void {
    const lang = this.ctx.getLanguage();
    this.ctx.audio.playDialClick();
    const awaitingPaintings =
      !this.paintingsSolved &&
      (this.stage === 'shutting_off' || this.tvScarePhase === 'done');
    this.ctx.audio.showSubtitle(
      lang === 'fa' ? 'درِ راهرو' : 'Hallway Door',
      awaitingPaintings
        ? lang === 'fa'
          ? 'درِ راهرو هنوز قفل است؛ چهار مدالیونِ روی تابلوهای دیوار راه خروج را بسته‌اند — به ترتیب بچرخانیدشان.'
          : 'The hallway door is still sealed — align the four medallions on the wall paintings in order.'
        : lang === 'fa'
          ? 'درِ پشت سرم محکم قفل شده است.'
          : 'The door behind me is locked tight.',
      4600,
      false,
    );
  }

  public showOpenDoorFeedback(): void {
    const lang = this.ctx.getLanguage();
    this.ctx.audio.playInspectChime();
    this.ctx.audio.showSubtitle(
      lang === 'fa' ? 'درِ راهرو' : 'Hallway Door',
      lang === 'fa'
        ? 'درِ راهرو به سمت سرسرا و راه‌پله باز است.'
        : 'The door stands open toward the main hallway and stairwell.',
      3600,
      false,
    );
  }

  public update(dt: number, elapsed: number, phase: GamePhase): void {
    // Keep Living Room exit door swung open smoothly even after completion
    if (this.stage === 'completed') {
      this.syncCctvPaused(phase !== 'playing');
      return;
    }

    if (this.stage === 'idle') return;

    // Pause/resume HTML5 <video> cleanly if game is paused or in inspection modal
    if (phase !== 'playing') {
      this.syncCctvPaused(true);
      return;
    }

    if (this.cctvStarted) {
      this.syncCctvPaused(false);
    }

    if (this.staticFadeOutTimer >= 0) {
      this.staticFadeOutTimer -= dt;
      if (this.staticFadeOutTimer <= 0) {
        this.staticFadeOutTimer = -1;
        this.ctx.audio.stopTvStaticLoop();
      }
    }

    if (!this.behindDoorLocked) {
      this.checkBehindDoorTurnLock();
    }

    if (this.stage === 'portal_open' || this.stage === 'tease') {
      const { playerPos, room } = this.ctx;
      const insideLiving = this.behindDoorLocked || playerPos.z > PORTAL_DOOR_Z;

      // Start looping /audio/living_illusion_theme.mp3 + Narrator confusion dialogue upon stepping inside
      if (insideLiving && !this.illusionThemeStarted) {
        this.illusionThemeStarted = true;
        this.confusionTimer = 0;
        this.ctx.audio.setAmbientZone('living_room', 0.4);
        void this.ctx.audio.startLivingIllusionTheme(1.1);
        void playVoiceCue('narrator_act1_kitchen_loop', { postDelayMs: 350 }).then(() => {
          if (!this.cctvStarted && (this.stage === 'portal_open' || this.stage === 'tease')) {
            this.triggerCctvVideoPlayback();
          }
        });
      }

      if (this.confusionTimer >= 0) {
        this.confusionTimer += dt;
      }

      const tv = room.tvPosition;
      const tvWorldX = tv.x + room.livingRoomGroup.position.x;
      const tvWorldZ = tv.z + room.livingRoomGroup.position.z;
      const horizDist = Math.hypot(playerPos.x - tvWorldX, playerPos.z - tvWorldZ);

      // Switch TV from static to /video/old_man_cctv.mp4 as soon as Narrator confusion dialogue finishes (or player walks close to TV)
      if (
        !this.cctvStarted &&
        this.confusionTimer >= 0.4 &&
        horizDist <= CRT_TRIGGER_RADIUS_M
      ) {
        this.triggerCctvVideoPlayback();
      }
      return;
    }

    if (this.stage === 'playing_cctv') {
      this.cctvElapsed += dt;

      // Ensure the entrance door snaps quietly into the closed Living Room exit door before 6.5s
      if (!this.behindDoorLocked && this.cctvElapsed >= 3.5) {
        this.checkBehindDoorTurnLock(0.3);
      }

      // Safety fallback in case video.currentTime stalls or is muted/blocked
      if (!this.tvDoorSoundFired && this.cctvElapsed >= 6.8) {
        this.notifyCctvDoorSoundCue();
      }

      const { camera, playerPos, room } = this.ctx;
      camera.getWorldDirection(_camDir);
      const tv = room.tvPosition;
      const lrPos = room.livingRoomGroup.position;
      _tvWorldPos.set(tv.x + lrPos.x, tv.y + lrPos.y, tv.z + lrPos.z);
      _toTv.subVectors(_tvWorldPos, playerPos).normalize();
      const dotTv = _camDir.dot(_toTv);

      _doorWorldPos.set(
        this.behindDoorLocked ? 0 : PORTAL_SHIFT_X,
        1.55,
        this.behindDoorLocked ? -6.0 : PORTAL_DOOR_Z,
      );
      _toDoor.subVectors(_doorWorldPos, playerPos).normalize();
      const dotDoor = _camDir.dot(_toDoor);

      if (this.tvScarePhase === 'waiting_look_away') {
        this.tvScareTimer += dt;
        // Player turns away from TV toward the room door (or glances away cleanly)
        if (dotTv < 0.32 || dotDoor > 0.42 || (this.tvScareTimer >= 0.7 && dotTv < 0.52)) {
          this.tvScarePhase = 'waiting_look_back';
          this.tvScareTimer = 0;
        } else if (this.tvScareTimer >= 4.2 && dotTv >= 0.42) {
          // Generous fallback if the player keeps staring directly at the TV after the door cue
          this.enterTvSilhouetteStare();
        }
        return;
      }

      if (this.tvScarePhase === 'waiting_look_back') {
        this.tvScareTimer += dt;
        if (
          (this.tvScareTimer >= 0.14 && dotTv >= 0.62) ||
          this.tvScareTimer >= 8.5
        ) {
          this.enterTvSilhouetteStare();
        }
        return;
      }

      if (this.tvScarePhase === 'silhouette_stare') {
        this.tvScareTimer += dt;
        // Let the player process the quiet shadow silhouette in static for ~1.3s before the face lunge
        if ((this.tvScareTimer >= 1.3 && dotTv >= 0.45) || this.tvScareTimer >= 1.85) {
          if (this.heartConditionMode) {
            this.finishTvSequenceCalmly();
          } else {
            this.triggerTvOldManJumpscare();
          }
        }
        return;
      }

      if (this.tvScarePhase === 'scare_active') {
        this.tvScareTimer += dt;
        this.ctx.onTvJumpscareUpdate?.(this.tvScareTimer, dt);
        if (this.tvScareTimer >= 0.55) {
          this.tvScarePhase = 'done';
          this.ctx.onTvJumpscareEnd?.();
          room.triggerTvCrtShutoff();
          if (!this.behindDoorLocked) {
            this.silentlyLockBehindDoor();
          }
          this.handleTvSequenceEnded();
        }
        return;
      }
      return;
    }
  }

  private finishTvSequenceCalmly(): void {
    const { room } = this.ctx;
    this.tvScarePhase = 'done';
    this.ctx.onTvJumpscareEnd?.();
    room.showTvShadowSilhouette(false);
    room.triggerTvCrtShutoff();
    const tv = room.tvPosition;
    const offset = room.livingRoomGroup.position;
    this.ctx.audio.playCrtClick(tv.x + offset.x, tv.y + offset.y, tv.z + offset.z);
    if (!this.behindDoorLocked) {
      this.silentlyLockBehindDoor();
    }
    this.handleTvSequenceEnded();
  }

  private handleTvSequenceEnded(): void {
    this.ctx.audio.setLivingIllusionThemeDucked(false, THEME_TV_RESTORE_FADE_SEC);
    if (this.paintingsSolved) {
      if (!this.cctvDoorUnlockFired) {
        this.cctvDoorUnlockFired = true;
        this.unlockHallwayDoorKeepingCctv();
      }
      return;
    }
    if (this.stage !== 'completed') {
      this.stage = 'shutting_off';
    }
  }

  private enterTvSilhouetteStare(): void {
    if (
      this.tvScarePhase === 'silhouette_stare' ||
      this.tvScarePhase === 'scare_active' ||
      this.tvScarePhase === 'done'
    ) {
      return;
    }
    this.tvScarePhase = 'silhouette_stare';
    this.tvScareTimer = 0;
    this.ctx.audio.stopCrtCctvHum();
    this.ctx.room.showTvShadowSilhouette(true);
  }

  private triggerTvOldManJumpscare(): void {
    if (this.tvScarePhase === 'scare_active' || this.tvScarePhase === 'done') return;
    if (this.heartConditionMode) {
      this.finishTvSequenceCalmly();
      return;
    }
    this.tvScarePhase = 'scare_active';
    this.tvScareTimer = 0;
    this.ctx.onTvJumpscareStart?.();
  }

  private checkBehindDoorTurnLock(minDotThreshold = -0.5): void {
    if (this.behindDoorLocked) return;
    const { playerPos, camera } = this.ctx;
    if (playerPos.z < -12.02) return;

    camera.getWorldDirection(_camDir);
    _camDir.y = 0;
    if (_camDir.lengthSq() > 1e-6) {
      _camDir.normalize();
      _toDoor.set(PORTAL_SHIFT_X - playerPos.x, 0, PORTAL_DOOR_Z - playerPos.z);
      if (_toDoor.lengthSq() > 1e-6) {
        _toDoor.normalize();
        const dot = _camDir.dot(_toDoor);
        if (dot < minDotThreshold) {
          this.silentlyLockBehindDoor();
        }
      }
    }
  }

  private triggerCctvVideoPlayback(): void {
    if (this.cctvStarted) return;
    this.cctvStarted = true;
    this.stage = 'playing_cctv';
    this.cctvElapsed = 0;
    this.tvDoorSoundFired = false;
    this.tvScarePhase = 'waiting_door_sound';
    this.tvScareTimer = 0;

    const { room, audio } = this.ctx;
    room.setCctvHoldStaticAfterEnd(true);
    const tv = room.tvPosition;
    const tvX = tv.x + room.livingRoomGroup.position.x;
    const tvZ = tv.z + room.livingRoomGroup.position.z;

    audio.playCrtStaticGlitch(tvX, tv.y, tvZ);
    // Keep living_illusion_theme.mp3 playing seamlessly beneath the TV video, ducked slightly
    audio.setLivingIllusionThemeDucked(true, THEME_TV_DUCK_FADE_SEC);
    // Short 0.45s static-glitch crossfade out before stopping the static loop and bringing in CCTV hum
    this.staticFadeOutTimer = 0.45;
    audio.startCrtCctvHum(tvX, tv.y, tvZ);

    void playLivingRoomCctvVideo(room.livingRoomGroup, this.ctx.getAudioOptions());
  }

  private unlockHallwayDoorKeepingCctv(): void {
    if (this.stage === 'completed') return;
    this.stage = 'completed';

    this.resolveDoorHandles();
    this.setUnshiftedDoorVisible(true);
    this.ctx.room.setDoorWideOpen(true);

    this.ctx.audio.setLivingIllusionThemeDucked(false, THEME_TV_RESTORE_FADE_SEC);
    this.ctx.audio.playDoorAjarCreak();
    this.ctx.onSequenceCompleted();

    const lang = this.ctx.getLanguage();
    const msg =
      lang === 'fa'
        ? 'چهار تابلو در سکوت قفل شدند... درِ راهرو به سمت سرسرا باز شد.'
        : 'The four paintings lock into silence... the hallway door swung open toward the stairwell.';
    this.ctx.audio.showSubtitle(lang === 'fa' ? 'راوی' : 'Narrator', msg, 5600, false);
  }

  /**
   * Silently snaps Living Room + player back to native (0,0,0) coordinates while the doorway
   * is >120° behind the player's back (zero visual change on screen), disables Kitchen,
   * and closes & locks the door behind them.
   */
  private silentlyLockBehindDoor(): void {
    if (this.behindDoorLocked) return;
    this.behindDoorLocked = true;
    if (this.stage === 'portal_open') {
      this.stage = 'tease';
    }

    const { room, zoneManager, playerPos } = this.ctx;

    // Close & return detached Kitchen Door back to Hallway group, then disable Kitchen
    if (room.isKitchenDoorOpen()) {
      room.toggleKitchenDoor();
    }
    if (this.kitchenDoorGroup && this.kitchenDoorOriginalParent) {
      this.kitchenDoorOriginalParent.attach(this.kitchenDoorGroup);
      this.kitchenDoorOriginalParent = null;
    }
    zoneManager.setZoneActive('kitchen', false);

    // Restore any external lights/targets and shift Living Room + player back seamlessly
    this.shiftExternalLivingLights(false);
    room.livingRoomGroup.position.set(0, 0, 0);
    room.livingRoomGroup.updateMatrixWorld(true);
    room.dustMaterial.uniforms.uMoonCenter.value.set(-2.8, 1.4, 0.95);
    playerPos.x -= PORTAL_SHIFT_X;
    playerPos.z -= PORTAL_SHIFT_Z;

    // Re-anchor spatial TV audio to native living room coordinates
    const tv = room.tvPosition;
    if (!this.cctvStarted || this.staticFadeOutTimer >= 0) {
      this.ctx.audio.stopTvStaticLoop();
      void this.ctx.audio.startTvStaticLoop(tv.x, tv.y, tv.z);
    }
    if (this.cctvStarted) {
      this.ctx.audio.startCrtCctvHum(tv.x, tv.y, tv.z);
    }

    // Restore Living Room North Door closed & locked behind player
    this.livingDoorAngle = 0;
    this.setUnshiftedDoorVisible(true);
    if (this.livingDoorHingePivot) {
      this.livingDoorHingePivot.rotation.y = 0;
    }

    if (!this.illusionThemeStarted) {
      this.illusionThemeStarted = true;
      this.confusionTimer = 0;
      this.ctx.audio.setAmbientZone('living_room', 0.4);
      void this.ctx.audio.startLivingIllusionTheme(1.1);
    }

    this.ctx.onBehindDoorLocked();
  }

  private resolveDoorHandles(): void {
    if (!this.kitchenDoorGroup) {
      const hallwayGroup = this.ctx.room.hallwayGroup;
      hallwayGroup.traverse((obj) => {
        if (obj.userData?.propId === 'hall_kitchen_door') {
          let node: THREE.Object3D = obj;
          while (node.parent && node.parent !== hallwayGroup) {
            node = node.parent;
          }
          if (node !== hallwayGroup) {
            this.kitchenDoorGroup = node;
          }
        }
      });
    }

    if (!this.livingDoorGroup) {
      this.ctx.room.roomGroup.traverse((obj) => {
        if (obj.userData?.propId === 'hallway_door') {
          this.livingDoorProxy = obj;
          this.livingDoorHingePivot = obj.parent;
          this.livingDoorGroup = obj.parent?.parent ?? null;
        }
      });

      this.livingDoorJambs = [];
      for (const child of this.ctx.room.roomGroup.children) {
        if (
          child instanceof THREE.Mesh &&
          Math.abs(child.position.z - -6.03) < 0.12 &&
          Math.abs(Math.abs(child.position.x) - 0.58) < 0.12
        ) {
          this.livingDoorJambs.push(child);
        }
      }
    }
  }

  private setUnshiftedDoorVisible(visible: boolean): void {
    if (this.livingDoorGroup) {
      this.livingDoorGroup.visible = visible;
    }
    for (const jamb of this.livingDoorJambs) {
      jamb.visible = visible;
    }
    if (this.livingDoorProxy) {
      if (visible) {
        this.livingDoorProxy.layers.enable(1);
      } else {
        this.livingDoorProxy.layers.disableAll();
      }
    }
  }

  private isDescendantOf(obj: THREE.Object3D, ancestor: THREE.Object3D): boolean {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (cur === ancestor) return true;
      cur = cur.parent;
    }
    return false;
  }

  private shiftExternalLivingLights(applyShift: boolean): void {
    const lrGroup = this.ctx.room.livingRoomGroup;
    if (!applyShift) {
      for (const entry of this.shiftedExternalObjects) {
        entry.obj.position.copy(entry.origPos);
        entry.obj.updateMatrixWorld();
      }
      this.shiftedExternalObjects.length = 0;
      return;
    }

    this.shiftExternalLivingLights(false);
    const seen = new Set<THREE.Object3D>();
    for (const light of this.ctx.room.livingRoomLights) {
      light.visible = true;
      if (!this.isDescendantOf(light, lrGroup) && !seen.has(light)) {
        seen.add(light);
        this.shiftedExternalObjects.push({ obj: light, origPos: light.position.clone() });
        light.position.x += PORTAL_SHIFT_X;
        light.position.z += PORTAL_SHIFT_Z;
        light.updateMatrixWorld();
      }
      const target = (light as { target?: THREE.Object3D }).target;
      if (target && !this.isDescendantOf(target, lrGroup) && !seen.has(target)) {
        seen.add(target);
        this.shiftedExternalObjects.push({ obj: target, origPos: target.position.clone() });
        target.position.x += PORTAL_SHIFT_X;
        target.position.z += PORTAL_SHIFT_Z;
        target.updateMatrixWorld();
      }
    }
  }

  public dispose(): void {
    this.lastCctvPausedState = null;
    this.ctx.onTvJumpscareEnd?.();
    this.ctx.room.showTvShadowSilhouette(false);
    this.ctx.room.setCctvHoldStaticAfterEnd(false);
    this.ctx.audio.setLivingIllusionThemeDucked(false, 0.2);
    void this.ctx.audio.fadeOutLivingIllusionTheme(0.25);
    this.ctx.audio.setNonEuclideanLivingRoomActive(false);
    this.ctx.audio.stopCrtCctvHum();
    this.ctx.audio.stopTvStaticLoop();
    disposeLivingRoomCctvVideo(this.ctx.room.livingRoomGroup);
    if (this.kitchenDoorGroup && this.kitchenDoorOriginalParent) {
      this.kitchenDoorOriginalParent.attach(this.kitchenDoorGroup);
      this.kitchenDoorOriginalParent = null;
    }
    this.shiftExternalLivingLights(false);
    this.ctx.room.livingRoomGroup.position.set(0, 0, 0);
    this.ctx.room.dustMaterial.uniforms.uMoonCenter.value.set(-2.8, 1.4, 0.95);
    this.setUnshiftedDoorVisible(true);
  }
}
