import * as THREE from 'three';
import { createMotherCharacter } from '../motherCharacter';
import { createOfficerCharacter } from '../officerCharacter';
import type { ZoneManager } from '../zoneManager';
import { onMirrorEndingImageReady } from './assetPreloader';
import { createOldManCharacter, type OldManController } from './oldManCharacter';
import type { PredictiveStager } from './predictiveStager';
import { soundManager, type PlaySpatialOptions } from './soundManager';
import { getVoiceCueDurationSec, playVoiceCue, runLockedSequence } from './voiceDialogueManager';

export type Act4NpcRole = 'mother' | 'officer';
export type Act4CharacterState = 'idle' | 'walk' | 'sitting_down' | 'seated';

export type MotherController = ReturnType<typeof createMotherCharacter>;
export type OfficerController = ReturnType<typeof createOfficerCharacter>;

export interface Act4ChairTransform {
  position: THREE.Vector3;
  rotationY: number;
  seatHeight?: number;
}

export interface Act4SeatingConfig {
  motherChair: Act4ChairTransform;
  officerChair: Act4ChairTransform;
  playerChair?: Act4ChairTransform;
}

import type { HoveredPropInfo, Language } from '../types';

export type Act4EndingVariant = 'awakening' | 'denial';

export type Act4Stage =
  | 'inactive'
  | 'awaiting_welcome_speech'
  | 'at_front_door'
  | 'walking_to_bedroom'
  | 'seated_in_bedroom'
  | 'interrogation_dialogue'
  | 'awaiting_mirror_gaze'
  | 'ending_mirror_reveal'
  | 'awaiting_ending_choice'
  | 'ending_awakening_cry'
  | 'ending_mother_comfort'
  | 'ending_fade_to_black'
  | 'ending_denial_cry'
  | 'ending_denial_darkness'
  | 'ending_complete';

export interface Act4SequenceHooks {
  getLanguage: () => 'fa' | 'en';
  isGameplayActive?: () => boolean;
  showSubtitle: (speaker: string, text: string, durationMs?: number) => void;
  onWelcomeSpeechProgress?: (progress: number, dt: number) => void;
  onWelcomeSpeechComplete: () => void;
  onVisitorsSeated?: () => void;
  onVisitorWhisperRainDuck?: (ducked: boolean) => void;
  onHeartbeatEscalate: (
    intensity: number,
    penaltyBoost: number,
    thumpWorldPos?: THREE.Vector3,
  ) => void;
  onCameraTremorChange?: (intensity: number) => void;
  getMentalAttackDuration?: () => number;
  onMentalAttackStart?: (durationSec: number) => void;
  onMentalAttackProgress?: (progress: number) => void;
  onMotherMirrorCue?: () => void;
  onInterrogationComplete?: () => void;
  onMirrorRevealStart?: () => void;
  onEndingChoiceReady?: () => void;
  onAwakeningStart?: () => void;
  onAwakeningBreakFloorboards?: () => void;
  onMorningLightChange?: (progress: number) => void;
  onStartEndingTheme?: () => void;
  onDenialStart?: () => void;
  onDenialLanternExtinguish?: () => void;
  onStartEndingAmbient?: () => void;
  onEndingFadeChange?: (fade: number) => void;
  onEndingSequenceFinished?: (variant: Act4EndingVariant) => void;
}

interface ActorNavState {
  waypointIdx: number;
  arrivedAtChair: boolean;
  alignedForSit: boolean;
  isWalkingState: boolean;
  stepTimer: number;
}

const DEFAULT_CHAIR_SEAT_HEIGHT = 0.47;
const WELCOME_SPEECH_DURATION_SEC = 16.0;
const VISITORS_SETTLE_DELAY_SEC = 0.95;

const _officerVoiceWorldPos = new THREE.Vector3();
const _motherVoiceWorldPos = new THREE.Vector3();

const OFFICER_LINE_FA =
  'خانم، این‌جا هیچ پیرمردی زندگی نمی‌کنه... تمام وسایل این اتاق سال‌هاست خاک خورده. آینه هم شکسته و دستش زخمی شده.';
const OFFICER_LINE_EN =
  "Ma'am, no old man lives here... everything in this room has been gathering dust for years. The mirror is shattered too, and his hand is bleeding.";

const MOTHER_LINE_1_FA =
  'آقای مأمور، از وقتی پدرش فوت کرده حالش این‌طوری شده... قرص‌هاش رو نخورده. لطفاً آروم باهاش رفتار کنید که نترسه.';
const MOTHER_LINE_1_EN =
  "Officer, he's been like this ever since his father passed away... he hasn't taken his pills. Please be gentle with him so he doesn't get frightened.";

const PROTAGONIST_CLIMAX_FA =
  'چرا نمی‌روند؟ چرا پچ‌پچ می‌کنند و لبخند می‌زنند؟ آن‌ها صدا را می‌شنوند! حتماً می‌شنوند و دارند مرا مسخره می‌کنند! خدایا، این صدای لعنتی قطع نمی‌شود... بلندتر... بلندتر... دیگر طاقت ندارم!';
const PROTAGONIST_CLIMAX_EN =
  "Why won't they leave? Why are they whispering and smiling? They hear the sound! They must hear it and they're mocking me! God, this damned beating won't stop... louder... louder... I can't take it anymore!";

const AWAKENING_CRY_FA =
  'بس است! دیگر دروغ نمی‌گویم! هیچ پیرمردی نبود... همه‌اش در سر خودم بود! این‌جاست، زیر همین تخته‌ها!';
const AWAKENING_CRY_EN =
  "Enough! I won't lie anymore! There was never any old man... it was all in my own head! It's right here, beneath these floorboards!";

const MOTHER_COMFORT_FA =
  'تموم شد پسرم... کابوس تموم شد. من این‌جام، پیشت هستم.';
const MOTHER_COMFORT_EN =
  "It's over, my son... the nightmare is over. I'm right here beside you.";

const DENIAL_CRY_FA =
  'نه! او واقعی است! آینه دروغ می‌گوید! من دیوانه نیستم... من دیوانه نیستم!';
const DENIAL_CRY_EN =
  'No! He is real! The mirror is lying! I am not crazy... I am not crazy!';

const _mirrorRaycaster = new THREE.Raycaster();
const _mirrorCenterNdc = new THREE.Vector2(0, 0);
const _mirrorTmpBox = new THREE.Box3();
const _mirrorTmpSize = new THREE.Vector3();
const _mirrorTmpCenter = new THREE.Vector3();
const _mirrorRoomCenter = new THREE.Vector3(-4.2, 5.2, -21.8);
const _mirrorCamDir = new THREE.Vector3();
const _mirrorToTarget = new THREE.Vector3();
const _mirrorLookQuat = new THREE.Quaternion();
const _mirrorLookMat = new THREE.Matrix4();
const _mirrorUp = new THREE.Vector3(0, 1, 0);

/**
 * Maps `/images/mirror_ending_reflection.png` onto the mirror reflection surface with
 * `THREE.SRGBColorSpace` and inner aspect-fit framing (cropping out the outer 2D painted frame
 * so the high-detail artwork sits naturally inside the 3D wooden mirror frame with zero double-frame overlap).
 */
function createMirrorEndingReflectionTexture(): {
  tex: THREE.CanvasTexture;
  unsubscribe: () => void;
} {
  const width = 1024;
  const height = 1536;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const drawDarkMirrorBase = () => {
    const bgGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      70,
      width * 0.5,
      height * 0.5,
      height * 0.62,
    );
    bgGrad.addColorStop(0, '#1e2630');
    bgGrad.addColorStop(0.55, '#12171e');
    bgGrad.addColorStop(1, '#07090d');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);
  };

  drawDarkMirrorBase();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;

  const paintArtwork = (img: HTMLImageElement) => {
    const nw = img.naturalWidth || img.width;
    const nh = img.naturalHeight || img.height;
    if (nw <= 0 || nh <= 0) return;

    drawDarkMirrorBase();

    // Crop slightly inside the outer painted antique frame (~8.8% left/right, ~6.6% top/bottom)
    // so only the inner mirror glass reflection fills the 3D wooden mirror frame without double-frame overlap.
    const cropLeft = nw * 0.088;
    const cropRight = nw * 0.088;
    const cropTop = nh * 0.066;
    const cropBottom = nh * 0.068;
    const srcW = Math.max(1, nw - cropLeft - cropRight);
    const srcH = Math.max(1, nh - cropTop - cropBottom);

    // Aspect-fit (cover) the cropped inner mirror region cleanly onto the 3D mirror plane
    const targetAspect = width / height;
    const srcAspect = srcW / srcH;

    let sx = cropLeft;
    let sy = cropTop;
    let sw = srcW;
    let sh = srcH;

    if (srcAspect > targetAspect) {
      sw = srcH * targetAspect;
      sx = cropLeft + (srcW - sw) * 0.5;
    } else {
      sh = srcW / targetAspect;
      sy = cropTop + (srcH - sh) * 0.5;
    }

    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);

    // Subtle recessed inner bevel shadow around the 4 edges so the artwork sits deeply behind the 3D frame
    const edgeVignette = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      width * 0.36,
      width * 0.5,
      height * 0.5,
      height * 0.56,
    );
    edgeVignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    edgeVignette.addColorStop(0.78, 'rgba(6, 8, 12, 0.14)');
    edgeVignette.addColorStop(1, 'rgba(4, 5, 8, 0.52)');
    ctx.fillStyle = edgeVignette;
    ctx.fillRect(0, 0, width, height);

    tex.needsUpdate = true;
  };

  const unsubscribe = onMirrorEndingImageReady(paintArtwork);
  return { tex, unsubscribe };
}

/**
 * 3D cracked-glass surface & specular glass sheen overlay mounted slightly in front of the
 * reflection plane so 3D glass crack lines, tarnished silvering, and lantern/ambient light
 * react across the mirror surface.
 */
function createCrackedMirrorGlassOverlayTexture(): THREE.CanvasTexture {
  const width = 512;
  const height = 768;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, width, height);

  // Subtle diagonal glass specular sheen & aged silvered glass tarnish around perimeter
  const sheenGrad = ctx.createLinearGradient(0, 0, width, height);
  sheenGrad.addColorStop(0, 'rgba(180, 206, 232, 0.08)');
  sheenGrad.addColorStop(0.32, 'rgba(215, 232, 248, 0.14)');
  sheenGrad.addColorStop(0.5, 'rgba(140, 168, 196, 0.03)');
  sheenGrad.addColorStop(0.78, 'rgba(195, 218, 240, 0.1)');
  sheenGrad.addColorStop(1, 'rgba(20, 26, 34, 0.18)');
  ctx.fillStyle = sheenGrad;
  ctx.fillRect(0, 0, width, height);

  // Etched 3D glass crack lines catching specular light across the mirror surface
  const impactX = 324;
  const impactY = 432;
  const rays = [
    [impactX, impactY, 502, 218],
    [impactX, impactY, 456, 48],
    [impactX, impactY, 246, 14],
    [impactX, impactY, 96, 112],
    [impactX, impactY, 18, 342],
    [impactX, impactY, 44, 612],
    [impactX, impactY, 204, 754],
    [impactX, impactY, 434, 742],
    [impactX, impactY, 504, 540],
  ];

  // Dark fracture shadow edge
  ctx.strokeStyle = 'rgba(8, 10, 14, 0.62)';
  ctx.lineWidth = 2.6;
  rays.forEach(([x1, y1, x2, y2], idx) => {
    ctx.beginPath();
    ctx.moveTo(x1 + 1, y1 + 1);
    const mx = (x1 + x2) * 0.5 + (idx % 2 === 0 ? 16 : -16);
    const my = (y1 + y2) * 0.5 + (idx % 3 === 0 ? -12 : 12);
    ctx.lineTo(mx + 1, my + 1);
    ctx.lineTo(x2 + 1, y2 + 1);
    ctx.stroke();
  });

  // Bright glass bevel highlight along fracture lines
  ctx.strokeStyle = 'rgba(224, 238, 252, 0.58)';
  ctx.lineWidth = 1.35;
  rays.forEach(([x1, y1, x2, y2], idx) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    const mx = (x1 + x2) * 0.5 + (idx % 2 === 0 ? 16 : -16);
    const my = (y1 + y2) * 0.5 + (idx % 3 === 0 ? -12 : 12);
    ctx.lineTo(mx, my);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  });

  // Spiderweb concentric rings around the impact point
  ctx.strokeStyle = 'rgba(212, 228, 245, 0.42)';
  ctx.lineWidth = 1.15;
  for (let r = 26; r <= 104; r += 36) {
    ctx.beginPath();
    ctx.arc(impactX, impactY, r, 0.18, Math.PI * 1.86);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Modular Act 4 controller managing the Mother and Officer 3D characters,
 * doorway greeting gate, hallway entrance walk, bedroom seating, and
 * the Act 4 interrogation + auditory hallucination sequence.
 */
export class Act4InterrogationController {
  public readonly npcGroup: THREE.Group;
  public readonly motherController: MotherController;
  public readonly officerController: OfficerController;

  private seatingConfig: Act4SeatingConfig | null = null;
  private hooks: Act4SequenceHooks | null = null;
  private active = false;
  private stage: Act4Stage = 'inactive';

  private welcomeSpeechTimer = 0;
  private welcomeSpeechTotalDurationSec = WELCOME_SPEECH_DURATION_SEC;
  private doorWaitTimer = 0;
  private motherStartDelay = 0;
  private visitorsSettleTimer = 0;
  private visitorsSettled = false;
  private playerSeated = false;

  private dialogueStep = -1;
  private dialogueStepTimer = 0;
  private dialogueStepSpeechEnd = 0;
  private mentalAttackDurationSec = 13.0;
  private stepSpeechEnded = false;
  private stepVoicePending = false;
  private endingVoicePending = false;
  private doorwayGreetingToken = 0;

  // Broken mirror ending state & procedural reflection
  private bedroomGroupRef: THREE.Group | null = null;
  private act4LightsGroup: THREE.Group = new THREE.Group();
  private mirrorAnchorReady = false;
  private mirrorWorldCenter = new THREE.Vector3(-7.22, 5.26, -21.25);
  private mirrorNormal = new THREE.Vector3(1, 0, 0);
  private mirrorSize = new THREE.Vector2(0.76, 1.16);
  private mirrorEndingGroup: THREE.Group | null = null;
  private mirrorHitMesh: THREE.Mesh | null = null;
  private mirrorCueLight: THREE.PointLight | null = null;
  private reflectionMat: THREE.MeshStandardMaterial | null = null;
  private reflectionGroup: THREE.Group | null = null;
  private mirrorHovered = false;
  private mirrorDirectGazeTimer = 0;
  private endingTimer = 0;
  private activeEndingVariant: Act4EndingVariant | null = null;
  private awakeningFloorboardsBroken = false;
  private endingThemeStarted = false;
  private morningLightProgress = 0;
  private morningLightGroup: THREE.Group | null = null;
  private morningSunSpot: THREE.SpotLight | null = null;
  private morningFillLight: THREE.PointLight | null = null;
  private morningBeamMats: THREE.MeshBasicMaterial[] = [];
  private denialOldManGroup: THREE.Group | null = null;
  private denialOldManController: OldManController | null = null;
  private denialOldManLight: THREE.PointLight | null = null;
  private denialTargetWorldPos = new THREE.Vector3(-4.36, 4.98, -19.44);
  private denialTargetFacingYaw = 0;
  private visitorsPrestaged = false;
  private endingStatesPrestaged = false;
  private denialScanCompleted = false;
  private cachedDenialHideTargets: THREE.Object3D[] = [];
  private cachedBedroomOldManObj: THREE.Object3D | null = null;
  private ownedGeoms: THREE.BufferGeometry[] = [];
  private ownedMats: THREE.Material[] = [];
  private ownedTex: THREE.Texture[] = [];
  private mirrorImageUnsubscribe: (() => void) | null = null;

  private officerWaypoints: THREE.Vector3[] = Array.from({ length: 6 }, () => new THREE.Vector3());
  private motherWaypoints: THREE.Vector3[] = Array.from({ length: 7 }, () => new THREE.Vector3());
  private officerNav: ActorNavState = {
    waypointIdx: 0,
    arrivedAtChair: false,
    alignedForSit: false,
    isWalkingState: false,
    stepTimer: 0,
  };
  private motherNav: ActorNavState = {
    waypointIdx: 0,
    arrivedAtChair: false,
    alignedForSit: false,
    isWalkingState: false,
    stepTimer: 0,
  };

  constructor(seatingConfig?: Act4SeatingConfig) {
    this.seatingConfig = seatingConfig ?? null;

    this.npcGroup = new THREE.Group();
    this.npcGroup.name = 'act4_interrogation_npcs';
    this.npcGroup.visible = false;

    const motherSeatHeight =
      this.seatingConfig?.motherChair.seatHeight ?? DEFAULT_CHAIR_SEAT_HEIGHT;
    const officerSeatHeight =
      this.seatingConfig?.officerChair.seatHeight ?? DEFAULT_CHAIR_SEAT_HEIGHT;

    this.motherController = createMotherCharacter({
      initialState: 'idle',
      seatHeight: motherSeatHeight,
    });
    this.officerController = createOfficerCharacter({
      initialState: 'idle',
      seatHeight: officerSeatHeight,
    });

    this.npcGroup.add(this.motherController.group);
    this.npcGroup.add(this.officerController.group);

    // Keep characters hidden and inactive until front entrance door is opened
    this.setActive(false);
  }

  public setSeatingConfig(seatingConfig: Act4SeatingConfig): void {
    this.seatingConfig = seatingConfig;
  }

  public attachBedroomGroup(bedroomGroup: THREE.Group): void {
    this.bedroomGroupRef = bedroomGroup;
    this.act4LightsGroup.name = 'act4_interrogation_lights';
    this.act4LightsGroup.visible = true;
    if (this.act4LightsGroup.parent !== bedroomGroup) {
      bedroomGroup.add(this.act4LightsGroup);
    }

    // Build all Act 4 ending/mirror geometries, procedural CanvasTextures, and zero-intensity lights
    // upfront during initial loading so zero dynamic creation or light-count changes occur in Act 4.
    this.ensureBrokenMirrorAnchor();
    this.ensureMorningSunlightRig();
    this.scanDenialHallucinationTargets();
    const mainChairPos =
      this.seatingConfig?.motherChair.position ?? new THREE.Vector3(-4.36, 3.85, -19.44);
    const mainChairYaw = this.seatingConfig?.motherChair.rotationY ?? 0;
    const seatHeight =
      this.seatingConfig?.motherChair.seatHeight ?? DEFAULT_CHAIR_SEAT_HEIGHT;
    this.ensureDenialOldManSeatedRig(
      mainChairPos,
      mainChairYaw,
      seatHeight,
      true,
      true,
    );
  }

  public setSequenceHooks(hooks: Act4SequenceHooks): void {
    this.hooks = hooks;
  }

  public getSeatingConfig(): Act4SeatingConfig | null {
    return this.seatingConfig;
  }

  public getPlayerChairConfig(): Act4ChairTransform | null {
    return this.seatingConfig?.playerChair ?? null;
  }

  public getVisitorsMidpoint(out: THREE.Vector3): THREE.Vector3 {
    const m = this.seatingConfig?.motherChair.position;
    const o = this.seatingConfig?.officerChair.position;
    if (m && o) {
      return out.set((m.x + o.x) * 0.5, (m.y + o.y) * 0.5 + 1.15, (m.z + o.z) * 0.5);
    }
    return out.set(-3.9, 5.0, -19.44);
  }

  public getLiveVisitorsEyeMidpoint(out: THREE.Vector3): THREE.Vector3 {
    const mPos = this.motherController.group.position;
    const oPos = this.officerController.group.position;
    return out.set(
      (mPos.x + oPos.x) * 0.5,
      (mPos.y + oPos.y) * 0.5 + 1.5,
      (mPos.z + oPos.z) * 0.5,
    );
  }

  public isActive(): boolean {
    return this.active;
  }

  public getStage(): Act4Stage {
    return this.stage;
  }

  public isPlayerSeated(): boolean {
    return this.playerSeated;
  }

  public isInDialogue(): boolean {
    return this.stage === 'interrogation_dialogue';
  }

  public isEndingCameraLocked(): boolean {
    return (
      this.stage === 'ending_mirror_reveal' ||
      this.stage === 'awaiting_ending_choice' ||
      this.stage === 'ending_awakening_cry' ||
      this.stage === 'ending_mother_comfort' ||
      this.stage === 'ending_fade_to_black' ||
      this.stage === 'ending_denial_cry' ||
      this.stage === 'ending_denial_darkness' ||
      this.stage === 'ending_complete'
    );
  }

  public isEndingChoiceVisible(): boolean {
    return this.active && this.stage === 'awaiting_ending_choice';
  }

  public getEndingVariant(): Act4EndingVariant | null {
    return this.activeEndingVariant;
  }

  public isMirrorHovered(): boolean {
    return this.mirrorHovered;
  }

  public getMirrorHoverPrompt(language: Language): HoveredPropInfo | null {
    if (!this.mirrorHovered || this.stage !== 'awaiting_mirror_gaze') return null;
    return {
      id: 'bedroom_broken_mirror',
      label: language === 'fa' ? 'آینه شکسته' : 'Broken Mirror',
      hint:
        language === 'fa'
          ? 'نگاه کردن به آینه [E / کلیک]'
          : 'Look into the mirror [E / Click]',
    };
  }

  public setPlayerSeated(seated: boolean): void {
    this.playerSeated = seated;
    if (seated && this.stage === 'seated_in_bedroom' && this.visitorsSettled) {
      this.beginInterrogationSequence();
    }
  }

  public setActive(active: boolean): void {
    this.active = active;
    this.npcGroup.visible = active;
    this.motherController.group.visible = active;
    this.officerController.group.visible = active;
    if (!active) {
      this.stage = 'inactive';
      this.welcomeSpeechTimer = 0;
      this.visitorsSettleTimer = 0;
      this.visitorsSettled = false;
      this.playerSeated = false;
      this.dialogueStep = -1;
      this.motherController.setState('idle');
      this.officerController.setState('idle');
      this.motherController.setTalking(false);
      this.officerController.setTalking(false);
      this.motherNav.isWalkingState = false;
      this.officerNav.isWalkingState = false;
    }
  }

  public setMotherTalking(talking: boolean): void {
    this.motherController.setTalking(talking);
  }

  public setOfficerTalking(talking: boolean): void {
    this.officerController.setTalking(talking);
  }

  /**
   * Plays a true 3D HRTF spatial voice clip directly from the Mother or Officer character mesh.
   * Accepts either a registered soundManager key or a direct `/audio/...mp3` URL.
   */
  public playNpcVoice(
    role: Act4NpcRole,
    soundKeyOrUrl: string,
    options?: PlaySpatialOptions,
  ): void {
    const targetGroup =
      role === 'mother' ? this.motherController.group : this.officerController.group;
    const isUrl =
      soundKeyOrUrl.startsWith('/') ||
      soundKeyOrUrl.startsWith('./') ||
      soundKeyOrUrl.endsWith('.mp3') ||
      soundKeyOrUrl.endsWith('.wav') ||
      soundKeyOrUrl.endsWith('.ogg');

    soundManager.playOnObject(isUrl ? `act4_${role}_voice` : soundKeyOrUrl, targetGroup, {
      ...options,
      url: isUrl ? soundKeyOrUrl : options?.url,
      profile: options?.profile ?? 'npc_voice',
    });
  }

  /**
   * Automatically synchronizes lip-sync talking state on Mother and Officer
   * based on the active subtitle/voice-line speaker label.
   */
  public syncTalkingFromSpeaker(speaker: string | null | undefined): void {
    if (!this.active || !speaker) {
      this.motherController.setTalking(false);
      this.officerController.setTalking(false);
      return;
    }

    const s = speaker.trim().toLowerCase();
    const isMother = s.includes('mother') || s.includes('mom') || s.includes('مادر');
    const isOfficer =
      s.includes('officer') ||
      s.includes('police') ||
      s.includes('inspector') ||
      s.includes('detective') ||
      s.includes('مأمور') ||
      s.includes('مامور') ||
      s.includes('پلیس') ||
      s.includes('افسر');

    this.motherController.setTalking(isMother);
    this.officerController.setTalking(isOfficer);
  }

  /**
   * Called once the player opens the front entrance door at the end of the long hallway.
   * Reveals both characters standing side-by-side outside the doorway in 'idle'.
   */
  public activateOnFrontDoorOpened(
    doorWorldPos: THREE.Vector3,
    facingYaw = -Math.PI / 2,
  ): void {
    const forwardX = Math.sin(facingYaw);
    const forwardZ = Math.cos(facingYaw);
    const rightX = Math.cos(facingYaw);
    const rightZ = -Math.sin(facingYaw);

    // Stand ~0.85m outside the front entrance threshold, side-by-side facing inside
    const baseX = doorWorldPos.x - forwardX * 0.85;
    const baseY = doorWorldPos.y;
    const baseZ = doorWorldPos.z - forwardZ * 0.85;

    this.motherController.setState('idle');
    this.motherController.setTalking(false);
    this.motherController.group.position.set(
      baseX - rightX * 0.28,
      baseY,
      baseZ - rightZ * 0.28,
    );
    this.motherController.group.rotation.set(0, facingYaw, 0);

    this.officerController.setState('idle');
    this.officerController.setTalking(false);
    this.officerController.group.position.set(
      baseX + rightX * 0.28,
      baseY,
      baseZ + rightZ * 0.28,
    );
    this.officerController.group.rotation.set(0, facingYaw, 0);

    this.stage = 'at_front_door';
    this.setActive(true);
    this.motherController.group.updateMatrixWorld(true);
    this.officerController.group.updateMatrixWorld(true);
  }

  /**
   * Step 1 of Act 4: Reveals Mother & Officer standing idle outside the uncollapsed
   * front entrance door and plays the 5-step sequential front-door dialogue exchange:
   * 1) Officer spatial question (scream) -> 2) Narrator reply -> 3) Officer spatial question (old man)
   * -> 4) Narrator reply -> 5) Narrator invite inside, then transitions into the bedroom sequence.
   */
  public beginDoorwayGreeting(
    uncollapsedDoorWorldPos: THREE.Vector3,
    facingYaw = -Math.PI / 2,
  ): void {
    this.activateOnFrontDoorOpened(uncollapsedDoorWorldPos, facingYaw);
    this.stage = 'awaiting_welcome_speech';
    this.doorwayGreetingToken += 1;
    const greetingToken = this.doorwayGreetingToken;

    const totalEstimatedSec =
      getVoiceCueDurationSec('officer_scream_question') +
      0.25 +
      getVoiceCueDurationSec('narrator_scream_reply') +
      0.3 +
      getVoiceCueDurationSec('officer_oldman_question') +
      0.25 +
      getVoiceCueDurationSec('narrator_oldman_reply') +
      0.3 +
      getVoiceCueDurationSec('narrator_invite_in') +
      0.45;

    this.welcomeSpeechTotalDurationSec = Math.max(8.0, totalEstimatedSec);
    this.welcomeSpeechTimer = this.welcomeSpeechTotalDurationSec;
    this.visitorsSettled = false;
    this.visitorsSettleTimer = 0;
    this.dialogueStep = -1;
    this.stepVoicePending = true;

    const getOfficerHeadWorldPos = () => {
      this.officerController.group.updateMatrixWorld(true);
      this.officerController.group.getWorldPosition(_officerVoiceWorldPos);
      return {
        x: _officerVoiceWorldPos.x,
        y: _officerVoiceWorldPos.y + 1.55,
        z: _officerVoiceWorldPos.z,
      };
    };

    void runLockedSequence([
      {
        cueId: 'officer_scream_question',
        postDelayMs: 250,
        worldPosition: getOfficerHeadWorldPos,
        onStepStart: () => {
          this.motherController.setTalking(false);
          this.officerController.setTalking(true);
        },
        onStepEnd: () => {
          this.officerController.setTalking(false);
        },
      },
      {
        cueId: 'narrator_scream_reply',
        postDelayMs: 300,
        onStepStart: () => {
          this.motherController.setTalking(false);
          this.officerController.setTalking(false);
        },
      },
      {
        cueId: 'officer_oldman_question',
        postDelayMs: 250,
        worldPosition: getOfficerHeadWorldPos,
        onStepStart: () => {
          this.motherController.setTalking(false);
          this.officerController.setTalking(true);
        },
        onStepEnd: () => {
          this.officerController.setTalking(false);
        },
      },
      {
        cueId: 'narrator_oldman_reply',
        postDelayMs: 300,
        onStepStart: () => {
          this.motherController.setTalking(false);
          this.officerController.setTalking(false);
        },
      },
      {
        cueId: 'narrator_invite_in',
        postDelayMs: 450,
        onStepStart: () => {
          this.motherController.setTalking(false);
          this.officerController.setTalking(false);
        },
      },
    ]).then(() => {
      if (
        greetingToken !== this.doorwayGreetingToken ||
        !this.active ||
        this.stage !== 'awaiting_welcome_speech'
      ) {
        return;
      }
      this.officerController.setTalking(false);
      this.motherController.setTalking(false);
      this.stepVoicePending = false;
      this.welcomeSpeechTimer = 0;
      this.hooks?.onWelcomeSpeechProgress?.(1, 0);
      this.hooks?.onWelcomeSpeechComplete();
    });
  }

  /**
   * Translates Mother & Officer along world X in lockstep while the long hallway
   * gradually contracts behind the player during the doorway welcome dialogue.
   */
  public shiftVisitorsX(deltaX: number): void {
    if (Math.abs(deltaX) < 1e-6) return;
    this.motherController.group.position.x += deltaX;
    this.officerController.group.position.x += deltaX;
  }

  /**
   * Part 3 Predictive Streaming (Milestone 5): Time-sliced pre-staging of Mother & Police Officer
   * 3D models, textures, shaders, and talking/sitting pose matrices while hidden before the front door opens.
   */
  public prestageVisitors(
    stager: PredictiveStager,
    _zoneManager: ZoneManager,
    renderer: THREE.WebGLRenderer,
    _camera: THREE.Camera,
    _scene: THREE.Scene,
    skipGpuWarmup = false,
  ): void {
    if (this.visitorsPrestaged) return;
    this.visitorsPrestaged = true;

    soundManager.preload(['npc_footstep', 'footstep_wood_normal', 'footstep_wood_heavy']);
    soundManager.warmSpatialEmitter('npc_footstep', this.officerController.group, 'footstep');
    soundManager.warmSpatialEmitter('npc_footstep', this.motherController.group, 'footstep');

    const initSubtreeTextures = (root: THREE.Object3D | null) => {
      if (!root || skipGpuWarmup) return;
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.material) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (let i = 0; i < mats.length; i++) {
          const rec = mats[i] as unknown as Record<string, unknown>;
          for (const key of ['map', 'normalMap', 'roughnessMap', 'bumpMap', 'emissiveMap']) {
            const tex = rec[key];
            if (tex instanceof THREE.Texture) {
              try {
                renderer.initTexture(tex);
              } catch {
                // Ignore transient texture upload warnings
              }
            }
          }
        }
      });
    };

    // Time-sliced warmup of textures + walking, sitting_down, seated, and talking states while hidden
    const warmupSteps: Array<() => void> = [
      () => {
        initSubtreeTextures(this.officerController.group);
      },
      () => {
        initSubtreeTextures(this.motherController.group);
        initSubtreeTextures(this.denialOldManGroup);
      },
      () => {
        if (this.active) return;
        this.motherController.setState('walk');
        this.motherController.setTalking(true);
        this.motherController.update(0.016);
        this.motherController.group.updateMatrixWorld(true);
      },
      () => {
        if (this.active) return;
        this.officerController.setState('walk');
        this.officerController.setTalking(true);
        this.officerController.update(0.016);
        this.officerController.group.updateMatrixWorld(true);
      },
      () => {
        if (this.active) return;
        this.motherController.setState('sitting_down');
        this.motherController.update(0.016);
        this.motherController.setState('seated');
        this.motherController.update(0.016);
        this.motherController.setTalking(false);
        this.motherController.setState('idle');
        this.motherController.update(0.016);
      },
      () => {
        if (this.active) return;
        this.officerController.setState('sitting_down');
        this.officerController.update(0.016);
        this.officerController.setState('seated');
        this.officerController.update(0.016);
        this.officerController.setTalking(false);
        this.officerController.setState('idle');
        this.officerController.update(0.016);
      },
    ];

    stager.enqueueChunkedList(
      'm13_act4_npc_states_warmup',
      warmupSteps,
      (fn) => fn(),
      { tag: 'bedroom', priority: 'high', maxItemsPerFrame: 1 },
    );
  }

  /**
   * Part 3 Predictive Streaming (Milestone 7 — Mother's Mirror Cue):
   * Simultaneously pre-stages across frames:
   * - Cracked mirror cloudy-monocle reflection texture & shader
   * - Ending 1 (Awakening): golden morning sunlight rig & volumetric beams
   * - Ending 2 (Denial): cached visitor-chair hide targets & seated Old Man 3D model in main chair
   */
  public prestageEndingStates(
    stager: PredictiveStager,
    zoneManager: ZoneManager,
    renderer: THREE.WebGLRenderer,
    camera: THREE.Camera,
    scene: THREE.Scene,
    skipGpuWarmup = false,
  ): void {
    if (this.endingStatesPrestaged) return;
    this.endingStatesPrestaged = true;

    // 1. Cracked mirror monocle reflection texture + GPU warmup (kept invisible until mirror gaze)
    stager.enqueue({
      id: 'm15_mirror_reflection_build',
      tag: 'bedroom',
      priority: 'high',
      run: () => {
        this.ensureBrokenMirrorAnchor();
        if (!skipGpuWarmup && this.mirrorEndingGroup) {
          zoneManager.prestageSubtree(
            'm15_mirror_reflection_gpu',
            this.mirrorEndingGroup,
            stager,
            renderer,
            camera,
            scene,
            {
              tag: 'bedroom',
              priority: 'high',
              texturesPerFrame: 2,
              meshesPerFrame: 2,
              includeHidden: true,
            },
          );
        }
        return true;
      },
    });

    // 2. Ending 1 (Awakening): Morning sunlight rig & volumetric sunbeams (intensity/opacity 0)
    stager.enqueue({
      id: 'm15_ending1_morning_rig_build',
      tag: 'bedroom',
      priority: 'normal',
      run: () => {
        this.ensureMorningSunlightRig();
        if (!skipGpuWarmup && this.morningLightGroup) {
          zoneManager.prestageSubtree(
            'm15_ending1_morning_rig_gpu',
            this.morningLightGroup,
            stager,
            renderer,
            camera,
            scene,
            {
              tag: 'bedroom',
              priority: 'normal',
              texturesPerFrame: 2,
              meshesPerFrame: 2,
              includeHidden: true,
            },
          );
        }
        return true;
      },
    });

    // 3. Ending 2 (Denial): Pre-scan visitor chairs to hide & build hidden seated Old Man rig
    stager.enqueue({
      id: 'm15_ending2_denial_scan',
      tag: 'bedroom',
      priority: 'normal',
      run: () => {
        this.scanDenialHallucinationTargets();
        return true;
      },
    });

    stager.enqueue({
      id: 'm15_ending2_denial_oldman_build',
      tag: 'bedroom',
      priority: 'normal',
      run: () => {
        const mainChairPos =
          this.seatingConfig?.motherChair.position ?? new THREE.Vector3(-4.36, 3.85, -19.44);
        const mainChairYaw = this.seatingConfig?.motherChair.rotationY ?? 0;
        const seatHeight =
          this.seatingConfig?.motherChair.seatHeight ?? DEFAULT_CHAIR_SEAT_HEIGHT;

        this.ensureDenialOldManSeatedRig(
          mainChairPos,
          mainChairYaw,
          seatHeight,
          true,
          true,
        );
        if (!skipGpuWarmup && this.denialOldManGroup) {
          zoneManager.prestageSubtree(
            'm15_ending2_denial_oldman_gpu',
            this.denialOldManGroup,
            stager,
            renderer,
            camera,
            scene,
            {
              tag: 'bedroom',
              priority: 'normal',
              texturesPerFrame: 2,
              meshesPerFrame: 3,
              includeHidden: true,
            },
          );
        }
        return true;
      },
    });
  }

  /**
   * Step 2 of Act 4: Called right after the Protagonist's doorway welcome speech finishes
   * and the long hallway collapses behind the player.
   * Smoothly aligns the characters to the collapsed threshold and immediately starts walking them
   * into the Old Man's bedroom toward their side-by-side chairs.
   */
  public startEntranceWalkAfterGreeting(
    collapsedDoorWorldPos: THREE.Vector3,
    facingYaw = -Math.PI / 2,
  ): void {
    this.activateOnFrontDoorOpened(collapsedDoorWorldPos, facingYaw);
    this.prepareBedroomWalkWaypoints(collapsedDoorWorldPos);
    this.doorWaitTimer = 0;
    this.motherStartDelay = 0.45;
    this.visitorsSettled = false;
    this.visitorsSettleTimer = 0;
    this.stage = 'walking_to_bedroom';
  }

  /**
   * Legacy direct-entry helper (brief idle pause then walk).
   */
  public startFrontDoorEntrance(
    doorWorldPos: THREE.Vector3,
    facingYaw = -Math.PI / 2,
  ): void {
    this.activateOnFrontDoorOpened(doorWorldPos, facingYaw);
    this.prepareBedroomWalkWaypoints(doorWorldPos);
    this.doorWaitTimer = 0.85;
    this.motherStartDelay = 0.48;
  }

  private prepareBedroomWalkWaypoints(doorWorldPos: THREE.Vector3): void {
    const floorY = doorWorldPos.y;
    const doorZ = doorWorldPos.z;
    const mChairPos = this.seatingConfig?.motherChair.position;
    const oChairPos = this.seatingConfig?.officerChair.position;

    const mDestX = mChairPos ? mChairPos.x : -4.36;
    const mDestY = mChairPos ? mChairPos.y : floorY;
    const mDestZ = mChairPos ? mChairPos.z : -19.44;

    const oDestX = oChairPos ? oChairPos.x : -3.44;
    const oDestY = oChairPos ? oChairPos.y : floorY;
    const oDestZ = oChairPos ? oChairPos.z : -19.44;

    // Officer leads slightly ahead, clearing the inward-swung North door leaf
    this.officerWaypoints[0].set(doorWorldPos.x - 0.36, floorY, doorZ + 0.14);
    this.officerWaypoints[1].set(0.85, floorY, doorZ + 0.05);
    this.officerWaypoints[2].set(-1.05, floorY, doorZ + 0.03);
    this.officerWaypoints[3].set(-2.35, floorY, doorZ + 0.15);
    this.officerWaypoints[4].set(oDestX, oDestY, oDestZ - 0.44);
    this.officerWaypoints[5].set(oDestX, oDestY, oDestZ);

    // Mother follows closely behind Officer
    this.motherWaypoints[0].set(doorWorldPos.x + 0.14, floorY, doorZ - 0.04);
    this.motherWaypoints[1].set(doorWorldPos.x - 0.65, floorY, doorZ + 0.08);
    this.motherWaypoints[2].set(0.85, floorY, doorZ);
    this.motherWaypoints[3].set(-1.05, floorY, doorZ);
    this.motherWaypoints[4].set(-2.48, floorY, doorZ + 0.08);
    this.motherWaypoints[5].set(mDestX, mDestY, mDestZ - 0.44);
    this.motherWaypoints[6].set(mDestX, mDestY, mDestZ);

    this.officerNav.waypointIdx = 0;
    this.officerNav.arrivedAtChair = false;
    this.officerNav.alignedForSit = false;
    this.officerNav.isWalkingState = false;
    this.officerNav.stepTimer = 0.22;

    this.motherNav.waypointIdx = 0;
    this.motherNav.arrivedAtChair = false;
    this.motherNav.alignedForSit = false;
    this.motherNav.isWalkingState = false;
    this.motherNav.stepTimer = 0.34;
  }

  /**
   * Immediately places and seats both characters onto the two bedroom visitor chairs.
   */
  public seatVisitorsInBedroom(customConfig?: Act4SeatingConfig): void {
    const cfg = customConfig ?? this.seatingConfig;
    if (!cfg) return;

    this.motherController.group.position.copy(cfg.motherChair.position);
    this.motherController.group.rotation.set(0, cfg.motherChair.rotationY, 0);
    this.motherController.setState('seated');

    this.officerController.group.position.copy(cfg.officerChair.position);
    this.officerController.group.rotation.set(0, cfg.officerChair.rotationY, 0);
    this.officerController.setState('seated');

    this.officerNav.arrivedAtChair = true;
    this.officerNav.alignedForSit = true;
    this.officerNav.isWalkingState = false;

    this.motherNav.arrivedAtChair = true;
    this.motherNav.alignedForSit = true;
    this.motherNav.isWalkingState = false;

    this.visitorsSettled = true;
    this.stage = 'seated_in_bedroom';
    this.setActive(true);
    this.hooks?.onVisitorsSeated?.();
    if (this.playerSeated) {
      this.beginInterrogationSequence();
    }
  }

  private beginInterrogationSequence(): void {
    if (
      this.stage === 'interrogation_dialogue' ||
      this.stage === 'awaiting_mirror_gaze' ||
      this.isEndingCameraLocked()
    ) {
      return;
    }
    this.stage = 'interrogation_dialogue';
    this.enterDialogueStep(0);
  }

  private enterDialogueStep(step: number): void {
    this.dialogueStep = step;
    this.stepSpeechEnded = false;

    const thumpPos = this.seatingConfig?.playerChair?.position;

    this.motherController.setTalking(false);
    this.officerController.setTalking(false);

    switch (step) {
      case 0: {
        // 1. Heartbeat Escalation Begins beneath floorboards
        this.stepVoicePending = false;
        this.dialogueStepTimer = 2.1;
        this.dialogueStepSpeechEnd = 2.1;
        this.hooks?.onHeartbeatEscalate(0.32, 0.25, thumpPos);
        this.hooks?.onCameraTremorChange?.(0.12);
        break;
      }
      case 1: {
        // 2. Officer whispers (3D HRTF spatial audio at Officer's chair coordinates + duck room rain ambience)
        this.hooks?.onVisitorWhisperRainDuck?.(true);
        this.officerController.setTalking(true);
        const dur = getVoiceCueDurationSec('officer_act4_whisper');
        this.dialogueStepTimer = dur + 0.5;
        this.dialogueStepSpeechEnd = dur;
        this.stepVoicePending = true;

        void playVoiceCue('officer_act4_whisper', {
          postDelayMs: 450,
          worldPosition: () => ({
            x: this.officerController.group.position.x,
            y: this.officerController.group.position.y + 1.25,
            z: this.officerController.group.position.z,
          }),
        }).then(() => {
          if (!this.active || this.stage !== 'interrogation_dialogue' || this.dialogueStep !== 1) {
            return;
          }
          this.officerController.setTalking(false);
          this.stepVoicePending = false;
          this.dialogueStepTimer = 0;
          this.enterDialogueStep(2);
        });
        break;
      }
      case 2: {
        // 3. Mother whispers to Officer (3D HRTF spatial audio at Mother's chair coordinates + keep room rain ducked)
        this.hooks?.onVisitorWhisperRainDuck?.(true);
        this.motherController.setTalking(true);
        const dur = getVoiceCueDurationSec('mom_act4_police_whisper');
        this.dialogueStepTimer = dur + 0.5;
        this.dialogueStepSpeechEnd = dur;
        this.stepVoicePending = true;
        this.hooks?.onHeartbeatEscalate(0.56, 0.28, thumpPos);
        this.hooks?.onCameraTremorChange?.(0.24);

        void playVoiceCue('mom_act4_police_whisper', {
          postDelayMs: 450,
          worldPosition: () => ({
            x: this.motherController.group.position.x,
            y: this.motherController.group.position.y + 1.2,
            z: this.motherController.group.position.z,
          }),
        }).then(() => {
          if (!this.active || this.stage !== 'interrogation_dialogue' || this.dialogueStep !== 2) {
            return;
          }
          this.motherController.setTalking(false);
          this.hooks?.onVisitorWhisperRainDuck?.(false);
          this.stepVoicePending = false;
          this.dialogueStepTimer = 0;
          this.enterDialogueStep(3);
        });
        break;
      }
      case 3: {
        // 4. Synchronized Mental Attack climax (audio crescendo + camera tremor + vignette + heartbeat + 2D Protagonist monologue)
        this.hooks?.onVisitorWhisperRainDuck?.(false);
        const rawDur = this.hooks?.getMentalAttackDuration?.() ?? 13.0;
        const voiceDur = getVoiceCueDurationSec('narrator_act4_madness_peak');
        const baseAttackDur =
          Number.isFinite(rawDur) && rawDur >= 6.0 && rawDur <= 22.0 ? rawDur : 13.0;
        const attackDur = Math.max(baseAttackDur, voiceDur + 0.35);
        this.mentalAttackDurationSec = attackDur;
        this.dialogueStepTimer = attackDur;
        this.dialogueStepSpeechEnd = voiceDur;
        this.stepVoicePending = true;
        this.hooks?.onMentalAttackStart?.(attackDur);
        this.hooks?.onMentalAttackProgress?.(0);

        void playVoiceCue('narrator_act4_madness_peak', { postDelayMs: 250 }).then(() => {
          if (!this.active || this.stage !== 'interrogation_dialogue' || this.dialogueStep !== 3) {
            return;
          }
          this.stepVoicePending = false;
          if (this.dialogueStepTimer <= 0) {
            this.enterDialogueStep(4);
          }
        });
        break;
      }
      case 4: {
        // 5. Mother's final revelation line («پسرم، به آینه نگاه کن...» - forced subtitle synced to exact MP3 duration)
        // Hard-cut mental_attack, duck out background music, drop tremor/heartbeat, and proceed cleanly on audio completion
        this.hooks?.onVisitorWhisperRainDuck?.(false);
        this.motherController.setTalking(true);
        const dur = getVoiceCueDurationSec('mom_act4_look_mirror');
        this.dialogueStepTimer = dur + 0.35;
        this.dialogueStepSpeechEnd = dur;
        this.stepVoicePending = true;
        this.hooks?.onCameraTremorChange?.(0);
        this.hooks?.onMotherMirrorCue?.();

        void playVoiceCue('mom_act4_look_mirror', {
          forceSubtitle: true,
          postDelayMs: 350,
          worldPosition: () => {
            this.motherController.group.updateMatrixWorld(true);
            this.motherController.group.getWorldPosition(_motherVoiceWorldPos);
            return {
              x: _motherVoiceWorldPos.x,
              y: _motherVoiceWorldPos.y + 1.2,
              z: _motherVoiceWorldPos.z,
            };
          },
        }).then(() => {
          if (!this.active || this.stage !== 'interrogation_dialogue' || this.dialogueStep !== 4) {
            return;
          }
          this.motherController.setTalking(false);
          this.stepVoicePending = false;
          this.dialogueStepTimer = 0;
          this.enterDialogueStep(5);
        });
        break;
      }
      default: {
        this.hooks?.onVisitorWhisperRainDuck?.(false);
        this.stepVoicePending = false;
        this.stage = 'awaiting_mirror_gaze';
        this.mirrorDirectGazeTimer = 0;
        this.mirrorHovered = false;
        this.motherController.setTalking(false);
        this.officerController.setTalking(false);
        this.hooks?.onCameraTremorChange?.(0);
        this.ensureBrokenMirrorAnchor();
        if (this.mirrorCueLight) {
          this.mirrorCueLight.intensity = 0.35;
        }
        this.hooks?.onInterrogationComplete?.();
        break;
      }
    }
  }

  private ensureBrokenMirrorAnchor(): void {
    if (this.mirrorAnchorReady) return;
    this.mirrorAnchorReady = true;

    let foundMirror = false;
    const root = this.bedroomGroupRef ?? this.npcGroup.parent;
    if (root) {
      root.updateMatrixWorld(true);
      let bestScore = -1;

      root.traverse((obj) => {
        if (obj === this.npcGroup || obj.name === 'act4_interrogation_npcs') return;
        let p: THREE.Object3D | null = obj.parent;
        while (p) {
          if (p === this.npcGroup) return;
          p = p.parent;
        }

        const nameLower = (obj.name || '').toLowerCase();
        const isNamedMirror =
          nameLower.includes('mirror') ||
          nameLower.includes('آینه') ||
          obj.userData?.isMirror === true ||
          obj.userData?.propId === 'covered_mirror' ||
          obj.userData?.propId === 'bedroom_broken_mirror';

        let isReflectiveMesh = false;
        if (obj instanceof THREE.Mesh) {
          const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          if (mat && 'metalness' in mat && 'roughness' in mat) {
            const std = mat as THREE.MeshStandardMaterial;
            if (std.metalness >= 0.45 && std.roughness <= 0.42 && !std.transparent) {
              isReflectiveMesh = true;
            }
          }
        }

        if (!isNamedMirror && !isReflectiveMesh) return;

        _mirrorTmpBox.setFromObject(obj);
        if (_mirrorTmpBox.isEmpty()) return;
        _mirrorTmpBox.getSize(_mirrorTmpSize);
        _mirrorTmpBox.getCenter(_mirrorTmpCenter);

        // Must sit at bedroom wall/eye height inside the bedroom bounds
        if (
          _mirrorTmpCenter.y < 4.4 ||
          _mirrorTmpCenter.y > 6.5 ||
          _mirrorTmpCenter.x < -7.65 ||
          _mirrorTmpCenter.x > -0.85 ||
          _mirrorTmpCenter.z < -25.1 ||
          _mirrorTmpCenter.z > -18.5
        ) {
          return;
        }

        const minHoriz = Math.min(_mirrorTmpSize.x, _mirrorTmpSize.z);
        if (!isNamedMirror && (minHoriz > 0.16 || _mirrorTmpSize.y < 0.42)) return;

        const score = (isNamedMirror ? 100 : 10) + _mirrorTmpSize.y * 5;
        if (score > bestScore) {
          bestScore = score;
          foundMirror = true;
          this.mirrorWorldCenter.copy(_mirrorTmpCenter);

          if (_mirrorTmpSize.x <= _mirrorTmpSize.z) {
            const sign = _mirrorTmpCenter.x < _mirrorRoomCenter.x ? 1 : -1;
            this.mirrorNormal.set(sign, 0, 0);
            this.mirrorSize.set(
              THREE.MathUtils.clamp(_mirrorTmpSize.z, 0.56, 1.05),
              THREE.MathUtils.clamp(_mirrorTmpSize.y, 0.78, 1.35),
            );
          } else {
            const sign = _mirrorTmpCenter.z < _mirrorRoomCenter.z ? 1 : -1;
            this.mirrorNormal.set(0, 0, sign);
            this.mirrorSize.set(
              THREE.MathUtils.clamp(_mirrorTmpSize.x, 0.56, 1.05),
              THREE.MathUtils.clamp(_mirrorTmpSize.y, 0.78, 1.35),
            );
          }
        }
      });
    }

    const endingGroup = new THREE.Group();
    endingGroup.name = 'act4_broken_mirror_ending';
    this.npcGroup.updateMatrixWorld(true);
    const localCenter = this.npcGroup.worldToLocal(this.mirrorWorldCenter.clone());
    endingGroup.position.copy(localCenter);

    const lookTarget = this.mirrorWorldCenter.clone().add(this.mirrorNormal);
    _mirrorLookMat.lookAt(lookTarget, this.mirrorWorldCenter, _mirrorUp);
    _mirrorLookQuat.setFromRotationMatrix(_mirrorLookMat);
    endingGroup.quaternion.copy(_mirrorLookQuat);

    const spanW = this.mirrorSize.x;
    const spanH = this.mirrorSize.y;

    // Fallback: if bedroomGroup has no named/reflective mirror mesh, build a dark cracked wall mirror
    if (!foundMirror) {
      const frameMat = new THREE.MeshStandardMaterial({
        color: 0x261a12,
        roughness: 0.78,
        metalness: 0.08,
      });
      this.ownedMats.push(frameMat);

      const glassMat = new THREE.MeshStandardMaterial({
        color: 0x1c242e,
        roughness: 0.16,
        metalness: 0.78,
      });
      this.ownedMats.push(glassMat);

      const backGeo = new THREE.BoxGeometry(spanW, spanH, 0.025);
      this.ownedGeoms.push(backGeo);
      const backMesh = new THREE.Mesh(backGeo, glassMat);
      backMesh.position.z = -0.004;
      endingGroup.add(backMesh);

      const railGeoH = new THREE.BoxGeometry(spanW + 0.08, 0.045, 0.045);
      const railGeoV = new THREE.BoxGeometry(0.045, spanH + 0.08, 0.045);
      this.ownedGeoms.push(railGeoH, railGeoV);
      [-1, 1].forEach((dir) => {
        const hBar = new THREE.Mesh(railGeoH, frameMat);
        hBar.position.set(0, dir * (spanH * 0.5 + 0.02), 0.008);
        endingGroup.add(hBar);

        const vBar = new THREE.Mesh(railGeoV, frameMat);
        vBar.position.set(dir * (spanW * 0.5 + 0.02), 0, 0.008);
        endingGroup.add(vBar);
      });
    }

    // High-detail artwork reflection plane (`mirror_ending_reflection.png`) mapped with SRGBColorSpace & inner aspect-fit framing
    const { tex: reflTex, unsubscribe } = createMirrorEndingReflectionTexture();
    this.mirrorImageUnsubscribe = unsubscribe;
    this.ownedTex.push(reflTex);

    const reflMat = new THREE.MeshStandardMaterial({
      map: reflTex,
      emissiveMap: reflTex,
      emissive: new THREE.Color(0x95b1cf),
      emissiveIntensity: 0.34,
      roughness: 0.18,
      metalness: 0.24,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.ownedMats.push(reflMat);
    this.reflectionMat = reflMat;

    const reflGroup = new THREE.Group();
    reflGroup.visible = false;
    const reflGeo = new THREE.PlaneGeometry(spanW * 0.94, spanH * 0.94);
    this.ownedGeoms.push(reflGeo);
    const reflMesh = new THREE.Mesh(reflGeo, reflMat);
    reflMesh.position.z = 0.014;
    reflMesh.renderOrder = 1;
    reflGroup.add(reflMesh);
    endingGroup.add(reflGroup);
    this.reflectionGroup = reflGroup;

    // 3D Cracked-Glass Surface & Specular Glass Sheen Layer reacting to ambient & lantern flicker over the mirror surface
    const crackedGlassTex = createCrackedMirrorGlassOverlayTexture();
    this.ownedTex.push(crackedGlassTex);
    const crackedGlassMat = new THREE.MeshStandardMaterial({
      map: crackedGlassTex,
      roughness: 0.12,
      metalness: 0.68,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });
    this.ownedMats.push(crackedGlassMat);
    const crackedGlassMesh = new THREE.Mesh(reflGeo, crackedGlassMat);
    crackedGlassMesh.position.z = 0.019;
    crackedGlassMesh.renderOrder = 2;
    endingGroup.add(crackedGlassMesh);

    // Subtle cold point light in front of mirror to cue & reveal the reflection
    // Placed in permanently visible act4LightsGroup (intensity 0) so revealing npcGroup never changes NUM_POINT_LIGHTS
    const cueLight = new THREE.PointLight(0xa2bedd, 0, 3.4, 1.5);
    cueLight.castShadow = false;
    const cueLocalPos = new THREE.Vector3(0, 0.14, 0.58)
      .applyQuaternion(endingGroup.quaternion)
      .add(endingGroup.position);
    cueLight.position.copy(cueLocalPos);
    this.act4LightsGroup.add(cueLight);
    this.mirrorCueLight = cueLight;

    // Invisible raycast hitbox for effortless [E / Click] mirror interaction
    const hitGeo = new THREE.BoxGeometry(
      Math.max(0.95, spanW + 0.34),
      Math.max(1.2, spanH + 0.3),
      0.38,
    );
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.ownedGeoms.push(hitGeo);
    this.ownedMats.push(hitMat);
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.set(0, 0, 0.08);
    hitMesh.userData.propId = 'bedroom_broken_mirror';
    endingGroup.add(hitMesh);
    this.mirrorHitMesh = hitMesh;

    this.npcGroup.add(endingGroup);
    this.mirrorEndingGroup = endingGroup;
  }

  public updateMirrorHover(
    camera: THREE.Camera,
    inBedroom: boolean,
    allowHover: boolean,
  ): boolean {
    let nextHover = false;
    if (
      this.active &&
      this.stage === 'awaiting_mirror_gaze' &&
      inBedroom &&
      allowHover &&
      this.mirrorHitMesh
    ) {
      this.mirrorHitMesh.updateMatrixWorld(true);
      _mirrorRaycaster.setFromCamera(_mirrorCenterNdc, camera);
      _mirrorRaycaster.far = 9.5;
      const hits = _mirrorRaycaster.intersectObject(this.mirrorHitMesh, false);
      _mirrorRaycaster.far = Infinity;
      nextHover = hits.length > 0;
    }

    if (nextHover !== this.mirrorHovered) {
      this.mirrorHovered = nextHover;
      return true;
    }
    return false;
  }

  public triggerMirrorEnding(): boolean {
    if (!this.active || this.stage !== 'awaiting_mirror_gaze') return false;
    this.ensureBrokenMirrorAnchor();

    this.mirrorHovered = false;
    this.stage = 'ending_mirror_reveal';
    this.endingTimer = 0;
    this.awakeningFloorboardsBroken = false;
    this.endingThemeStarted = false;
    this.morningLightProgress = 0;

    this.motherController.setTalking(false);
    this.officerController.setTalking(false);

    if (this.reflectionGroup) {
      this.reflectionGroup.visible = true;
    }
    if (this.reflectionMat) {
      this.reflectionMat.opacity = 0.05;
    }

    this.hooks?.onMirrorRevealStart?.();
    return true;
  }

  /**
   * Choice 1 — Awakening Ending (پذیرش حقیقت / پایان بیداری — رهایی):
   * Protagonist breaks down and accepts truth, floorboards burst open beneath the chair,
   * storm & heartbeat fall silent, warm morning sunlight streams in, Mother comforts him
   * with lip-sync, `/audio/ending_theme.mp3` fades in smoothly, and screen fades to epilogue.
   */
  public selectAwakeningEnding(): boolean {
    if (!this.active || this.stage !== 'awaiting_ending_choice') return false;

    this.activeEndingVariant = 'awakening';
    this.stage = 'ending_awakening_cry';
    this.endingTimer = 0;
    this.awakeningFloorboardsBroken = false;
    this.endingThemeStarted = false;
    this.morningLightProgress = 0;
    this.endingVoicePending = true;
    this.ensureMorningSunlightRig();
    if (this.morningLightGroup) {
      this.morningLightGroup.visible = true;
    }

    this.motherController.setTalking(false);
    this.officerController.setTalking(false);

    this.hooks?.onAwakeningStart?.();

    void playVoiceCue('narrator_ending1_confession', { postDelayMs: 500 }).then(() => {
      if (!this.active || this.stage !== 'ending_awakening_cry') return;
      this.stage = 'ending_mother_comfort';
      this.endingTimer = 0;
      this.motherController.setTalking(true);
      this.officerController.setTalking(false);

      void playVoiceCue('mom_ending1_awakening', {
        postDelayMs: 600,
        worldPosition: () => ({
          x: this.motherController.group.position.x,
          y: this.motherController.group.position.y + 1.2,
          z: this.motherController.group.position.z,
        }),
      }).then(() => {
        if (!this.active || this.stage !== 'ending_mother_comfort') return;
        this.motherController.setTalking(false);
        if (!this.endingThemeStarted) {
          this.endingThemeStarted = true;
          this.hooks?.onStartEndingTheme?.();
        }
        this.endingVoicePending = false;
        this.stage = 'ending_fade_to_black';
        this.endingTimer = 0;
      });
    });

    return true;
  }

  /**
   * Choice 2 — Eternal Loop Ending (انکار حقیقت / پایان حلقه ابدی — انکار):
   * Protagonist defiantly denies the mirror, camera turns back to the bedroom where
   * Mother, Officer, and the extra/floorboard chairs vanish and the Old Man sits quietly
   * in the main chair staring back, followed by lantern extinguishment, rapid dark reverb
   * fade-out into total silence, epilogue, and automatic restart of the nightmare loop.
   */
  public selectDenialEnding(): boolean {
    if (!this.active || this.stage !== 'awaiting_ending_choice') return false;

    this.activeEndingVariant = 'denial';
    this.stage = 'ending_denial_cry';
    this.endingTimer = 0;
    this.endingVoicePending = true;

    this.motherController.setTalking(false);
    this.officerController.setTalking(false);
    this.activateDenialHallucination();

    this.hooks?.onDenialStart?.();

    void playVoiceCue('narrator_ending2_denial', { postDelayMs: 400 }).then(() => {
      if (!this.active || this.stage !== 'ending_denial_cry') return;
      this.endingVoicePending = false;
      this.stage = 'ending_denial_darkness';
      this.endingTimer = 0;
      this.hooks?.onDenialLanternExtinguish?.();
    });

    return true;
  }

  private scanDenialHallucinationTargets(): void {
    if (this.denialScanCompleted) return;
    this.denialScanCompleted = true;
    this.cachedDenialHideTargets = [];
    this.cachedBedroomOldManObj = null;

    const mainChairPos =
      this.seatingConfig?.motherChair.position ?? new THREE.Vector3(-4.36, 3.85, -19.44);
    const officerChairPos = this.seatingConfig?.officerChair.position;
    const playerChairPos = this.seatingConfig?.playerChair?.position;

    if (!this.bedroomGroupRef) return;
    this.bedroomGroupRef.updateMatrixWorld(true);
    const hiddenCandidates = new Set<THREE.Object3D>();

    this.bedroomGroupRef.traverse((obj) => {
      if (obj === this.bedroomGroupRef || obj === this.npcGroup) return;
      let p: THREE.Object3D | null = obj.parent;
      while (p) {
        if (p === this.npcGroup || hiddenCandidates.has(p)) return;
        p = p.parent;
      }

      const nameLower = (obj.name || '').toLowerCase();

      // Detect any existing Old Man 3D model stored in bedroomGroup
      if (
        !this.cachedBedroomOldManObj &&
        (nameLower.includes('oldman') ||
          nameLower.includes('old_man') ||
          nameLower.includes('elder') ||
          obj.userData?.isOldMan === true)
      ) {
        this.cachedBedroomOldManObj = obj;
        return;
      }

      // Skip walls, floors, trapdoors, rugs, beds, ceilings, and lights
      if (
        obj instanceof THREE.Light ||
        nameLower.includes('floor') ||
        nameLower.includes('plank') ||
        nameLower.includes('trapdoor') ||
        nameLower.includes('wall') ||
        nameLower.includes('bed') ||
        nameLower.includes('rug') ||
        nameLower.includes('carpet') ||
        nameLower.includes('mirror') ||
        nameLower.includes('door') ||
        nameLower.includes('window')
      ) {
        return;
      }

      const isChairSizedGroup =
        obj instanceof THREE.Group || nameLower.includes('chair') || nameLower.includes('seat');
      if (!isChairSizedGroup) return;

      _mirrorTmpBox.setFromObject(obj);
      if (_mirrorTmpBox.isEmpty()) return;
      _mirrorTmpBox.getSize(_mirrorTmpSize);
      _mirrorTmpBox.getCenter(_mirrorTmpCenter);

      const maxFootprint = Math.max(_mirrorTmpSize.x, _mirrorTmpSize.z);
      if (
        _mirrorTmpSize.y < 0.42 ||
        _mirrorTmpSize.y > 1.55 ||
        maxFootprint < 0.28 ||
        maxFootprint > 1.18
      ) {
        return;
      }

      // Keep the main chair (Mother's chair) visible for the Old Man to sit in
      const distToMain = Math.hypot(
        _mirrorTmpCenter.x - mainChairPos.x,
        _mirrorTmpCenter.z - mainChairPos.z,
      );
      if (distToMain < 0.42) return;

      const nearOfficerChair =
        officerChairPos != null &&
        Math.hypot(
          _mirrorTmpCenter.x - officerChairPos.x,
          _mirrorTmpCenter.z - officerChairPos.z,
        ) < 0.52;
      const nearPlayerChair =
        playerChairPos != null &&
        Math.hypot(
          _mirrorTmpCenter.x - playerChairPos.x,
          _mirrorTmpCenter.z - playerChairPos.z,
        ) < 0.56;

      if (nearOfficerChair || nearPlayerChair) {
        hiddenCandidates.add(obj);
        this.cachedDenialHideTargets.push(obj);
      }
    });
  }

  private activateDenialHallucination(): void {
    // 1. Immediately vanish Mother and Officer from the bedroom
    this.motherController.setTalking(false);
    this.officerController.setTalking(false);
    this.motherController.group.visible = false;
    this.officerController.group.visible = false;

    const mainChairPos = this.seatingConfig?.motherChair.position ?? new THREE.Vector3(-4.36, 3.85, -19.44);
    const mainChairYaw = this.seatingConfig?.motherChair.rotationY ?? 0;
    const seatHeight = this.seatingConfig?.motherChair.seatHeight ?? DEFAULT_CHAIR_SEAT_HEIGHT;

    this.denialTargetWorldPos.set(mainChairPos.x, mainChairPos.y + seatHeight + 0.66, mainChairPos.z);
    this.denialTargetFacingYaw = mainChairYaw;

    // 2. Hide the extra visitor chair & floorboard chair (reusing pre-staged scan if available)
    if (!this.denialScanCompleted) {
      this.scanDenialHallucinationTargets();
    }
    for (let i = 0; i < this.cachedDenialHideTargets.length; i++) {
      this.cachedDenialHideTargets[i].visible = false;
    }

    // 3. Ensure any bed Old Man mesh stays hidden and reveal the detailed Old Man character model seated in the main chair
    if (this.cachedBedroomOldManObj) {
      this.cachedBedroomOldManObj.visible = false;
    }

    this.ensureDenialOldManSeatedRig(
      mainChairPos,
      mainChairYaw,
      seatHeight,
      true,
      false,
    );
  }

  private ensureDenialOldManSeatedRig(
    chairWorldPos: THREE.Vector3,
    chairYaw: number,
    seatHeight: number,
    includeFigureMeshes: boolean,
    startHidden = false,
  ): void {
    if (this.denialOldManGroup) {
      this.npcGroup.updateMatrixWorld(true);
      this.denialOldManGroup.position.copy(this.npcGroup.worldToLocal(chairWorldPos.clone()));
      this.denialOldManGroup.rotation.set(0, chairYaw, 0);
      this.denialOldManController?.setPose('seated');
      if (this.denialOldManLight) {
        const eerieLocalPos = new THREE.Vector3(0.18, seatHeight + 0.92, 0.95)
          .applyQuaternion(this.denialOldManGroup.quaternion)
          .add(this.denialOldManGroup.position);
        this.denialOldManLight.position.copy(eerieLocalPos);
      }
      if (!startHidden) {
        this.denialOldManGroup.visible = true;
        if (this.denialOldManLight) {
          this.denialOldManLight.intensity = 2.2;
        }
      }
      return;
    }

    const holder = new THREE.Group();
    holder.name = 'act4_denial_old_man_seated';
    holder.visible = !startHidden;
    this.npcGroup.updateMatrixWorld(true);
    holder.position.copy(this.npcGroup.worldToLocal(chairWorldPos.clone()));
    holder.rotation.set(0, chairYaw, 0);

    if (includeFigureMeshes) {
      const oldManCtrl = createOldManCharacter({
        pose: 'seated',
        seatHeight,
      });
      this.denialOldManController = oldManCtrl;
      holder.add(oldManCtrl.group);
    }

    // Cold eerie light grazing the Old Man's staring face until the lantern goes out
    // Placed in permanently visible act4LightsGroup (intensity 0) so revealing holder never changes NUM_POINT_LIGHTS
    const eerieLight = new THREE.PointLight(0xa4bedb, startHidden ? 0 : 2.2, 4.6, 1.6);
    eerieLight.castShadow = false;
    const eerieLocalPos = new THREE.Vector3(0.18, seatHeight + 0.92, 0.95)
      .applyQuaternion(holder.quaternion)
      .add(holder.position);
    eerieLight.position.copy(eerieLocalPos);
    this.act4LightsGroup.add(eerieLight);
    this.denialOldManLight = eerieLight;

    this.npcGroup.add(holder);
    this.denialOldManGroup = holder;
  }

  private ensureMorningSunlightRig(): void {
    if (this.morningLightGroup) return;

    const rig = new THREE.Group();
    rig.name = 'act4_morning_sunlight_rig';
    rig.visible = false;

    // Locate bedroom window dynamically if present in bedroomGroupRef; otherwise use exterior west wall
    const windowWorldPos = new THREE.Vector3(-7.1, 6.08, -21.55);
    const roomFloorTarget = new THREE.Vector3(-3.9, 4.35, -20.2);

    if (this.bedroomGroupRef) {
      this.bedroomGroupRef.updateMatrixWorld(true);
      let foundWindow = false;
      this.bedroomGroupRef.traverse((obj) => {
        if (foundWindow) return;
        const nameLower = (obj.name || '').toLowerCase();
        if (
          nameLower.includes('window') ||
          nameLower.includes('panjere') ||
          nameLower.includes('shutter')
        ) {
          _mirrorTmpBox.setFromObject(obj);
          if (!_mirrorTmpBox.isEmpty()) {
            _mirrorTmpBox.getCenter(_mirrorTmpCenter);
            if (_mirrorTmpCenter.y >= 4.7 && _mirrorTmpCenter.y <= 7.2) {
              windowWorldPos.copy(_mirrorTmpCenter);
              foundWindow = true;
            }
          }
        }
      });
    }

    this.npcGroup.updateMatrixWorld(true);
    const localWin = this.npcGroup.worldToLocal(windowWorldPos.clone());
    const localTarget = this.npcGroup.worldToLocal(roomFloorTarget.clone());

    const sunTarget = new THREE.Object3D();
    sunTarget.position.copy(localTarget);
    this.act4LightsGroup.add(sunTarget);

    const sunSpot = new THREE.SpotLight(0xffe0ad, 0, 20, Math.PI * 0.34, 0.88, 1.15);
    sunSpot.castShadow = false;
    sunSpot.position.copy(localWin);
    sunSpot.target = sunTarget;
    this.act4LightsGroup.add(sunSpot);
    this.morningSunSpot = sunSpot;

    const fillLight = new THREE.PointLight(0xffebc8, 0, 16, 1.3);
    fillLight.castShadow = false;
    fillLight.position.copy(
      this.npcGroup.worldToLocal(new THREE.Vector3(-3.95, 6.15, -20.45)),
    );
    this.act4LightsGroup.add(fillLight);
    this.morningFillLight = fillLight;

    // Soft volumetric golden sunbeam planes streaming diagonally from the bedroom window
    const beamCanvas = document.createElement('canvas');
    beamCanvas.width = 128;
    beamCanvas.height = 256;
    const bctx = beamCanvas.getContext('2d')!;
    const grad = bctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, 'rgba(255, 232, 185, 0.0)');
    grad.addColorStop(0.14, 'rgba(255, 228, 175, 0.65)');
    grad.addColorStop(0.58, 'rgba(255, 222, 162, 0.24)');
    grad.addColorStop(1, 'rgba(255, 214, 148, 0.0)');
    bctx.fillStyle = grad;
    bctx.fillRect(0, 0, 128, 256);

    const horizFade = bctx.createLinearGradient(0, 0, 128, 0);
    horizFade.addColorStop(0, 'rgba(0,0,0,1)');
    horizFade.addColorStop(0.25, 'rgba(0,0,0,0)');
    horizFade.addColorStop(0.75, 'rgba(0,0,0,0)');
    horizFade.addColorStop(1, 'rgba(0,0,0,1)');
    bctx.globalCompositeOperation = 'destination-out';
    bctx.fillStyle = horizFade;
    bctx.fillRect(0, 0, 128, 256);

    const beamTex = new THREE.CanvasTexture(beamCanvas);
    beamTex.colorSpace = THREE.SRGBColorSpace;
    this.ownedTex.push(beamTex);

    const beamDir = new THREE.Vector3().subVectors(localTarget, localWin);
    const beamLen = Math.max(2.4, beamDir.length());
    const beamMid = new THREE.Vector3().addVectors(localWin, localTarget).multiplyScalar(0.5);

    const beamPivot = new THREE.Group();
    beamPivot.position.copy(beamMid);
    const beamQuat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, -1, 0),
      beamDir.clone().normalize(),
    );
    beamPivot.quaternion.copy(beamQuat);

    const beamGeo = new THREE.PlaneGeometry(1.75, beamLen);
    this.ownedGeoms.push(beamGeo);

    this.morningBeamMats = [];
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: beamTex,
        color: 0xffe4b2,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      this.ownedMats.push(mat);
      this.morningBeamMats.push(mat);
      const plane = new THREE.Mesh(beamGeo, mat);
      plane.rotation.y = i === 0 ? 0.35 : -0.65;
      beamPivot.add(plane);
    }

    rig.add(beamPivot);
    this.npcGroup.add(rig);
    this.morningLightGroup = rig;
  }

  private applyMorningSunlight(progress: number): void {
    const p = THREE.MathUtils.clamp(progress, 0, 1);
    const eased = 1 - Math.pow(1 - p, 2.2);

    if (this.morningSunSpot) {
      this.morningSunSpot.intensity = eased * 18.5;
    }
    if (this.morningFillLight) {
      this.morningFillLight.intensity = eased * 5.2;
    }
    for (let i = 0; i < this.morningBeamMats.length; i++) {
      this.morningBeamMats[i].opacity = eased * 0.24;
    }
    this.hooks?.onMorningLightChange?.(eased);
  }

  public getEndingCameraOverride(
    outPos: THREE.Vector3,
    outLook: THREE.Vector3,
  ): boolean {
    if (!this.active || !this.isEndingCameraLocked()) return false;

    if (this.stage === 'ending_mirror_reveal' || this.stage === 'awaiting_ending_choice') {
      outPos
        .copy(this.mirrorWorldCenter)
        .addScaledVector(this.mirrorNormal, 1.15);
      outPos.x = THREE.MathUtils.clamp(outPos.x, -7.0, -1.45);
      outPos.y = THREE.MathUtils.clamp(this.mirrorWorldCenter.y - 0.04, 4.9, 5.65);
      outPos.z = THREE.MathUtils.clamp(outPos.z, -24.35, -19.25);

      outLook.copy(this.mirrorWorldCenter);
      outLook.y += 0.04;
      return true;
    }

    if (this.stage === 'ending_awakening_cry') {
      const trapSpot = this.seatingConfig?.playerChair?.position;
      const tx = trapSpot ? trapSpot.x : -3.9;
      const ty = trapSpot ? trapSpot.y : 3.85;
      const tz = trapSpot ? trapSpot.z : -20.8;

      outPos.set(
        THREE.MathUtils.clamp(tx + 0.58, -6.9, -1.5),
        ty + 1.54,
        THREE.MathUtils.clamp(tz + 0.92, -24.3, -19.2),
      );
      outLook.set(tx, ty + 0.08, tz);
      return true;
    }

    if (this.stage === 'ending_denial_cry' || this.stage === 'ending_denial_darkness') {
      // Swing camera back from the cracked mirror to confront the Old Man seated in the main chair
      const fwdX = Math.sin(this.denialTargetFacingYaw);
      const fwdZ = Math.cos(this.denialTargetFacingYaw);
      outPos.set(
        THREE.MathUtils.clamp(this.denialTargetWorldPos.x + fwdX * 1.72, -6.9, -1.5),
        this.denialTargetWorldPos.y + 0.16,
        THREE.MathUtils.clamp(this.denialTargetWorldPos.z + fwdZ * 1.72, -24.3, -19.2),
      );
      outLook.copy(this.denialTargetWorldPos);
      return true;
    }

    // ending_mother_comfort / ending_fade_to_black / ending_complete:
    // Warm intimate framing of Mother bathed in golden morning sunlight
    const mPos = this.motherController.group.position;
    const mYaw = this.motherController.group.rotation.y;
    const fwdX = Math.sin(mYaw);
    const fwdZ = Math.cos(mYaw);

    outPos.set(
      THREE.MathUtils.clamp(mPos.x + fwdX * 1.48, -6.9, -1.5),
      mPos.y + 1.24,
      THREE.MathUtils.clamp(mPos.z + fwdZ * 1.48, -24.3, -19.2),
    );
    outLook.set(mPos.x, mPos.y + 1.12, mPos.z);
    return true;
  }

  private advanceActorAlongPath(
    controller: MotherController | OfficerController,
    nav: ActorNavState,
    waypoints: THREE.Vector3[],
    speed: number,
    targetChairRotY: number,
    dt: number,
  ): void {
    const pos = controller.group.position;

    if (nav.arrivedAtChair) {
      if (!nav.alignedForSit) {
        controller.group.rotation.y = this.dampAngle(
          controller.group.rotation.y,
          targetChairRotY,
          14,
          dt,
        );
        const angleDiff = Math.abs(
          this.shortestAngleDiff(controller.group.rotation.y, targetChairRotY),
        );
        if (angleDiff < 0.06) {
          controller.group.rotation.y = targetChairRotY;
          nav.alignedForSit = true;
          controller.setState('sitting_down');
        }
      }
      return;
    }

    if (nav.waypointIdx >= waypoints.length) {
      nav.arrivedAtChair = true;
      return;
    }

    const target = waypoints[nav.waypointIdx];
    const dx = target.x - pos.x;
    const dz = target.z - pos.z;
    const distSq = dx * dx + dz * dz;
    const isFinal = nav.waypointIdx === waypoints.length - 1;
    const threshold = isFinal ? 0.045 : 0.14;

    if (distSq <= threshold * threshold) {
      if (isFinal) {
        pos.copy(target);
        nav.waypointIdx = waypoints.length;
        nav.arrivedAtChair = true;
        if (nav.isWalkingState) {
          nav.isWalkingState = false;
          controller.setState('idle');
        }
        return;
      }
      nav.waypointIdx += 1;
      return;
    }

    if (!nav.isWalkingState) {
      nav.isWalkingState = true;
      controller.setState('walk');
    }

    const dist = Math.sqrt(distSq);
    const step = Math.min(dist, speed * dt);
    pos.x += (dx / dist) * step;
    pos.z += (dz / dist) * step;
    pos.y = THREE.MathUtils.lerp(pos.y, target.y, Math.min(1, dt * 8));

    // Emit true 3D HRTF wooden footsteps synchronized with each character's walk cadence
    nav.stepTimer -= dt;
    if (nav.stepTimer <= 0) {
      const isOfficer = controller === this.officerController;
      nav.stepTimer = isOfficer ? 0.52 : 0.58;
      soundManager.playOnObject('npc_footstep', controller.group, {
        profile: 'footstep',
        volumeScale: isOfficer ? 0.85 : 0.62,
        detuneOffsetCents: isOfficer ? -90 : 120,
      });
    }

    const moveYaw = Math.atan2(dx, dz);
    controller.group.rotation.y = this.dampAngle(controller.group.rotation.y, moveYaw, 9, dt);
  }

  private shortestAngleDiff(current: number, target: number): number {
    let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return diff;
  }

  private dampAngle(current: number, target: number, lambda: number, dt: number): number {
    return current + this.shortestAngleDiff(current, target) * (1 - Math.exp(-lambda * dt));
  }

  public update(dt: number, _elapsed: number): void {
    if (!this.active) return;

    const gameplayActive = this.hooks?.isGameplayActive ? this.hooks.isGameplayActive() : true;

    if (gameplayActive) {
      if (this.stage === 'awaiting_welcome_speech') {
        this.welcomeSpeechTimer = Math.max(0, this.welcomeSpeechTimer - dt);
        const totalDur = Math.max(1.0, this.welcomeSpeechTotalDurationSec);
        const speechProgress = THREE.MathUtils.clamp(
          1 - this.welcomeSpeechTimer / totalDur,
          0,
          this.stepVoicePending ? 0.985 : 1,
        );
        this.hooks?.onWelcomeSpeechProgress?.(speechProgress, dt);
        if (!this.stepVoicePending && this.welcomeSpeechTimer <= 0) {
          this.welcomeSpeechTimer = 0;
          this.hooks?.onWelcomeSpeechComplete();
        }
      } else if (this.stage === 'at_front_door' && this.doorWaitTimer > 0) {
        this.doorWaitTimer -= dt;
        if (this.doorWaitTimer <= 0) {
          this.stage = 'walking_to_bedroom';
        }
      } else if (this.stage === 'walking_to_bedroom') {
        const oChairRot = this.seatingConfig?.officerChair.rotationY ?? Math.PI;
        const mChairRot = this.seatingConfig?.motherChair.rotationY ?? Math.PI;

        this.advanceActorAlongPath(
          this.officerController,
          this.officerNav,
          this.officerWaypoints,
          1.38,
          oChairRot,
          dt,
        );

        if (this.motherStartDelay > 0) {
          this.motherStartDelay -= dt;
        } else {
          this.advanceActorAlongPath(
            this.motherController,
            this.motherNav,
            this.motherWaypoints,
            1.24,
            mChairRot,
            dt,
          );
        }

        if (this.officerNav.alignedForSit && this.motherNav.alignedForSit) {
          this.stage = 'seated_in_bedroom';
          this.visitorsSettleTimer = VISITORS_SETTLE_DELAY_SEC;
          this.visitorsSettled = false;
          this.hooks?.onVisitorsSeated?.();
        }
      } else if (this.stage === 'seated_in_bedroom') {
        if (!this.visitorsSettled) {
          this.visitorsSettleTimer -= dt;
          if (this.visitorsSettleTimer <= 0) {
            this.visitorsSettled = true;
            this.motherController.setState('seated');
            this.officerController.setState('seated');
          }
        }
        if (this.visitorsSettled && this.playerSeated) {
          this.beginInterrogationSequence();
        }
      } else if (this.stage === 'interrogation_dialogue') {
        this.dialogueStepTimer -= dt;
        if (this.dialogueStep === 3) {
          const attackDur = Math.max(0.1, this.mentalAttackDurationSec);
          const progress = THREE.MathUtils.clamp(1 - this.dialogueStepTimer / attackDur, 0, 1);
          this.hooks?.onMentalAttackProgress?.(progress);
        }

        // End lip-sync cleanly when the spoken subtitle duration elapses
        if (
          !this.stepSpeechEnded &&
          !this.stepVoicePending &&
          this.dialogueStepTimer <= this.dialogueStepTimerOffsetStop()
        ) {
          this.stepSpeechEnded = true;
          this.motherController.setTalking(false);
          this.officerController.setTalking(false);
        }

        if (!this.stepVoicePending && this.dialogueStepTimer <= 0) {
          this.enterDialogueStep(this.dialogueStep + 1);
        }
      } else if (this.stage === 'awaiting_mirror_gaze') {
        if (this.mirrorCueLight) {
          this.mirrorCueLight.intensity = 0.32 + Math.sin(_elapsed * 2.4) * 0.08;
        }
      } else if (this.stage === 'ending_mirror_reveal') {
        this.endingTimer += dt;
        const revealAlpha = Math.min(1, this.endingTimer / 0.9);
        if (this.reflectionMat) {
          this.reflectionMat.opacity = revealAlpha * 0.96;
        }
        if (this.mirrorCueLight) {
          const flicker =
            1 + Math.sin(_elapsed * 6.2) * 0.035 + Math.cos(_elapsed * 13.7) * 0.02;
          this.mirrorCueLight.intensity =
            THREE.MathUtils.lerp(0.35, 2.35, revealAlpha) * flicker;
        }

        if (this.endingTimer >= 2.05) {
          this.stage = 'awaiting_ending_choice';
          this.endingTimer = 0;
          this.hooks?.onEndingChoiceReady?.();
        }
      } else if (this.stage === 'awaiting_ending_choice') {
        if (this.mirrorCueLight) {
          const lanternShimmer =
            Math.sin(_elapsed * 1.9) * 0.16 +
            Math.sin(_elapsed * 7.4) * 0.045 +
            Math.cos(_elapsed * 14.3) * 0.025;
          this.mirrorCueLight.intensity = 2.15 + lanternShimmer;
        }
      } else if (this.stage === 'ending_awakening_cry') {
        this.endingTimer += dt;
        if (!this.awakeningFloorboardsBroken && this.endingTimer >= 0.35) {
          this.awakeningFloorboardsBroken = true;
          this.hooks?.onAwakeningBreakFloorboards?.();
        }
        if (this.mirrorCueLight) {
          this.mirrorCueLight.intensity = Math.max(0, 2.15 * (1 - this.endingTimer / 1.4));
        }

        // Smooth dawn transition begins during the cry and completes during Mother's comfort
        this.morningLightProgress = Math.min(1, this.morningLightProgress + dt / 8.5);
        this.applyMorningSunlight(this.morningLightProgress);
      } else if (this.stage === 'ending_mother_comfort') {
        this.endingTimer += dt;
        this.morningLightProgress = Math.min(1, this.morningLightProgress + dt / 6.5);
        this.applyMorningSunlight(this.morningLightProgress);

        if (!this.endingThemeStarted && this.endingTimer >= 3.2) {
          this.endingThemeStarted = true;
          this.hooks?.onStartEndingTheme?.();
        }
      } else if (this.stage === 'ending_fade_to_black') {
        this.endingTimer += dt;
        const fade = Math.min(1, this.endingTimer / 3.0);
        this.hooks?.onEndingFadeChange?.(fade);
        if (this.endingTimer >= 3.15) {
          this.stage = 'ending_complete';
          this.hooks?.onEndingSequenceFinished?.('awakening');
        }
      } else if (this.stage === 'ending_denial_cry') {
        this.endingTimer += dt;
        if (this.mirrorCueLight) {
          this.mirrorCueLight.intensity = Math.max(0, 2.15 * (1 - this.endingTimer / 0.85));
        }
        if (this.denialOldManLight) {
          const pulse = 2.0 + Math.sin(_elapsed * 3.8) * 0.24;
          this.denialOldManLight.intensity = pulse * Math.min(1, this.endingTimer / 0.65);
        }
      } else if (this.stage === 'ending_denial_darkness') {
        this.endingTimer += dt;
        const rapidFade = Math.min(1, this.endingTimer / 0.52);
        if (this.denialOldManLight) {
          this.denialOldManLight.intensity = Math.max(0, 2.2 * (1 - this.endingTimer / 0.35));
        }
        this.hooks?.onEndingFadeChange?.(rapidFade);
        if (this.endingTimer >= 0.75) {
          this.stage = 'ending_complete';
          this.hooks?.onEndingSequenceFinished?.('denial');
        }
      }
    }

    this.motherController.update(dt);
    this.officerController.update(dt);
    if (this.denialOldManGroup?.visible) {
      this.denialOldManController?.update(dt);
    }
  }

  /**
   * Direct-gaze check so looking directly into the broken mirror from the chair
   * or nearby smoothly triggers the mirror reflection inspection without walking across the room.
   */
  public checkCloseMirrorGaze(camera: THREE.Camera, dt: number): void {
    if (!this.active || this.stage !== 'awaiting_mirror_gaze') return;
    if (!(this.hooks?.isGameplayActive?.() ?? true)) return;

    const dist = camera.position.distanceTo(this.mirrorWorldCenter);
    const maxDist = this.playerSeated ? 6.8 : 2.8;
    if (dist <= maxDist) {
      camera.getWorldDirection(_mirrorCamDir);
      _mirrorToTarget.subVectors(this.mirrorWorldCenter, camera.position).normalize();
      if (_mirrorCamDir.dot(_mirrorToTarget) >= 0.85) {
        this.mirrorDirectGazeTimer += dt;
        if (this.mirrorDirectGazeTimer >= 0.9) {
          this.triggerMirrorEnding();
        }
        return;
      }
    }
    this.mirrorDirectGazeTimer = Math.max(0, this.mirrorDirectGazeTimer - dt * 1.5);
  }

  private dialogueStepTimerOffsetStop(): number {
    switch (this.dialogueStep) {
      case 1:
        return 8.4 - this.dialogueStepSpeechEnd;
      case 2:
        return 8.0 - this.dialogueStepSpeechEnd;
      case 3:
        return Math.max(0, this.mentalAttackDurationSec - this.dialogueStepSpeechEnd);
      case 4:
        return 0.35;
      default:
        return 0;
    }
  }

  public dispose(): void {
    soundManager.detachFromObject(this.npcGroup);
    if (this.mirrorEndingGroup) {
      soundManager.detachFromObject(this.mirrorEndingGroup);
    }
    this.motherController.setTalking(false);
    this.officerController.setTalking(false);
    this.motherController.dispose();
    this.officerController.dispose();
    this.hooks = null;
    if (this.mirrorEndingGroup && this.mirrorEndingGroup.parent) {
      this.mirrorEndingGroup.parent.remove(this.mirrorEndingGroup);
    }
    this.mirrorEndingGroup = null;
    this.mirrorHitMesh = null;
    this.mirrorCueLight = null;
    this.reflectionMat = null;
    this.reflectionGroup = null;
    if (this.morningLightGroup && this.morningLightGroup.parent) {
      this.morningLightGroup.parent.remove(this.morningLightGroup);
    }
    this.morningLightGroup = null;
    this.morningSunSpot = null;
    this.morningFillLight = null;
    this.morningBeamMats = [];
    if (this.denialOldManController) {
      this.denialOldManController.dispose();
      this.denialOldManController = null;
    }
    if (this.denialOldManGroup && this.denialOldManGroup.parent) {
      this.denialOldManGroup.parent.remove(this.denialOldManGroup);
    }
    this.denialOldManGroup = null;
    this.denialOldManLight = null;
    this.cachedDenialHideTargets = [];
    this.cachedBedroomOldManObj = null;
    for (const g of this.ownedGeoms) g.dispose();
    for (const m of this.ownedMats) m.dispose();
    for (const t of this.ownedTex) t.dispose();
    this.ownedGeoms = [];
    this.ownedMats = [];
    this.ownedTex = [];
    if (this.mirrorImageUnsubscribe) {
      this.mirrorImageUnsubscribe();
      this.mirrorImageUnsubscribe = null;
    }
    if (this.npcGroup.parent) {
      this.npcGroup.parent.remove(this.npcGroup);
    }
  }
}

export function createAct4Interrogation(
  seatingConfig?: Act4SeatingConfig,
): Act4InterrogationController {
  return new Act4InterrogationController(seatingConfig);
}
