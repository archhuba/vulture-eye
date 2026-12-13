import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { AudioManager, type AmbientZone, type DoorPositionalTarget } from './audio';
import { createInspectionStage, type InspectStage } from './inspectables3d';
import {
  createJigsawStage,
  STARTER_JIGSAW_PIECES,
  type CollectedScrapsMask,
  type JigsawStage,
} from './jigsawStage';
import { buildAct2Kitchen, type KitchenRoomResult } from './kitchenBuilder';
import { KITCHEN_STEP2_COPY } from './kitchen/kitchenCopy';
import { createHeldLantern, type HeldLanternRig } from './lantern';
import { COPY } from './localization';
import { triggerDevActSkip } from './core/devSkip';
import { CanvasRotationPuzzle } from './core/canvasRotationPuzzle';
import { ChessEndgamePuzzle } from './core/chessEndgamePuzzle';
import { FloorboardRiddlePuzzle } from './core/floorboardRiddlePuzzle';
import {
  HintSystem,
  isHintItemId,
  type HintDetectionContext,
} from './core/hintSystem';
import { InteractionSystem, type HoverPromptContext } from './core/interactionSystem';
import { InventorySystem } from './core/inventorySystem';
import { NonEuclideanLivingRoomController } from './core/nonEuclideanLivingRoom';
import { OldManClimaxController } from './core/oldManClimax';
import {
  formatKeyHint,
  isActionKeyPressed,
  isGameplayKeyCode,
  isGuardedModifierOrTabCode,
  KEYBINDS_CHANGED_EVENT,
  KEYBINDS_STORAGE_KEY,
  loadKeybinds,
  matchesActionCode,
  type KeybindsMap,
} from './core/keybinds';
import { PlayerController, type PlayerCollisionContext } from './core/playerController';
import {
  PredictiveStager,
  startUpfrontNetworkCache,
  type NetworkAssetCacheHandle,
  type StagingPriority,
} from './core/predictiveStager';
import {
  saveManager,
  type CheckpointSaveData,
  type SaveActNumber,
} from './core/saveManager';
import { soundManager } from './core/soundManager';
import {
  getVoiceCueDurationSec,
  pauseActiveVoice,
  playVoiceCue,
  resumeActiveVoice,
  runLockedSequence,
  setVoiceBusVolume,
  setVoiceEventHooks,
  stopActiveVoice,
} from './core/voiceDialogueManager';
import { buildAct1LivingRoom, type AABB2D, type Act1RoomResult } from './roomBuilder';
import {
  buildPostBedroomStraightHallway,
  type PostBedroomHallwayResult,
} from './rooms/hallwayBuilder';
import {
  disposeLivingRoomCctvVideo,
  getLivingRoomHallwayDoorMesh,
  setLivingRoomCctvAudio,
  setLivingRoomCctvCallbacks,
  setLivingRoomCctvPaused,
  setLivingRoomFireplaceAudio,
  warmUpLivingRoomCctvVideo,
} from './rooms/livingRoomBuilder';
import {
  buildAct3OldManBedroom,
  type OldManBedroomResult,
} from './rooms/oldManRoomBuilder';
import { buildAct3Stairwell, type StairwellResult } from './rooms/stairwellBuilder';
import { buildAct2Study, type StudyRoomResult } from './studyBuilder';
import {
  createProceduralTextures,
  createProceduralTexturesAsync,
  type ProceduralTexturePack,
} from './textures';
import { resolveCaseObjectiveStage, ZoneManager } from './zoneManager';
import {
  detectAutoGraphicsTier,
  GRAPHICS_TIER_PROFILES,
  resolveGraphicsQuality,
} from './core/graphicsQuality';
import type {
  ActiveInspection3D,
  EndingRunStats,
  GamePhase,
  GameSettings,
  GraphicsApplyProgress,
  HintPuzzleId,
  HoveredPropInfo,
  HudSnapshot,
  Inspect3DItemId,
  Language,
  LanternMode,
  PreGameOptions,
  PropId,
  ResolvedGraphicsQuality,
  SubtitleState,
} from './types';

interface DroppedItemRecord {
  id: Inspect3DItemId;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  isClimaxItem: boolean;
  worldPos: THREE.Vector3;
}

const HorrorPostShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uStress: { value: 0 },
    uRadialBlur: { value: 0 },
    uGlitch: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uStress;
    uniform float uRadialBlur;
    uniform float uGlitch;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      // Subtle curved edge lens warp (keeps center clear for raycast reticle)
      vec2 centered = vUv * 2.0 - 1.0;
      float r2 = dot(centered, centered);
      vec2 curvedUv = centered * (1.0 + 0.026 * r2) * 0.5 + 0.5;

      if (curvedUv.x < 0.0 || curvedUv.x > 1.0 || curvedUv.y < 0.0 || curvedUv.y > 1.0) {
        gl_FragColor = vec4(0.012, 0.015, 0.02, 1.0);
        return;
      }

      if (uGlitch > 0.001) {
        float sliceY = floor(curvedUv.y * 28.0);
        float tearNoise = hash12(vec2(sliceY, floor(uTime * 48.0)));
        float tearMask = step(0.62, tearNoise);
        curvedUv.x += (tearNoise - 0.5) * 0.075 * uGlitch * tearMask;
        curvedUv.y += sin(uTime * 110.0) * 0.006 * uGlitch;
      }

      // Subtle peripheral optical dispersion (boosted during jumpscare glitch)
      float ca = (0.0009 + uStress * 0.0014 + uRadialBlur * 0.0022) * r2 + uGlitch * 0.016;
      vec2 caOffset = centered * ca + vec2(uGlitch * 0.012, 0.0);
      float r = texture2D(tDiffuse, clamp(curvedUv + caOffset, 0.0, 1.0)).r;
      vec4 base = texture2D(tDiffuse, clamp(curvedUv, 0.0, 1.0));
      float b = texture2D(tDiffuse, clamp(curvedUv - caOffset, 0.0, 1.0)).b;
      vec3 col = vec3(r, base.g, b);

      // Dynamic radial edge blur during Camera Dive
      if (uRadialBlur > 0.001) {
        float edgeMask = smoothstep(0.18, 1.05, length(centered));
        vec3 blurAcc = col;
        float stepAmt = uRadialBlur * 0.024 * edgeMask;
        for (int i = 1; i <= 5; i++) {
          vec2 uvOff = centered * (float(i) * stepAmt);
          blurAcc += texture2D(tDiffuse, clamp(curvedUv - uvOff, 0.0, 1.0)).rgb;
        }
        col = mix(col, blurAcc / 6.0, clamp(uRadialBlur * 0.92 * edgeMask, 0.0, 0.9));
      }

      // Animated 35mm celluloid film grain in perceptual sRGB space
      float frameStep = floor(uTime * 24.0);
      float g1 = hash12(curvedUv * vec2(1280.0, 720.0) + frameStep * vec2(17.13, 31.7));
      float g2 = hash12(curvedUv * vec2(640.0, 360.0) - frameStep * vec2(11.3, 23.9));
      float grain = (g1 * 0.65 + g2 * 0.35) - 0.5;
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      float grainAmp = (0.022 + uStress * 0.014 + uGlitch * 0.14) * smoothstep(0.0, 0.18, lum + 0.06) * (1.0 - lum * 0.25);
      col = clamp(col + vec3(grain * grainAmp), 0.0, 1.0);

      // Dark curved superellipse screen vignette
      vec2 sq = abs(centered);
      float superDist = pow(pow(sq.x, 2.35) + pow(sq.y, 2.35), 1.0 / 2.35);
      float curvedVignette = smoothstep(1.16, 0.44, superDist);
      col *= mix(0.24 - uStress * 0.1, 1.0, curvedVignette);

      gl_FragColor = vec4(col, base.a);
    }
  `,
};

const _beamOrigin = new THREE.Vector3();
const _beamDir = new THREE.Vector3();
const _doorCenter = new THREE.Vector3();
const _toDoor = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

export type MenuCameraView = 'main' | 'settings' | 'controls' | 'about';

const _menuBasePos = new THREE.Vector3(3.5, 2.2, 4.8);
const _menuLookBase = new THREE.Vector3(-1.35, 1.42, -2.15);

const MENU_VIEWPOINTS: Record<
  MenuCameraView,
  { pos: THREE.Vector3; look: THREE.Vector3; swayScale: number }
> = {
  main: {
    pos: _menuBasePos,
    look: _menuLookBase,
    swayScale: 1.0,
  },
  // Living Room Brick Fireplace (شومینه) at (-4.62, 0.35, -3.4) with warm ember glow framed behind Settings
  settings: {
    pos: new THREE.Vector3(-1.55, 1.36, -1.85),
    look: new THREE.Vector3(-4.55, 1.02, -3.42),
    swayScale: 0.28,
  },
  // Vintage CRT Television (-4.1, 0.86, 4.65) with subtle static glow framed on left side
  controls: {
    pos: new THREE.Vector3(-2.45, 1.16, 3.22),
    look: new THREE.Vector3(-4.69, 0.88, 3.97),
    swayScale: 0.32,
  },
  // Mid-corridor inside dark Main Hallway Hub looking down the shadowy corridor
  about: {
    pos: new THREE.Vector3(-0.12, 1.78, -8.65),
    look: new THREE.Vector3(0.62, 1.62, -12.2),
    swayScale: 0.45,
  },
};

const _menuCamPos = new THREE.Vector3();
const _menuLookTarget = new THREE.Vector3();
const _menuMat = new THREE.Matrix4();
const _menuQuat = new THREE.Quaternion();

// Pre-allocated cubic Bezier waypoints for smooth zero-GC doorway fly-through
const _flyP0 = new THREE.Vector3();
const _flyP1 = new THREE.Vector3();
const _flyP2 = new THREE.Vector3();
const _flyP3 = new THREE.Vector3();
const _flyL0 = new THREE.Vector3();
const _flyL1 = new THREE.Vector3();
const _flyL2 = new THREE.Vector3();
const _flyL3 = new THREE.Vector3();

function evalCubicBezier(
  out: THREE.Vector3,
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  p3: THREE.Vector3,
  t: number,
) {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  const c1 = 3 * uu * t;
  const c2 = 3 * u * tt;
  out.set(
    uuu * p0.x + c1 * p1.x + c2 * p2.x + ttt * p3.x,
    uuu * p0.y + c1 * p1.y + c2 * p2.y + ttt * p3.y,
    uuu * p0.z + c1 * p1.z + c2 * p2.z + ttt * p3.z,
  );
}

const _diveStartPos = new THREE.Vector3();
const _diveEndPos = new THREE.Vector3(0, 1.65, 3.3);
const _diveStartQuat = new THREE.Quaternion();
const _diveEndQuat = new THREE.Quaternion().setFromEuler(
  new THREE.Euler(-0.04, 0, 0, 'YXZ'),
);
const _diveQuat = new THREE.Quaternion();
const _dipQuat = new THREE.Quaternion();
const _dipEuler = new THREE.Euler();

function expEaseInOut(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const k = 7.0;
  const eMin = Math.exp(-k * 0.5);
  const denom = 1 - eMin;
  return t < 0.5
    ? (0.5 * (Math.exp(k * (t - 0.5)) - eMin)) / denom
    : 1 - (0.5 * (Math.exp(k * (0.5 - t)) - eMin)) / denom;
}

export class CheshmEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private renderer!: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private horrorPass: ShaderPass | null = null;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private hemiLight!: THREE.HemisphereLight;
  private textures!: ProceduralTexturePack;
  private room!: Act1RoomResult;
  private study!: StudyRoomResult;
  private kitchen!: KitchenRoomResult;
  private stairwell!: StairwellResult;
  private oldManRoom!: OldManBedroomResult;
  private zoneManager = new ZoneManager();
  private allInteractables: THREE.Object3D[] = [];
  private livingRoomChairVelocity = 0;
  private lantern!: HeldLanternRig;
  private inspectStage!: InspectStage;
  private jigsawStage!: JigsawStage;
  private oldManRig!: {
    group: THREE.Group;
    setActive: (active: boolean) => void;
    update: (activeElapsed: number, dt?: number) => void;
    setMirrorReveal: (mount: THREE.Object3D | null, active: boolean, dt?: number) => void;
    dispose: () => void;
  };
  private canvasPuzzle: CanvasRotationPuzzle | null = null;
  private chessPuzzle!: ChessEndgamePuzzle;
  private floorboardPuzzle!: FloorboardRiddlePuzzle;
  private oldManClimax!: OldManClimaxController;
  private predictiveStager!: PredictiveStager;
  private networkCacheHandle: NetworkAssetCacheHandle | null = null;
  private readonly prestagedMilestones = new Set<string>();
  private readonly prestagedInspectItems = new Set<Inspect3DItemId>();
  private nonEuclideanLivingRoom: NonEuclideanLivingRoomController | null = null;
  private postBedroomHallway: PostBedroomHallwayResult | null = null;
  private previousZonesUnloaded = false;
  private floorboardBurialRequired = true;
  private floorboardBurialCompleted = false;
  private narrativeTime: '3:00 AM' | '4:00 AM' = '3:00 AM';
  private postBedroomHallwayMounted = false;
  private postBedroomDoorUnlockScheduled = false;
  private postBedroomDoorUnlockTimer = -1;
  private inPostBedroomHallway = false;
  private hallwayCollapseAppliedShiftX = 0;
  private hallwayCollapseBedroomDoorOpened = false;
  private hallwayCollapseSpanGroup: THREE.Group | null = null;
  private hallwayCollapseMidPropsGroup: THREE.Group | null = null;
  private hallwayCollapseEastGroup: THREE.Group | null = null;
  private cachedOpenBedroomColliders: OldManBedroomResult['colliders'] | null = null;
  private act4PlayerChairHovered = false;
  private act4PlayerSeated = false;
  private act4SeatOrientTimer = 0;
  private act4StandingUpTimer = 0;
  private act4HeartbeatIntensity = 0;
  private act4CameraTremor = 0;
  private act4FloorThumpTimer = 0;
  private act4MentalAttackActive = false;
  private afterOldManDeathMusicStarted = false;
  private readonly act4VisitorsLookTmp = new THREE.Vector3();
  private isFinalDoorViewLocked = false;
  private readonly finalDoorLookTargetTmp = new THREE.Vector3();
  private readonly finalDoorLookMatTmp = new THREE.Matrix4();
  private readonly finalDoorLookQuatTmp = new THREE.Quaternion();
  private readonly finalDoorCamQuatTmp = new THREE.Quaternion();
  private readonly finalDoorEulerTmp = new THREE.Euler(0, 0, 0, 'YXZ');
  private endingCameraOverride = false;
  private endingSilenceActive = false;
  private endingFade = 0;
  private endingVariant: 'awakening' | 'denial' | null = null;
  private accumulatedPlayTimeSeconds = 0;
  private currentSessionElapsedSeconds = 0;
  private runWrongAttempts = 0;
  private frozenEndingStats: EndingRunStats | null = null;
  private readonly endingCamPosTmp = new THREE.Vector3();
  private readonly endingCamLookTmp = new THREE.Vector3();
  private readonly endingLookMatTmp = new THREE.Matrix4();
  private readonly endingLookQuatTmp = new THREE.Quaternion();
  private readonly nightSkyColor = new THREE.Color(0x283a58);
  private readonly dawnSkyColor = new THREE.Color(0xfff1d4);
  private readonly nightGroundColor = new THREE.Color(0x080605);
  private readonly dawnGroundColor = new THREE.Color(0x7c6449);
  private readonly nightBgColor = new THREE.Color(0x030508);
  private readonly dawnBgColor = new THREE.Color(0x292118);
  private climaxLookBlocked = false;
  private chessCheckmateTriggered = false;
  private studyArchiveComplete = false;
  private suppressClimaxSynthUntilMs = 0;
  private onChessCheckmateCallback?: () => void;
  private audio: AudioManager;
  private hallwayDoorAudioTarget: DoorPositionalTarget | null = null;

  private isSoftwareGl = false;
  private isMobileViewport = false;
  private autoDetectedQuality: ResolvedGraphicsQuality = 'medium';
  private resolvedQuality: ResolvedGraphicsQuality = 'medium';
  private graphicsApplyToken = 0;
  private graphicsApplyProgress: GraphicsApplyProgress | null = null;
  private fpsLastFrameMs = 0;
  private rollingFps = 60;
  private lowFpsAccumSec = 0;
  private lowFpsNoticeShownThisSession = false;
  private lowFpsNoticeTimer = 0;
  private frameId = 0;
  private disposed = false;
  private lastResizeW = 0;
  private lastResizeH = 0;
  private lastResizeDpr = 0;
  private clock = new THREE.Clock();

  // Game & Player state
  private phase: GamePhase = 'menu';
  private settings: GameSettings;
  private slitBlend = 0;
  private stressLevel = 8;
  private doorSecretDiscovered = false;
  private doorUnlocked = false;
  private doorWideOpen = false;
  private hallwaySlamTriggered = false;
  private slamShakeTimer = 0;
  private explosionShakeTimer = 0;
  private collapseShakeTimer = 0;
  private jumpscareShakeTimer = 0;
  private tvJumpscareGlitch = 0;
  private clockShakeTimer = 0;
  private kitchenSurgeShakeTimer = 0;
  private clockCamPos = new THREE.Vector3();
  private clockCamLook = new THREE.Vector3();
  private inHallway = false;
  private inStairwell = false;
  private inStudy = false;
  private inKitchen = false;
  private inBedroom = false;
  private hallwayEnteredVoPlayed = false;
  private studyEnteredVoPlayed = false;
  private kitchenEnteredVoPlayed = false;
  private doctorNameDiscovered = false;
  private studyBulb2Exploded = false;
  private pendingBulbExplosion = false;
  private bulbExplosionDelayTimer = -1;
  private archiveLedgerCollected = false;
  private collectedScraps: CollectedScrapsMask = {
    scrap1: false,
    scrap2: false,
    scrap3: false,
  };
  private studyScrapsCollected = 0;
  private jigsawSolved = false;
  private jigsawCriticalConnected = false;
  private jigsawKeyRowConnected = false;
  private jigsawSolvedVoPlayed = false;
  private studyDoorAutoClosed = false;
  private studyPermanentlyLocked = false;
  private studyDisposed = false;
  private jigsawSnappedCount = 0;
  private jigsawAvailableCount = STARTER_JIGSAW_PIECES;
  private jigsawSelectedPiece: number | null = null;
  private hollowBookCollected = false;
  private pendingStudyBookCollapseSequence = false;
  private kitchenRadioHasTape = false;
  private isCrouching = false;
  private bookCollapseDelayTimer = -1;
  private jigsawPointerLastX = 0;
  private jigsawTwoFingerAngle: number | null = null;
  private jigsawTwoFingerActive = false;
  private boxUnlocked = false;
  private tvArmed = false;
  private tvTriggered = false;
  private pointerLocked = false;
  private audioUnlocked = false;
  private showAudioGate = false;
  private isTouchDevice = false;
  private webglError: string | null = null;

  // 3D Main Menu camera choreography state
  private menuView: MenuCameraView = 'main';
  private menuCurrentPos = _menuBasePos.clone();
  private menuCurrentLook = _menuLookBase.clone();
  private menuSwayScale = 1.0;
  private menuFlyActive = false;
  private menuFlyElapsed = 0;
  private menuFlyDuration = 2.0;
  private menuHallwayPreviewActive = false;

  // 1.8s Camera Dive Transition state
  private diveElapsed = 0;
  private readonly diveDuration = 1.8;
  private diveCrossfadeFired = false;
  private diveLanternRevealed = false;
  private diveBlurIntensity = 0;

  // Scripted Free-Look Blackout & Mirror Teleport Jumpscare Climax state
  private climaxState: 'idle' | 'pre_beat' | 'blackout' | 'done' = 'idle';
  private blackoutStage: 'waiting_gaze' | 'mirror_stare' | 'jumpscare' = 'waiting_gaze';
  private climaxTimer = 0;
  private blackoutTotalTimer = 0;
  private climaxClothDropped = false;
  private doorNarratorAudioDone = false;
  private doorNarratorFallbackDurationSec = 14.0;
  private doorNarratorRunId = 0;
  private act1LivingRoomVoPlayed = false;
  private act1LivingRoomVoDelayRemainingSec = -1;
  private act1LivingRoomVoRunToken = 0;
  private act1LanternSlitVoPlayed = false;
  private act2BedroomEntryVoPlayed = false;
  private act3HideBodyVoPlayed = false;
  private act4VisitorWhisperRainDucked = false;
  private voiceDialogueRainDucked = false;
  private orientationBlocked = false;
  private orientationAutoPaused = false;

  // Inventory, 3D Inspection & World Dropped Items state
  private inventorySystem = new InventorySystem();
  private hintSystem = new HintSystem();
  private hintsEnabled = true;
  private heartConditionMode = false;
  private autoSelectInventoryItemId: Inspect3DItemId | null = null;
  private activeInspection: ActiveInspection3D | null = null;
  private isDraggingInspect = false;
  private inspectLastX = 0;
  private inspectLastY = 0;
  private inspectPointerDownActive = false;
  private inspectPointerDownX = 0;
  private inspectPointerDownY = 0;
  private inspectPointerDownOnUi = false;
  private readonly inspectRaycaster = new THREE.Raycaster();
  private readonly _inspectNdc = new THREE.Vector2();
  private droppedItems: DroppedItemRecord[] = [];
  private droppedItemHitMeshes: THREE.Object3D[] = [];
  private droppedClimaxItemIds = new Set<string>();
  private hoveredDroppedItem: DroppedItemRecord | null = null;
  private droppedItemRaycaster = new THREE.Raycaster();
  private readonly droppedCenterNdc = new THREE.Vector2(0, 0);
  private readonly droppedForwardVec = new THREE.Vector3();
  private readonly droppedCandidatePos = new THREE.Vector3();

  // Player kinematics
  private playerController = new PlayerController();
  private playerPos = new THREE.Vector3(0, 1.65, 3.3);
  private yaw = 0;
  private pitch = -0.04;
  private keys: Record<string, boolean> = {};
  private keybinds: KeybindsMap = loadKeybinds();
  private joystickInput = { x: 0, y: 0 };

  // Drag-look fallback state & focus zoom
  private isDraggingLook = false;
  private isRightMouseZoomHeld = false;
  private isTouchFocusZoomToggled = false;
  private isFocusZoomed = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerDownX = 0;
  private pointerDownY = 0;

  // Raycast, Shadow & Loop Caches (zero per-frame allocations)
  private interactionSystem = new InteractionSystem(2.0);
  private forceShadowMapRefresh = true;
  private lastHoverUpdateMs = 0;
  private lastHoverPhase: GamePhase = 'title';
  private lastHoverInvOpen = false;
  private readonly isKitchenContainerOpenBound = (containerId: string) =>
    this.previousZonesUnloaded ? false : this.kitchen.isContainerOpen(containerId);
  private readonly hoverPromptCtx: HoverPromptContext = {
    phase: 'title',
    isBlackout: false,
    language: 'fa',
    canAssembleLantern: false,
    doorUnlocked: false,
    doorWideOpen: false,
    hallwaySlamTriggered: false,
    archiveLedgerCollected: false,
    studyPermanentlyLocked: false,
    isStudyDoorOpen: false,
    isKitchenDoorUnlocked: false,
    hasKitchenKey: false,
    isKitchenDoorOpen: false,
    kitchenClockSolved: false,
    kitchenRadioHasTape: false,
    hasCassetteTape: false,
    kitchenCrowbarAvailable: false,
    hasCrowbar: false,
    kitchenSinkGratePried: false,
    kitchenSinkPryingActive: false,
    kitchenStairwellKeyTaken: false,
    isStairwellDoorUnlocked: false,
    isStairwellDoorOpen: false,
    isBedroomDoorOpen: false,
    isKitchenContainerOpen: this.isKitchenContainerOpenBound,
  };
  private readonly postHallwayBedroomDoorBlocker: AABB2D = {
    minX: -1.12,
    maxX: -0.96,
    minZ: -20.87,
    maxZ: -19.83,
  };
  private readonly postHallwayOuterBounds = {
    minX: -9.8,
    maxX: 21.0,
    minZ: -26.5,
    maxZ: -18.0,
  };
  private readonly emptyColliders: AABB2D[] = [];
  private readonly collisionContextScratch: PlayerCollisionContext = {
    roomColliders: this.emptyColliders,
    exitDoorBlocker: { minX: 0, maxX: 0, minZ: 0, maxZ: 0 },
    exitDoorOpen: false,
    studyDoorBlocker: { minX: 0, maxX: 0, minZ: 0, maxZ: 0 },
    studyDoorOpen: false,
    kitchenDoorBlocker: { minX: 0, maxX: 0, minZ: 0, maxZ: 0 },
    kitchenDoorOpen: false,
    stairwellDoorBlocker: undefined,
    stairwellDoorOpen: false,
    bedroomDoorBlocker: undefined,
    bedroomDoorOpen: false,
    studyColliders: null,
    kitchenColliders: null,
    stairwellColliders: null,
    bedroomColliders: null,
    outerBounds: undefined,
  };
  private subtitle: SubtitleState | null = null;
  private lastHudPushTime = 0;
  private cluesRead = new Set<string>();
  private savingIndicatorTimer = 0;
  private oldManClimaxSaved = false;
  private kitchenSurgeSaved = false;

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    options?: { deferInit?: boolean; startInCalibration?: boolean },
  ) {
    this.container = container;
    this.settings = {
      ...initialSettings,
      brightnessCalibration: THREE.MathUtils.clamp(
        initialSettings.brightnessCalibration,
        0.5,
        2.4,
      ),
    };
    this.phase = options?.startInCalibration ? 'calibration' : 'menu';
    this.onHudUpdate = onHudUpdate;
    this.isTouchDevice =
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      window.matchMedia('(pointer: coarse)').matches;

    this.audio = new AudioManager(this.getEffectiveAudioSettings().audioSettings);
    this.audio.setSubtitleCallback((sub) => {
      this.subtitle = sub;
      this.oldManRoom?.act4Interrogation?.syncTalkingFromSpeaker(
        this.phase === 'playing' ? (sub?.speaker ?? null) : null,
      );
      this.pushHudSnapshot(true);
    });

    if (!options?.deferInit) {
      this.initScene();
      this.bindEvents();
      this.applyBrightnessCalibration(this.settings.brightnessCalibration);
      this.pushHudSnapshot(true);
      this.startLoop();
      void this.initMenuAudio();
    }
  }

  public static async createAsync(
    container: HTMLElement,
    initialSettings: GameSettings,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onBootProgress?: (progress: number, statusKey: 'building' | 'shaders' | 'ready') => void,
    options?: { startInCalibration?: boolean },
  ): Promise<CheshmEngine> {
    const engine = new CheshmEngine(container, initialSettings, onHudUpdate, {
      deferInit: true,
      startInCalibration: options?.startInCalibration,
    });
    await engine.initSceneAsync(onBootProgress);
    if (engine.disposed) {
      return engine;
    }
    engine.bindEvents();
    engine.applyBrightnessCalibration(engine.settings.brightnessCalibration);
    engine.pushHudSnapshot(true);
    engine.startLoop();
    void engine.initMenuAudio();
    onBootProgress?.(100, 'ready');
    return engine;
  }

  private async initMenuAudio() {
    const started = await this.audio.tryStartLobbyTheme();
    if (this.disposed || this.phase !== 'menu') return;
    this.audioUnlocked = started;
    this.showAudioGate = !started;
    this.pushHudSnapshot(true);
  }

  private initScene() {
    const setup = this.initRendererStep();
    if (!setup) return;

    this.textures = createProceduralTextures(setup.maxAnisotropy);
    this.initLivingRoomAndAudioStep();
    this.initStudyStep();
    this.initKitchenStep(setup.maxAnisotropy);
    this.initAct3Step();
    this.initZonesAndStagesStep(setup.maxAnisotropy);
    this.initComposerStep(setup.width, setup.height, setup.targetPixelRatio);
    if (!this.isSoftwareGl) {
      this.compileInitialActiveSceneSync();
    }
    this.syncHeartConditionToSubsystems();
  }

  public async initSceneAsync(
    onBootProgress?: (progress: number, statusKey: 'building' | 'shaders' | 'ready') => void,
  ): Promise<void> {
    const yieldFrame = () =>
      new Promise<void>((resolve) => {
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(() => resolve());
        } else {
          window.setTimeout(resolve, 0);
        }
      });

    onBootProgress?.(85, 'building');
    const setup = this.initRendererStep();
    if (!setup || this.disposed) return;
    await yieldFrame();
    if (this.disposed) return;

    const texPack = await createProceduralTexturesAsync(
      setup.maxAnisotropy,
      (frac) => onBootProgress?.(86 + Math.round(frac * 5), 'building'),
      () => this.disposed,
    );
    if (!texPack || this.disposed) return;
    this.textures = texPack;

    onBootProgress?.(92, 'building');
    this.initLivingRoomAndAudioStep();
    await yieldFrame();
    if (this.disposed) return;

    onBootProgress?.(93, 'building');
    this.initStudyStep();
    await yieldFrame();
    if (this.disposed) return;

    onBootProgress?.(94, 'building');
    this.initKitchenStep(setup.maxAnisotropy);
    await yieldFrame();
    if (this.disposed) return;

    onBootProgress?.(95, 'building');
    this.initAct3Step();
    await yieldFrame();
    if (this.disposed) return;

    onBootProgress?.(96, 'building');
    this.initZonesAndStagesStep(setup.maxAnisotropy);
    await yieldFrame();
    if (this.disposed) return;

    onBootProgress?.(97, 'shaders');
    this.initComposerStep(setup.width, setup.height, setup.targetPixelRatio);
    if (!this.isSoftwareGl) {
      await this.compileInitialActiveSceneAsync();
      if (this.disposed) return;
    }
    this.syncHeartConditionToSubsystems();
    onBootProgress?.(100, 'ready');
  }

  private initRendererStep(): {
    width: number;
    height: number;
    targetPixelRatio: number;
    maxAnisotropy: number;
  } | null {
    const hwProbe = detectAutoGraphicsTier();
    this.isSoftwareGl = hwProbe.isSoftwareGl;
    this.autoDetectedQuality = hwProbe.tier;
    this.resolvedQuality = resolveGraphicsQuality(
      this.settings.graphicsQuality,
      this.autoDetectedQuality,
    );
    const initialProfile = GRAPHICS_TIER_PROFILES[this.resolvedQuality];

    this.isMobileViewport =
      this.isTouchDevice || hwProbe.isMobile || window.matchMedia('(max-width: 768px)').matches;
    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl && !this.isMobileViewport,
        powerPreference: 'high-performance',
      });
    } catch {
      this.webglError =
        this.settings.language === 'fa'
          ? 'مرورگر از WebGL پشتیبانی نمی‌کند.'
          : 'WebGL is unavailable in this browser.';
      this.pushHudSnapshot(true);
      return null;
    }

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const targetPixelRatio = this.getTargetPixelRatio();
    this.lastResizeW = width;
    this.lastResizeH = height;
    this.lastResizeDpr = targetPixelRatio;

    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(targetPixelRatio);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = THREE.MathUtils.clamp(
      this.settings.brightnessCalibration,
      0.5,
      2.4,
    );
    this.renderer.shadowMap.enabled =
      !this.isSoftwareGl && initialProfile.shadowsAllowed && this.settings.shadows !== 'off';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.forceShadowMapRefresh = true;

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030508);
    this.scene.fog = new THREE.FogExp2(0x030508, initialProfile.fogDensity);

    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.08, 45);
    this.camera.rotation.order = 'YXZ';
    this.camera.position.copy(_menuBasePos);
    _menuMat.lookAt(_menuBasePos, _menuLookBase, _up);
    this.camera.quaternion.setFromRotationMatrix(_menuMat);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04,
    ).texture;
    this.scene.environmentIntensity = initialProfile.envIntensity;
    pmremGenerator.dispose();

    this.hemiLight = new THREE.HemisphereLight(0x283a58, 0x080605, 0.03);
    this.scene.add(this.hemiLight);

    const maxAnisotropy = Math.min(
      this.renderer.capabilities.getMaxAnisotropy(),
      initialProfile.anisotropy,
    );
    return { width, height, targetPixelRatio, maxAnisotropy };
  }

  private ensureCanvasPuzzleCreated(): CanvasRotationPuzzle | null {
    if (this.canvasPuzzle || this.disposed || !this.room) {
      return this.canvasPuzzle;
    }
    this.canvasPuzzle = new CanvasRotationPuzzle(
      this.room.livingRoomGroup,
      this.textures,
      this.room.sharedMaterials.darkOakMat,
      this.audio,
      {
        getLanguage: () => this.settings.language,
        onSolved: () => {
          this.clearSolvedPuzzleHints('living_room_paintings');
          if (this.nonEuclideanLivingRoom?.isActive()) {
            const lang = this.settings.language;
            if (!this.nonEuclideanLivingRoom.hasCompletedTvSequence()) {
              this.audio.showSubtitle(
                COPY[lang].narratorSpeaker,
                lang === 'fa'
                  ? 'چهار تابلو در سکوت قفل شدند...'
                  : 'The four paintings lock into silence...',
                4200,
              );
            }
            this.nonEuclideanLivingRoom.notifyPaintingsPuzzleSolved();
          } else {
            const lang = this.settings.language;
            this.audio.showSubtitle(
              COPY[lang].narratorSpeaker,
              lang === 'fa'
                ? 'چهار تابلو در سکوت قفل شدند... انگار مُهرِ روی درِ راهرو شکسته است.'
                : 'The four paintings lock into silence... the seal upon the hallway door has lifted.',
              5600,
            );
          }
          this.pushHudSnapshot(true);
        },
        onPuzzleReset: () => {
          this.pushHudSnapshot(true);
        },
      },
    );
    const rewardLight = this.canvasPuzzle.getRewardLight();
    if (!this.room.livingRoomLights.includes(rewardLight)) {
      this.room.livingRoomLights.push(rewardLight);
    }
    return this.canvasPuzzle;
  }

  private initLivingRoomAndAudioStep(): void {
    this.room = buildAct1LivingRoom(
      this.textures,
      this.isSoftwareGl,
      this.settings.language,
    );
    this.canvasPuzzle = null;
    this.ensureCanvasPuzzleCreated()?.setEnabled(false);
    this.room.setMenuEyeHover(false, true);
    this.scene.add(this.room.roomGroup);

    if (this.camera.parent !== this.scene) {
      this.scene.add(this.camera);
    }
    this.audio.attachListener(this.camera);
    soundManager.init(this.camera);
    this.applyAudioSettings();
    soundManager.setSdhCueCallback((faCue, enCue, durationMs) => {
      this.audio.showSdhCue(faCue, enCue, durationMs);
    });
    soundManager.preload([
      'door_open_1',
      'door_open_2',
      'door_close',
      'door_slam',
      'footstep_wood_normal',
      'footstep_wood_heavy',
      'fireplace_crackle',
      'water_drip',
      'kitchen_clock',
      'fridge_hum',
      'oldman_window_rain',
      'jumpscare_impact',
      'library_books_fall',
      'floorboard_plank',
      'stone_dial_grind',
      'puzzle_solved',
      'ending_theme',
      'after_old_man_death',
      'mental_attack',
      'credits_theme',
      'ending2_theme',
    ]);

    // Part 1 Predictive Streaming: upfront network-only cache (all .mp3 files, CCTV video blob, UI/subtitle fonts)
    // and strictly frame-budgeted (<= 2.5ms/frame) background staging queue — zero upfront VRAM upload of inactive rooms.
    this.predictiveStager = new PredictiveStager({
      frameBudgetMs: 2.5,
      disposalBudgetMs: 1.5,
      maxDisposalsPerFrame: 5,
    });
    this.zoneManager.attachStager(this.predictiveStager, this.scene);
    this.networkCacheHandle = startUpfrontNetworkCache();
    setVoiceEventHooks({
      onSubtitleStart: (payload) => {
        this.audio.showVoiceCueSubtitle({
          ...payload,
          forceSubtitle:
            Boolean(payload.forceSubtitle) || payload.cueId === 'mom_act4_look_mirror',
        });
      },
      onSubtitleEnd: (cueId) => {
        this.audio.clearVoiceCueSubtitle(cueId);
      },
      onTalkingStateChange: (speaker, isTalking) => {
        this.voiceDialogueRainDucked = isTalking;
        soundManager.setVoiceDialogueRainDucked(isTalking);
        if (speaker === 'mom') {
          this.oldManRoom?.act4Interrogation?.setMotherTalking(isTalking);
        } else if (speaker === 'officer') {
          this.oldManRoom?.act4Interrogation?.setOfficerTalking(isTalking);
        }
      },
    });
    // Voice cue decoding is triggered automatically on first AudioContext unlock
    // via soundManager.onAudioRunning in voiceDialogueManager.

    // Completely disconnect legacy synthesized door creak & footstep generators on AudioManager
    // so no door (including the Old Man's bedroom door) or footstep ever double-plays.
    this.audio.playDoorAjarCreak = () => {};
    this.audio.playDoorPositionalCreak = async () => {};
    this.audio.playFootstep = () => {};
    this.audio.playLandingFootsteps = () => {
      soundManager.playPlayerFootstep({ heavy: true, surface: 'rug' });
      window.setTimeout(() => {
        if (!this.disposed) {
          soundManager.playPlayerFootstep({ heavy: false, surface: 'rug' });
        }
      }, 175);
    };

    setLivingRoomCctvCallbacks(this.room.livingRoomGroup, {
      onDoorCreak7s: () => {
        if (this.nonEuclideanLivingRoom?.isActive()) {
          this.nonEuclideanLivingRoom.notifyCctvDoorSoundCue();
        } else {
          this.audio.markCctvDoorCreakPlayed();
          soundManager.playCctvDoorOpen(this.room.hallwayDoorAudioAnchor);
        }
      },
      onEnded: () => {
        this.audio.fadeOutAndStopTvStatic(0.35);
        this.audio.stopCrtCctvHum();
        const tv = this.room.tvPosition;
        const offset = this.room.livingRoomGroup.position;
        this.audio.playCrtClick(tv.x + offset.x, tv.y + offset.y, tv.z + offset.z);
        // Part 3 Milestone 1: CCTV Video Ends -> pre-stage hallway leading toward Old Man's stairs
        this.stageMilestoneCctvEnded();
      },
    });
  }

  private initStudyStep(): void {
    // Build Act 2 Part 1: The Study / Library (starts zone-disabled until Study Door opens)
    this.study = buildAct2Study(this.textures);
    this.scene.add(this.study.studyGroup);
  }

  private initKitchenStep(maxAnisotropy: number): void {
    // Build Act 2 Part 2: The Old Kitchen (starts zone-disabled until unlocked with Rusty Kitchen Key)
    this.kitchen = buildAct2Kitchen(this.textures);
    this.scene.add(this.kitchen.kitchenGroup);

    this.nonEuclideanLivingRoom = new NonEuclideanLivingRoomController({
      scene: this.scene,
      camera: this.camera,
      room: this.room,
      kitchen: this.kitchen,
      zoneManager: this.zoneManager,
      audio: this.audio,
      inventorySystem: this.inventorySystem,
      playerPos: this.playerPos,
      maxAnisotropy,
      getLanguage: () => this.settings.language,
      getAudioOptions: () => ({
        sfxVolume: this.settings.sfxVolume,
        muted: this.settings.muted,
      }),
      onPortalOpened: () => {
        this.tvTriggered = true;
        this.tvArmed = false;
        this.ensureCanvasPuzzleCreated();
        this.canvasPuzzle?.setEnabled(true);
      },
      onBehindDoorLocked: () => {
        this.doorUnlocked = false;
        this.doorWideOpen = false;
        this.pushHudSnapshot(true);
      },
      onCctvDoorSoundCue: (doorAnchor) => {
        this.audio.markCctvDoorCreakPlayed();
        const targetAnchor = doorAnchor ?? this.room.hallwayDoorAudioAnchor;
        if (targetAnchor) {
          soundManager.playCctvDoorOpen(targetAnchor);
        }
      },
      onTvJumpscareStart: () => {
        this.room.showTvShadowSilhouette(false);
        if (!this.heartConditionMode) {
          this.oldManRig.setActive(true);
          this.room.setTvJumpscareLight(4.8);
          this.audio.playTvJumpscare();
          this.jumpscareShakeTimer = 0.55;
          this.tvJumpscareGlitch = 1.0;
          this.stressLevel = Math.max(this.stressLevel, 98);
        }
        this.pushHudSnapshot(true);
      },
      onTvJumpscareUpdate: (scareElapsed, dt) => {
        if (this.heartConditionMode) {
          this.oldManRig?.setActive(false);
          this.room?.setTvJumpscareLight(0);
          this.tvJumpscareGlitch = 0;
          this.jumpscareShakeTimer = 0;
          return;
        }
        this.oldManRig.update(scareElapsed, dt);
        this.tvJumpscareGlitch = Math.max(0, 1 - scareElapsed / 0.55);
        const strobe =
          scareElapsed < 0.09
            ? 5.2
            : scareElapsed < 0.18
              ? 2.2
              : scareElapsed < 0.34
                ? 5.4
                : 3.4;
        this.room.setTvJumpscareLight(strobe);
      },
      onTvJumpscareEnd: () => {
        this.oldManRig?.setActive(false);
        this.room?.showTvShadowSilhouette(false);
        this.room?.setTvJumpscareLight(0);
        this.tvJumpscareGlitch = 0;
        this.jumpscareShakeTimer = 0;
      },
      onSequenceCompleted: () => {
        this.doorUnlocked = true;
        this.doorWideOpen = true;
        this.zoneManager.setZoneActive('hallway', true);
        this.room.setHallwayVisible(true);
        const ajarDoorMesh = getLivingRoomHallwayDoorMesh(this.room.livingRoomGroup);
        if (ajarDoorMesh) {
          soundManager.playDoorOpen(ajarDoorMesh);
        }
        // Guarantee Part 3 Milestone 1 pre-staging toward Old Man's stairs
        this.stageMilestoneCctvEnded();
        this.triggerCheckpointSave(
          2,
          'act2_cctv_loop_done',
          'پرده ۲ — راهروی راه‌پله',
          'Act 2 — Hallway to the Stairwell',
        );
        this.pushHudSnapshot(true);
      },
    });
  }

  private initAct3Step(): void {
    // Build Act 3: Ascending Wooden Stairwell & Old Man's Bedroom (zone-disabled until unlocked)
    this.stairwell = buildAct3Stairwell(this.room.hallwayGroup);
    this.scene.add(this.stairwell.stairwellGroup);

    this.oldManRoom = buildAct3OldManBedroom(this.room.hallwayGroup);
    this.scene.add(this.oldManRoom.bedroomGroup);
    this.oldManRoom.act4Interrogation?.attachBedroomGroup(this.oldManRoom.bedroomGroup);
    this.oldManRoom.act4Interrogation?.setSequenceHooks({
      getLanguage: () => this.settings.language,
      isGameplayActive: () => this.phase === 'playing',
      showSubtitle: (speaker, text, durationMs) => {
        this.audio.showSubtitle(speaker, text, durationMs);
      },
      onVisitorWhisperRainDuck: (ducked) => {
        this.act4VisitorWhisperRainDucked = ducked;
        soundManager.setRainAmbienceDucked(ducked);
      },
      onWelcomeSpeechProgress: (progress) => {
        // Part 3 Milestone 6: Gradually shorten the long hallway behind the player across welcome dialogue
        this.stepGradualHallwayCollapse(progress);
      },
      onWelcomeSpeechComplete: () => {
        this.isFinalDoorViewLocked = false;
        if (!this.postBedroomHallway) return;
        const collapseRes = this.postBedroomHallway.collapseToShortHallway();
        const remainingShiftX = collapseRes.shiftX - this.hallwayCollapseAppliedShiftX;
        if (!collapseRes.alreadyCollapsed && Math.abs(remainingShiftX) > 1e-4) {
          if (this.playerPos.x > -0.95) {
            this.playerPos.x = Math.max(-0.68, this.playerPos.x + remainingShiftX);
            this.camera.position.x = this.playerPos.x;
          }
        }
        this.hallwayCollapseAppliedShiftX = collapseRes.shiftX;
        this.hallwayCollapseSpanGroup = null;
        this.hallwayCollapseMidPropsGroup = null;
        this.hallwayCollapseEastGroup = null;
        this.oldManRoom.act4Interrogation?.startEntranceWalkAfterGreeting(
          collapseRes.doorWorldPos,
          -Math.PI / 2,
        );
        this.pushHudSnapshot(true);
      },
      onVisitorsSeated: () => {
        // Smoothly duck after_old_man_death.mp3 into the background while keeping it playing
        soundManager.setMusicTargetVolume(0.14, 1.8);
        if (this.act4PlayerSeated) return;
        const lang = this.settings.language;
        this.audio.showSubtitle(
          lang === 'fa' ? 'راوی' : 'Narrator',
          lang === 'fa'
            ? 'مادر و مأمور روی صندلی‌ها می‌نشینند؛ روی صندلیِ روبه‌رویشان—دقیقاً روی تخته‌های کف—بنشینید.'
            : 'Your mother and the officer take their seats; sit on the chair facing them—right over the floorboards.',
          5400,
        );
      },
      onHeartbeatEscalate: (intensity, penaltyBoost, thumpPos) => {
        if (this.endingSilenceActive) return;
        this.act4HeartbeatIntensity = Math.max(this.act4HeartbeatIntensity, intensity);
        if (!this.heartConditionMode) {
          if (penaltyBoost > 0) {
            this.audio.boostHeartbeatPenalty(penaltyBoost);
          }
          if (thumpPos) {
            this.audio.playFloorboardCloseThud(thumpPos.x, thumpPos.y - 0.12, thumpPos.z);
          }
        }
        this.pushHudSnapshot(true);
      },
      onCameraTremorChange: (intensity) => {
        const suppressed = this.endingSilenceActive || this.heartConditionMode;
        this.act4CameraTremor = suppressed ? 0 : intensity;
        if (!suppressed && intensity > 0.5) {
          this.act4FloorThumpTimer = 0.42;
        }
      },
      getMentalAttackDuration: () => soundManager.getBufferDuration('mental_attack') ?? 13.0,
      onMentalAttackStart: () => {
        if (this.endingSilenceActive) return;
        this.act4MentalAttackActive = true;
        this.act4HeartbeatIntensity = Math.max(this.act4HeartbeatIntensity, 0.34);
        if (!this.heartConditionMode) {
          this.act4CameraTremor = 0.28;
          this.audio.boostHeartbeatPenalty(0.18);
          soundManager.playNonPositional('mental_attack', { loop: false });
        } else {
          this.act4CameraTremor = 0;
        }
        this.pushHudSnapshot(true);
      },
      onMentalAttackProgress: (progress) => {
        if (this.endingSilenceActive || !this.act4MentalAttackActive) return;
        const p = THREE.MathUtils.clamp(progress, 0, 1);
        const eased = p * p * (3 - 2 * p);
        this.act4HeartbeatIntensity = 0.34 + 0.66 * eased;
        if (!this.heartConditionMode) {
          this.act4CameraTremor = 0.26 + 0.74 * eased;
          this.stressLevel = Math.max(this.stressLevel, 56 + 42 * eased);
        } else {
          this.act4CameraTremor = 0;
        }
      },
      onMotherMirrorCue: () => {
        // Hard-cut mental_attack.mp3 & duck out after_old_man_death.mp3 so Mother's cue lands in stark clarity
        this.act4MentalAttackActive = false;
        soundManager.stopNonPositional('mental_attack', 0);
        soundManager.stopMusic(0.28);
        this.act4CameraTremor = 0;
        this.act4FloorThumpTimer = 0;
        this.act4HeartbeatIntensity = 0;
        this.stressLevel = 12;
        this.audio.resetHeartbeatPenalty();
        // Part 3 Milestone 7: Mother's mirror cue -> pre-stage cracked mirror reflection + both endings
        this.stageMilestoneMotherMirrorCue();
        this.pushHudSnapshot(true);
      },
      onInterrogationComplete: () => {
        this.act4MentalAttackActive = false;
        this.act4CameraTremor = 0;
        this.act4HeartbeatIntensity = 0.72;
        this.pushHudSnapshot(true);
      },
      onMirrorRevealStart: () => {
        this.act4HeartbeatIntensity = 0;
        this.act4CameraTremor = 0;
        this.act4FloorThumpTimer = 0;
        this.stressLevel = 0;
        this.endingSilenceActive = true;
        this.endingCameraOverride = true;
        this.keys = {};
        this.isDraggingLook = false;
        this.inventorySystem.setOpen(false);
        this.interactionSystem.clearHover();
        this.lantern.group.visible = false;
        this.oldManRoom.vanishOldMan();
        this.oldManRoom.setBedNeatAndEmpty();
        this.oldManRig?.setActive(false);
        this.oldManRoom.setAudioEnvironment(
          false,
          true,
          this.settings.ambienceVolume,
          this.settings.sfxVolume,
          this.settings.muted,
        );
        this.audio.stopHeartbeatImmediate();
        this.audio.playMirrorTinnitusCut();
        this.pushHudSnapshot(true);
      },
      onEndingChoiceReady: () => {
        this.keys = {};
        this.isDraggingLook = false;
        if (document.pointerLockElement) {
          try {
            document.exitPointerLock();
          } catch {
            // Ignore
          }
        }
        this.pushHudSnapshot(true);
      },
      onAwakeningStart: () => {
        saveManager.clearCheckpoint();
        soundManager.setEndingMusicVariant('awakening');
        this.endingSilenceActive = true;
        this.act4HeartbeatIntensity = 0;
        this.act4CameraTremor = 0;
        this.stressLevel = 0;
        this.audio.stopHeartbeatImmediate();
        this.audio.stopEndingAmbient();
        this.oldManRoom.setAudioEnvironment(
          false,
          true,
          this.settings.ambienceVolume,
          this.settings.sfxVolume,
          this.settings.muted,
        );
        this.pushHudSnapshot(true);
      },
      onAwakeningBreakFloorboards: () => {
        const trapdoor = this.oldManRoom.trapdoorController;
        if (trapdoor) {
          trapdoor.setAllOpen(true);
          soundManager.playOnObject('door_slam', trapdoor.cavityAnchor, {
            profile: 'floorboard_wood',
            volumeScale: 1.05,
            detuneOffsetCents: -160,
          });
          this.audio.showSdhCue('[شکستن تخته‌های کف]', '[Floorboards burst open]', 2800);
        }
      },
      onMorningLightChange: (progress) => {
        const p = THREE.MathUtils.clamp(progress, 0, 1);
        this.hemiLight.color.lerpColors(this.nightSkyColor, this.dawnSkyColor, p);
        this.hemiLight.groundColor.lerpColors(this.nightGroundColor, this.dawnGroundColor, p);
        this.hemiLight.intensity = THREE.MathUtils.lerp(0.03, 1.05, p);
        this.scene.environmentIntensity = THREE.MathUtils.lerp(0.04, 0.58, p);
        if (this.scene.background instanceof THREE.Color) {
          this.scene.background.lerpColors(this.nightBgColor, this.dawnBgColor, p);
        }
        if (this.scene.fog instanceof THREE.FogExp2) {
          this.scene.fog.color.lerpColors(this.nightBgColor, this.dawnBgColor, p);
          this.scene.fog.density = THREE.MathUtils.lerp(0.125, 0.045, p);
        }
      },
      onStartEndingTheme: () => {
        soundManager.fadeInMusic('ending_theme', {
          targetVolume: 0.52,
          fadeDurationSec: 3.2,
          loop: true,
          fallbackUrl: '/assets/aistudio/ending_theme_7a4d6c1f.mp3',
        });
      },
      onDenialStart: () => {
        soundManager.setEndingMusicVariant('denial');
        this.endingVariant = 'denial';
        this.endingSilenceActive = false;
        this.lantern.group.visible = true;
        this.lantern.setBlackout(false);
        this.oldManRoom.setAudioEnvironment(
          true,
          false,
          this.settings.ambienceVolume * 0.55,
          this.settings.sfxVolume * 0.55,
          this.settings.muted,
        );
        this.pushHudSnapshot(true);
      },
      onDenialLanternExtinguish: () => {
        this.endingSilenceActive = true;
        this.act4HeartbeatIntensity = 0;
        this.act4CameraTremor = 0;
        this.stressLevel = 0;
        this.lantern.setBlackout(true);
        this.lantern.group.visible = false;
        this.inventorySystem.setLanternMode(0);
        this.hemiLight.intensity = 0;
        this.scene.environmentIntensity = 0;
        for (const l of this.oldManRoom.lights) {
          l.intensity = 0;
        }
        // Rapid exponential fade-out with dark acoustic reverb tail (zero harsh 0/1 cutoff)
        soundManager.fadeOutAllWithReverbTail(0.6, 1.85);
        this.oldManRoom.setAudioEnvironment(false, false, 0, 0, false);
        this.audio.updateSettings({
          ...this.settings,
          ambienceVolume: 0,
          sfxVolume: 0,
        });
        this.audio.stopEndingAmbient();
        this.pushHudSnapshot(true);
      },
      onStartEndingAmbient: () => {
        this.audio.startEndingMelancholyAmbient();
      },
      onEndingFadeChange: (fade) => {
        this.endingFade = THREE.MathUtils.clamp(fade, 0, 1);
        this.pushHudSnapshot(false);
      },
      onEndingSequenceFinished: (variant) => {
        this.endingVariant = variant;
        this.endingFade = 1;
        this.endingCameraOverride = false;
        this.frozenEndingStats = this.buildEndingRunStats();
        this.phase = 'ending';
        this.keys = {};
        this.isDraggingLook = false;
        soundManager.setEndingMusicVariant(variant);
        if (variant === 'denial') {
          this.applyAudioSettings();
          soundManager.fadeInMusic('ending2_theme', {
            targetVolume: 0.68,
            fadeDurationSec: 1.8,
            fadeOutPrevSec: 0.6,
            loop: true,
          });
        }
        if (document.pointerLockElement) {
          try {
            document.exitPointerLock();
          } catch {
            // Ignore
          }
        }
        this.pushHudSnapshot(true);
      },
    });

    this.chessPuzzle = new ChessEndgamePuzzle({
      onEnterFocus: () => {
        this.unloadPreviousZonesOnChessStart();
        if (document.pointerLockElement) {
          try {
            document.exitPointerLock();
          } catch {
            // Ignore
          }
        }
        this.keys = {};
        this.isDraggingLook = false;
        this.inventorySystem.setOpen(false);
        this.lantern.group.visible = false;
        this.interactionSystem.clearHover();
        this.phase = 'clock';
        this.pushHudSnapshot(true);
      },
      onExitFocus: () => {
        if (this.renderer?.domElement) {
          this.renderer.domElement.style.cursor = 'default';
        }
        this.lantern.group.visible = true;
        this.keys = {};
        this.phase = 'playing';
        this.requestPointerLockSafe();
        this.pushHudSnapshot(true);
      },
      onOldManTaunt: (remark) => {
        this.audio.showSubtitle(
          this.settings.language === 'fa' ? 'پیرمرد' : 'The Old Man',
          remark,
          5200,
        );
      },
      onChessCheckmate: () => this.handleChessCheckmate(),
      getLanguage: () => this.settings.language,
      getAudioOptions: () => ({
        sfxVolume: this.settings.sfxVolume,
        muted: this.settings.muted,
      }),
      getSubtitleOptions: () => ({
        subtitlesEnabled: this.settings.subtitlesEnabled,
        sdhSubtitles: this.settings.sdhSubtitles,
        englishSubtitles: this.settings.englishSubtitles,
      }),
    });
    this.chessPuzzle.attachToChessArea(this.oldManRoom.chessAreaGroup);

    this.oldManClimax = new OldManClimaxController({
      showSubtitle: (speaker, text, durationMs) => {
        this.audio.showSubtitle(speaker, text, durationMs);
      },
      onVanishOldManFromBed: () => {
        this.oldManRoom.vanishOldMan();
      },
      onSetBedNeatAndEmpty: () => {
        this.oldManRoom.setBedNeatAndEmpty();
        if (!this.act3HideBodyVoPlayed) {
          this.act3HideBodyVoPlayed = true;
          void playVoiceCue('narrator_act3_hide_body');
        }
      },
      onTriggerLightningFlash: (intensity) => {
        if (this.heartConditionMode) return;
        this.oldManRoom.triggerLightningFlash(intensity);
        // Trigger /audio/jumpscare_impact.mp3 exclusively for the post-chess Old Man jumpscare (~0.88)
        // and mute the immediate legacy synthesized crash in OldManClimaxController to prevent overlap
        this.suppressClimaxSynthUntilMs = performance.now() + 250;
        soundManager.playJumpscareImpact(0.88);
      },
      onSetJumpscareRigActive: () => {
        // Handled natively inside OldManClimaxController.setStandingJumpscareActive
      },
      onBoostStress: (minStress) => {
        if (this.heartConditionMode) return;
        this.stressLevel = Math.max(this.stressLevel, minStress);
        this.pushHudSnapshot(true);
      },
      isHeartConditionMode: () => this.heartConditionMode,
      getLanguage: () => this.settings.language,
      getAudioOptions: () => {
        const suppress = performance.now() < this.suppressClimaxSynthUntilMs;
        return {
          sfxVolume: suppress ? 0 : this.settings.sfxVolume,
          muted: suppress ? true : this.settings.muted,
        };
      },
    });
    this.oldManClimax.attachToBed(this.oldManRoom.bedGroup);
    this.oldManClimax.mountJumpscareRig(this.camera);

    this.floorboardPuzzle = new FloorboardRiddlePuzzle({
      hasCrowbar: () => this.inventorySystem.hasCrowbar(),
      hasCollectedBedRemains: () =>
        this.chessCheckmateTriggered &&
        (this.oldManClimax?.isAwakened() ?? false) &&
        this.droppedClimaxItemIds.size === 0 &&
        (this.oldManClimax?.getCollectedInventoryItems().length ?? 0) >= 2,
      getLanguage: () => this.settings.language,
      showSubtitle: (speaker, text, durationMs) => {
        this.audio.showSubtitle(speaker, text, durationMs);
      },
      onBoardPryStart: (pos) => {
        this.audio.playFloorboardOpen(pos.x, pos.y, pos.z);
      },
      onTrapOrWrongOrder: (pos) => {
        if (this.heartConditionMode) {
          this.audio.playFloorboardCloseThud(pos.x, pos.y, pos.z);
        } else {
          this.audio.playFloorboardBreak(pos.x, pos.y, pos.z);
          this.audio.boostHeartbeatPenalty(0.36);
          this.stressLevel = Math.min(100, Math.max(this.stressLevel + 16, 68));
          this.slamShakeTimer = 0.22;
        }
        this.pushHudSnapshot(true);
      },
      onPlaceRemainsInCavity: (pos) => {
        this.audio.playFloorboardCloseThud(pos.x, pos.y, pos.z);
        // Part 3 Milestone 4: Watch & Monocle banished -> pre-stage the long straight front-entrance hallway
        this.stageMilestoneFloorboardSolved();
        this.pushHudSnapshot(true);
      },
      onCloseFloorboardsComplete: (pos) => {
        this.audio.playFloorboardCloseThud(pos.x, pos.y, pos.z);
        this.audio.resetHeartbeatPenalty();
        this.narrativeTime = '4:00 AM';
        this.floorboardBurialCompleted = true;
        this.floorboardBurialRequired = false;
        this.clearSolvedPuzzleHints('oldman_floorboard');
        window.dispatchEvent(
          new CustomEvent('cheshm:narrativeTimeAdvanced', { detail: { time: '4:00 AM' } }),
        );
        // Start post-burial music immediately and hold a 12-second quiet reflection delay before knock/door open
        this.startAfterOldManDeathMusic();
        if (!this.postBedroomHallwayMounted) {
          this.mountPostBedroomHallway();
        }
        this.postBedroomHallway?.setDoorUnlocked(false);
        this.postBedroomHallway?.setFrontDoorUnlocked(false);
        this.postBedroomDoorUnlockScheduled = false;
        this.postBedroomDoorUnlockTimer = 12.0;
        // Part 3 Milestones 4 & 5: Pre-stage long hallway & visitors during the 12s reflection pause
        this.stageMilestoneFloorboardSolved();
        this.stageMilestoneFrontDoorKnockOrHallway();
        this.triggerCheckpointSave(
          3,
          'act3_floorboards_buried',
          'پرده ۳ — دفن بقایا زیر تخته‌های کف (ساعت ۴ صبح)',
          'Act 3 — Remains Buried Under Floorboards (4:00 AM)',
        );
        this.pushHudSnapshot(true);
      },
    });
    this.floorboardPuzzle.attachToBedroom(
      this.oldManRoom.bedroomGroup,
      this.oldManRoom.carvedFloorboards ?? [],
      this.oldManRoom.trapdoorController,
    );
  }

  private initZonesAndStagesStep(maxAnisotropy: number): void {
    this.allInteractables = [
      ...this.room.interactables,
      ...this.study.interactables,
      ...this.kitchen.interactables,
      ...this.stairwell.interactables,
      ...this.oldManRoom.interactables,
    ];

    // Register discrete zones with ZoneManager for zero-cost Act 1 disabling
    this.zoneManager.registerZone({
      id: 'living_room',
      group: this.room.livingRoomGroup,
      lights: this.room.livingRoomLights,
      interactables: this.room.livingRoomInteractables,
      active: true,
      onDisable: () => {
        this.predictiveStager.cancelTag('living_room');
        this.livingRoomChairVelocity = 0;
        this.audio.stopLivingRoomAudio();
        setLivingRoomFireplaceAudio(this.room.livingRoomGroup, false);
        this.tvArmed = false;
        if (!this.nonEuclideanLivingRoom?.isActive()) {
          setLivingRoomCctvPaused(this.room.livingRoomGroup, true);
        }
      },
      onDispose: () => {
        this.predictiveStager.cancelTag('living_room');
        this.livingRoomChairVelocity = 0;
        this.tvArmed = false;
        this.audio.stopLivingRoomAudio();
        setLivingRoomFireplaceAudio(this.room.livingRoomGroup, false);
        disposeLivingRoomCctvVideo(this.room.livingRoomGroup);
        this.canvasPuzzle?.dispose();
        this.canvasPuzzle = null;
        this.room.disposeExitDoor();
      },
      update: (elapsed, dt) => {
        const res = this.room.updateLivingRoom(elapsed, dt);
        this.livingRoomChairVelocity = res.chairRockVelocity;
        this.canvasPuzzle?.update(dt);
      },
    });

    this.zoneManager.registerZone({
      id: 'hallway',
      group: this.room.hallwayGroup,
      lights: this.room.hallwayLights,
      interactables: this.room.hallwayInteractables,
      active: false,
      onDispose: () => {
        this.room.disposeHallwayDoors();
      },
    });

    this.zoneManager.registerZone({
      id: 'study',
      group: this.study.studyGroup,
      lights: this.study.lights,
      interactables: this.study.interactables,
      colliders: this.study.colliders,
      active: false,
      onEnable: () => {
        if (!this.study.isBulb2Exploded()) {
          const p = this.study.bulb2WorldPos;
          this.audio.startBulbBuzz(p.x, p.y, p.z);
        }
      },
      onDisable: () => {
        this.predictiveStager.cancelTag('study');
        this.audio.stopBulbBuzz();
        if (this.studyPermanentlyLocked) {
          this.audio.stopStudyAmbient(true, 1.2);
        }
      },
      onUnloadImmediate: () => {
        this.predictiveStager.cancelTag('study');
        this.studyDisposed = true;
        this.audio.stopBulbBuzz();
        this.audio.stopStudyAmbient(true, 1.2);
        const studySet = new Set(this.study.interactables);
        this.allInteractables = this.allInteractables.filter((obj) => !studySet.has(obj));
      },
      onDispose: () => {
        this.study.dispose();
      },
      update: (elapsed, dt) => {
        const lanternLit =
          this.phase === 'playing' &&
          this.lantern.group.visible &&
          this.inventorySystem.lanternMode !== 0 &&
          this.climaxState !== 'blackout';
        if (lanternLit) {
          this.lantern.getBeamWorldPosition(_beamOrigin);
          this.lantern.getBeamWorldDirection(_beamDir);
        }
        const { bulb2FlickerLevel } = this.study.update(
          elapsed,
          dt,
          lanternLit ? _beamOrigin : undefined,
          lanternLit ? _beamDir : undefined,
          lanternLit,
        );
        if (!this.study.isBulb2Exploded()) {
          this.audio.setBulbBuzzFlicker(bulb2FlickerLevel);
        }
      },
    });

    this.zoneManager.registerZone({
      id: 'kitchen',
      group: this.kitchen.kitchenGroup,
      lights: this.kitchen.lights,
      interactables: this.kitchen.interactables,
      colliders: this.kitchen.colliders,
      active: false,
      onEnable: () => {
        this.kitchen.setWaterDripAudioActive(
          (this.phase === 'playing' || this.phase === 'clock') &&
            !this.endingSilenceActive &&
            !this.settings.muted,
        );
      },
      onDisable: () => {
        this.predictiveStager.cancelTag('kitchen');
        this.kitchen.setWaterDripAudioActive(false);
        this.kitchen.clockPuzzle.setTickAudioEnvironment(
          false,
          this.settings.sfxVolume,
          this.settings.muted,
        );
      },
      onUnloadImmediate: () => {
        this.predictiveStager.cancelTag('kitchen');
        this.kitchen.setWaterDripAudioActive(false);
        this.kitchen.clockPuzzle.setTickAudioEnvironment(
          false,
          this.settings.sfxVolume,
          this.settings.muted,
        );
        const kitchenSet = new Set(this.kitchen.interactables);
        this.allInteractables = this.allInteractables.filter((obj) => !kitchenSet.has(obj));
      },
      onDispose: () => {
        this.kitchen.dispose();
      },
      update: (elapsed, dt) => {
        this.kitchen.setWaterDripAudioActive(
          (this.phase === 'playing' || this.phase === 'clock') &&
            !this.endingSilenceActive &&
            !this.settings.muted,
        );
        const lanternLit =
          this.phase === 'playing' &&
          this.lantern.group.visible &&
          this.inventorySystem.lanternMode !== 0 &&
          this.climaxState !== 'blackout';
        if (lanternLit) {
          this.lantern.getBeamWorldPosition(_beamOrigin);
          this.lantern.getBeamWorldDirection(_beamDir);
        }
        this.kitchen.clockPuzzle.setTickAudioEnvironment(
          false,
          this.settings.sfxVolume,
          this.settings.muted,
          this.camera.position,
          this.yaw,
        );
        this.kitchen.update(
          elapsed,
          dt,
          lanternLit ? _beamOrigin : undefined,
          lanternLit ? _beamDir : undefined,
          lanternLit,
          undefined,
          () => this.completeKitchenSinkKeyRetrieval(),
        );
      },
    });

    this.zoneManager.registerZone({
      id: 'stairwell',
      group: this.stairwell.stairwellGroup,
      lights: this.stairwell.lights,
      interactables: this.stairwell.interactables,
      colliders: this.stairwell.colliders,
      active: false,
      onUnloadImmediate: () => {
        this.predictiveStager.cancelTag('stairwell');
        const stairwellSet = new Set(this.stairwell.interactables);
        this.allInteractables = this.allInteractables.filter((obj) => !stairwellSet.has(obj));
      },
      onDispose: () => {
        this.stairwell.dispose();
      },
      update: (elapsed, dt) => {
        this.stairwell.update(elapsed, dt);
      },
    });

    this.zoneManager.registerZone({
      id: 'bedroom',
      group: this.oldManRoom.bedroomGroup,
      lights: this.oldManRoom.lights,
      interactables: this.oldManRoom.interactables,
      colliders: this.oldManRoom.colliders,
      active: false,
      onDisable: () => {
        this.predictiveStager.cancelTag('bedroom');
        this.oldManRoom.setAudioEnvironment(
          false,
          true,
          this.settings.ambienceVolume,
          this.settings.sfxVolume,
          this.settings.muted,
        );
      },
      update: (elapsed, dt) => {
        const hearStorm =
          !this.endingSilenceActive &&
          (this.inBedroom ||
            this.inPostBedroomHallway ||
            (this.inStairwell && (this.stairwell?.isBedroomDoorOpen() ?? false)));
        const bedroomAudioPaused =
          this.endingSilenceActive ||
          (this.phase !== 'playing' && !(this.chessPuzzle?.isOpen() ?? false));
        this.oldManRoom.setAudioEnvironment(
          hearStorm,
          bedroomAudioPaused,
          this.settings.ambienceVolume * 0.92,
          this.settings.sfxVolume,
          this.settings.muted,
        );
        this.oldManRoom.update(elapsed, dt);
      },
    });

    // Build and register the post-bedroom front entrance hallway (inactive until Act 4)
    this.postBedroomHallway = buildPostBedroomStraightHallway(maxAnisotropy);
    this.scene.add(this.postBedroomHallway.hallwayGroup);
    this.zoneManager.registerZone({
      id: 'post_bedroom_hallway',
      group: this.postBedroomHallway.hallwayGroup,
      lights: this.postBedroomHallway.lights,
      interactables: this.postBedroomHallway.interactables,
      colliders: this.postBedroomHallway.colliders,
      active: false,
      update: (el, delta) => {
        this.postBedroomHallway?.update(el, delta);
      },
      onDispose: () => {
        this.postBedroomHallway?.dispose();
        this.postBedroomHallway = null;
      },
    });

    // Fully disable Living Room zone the instant the Hallway entry door finishes slamming shut
    this.room.setOnLivingRoomSlamComplete(() => {
      this.zoneManager.setZoneActive('living_room', false);
    });

    // Hide Study immediately (zero draw calls) & drain GPU resources across idle frames (<= 1.5ms/frame)
    this.room.setOnStudyDoorSlamComplete(() => {
      this.zoneManager.disposeZone('study', { keepLightsParked: true, batchSize: 5 });
    });

    this.lantern = createHeldLantern(this.camera, this.scene, this.isSoftwareGl);
    this.lantern.group.visible = false;
    this.lantern.setBlackout(true);
    this.inspectStage = createInspectionStage(this.camera, this.textures);
    this.inspectStage.setPuzzleBoxCallbacks({
      onDialClick: () => {
        this.audio.playDialClick();
      },
      onUnlock: () => {
        this.boxUnlocked = true;
        this.tvArmed = true;
        this.room.openLockedBox();
        this.audio.playLockOpen();
        if (this.activeInspection?.itemId === 'locked_box') {
          const unlockedCopy = this.getLockedBoxInspectCopy(this.settings.language);
          this.activeInspection = {
            ...this.activeInspection,
            title: unlockedCopy.title,
            note: unlockedCopy.note,
            canCollect: !this.inventorySystem.hasItem('smoked_lens'),
          };
          this.pushHudSnapshot(true);
        }
      },
      onLensCollect: () => {
        if (this.inventorySystem.collectItem('smoked_lens')) {
          this.room.hideClueMesh('smoked_lens');
          this.tvArmed = true;
          this.audio.playInspectChime();
          this.closeInspection();
          this.audio.playVO('box_unlocked', this.settings.language, 6800);
        }
      },
    });
    this.inspectStage.setCrimsonBookCallbacks({
      onOpenBook: () => {
        this.audio.playPaperRustle();
        if (this.activeInspection?.itemId === 'crimson_morse_book') {
          this.activeInspection = {
            ...this.activeInspection,
            bookOpen: true,
            note: this.getCrimsonBookInspectNote(this.settings.language, true),
          };
          this.pushHudSnapshot(true);
        }
      },
      onCollectItem: (itemId) => {
        if (this.inventorySystem.collectItem(itemId)) {
          this.audio.playInspectChime();
          const lang = this.settings.language;
          const itemCopy = COPY[lang].inspect3D[itemId];
          const msg =
            itemId === 'rusty_kitchen_key'
              ? lang === 'fa'
                ? '«کلید زنگ‌زده آشپزخانه» برداشته شد.'
                : 'Collected "Rusty Kitchen Key".'
              : lang === 'fa'
                ? '«نوار کاست صوتی» برداشته شد.'
                : 'Collected "Audio Cassette Tape".';
          this.audio.showSubtitle(itemCopy.title, msg, 3800);
          const keyTaken =
            this.inventorySystem.hasItem('rusty_kitchen_key') ||
            this.inventorySystem.isKitchenDoorUnlocked();
          const tapeTaken =
            this.inventorySystem.hasItem('morse_cassette_tape') ||
            this.kitchenRadioHasTape;
          this.inspectStage.syncCrimsonBookState(keyTaken, tapeTaken, false);
          if (this.activeInspection?.itemId === 'crimson_morse_book') {
            this.activeInspection = {
              ...this.activeInspection,
              bookOpen: this.inspectStage.isCrimsonBookOpen(),
              note: this.getCrimsonBookInspectNote(
                lang,
                this.inspectStage.isCrimsonBookOpen(),
              ),
            };
          }
          this.pushHudSnapshot(true);
        }
      },
    });
    this.jigsawStage = createJigsawStage(this.camera, this.textures, {
      onSelectPiece: (pieceIdx) => {
        this.jigsawSelectedPiece = pieceIdx;
        this.pushHudSnapshot(true);
      },
      onGrab: () => {
        this.audio.playPaperRustle();
      },
      onRotate: () => {
        this.audio.playPaperRustle();
      },
      onSnap: (snappedCount, solved, criticalCoordsConnected, keyRowConnected) => {
        this.jigsawSnappedCount = snappedCount;
        this.audio.playPaperSnap();

        if (criticalCoordsConnected && !this.jigsawCriticalConnected) {
          this.jigsawCriticalConnected = true;
          this.study.unlockHollowBook();
        }
        if (keyRowConnected && !this.jigsawKeyRowConnected) {
          this.jigsawKeyRowConnected = true;
          this.study.unlockHollowBook();
        }
        if (snappedCount >= 4 || criticalCoordsConnected || keyRowConnected || solved) {
          this.stageMilestoneLateLibraryPuzzle();
        }
        if (solved && !this.jigsawSolved) {
          this.jigsawSolved = true;
          this.updateStudyArchiveCompleteFlag();
          this.study.unlockHollowBook();
          this.audio.playInspectChime();
          if (!this.jigsawSolvedVoPlayed) {
            this.jigsawSolvedVoPlayed = true;
            this.audio.playVO('jigsaw_solved', this.settings.language, 7800);
          }
        }
        this.pushHudSnapshot(true);
      },
    });
    this.oldManRig = {
      group: this.oldManClimax.getJumpscareGroup(),
      setActive: (active: boolean) => {
        this.oldManClimax.setExternalJumpscareActive(this.camera, active, 0, 0);
      },
      update: (activeElapsed: number, dt = 0) => {
        this.oldManClimax.setExternalJumpscareActive(this.camera, true, activeElapsed, dt);
      },
      setMirrorReveal: (mount: THREE.Object3D | null, active: boolean, dt = 0) => {
        this.oldManClimax.setMirrorRevealActive(mount, active, dt);
      },
      dispose: () => {
        // Owned and disposed by this.oldManClimax
      },
    };

    this.prestageInspectItems(
      'act1_room1',
      [
        'clue_photo',
        'locked_box',
        'smoked_lens',
        'brass_oil_can',
        'clue_prescription',
        'brass_lantern',
      ],
      'living_room',
      'normal',
    );
  }

  private initComposerStep(width: number, height: number, targetPixelRatio: number): void {
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.setPixelRatio(targetPixelRatio);
      this.composer.setSize(width, height);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.composer.addPass(new OutputPass());
      this.horrorPass = new ShaderPass(HorrorPostShader);
      this.composer.addPass(this.horrorPass);
    }
    this.applyGraphicsSettingsSync(false);
  }

  public setRunAccessibilityOptions(options: PreGameOptions): void {
    this.hintsEnabled = options.hintsEnabled;
    this.heartConditionMode = options.heartConditionMode;
    this.hintSystem.setEnabled(this.hintsEnabled);
    if (!this.hintsEnabled) {
      this.inventorySystem.removeDynamicHintItems();
    }
    this.syncHeartConditionToSubsystems();
    this.pushHudSnapshot(true);
  }

  private syncHeartConditionToSubsystems(): void {
    this.nonEuclideanLivingRoom?.setHeartConditionMode(this.heartConditionMode);
    this.kitchen?.setHeartConditionMode?.(this.heartConditionMode);
    this.oldManRoom?.setHeartConditionMode?.(this.heartConditionMode);
    if (this.heartConditionMode) {
      this.slamShakeTimer = 0;
      this.explosionShakeTimer = 0;
      this.collapseShakeTimer = 0;
      this.jumpscareShakeTimer = 0;
      this.clockShakeTimer = 0;
      this.tvJumpscareGlitch = 0;
      this.act4CameraTremor = 0;
      this.act4FloorThumpTimer = 0;
    }
  }

  private collectActiveSceneTextures(): THREE.Texture[] {
    const texturesToUpload = new Set<THREE.Texture>();
    const collectMaterialTextures = (mat: THREE.Material | null | undefined) => {
      if (!mat) return;
      const record = mat as unknown as Record<string, unknown>;
      for (const key of Object.keys(record)) {
        const val = record[key];
        if (val instanceof THREE.Texture && !(val instanceof THREE.VideoTexture)) {
          texturesToUpload.add(val);
        }
      }
    };

    const activeRoots: Array<THREE.Object3D | undefined> = [
      this.room?.livingRoomGroup,
      this.lantern?.group,
    ];
    for (const root of activeRoots) {
      if (!root) continue;
      root.traverseVisible((obj) => {
        const renderable = obj as THREE.Mesh | THREE.SkinnedMesh | THREE.Points | THREE.Line | THREE.Sprite;
        if (renderable.material) {
          if (Array.isArray(renderable.material)) {
            for (let i = 0; i < renderable.material.length; i++) {
              collectMaterialTextures(renderable.material[i]);
            }
          } else {
            collectMaterialTextures(renderable.material);
          }
        }
      });
    }
    return Array.from(texturesToUpload);
  }

  private compileInitialActiveSceneSync(): void {
    if (!this.renderer || this.isSoftwareGl) return;
    const textures = this.collectActiveSceneTextures();
    for (let i = 0; i < textures.length; i++) {
      try {
        this.renderer.initTexture(textures[i]);
      } catch {
        // Ignore transient texture upload warnings
      }
    }
    this.scene.updateMatrixWorld(true);
    this.renderer.compile(this.scene, this.camera);
    this.renderer.shadowMap.needsUpdate = true;
    this.forceShadowMapRefresh = true;
  }

  /**
   * Mobile-safe boot GPU warmup:
   * Uploads ONLY active Living Room & held Lantern textures in frame-yielded batches of 4
   * and compiles shaders strictly for the currently visible active scene. Inactive future zones
   * stay hidden (`visible = false`) and are incrementally warmed per milestone via PredictiveStager.
   */
  private async compileInitialActiveSceneAsync(): Promise<void> {
    if (!this.renderer || this.isSoftwareGl || this.disposed) return;

    const textures = this.collectActiveSceneTextures();
    const BATCH_SIZE = 4;
    for (let i = 0; i < textures.length; i += BATCH_SIZE) {
      const end = Math.min(textures.length, i + BATCH_SIZE);
      for (let j = i; j < end; j++) {
        try {
          this.renderer.initTexture(textures[j]);
        } catch {
          // Ignore transient texture upload warnings
        }
      }
      if (end < textures.length) {
        await new Promise<void>((resolve) => {
          if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => resolve());
          } else {
            window.setTimeout(resolve, 0);
          }
        });
        if (this.disposed) return;
      }
    }

    this.scene.updateMatrixWorld(true);
    if (
      'compileAsync' in this.renderer &&
      typeof this.renderer.compileAsync === 'function'
    ) {
      await this.renderer.compileAsync(this.scene, this.camera);
    } else {
      this.renderer.compile(this.scene, this.camera);
    }
    if (this.disposed) return;

    this.renderer.shadowMap.needsUpdate = true;
    this.forceShadowMapRefresh = true;
  }

  private getEffectiveAudioSettings(): {
    audioSettings: GameSettings;
    effectiveAmbience: number;
    effectiveSfx: number;
    effectiveMuted: boolean;
  } {
    const masterScale = Math.max(0, Math.min(1, this.settings.masterVolume ?? 0.85));
    const effectiveAmbience = this.settings.ambienceVolume * masterScale;
    const effectiveSfx = this.settings.sfxVolume * masterScale;
    const effectiveMuted = this.settings.muted || masterScale <= 0.001;
    return {
      audioSettings: {
        ...this.settings,
        ambienceVolume: effectiveAmbience,
        sfxVolume: effectiveSfx,
        muted: effectiveMuted,
      },
      effectiveAmbience,
      effectiveSfx,
      effectiveMuted,
    };
  }

  private applyAudioSettings() {
    const { audioSettings, effectiveAmbience, effectiveSfx, effectiveMuted } =
      this.getEffectiveAudioSettings();
    this.audio.updateSettings(audioSettings);
    soundManager.setMasterVolume(effectiveSfx);
    soundManager.setMusicVolume(effectiveAmbience);
    soundManager.setMuted(effectiveMuted);
    setVoiceBusVolume(effectiveSfx, effectiveMuted);
    setLivingRoomCctvAudio(this.room?.livingRoomGroup, {
      muted: effectiveMuted,
      volume: effectiveSfx,
    });
  }

  private getTargetPixelRatio(): number {
    if (this.isSoftwareGl) return 1;
    const dpr = window.devicePixelRatio || 1;
    const profile = GRAPHICS_TIER_PROFILES[this.resolvedQuality];
    const cap = this.isMobileViewport ? profile.mobilePixelRatioCap : profile.pixelRatioCap;
    return Math.min(dpr, cap);
  }

  private applyRoomAndEnvironmentProfile(quality: ResolvedGraphicsQuality) {
    const profile = GRAPHICS_TIER_PROFILES[quality];
    this.room?.setGraphicsQuality?.(quality);
    this.study?.setGraphicsQuality?.(quality);
    this.kitchen?.setGraphicsQuality?.(quality);
    this.stairwell?.setGraphicsQuality?.(quality);
    this.oldManRoom?.setGraphicsQuality?.(quality);
    this.postBedroomHallway?.setGraphicsQuality?.(quality);

    if (this.horrorPass) {
      this.horrorPass.enabled = !this.isSoftwareGl && profile.postProcessingEnabled;
    }

    if (this.scene && !this.endingCameraOverride) {
      this.scene.environmentIntensity = profile.envIntensity;
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.density = profile.fogDensity;
      }
    }
  }

  private syncShadowSettingsOnLightsAndMeshes(
    nextShadowsEnabled: boolean,
    targetShadowMapSize: number,
  ): { shadowStateChanged: boolean; meshesToSync: THREE.Mesh[] } {
    let anyLightShadowChanged = false;
    const meshesToSync: THREE.Mesh[] = [];

    if (this.scene) {
      this.scene.traverse((obj) => {
        if (obj instanceof THREE.Light) {
          const light = obj as THREE.Light & { shadow?: THREE.LightShadow };
          if (light.userData.originallyCastsShadow === undefined) {
            light.userData.originallyCastsShadow = Boolean(light.castShadow);
          }
          if (!light.userData.originallyCastsShadow) return;

          if (light.castShadow !== nextShadowsEnabled) {
            light.castShadow = nextShadowsEnabled;
            anyLightShadowChanged = true;
          }
          if (nextShadowsEnabled && targetShadowMapSize > 0 && light.shadow) {
            if (
              light.shadow.mapSize.width !== targetShadowMapSize ||
              light.shadow.mapSize.height !== targetShadowMapSize
            ) {
              light.shadow.mapSize.set(targetShadowMapSize, targetShadowMapSize);
              if (light.shadow.map) {
                light.shadow.map.dispose();
                light.shadow.map = null;
              }
              anyLightShadowChanged = true;
            }
          }
        } else if (obj instanceof THREE.Mesh) {
          if (obj.userData.originallyCastsShadow === undefined) {
            obj.userData.originallyCastsShadow = Boolean(obj.castShadow);
          }
          if (obj.userData.originallyCastsShadow) {
            const desiredCast = nextShadowsEnabled;
            if (obj.castShadow !== desiredCast) {
              meshesToSync.push(obj);
            }
          }
        }
      });
    }

    const shadowStateChanged =
      this.renderer.shadowMap.enabled !== nextShadowsEnabled ||
      this.renderer.shadowMap.type !== THREE.PCFSoftShadowMap ||
      anyLightShadowChanged;

    this.renderer.shadowMap.enabled = nextShadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.forceShadowMapRefresh = true;

    return { shadowStateChanged, meshesToSync };
  }

  private applyGraphicsSettingsSync(forceRecompile = false) {
    if (!this.renderer) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.resolvedQuality = resolveGraphicsQuality(
      this.settings.graphicsQuality,
      this.autoDetectedQuality,
    );
    const profile = GRAPHICS_TIER_PROFILES[this.resolvedQuality];
    const targetPixelRatio = this.getTargetPixelRatio();

    this.renderer.setPixelRatio(targetPixelRatio);
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setPixelRatio(targetPixelRatio);
      this.composer.setSize(width, height);
    }

    this.applyRoomAndEnvironmentProfile(this.resolvedQuality);

    const nextShadowsEnabled =
      !this.isSoftwareGl && profile.shadowsAllowed && this.settings.shadows !== 'off';
    const { shadowStateChanged, meshesToSync } = this.syncShadowSettingsOnLightsAndMeshes(
      nextShadowsEnabled,
      profile.shadowMapSize,
    );
    for (let i = 0; i < meshesToSync.length; i++) {
      meshesToSync[i].castShadow = nextShadowsEnabled;
    }

    if ((shadowStateChanged || forceRecompile) && this.scene) {
      this.scene.traverse((obj) => {
        const renderable = obj as THREE.Mesh | THREE.Points | THREE.Line | THREE.Sprite;
        if (!renderable.material) return;
        const mats = Array.isArray(renderable.material)
          ? renderable.material
          : [renderable.material];
        for (let i = 0; i < mats.length; i++) {
          const mat = mats[i] as THREE.Material & { precision?: string | null };
          if ('precision' in mat) {
            mat.precision = profile.materialPrecision;
          }
          mat.needsUpdate = true;
        }
      });
    }
  }

  private async applyGraphicsSettingsAsync() {
    if (!this.renderer || this.disposed) return;

    const token = ++this.graphicsApplyToken;
    const isStale = () => this.disposed || token !== this.graphicsApplyToken;
    const yieldFrame = () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          window.setTimeout(resolve, 16);
        });
      });
    const emitProgress = (percent: number, stage: GraphicsApplyProgress['stage']) => {
      this.graphicsApplyProgress = { active: true, percent, stage };
      this.pushHudSnapshot(true);
    };

    const nextResolved = resolveGraphicsQuality(
      this.settings.graphicsQuality,
      this.autoDetectedQuality,
    );
    this.resolvedQuality = nextResolved;
    const profile = GRAPHICS_TIER_PROFILES[nextResolved];

    emitProgress(10, 'preparing');
    await yieldFrame();
    if (isStale()) return;

    // Step 2: Pixel Ratio, Composer & Environment Flags
    emitProgress(26, 'resolution');
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const targetPixelRatio = this.getTargetPixelRatio();
    this.renderer.setPixelRatio(targetPixelRatio);
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setPixelRatio(targetPixelRatio);
      this.composer.setSize(width, height);
    }
    this.applyRoomAndEnvironmentProfile(nextResolved);
    await yieldFrame();
    if (isStale()) return;

    // Step 3: Shadows & Mesh castShadow flags (chunked 150 meshes/frame)
    emitProgress(44, 'shadows');
    const nextShadowsEnabled =
      !this.isSoftwareGl && profile.shadowsAllowed && this.settings.shadows !== 'off';
    const { shadowStateChanged, meshesToSync } = this.syncShadowSettingsOnLightsAndMeshes(
      nextShadowsEnabled,
      profile.shadowMapSize,
    );
    const MESH_BATCH = 150;
    for (let i = 0; i < meshesToSync.length; i++) {
      meshesToSync[i].castShadow = nextShadowsEnabled;
      if ((i + 1) % MESH_BATCH === 0 && i + 1 < meshesToSync.length) {
        await yieldFrame();
        if (isStale()) return;
      }
    }
    await yieldFrame();
    if (isStale()) return;

    // Step 4: Texture Anisotropy Filtering (chunked 14 textures/frame)
    emitProgress(62, 'textures');
    const uniqueTextures = new Set<THREE.Texture>();
    const collectTex = (mat: THREE.Material | null | undefined) => {
      if (!mat) return;
      const rec = mat as unknown as Record<string, unknown>;
      for (const k of Object.keys(rec)) {
        const v = rec[k];
        if (v instanceof THREE.Texture && !(v instanceof THREE.VideoTexture)) {
          uniqueTextures.add(v);
        }
      }
    };
    if (this.textures) {
      const packRec = this.textures as unknown as Record<string, unknown>;
      for (const k of Object.keys(packRec)) {
        const v = packRec[k];
        if (v instanceof THREE.Texture && !(v instanceof THREE.VideoTexture)) {
          uniqueTextures.add(v);
        }
      }
    }
    this.scene?.traverse((obj) => {
      const r = obj as THREE.Mesh | THREE.Points | THREE.Line | THREE.Sprite;
      if (!r.material) return;
      if (Array.isArray(r.material)) {
        for (let i = 0; i < r.material.length; i++) collectTex(r.material[i]);
      } else {
        collectTex(r.material);
      }
    });

    const targetAniso = Math.min(
      this.renderer.capabilities.getMaxAnisotropy(),
      profile.anisotropy,
    );
    const texList = Array.from(uniqueTextures);
    const TEX_BATCH = 14;
    for (let i = 0; i < texList.length; i += TEX_BATCH) {
      const end = Math.min(texList.length, i + TEX_BATCH);
      for (let j = i; j < end; j++) {
        const tex = texList[j];
        if (tex.anisotropy !== targetAniso) {
          tex.anisotropy = targetAniso;
          tex.needsUpdate = true;
        }
      }
      const pct = 62 + Math.round((end / Math.max(1, texList.length)) * 18);
      emitProgress(pct, 'textures');
      await yieldFrame();
      if (isStale()) return;
    }

    // Step 5: Material Precision & Non-Blocking Shader Compile
    emitProgress(84, 'shaders');
    const uniqueMats = new Set<THREE.Material>();
    let anyPrecisionDiff = false;
    this.scene?.traverse((obj) => {
      const r = obj as THREE.Mesh | THREE.Points | THREE.Line | THREE.Sprite;
      if (!r.material) return;
      const mats = Array.isArray(r.material) ? r.material : [r.material];
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i] as THREE.Material & { precision?: string | null };
        if (m && !uniqueMats.has(m)) {
          uniqueMats.add(m);
          if ('precision' in m && m.precision !== profile.materialPrecision) {
            anyPrecisionDiff = true;
          }
        }
      }
    });

    if (shadowStateChanged || anyPrecisionDiff) {
      const matList = Array.from(uniqueMats);
      const MAT_BATCH = 45;
      for (let i = 0; i < matList.length; i += MAT_BATCH) {
        const end = Math.min(matList.length, i + MAT_BATCH);
        for (let j = i; j < end; j++) {
          const mat = matList[j] as THREE.Material & { precision?: string | null };
          if ('precision' in mat) {
            mat.precision = profile.materialPrecision;
          }
          mat.needsUpdate = true;
        }
        const pct = 84 + Math.round((end / Math.max(1, matList.length)) * 8);
        emitProgress(pct, 'shaders');
        await yieldFrame();
        if (isStale()) return;
      }

      if (!this.isSoftwareGl && this.scene) {
        emitProgress(94, 'shaders');
        if (
          'compileAsync' in this.renderer &&
          typeof this.renderer.compileAsync === 'function'
        ) {
          await this.renderer.compileAsync(this.scene, this.camera);
        } else {
          await yieldFrame();
          if (isStale()) return;
          this.renderer.compile(this.scene, this.camera);
        }
        if (isStale()) return;
      }
    }

    emitProgress(100, 'done');
    this.lowFpsAccumSec = 0;
    this.fpsLastFrameMs = 0;
    await new Promise<void>((resolve) => window.setTimeout(resolve, 160));
    if (isStale()) return;

    this.graphicsApplyProgress = null;
    this.pushHudSnapshot(true);
  }

  private applyBrightnessCalibration(val: number) {
    const clamped = THREE.MathUtils.clamp(val, 0.5, 2.4);
    if (!this.renderer || !this.hemiLight) return;
    this.renderer.toneMappingExposure = clamped;
    this.hemiLight.intensity = Math.max(0.014, 0.03 * clamped);
  }

  private handleFloorboardBurialStarted = () => {
    this.floorboardBurialRequired = true;
    this.postBedroomHallway?.setDoorUnlocked(false);
  };

  private startAfterOldManDeathMusic() {
    if (this.afterOldManDeathMusicStarted) return;
    this.afterOldManDeathMusicStarted = true;
    soundManager.fadeInMusic('after_old_man_death', {
      targetVolume: 0.55,
      fadeDurationSec: 2.2,
      fadeOutPrevSec: 0.4,
      loop: true,
    });
  }

  private handleFloorboardBurialCompleted = () => {
    if (this.floorboardBurialCompleted) return;
    this.floorboardBurialCompleted = true;
    this.floorboardBurialRequired = false;
    this.clearSolvedPuzzleHints('oldman_floorboard');
    this.startAfterOldManDeathMusic();
    if (!this.postBedroomHallwayMounted) {
      this.mountPostBedroomHallway();
    }
    this.postBedroomDoorUnlockScheduled = false;
    this.postBedroomDoorUnlockTimer = 12.0;
  };

  public getNarrativeTime(): '3:00 AM' | '4:00 AM' {
    return this.narrativeTime;
  }

  private handleKeybindsChanged = (e: Event) => {
    const detail = (e as CustomEvent<KeybindsMap>).detail;
    this.keybinds = detail ? { ...detail } : loadKeybinds();
    this.pushHudSnapshot(true);
  };

  private handleStorageChanged = (e: StorageEvent) => {
    if (e.key === KEYBINDS_STORAGE_KEY) {
      this.keybinds = loadKeybinds();
      this.pushHudSnapshot(true);
    }
  };

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener(KEYBINDS_CHANGED_EVENT, this.handleKeybindsChanged);
    window.addEventListener('storage', this.handleStorageChanged);
    window.addEventListener('cheshm:floorboardBurialStarted', this.handleFloorboardBurialStarted);
    window.addEventListener(
      'cheshm:floorboardBurialCompleted',
      this.handleFloorboardBurialCompleted,
    );
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    document.addEventListener('pointerlockerror', this.handlePointerLockError);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    const canvas = this.renderer?.domElement;
    if (canvas) {
      canvas.addEventListener('pointerdown', this.handleCanvasPointerDown);
      canvas.addEventListener('wheel', this.handleCanvasWheel, { passive: false });
      canvas.addEventListener('contextmenu', this.handleCanvasContextMenu);
      canvas.addEventListener('touchstart', this.handleCanvasTouchStart, { passive: false });
      canvas.addEventListener('touchmove', this.handleCanvasTouchMove, { passive: false });
      canvas.addEventListener('touchend', this.handleCanvasTouchEnd);
      canvas.addEventListener('touchcancel', this.handleCanvasTouchEnd);
      window.addEventListener('pointerdown', this.handleWindowPointerDown);
      window.addEventListener('pointermove', this.handleWindowPointerMove);
      window.addEventListener('pointerup', this.handleWindowPointerUp);
      canvas.addEventListener('webglcontextlost', this.handleContextLost);
      canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
    }
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.webglError =
      this.settings.language === 'fa'
        ? 'زمینه گرافیکی WebGL قطع شد.'
        : 'WebGL context was lost.';
    this.pushHudSnapshot(true);
  };

  private handleContextRestored = () => {
    this.webglError = null;
    this.pushHudSnapshot(true);
  };

  private handleResize = () => {
    if (!this.renderer || !this.camera || this.disposed || this.orientationBlocked) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const targetPixelRatio = this.getTargetPixelRatio();
    if (
      width === this.lastResizeW &&
      height === this.lastResizeH &&
      Math.abs(targetPixelRatio - this.lastResizeDpr) < 1e-4
    ) {
      return;
    }
    this.lastResizeW = width;
    this.lastResizeH = height;
    this.lastResizeDpr = targetPixelRatio;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(targetPixelRatio);
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setPixelRatio(targetPixelRatio);
      this.composer.setSize(width, height);
    }
    this.forceShadowMapRefresh = true;
  };

  private handlePointerLockChange = () => {
    const wasLocked = this.pointerLocked;
    this.pointerLocked = document.pointerLockElement === this.renderer?.domElement;
    if (wasLocked && !this.pointerLocked) {
      this.resetHeldInputs(false);
    }
    this.pushHudSnapshot(true);
  };

  private handlePointerLockError = () => {
    this.pointerLocked = false;
    this.resetHeldInputs(false);
    this.pushHudSnapshot(true);
  };

  private clientToNdc(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const y = -(((clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
    return { x, y };
  }

  private resetHeldInputs(pushHud = true): void {
    this.keys = {};
    this.isDraggingLook = false;
    this.isDraggingInspect = false;
    this.clearFocusZoom(false);
    if (pushHud) {
      this.pushHudSnapshot(true);
    }
  }

  private handleWindowBlur = () => {
    this.resetHeldInputs(true);
  };

  private handleVisibilityChange = () => {
    if (document.hidden) {
      this.resetHeldInputs(true);
    }
  };

  private clearFocusZoom(immediateFovReset = false): void {
    this.isRightMouseZoomHeld = false;
    this.isTouchFocusZoomToggled = false;
    this.isFocusZoomed = false;
    if (immediateFovReset && this.camera && Math.abs(this.camera.fov - 60) > 0.01) {
      this.camera.fov = 60;
      this.camera.updateProjectionMatrix();
    }
  }

  private handleCanvasContextMenu = (e: MouseEvent) => {
    if (this.phase === 'jigsaw' || this.phase === 'playing' || this.phase === 'inspect3d') {
      e.preventDefault();
    }
  };

  private handleCanvasWheel = (e: WheelEvent) => {
    if (this.phase === 'jigsaw') {
      e.preventDefault();
      const ndc = this.clientToNdc(e.clientX, e.clientY);
      this.jigsawStage.handleWheel(e.deltaY, ndc.x, ndc.y);
      return;
    }
    if (this.phase === 'inspect3d') {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.14 : -0.14;
      this.zoomInspection3D(delta);
    }
  };

  private handleCanvasTouchStart = (e: TouchEvent) => {
    if (this.phase !== 'jigsaw') return;
    if (e.touches.length === 2) {
      e.preventDefault();
      this.jigsawTwoFingerActive = true;
      this.jigsawStage.handlePointerUp();
      const dx = e.touches[1].clientX - e.touches[0].clientX;
      const dy = e.touches[1].clientY - e.touches[0].clientY;
      this.jigsawTwoFingerAngle = Math.atan2(dy, dx);
    }
  };

  private handleCanvasTouchMove = (e: TouchEvent) => {
    if (this.phase !== 'jigsaw') return;
    if (e.touches.length === 2 && this.jigsawTwoFingerAngle !== null) {
      e.preventDefault();
      const dx = e.touches[1].clientX - e.touches[0].clientX;
      const dy = e.touches[1].clientY - e.touches[0].clientY;
      const ang = Math.atan2(dy, dx);
      let delta = ang - this.jigsawTwoFingerAngle;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      this.jigsawTwoFingerAngle = ang;
      if (Math.abs(delta) > 0.004) {
        this.jigsawStage.rotateSelectedBy(-delta);
      }
    }
  };

  private handleCanvasTouchEnd = (e: TouchEvent) => {
    if (e.touches.length < 2) {
      this.jigsawTwoFingerActive = false;
      this.jigsawTwoFingerAngle = null;
    }
  };

  private isEditableEventTarget(target: EventTarget | null): boolean {
    const targetEl = target as HTMLElement | null;
    return Boolean(
      targetEl &&
        (targetEl.tagName === 'INPUT' ||
          targetEl.tagName === 'TEXTAREA' ||
          targetEl.tagName === 'SELECT' ||
          targetEl.isContentEditable),
    );
  }

  private isInteractiveKeyGuardPhase(): boolean {
    return (
      this.phase === 'playing' ||
      this.phase === 'jigsaw' ||
      this.phase === 'inspect3d' ||
      this.phase === 'clock' ||
      this.phase === 'lockbox' ||
      Boolean(this.chessPuzzle?.isOpen())
    );
  }

  private syncModifierKeysFromEvent(e: KeyboardEvent): void {
    if (!e.ctrlKey) {
      this.keys.ControlLeft = false;
      this.keys.ControlRight = false;
    }
    if (!e.shiftKey) {
      this.keys.ShiftLeft = false;
      this.keys.ShiftRight = false;
    }
    if (!e.altKey) {
      this.keys.AltLeft = false;
      this.keys.AltRight = false;
    }
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    const isEditableTarget = this.isEditableEventTarget(e.target);

    if (!isEditableTarget) {
      this.keys[e.code] = true;
      this.syncModifierKeysFromEvent(e);
    }

    if (import.meta.env.DEV && e.code === 'F9' && !e.repeat) {
      e.preventDefault();
      triggerDevActSkip(this);
      return;
    }

    if (!isEditableTarget && this.isInteractiveKeyGuardPhase()) {
      if (isGuardedModifierOrTabCode(e.code)) {
        e.preventDefault();
      } else if (
        e.code !== 'Escape' &&
        e.code !== 'F11' &&
        e.code !== 'F12' &&
        (isGameplayKeyCode(e.code, this.keybinds) ||
          ((e.ctrlKey || e.altKey || e.metaKey) &&
            (e.code.startsWith('Key') ||
              e.code.startsWith('Arrow') ||
              e.code === 'Space' ||
              e.code === 'Tab')))
      ) {
        e.preventDefault();
      }
    }

    const isPauseKey =
      e.code === 'Escape' || matchesActionCode(e.code, this.keybinds, 'pause');
    const isInteractKey = matchesActionCode(e.code, this.keybinds, 'interact');
    const isInventoryKey = matchesActionCode(e.code, this.keybinds, 'inventory');
    const isLanternKey = matchesActionCode(e.code, this.keybinds, 'lantern');
    const isCrouchKey = matchesActionCode(e.code, this.keybinds, 'crouch');
    const isHintKey = matchesActionCode(e.code, this.keybinds, 'requestHint');

    if (this.phase === 'jigsaw') {
      if (isPauseKey) {
        e.preventDefault();
        this.closeJigsawPuzzle();
      } else if (e.code === 'KeyR' && !e.repeat) {
        e.preventDefault();
        this.rotateJigsawPiece(e.shiftKey ? Math.PI / 4 : -Math.PI / 4);
      } else if (e.code === 'KeyQ' && !e.repeat) {
        e.preventDefault();
        this.rotateJigsawPiece(Math.PI / 4);
      } else if (e.code === 'KeyE' && !e.repeat) {
        e.preventDefault();
        this.rotateJigsawPiece(-Math.PI / 4);
      }
      return;
    }

    if (this.phase === 'inspect3d') {
      if (isPauseKey || isInteractKey) {
        e.preventDefault();
        this.closeInspection();
      }
      return;
    }

    if (this.chessPuzzle?.isOpen()) {
      if (isPauseKey) {
        e.preventDefault();
        this.chessPuzzle.closeView();
      }
      return;
    }

    if (this.phase === 'clock') {
      if (isPauseKey) {
        e.preventDefault();
        this.closeKitchenClock();
      } else if (
        (e.code === 'Tab' ||
          matchesActionCode(e.code, this.keybinds, 'moveForward') ||
          matchesActionCode(e.code, this.keybinds, 'moveBackward') ||
          e.code === 'ArrowUp' ||
          e.code === 'ArrowDown') &&
        !e.repeat
      ) {
        e.preventDefault();
        this.kitchen.clockPuzzle.toggleActiveHand();
      }
      return;
    }

    if (this.phase === 'lockbox') {
      if (isPauseKey) {
        e.preventDefault();
        this.closeLockbox();
      }
      return;
    }

    if (isInventoryKey) {
      if (e.code === 'Tab') {
        e.preventDefault();
      }
      if (
        !e.repeat &&
        this.phase === 'playing' &&
        !this.endingCameraOverride &&
        !(this.oldManClimax?.isChoreographyActive() ?? false)
      ) {
        this.toggleInventory();
      }
      return;
    }

    if (isPauseKey && this.phase === 'playing' && this.inventorySystem.isOpen) {
      e.preventDefault();
      this.toggleInventory();
      return;
    }

    if (
      isPauseKey &&
      !e.repeat &&
      this.phase === 'playing' &&
      !this.endingCameraOverride &&
      (e.code !== 'Escape' || !this.pointerLocked)
    ) {
      e.preventDefault();
      this.pauseGame();
      return;
    }

    if (this.phase !== 'playing' || this.endingCameraOverride) return;

    if (isEditableTarget) return;

    if (
      this.hintsEnabled &&
      isHintKey &&
      !e.repeat &&
      !(this.oldManClimax?.isChoreographyActive() ?? false)
    ) {
      e.preventDefault();
      this.requestPuzzleHint();
    } else if (isLanternKey && !e.repeat) {
      this.cycleLanternMode();
    } else if (isInteractKey && !e.repeat) {
      this.inspectHoveredProp();
    } else if (isCrouchKey && !e.repeat) {
      this.toggleCrouch();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
    this.syncModifierKeysFromEvent(e);

    if (
      !this.isEditableEventTarget(e.target) &&
      this.isInteractiveKeyGuardPhase() &&
      isGuardedModifierOrTabCode(e.code)
    ) {
      e.preventDefault();
    }
  };

  private handleCanvasPointerDown = (e: PointerEvent) => {
    soundManager.unlock();
    if (this.phase === 'jigsaw') {
      if (this.jigsawTwoFingerActive) return;
      const ndc = this.clientToNdc(e.clientX, e.clientY);
      this.jigsawPointerLastX = e.clientX;
      this.jigsawStage.handlePointerDown(ndc.x, ndc.y, e.button);
      return;
    }

    if (this.chessPuzzle?.isOpen()) {
      const rect = this.renderer?.domElement.getBoundingClientRect();
      if (rect) {
        this.chessPuzzle.handlePointerDown(e.clientX, e.clientY, rect, this.camera);
      }
      return;
    }

    if (this.phase === 'clock') {
      const rect = this.renderer?.domElement.getBoundingClientRect();
      if (rect) {
        this.kitchen.clockPuzzle.handlePointerDown(
          e.clientX,
          e.clientY,
          rect,
          this.camera,
          this.kitchen.clockDialWorldPos,
        );
      }
      return;
    }

    if (this.phase === 'inspect3d') {
      this.isDraggingInspect = true;
      this.inspectLastX = e.clientX;
      this.inspectLastY = e.clientY;
      return;
    }

    if (this.phase !== 'playing' || this.endingCameraOverride) return;
    this.audio.unlockAndStart();

    if (e.pointerType === 'touch') return;

    if (e.button === 2) {
      if (!this.inventorySystem.isOpen && !this.climaxLookBlocked && !this.isFinalDoorViewLocked) {
        this.isRightMouseZoomHeld = true;
      }
      return;
    }

    if (this.pointerLocked) {
      if (e.button === 0) {
        this.inspectHoveredProp();
      }
      return;
    }

    if (this.isFinalDoorViewLocked) return;

    this.isDraggingLook = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
  };

  private handleWindowPointerDown = (e: PointerEvent) => {
    if (this.phase === 'inspect3d') {
      this.inspectPointerDownActive = true;
      this.inspectPointerDownX = e.clientX;
      this.inspectPointerDownY = e.clientY;
      this.inspectPointerDownOnUi =
        e.target instanceof HTMLElement && Boolean(e.target.closest('button, a, input'));
    } else {
      this.inspectPointerDownActive = false;
    }
  };

  private handleWindowPointerMove = (e: PointerEvent) => {
    if (this.phase === 'jigsaw') {
      if (this.jigsawTwoFingerActive) return;
      const ndc = this.clientToNdc(e.clientX, e.clientY);
      const dx = e.clientX - this.jigsawPointerLastX;
      this.jigsawPointerLastX = e.clientX;
      this.jigsawStage.handlePointerMove(ndc.x, ndc.y, dx);
      return;
    }

    if (this.chessPuzzle?.isOpen()) {
      const rect = this.renderer?.domElement.getBoundingClientRect();
      const canvas = this.renderer?.domElement;
      if (rect && canvas) {
        this.chessPuzzle.handlePointerMove(e.clientX, e.clientY, rect, this.camera, canvas);
      }
      return;
    }

    if (this.phase === 'clock') {
      const rect = this.renderer?.domElement.getBoundingClientRect();
      if (rect) {
        this.kitchen.clockPuzzle.handlePointerMove(
          e.clientX,
          e.clientY,
          rect,
          this.camera,
          this.kitchen.clockDialWorldPos,
        );
      }
      return;
    }

    if (this.phase === 'inspect3d' && this.isDraggingInspect) {
      const dx = e.clientX - this.inspectLastX;
      const dy = e.clientY - this.inspectLastY;
      this.inspectLastX = e.clientX;
      this.inspectLastY = e.clientY;
      this.inspectStage.rotateBy(dx, dy);
      this.checkStudyNoteFlipDiscovery();
      return;
    }

    if (
      this.phase !== 'playing' ||
      this.climaxLookBlocked ||
      this.endingCameraOverride ||
      this.isFinalDoorViewLocked
    ) {
      return;
    }
    const fovScale = THREE.MathUtils.clamp((this.camera?.fov ?? 60) / 60, 0.35, 1);
    const sens = 0.0022 * this.settings.mouseSensitivity * fovScale;

    if (this.pointerLocked) {
      this.yaw -= e.movementX * sens;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch - e.movementY * sens,
        -Math.PI * 0.42,
        Math.PI * 0.42,
      );
    } else if (this.isDraggingLook && e.pointerType !== 'touch') {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      this.yaw -= dx * sens * 1.35;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch - dy * sens * 1.35,
        -Math.PI * 0.42,
        Math.PI * 0.42,
      );
    }
  };

  private handleWindowPointerUp = (e: PointerEvent) => {
    if (e.button === 2) {
      this.isRightMouseZoomHeld = false;
    }
    if (this.phase === 'jigsaw') {
      this.jigsawStage.handlePointerUp();
      return;
    }

    if (this.chessPuzzle?.isOpen()) {
      return;
    }

    if (this.phase === 'clock') {
      this.kitchen.clockPuzzle.handlePointerUp();
      return;
    }

    if (this.phase === 'inspect3d') {
      this.isDraggingInspect = false;
      const wasDown = this.inspectPointerDownActive;
      this.inspectPointerDownActive = false;
      if (
        wasDown &&
        !this.inspectPointerDownOnUi &&
        (e.button === 0 || e.pointerType === 'touch') &&
        Math.hypot(e.clientX - this.inspectPointerDownX, e.clientY - this.inspectPointerDownY) < 6
      ) {
        const ndc = this.clientToNdc(e.clientX, e.clientY);
        this._inspectNdc.set(ndc.x, ndc.y);
        this.inspectRaycaster.setFromCamera(this._inspectNdc, this.camera);
        this.inspectStage.handlePointerClick(this.inspectRaycaster);
      }
      return;
    }

    if (this.isDraggingInspect) {
      this.isDraggingInspect = false;
      return;
    }
    if (!this.isDraggingLook) return;
    this.isDraggingLook = false;
    const moved = Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY);
    if (moved < 5 && this.phase === 'playing' && !this.endingCameraOverride) {
      if (
        this.interactionSystem.hoveredProp ||
        this.canvasPuzzle?.isHovered() ||
        this.chessPuzzle?.isHovered() ||
        this.oldManClimax?.getHoveredItem() ||
        this.postBedroomHallway?.getHoveredId() ||
        this.floorboardPuzzle?.isHovered() ||
        this.oldManRoom?.act4Interrogation?.isMirrorHovered()
      ) {
        this.inspectHoveredProp();
      } else if (!this.inventorySystem.isOpen) {
        this.requestPointerLockSafe();
      }
    }
  };

  public requestPointerLockSafe() {
    if (this.isTouchDevice || this.inventorySystem.isOpen) return;
    try {
      const el = this.renderer?.domElement;
      if (el && document.pointerLockElement !== el && el.requestPointerLock) {
        const res = el.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
    } catch {
      // Ignore iframe restriction
    }
  }

  public async unlockAudio() {
    soundManager.unlock();
    const ok = await this.audio.unlockLobbyAudio();
    if (this.disposed) return;
    if (ok) {
      this.audioUnlocked = true;
      this.showAudioGate = false;
      this.pushHudSnapshot(true);
    }
  }

  public setMenuHoverStart(hovering: boolean) {
    if (!this.room) return;
    this.room.setMenuEyeHover(hovering, this.phase === 'menu' && this.menuView === 'main');
  }

  public setMenuView(view: MenuCameraView) {
    if (this.phase !== 'menu' || !this.room) return;
    if (this.menuView === view) return;

    const prevView = this.menuView;
    const wasInHallway = prevView === 'about' || this.menuCurrentPos.z < -5.2;
    this.menuView = view;

    // Mirror eye glow is only active on the default main lobby view
    this.room.setMenuEyeHover(false, view === 'main');
    // Subtle CRT static ambiance while framing the old television in Controls
    this.room.setMenuPreviewTVGlow(view === 'controls');

    const target = MENU_VIEWPOINTS[view];

    if (view === 'about') {
      // Activate hallway geometry & sconce lights and swing the Living Room exit door open
      this.menuHallwayPreviewActive = true;
      this.zoneManager.setZoneActive('hallway', true);
      this.room.setMenuPreviewDoorOpen(true);

      // Smooth cubic Bezier fly-through centered cleanly through the doorway (X=0, Z=-6.0)
      _flyP0.copy(this.menuCurrentPos);
      _flyP1.set(0.0, 1.92, -3.2);
      _flyP2.set(0.0, 1.82, -6.1);
      _flyP3.copy(target.pos);

      _flyL0.copy(this.menuCurrentLook);
      _flyL1.set(0.0, 1.72, -6.5);
      _flyL2.set(0.18, 1.66, -10.8);
      _flyL3.copy(target.look);

      this.menuFlyActive = true;
      this.menuFlyElapsed = 0;
      this.menuFlyDuration = 2.1;
    } else if (wasInHallway) {
      // Glide smoothly back out of the dark hallway through the open doorway into the Living Room
      this.room.setMenuPreviewDoorOpen(true);

      _flyP0.copy(this.menuCurrentPos);
      _flyP1.set(0.0, 1.82, -6.1);
      _flyP2.set(0.25, 1.92, -3.1);
      _flyP3.copy(target.pos);

      _flyL0.copy(this.menuCurrentLook);
      _flyL1.set(0.0, 1.7, -3.6);
      _flyL2.copy(target.look);
      _flyL3.copy(target.look);

      this.menuFlyActive = true;
      this.menuFlyElapsed = 0;
      this.menuFlyDuration = 1.75;
    } else {
      // Direct silky damped Living Room glide (main <-> settings <-> controls)
      this.menuFlyActive = false;
    }
  }

  public async startDive() {
    if (this.phase !== 'menu') return;

    stopActiveVoice();
    resumeActiveVoice();
    this.cancelPendingLivingRoomNarratorTimer();
    this.act1LivingRoomVoPlayed = false;
    this.doorNarratorRunId += 1;
    this.doorNarratorAudioDone = false;
    soundManager.unlock();
    this.audio.setPaused(false);
    soundManager.setPaused(false);
    this.kitchenRadioHasTape = false;
    this.kitchen?.restoreOpenContainers([]);
    this.kitchen?.setMorseGuideCollected(false);
    this.accumulatedPlayTimeSeconds = 0;
    this.currentSessionElapsedSeconds = 0;
    this.runWrongAttempts = 0;
    this.studyArchiveComplete = false;
    this.chessCheckmateTriggered = false;
    this.frozenEndingStats = null;
    this.clearFocusZoom(true);
    this.isFinalDoorViewLocked = false;
    this.hintSystem.reset();
    this.hintSystem.setEnabled(this.hintsEnabled);
    this.inventorySystem.removeDynamicHintItems();
    this.autoSelectInventoryItemId = null;
    this.pendingStudyBookCollapseSequence = false;
    this.syncHeartConditionToSubsystems();
    this.audio.setAmbientZone('living_room', 0.2);

    // Cleanly reset any menu preview states so Act 1 begins in its pristine state
    this.menuView = 'main';
    this.menuFlyActive = false;
    this.room?.setMenuPreviewTVGlow(false);
    this.room?.setMenuPreviewDoorOpen(false);
    if (this.menuHallwayPreviewActive && !this.doorUnlocked) {
      this.menuHallwayPreviewActive = false;
      this.zoneManager.setZoneActive('hallway', false);
    }

    // Capture exact live menu pose (including breathing sway) so there is zero frame snap
    _diveStartPos.copy(this.camera.position);
    _diveStartQuat.copy(this.camera.quaternion);
    _diveEndPos.set(0, 1.65, 3.3);
    this.playerPos.copy(_diveEndPos);
    this.yaw = 0;
    this.pitch = -0.04;
    _diveEndQuat.setFromEuler(_dipEuler.set(this.pitch, this.yaw, 0, 'YXZ'));

    this.phase = 'diving';
    this.diveElapsed = 0;
    this.diveCrossfadeFired = false;
    this.diveLanternRevealed = false;
    this.diveBlurIntensity = 0;
    this.keys = {};
    this.joystickInput = { x: 0, y: 0 };
    this.interactionSystem.clearHover();
    this.room?.setMenuEyeHover(false, false);
    this.pushHudSnapshot(true);

    await this.audio.prepareDiveCrossfade();
    soundManager.unlock();
    if (this.audio.isContextRunning()) {
      this.audioUnlocked = true;
      this.showAudioGate = false;
      this.pushHudSnapshot(true);
    }
  }

  public confirmCalibration() {
    if (this.phase !== 'calibration') return;
    this.phase = 'menu';
    void this.initMenuAudio();
    this.pushHudSnapshot(true);
  }

  private cancelPendingLivingRoomNarratorTimer() {
    this.act1LivingRoomVoRunToken += 1;
    this.act1LivingRoomVoDelayRemainingSec = -1;
  }

  private playAct1IntroNarrator() {
    this.cancelPendingLivingRoomNarratorTimer();
    if (this.act1LivingRoomVoPlayed) {
      void playVoiceCue('narrator_act1_intro');
      return;
    }
    const token = this.act1LivingRoomVoRunToken;
    void playVoiceCue('narrator_act1_intro', {
      onAudioEnded: () => {
        if (
          this.disposed ||
          token !== this.act1LivingRoomVoRunToken ||
          this.act1LivingRoomVoPlayed ||
          !this.zoneManager.isZoneActive('living_room') ||
          this.inStudy ||
          this.inKitchen ||
          this.inBedroom ||
          this.previousZonesUnloaded
        ) {
          return;
        }
        this.act1LivingRoomVoDelayRemainingSec = 7.5;
      },
    });
  }

  public async startGame() {
    this.phase = 'playing';
    this.lantern.group.visible = true;
    this.lantern.setBlackout(false);
    this.pushHudSnapshot(true);
    this.requestPointerLockSafe();
    soundManager.unlock();
    await this.audio.unlockAndStart();
    soundManager.preload([
      'door_open_1',
      'door_open_2',
      'door_close',
      'footstep_wood_normal',
      'footstep_wood_heavy',
    ]);
    this.audio.setPaused(false);
    resumeActiveVoice();
    this.playAct1IntroNarrator();
    await this.audio.transitionToAct1();
  }

  public async startFromAct1Loop() {
    stopActiveVoice();
    this.cancelPendingLivingRoomNarratorTimer();
    this.doorNarratorRunId += 1;
    this.doorNarratorAudioDone = false;
    saveManager.incrementLoopAndResetToAct1({
      hintsEnabled: this.hintsEnabled,
      heartConditionMode: this.heartConditionMode,
    });
    this.cluesRead.clear();
    this.oldManClimaxSaved = false;
    this.kitchenSurgeSaved = false;
    this.savingIndicatorTimer = 2.0;
    this.phase = 'playing';
    this.audioUnlocked = true;
    this.showAudioGate = false;
    this.playerPos.set(0, 1.65, 3.3);
    this.yaw = 0;
    this.pitch = -0.04;
    this.camera.position.copy(this.playerPos);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.room?.setMenuEyeHover(false, false);
    this.room?.setMenuPreviewTVGlow(false);
    this.room?.setMenuPreviewDoorOpen(false);
    this.endingFade = 0;
    this.endingVariant = null;
    this.accumulatedPlayTimeSeconds = 0;
    this.currentSessionElapsedSeconds = 0;
    this.runWrongAttempts = 0;
    this.studyArchiveComplete = false;
    this.chessCheckmateTriggered = false;
    this.frozenEndingStats = null;
    this.clearFocusZoom(true);
    this.hintSystem.reset();
    this.hintSystem.setEnabled(this.hintsEnabled);
    this.inventorySystem.removeDynamicHintItems();
    this.syncHeartConditionToSubsystems();
    this.autoSelectInventoryItemId = null;
    this.endingSilenceActive = false;
    this.endingCameraOverride = false;
    this.isFinalDoorViewLocked = false;
    this.afterOldManDeathMusicStarted = false;
    this.act4MentalAttackActive = false;
    this.act4VisitorWhisperRainDucked = false;
    this.voiceDialogueRainDucked = false;
    this.act1LivingRoomVoPlayed = false;
    this.act1LanternSlitVoPlayed = false;
    this.act2BedroomEntryVoPlayed = false;
    this.act3HideBodyVoPlayed = false;
    this.act4HeartbeatIntensity = 0;
    this.act4CameraTremor = 0;
    soundManager.setEndingMusicVariant(null);
    soundManager.setRainAmbienceDucked(false);
    soundManager.setVoiceDialogueRainDucked(false);
    soundManager.stopNonPositional('mental_attack', 0);
    soundManager.stopMusic(0.85);
    await this.startGame();
  }

  private buildCollectedInventoryIds(): string[] {
    const ids = this.inventorySystem
      .getSnapshot()
      .filter((item) => item.collected)
      .map((item) => item.id as string);
    if (!this.floorboardPuzzle?.areRemainsBuried() && this.oldManClimax) {
      for (const item of this.oldManClimax.getCollectedInventoryItems()) {
        if (!this.droppedClimaxItemIds.has(item.id) && !ids.includes(item.id)) {
          ids.push(item.id);
        }
      }
    }
    return ids;
  }

  private buildSolvedPuzzlesList(): string[] {
    const solved: string[] = [];
    if (this.canvasPuzzle?.isSolved()) solved.push('canvas_puzzle_solved');
    if (this.boxUnlocked) solved.push('box_unlocked');
    if (this.inventorySystem.lanternAssembled) solved.push('lantern_assembled');
    if (this.tvTriggered) solved.push('tv_triggered');
    if (this.doorSecretDiscovered) solved.push('door_secret_discovered');
    if (this.climaxState === 'done') solved.push('mirror_climax_done');
    if (this.doorUnlocked) solved.push('door_unlocked');
    if (this.doorWideOpen) solved.push('door_wide_open');
    if (this.hallwaySlamTriggered) solved.push('hallway_slam_triggered');
    if (this.room?.isStudyDoorOpen()) solved.push('study_door_open');
    if (this.doctorNameDiscovered) solved.push('doctor_name_discovered');
    if (this.studyBulb2Exploded) solved.push('study_bulb2_exploded');
    if (this.archiveLedgerCollected) solved.push('archive_ledger_collected');
    if (this.collectedScraps.scrap1) solved.push('scrap_1');
    if (this.collectedScraps.scrap2) solved.push('scrap_2');
    if (this.collectedScraps.scrap3) solved.push('scrap_3');
    if (this.jigsawSolved || this.jigsawKeyRowConnected) solved.push('jigsaw_solved');
    if (this.studyDoorAutoClosed) solved.push('study_door_auto_closed');
    if (this.hollowBookCollected) solved.push('hollow_book_collected');
    if (this.studyPermanentlyLocked) solved.push('study_permanently_locked');
    if (this.inventorySystem.isKitchenDoorUnlocked()) solved.push('kitchen_door_unlocked');
    if (this.room?.isKitchenDoorOpen()) solved.push('kitchen_door_open');
    if (this.kitchenRadioHasTape) solved.push('kitchen_radio_has_tape');
    if (
      this.kitchen?.isMorseGuideCollected() ||
      this.inventorySystem.hasItem('morse_code_guide')
    ) {
      solved.push('kitchen_morse_guide_collected');
    }
    if (this.kitchen?.clockPuzzle.state.solved) solved.push('kitchen_clock_solved');
    if (this.kitchen?.clockPuzzle.state.pryingToolTaken) solved.push('kitchen_crowbar_taken');
    if (this.kitchen?.sinkPuzzle.state.gratePried) solved.push('kitchen_sink_pried');
    if (this.kitchen?.sinkPuzzle.state.stairwellKeyTaken) solved.push('kitchen_stairwell_key_taken');
    if (this.nonEuclideanLivingRoom?.isCompleted()) solved.push('non_euclidean_completed');
    if (this.stairwell?.isStairwellDoorUnlocked()) solved.push('stairwell_door_unlocked');
    if (this.stairwell?.isStairwellDoorOpen()) solved.push('stairwell_door_open');
    if (this.stairwell?.isBedroomDoorOpen()) solved.push('bedroom_door_open');
    if (this.previousZonesUnloaded) solved.push('previous_zones_unloaded');
    if (this.chessCheckmateTriggered) solved.push('chess_checkmate_triggered');
    if (this.oldManClimax?.isAwakened()) solved.push('oldman_climax_awakened');
    if (this.oldManClimax?.isItemCollected('golden_pocket_watch')) solved.push('watch_collected');
    if (this.oldManClimax?.isItemCollected('old_eyeglasses')) solved.push('glasses_collected');
    if (this.floorboardPuzzle && this.floorboardPuzzle.getStage() !== 'locked') {
      solved.push('floorboard_activated');
    }
    if (this.floorboardBurialCompleted || this.floorboardPuzzle?.isCompleted()) {
      solved.push('floorboard_buried');
    }
    if (this.act1LivingRoomVoPlayed) solved.push('act1_livingroom_narrator_played');
    if (this.postBedroomHallwayMounted) solved.push('post_bedroom_hallway_mounted');
    if (this.postBedroomDoorUnlockScheduled) solved.push('post_bedroom_door_unlocked');
    return solved;
  }

  private updateStudyArchiveCompleteFlag(): void {
    if (this.studyArchiveComplete) return;
    const hasDoctorNote =
      this.doctorNameDiscovered ||
      this.cluesRead.has('study_doctor_note') ||
      this.inventorySystem.hasItem('study_doctor_note');
    if (
      this.archiveLedgerCollected &&
      this.collectedScraps.scrap1 &&
      this.collectedScraps.scrap2 &&
      this.collectedScraps.scrap3 &&
      hasDoctorNote &&
      (this.hollowBookCollected || this.jigsawSolved)
    ) {
      this.studyArchiveComplete = true;
    }
  }

  public triggerCheckpointSave(
    act: SaveActNumber,
    checkpointId: string,
    labelFa: string,
    labelEn: string,
  ): void {
    this.updateStudyArchiveCompleteFlag();
    this.cleanupHintsForAllSolvedPuzzles();
    saveManager.saveCheckpoint({
      act,
      checkpointId,
      checkpointLabel: {
        fa: labelFa,
        en: labelEn,
      },
      playerPosition: {
        x: this.playerPos.x,
        y: this.playerPos.y,
        z: this.playerPos.z,
      },
      playerRotationY: this.yaw,
      inventory: this.buildCollectedInventoryIds(),
      cluesRead: Array.from(this.cluesRead),
      puzzlesSolved: this.buildSolvedPuzzlesList(),
      lanternOn: this.inventorySystem.lanternMode !== 0,
      hasPlayedLivingroomNarrator: this.act1LivingRoomVoPlayed,
      kitchenOpenContainers: this.previousZonesUnloaded
        ? []
        : (this.kitchen?.getOpenContainerIds() ?? []),
      accumulatedPlayTimeSeconds: this.getTotalPlayTimeSeconds(),
      totalHintsUsed: this.hintSystem.getTotalHintsUsed(),
      hintsEnabled: this.hintsEnabled,
      heartConditionMode: this.heartConditionMode,
      studyArchiveComplete: this.studyArchiveComplete,
      chessSolved: this.chessCheckmateTriggered,
    });
    this.savingIndicatorTimer = 2.0;
    this.pushHudSnapshot(true);
  }

  public async continueFromCheckpoint(save: CheckpointSaveData): Promise<void> {
    stopActiveVoice();
    resumeActiveVoice();
    this.cancelPendingLivingRoomNarratorTimer();
    this.doorNarratorRunId += 1;
    this.doorNarratorAudioDone = false;
    soundManager.unlock();
    await this.audio.unlockAndStart();
    this.audio.setPaused(false);
    soundManager.setPaused(false);
    this.setRunAccessibilityOptions({
      hintsEnabled: save.hintsEnabled ?? true,
      heartConditionMode: save.heartConditionMode ?? false,
    });
    this.accumulatedPlayTimeSeconds = Math.max(
      0,
      save.accumulatedPlayTimeSeconds ?? 0,
    );
    this.currentSessionElapsedSeconds = 0;
    this.frozenEndingStats = null;
    this.endingFade = 1;
    this.menuView = 'main';
    this.menuFlyActive = false;
    this.room?.setMenuEyeHover(false, false);
    this.room?.setMenuPreviewTVGlow(false);
    this.room?.setMenuPreviewDoorOpen(false);
    this.pushHudSnapshot(true);

    const solved = new Set(save.puzzlesSolved);
    const invSet = new Set(save.inventory);
    this.cluesRead = new Set(save.cluesRead);
    this.clearFocusZoom(true);

    const hasAllScrapsInSave =
      solved.has('scrap_1') && solved.has('scrap_2') && solved.has('scrap_3');
    const hasDoctorInSave =
      solved.has('doctor_name_discovered') ||
      this.cluesRead.has('study_doctor_note') ||
      invSet.has('study_doctor_note');
    const hasLedgerInSave =
      solved.has('archive_ledger_collected') || invSet.has('archive_ledger');
    const hasBookOrJigsawInSave =
      solved.has('hollow_book_collected') ||
      invSet.has('crimson_morse_book') ||
      solved.has('jigsaw_solved');
    this.studyArchiveComplete =
      typeof save.studyArchiveComplete === 'boolean'
        ? save.studyArchiveComplete
        : hasAllScrapsInSave && hasDoctorInSave && hasLedgerInSave && hasBookOrJigsawInSave;
    this.chessCheckmateTriggered = Boolean(save.chessSolved);

    // 1. Restore Inventory & Lantern state
    const lanternAssembled =
      solved.has('lantern_assembled') ||
      solved.has('mirror_climax_done') ||
      save.act >= 2;
    if (lanternAssembled) {
      this.inventorySystem.collectItems(['smoked_lens', 'brass_oil_can']);
      this.inventorySystem.tryAssembleLantern();
      this.act1LanternSlitVoPlayed = true;
      this.room?.hideClueMesh('smoked_lens');
      this.room?.hideClueMesh('brass_oil_can');
    }

    const validInventoryIds: Inspect3DItemId[] = [
      'smoked_lens',
      'brass_oil_can',
      'clue_photo',
      'clue_prescription',
      'study_doctor_note',
      'archive_ledger',
      'rusty_kitchen_key',
      'crimson_morse_book',
      'morse_cassette_tape',
      'morse_code_guide',
      'iron_crowbar',
      'brass_stairwell_key',
    ];
    const itemsToCollect = validInventoryIds.filter((id) => invSet.has(id));
    if (itemsToCollect.length > 0) {
      this.inventorySystem.collectItems(itemsToCollect);
    }
    this.inventorySystem.removeDynamicHintItems();
    if (this.hintsEnabled) {
      const restoredHints = this.hintSystem.restoreFromInventoryIds(
        save.inventory,
        save.totalHintsUsed,
      );
      for (let i = 0; i < restoredHints.length; i++) {
        this.inventorySystem.addDynamicItem(restoredHints[i]);
      }
    }
    this.autoSelectInventoryItemId = null;
    if (invSet.has('clue_photo') || this.cluesRead.has('clue_photo') || save.act >= 2) {
      this.room?.hideClueMesh('clue_photo');
    }
    if (
      invSet.has('clue_prescription') ||
      this.cluesRead.has('clue_prescription') ||
      save.act >= 2
    ) {
      this.room?.hideClueMesh('clue_prescription');
    }
    if (invSet.has('brass_oil_can') || lanternAssembled) {
      this.room?.hideClueMesh('brass_oil_can');
    }
    if (invSet.has('smoked_lens') || lanternAssembled) {
      this.room?.hideClueMesh('smoked_lens');
    }

    this.act1LivingRoomVoPlayed = Boolean(
      save.hasPlayedLivingroomNarrator ||
        solved.has('act1_livingroom_narrator_played') ||
        solved.has('box_unlocked') ||
        invSet.has('smoked_lens') ||
        lanternAssembled ||
        save.act >= 2,
    );

    // 2. Restore Act 1 Living Room puzzle & door states
    if (
      solved.has('box_unlocked') ||
      invSet.has('smoked_lens') ||
      lanternAssembled ||
      save.act >= 2
    ) {
      this.boxUnlocked = true;
      this.room?.openLockedBox();
      this.inspectStage?.syncPuzzleBoxState(
        true,
        invSet.has('smoked_lens') || lanternAssembled,
      );
      this.tvArmed = !solved.has('tv_triggered') && !solved.has('mirror_climax_done') && save.act === 1;
    }

    if (solved.has('tv_triggered') || solved.has('mirror_climax_done') || save.act >= 2) {
      this.tvTriggered = true;
      this.tvArmed = false;
    }

    // Painting Rotation Puzzle is deferred until Visit 2 (restored in section 4 below)

    if (solved.has('mirror_climax_done') || save.act >= 2) {
      this.doorSecretDiscovered = true;
      this.climaxState = 'done';
      this.oldManRig?.setActive(false);
      this.room?.hideHiddenDoorText();
      this.room?.setMirrorClothDropped(true);
      this.room?.setMirrorSpotIntensity(0);
      this.room?.setMirrorVultureOpacity(0);
      this.room?.setRoomBlackout(false);
      this.room?.setCurtainsClosed(false);
      this.scene.environmentIntensity = 0.04;
      this.applyBrightnessCalibration(this.settings.brightnessCalibration);
      this.lantern.setBlackout(false);
      this.doorUnlocked = true;
      this.room?.setDoorAjar(true);
      this.zoneManager.setZoneActive('hallway', true);
      this.room?.setHallwayVisible(true);
    }

    if (solved.has('door_wide_open') && !solved.has('hallway_slam_triggered')) {
      this.doorWideOpen = true;
      this.room?.setDoorWideOpen(true);
    }
    if (solved.has('hallway_slam_triggered') || save.act >= 2) {
      this.hallwaySlamTriggered = true;
      this.hallwayEnteredVoPlayed = true;
      this.doorWideOpen = false;
      this.room?.slamExitDoor();
    }

    // 3. Restore Act 2 Study / Library states
    if (
      solved.has('doctor_name_discovered') ||
      solved.has('study_bulb2_exploded') ||
      solved.has('jigsaw_solved') ||
      solved.has('hollow_book_collected') ||
      save.act >= 3
    ) {
      this.doctorNameDiscovered = true;
      this.studyBulb2Exploded = true;
      this.pendingBulbExplosion = false;
      this.bulbExplosionDelayTimer = -1;
      this.studyEnteredVoPlayed = true;
      if (!this.studyDisposed) {
        this.study.hideNoteMesh();
        this.study.explodeBulb2({ quiet: true, immediate: true });
      }
    }

    if (
      solved.has('archive_ledger_collected') ||
      invSet.has('archive_ledger') ||
      solved.has('jigsaw_solved') ||
      save.act >= 3
    ) {
      this.archiveLedgerCollected = true;
      this.inventorySystem.collectItem('archive_ledger');
      if (!this.studyDisposed) {
        this.study.collectArchiveLedger();
      }
    }

    const restoreAllScraps =
      solved.has('jigsaw_solved') || solved.has('hollow_book_collected') || save.act >= 3;
    if (solved.has('scrap_1') || restoreAllScraps) {
      this.collectedScraps.scrap1 = true;
      if (!this.studyDisposed) this.study.collectScrap('study_scrap_1');
    }
    if (solved.has('scrap_2') || restoreAllScraps) {
      this.collectedScraps.scrap2 = true;
      if (!this.studyDisposed) this.study.collectScrap('study_scrap_2');
    }
    if (solved.has('scrap_3') || restoreAllScraps) {
      this.collectedScraps.scrap3 = true;
      if (!this.studyDisposed) this.study.collectScrap('study_scrap_3');
    }
    this.studyScrapsCollected =
      Number(this.collectedScraps.scrap1) +
      Number(this.collectedScraps.scrap2) +
      Number(this.collectedScraps.scrap3);
    this.jigsawAvailableCount = STARTER_JIGSAW_PIECES + this.studyScrapsCollected;

    if (solved.has('jigsaw_solved') || solved.has('hollow_book_collected') || save.act >= 3) {
      this.jigsawSolved = true;
      this.jigsawCriticalConnected = true;
      this.jigsawKeyRowConnected = true;
      this.jigsawSolvedVoPlayed = true;
      this.studyDoorAutoClosed = true;
      this.jigsawSnappedCount = Math.max(this.jigsawSnappedCount, 9);
      if (!this.studyDisposed) {
        this.study.unlockHollowBook();
      }
    }

    const kitchenProgressed =
      solved.has('kitchen_door_unlocked') ||
      solved.has('kitchen_radio_has_tape') ||
      solved.has('kitchen_morse_guide_collected') ||
      invSet.has('morse_code_guide') ||
      solved.has('kitchen_clock_solved') ||
      solved.has('kitchen_crowbar_taken') ||
      solved.has('kitchen_sink_pried') ||
      solved.has('kitchen_stairwell_key_taken') ||
      save.act >= 3;

    if (
      solved.has('hollow_book_collected') ||
      invSet.has('rusty_kitchen_key') ||
      invSet.has('crimson_morse_book') ||
      save.act >= 3
    ) {
      this.hollowBookCollected = true;
      this.bookCollapseDelayTimer = -1;
      this.inventorySystem.collectItem('crimson_morse_book');
      if (invSet.has('rusty_kitchen_key') || kitchenProgressed || save.act >= 3) {
        this.inventorySystem.collectItem('rusty_kitchen_key');
      }
      if (!this.studyDisposed) {
        this.study.unlockHollowBook();
        this.study.collectHollowBook();
        this.study.triggerBookCollapse();
      }
    }

    if (solved.has('study_permanently_locked') || save.act >= 3) {
      this.studyPermanentlyLocked = true;
      this.room?.closeStudyDoor(true, true);
    } else if (
      (solved.has('study_door_open') || this.study.isInsideStudy(save.playerPosition.x, save.playerPosition.z)) &&
      !this.room?.isStudyDoorOpen()
    ) {
      this.zoneManager.setZoneActive('study', true);
      this.room?.toggleStudyDoor();
    }

    // 4. Restore Act 2 Kitchen & Non-Euclidean Living Room loop states
    if (kitchenProgressed) {
      this.inventorySystem.collectItems(['rusty_kitchen_key', 'crimson_morse_book']);
      this.inventorySystem.tryUnlockKitchenDoor();
      this.zoneManager.setZoneActive('kitchen', true);
      this.kitchenEnteredVoPlayed = true;
    }

    this.kitchenRadioHasTape = solved.has('kitchen_radio_has_tape');
    this.kitchen?.setRadioCassetteInserted(this.kitchenRadioHasTape);
    this.kitchen?.restoreOpenContainers(save.kitchenOpenContainers ?? []);
    const morseGuideCollected =
      invSet.has('morse_code_guide') || solved.has('kitchen_morse_guide_collected');
    this.kitchen?.setMorseGuideCollected(morseGuideCollected);

    if (
      (solved.has('kitchen_door_open') ||
        this.kitchen.isInsideKitchen(save.playerPosition.x, save.playerPosition.z)) &&
      !this.room?.isKitchenDoorOpen()
    ) {
      this.room?.toggleKitchenDoor();
    }

    if (
      solved.has('kitchen_clock_solved') ||
      solved.has('kitchen_crowbar_taken') ||
      invSet.has('iron_crowbar') ||
      save.act >= 3
    ) {
      this.kitchen.clockPuzzle.setHands(9, 30);
      this.kitchen.clockPuzzle.state.solved = true;
      this.kitchen.clockPuzzle.state.compartmentOpen = true;
    }

    if (
      solved.has('kitchen_crowbar_taken') ||
      invSet.has('iron_crowbar') ||
      solved.has('kitchen_sink_pried') ||
      save.act >= 3
    ) {
      this.kitchen.collectCrowbar();
      this.inventorySystem.collectItem('iron_crowbar');
    }

    if (
      solved.has('kitchen_sink_pried') ||
      solved.has('kitchen_stairwell_key_taken') ||
      invSet.has('brass_stairwell_key') ||
      save.act >= 3
    ) {
      this.kitchen.prySinkGrate(true, 0, true);
    }

    if (
      solved.has('kitchen_stairwell_key_taken') ||
      invSet.has('brass_stairwell_key') ||
      solved.has('non_euclidean_completed') ||
      save.act >= 3
    ) {
      this.kitchen.collectStairwellKey(0, true);
      this.kitchen.sinkPuzzle.state.climaxSurgeActive = false;
      this.kitchenSurgeShakeTimer = 0;
      this.kitchenSurgeSaved = true;
      this.inventorySystem.collectItem('brass_stairwell_key');
    }

    if (solved.has('non_euclidean_completed') || save.act >= 3) {
      this.nonEuclideanLivingRoom?.restoreCompletedState();
      this.doorUnlocked = true;
      this.doorWideOpen = true;
      this.zoneManager.setZoneActive('hallway', true);
      this.room?.setHallwayVisible(true);
      if (save.act < 3) {
        this.ensureCanvasPuzzleCreated();
        this.canvasPuzzle?.setEnabled(true);
        this.canvasPuzzle?.forceSolve();
      }
    } else if (solved.has('canvas_puzzle_solved') && save.act < 3) {
      this.ensureCanvasPuzzleCreated();
      this.canvasPuzzle?.setEnabled(true);
      this.canvasPuzzle?.forceSolve();
    } else if (
      (solved.has('kitchen_stairwell_key_taken') || invSet.has('brass_stairwell_key')) &&
      save.act < 3
    ) {
      this.canvasPuzzle?.setEnabled(false);
      this.stageMilestoneRoom1NonEuclideanLoop();
    } else {
      this.canvasPuzzle?.setEnabled(false);
    }

    // 5. Restore Act 3 & Act 4 Stairwell, Old Man's Bedroom, Chess, Climax, Floorboards & Hallway
    if (solved.has('stairwell_door_unlocked') || save.act >= 3) {
      this.zoneManager.setZoneActive('stairwell', true);
      if (!this.stairwell.isStairwellDoorOpen()) {
        this.stairwell.unlockAndToggleStairwellDoor(true);
      }
    }

    if (solved.has('bedroom_door_open') || save.act >= 3) {
      this.zoneManager.setZoneActive('bedroom', true);
      this.act2BedroomEntryVoPlayed = true;
      if (!this.stairwell.isBedroomDoorOpen()) {
        this.stairwell.toggleBedroomDoor();
      }
    }

    const postChessAwakened =
      solved.has('chess_checkmate_triggered') ||
      solved.has('oldman_climax_awakened') ||
      solved.has('floorboard_buried') ||
      save.act >= 4;
    if (postChessAwakened) {
      this.unloadPreviousZonesOnChessStart();
      this.zoneManager.setZoneActive('bedroom', true);
      this.chessCheckmateTriggered = true;
      this.oldManClimaxSaved = true;
      this.act3HideBodyVoPlayed = true;
      this.chessPuzzle?.restoreSolvedState();
      const watchTaken =
        solved.has('watch_collected') ||
        invSet.has('golden_pocket_watch') ||
        solved.has('floorboard_buried') ||
        save.act >= 4;
      const glassesTaken =
        solved.has('glasses_collected') ||
        invSet.has('old_eyeglasses') ||
        solved.has('floorboard_buried') ||
        save.act >= 4;
      this.oldManClimax?.restoreAwakenedState(watchTaken, glassesTaken);
      this.startAfterOldManDeathMusic();
      if (watchTaken && glassesTaken && !solved.has('floorboard_buried') && save.act < 4) {
        this.floorboardPuzzle?.setActivated(true);
      }
    }

    if (solved.has('floorboard_buried') || save.act >= 4) {
      this.narrativeTime = '4:00 AM';
      this.floorboardBurialCompleted = true;
      this.floorboardBurialRequired = false;
      this.floorboardPuzzle?.restoreCompletedState();
      window.dispatchEvent(
        new CustomEvent('cheshm:narrativeTimeAdvanced', { detail: { time: '4:00 AM' } }),
      );
      this.mountPostBedroomHallway();
      this.startAfterOldManDeathMusic();
      if (solved.has('post_bedroom_door_unlocked') || save.act >= 4) {
        this.postBedroomDoorUnlockScheduled = true;
        this.postBedroomDoorUnlockTimer = -1;
        this.postBedroomHallway?.setDoorUnlocked(true);
        this.postBedroomHallway?.setFrontDoorUnlocked(true);
        const alreadyInHallway = save.playerPosition.x > -0.95;
        this.postBedroomHallway?.setBedroomDoorOpen(alreadyInHallway, true);
        this.stageMilestoneFrontDoorKnockOrHallway();
      } else {
        this.postBedroomHallway?.setDoorUnlocked(false);
        this.postBedroomHallway?.setFrontDoorUnlocked(false);
        this.postBedroomDoorUnlockScheduled = false;
        this.postBedroomDoorUnlockTimer = 12.0;
      }
    }

    // Ensure any solved-puzzle hint papers from older saves are cleaned up on load
    this.cleanupHintsForAllSolvedPuzzles();

    // 6. Restore Player Position, Rotation, Lantern Mode & Active Zone
    this.playerPos.set(
      save.playerPosition.x,
      save.playerPosition.y,
      save.playerPosition.z,
    );
    this.yaw = save.playerRotationY;
    this.pitch = -0.04;
    this.isFinalDoorViewLocked = false;
    this.camera.position.copy(this.playerPos);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.fov = 60;
    this.camera.updateProjectionMatrix();

    this.lantern.group.visible = this.inventorySystem.hasItem('brass_lantern');
    this.lantern.setBlackout(false);
    if (save.lanternOn) {
      this.inventorySystem.setLanternMode(this.inventorySystem.lanternAssembled ? 1 : 2);
    } else {
      this.inventorySystem.setLanternMode(0);
    }

    let restoredAmbientZone: AmbientZone = 'living_room';
    if (this.previousZonesUnloaded) {
      const nowInPostHallway =
        this.zoneManager.isZoneActive('post_bedroom_hallway') &&
        (this.postBedroomHallway?.isInsideHallway(this.playerPos.x, this.playerPos.z) ?? false);
      this.inBedroom = !nowInPostHallway;
      this.inPostBedroomHallway = nowInPostHallway;
      this.inHallway = nowInPostHallway;
      this.inStairwell = false;
      this.inStudy = false;
      this.inKitchen = false;
      restoredAmbientZone = nowInPostHallway ? 'hallway' : 'bedroom';
      this.audio.setAmbientZone(restoredAmbientZone, 0.4);
    } else {
      const nowInBedroom =
        this.playerPos.y > 2.8 &&
        (this.oldManRoom?.isInsideBedroom(this.playerPos.x, this.playerPos.z) ?? false);
      const nowInStairwell =
        !nowInBedroom &&
        (this.stairwell?.isStairwellDoorUnlocked() ?? false) &&
        this.stairwell.isInsideStairwellBounds(this.playerPos.x, this.playerPos.z);
      const nowInStudy =
        !nowInBedroom &&
        !nowInStairwell &&
        this.study.isInsideStudy(this.playerPos.x, this.playerPos.z);
      const nowInKitchen =
        !nowInBedroom &&
        !nowInStairwell &&
        this.kitchen.isInsideKitchen(this.playerPos.x, this.playerPos.z);
      const nowInHallway =
        !nowInBedroom &&
        !nowInStairwell &&
        this.playerPos.z < -6.0 &&
        !nowInStudy &&
        !nowInKitchen;

      this.inBedroom = nowInBedroom;
      this.inStairwell = nowInStairwell;
      this.inStudy = nowInStudy;
      this.inKitchen = nowInKitchen;
      this.inHallway = nowInHallway;

      if (nowInBedroom) this.zoneManager.setZoneActive('bedroom', true);
      if (nowInStairwell) this.zoneManager.setZoneActive('stairwell', true);
      if (nowInStudy && !this.studyDisposed) this.zoneManager.setZoneActive('study', true);
      if (nowInKitchen) this.zoneManager.setZoneActive('kitchen', true);
      if (nowInHallway || nowInStudy || nowInKitchen || nowInStairwell) {
        this.zoneManager.setZoneActive('hallway', true);
      }

      if (nowInStudy && !this.studyBulb2Exploded && !this.studyDisposed) {
        const p = this.study.bulb2WorldPos;
        this.audio.startBulbBuzz(p.x, p.y, p.z);
      }

      if (nowInKitchen) {
        this.kitchen.setWaterDripAudioActive(
          !this.endingSilenceActive && !this.settings.muted,
        );
        this.kitchen.clockPuzzle.setTickAudioEnvironment(
          !this.kitchen.clockPuzzle.state.solved,
          this.settings.sfxVolume,
          this.settings.muted,
        );
      }

      restoredAmbientZone = nowInBedroom
        ? 'bedroom'
        : nowInStairwell
          ? 'stairwell'
          : nowInStudy
            ? 'study'
            : nowInKitchen
              ? 'kitchen'
              : nowInHallway
                ? 'hallway'
                : 'living_room';
      this.audio.setAmbientZone(restoredAmbientZone, 0.4);
    }

    this.resolveCollisions(this.playerPos);
    this.camera.position.copy(this.playerPos);
    if (!this.isSoftwareGl && this.renderer && this.scene && this.camera) {
      this.scene.updateMatrixWorld(true);
      if (typeof this.renderer.compileAsync === 'function') {
        await this.renderer.compileAsync(this.scene, this.camera);
      } else {
        this.renderer.compile(this.scene, this.camera);
      }
    }
    this.phase = 'playing';
    this.keys = {};
    this.joystickInput = { x: 0, y: 0 };
    this.requestPointerLockSafe();
    soundManager.unlock();
    await this.audio.unlockAndStart();
    this.audio.setPaused(false);
    resumeActiveVoice();
    await this.audio.transitionToAct1(0.45);
    this.audio.setAmbientZone(restoredAmbientZone, 0.4);
    if (this.audio.isContextRunning()) {
      this.audioUnlocked = true;
      this.showAudioGate = false;
    }

    // Smoothly fade out the black restoration transition screen
    const fadeStartMs = performance.now();
    const stepFadeOut = () => {
      if (this.disposed || this.phase === 'ending') return;
      const elapsedSec = (performance.now() - fadeStartMs) / 1000;
      const nextFade = Math.max(0, 1 - elapsedSec / 0.55);
      this.endingFade = nextFade;
      this.pushHudSnapshot(true);
      if (nextFade > 0) {
        requestAnimationFrame(stepFadeOut);
      }
    };
    requestAnimationFrame(stepFadeOut);
  }

  public triggerTVOn() {
    if (!this.room || this.tvTriggered) return;
    this.tvTriggered = true;
    this.tvArmed = false;
    const newlyOn = this.room.triggerTVOn();
    if (newlyOn) {
      const p = this.room.tvPosition;
      void this.audio.startTvStaticLoop(p.x, p.y, p.z);
    }
  }

  public pauseGame() {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.audio.setPaused(true);
    soundManager.setPaused(true);
    pauseActiveVoice();
    this.oldManRoom?.act4Interrogation?.syncTalkingFromSpeaker(null);
    this.keys = {};
    this.isDraggingLook = false;
    this.clearFocusZoom(true);
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore
      }
    }
    this.pushHudSnapshot(true);
  }

  public resumeGame() {
    if (this.phase !== 'paused') return;
    this.orientationAutoPaused = false;
    soundManager.unlock();
    this.audio.unlockAndStart();
    this.audio.setPaused(false);
    soundManager.setPaused(false);
    this.phase = 'playing';
    this.oldManRoom?.act4Interrogation?.syncTalkingFromSpeaker(
      this.subtitle?.speaker ?? null,
    );
    resumeActiveVoice();
    this.requestPointerLockSafe();
    this.pushHudSnapshot(true);
  }

  public setOrientationBlocked(blocked: boolean) {
    if (this.disposed || this.orientationBlocked === blocked) return;
    this.orientationBlocked = blocked;

    if (blocked) {
      this.keys = {};
      this.joystickInput = { x: 0, y: 0 };
      this.isDraggingLook = false;
      this.isDraggingInspect = false;

      if (document.pointerLockElement) {
        try {
          document.exitPointerLock();
        } catch {
          // Ignore
        }
      }

      if (this.phase === 'playing') {
        this.orientationAutoPaused = true;
        this.pauseGame();
      } else {
        this.orientationAutoPaused = false;
      }

      pauseActiveVoice();
      this.audio.setPaused(true);
      soundManager.setPaused(true);
      setLivingRoomCctvPaused(this.room?.livingRoomGroup, true);
      try {
        const ctx = THREE.AudioContext.getContext() as unknown as AudioContext;
        if (ctx && ctx.state === 'running') {
          void ctx.suspend().catch(() => {});
        }
      } catch {
        // Ignore AudioContext suspend error
      }
      this.pushHudSnapshot(true);
    } else {
      // Discard elapsed wall-clock delta while portrait overlay was active
      this.clock.getDelta();

      try {
        const ctx = THREE.AudioContext.getContext() as unknown as AudioContext;
        if (ctx && ctx.state === 'suspended' && this.audioUnlocked) {
          void ctx.resume().catch(() => {});
        }
      } catch {
        // Ignore AudioContext resume error
      }

      if (this.nonEuclideanLivingRoom?.isActive()) {
        setLivingRoomCctvPaused(this.room?.livingRoomGroup, false);
      }

      this.handleResize();

      if (this.orientationAutoPaused && this.phase === 'paused') {
        this.orientationAutoPaused = false;
        this.resumeGame();
      } else {
        if (this.phase !== 'paused') {
          resumeActiveVoice();
        }
        this.audio.setPaused(this.phase === 'paused');
        soundManager.setPaused(this.phase === 'paused');
        this.pushHudSnapshot(true);
      }
    }
  }

  private buildHintDetectionContext(): HintDetectionContext {
    return {
      livingRoomZoneActive: this.zoneManager.isZoneActive('living_room'),
      studyZoneActive: this.zoneManager.isZoneActive('study'),
      kitchenZoneActive: this.zoneManager.isZoneActive('kitchen'),
      bedroomZoneActive: this.zoneManager.isZoneActive('bedroom'),
      inStudy: this.inStudy,
      inKitchen: this.inKitchen,
      inBedroom: this.inBedroom,
      previousZonesUnloaded: this.previousZonesUnloaded,
      boxUnlocked: this.boxUnlocked,
      doorUnlocked: this.doorUnlocked,
      paintingsPuzzleActive: Boolean(
        this.canvasPuzzle !== null &&
          this.canvasPuzzle.isEnabled() &&
          !this.canvasPuzzle.isSolved() &&
          !this.nonEuclideanLivingRoom?.isCompleted() &&
          (this.nonEuclideanLivingRoom?.isInsideNonEuclideanLivingRoom() ||
            this.nonEuclideanLivingRoom?.isActive()),
      ),
      canvasPuzzleSolved:
        this.canvasPuzzle && this.canvasPuzzle.isEnabled() ? this.canvasPuzzle.isSolved() : true,
      hollowBookCollected: this.hollowBookCollected,
      hasKitchenKey: this.inventorySystem.hasKitchenKey(),
      kitchenDoorUnlocked: this.inventorySystem.isKitchenDoorUnlocked(),
      kitchenClockSolved: this.kitchen?.clockPuzzle.state.solved ?? false,
      kitchenStairwellKeyTaken: Boolean(
        this.kitchen?.sinkPuzzle.state.stairwellKeyTaken ||
          this.inventorySystem.hasStairwellKey(),
      ),
      chessCheckmateTriggered: this.chessCheckmateTriggered,
      floorboardBuried: Boolean(
        this.floorboardBurialCompleted ||
          this.floorboardPuzzle?.areRemainsBuried(),
      ),
    };
  }

  private getTotalPlayTimeSeconds(): number {
    return this.accumulatedPlayTimeSeconds + this.currentSessionElapsedSeconds;
  }

  private clearSolvedPuzzleHints(puzzleId: HintPuzzleId): void {
    const removedIds = this.inventorySystem.removeHintItemsForPuzzle(puzzleId);
    if (
      this.autoSelectInventoryItemId &&
      removedIds.includes(this.autoSelectInventoryItemId)
    ) {
      this.autoSelectInventoryItemId = null;
    }
  }

  private cleanupHintsForAllSolvedPuzzles(): void {
    if (this.boxUnlocked) {
      this.clearSolvedPuzzleHints('living_room_box');
    }
    if (this.canvasPuzzle?.isSolved()) {
      this.clearSolvedPuzzleHints('living_room_paintings');
    }
    if (this.hollowBookCollected) {
      this.clearSolvedPuzzleHints('study_library');
    }
    if (
      this.kitchen?.sinkPuzzle.state.stairwellKeyTaken ||
      this.inventorySystem.hasStairwellKey() ||
      this.previousZonesUnloaded
    ) {
      this.clearSolvedPuzzleHints('kitchen_radio_clock');
    }
    if (this.chessCheckmateTriggered) {
      this.clearSolvedPuzzleHints('oldman_chess');
    }
    if (
      this.floorboardBurialCompleted ||
      this.floorboardPuzzle?.isCompleted()
    ) {
      this.clearSolvedPuzzleHints('oldman_floorboard');
    }
  }

  public requestPuzzleHint(): void {
    if (!this.hintsEnabled) return;
    const hintsCopy = COPY[this.settings.language].hints;
    const result = this.hintSystem.requestNextHint(
      this.buildHintDetectionContext(),
    );

    if (result.status === 'no_active_puzzle' || !result.entry) {
      this.audio.showSubtitle(
        hintsCopy.addedSubtitleTitle,
        hintsCopy.noActivePuzzleBody,
        4000,
      );
      this.pushHudSnapshot(true);
      return;
    }

    this.inventorySystem.addDynamicItem(result.entry.inventoryItem);
    this.autoSelectInventoryItemId = result.entry.itemId;

    // Resume from pause into the open Inventory Notebook (keeping cursor free to view/zoom)
    if (this.phase === 'paused') {
      this.orientationAutoPaused = false;
      soundManager.unlock();
      this.audio.unlockAndStart();
      this.audio.setPaused(false);
      soundManager.setPaused(false);
      this.phase = 'playing';
      resumeActiveVoice();
    }

    this.keys = {};
    this.isDraggingLook = false;
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore
      }
    }

    this.inventorySystem.setOpen(true);
    this.audio.playPaperRustle();
    this.audio.showSubtitle(
      hintsCopy.addedSubtitleTitle,
      result.status === 'granted'
        ? hintsCopy.addedSubtitleBody
        : hintsCopy.maxSubtitleBody,
      4500,
    );
    this.pushHudSnapshot(true);
  }

  public toggleInventory() {
    if (this.phase !== 'playing') return;
    const opened = this.inventorySystem.toggleOpen();
    if (opened) {
      this.keys = {};
      this.isDraggingLook = false;
      this.clearFocusZoom(true);
      this.audio.playPaperRustle();
      if (document.pointerLockElement) {
        try {
          document.exitPointerLock();
        } catch {
          // Ignore
        }
      }
    } else {
      this.autoSelectInventoryItemId = null;
      this.audio.playPaperRustle();
      this.requestPointerLockSafe();
    }
    this.pushHudSnapshot(true);
  }

  public useInventoryItem(itemId: Inspect3DItemId) {
    if (this.phase !== 'playing') return;
    if (isHintItemId(itemId)) return;

    if (itemId === 'archive_ledger') {
      this.openJigsawPuzzle();
      return;
    }

    if (itemId === 'brass_lantern') {
      this.inventorySystem.setOpen(false);
      if (this.inventorySystem.lanternMode === 0) {
        this.setLanternMode(this.inventorySystem.lanternAssembled ? 1 : 2);
      } else {
        this.cycleLanternMode();
      }
      this.requestPointerLockSafe();
      this.pushHudSnapshot(true);
      return;
    }

    if (
      (itemId === 'smoked_lens' || itemId === 'brass_oil_can') &&
      this.inventorySystem.canAssembleLantern()
    ) {
      this.inventorySystem.setOpen(false);
      if (this.inventorySystem.tryAssembleLantern()) {
        this.audio.playInspectChime();
        // Milestone 1: Lantern Crafted -> quietly pre-stage Mirror Old Man rig + begin Hallway staging
        this.stageMilestoneLanternCrafted();
        this.triggerCheckpointSave(
          1,
          'act1_lantern_assembled',
          'پرده ۱ — فانوس کامل‌شده',
          'Act 1 — Assembled Lantern',
        );
        if (!this.act1LanternSlitVoPlayed) {
          this.act1LanternSlitVoPlayed = true;
          void playVoiceCue('narrator_act1_lantern_slit');
        } else {
          const msg =
            this.settings.language === 'fa'
              ? 'عدسی دودی و روغن چراغ روی فانوس نصب شد.'
              : 'Smoked glass lens and oil fitted onto the brass lantern.';
          this.audio.showSubtitle(
            COPY[this.settings.language].narratorSpeaker,
            msg,
            4400,
          );
        }
      }
      this.requestPointerLockSafe();
      this.pushHudSnapshot(true);
      return;
    }

    this.inventorySystem.setOpen(false);
    this.open3DInspection(itemId, true);
  }

  public dropInventoryItem(itemId: Inspect3DItemId) {
    if (this.phase !== 'playing') return;
    if (isHintItemId(itemId)) return;

    const isClimaxItem = Boolean(
      this.oldManClimax?.isClimaxInspectItem(itemId) &&
        this.oldManClimax.isItemCollected(itemId) &&
        !this.droppedClimaxItemIds.has(itemId),
    );

    if (isClimaxItem) {
      this.droppedClimaxItemIds.add(itemId);
    } else if (this.inventorySystem.hasItem(itemId)) {
      this.inventorySystem.consumeItems([itemId]);
      if (itemId === 'brass_lantern') {
        this.lantern.group.visible = false;
      }
    } else {
      return;
    }

    this.inventorySystem.setOpen(false);
    this.keys = {};
    this.isDraggingLook = false;

    const dropPos = this.computeSafeFloorDropPosition();
    this.spawnDroppedWorldItem(itemId, dropPos, isClimaxItem);

    if (
      itemId === 'clue_prescription' ||
      itemId === 'study_doctor_note' ||
      itemId === 'clue_photo'
    ) {
      this.audio.playPaperRustle();
    } else {
      this.audio.playFloorboardCloseThud(dropPos.x, dropPos.y, dropPos.z);
    }

    this.requestPointerLockSafe();
    this.pushHudSnapshot(true);
  }

  private getExpectedGroundHeightAt(x: number, z: number): number {
    if (this.previousZonesUnloaded) {
      if (
        this.postBedroomHallway &&
        this.zoneManager.isZoneActive('post_bedroom_hallway') &&
        this.postBedroomHallway.isInsideHallway(x, z)
      ) {
        return this.postBedroomHallway.groundHeightAt();
      }
      return this.oldManRoom.groundHeightAt();
    }
    if (this.nonEuclideanLivingRoom?.isActive()) {
      return this.nonEuclideanLivingRoom.getGroundHeightAt(z);
    }
    if (this.oldManRoom?.isInsideBedroom(x, z) && this.playerPos.y > 2.8) {
      return this.oldManRoom.groundHeightAt();
    }
    if (
      this.stairwell?.isStairwellDoorUnlocked() &&
      this.stairwell.isInsideStairwellBounds(x, z)
    ) {
      return this.stairwell.groundHeightAt(x, z);
    }
    return this.room.groundHeightAt(z);
  }

  private computeSafeFloorDropPosition(): THREE.Vector3 {
    this.camera.getWorldDirection(this.droppedForwardVec);
    this.droppedForwardVec.y = 0;
    if (this.droppedForwardVec.lengthSq() < 0.001) {
      this.droppedForwardVec.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    } else {
      this.droppedForwardVec.normalize();
    }

    // Two small collision-resolved steps forward so items stay inside the room and clear walls/doors
    this.droppedCandidatePos.copy(this.playerPos);
    for (let step = 0; step < 2; step++) {
      this.droppedCandidatePos.x += this.droppedForwardVec.x * 0.31;
      this.droppedCandidatePos.z += this.droppedForwardVec.z * 0.31;
      this.resolveCollisions(this.droppedCandidatePos);
    }

    const playerSurfaceY = this.getExpectedGroundHeightAt(this.playerPos.x, this.playerPos.z);
    const targetSurfaceY = this.getExpectedGroundHeightAt(
      this.droppedCandidatePos.x,
      this.droppedCandidatePos.z,
    );
    const dropY = Math.max(playerSurfaceY, targetSurfaceY) + 0.055;

    return new THREE.Vector3(
      this.droppedCandidatePos.x,
      dropY,
      this.droppedCandidatePos.z,
    );
  }

  private spawnDroppedWorldItem(
    itemId: Inspect3DItemId,
    pos: THREE.Vector3,
    isClimaxItem: boolean,
  ) {
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };

    const group = new THREE.Group();
    group.position.copy(pos);
    group.rotation.y = this.yaw + ((this.droppedItems.length % 3) - 1) * 0.25;
    group.userData.isDroppedItemRoot = true;

    const brassMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xb98d44, roughness: 0.38, metalness: 0.82 }),
    );
    const ironMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x353941, roughness: 0.56, metalness: 0.82 }),
    );
    const paperMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xd9ccb2, roughness: 0.9, metalness: 0.02 }),
    );
    const woodMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x4b3322, roughness: 0.78, metalness: 0.06 }),
    );

    if (itemId === 'brass_lantern') {
      const base = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.068, 0.08, 0.036, 12)), brassMat);
      base.position.y = 0.018;
      group.add(base);
      const glassMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x26231d,
          emissive: 0x3b240c,
          emissiveIntensity: 0.25,
          roughness: 0.28,
        }),
      );
      const body = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.056, 0.06, 0.14, 10)), glassMat);
      body.position.y = 0.106;
      group.add(body);
      const cap = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(0.072, 0.055, 10)), brassMat);
      cap.position.y = 0.203;
      group.add(cap);
    } else if (itemId === 'iron_crowbar') {
      const shaft = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.015, 0.015, 0.52, 6)), ironMat);
      shaft.rotation.z = Math.PI / 2;
      shaft.position.y = 0.016;
      group.add(shaft);
      const hook = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.042, 0.014, 6, 10, Math.PI * 0.9)), ironMat);
      hook.rotation.x = Math.PI / 2;
      hook.position.set(0.26, 0.016, 0.04);
      group.add(hook);
    } else if (itemId === 'rusty_kitchen_key' || itemId === 'brass_stairwell_key') {
      const keyMat =
        itemId === 'rusty_kitchen_key'
          ? trackMat(new THREE.MeshStandardMaterial({ color: 0x6e3a24, roughness: 0.8, metalness: 0.55 }))
          : brassMat;
      const bow = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.028, 0.007, 6, 12)), keyMat);
      bow.rotation.x = Math.PI / 2;
      bow.position.set(-0.055, 0.009, 0);
      group.add(bow);
      const stem = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.006, 0.006, 0.11, 8)), keyMat);
      stem.rotation.z = Math.PI / 2;
      stem.position.set(0.025, 0.009, 0);
      group.add(stem);
      const bit = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.026, 0.008, 0.024)), keyMat);
      bit.position.set(0.064, 0.009, 0.014);
      group.add(bit);
    } else if (itemId === 'smoked_lens') {
      const rim = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.065, 0.008, 8, 18)), brassMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.01;
      group.add(rim);
      const lensMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x16191e,
          roughness: 0.18,
          metalness: 0.15,
          transparent: true,
          opacity: 0.85,
        }),
      );
      const glass = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.06, 0.06, 0.008, 18)), lensMat);
      glass.position.y = 0.01;
      group.add(glass);
    } else if (itemId === 'brass_oil_can') {
      const tank = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.04, 0.068, 0.11, 14)), brassMat);
      tank.position.y = 0.055;
      group.add(tank);
      const spout = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.006, 0.012, 0.13, 8)), brassMat);
      spout.rotation.z = -0.78;
      spout.position.set(0.065, 0.11, 0);
      group.add(spout);
    } else if (itemId === 'archive_ledger' || itemId === 'crimson_morse_book') {
      const coverMat =
        itemId === 'crimson_morse_book'
          ? trackMat(new THREE.MeshStandardMaterial({ color: 0x5d191c, roughness: 0.72 }))
          : trackMat(new THREE.MeshStandardMaterial({ color: 0x35251a, roughness: 0.78 }));
      const cover = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.24, 0.036, 0.31)), coverMat);
      cover.position.y = 0.018;
      group.add(cover);
      const pages = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.22, 0.026, 0.29)), paperMat);
      pages.position.set(0.006, 0.018, 0);
      group.add(pages);
    } else if (itemId === 'morse_cassette_tape') {
      const shellMat = trackMat(
        new THREE.MeshStandardMaterial({ color: 0x1d1c1a, roughness: 0.52, metalness: 0.14 }),
      );
      const shell = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.112, 0.015, 0.072)), shellMat);
      shell.position.y = 0.008;
      group.add(shell);
      const label = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.094, 0.016, 0.044)), paperMat);
      label.position.set(0, 0.0085, -0.005);
      group.add(label);
      const leftReel = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.009, 0.009, 0.017, 10)), ironMat);
      leftReel.position.set(-0.024, 0.0085, -0.004);
      group.add(leftReel);
      const rightReel = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.009, 0.009, 0.017, 10)), ironMat);
      rightReel.position.set(0.024, 0.0085, -0.004);
      group.add(rightReel);
    } else if (itemId === 'clue_photo') {
      const frame = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.22, 0.02, 0.27)), woodMat);
      frame.position.y = 0.01;
      group.add(frame);
      const photo = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.18, 0.022, 0.23)), paperMat);
      photo.position.y = 0.011;
      group.add(photo);
    } else if (itemId === 'oldman_pocket_watch') {
      const goldMat = trackMat(
        new THREE.MeshStandardMaterial({ color: 0xd4a64a, roughness: 0.3, metalness: 0.88 }),
      );
      const casing = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.042, 0.042, 0.014, 18)), goldMat);
      casing.position.y = 0.008;
      group.add(casing);
      const dial = new THREE.Mesh(trackGeom(new THREE.CylinderGeometry(0.034, 0.034, 0.016, 18)), paperMat);
      dial.position.y = 0.0085;
      group.add(dial);
    } else if (itemId === 'oldman_eyeglasses') {
      const leftRim = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.024, 0.004, 6, 14)), ironMat);
      leftRim.rotation.x = Math.PI / 2;
      leftRim.position.set(-0.032, 0.006, 0);
      group.add(leftRim);
      const rightRim = new THREE.Mesh(trackGeom(new THREE.TorusGeometry(0.024, 0.004, 6, 14)), ironMat);
      rightRim.rotation.x = Math.PI / 2;
      rightRim.position.set(0.032, 0.006, 0);
      group.add(rightRim);
      const bridge = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.02, 0.004, 0.004)), ironMat);
      bridge.position.set(0, 0.006, 0);
      group.add(bridge);
    } else {
      // Medical prescription, doctor slip, or paper clue
      const slip = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.18, 0.006, 0.24)), paperMat);
      slip.position.y = 0.004;
      group.add(slip);
    }

    // Invisible forgiving hit proxy for reliable crosshair pickup
    const hitMat = trackMat(
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    );
    const hitMesh = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.34, 0.22, 0.34)), hitMat);
    hitMesh.position.y = 0.1;
    group.add(hitMesh);

    const record: DroppedItemRecord = {
      id: itemId,
      group,
      hitMesh,
      geometries,
      materials,
      isClimaxItem,
      worldPos: pos.clone(),
    };
    hitMesh.userData.droppedItemRecord = record;

    this.scene.add(group);
    this.droppedItems.push(record);
    this.droppedItemHitMeshes.push(hitMesh);
  }

  private getDroppedItemDisplayName(itemId: Inspect3DItemId): string {
    const lang = this.settings.language;
    const invItem = this.inventorySystem.getSnapshot().find((i) => i.id === itemId);
    if (invItem) return lang === 'fa' ? invItem.nameFa : invItem.nameEn;

    const climaxCopy = this.oldManClimax?.getInspectCopy(itemId, lang);
    if (climaxCopy) return climaxCopy.title;

    if (itemId === 'iron_crowbar') {
      return KITCHEN_STEP2_COPY[lang].pryingToolName;
    }
    if (itemId === 'brass_stairwell_key') {
      return KITCHEN_STEP2_COPY[lang].stairwellKeyName;
    }
    if (itemId === 'locked_box') {
      return COPY[lang].props.locked_box.name;
    }
    return COPY[lang].inspect3D[itemId]?.title ?? itemId;
  }

  private getLockedBoxInspectCopy(lang: Language): { title: string; note: string } {
    const title = COPY[lang].props.locked_box.name;
    if (this.boxUnlocked) {
      return {
        title,
        note:
          lang === 'fa'
            ? 'قفل با رمز ۸۱۲ باز شد؛ عدسی شیشه‌ای فانوس درون مخمل زرشکی جعبه قرار دارد.'
            : 'Unlocked with 812; the glass lantern lens rests inside the crimson velvet lining.',
      };
    }
    return {
      title,
      note:
        lang === 'fa'
          ? 'روی هر چرخ‌دنده‌ی برنجی کلیک کنید تا رقم‌ها بچرخند و رمز سه‌رقمی را وارد کنید.'
          : 'Click the brass dials directly to cycle each digit and enter the 3-digit combination.',
    };
  }

  private updateDroppedItemHover(allowHover: boolean): boolean {
    const prev = this.hoveredDroppedItem;
    if (!allowHover || this.droppedItemHitMeshes.length === 0) {
      this.hoveredDroppedItem = null;
      return prev !== null;
    }

    this.droppedItemRaycaster.setFromCamera(this.droppedCenterNdc, this.camera);
    const hits = this.droppedItemRaycaster.intersectObjects(this.droppedItemHitMeshes, false);
    if (hits.length > 0) {
      const rec = hits[0].object.userData.droppedItemRecord as DroppedItemRecord | undefined;
      this.hoveredDroppedItem = rec ?? null;
    } else {
      this.hoveredDroppedItem = null;
    }
    return prev !== this.hoveredDroppedItem;
  }

  private getDroppedItemHoveredPrompt(): HoveredPropInfo | null {
    if (!this.hoveredDroppedItem) return null;
    const lang = this.settings.language;
    return {
      id: this.hoveredDroppedItem.id as PropId,
      label: this.getDroppedItemDisplayName(this.hoveredDroppedItem.id),
      hint: lang === 'fa' ? '[E] برداشتن' : '[E] Pick up',
    };
  }

  private pickUpDroppedItem(record: DroppedItemRecord) {
    if (record.isClimaxItem) {
      this.droppedClimaxItemIds.delete(record.id);
    } else {
      this.inventorySystem.collectItem(record.id);
      if (record.id === 'brass_lantern') {
        this.lantern.group.visible = true;
      }
    }

    this.removeDroppedItemRecord(record);
    this.hoveredDroppedItem = null;
    this.audio.playInspectChime();
    this.pushHudSnapshot(true);
  }

  private removeDroppedItemRecord(record: DroppedItemRecord) {
    const idx = this.droppedItems.indexOf(record);
    if (idx !== -1) {
      this.droppedItems.splice(idx, 1);
    }
    const hitIdx = this.droppedItemHitMeshes.indexOf(record.hitMesh);
    if (hitIdx !== -1) {
      this.droppedItemHitMeshes.splice(hitIdx, 1);
    }
    record.group.removeFromParent();
    for (let i = 0; i < record.geometries.length; i++) {
      record.geometries[i].dispose();
    }
    for (let i = 0; i < record.materials.length; i++) {
      record.materials[i].dispose();
    }
  }

  public toggleCrouch() {
    if (this.phase !== 'playing') return;
    this.isCrouching = !this.isCrouching;
    this.pushHudSnapshot(true);
  }

  public cycleLanternMode() {
    const mode = this.inventorySystem.cycleLanternMode();
    this.audio.playLanternClick(mode);
    if (mode === 1 && this.inventorySystem.lanternAssembled && !this.act1LanternSlitVoPlayed) {
      this.act1LanternSlitVoPlayed = true;
      void playVoiceCue('narrator_act1_lantern_slit');
    }
    this.pushHudSnapshot(true);
  }

  public setLanternMode(mode: LanternMode) {
    const res = this.inventorySystem.setLanternMode(mode);
    if (res === 'locked') {
      const copy = COPY[this.settings.language];
      this.audio.playDialClick();
      this.audio.showSubtitle(copy.narratorSpeaker, copy.lanternModeLockedMsg, 4600);
      return;
    }
    if (res === 'unchanged') return;
    this.audio.playLanternClick(mode);
    if (mode === 1 && this.inventorySystem.lanternAssembled && !this.act1LanternSlitVoPlayed) {
      this.act1LanternSlitVoPlayed = true;
      void playVoiceCue('narrator_act1_lantern_slit');
    }
    this.pushHudSnapshot(true);
  }

  public setJoystickInput(x: number, y: number) {
    this.joystickInput.x = x;
    this.joystickInput.y = y;
  }

  public applyTouchLookDelta(dx: number, dy: number) {
    if (
      this.phase !== 'playing' ||
      this.climaxLookBlocked ||
      this.endingCameraOverride ||
      this.isFinalDoorViewLocked
    ) {
      return;
    }
    const fovScale = THREE.MathUtils.clamp((this.camera?.fov ?? 60) / 60, 0.35, 1);
    const sens = 0.004 * this.settings.mouseSensitivity * fovScale;
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch - dy * sens,
      -Math.PI * 0.42,
      Math.PI * 0.42,
    );
  }

  public toggleTouchFocusZoom(): void {
    if (this.phase !== 'playing' || this.inventorySystem.isOpen || this.endingCameraOverride) return;
    this.isTouchFocusZoomToggled = !this.isTouchFocusZoomToggled;
    this.isFocusZoomed =
      this.isTouchFocusZoomToggled ||
      this.isRightMouseZoomHeld ||
      isActionKeyPressed(this.keys, this.keybinds, 'focusZoom');
    this.pushHudSnapshot(true);
  }

  public zoomInspection3D(delta: number): void {
    if (this.phase !== 'inspect3d' || !this.inspectStage) return;
    this.inspectStage.adjustZoom(delta);
    this.pushHudSnapshot(true);
  }

  public resetInspection3DZoom(): void {
    if (this.phase !== 'inspect3d' || !this.inspectStage) return;
    this.inspectStage.resetZoom();
    this.pushHudSnapshot(true);
  }

  public openJigsawPuzzle() {
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore
      }
    }
    this.keys = {};
    this.isDraggingLook = false;
    this.clearFocusZoom(true);
    this.inventorySystem.setOpen(false);
    this.lantern.group.visible = false;
    this.jigsawStage.open(this.collectedScraps, this.jigsawSolved);
    this.jigsawSnappedCount = this.jigsawStage.getSnappedCount();
    this.jigsawAvailableCount = this.jigsawStage.getAvailableCount();
    this.jigsawSelectedPiece = this.jigsawStage.getSelectedPieceIndex();
    this.phase = 'jigsaw';
    this.audio.playPaperRustle();
    this.pushHudSnapshot(true);
  }

  public closeJigsawPuzzle() {
    if (this.phase !== 'jigsaw') return;
    this.jigsawStage.close();
    this.jigsawTwoFingerActive = false;
    this.jigsawTwoFingerAngle = null;
    this.lantern.group.visible = this.inventorySystem.hasItem('brass_lantern');
    this.phase = 'playing';
    this.requestPointerLockSafe();

    // Primary Trigger: Once the 14-piece puzzle is solved (or دکتر کامران مهر's key row is connected)
    // and the player exits the jigsaw view, automatically slam the Study door shut (+10 anxiety).
    if (this.jigsawSolved || this.jigsawKeyRowConnected) {
      if (!this.studyDoorAutoClosed && this.room.isStudyDoorOpen()) {
        this.triggerStudyDoorClose();
        if (!this.jigsawSolvedVoPlayed) {
          this.jigsawSolvedVoPlayed = true;
          this.audio.playVO('jigsaw_solved', this.settings.language, 7800);
        }
      }
      this.triggerCheckpointSave(
        2,
        'act2_jigsaw_solved',
        'پرده ۲ — فهرست بایگانی بازسازی‌شده',
        'Act 2 — Archive Ledger Reconstructed',
      );
    }

    this.pushHudSnapshot(true);
  }

  public rotateJigsawPiece(deltaRad: number) {
    if (this.phase !== 'jigsaw') return;
    this.jigsawStage.rotateSelectedBy(deltaRad);
  }

  public openKitchenClock() {
    if (this.phase !== 'playing' || !this.kitchen || this.kitchen.clockPuzzle.state.solved) return;
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore
      }
    }
    this.keys = {};
    this.isDraggingLook = false;
    this.clearFocusZoom(true);
    this.inventorySystem.setOpen(false);
    this.lantern.group.visible = false;
    this.interactionSystem.clearHover();

    // Seed smooth zoom-in from live player camera pose
    this.clockCamPos.copy(this.camera.position);
    this.camera.getWorldDirection(_beamDir);
    this.clockCamLook.copy(this.camera.position).addScaledVector(_beamDir, 1.2);

    this.kitchen.setClockFocusActive(true);
    this.phase = 'clock';
    this.kitchen.clockPuzzle.openView(this.container, this.settings.language, {
      onClose: () => this.closeKitchenClock(),
      onSolved: () => {
        this.kitchen.clockPuzzle.setTickAudioEnvironment(false, 0, true);
        if (this.heartConditionMode) {
          this.audio.playLockOpen();
        } else {
          this.kitchen.playClockSolvedAudio();
          this.stressLevel = Math.min(100, this.stressLevel + 15);
          this.clockShakeTimer = 0.65;
        }
        void playVoiceCue('mom_act1_midnight');
        this.pushHudSnapshot(true);
      },
      getAudioOptions: () => ({
        sfxVolume: this.settings.sfxVolume,
        muted: this.settings.muted,
      }),
    });
    this.pushHudSnapshot(true);
  }

  public closeKitchenClock() {
    if (this.phase !== 'clock') return;
    const solved = this.kitchen.clockPuzzle.state.solved;
    this.kitchen.clockPuzzle.closeView();
    this.kitchen.setClockFocusActive(false);
    this.lantern.group.visible = this.inventorySystem.hasItem('brass_lantern');
    this.keys = {};
    this.phase = 'playing';

    // Aim gaze cleanly toward the newly opened lower cabinet when solved
    if (solved) {
      this.yaw = 0;
      this.pitch = -0.26;
      this.triggerCheckpointSave(
        2,
        'act2_kitchen_clock_solved',
        'پرده ۲ — آشپزخانه قدیم (ساعت ۰۹:۳۰)',
        'Act 2 — The Old Kitchen (Clock at 09:30)',
      );
    }

    this.requestPointerLockSafe();
    this.pushHudSnapshot(true);
  }

  private getCrimsonBookInspectNote(lang: Language, opened: boolean): string {
    const keyTaken =
      this.inventorySystem.hasItem('rusty_kitchen_key') ||
      this.inventorySystem.isKitchenDoorUnlocked();
    const tapeTaken =
      this.inventorySystem.hasItem('morse_cassette_tape') ||
      this.kitchenRadioHasTape;

    if (!opened) {
      if (keyTaken && tapeTaken) {
        return lang === 'fa'
          ? 'جلد چرم زرشکیِ توخالی — کلید آشپزخانه و نوار کاست صوتی پیش‌تر از درون آن برداشته شده‌اند. برای باز کردن جلد روی کتاب کلیک کنید.'
          : 'The hollowed crimson ledger — both the Kitchen Key and Audio Cassette Tape have already been taken. Click the cover to open it.';
      }
      return lang === 'fa'
        ? 'جلد چرم زرشکیِ غیرعادی سبک؛ انگار صفحه‌های میانی آن را خالی کرده‌اند. برای باز کردن جلد، روی کتاب یا دکمه «باز کردن کتاب» کلیک کنید.'
        : 'An unusually light crimson leather ledger—its inner pages feel hollowed out. Click the cover or press "Open Book" to open it.';
    }

    if (!keyTaken && !tapeTaken) {
      return lang === 'fa'
        ? 'درون حفره‌ی کتاب دو شیء پنهان شده است: یک «کلید زنگ‌زده آشپزخانه» و یک «نوار کاست صوتی». برای برداشتن، روی هر کدام کلیک کنید.'
        : 'Inside the hollowed cavity lie two hidden items: a Rusty Kitchen Key and an Audio Cassette Tape. Click each item to collect it.';
    }
    if (!keyTaken) {
      return lang === 'fa'
        ? 'نوار کاست برداشته شد؛ هنوز «کلید زنگ‌زده آشپزخانه» درون حفره‌ی کتاب است — روی آن کلیک کنید.'
        : 'Cassette collected; the Rusty Kitchen Key is still inside the hollowed pages — click it to take it.';
    }
    if (!tapeTaken) {
      return lang === 'fa'
        ? 'کلید آشپزخانه برداشته شد؛ هنوز «نوار کاست صوتی» درون حفره‌ی کتاب است — روی آن کلیک کنید.'
        : 'Kitchen Key collected; the Audio Cassette Tape is still inside the hollowed pages — click it to take it.';
    }
    return lang === 'fa'
      ? 'حفره‌ی درون کتاب اکنون خالی است؛ هر دو شیء (کلید آشپزخانه و نوار کاست صوتی) را برداشته‌اید.'
      : 'The hollowed cavity is now empty—you have collected both the Kitchen Key and the Audio Cassette Tape.';
  }

  public openCrimsonBookInInspection(): void {
    if (
      this.phase !== 'inspect3d' ||
      this.activeInspection?.itemId !== 'crimson_morse_book'
    ) {
      return;
    }
    this.inspectStage.openCrimsonBook();
  }

  private triggerStudyBookCollapseSequence(): void {
    this.audio.playLockOpen();

    // Smart Fallback Trigger: if the Study door is still open when closing the hollow book,
    // immediately slam it shut right now so the enclosed room state is guaranteed before the jumpscare!
    const slammedNow = this.room.isStudyDoorOpen() ? this.triggerStudyDoorClose() : false;

    // With the Study door closed, play muffled spatial knocking + Mother's voice
    // subtly from behind the closed Study door right before the 28-book collapse!
    const fireBehindDoorKnocking = () => {
      if (this.disposed) return;
      if (!this.heartConditionMode) {
        this.audio.playFrontDoorKnocking(-1.18, 1.55, -9.0);
      }
      this.audio.playVO('mother_front_door', this.settings.language, 5600);
    };

    if (slammedNow) {
      window.setTimeout(fireBehindDoorKnocking, 260);
      this.bookCollapseDelayTimer = 0.85;
    } else {
      fireBehindDoorKnocking();
      this.bookCollapseDelayTimer = 0.55;
    }

    this.pushHudSnapshot(true);

    window.setTimeout(() => {
      if (!this.disposed && this.phase === 'playing') {
        this.audio.playVO('hollow_book_collected', this.settings.language, 6800);
      }
    }, 5900);
  }

  private handleInteractKitchenRadio(): void {
    const kCopy = KITCHEN_STEP2_COPY[this.settings.language];
    if (!this.kitchenRadioHasTape) {
      if (this.inventorySystem.hasItem('morse_cassette_tape')) {
        this.kitchenRadioHasTape = true;
        this.inventorySystem.consumeItems(['morse_cassette_tape']);
        this.kitchen.setRadioCassetteInserted(true);
        this.audio.playDialClick();
        this.kitchen.playRadioMorse();
        this.audio.showSubtitle(kCopy.radioTitle, kCopy.radioInsertedMsg, 5800);
        this.triggerCheckpointSave(
          2,
          'act2_kitchen_radio_tape',
          'پرده ۲ — آشپزخانه قدیم (پخش نوار کاست)',
          'Act 2 — The Old Kitchen (Cassette Playing)',
        );
        this.pushHudSnapshot(true);
      } else {
        this.audio.playDialClick();
        this.audio.showSubtitle(kCopy.radioTitle, kCopy.radioNoTapeMsg, 4600);
      }
      return;
    }

    this.audio.playDialClick();
    this.kitchen.playRadioMorse();
    this.audio.showSubtitle(kCopy.radioTitle, kCopy.radioReplayMsg, 4200);
  }

  private handleToggleKitchenContainer(containerId: string): void {
    if (this.previousZonesUnloaded) return;
    const toggled = this.kitchen.toggleContainer(containerId);
    if (!toggled) return;
    if (!soundManager.isInitialized()) {
      this.audio.playWoodSlide();
    }
    saveManager.updateKitchenOpenContainers(this.kitchen.getOpenContainerIds());
    this.interactionSystem.clearHover();
    this.pushHudSnapshot(true);
  }

  private handleCollectMorseGuide(): void {
    if (this.previousZonesUnloaded) return;
    if (!this.kitchen.collectMorseGuide()) return;
    this.inventorySystem.collectItem('morse_code_guide');
    this.cluesRead.add('morse_code_guide');
    this.audio.playPaperRustle();
    const kCopy = KITCHEN_STEP2_COPY[this.settings.language];
    this.audio.showSubtitle(kCopy.morseNotebookTitle, kCopy.morseGuidePickedMsg, 5400);
    this.interactionSystem.clearHover();
    this.triggerCheckpointSave(
      2,
      'act2_kitchen_morse_guide',
      'پرده ۲ — آشپزخانه قدیم (برگه راهنمای کد مورس)',
      'Act 2 — The Old Kitchen (Morse Cipher Sheet)',
    );
    this.pushHudSnapshot(true);
  }

  public open3DInspection(itemId: Inspect3DItemId, fromInventory = false) {
    // Archive Ledger ALWAYS opens the 3D Desk/Lectern Jigsaw Assembly View immediately with all currently collected pieces
    if (itemId === 'archive_ledger') {
      this.openJigsawPuzzle();
      return;
    }

    const climaxCopy = this.oldManClimax?.getInspectCopy(itemId, this.settings.language);
    const copy =
      climaxCopy ??
      (itemId === 'locked_box'
        ? this.getLockedBoxInspectCopy(this.settings.language)
        : itemId === 'iron_crowbar'
          ? {
              title: KITCHEN_STEP2_COPY[this.settings.language].pryingToolName,
              note: KITCHEN_STEP2_COPY[this.settings.language].pryingToolDesc,
            }
          : itemId === 'brass_stairwell_key'
            ? {
                title: KITCHEN_STEP2_COPY[this.settings.language].stairwellKeyName,
                note: KITCHEN_STEP2_COPY[this.settings.language].stairwellKeyDesc,
              }
            : COPY[this.settings.language].inspect3D[itemId]);
    if (!copy) return;

    if (document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore
      }
    }
    this.keys = {};
    this.isDraggingLook = false;
    this.clearFocusZoom(true);
    this.inspectPointerDownActive = false;
    this.lantern.group.visible = false;
    this.inspectStage.setActiveItem(itemId);
    if (itemId === 'locked_box') {
      this.inspectStage.syncPuzzleBoxState(
        this.boxUnlocked,
        this.inventorySystem.hasItem('smoked_lens'),
      );
    } else if (itemId === 'crimson_morse_book') {
      const keyTaken =
        this.inventorySystem.hasItem('rusty_kitchen_key') ||
        this.inventorySystem.isKitchenDoorUnlocked();
      const tapeTaken =
        this.inventorySystem.hasItem('morse_cassette_tape') ||
        this.kitchenRadioHasTape;
      this.inspectStage.syncCrimsonBookState(keyTaken, tapeTaken, true);
    }

    const canCollect =
      itemId === 'crimson_morse_book'
        ? false
        : !fromInventory &&
          (itemId === 'locked_box'
            ? this.boxUnlocked && !this.inventorySystem.hasItem('smoked_lens')
            : this.oldManClimax?.isClimaxInspectItem(itemId)
              ? !this.oldManClimax.isItemCollected(itemId)
              : this.inventorySystem.canCollectItem(itemId));

    const resolvedNote =
      itemId === 'crimson_morse_book'
        ? this.getCrimsonBookInspectNote(this.settings.language, false)
        : copy.note;

    this.activeInspection = {
      itemId,
      title: copy.title,
      note: resolvedNote,
      canCollect,
      fromInventory,
      bookOpen: itemId === 'crimson_morse_book' ? false : undefined,
    };
    this.cluesRead.add(itemId);
    this.updateStudyArchiveCompleteFlag();
    this.phase = 'inspect3d';
    this.audio.playInspectChime();
    // Library Exploding Bulb: the instant the player inspects the crumpled desk note,
    // immediately pre-stage & GPU-compile all shattered glass shards and spark particles
    // so zero shaders compile when the bulb explodes behind the player while rotating the note.
    if (itemId === 'study_doctor_note') {
      this.stageLibraryBulbExplosionWarmup();
    }
    this.pushHudSnapshot(true);
  }

  public rotateInspection3D(dx: number, dy: number) {
    if (this.phase !== 'inspect3d') return;
    this.inspectStage.rotateBy(dx, dy);
    this.checkStudyNoteFlipDiscovery();
  }

  private checkStudyNoteFlipDiscovery() {
    if (
      this.activeInspection?.itemId !== 'study_doctor_note' ||
      this.doctorNameDiscovered
    ) {
      return;
    }
    if (this.inspectStage.isStudyNoteUpsideDown()) {
      this.doctorNameDiscovered = true;
      this.updateStudyArchiveCompleteFlag();
      this.pendingBulbExplosion = true;
      this.audio.playInspectChime();
      this.audio.playVO('doctor_name_found', this.settings.language, 7200);
      const discoveredNote =
        this.settings.language === 'fa'
          ? '«کابوسِ این منزل راهِ امنی ندارد؛ مرگ همه‌جا راهت را بسته است.»'
          : '"کابوسِ این منزل راهِ امنی ندارد؛ مرگ همه‌جا راهت را بسته است."';
      this.activeInspection = {
        ...this.activeInspection,
        note: discoveredNote,
      };
      this.pushHudSnapshot(true);
    }
  }

  private triggerStudyBulb2Explosion() {
    if (this.studyBulb2Exploded) return;
    this.studyBulb2Exploded = true;
    this.bulbExplosionDelayTimer = -1;
    if (this.heartConditionMode) {
      this.audio.stopBulbBuzz();
      this.study.explodeBulb2({ quiet: true });
      this.audio.playDialClick();
    } else {
      this.study.explodeBulb2();
      const p = this.study.bulb2WorldPos;
      this.audio.playBulbExplosion(p.x, p.y, p.z);
      this.explosionShakeTimer = 0.45;
      this.stressLevel = Math.min(96, Math.max(78, this.stressLevel + 28));
    }
    this.triggerCheckpointSave(
      2,
      'act2_doctor_note_bulb_done',
      'پرده ۲ — کتابخانه (کشف نام پزشک)',
      'Act 2 — The Study (Doctor Name Discovered)',
    );
    this.pushHudSnapshot(true);

    window.setTimeout(() => {
      if (!this.disposed && this.phase === 'playing') {
        this.audio.playVO('study_bulb_exploded', this.settings.language, 6500);
      }
    }, 620);
  }

  public takeInspectedItem() {
    if (!this.activeInspection) return;
    const id = this.activeInspection.itemId;
    if (id === 'locked_box') {
      if (this.boxUnlocked && this.inventorySystem.collectItem('smoked_lens')) {
        this.room.hideClueMesh('smoked_lens');
        this.inspectStage.syncPuzzleBoxState(true, true);
        this.tvArmed = true;
        this.audio.playInspectChime();
        this.closeInspection();
        this.triggerCheckpointSave(
          1,
          'act1_lockbox_solved',
          'پرده ۱ — گاوصندوق بازشده (عدسی دودی)',
          'Act 1 — Lockbox Opened (Smoked Lens)',
        );
        this.audio.playVO('box_unlocked', this.settings.language, 6800);
        return;
      }
      this.closeInspection();
      return;
    }
    if (this.oldManClimax?.isClimaxInspectItem(id)) {
      if (this.oldManClimax.collectItem(id)) {
        this.audio.playInspectChime();
        if ((this.oldManClimax.getCollectedInventoryItems().length ?? 0) >= 2) {
          this.floorboardPuzzle?.setActivated(true);
          if (!this.act3HideBodyVoPlayed) {
            this.act3HideBodyVoPlayed = true;
            void playVoiceCue('narrator_act3_hide_body');
          }
        }
      }
      this.closeInspection();
      return;
    }
    let tookLens = false;
    if (this.inventorySystem.collectItem(id)) {
      if (
        id === 'clue_photo' ||
        id === 'clue_prescription' ||
        id === 'brass_oil_can' ||
        id === 'smoked_lens'
      ) {
        this.room.hideClueMesh(
          id as 'clue_photo' | 'clue_prescription' | 'brass_oil_can' | 'smoked_lens',
        );
      } else if (id === 'study_doctor_note') {
        this.study.hideNoteMesh();
        this.stageLibraryBulbExplosionWarmup();
      }
      if (id === 'smoked_lens') {
        this.inspectStage.syncPuzzleBoxState(this.boxUnlocked, true);
        this.tvArmed = true;
        tookLens = true;
      }
      this.audio.playInspectChime();
    }
    this.closeInspection();
    if (tookLens) {
      this.triggerCheckpointSave(
        1,
        'act1_lockbox_solved',
        'پرده ۱ — گاوصندوق بازشده (عدسی دودی)',
        'Act 1 — Lockbox Opened (Smoked Lens)',
      );
      this.audio.playVO('box_unlocked', this.settings.language, 6800);
    }
  }

  public closeInspection() {
    if (this.phase !== 'inspect3d') return;
    this.inspectStage.setActiveItem(null);
    this.lantern.group.visible = this.inventorySystem.hasItem('brass_lantern');
    this.activeInspection = null;
    this.isDraggingInspect = false;
    this.inspectPointerDownActive = false;
    this.phase = 'playing';
    this.requestPointerLockSafe();
    this.pushHudSnapshot(true);

    // Jumpscare 1: After a 1.0-second suspense delay upon closing inspection, violently shatter Faulty Bulb 2!
    if (this.pendingBulbExplosion && !this.studyBulb2Exploded) {
      this.pendingBulbExplosion = false;
      this.bulbExplosionDelayTimer = 1.0;
    }

    // Study Book Collapse: trigger the door slam + knocking + shelf collapse right after inspecting the hollow book
    if (this.pendingStudyBookCollapseSequence) {
      this.pendingStudyBookCollapseSequence = false;
      this.triggerStudyBookCollapseSequence();
    }
  }

  public openLockbox() {
    if (this.phase !== 'playing' || this.boxUnlocked) return;
    this.open3DInspection('locked_box', false);
  }

  public playLockboxDialClick() {
    this.audio.playDialClick();
  }

  public tryUnlockBox(code: string): boolean {
    if (code !== '812') {
      this.runWrongAttempts += 1;
      this.audio.playDialClick();
      return false;
    }

    this.boxUnlocked = true;
    this.clearSolvedPuzzleHints('living_room_box');
    this.tvArmed = true;
    this.room.openLockedBox();
    this.inspectStage.syncPuzzleBoxState(
      true,
      this.inventorySystem.hasItem('smoked_lens'),
    );
    this.audio.playLockOpen();

    // Open 3D inspection of the newly revealed Smoked Glass Lens so the player collects it into the 6-slot bag
    this.open3DInspection('smoked_lens', false);
    return true;
  }

  public closeLockbox() {
    if (this.phase !== 'lockbox') return;
    this.phase = 'playing';
    this.requestPointerLockSafe();
    this.pushHudSnapshot(true);
  }

  public setOnChessCheckmate(cb: () => void) {
    this.onChessCheckmateCallback = cb;
  }

  private handleChessCheckmate() {
    if (this.chessCheckmateTriggered) return;
    this.chessCheckmateTriggered = true;
    this.clearSolvedPuzzleHints('oldman_chess');
    this.stageMilestoneChessWonJumpscare();
    if (!this.heartConditionMode) {
      this.stressLevel = Math.min(100, Math.max(85, this.stressLevel + 18));
    }
    this.audio.playInspectChime();
    this.onChessCheckmateCallback?.();
    window.dispatchEvent(new CustomEvent('cheshm:chessCheckmate'));
    this.oldManClimax?.start(this.container);
    this.pushHudSnapshot(true);
  }

  public selectEndingChoice(choice: 'awakening' | 'denial') {
    soundManager.unlock();
    if (choice === 'awakening') {
      saveManager.clearCheckpoint();
      this.endingVariant = 'awakening';
      if (this.oldManRoom?.act4Interrogation?.selectAwakeningEnding()) {
        this.pushHudSnapshot(true);
      }
      return;
    }
    this.endingVariant = 'denial';
    if (this.oldManRoom?.act4Interrogation?.selectDenialEnding()) {
      this.pushHudSnapshot(true);
    }
  }

  public inspectHoveredProp() {
    if (this.endingCameraOverride || (this.oldManClimax?.isChoreographyActive() ?? false)) {
      return;
    }
    if (this.oldManRoom?.act4Interrogation?.isMirrorHovered()) {
      if (this.oldManRoom.act4Interrogation.triggerMirrorEnding()) {
        this.pushHudSnapshot(true);
      }
      return;
    }
    const climaxHovered = this.oldManClimax?.getHoveredItem();
    if (climaxHovered) {
      this.open3DInspection(climaxHovered, false);
      return;
    }
    if (this.postBedroomHallway?.getHoveredId()) {
      const postRes = this.postBedroomHallway.interact(this.settings.language);
      if (postRes.type === 'bedroom_door_locked') {
        this.audio.playDialClick();
        this.audio.showSubtitle(postRes.speaker, postRes.text, 4600);
        return;
      }
      if (postRes.type === 'bedroom_door_toggled') {
        this.pushHudSnapshot(true);
        return;
      }
      if (postRes.type === 'front_door_locked') {
        this.audio.playDialClick();
        if (!this.heartConditionMode) {
          this.audio.playFrontDoorKnocking(18.92, 5.1, -20.35);
        }
        this.audio.showSubtitle(postRes.speaker, postRes.text, 5600);
        return;
      }
      if (postRes.type === 'front_door_opened' && this.postBedroomHallway) {
        const uncollapsedDoorPos = new THREE.Vector3(
          18.92,
          this.postBedroomHallway.groundHeightAt(),
          -20.35,
        );
        this.initGradualHallwayCollapse();
        this.oldManRoom.act4Interrogation?.beginDoorwayGreeting(
          uncollapsedDoorPos,
          -Math.PI / 2,
        );
        this.isFinalDoorViewLocked = true;
        this.isDraggingLook = false;
        this.keys = {};
        this.isCrouching = false;
        this.clearFocusZoom(true);
        this.pushHudSnapshot(true);
        return;
      }
    }
    if (this.act4PlayerChairHovered && !this.act4PlayerSeated) {
      const chairPose = this.getAct4PlayerChairPose();
      this.isFinalDoorViewLocked = false;
      this.act4PlayerSeated = true;
      this.act4PlayerChairHovered = false;
      this.act4SeatOrientTimer = 0.65;
      this.isCrouching = false;
      if (chairPose) {
        this.audio.playFloorboardCloseThud(
          chairPose.pos.x,
          chairPose.pos.y,
          chairPose.pos.z,
        );
      }
      this.oldManRoom.act4Interrogation?.setPlayerSeated(true);
      this.pushHudSnapshot(true);
      return;
    }
    if (this.hoveredDroppedItem) {
      this.pickUpDroppedItem(this.hoveredDroppedItem);
      return;
    }
    if (this.floorboardPuzzle?.isHovered()) {
      this.floorboardPuzzle.interact();
      this.pushHudSnapshot(true);
      return;
    }
    if (this.chessPuzzle?.isHovered() && !this.chessPuzzle.isOpen()) {
      this.chessPuzzle.openView(this.container, this.camera);
      return;
    }
    if (this.previousZonesUnloaded) {
      return;
    }
    if (this.canvasPuzzle?.isHovered()) {
      if (this.canvasPuzzle.interact()) {
        this.pushHudSnapshot(true);
      }
      return;
    }

    const hoveredId = this.interactionSystem.hoveredProp?.id;
    if (
      hoveredId === 'hall_kitchen_door' &&
      this.nonEuclideanLivingRoom?.canTriggerFromKitchenExit()
    ) {
      this.nonEuclideanLivingRoom.openSeamlessPortalFromKitchen();
      this.pushHudSnapshot(true);
      return;
    }
    if (
      hoveredId === 'hallway_door' &&
      this.nonEuclideanLivingRoom?.isLivingRoomDoorLocked()
    ) {
      this.nonEuclideanLivingRoom.showLockedDoorFeedback();
      return;
    }
    if (hoveredId === 'hallway_door' && this.nonEuclideanLivingRoom?.isCompleted()) {
      this.nonEuclideanLivingRoom.showOpenDoorFeedback();
      return;
    }

    this.interactionSystem.interactWithHovered({
      phase: this.phase,
      language: this.settings.language,
      audio: this.audio,
      room: this.room,
      study: this.study,
      kitchen: this.kitchen,
      zoneManager: this.zoneManager,
      inventorySystem: this.inventorySystem,
      boxUnlocked: this.boxUnlocked,
      canvasPuzzleSolved:
        this.canvasPuzzle && this.canvasPuzzle.isEnabled() ? this.canvasPuzzle.isSolved() : true,
      tvTriggered: this.tvTriggered,
      doorUnlocked: this.doorUnlocked,
      doorWideOpen: this.doorWideOpen,
      hallwaySlamTriggered: this.hallwaySlamTriggered,
      studyPermanentlyLocked: this.studyPermanentlyLocked,
      studyDisposed: this.studyDisposed,
      studyEnteredVoPlayed: this.studyEnteredVoPlayed,
      archiveLedgerCollected: this.archiveLedgerCollected,
      studyScrapsCollected: this.studyScrapsCollected,
      jigsawSolved: this.jigsawSolved,
      jigsawCriticalConnected: this.jigsawCriticalConnected,
      hollowBookCollected: this.hollowBookCollected,
      open3DInspection: (itemId, fromInventory = false) =>
        this.open3DInspection(itemId, fromInventory),
      openLockbox: () => this.openLockbox(),
      openJigsawPuzzle: () => this.openJigsawPuzzle(),
      openKitchenClock: () => this.openKitchenClock(),
      onInteractKitchenRadio: () => this.handleInteractKitchenRadio(),
      onToggleKitchenContainer: (containerId) => this.handleToggleKitchenContainer(containerId),
      onCollectMorseGuide: () => this.handleCollectMorseGuide(),
      onCollectKitchenCrowbar: () => {
        if (this.kitchen.collectCrowbar()) {
          this.inventorySystem.collectItem('iron_crowbar');
          const kCopy = KITCHEN_STEP2_COPY[this.settings.language];
          this.audio.showSubtitle(kCopy.pryingToolName, kCopy.crowbarPickedVo, 6200);
          this.triggerCheckpointSave(
            2,
            'act2_kitchen_clock_solved',
            'پرده ۲ — آشپزخانه قدیم (دیلم آهنی)',
            'Act 2 — The Old Kitchen (Iron Crowbar)',
          );
          this.pushHudSnapshot(true);
        }
      },
      onPryKitchenSinkGrate: () => {
        const res = this.kitchen.prySinkGrate(
          this.inventorySystem.hasCrowbar(),
          this.settings.sfxVolume,
          this.settings.muted,
        );
        if (res === 'pried') {
          const kCopy = KITCHEN_STEP2_COPY[this.settings.language];
          this.audio.showSubtitle(
            COPY[this.settings.language].props.kitchen_sink_drain.name,
            kCopy.sinkPryingStatus,
            4000,
          );
          this.pushHudSnapshot(true);
        }
      },
      onCollectStairwellKey: () => {
        if (this.kitchen.collectStairwellKey(this.settings.sfxVolume, this.settings.muted)) {
          this.completeKitchenSinkKeyRetrieval();
        }
      },
      triggerTVOn: () => this.triggerTVOn(),
      onOpenHallwayDoorWide: () => {
        this.doorWideOpen = true;
        this.room.setDoorWideOpen(true);
        this.pushHudSnapshot(true);
      },
      onCollectArchiveLedger: () => {
        this.archiveLedgerCollected = true;
        this.inventorySystem.collectItem('archive_ledger');
        this.updateStudyArchiveCompleteFlag();
        this.study.collectArchiveLedger();
        this.audio.playInspectChime();
        if (this.studyScrapsCollected >= 3) {
          this.audio.playVO('all_scraps_ready', this.settings.language, 7200);
        } else {
          this.audio.playVO('archive_ledger_picked', this.settings.language, 7600);
        }
        this.pushHudSnapshot(true);
      },
      onCollectStudyScrap: (propId) => {
        if (propId === 'study_scrap_1') this.collectedScraps.scrap1 = true;
        if (propId === 'study_scrap_2') this.collectedScraps.scrap2 = true;
        if (propId === 'study_scrap_3') this.collectedScraps.scrap3 = true;
        this.study.collectScrap(propId);
        this.studyScrapsCollected =
          Number(this.collectedScraps.scrap1) +
          Number(this.collectedScraps.scrap2) +
          Number(this.collectedScraps.scrap3);
        this.jigsawAvailableCount = STARTER_JIGSAW_PIECES + this.studyScrapsCollected;
        this.updateStudyArchiveCompleteFlag();
        this.audio.playPaperRustle();
        if (this.studyScrapsCollected >= 3) {
          this.stageMilestoneLateLibraryPuzzle();
        }
        if (this.archiveLedgerCollected && this.studyScrapsCollected >= 3) {
          this.audio.playVO('all_scraps_ready', this.settings.language, 7200);
        } else {
          const copy = COPY[this.settings.language];
          const msg =
            this.settings.language === 'fa'
              ? `تکه‌ی پاره‌شده‌ی فهرست بایگانی پیدا شد (${this.studyScrapsCollected} از ۳).`
              : `Missing archive index scrap recovered (${this.studyScrapsCollected} / 3).`;
          this.audio.showSubtitle(copy.props[propId].name, msg, 4800);
        }
        this.pushHudSnapshot(true);
      },
      onCollectHollowBook: () => {
        this.hollowBookCollected = true;
        this.updateStudyArchiveCompleteFlag();
        this.clearSolvedPuzzleHints('study_library');
        this.study.collectHollowBook();
        this.inventorySystem.collectItem('crimson_morse_book');
        this.pendingStudyBookCollapseSequence = true;
        this.open3DInspection('crimson_morse_book', false);
      },
      onPullWrongBook: (wrongBookIndex: number) => {
        const reaction = this.study.pullWrongBook(wrongBookIndex);
        if (!reaction) return;
        this.runWrongAttempts += 1;

        // Sharp mechanical shelf/book thud + subtle distant thunder rumble (jumpscare_impact.mp3 at ~0.15-0.18)
        this.audio.playWoodSlide();
        if (!this.heartConditionMode) {
          soundManager.playWrongBookPenaltyRumble(0.15 + Math.random() * 0.03);
          // Brief eerie camera twitch & slight anxiety bump while keeping the puzzle active
          this.slamShakeTimer = Math.max(this.slamShakeTimer, 0.16);
          this.stressLevel = Math.min(92, this.stressLevel + 4);
        }

        const copy = COPY[this.settings.language];
        const faThoughts = [
          'نه... این کتابِ اشتباهی است. چیزی در سکوتِ خانه لرزید.',
          'پشت این جلد چیزی نیست... فقط صدایِ خفه‌یِ رعد از دوردست پیچید.',
          'این پرونده‌ی او نیست. باید دقیق‌تر شماره قفسه و کتاب را چک کنم.',
        ];
        const enThoughts = [
          'No... wrong volume. Something shifted deep inside the walls.',
          'Nothing hidden inside this binding—only a faint rumble echoing in the distance.',
          'Not the right doctor’s volume. I need to check the exact shelf and book number.',
        ];
        const lines = this.settings.language === 'fa' ? faThoughts : enThoughts;
        const line = lines[wrongBookIndex % lines.length];
        this.audio.showSubtitle(copy.narratorSpeaker, line, 4400);
        this.pushHudSnapshot(true);
      },
      onInteractStairwellDoor: () => {
        const res = this.stairwell.unlockAndToggleStairwellDoor(
          this.inventorySystem.hasStairwellKey(),
        );
        if (res === 'locked') {
          const propCopy = COPY[this.settings.language].props.hall_stairwell_door;
          this.audio.playDialClick();
          this.audio.showSubtitle(propCopy.name, propCopy.description, 4600);
          return;
        }
        if (res === 'unlocked_opened') {
          this.zoneManager.setZoneActive('stairwell', true);
          this.audio.playLockOpen();
        } else if (this.stairwell.isStairwellDoorOpen()) {
          this.zoneManager.setZoneActive('stairwell', true);
        }
        this.pushHudSnapshot(true);
      },
      onInteractBedroomDoor: () => {
        const opened = this.stairwell.toggleBedroomDoor();
        if (opened) {
          this.zoneManager.setZoneActive('bedroom', true);
        }
        this.pushHudSnapshot(true);
      },
      pushHudSnapshot: () => this.pushHudSnapshot(true),
    });
  }

  public updateSettings(next: GameSettings) {
    const clampedBrightness = THREE.MathUtils.clamp(next.brightnessCalibration, 0.5, 2.4);
    const normalizedNext: GameSettings =
      clampedBrightness === next.brightnessCalibration
        ? next
        : { ...next, brightnessCalibration: clampedBrightness };
    const langChanged = normalizedNext.language !== this.settings.language;
    const brightChanged =
      normalizedNext.brightnessCalibration !== this.settings.brightnessCalibration;
    const prevResolved = this.resolvedQuality;
    const nextResolved = resolveGraphicsQuality(
      normalizedNext.graphicsQuality,
      this.autoDetectedQuality,
    );
    const shadowsChanged = normalizedNext.shadows !== this.settings.shadows;
    const graphicsChanged = nextResolved !== prevResolved || shadowsChanged;
    this.settings = { ...normalizedNext };
    this.applyAudioSettings();
    if (graphicsChanged) {
      void this.applyGraphicsSettingsAsync();
    }
    if (brightChanged) {
      this.applyBrightnessCalibration(this.settings.brightnessCalibration);
    }
    if (langChanged && this.room) {
      this.room.setHiddenTextLanguage(this.settings.language);
      this.interactionSystem.refreshHoveredPropLabel(this.settings.language);
      this.chessPuzzle?.syncLanguage();
      if (this.activeInspection) {
        const climaxCopy = this.oldManClimax?.getInspectCopy(
          this.activeInspection.itemId,
          this.settings.language,
        );
        const c =
          climaxCopy ??
          (this.activeInspection.itemId === 'locked_box'
            ? this.getLockedBoxInspectCopy(this.settings.language)
            : this.activeInspection.itemId === 'iron_crowbar'
              ? {
                  title: KITCHEN_STEP2_COPY[this.settings.language].pryingToolName,
                  note: KITCHEN_STEP2_COPY[this.settings.language].pryingToolDesc,
                }
              : this.activeInspection.itemId === 'brass_stairwell_key'
                ? {
                    title: KITCHEN_STEP2_COPY[this.settings.language].stairwellKeyName,
                    note: KITCHEN_STEP2_COPY[this.settings.language].stairwellKeyDesc,
                  }
                : COPY[this.settings.language].inspect3D[this.activeInspection.itemId]);
        if (c) {
          this.activeInspection = {
            ...this.activeInspection,
            title: c.title,
            note:
              this.activeInspection.itemId === 'crimson_morse_book'
                ? this.getCrimsonBookInspectNote(
                    this.settings.language,
                    Boolean(this.activeInspection.bookOpen),
                  )
                : c.note,
          };
        }
      }
    }
    this.pushHudSnapshot(true);
  }

  private getCollisionContext(): PlayerCollisionContext {
    const ctx = this.collisionContextScratch;
    if (this.previousZonesUnloaded) {
      const postHallwayActive =
        this.zoneManager.isZoneActive('post_bedroom_hallway') && this.postBedroomHallway !== null;
      const bedroomDoorOpen = postHallwayActive && this.postBedroomHallway!.isBedroomDoorOpen();
      if (bedroomDoorOpen && !this.cachedOpenBedroomColliders && this.oldManRoom.colliders.length > 0) {
        this.cachedOpenBedroomColliders = this.oldManRoom.colliders.map((c) =>
          Math.abs(c.minX - -1.05) < 0.14 &&
          Math.abs(c.maxZ - -19.83) < 0.08 &&
          c.minZ < -20.9
            ? { ...c, maxZ: -20.87 }
            : c,
        );
      }
      const bedroomColliders = this.zoneManager.isZoneActive('bedroom')
        ? bedroomDoorOpen
          ? (this.cachedOpenBedroomColliders ?? this.oldManRoom.colliders)
          : this.oldManRoom.colliders
        : null;
      ctx.roomColliders = postHallwayActive ? this.postBedroomHallway!.colliders : this.emptyColliders;
      ctx.exitDoorBlocker = this.room.exitDoorBlocker;
      ctx.exitDoorOpen = true;
      ctx.studyDoorBlocker = this.room.studyDoorBlocker;
      ctx.studyDoorOpen = true;
      ctx.kitchenDoorBlocker = this.room.kitchenDoorBlocker;
      ctx.kitchenDoorOpen = true;
      ctx.studyColliders = null;
      ctx.kitchenColliders = null;
      ctx.stairwellDoorBlocker = undefined;
      ctx.stairwellDoorOpen = true;
      ctx.bedroomDoorBlocker = postHallwayActive ? this.postHallwayBedroomDoorBlocker : undefined;
      ctx.bedroomDoorOpen = bedroomDoorOpen;
      ctx.stairwellColliders = null;
      ctx.bedroomColliders = bedroomColliders;
      ctx.outerBounds = postHallwayActive ? this.postHallwayOuterBounds : undefined;
      return ctx;
    }

    ctx.roomColliders = this.stairwell
      ? this.stairwell.patchHallwayColliders(this.room.colliders)
      : this.room.colliders;
    ctx.exitDoorBlocker = this.room.exitDoorBlocker;
    ctx.exitDoorOpen = this.doorWideOpen;
    ctx.studyDoorBlocker = this.room.studyDoorBlocker;
    ctx.studyDoorOpen = this.room.isStudyDoorOpen();
    ctx.kitchenDoorBlocker = this.room.kitchenDoorBlocker;
    ctx.kitchenDoorOpen = this.room.isKitchenDoorOpen();
    ctx.studyColliders = this.zoneManager.isZoneActive('study') ? this.study.colliders : null;
    ctx.kitchenColliders = this.zoneManager.isZoneActive('kitchen') ? this.kitchen.colliders : null;
    ctx.stairwellDoorBlocker = this.stairwell?.stairwellDoorBlocker;
    ctx.stairwellDoorOpen = this.stairwell?.isStairwellDoorOpen() ?? false;
    ctx.bedroomDoorBlocker = this.stairwell?.bedroomDoorBlocker;
    ctx.bedroomDoorOpen = this.stairwell?.isBedroomDoorOpen() ?? false;
    ctx.stairwellColliders = this.zoneManager.isZoneActive('stairwell')
      ? this.stairwell.colliders
      : null;
    ctx.bedroomColliders = this.zoneManager.isZoneActive('bedroom')
      ? this.oldManRoom.colliders
      : null;
    ctx.outerBounds = undefined;
    return this.nonEuclideanLivingRoom
      ? this.nonEuclideanLivingRoom.adjustCollisionContext(ctx)
      : ctx;
  }

  private resolveCollisions(pos: THREE.Vector3) {
    this.playerController.resolveCollisions(pos, this.getCollisionContext());
  }

  private getAct4PlayerChairPose(): {
    pos: THREE.Vector3;
    seatEyeY: number;
    lookAt: THREE.Vector3;
  } | null {
    const chairCfg = this.oldManRoom?.act4Interrogation?.getPlayerChairConfig();
    const pos = chairCfg?.position ?? this.floorboardPuzzle?.getChairPlacementSpot();
    if (!pos) return null;
    const lookAt =
      this.oldManRoom?.act4Interrogation?.getVisitorsMidpoint(this.act4VisitorsLookTmp) ??
      this.act4VisitorsLookTmp.set(pos.x, pos.y + 1.15, pos.z + 1.3);
    return {
      pos,
      seatEyeY: pos.y + 1.16,
      lookAt,
    };
  }

  private completeKitchenSinkKeyRetrieval() {
    this.inventorySystem.collectItem('brass_stairwell_key');
    this.clearSolvedPuzzleHints('kitchen_radio_clock');
    if (!this.heartConditionMode) {
      this.stressLevel = Math.min(100, this.stressLevel + 20);
    }
    this.kitchenSurgeShakeTimer = 2.5;
    // Ensure Room 1 + CCTV video decode are staged before the Non-Euclidean Kitchen door opens
    this.stageMilestoneRoom1NonEuclideanLoop();
    this.audio.showSdhCue(
      '[باز و بسته شدن پیاپی درهای کابینت]',
      '[Cabinets and doors slam rapidly]',
      3200,
    );
    const kCopy = KITCHEN_STEP2_COPY[this.settings.language];
    this.audio.showSubtitle(kCopy.stairwellKeyName, kCopy.stairwellKeyPickedVo, 6800);
    this.pushHudSnapshot(true);
  }

  private updateMovementAndCamera(dt: number, elapsed: number) {
    const isKitchenSinkPrying =
      !this.previousZonesUnloaded && (this.kitchen?.sinkPuzzle.state.pryingActive ?? false);
    const { walkRatio, bobOffset, moved } = this.playerController.updateMovementAndBob({
      dt,
      phase:
        this.climaxLookBlocked ||
        this.isFinalDoorViewLocked ||
        this.act4PlayerSeated ||
        this.endingCameraOverride ||
        isKitchenSinkPrying
          ? 'paused'
          : this.phase,
      keys: this.keys,
      keybinds: this.keybinds,
      joystick: this.joystickInput,
      yaw: this.yaw,
      playerPos: this.playerPos,
      lanternMode: this.inventorySystem.lanternMode,
      isCrouching: this.isCrouching,
      headBobEnabled: this.settings.headBobEnabled,
      groundHeightAt: (z) => {
        if (this.previousZonesUnloaded) {
          if (
            this.postBedroomHallway &&
            this.zoneManager.isZoneActive('post_bedroom_hallway') &&
            this.postBedroomHallway.isInsideHallway(this.playerPos.x, z)
          ) {
            return this.postBedroomHallway.groundHeightAt();
          }
          return this.oldManRoom.groundHeightAt();
        }
        if (this.nonEuclideanLivingRoom?.isActive()) {
          return this.nonEuclideanLivingRoom.getGroundHeightAt(z);
        }
        if (this.oldManRoom?.isInsideBedroom(this.playerPos.x, z) && this.playerPos.y > 2.8) {
          return this.oldManRoom.groundHeightAt();
        }
        if (
          this.stairwell?.isStairwellDoorUnlocked() &&
          this.stairwell.isInsideStairwellBounds(this.playerPos.x, z)
        ) {
          return this.stairwell.groundHeightAt(this.playerPos.x, z);
        }
        return this.room.groundHeightAt(z);
      },
      collisionContext: this.getCollisionContext(),
      onFootstep: (onStep) => {
        const quiet = this.inventorySystem.lanternMode === 0 || this.isCrouching;
        if (this.previousZonesUnloaded) {
          const surface =
            (this.oldManRoom?.isOnRug(this.playerPos.x, this.playerPos.z) ?? false) ||
            (this.postBedroomHallway?.isOnRugAt(this.playerPos.x, this.playerPos.z) ?? false)
              ? 'rug'
              : 'wood';
          const heavy = onStep || (!quiet && Math.random() < 0.24);
          soundManager.playPlayerFootstep({ heavy, surface, quiet });
          return;
        }
        const onStairs =
          this.stairwell?.isOnStairs(this.playerPos.x, this.playerPos.z) ?? false;
        const surface =
          this.room.isOnRugAt(this.playerPos.x, this.playerPos.z) ||
          this.study.isOnStudyRug(this.playerPos.x, this.playerPos.z) ||
          (this.oldManRoom?.isOnRug(this.playerPos.x, this.playerPos.z) ?? false)
            ? 'rug'
            : 'wood';
        const heavy = onStep || onStairs || (!quiet && Math.random() < 0.24);
        soundManager.playPlayerFootstep({ heavy, surface, quiet });
      },
    });

    if (moved) {
      if (this.previousZonesUnloaded) {
        const nowInPostHallway =
          this.zoneManager.isZoneActive('post_bedroom_hallway') &&
          (this.postBedroomHallway?.isInsideHallway(this.playerPos.x, this.playerPos.z) ?? false);
        const nowInBedroom = !nowInPostHallway;
        const zoneChangedPost =
          nowInBedroom !== this.inBedroom ||
          nowInPostHallway !== this.inPostBedroomHallway ||
          nowInPostHallway !== this.inHallway ||
          this.inStairwell ||
          this.inStudy ||
          this.inKitchen;

        this.inBedroom = nowInBedroom;
        this.inPostBedroomHallway = nowInPostHallway;
        this.inHallway = nowInPostHallway;
        this.inStairwell = false;
        this.inStudy = false;
        this.inKitchen = false;

        if (zoneChangedPost) {
          if (nowInPostHallway) {
            // Part 3 Milestone 5: Entering long hallway -> ensure Mother & Officer models/states are staged
            this.stageMilestoneFrontDoorKnockOrHallway();
          }
          this.audio.setAmbientZone(nowInPostHallway ? 'hallway' : 'bedroom', 1.2);
          this.pushHudSnapshot(true);
        }
      } else {
        const inNonEuclideanLiving =
          this.nonEuclideanLivingRoom?.isInsideNonEuclideanLivingRoom() ?? false;
        const nowInBedroom =
          !inNonEuclideanLiving &&
          this.playerPos.y > 2.8 &&
          (this.oldManRoom?.isInsideBedroom(this.playerPos.x, this.playerPos.z) ?? false);
        const nowInStairwell =
          !inNonEuclideanLiving &&
          !nowInBedroom &&
          (this.stairwell?.isStairwellDoorUnlocked() ?? false) &&
          this.stairwell.isInsideStairwellBounds(this.playerPos.x, this.playerPos.z);
        const nowInStudy =
          inNonEuclideanLiving || nowInBedroom || nowInStairwell
            ? false
            : this.study.isInsideStudy(this.playerPos.x, this.playerPos.z);
        const nowInKitchen =
          inNonEuclideanLiving || nowInBedroom || nowInStairwell
            ? false
            : this.kitchen.isInsideKitchen(this.playerPos.x, this.playerPos.z);
        const nowInHallway =
          inNonEuclideanLiving || nowInBedroom || nowInStairwell
            ? false
            : this.playerPos.z < -6.0 && !nowInStudy && !nowInKitchen;

        const zoneChanged =
          nowInBedroom !== this.inBedroom ||
          nowInStairwell !== this.inStairwell ||
          nowInStudy !== this.inStudy ||
          nowInKitchen !== this.inKitchen ||
          nowInHallway !== this.inHallway;

        if (nowInBedroom !== this.inBedroom) {
          this.inBedroom = nowInBedroom;
          if (nowInBedroom) {
            this.zoneManager.setZoneActive('bedroom', true);
            if (!this.act2BedroomEntryVoPlayed) {
              this.act2BedroomEntryVoPlayed = true;
              this.triggerCheckpointSave(
                3,
                'act3_bedroom_entered',
                'پرده ۳ — اتاق خواب پیرمرد',
                "Act 3 — The Old Man's Bedroom",
              );
              void runLockedSequence([
                {
                  cueId: 'old_man_bed_creak',
                  worldPosition: { x: -4.1, y: 4.75, z: -23.4 },
                  postDelayMs: 400,
                },
                {
                  cueId: 'narrator_act2_see_eye',
                  postDelayMs: 350,
                },
              ]);
            }
          }
        }

        if (nowInStairwell !== this.inStairwell) {
          this.inStairwell = nowInStairwell;
          if (nowInStairwell) {
            this.zoneManager.setZoneActive('stairwell', true);
            this.audio.setNonEuclideanLivingRoomActive(false);
            void this.audio.fadeOutLivingIllusionTheme(0.8);
            // Part 3 Milestone 2: Guarantee Old Man's upstairs bedroom is pre-staged while ascending stairs
            this.stageMilestoneEnterHallwayTowardStairs();
          }
        }

        if (nowInStudy !== this.inStudy) {
          this.inStudy = nowInStudy;
          if (nowInStudy) {
            // Milestone 3: Enter Library -> pre-stage exploding bulb glass shards & sparks
            this.stageMilestoneEnterLibrary();
          }
          if (nowInStudy && !this.studyEnteredVoPlayed) {
            this.studyEnteredVoPlayed = true;
            this.audio.playVO('study_entered', this.settings.language, 7200);
          }
          this.pushHudSnapshot(true);
        }

        if (nowInKitchen !== this.inKitchen) {
          this.inKitchen = nowInKitchen;
          if (nowInKitchen) {
            this.zoneManager.setZoneActive('kitchen', true);
            if (!this.studyDisposed) {
              this.zoneManager.setZoneActive('study', false);
            }
            // Milestone 7: Enter Kitchen -> warm clock jumpscare audio + stage rapid cabinet/door rigs
            this.stageMilestoneEnterKitchen();
            if (!this.kitchenEnteredVoPlayed) {
              this.kitchenEnteredVoPlayed = true;
              this.audio.playVO('kitchen_entered', this.settings.language, 6500);
            }
          }
          this.pushHudSnapshot(true);
        }

        if (nowInHallway !== this.inHallway) {
          this.inHallway = nowInHallway;
          if (nowInHallway) {
            if (
              this.nonEuclideanLivingRoom?.isCompleted() ||
              this.kitchen.sinkPuzzle.state.stairwellKeyTaken
            ) {
              // Part 3 Milestone 2: Enter hallway toward stairs -> pre-stage Old Man's upstairs bedroom
              this.stageMilestoneEnterHallwayTowardStairs();
            } else if (this.hollowBookCollected || this.inventorySystem.hasStudyExitItems()) {
              // Milestone 6: Enter Return Hallway -> pre-stage Kitchen behind closed door
              this.stageMilestoneEnterReturnHallway();
            }
          }
          if (nowInHallway && !this.hallwayEnteredVoPlayed) {
            this.hallwayEnteredVoPlayed = true;
            this.audio.playVO('hallway_entered', this.settings.language, 7200);
          }
          this.pushHudSnapshot(true);
        }

        if (zoneChanged) {
          const nextAmbientZone: AmbientZone = nowInBedroom
            ? 'bedroom'
            : nowInStairwell
              ? 'stairwell'
              : nowInStudy
                ? 'study'
                : nowInKitchen
                  ? 'kitchen'
                  : nowInHallway
                    ? 'hallway'
                    : 'living_room';
          this.audio.setAmbientZone(nextAmbientZone, 1.2);
        }
        if (
          this.doorUnlocked &&
          this.doorWideOpen &&
          !this.hallwaySlamTriggered &&
          this.playerPos.z <= -8.2
        ) {
          this.triggerHallwayDoorSlam();
        }
        if (
          !this.studyPermanentlyLocked &&
          !this.inStudy &&
          this.playerPos.x > -1.0 &&
          this.inventorySystem.hasStudyExitItems()
        ) {
          const distFromStudyDoor = Math.hypot(
            this.playerPos.x - -1.18,
            this.playerPos.z - -9.0,
          );
          if (distFromStudyDoor >= 2.5) {
            this.triggerStudyPermanentSlamLock();
          }
        }
      }
    }

    let shakeX = 0;
    let shakeY = 0;
    if (
      !this.heartConditionMode &&
      !this.settings.reduceShake &&
      this.stressLevel > 45 &&
      this.phase === 'playing'
    ) {
      const intensity = ((this.stressLevel - 45) / 55) * 0.007;
      shakeX = Math.sin(elapsed * 29) * intensity;
      shakeY = Math.cos(elapsed * 37) * intensity;
    }
    if (this.slamShakeTimer > 0 && this.phase === 'playing') {
      this.slamShakeTimer = Math.max(0, this.slamShakeTimer - dt);
      if (!this.heartConditionMode) {
        const decay = this.slamShakeTimer / 0.25;
        const slamAmp = (this.settings.reduceShake ? 0.008 : 0.024) * decay;
        shakeX += Math.sin(elapsed * 68) * slamAmp;
        shakeY += Math.cos(elapsed * 83) * slamAmp;
      }
    }
    if (this.explosionShakeTimer > 0 && this.phase === 'playing') {
      this.explosionShakeTimer = Math.max(0, this.explosionShakeTimer - dt);
      if (!this.heartConditionMode) {
        const decay = this.explosionShakeTimer / 0.45;
        const expAmp = (this.settings.reduceShake ? 0.011 : 0.036) * decay;
        shakeX += Math.sin(elapsed * 91) * expAmp;
        shakeY += Math.cos(elapsed * 107) * expAmp;
      }
    }
    if (this.collapseShakeTimer > 0 && this.phase === 'playing') {
      this.collapseShakeTimer = Math.max(0, this.collapseShakeTimer - dt);
      if (!this.heartConditionMode) {
        const decay = this.collapseShakeTimer / 0.72;
        const colAmp = (this.settings.reduceShake ? 0.012 : 0.042) * decay;
        shakeX += Math.sin(elapsed * 82) * colAmp;
        shakeY += Math.cos(elapsed * 97) * colAmp;
      }
    }
    if (this.jumpscareShakeTimer > 0 && this.phase === 'playing') {
      this.jumpscareShakeTimer = Math.max(0, this.jumpscareShakeTimer - dt);
      if (!this.heartConditionMode) {
        const decay = this.jumpscareShakeTimer / 0.55;
        const jsAmp = (this.settings.reduceShake ? 0.012 : 0.048) * decay;
        shakeX += Math.sin(elapsed * 112) * jsAmp;
        shakeY += Math.cos(elapsed * 134) * jsAmp;
      }
    }
    if (!this.heartConditionMode && this.act4CameraTremor > 0.005 && this.phase === 'playing') {
      const baseAmp = this.settings.reduceShake ? 0.004 : 0.015;
      const pulse = 0.55 + 0.45 * Math.pow(Math.max(0, Math.sin(elapsed * 9.5)), 4);
      const amp = baseAmp * this.act4CameraTremor * pulse;
      shakeX += Math.sin(elapsed * 54) * amp;
      shakeY += Math.cos(elapsed * 67) * amp;
    }

    if (this.phase === 'menu' || this.phase === 'calibration') {
      const target = MENU_VIEWPOINTS[this.menuView];

      if (this.menuFlyActive) {
        this.menuFlyElapsed += dt;
        const rawT = Math.min(1, this.menuFlyElapsed / this.menuFlyDuration);
        const eased = expEaseInOut(rawT);
        evalCubicBezier(this.menuCurrentPos, _flyP0, _flyP1, _flyP2, _flyP3, eased);
        evalCubicBezier(this.menuCurrentLook, _flyL0, _flyL1, _flyL2, _flyL3, eased);
        if (rawT >= 1) {
          this.menuFlyActive = false;
        }
      } else {
        const dampLambda = 3.2;
        this.menuCurrentPos.x = THREE.MathUtils.damp(
          this.menuCurrentPos.x,
          target.pos.x,
          dampLambda,
          dt,
        );
        this.menuCurrentPos.y = THREE.MathUtils.damp(
          this.menuCurrentPos.y,
          target.pos.y,
          dampLambda,
          dt,
        );
        this.menuCurrentPos.z = THREE.MathUtils.damp(
          this.menuCurrentPos.z,
          target.pos.z,
          dampLambda,
          dt,
        );
        this.menuCurrentLook.x = THREE.MathUtils.damp(
          this.menuCurrentLook.x,
          target.look.x,
          dampLambda,
          dt,
        );
        this.menuCurrentLook.y = THREE.MathUtils.damp(
          this.menuCurrentLook.y,
          target.look.y,
          dampLambda,
          dt,
        );
        this.menuCurrentLook.z = THREE.MathUtils.damp(
          this.menuCurrentLook.z,
          target.look.z,
          dampLambda,
          dt,
        );
      }

      // Close exit door & re-cull hallway zone once camera returns inside the Living Room
      if (this.menuHallwayPreviewActive && this.menuView !== 'about') {
        if (this.menuCurrentPos.z > -4.8) {
          this.room.setMenuPreviewDoorOpen(false);
          if (this.room.isExitDoorClosed() && !this.doorUnlocked) {
            this.menuHallwayPreviewActive = false;
            this.zoneManager.setZoneActive('hallway', false);
          }
        }
      }

      // Smoothly modulate subtle handheld breathing sway per viewpoint (quieter while flying)
      const targetSway = this.menuFlyActive ? 0.15 : target.swayScale;
      this.menuSwayScale = THREE.MathUtils.damp(this.menuSwayScale, targetSway, 4.0, dt);

      const bx =
        (Math.sin(elapsed * 0.62) * 0.032 + Math.cos(elapsed * 0.29) * 0.014) *
        this.menuSwayScale;
      const by =
        (Math.sin(elapsed * 1.12) * 0.022 + Math.sin(elapsed * 0.44) * 0.01) *
        this.menuSwayScale;
      const bz = Math.cos(elapsed * 0.5) * 0.024 * this.menuSwayScale;
      _menuCamPos.set(
        this.menuCurrentPos.x + bx,
        this.menuCurrentPos.y + by,
        this.menuCurrentPos.z + bz,
      );

      const lx = Math.sin(elapsed * 0.46) * 0.055 * this.menuSwayScale;
      const ly = Math.cos(elapsed * 0.7) * 0.032 * this.menuSwayScale;
      _menuLookTarget.set(
        this.menuCurrentLook.x + lx,
        this.menuCurrentLook.y + ly,
        this.menuCurrentLook.z,
      );

      _menuMat.lookAt(_menuCamPos, _menuLookTarget, _up);
      _menuQuat.setFromRotationMatrix(_menuMat);
      const roll = Math.sin(elapsed * 0.55) * 0.008 * this.menuSwayScale;
      _dipQuat.setFromEuler(_dipEuler.set(0, 0, roll, 'YXZ'));
      _menuQuat.multiply(_dipQuat);

      this.camera.position.copy(_menuCamPos);
      this.camera.quaternion.copy(_menuQuat);
      this.camera.getWorldDirection(_beamDir);
      const menuYaw = Math.atan2(-_beamDir.x, -_beamDir.z);
      this.audio.syncListener(this.camera.position, menuYaw);
      return 0;
    }

    if (this.phase === 'diving') {
      this.diveElapsed += dt;
      const t = Math.min(1, this.diveElapsed / this.diveDuration);
      const eased = expEaseInOut(t);

      // Position interpolation + subtle mid-dive step-in vertical dip
      this.camera.position.lerpVectors(_diveStartPos, _diveEndPos, eased);
      this.camera.position.y -= Math.sin(Math.PI * eased) * 0.14;

      // Slerp rotation + subtle step-in pitch/roll dip
      _diveQuat.slerpQuaternions(_diveStartQuat, _diveEndQuat, eased);
      const pitchDip = -Math.sin(Math.PI * t) * 0.085;
      const rollDip = Math.sin(Math.PI * t) * 0.046;
      _dipQuat.setFromEuler(_dipEuler.set(pitchDip, 0, rollDip, 'YXZ'));
      _diveQuat.multiply(_dipQuat);
      this.camera.quaternion.copy(_diveQuat);

      // Temporary FOV surge (60 -> 78 -> 60)
      const fovCurve = Math.sin(Math.PI * t);
      this.camera.fov = 60 + 18 * fovCurve;
      this.camera.updateProjectionMatrix();

      // Dynamic radial edge blur peaking mid-dive
      this.diveBlurIntensity = Math.pow(Math.sin(Math.PI * t), 0.85);

      // Crossfade lobby_theme -> act1_ambient around the midpoint
      if (!this.diveCrossfadeFired && t >= 0.45) {
        this.diveCrossfadeFired = true;
        void this.audio.transitionToAct1(1.05);
      }

      // Smoothly bring held lantern up near landing
      if (!this.diveLanternRevealed && t >= 0.65) {
        this.diveLanternRevealed = true;
        this.lantern.group.visible = true;
        this.lantern.setBlackout(false);
      }

      this.camera.getWorldDirection(_beamDir);
      const diveYaw = Math.atan2(-_beamDir.x, -_beamDir.z);
      this.audio.syncListener(this.camera.position, diveYaw);

      if (t >= 1) {
        this.camera.position.copy(this.playerPos);
        this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
        this.camera.fov = 60;
        this.camera.updateProjectionMatrix();
        this.diveBlurIntensity = 0;
        if (this.horrorPass) {
          this.horrorPass.uniforms.uRadialBlur.value = 0;
        }
        this.lantern.group.visible = true;
        this.lantern.setBlackout(false);
        this.phase = 'playing';
        this.audio.setPaused(false);
        this.audio.playLandingFootsteps();
        this.playAct1IntroNarrator();
        this.requestPointerLockSafe();
        this.triggerCheckpointSave(
          1,
          'act1_start',
          'پرده ۱ — اتاق نشیمن',
          'Act 1 — The Living Room',
        );
        this.pushHudSnapshot(true);
      }
      return 0;
    }

    if (this.chessPuzzle?.isOpen()) {
      this.chessPuzzle.update(dt, this.camera);
      if (this.chessPuzzle.isCompleted()) {
        // Part 3 Milestone 3: Chess won (Old Man dialogue plays while camera focuses on board)
        // Quietly pre-stage & compile post-chess Old Man jumpscare model + impact audio
        this.stageMilestoneChessWonJumpscare();
      }
      this.audio.syncListener(this.camera.position, this.yaw);
      return 0;
    }

    if (this.phase === 'clock') {
      this.kitchen.clockPuzzle.updateKeyboardInput(dt, this.keys);

      const targetPos = this.kitchen.clockFocusCamPos;
      const targetLook = this.kitchen.clockDialWorldPos;
      const dampLambda = 6.5;
      this.clockCamPos.x = THREE.MathUtils.damp(this.clockCamPos.x, targetPos.x, dampLambda, dt);
      this.clockCamPos.y = THREE.MathUtils.damp(this.clockCamPos.y, targetPos.y, dampLambda, dt);
      this.clockCamPos.z = THREE.MathUtils.damp(this.clockCamPos.z, targetPos.z, dampLambda, dt);
      this.clockCamLook.x = THREE.MathUtils.damp(this.clockCamLook.x, targetLook.x, dampLambda, dt);
      this.clockCamLook.y = THREE.MathUtils.damp(this.clockCamLook.y, targetLook.y, dampLambda, dt);
      this.clockCamLook.z = THREE.MathUtils.damp(this.clockCamLook.z, targetLook.z, dampLambda, dt);

      let cShakeX = 0;
      let cShakeY = 0;
      if (this.clockShakeTimer > 0) {
        this.clockShakeTimer = Math.max(0, this.clockShakeTimer - dt);
        if (!this.heartConditionMode) {
          const decay = this.clockShakeTimer / 0.65;
          const amp = (this.settings.reduceShake ? 0.003 : 0.011) * decay;
          cShakeX = Math.sin(elapsed * 74) * amp;
          cShakeY = Math.cos(elapsed * 89) * amp;
        }
      }

      this.camera.position.set(
        this.clockCamPos.x + cShakeX,
        this.clockCamPos.y + cShakeY,
        this.clockCamPos.z,
      );
      _menuMat.lookAt(this.camera.position, this.clockCamLook, _up);
      this.camera.quaternion.setFromRotationMatrix(_menuMat);
      this.audio.syncListener(this.camera.position, 0);
      return 0;
    }

    if (this.phase === 'title') {
      const idleYaw = Math.sin(elapsed * 0.22) * 0.1;
      this.camera.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
      this.camera.rotation.set(-0.04, idleYaw, 0, 'YXZ');
    } else {
      let cShakeX = 0;
      let cShakeY = 0;
      if (this.clockShakeTimer > 0 && this.phase === 'playing') {
        this.clockShakeTimer = Math.max(0, this.clockShakeTimer - dt);
        if (!this.heartConditionMode) {
          const decay = this.clockShakeTimer / 0.65;
          const amp = (this.settings.reduceShake ? 0.004 : 0.014) * decay;
          cShakeX += Math.sin(elapsed * 74) * amp;
          cShakeY += Math.cos(elapsed * 89) * amp;
        }
      }
      if (isKitchenSinkPrying && this.phase === 'playing') {
        const sinkState = this.kitchen.sinkPuzzle.state;
        const pNorm = Math.min(
          1,
          sinkState.pryingElapsed / Math.max(0.1, sinkState.pryingDuration),
        );
        const sinkPos = this.kitchen.sinkDrainWorldPos;
        const dx = sinkPos.x - this.playerPos.x;
        const dz = sinkPos.z - this.playerPos.z;
        const dy = sinkPos.y - this.playerPos.y;
        const targetYaw = Math.atan2(-dx, -dz);
        const targetPitch = THREE.MathUtils.clamp(
          Math.atan2(dy, Math.max(0.15, Math.hypot(dx, dz))),
          -Math.PI * 0.36,
          Math.PI * 0.25,
        );
        let diffYaw = ((targetYaw - this.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
        const focusAlpha = 1 - Math.exp(-5.0 * dt);
        this.yaw += diffYaw * focusAlpha;
        this.pitch = THREE.MathUtils.lerp(this.pitch, targetPitch, focusAlpha);

        // Subtle tactile effort sway & metallic tension pulses synchronized with the 4.0s prying audio
        if (!this.heartConditionMode) {
          const effortPulse =
            0.4 +
            0.6 * Math.pow(Math.max(0, Math.sin(sinkState.pryingElapsed * 5.2)), 2) +
            (pNorm > 0.72 ? (pNorm - 0.72) * 1.4 : 0);
          const swayAmp = (this.settings.reduceShake ? 0.0025 : 0.0075) * effortPulse;
          cShakeX +=
            Math.sin(elapsed * 18.5) * swayAmp + Math.cos(elapsed * 43.0) * (swayAmp * 0.45);
          cShakeY +=
            Math.cos(elapsed * 23.0) * swayAmp + Math.sin(elapsed * 51.0) * (swayAmp * 0.45);
        }
      }
      if (this.kitchenSurgeShakeTimer > 0 && this.phase === 'playing') {
        this.kitchenSurgeShakeTimer = Math.max(0, this.kitchenSurgeShakeTimer - dt);
        if (!this.heartConditionMode) {
          const decay = this.kitchenSurgeShakeTimer / 2.5;
          const amp = (this.settings.reduceShake ? 0.006 : 0.024) * (0.35 + decay * 0.65);
          cShakeX += Math.sin(elapsed * 67) * amp;
          cShakeY += Math.cos(elapsed * 83) * amp;
        }
        if (this.kitchenSurgeShakeTimer <= 0 && !this.kitchenSurgeSaved) {
          this.kitchenSurgeSaved = true;
          this.triggerCheckpointSave(
            2,
            'act2_stairwell_key_collected',
            'پرده ۲ — کلید برنجی راه‌پله',
            'Act 2 — Brass Stairwell Key Recovered',
          );
        }
      }
      if (this.oldManClimax) {
        const climaxRes = this.oldManClimax.update(
          dt,
          this.camera,
          this.playerPos,
          this.yaw,
          this.pitch,
          this.phase !== 'playing',
        );
        this.yaw = climaxRes.yaw;
        this.pitch = climaxRes.pitch;
        this.climaxLookBlocked = climaxRes.blockPlayerLook;
        if (this.oldManClimax.isAwakened() && !this.oldManClimaxSaved) {
          this.oldManClimaxSaved = true;
          this.triggerCheckpointSave(
            3,
            'act3_chess_climax_awakened',
            'پرده ۳ — پس از مات شطرنج و بیداری',
            'Act 3 — After Chess Checkmate & Awakening',
          );
        }
      } else {
        this.climaxLookBlocked = false;
      }
      if (this.endingCameraOverride && this.phase === 'playing') {
        if (
          this.oldManRoom?.act4Interrogation?.getEndingCameraOverride(
            this.endingCamPosTmp,
            this.endingCamLookTmp,
          )
        ) {
          const posAlpha = 1 - Math.exp(-3.1 * dt);
          this.camera.position.lerp(this.endingCamPosTmp, posAlpha);
          this.endingLookMatTmp.lookAt(this.camera.position, this.endingCamLookTmp, _up);
          this.endingLookQuatTmp.setFromRotationMatrix(this.endingLookMatTmp);
          this.camera.quaternion.slerp(this.endingLookQuatTmp, 1 - Math.exp(-3.4 * dt));
          this.playerPos.copy(this.camera.position);
          this.camera.getWorldDirection(_beamDir);
          const endYaw = Math.atan2(-_beamDir.x, -_beamDir.z);
          this.audio.syncListener(this.camera.position, endYaw);
          return 0;
        }
      }
      if (this.act4PlayerSeated && this.phase === 'playing') {
        const chairPose = this.getAct4PlayerChairPose();
        if (chairPose) {
          this.playerPos.x = THREE.MathUtils.damp(this.playerPos.x, chairPose.pos.x, 7.5, dt);
          this.playerPos.y = THREE.MathUtils.damp(this.playerPos.y, chairPose.seatEyeY, 7.5, dt);
          this.playerPos.z = THREE.MathUtils.damp(this.playerPos.z, chairPose.pos.z, 7.5, dt);

          if (this.act4SeatOrientTimer > 0) {
            this.act4SeatOrientTimer = Math.max(0, this.act4SeatOrientTimer - dt);
            const dx = chairPose.lookAt.x - this.playerPos.x;
            const dz = chairPose.lookAt.z - this.playerPos.z;
            const dy = chairPose.lookAt.y - chairPose.seatEyeY;
            const targetYaw = Math.atan2(-dx, -dz);
            const targetPitch = THREE.MathUtils.clamp(
              Math.atan2(dy, Math.max(0.01, Math.hypot(dx, dz))),
              -Math.PI * 0.42,
              Math.PI * 0.42,
            );
            let diffYaw = ((targetYaw - this.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
            if (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
            const alpha = 1 - Math.exp(-6.5 * dt);
            this.yaw += diffYaw * alpha;
            this.pitch = THREE.MathUtils.lerp(this.pitch, targetPitch, alpha);
          }
        }
      } else if (this.act4StandingUpTimer > 0 && this.phase === 'playing') {
        this.act4StandingUpTimer = Math.max(0, this.act4StandingUpTimer - dt);
        const standTargetY =
          this.oldManRoom.groundHeightAt() + (this.isCrouching ? 1.05 : 1.65);
        this.playerPos.y = THREE.MathUtils.damp(this.playerPos.y, standTargetY, 7.5, dt);
      }
      this.camera.position.set(
        this.playerPos.x + shakeX + cShakeX,
        this.playerPos.y + bobOffset + shakeY + cShakeY,
        this.playerPos.z,
      );
      if (
        this.isFinalDoorViewLocked &&
        this.phase === 'playing' &&
        !this.act4PlayerSeated &&
        !this.endingCameraOverride
      ) {
        const act4Stage = this.oldManRoom?.act4Interrogation?.getStage();
        if (act4Stage === 'awaiting_welcome_speech' || act4Stage === 'at_front_door') {
          const target = this.oldManRoom?.act4Interrogation?.getLiveVisitorsEyeMidpoint(
            this.finalDoorLookTargetTmp,
          );
          if (target) {
            this.finalDoorEulerTmp.set(this.pitch, this.yaw, 0, 'YXZ');
            this.finalDoorCamQuatTmp.setFromEuler(this.finalDoorEulerTmp);
            this.finalDoorLookMatTmp.lookAt(this.playerPos, target, _up);
            this.finalDoorLookQuatTmp.setFromRotationMatrix(this.finalDoorLookMatTmp);
            const lockAlpha = 1 - Math.exp(-5.5 * dt);
            this.finalDoorCamQuatTmp.slerp(this.finalDoorLookQuatTmp, lockAlpha);
            this.finalDoorEulerTmp.setFromQuaternion(this.finalDoorCamQuatTmp, 'YXZ');
            this.yaw = this.finalDoorEulerTmp.y;
            this.pitch = THREE.MathUtils.clamp(
              this.finalDoorEulerTmp.x,
              -Math.PI * 0.42,
              Math.PI * 0.42,
            );
          }
        } else {
          this.isFinalDoorViewLocked = false;
        }
      }
      this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');

      const canFocusZoom =
        this.phase === 'playing' &&
        !this.inventorySystem.isOpen &&
        !this.climaxLookBlocked &&
        !this.isFinalDoorViewLocked &&
        !this.endingCameraOverride &&
        !isKitchenSinkPrying &&
        !this.act4PlayerSeated;
      const wantsFocusZoom =
        canFocusZoom &&
        (this.isRightMouseZoomHeld ||
          this.isTouchFocusZoomToggled ||
          isActionKeyPressed(this.keys, this.keybinds, 'focusZoom'));
      if (!canFocusZoom) {
        this.isRightMouseZoomHeld = false;
        this.isTouchFocusZoomToggled = false;
      }
      this.playerController.updateFocusZoomFov(this.camera, wantsFocusZoom, dt, 60, 32);
      if (wantsFocusZoom !== this.isFocusZoomed) {
        this.isFocusZoomed = wantsFocusZoom;
        this.pushHudSnapshot(true);
      }
    }

    this.audio.syncListener(this.camera.position, this.yaw);
    return walkRatio;
  }

  private updateLanternAndShaders(dt: number, elapsed: number, walkRatio: number) {
    const hasLantern = this.inventorySystem.hasItem('brass_lantern');
    const lanternMode = hasLantern ? this.inventorySystem.lanternMode : 0;
    const lanternAssembled = this.inventorySystem.lanternAssembled;
    this.lantern.update(
      dt,
      elapsed,
      lanternMode,
      walkRatio,
      this.settings.headBobEnabled,
      lanternAssembled,
    );

    const targetSlit = lanternAssembled && lanternMode === 1 ? 1.0 : 0.0;
    this.slitBlend = THREE.MathUtils.damp(this.slitBlend, targetSlit, 10, dt);

    // Skip Act 1 Living Room shader updates completely once Living Room zone is disabled
    if (!this.zoneManager.isZoneActive('living_room')) return;

    this.lantern.getBeamWorldPosition(_beamOrigin);
    this.lantern.getBeamWorldDirection(_beamDir);

    // Update Hallway Door Mode 1 Truth-Beam Shader (immediately active in Visit 1)
    const doorUniforms = this.room.hiddenTextMaterial.uniforms;
    doorUniforms.uLightPos.value.copy(_beamOrigin);
    doorUniforms.uLightDir.value.copy(_beamDir);
    doorUniforms.uSlitActive.value = this.slitBlend;

    // Update Room-Wide Dust Particles Shader to glow where lantern passes (skipped when disabled)
    if (GRAPHICS_TIER_PROFILES[this.resolvedQuality].dustEnabled) {
      const dustUniforms = this.room.dustMaterial.uniforms;
      dustUniforms.uLightPos.value.copy(_beamOrigin);
      dustUniforms.uLightDir.value.copy(_beamDir);
      dustUniforms.uCosOuter.value = Math.cos(lanternMode === 1 ? 0.28 : 0.72);
      dustUniforms.uLanternStrength.value =
        this.phase === 'menu' ||
        this.phase === 'calibration' ||
        !this.lantern.group.visible ||
        this.climaxState === 'blackout' ||
        lanternMode === 0
          ? 0.0
          : lanternMode === 1
            ? 1.0
            : 0.75;
    }

    // Detect secret discovery on Hallway Door -> start Directed Blackout & Mirror Climax Sequence
    if (
      !this.doorSecretDiscovered &&
      this.phase === 'playing' &&
      this.slitBlend > 0.65
    ) {
      this.room.hiddenTextMesh.getWorldPosition(_doorCenter);
      _toDoor.subVectors(_doorCenter, _beamOrigin);
      const dist = _toDoor.length();
      if (dist < 5.6) {
        const align = _toDoor.normalize().dot(_beamDir);
        if (align > 0.945) {
          this.doorSecretDiscovered = true;
          this.climaxState = 'pre_beat';
          this.climaxTimer = 0;
          this.doorNarratorAudioDone = false;
          this.doorNarratorFallbackDurationSec = Math.max(
            4.5,
            getVoiceCueDurationSec('narrator_act2_seven_nights'),
          );
          const runId = ++this.doorNarratorRunId;
          void playVoiceCue('narrator_act2_seven_nights', {
            priority: 5,
            postDelayMs: 500,
            onDurationKnown: (durSec) => {
              if (!this.disposed && runId === this.doorNarratorRunId) {
                this.doorNarratorFallbackDurationSec = Math.max(3.5, durSec);
              }
            },
          }).then(() => {
            if (!this.disposed && runId === this.doorNarratorRunId) {
              this.doorNarratorAudioDone = true;
            }
          });
          this.pushHudSnapshot(true);
        }
      }
    }
  }

  private triggerStudyBookCollapse() {
    // Visual 28-book shelf avalanche without procedural book-thud audio;
    // pair with loud 3D HRTF /audio/library_books_fall.mp3 anchored on the bookshelves with smooth fade-out.
    this.study.triggerBookCollapse();
    if (!this.heartConditionMode) {
      soundManager.playLibraryBooksCollapse(this.study.bookshelfAudioAnchor, {
        peakVolume: 0.9,
        fadeOutSec: 1.5,
      });
      this.collapseShakeTimer = 0.72;
      this.stressLevel = Math.min(98, Math.max(84, this.stressLevel + 32));
    }
    // Milestone 5: Library Books Fall -> pre-stage return Hallway behind Study door
    this.stageMilestoneLibraryBooksFall();
    this.triggerCheckpointSave(
      2,
      'act2_hollow_book_done',
      'پرده ۲ — کلید آشپزخانه و کتاب مورس',
      'Act 2 — Kitchen Key & Crimson Morse Book',
    );
    this.pushHudSnapshot(true);
  }

  private triggerStudyDoorClose(): boolean {
    if (!this.room.isStudyDoorOpen()) return false;
    const closed = this.room.closeStudyDoor(true, false);
    if (!closed) return false;
    this.studyDoorAutoClosed = true;
    if (!this.heartConditionMode) {
      this.slamShakeTimer = 0.22;
      this.stressLevel = Math.min(96, this.stressLevel + 10);
      // Use existing heavy wooden door-closing spatial SFX at the Study entrance door
      this.audio.playDoorSlamLock(-1.18, 1.55, -9.0);
    } else {
      this.audio.playDialClick();
    }
    this.resolveCollisions(this.playerPos);
    this.pushHudSnapshot(true);
    return true;
  }

  private triggerStudyPermanentSlamLock() {
    if (this.studyPermanentlyLocked) return;
    this.studyPermanentlyLocked = true;
    this.inStudy = false;
    this.audio.stopStudyAmbient(true, 1.2);
    const wasOpen = this.room.closeStudyDoor(true, true);
    if (!this.heartConditionMode) {
      this.slamShakeTimer = 0.24;
      this.stressLevel = Math.min(96, this.stressLevel + 10);
      // Use existing heavy wooden door-closing spatial SFX at the Study entrance door
      this.audio.playDoorSlamLock(-1.18, 1.55, -9.0);
    } else {
      this.audio.playDialClick();
    }
    this.resolveCollisions(this.playerPos);
    if (!wasOpen) {
      this.zoneManager.disposeZone('study', { keepLightsParked: true, batchSize: 5 });
    }
    // Milestone 8: Library Door Closes -> pre-stage Room 1 behind door + decode CCTV video ready for TV
    this.stageMilestoneRoom1NonEuclideanLoop();
    this.pushHudSnapshot(true);
  }

  private triggerHallwayDoorSlam() {
    if (this.hallwaySlamTriggered) return;
    this.hallwaySlamTriggered = true;
    this.doorWideOpen = false;
    this.room.slamExitDoor();
    if (!this.heartConditionMode) {
      this.slamShakeTimer = 0.25;
      this.stressLevel = Math.min(96, this.stressLevel + 15);
      this.audio.playDoorSlamLock(0, 1.6, -6.0);
    } else {
      this.audio.playDialClick();
    }
    // Ensure exitDoorBlocker keeps player safely on the hallway side (-Z) while the door slams shut
    this.resolveCollisions(this.playerPos);
    this.triggerCheckpointSave(
      2,
      'act2_hallway_entered',
      'پرده ۲ — راهرو و کتابخانه',
      'Act 2 — The Hallway & Study',
    );
    this.pushHudSnapshot(true);
  }

  private updateTvProximityTrigger() {
    if (
      !this.zoneManager.isZoneActive('living_room') ||
      this.phase !== 'playing' ||
      !this.tvArmed ||
      this.tvTriggered
    ) {
      return;
    }
    const tv = this.room.tvPosition;
    const horizDist = Math.hypot(this.playerPos.x - tv.x, this.playerPos.z - tv.z);
    if (horizDist <= 2.2) {
      this.triggerTVOn();
    }
  }

  private updateMirrorClimaxSequence(dt: number, elapsed: number) {
    if (
      !this.zoneManager.isZoneActive('living_room') ||
      this.climaxState === 'idle' ||
      this.climaxState === 'done'
    ) {
      return;
    }
    if (this.phase !== 'playing') return;

    this.climaxTimer += dt;

    // 1. Wait until Narrator finishes reading the door-writing dialogue (+ 0.5s natural beat)
    // before snapping to blackout & dropping the mirror cloth. Fallback safety timeout matches
    // the exact audio duration (+ safety buffer) so muted/blocked audio can never soft-lock.
    if (this.climaxState === 'pre_beat') {
      const fallbackLimitSec = Math.max(4.5, this.doorNarratorFallbackDurationSec + 3.5);
      if (this.doorNarratorAudioDone || this.climaxTimer >= fallbackLimitSec) {
        this.climaxState = 'blackout';
        this.blackoutStage = 'waiting_gaze';
        this.climaxTimer = 0;
        this.blackoutTotalTimer = 0;
        this.climaxClothDropped = false;

        // Permanently hide the door text + snap room lights, lantern flame, moonlight & curtains pitch black
        // Camera and player movement remain 100% FREE!
        this.room.hideHiddenDoorText();
        this.hemiLight.intensity = 0;
        this.scene.environmentIntensity = 0;
        this.room.setRoomBlackout(true);
        this.room.setCurtainsClosed(true);
        this.lantern.setBlackout(true);
        if (!this.heartConditionMode) {
          this.audio.playBlackoutSnap();
        }
      }
      return;
    }

    if (this.climaxState === 'blackout') {
      this.blackoutTotalTimer += dt;

      if (this.blackoutStage === 'waiting_gaze' || this.blackoutStage === 'mirror_stare') {
        // Illuminate ONLY the Covered Mirror with soft eerie cold light and drop the cloth
        const flicker = this.heartConditionMode ? 1.0 : 0.9 + Math.sin(elapsed * 22) * 0.1;
        const ramp = Math.min(1, this.blackoutTotalTimer / 0.45);
        this.room.setMirrorSpotIntensity(14.5 * ramp * flicker);

        if (!this.climaxClothDropped && this.blackoutTotalTimer >= 0.25) {
          this.climaxClothDropped = true;
          this.room.setMirrorClothDropped(true);
        }

        // Reveal the real 3D Old Man (exact bedroom character model) standing inside the mirror
        const revealAlpha = Math.min(1, Math.max(0, (this.blackoutTotalTimer - 0.35) / 0.3));
        this.room.setMirrorVultureOpacity(revealAlpha * 0.98);
        if (revealAlpha > 0.01) {
          this.oldManRig.setMirrorReveal(this.room.mirrorCharacterMount, true, dt);
        }

        if (this.blackoutStage === 'waiting_gaze') {
          // Check if player naturally turned to look toward the mirror (or safety timeout at 5.2s)
          this.camera.getWorldDirection(_beamDir);
          _toDoor.subVectors(this.room.mirrorFocusPos, this.camera.position).normalize();
          const lookingAtMirror = _beamDir.dot(_toDoor) > 0.72;
          if ((lookingAtMirror && this.blackoutTotalTimer >= 0.65) || this.blackoutTotalTimer >= 5.2) {
            this.blackoutStage = 'mirror_stare';
            this.climaxTimer = 0;
          }
          return;
        }

        // Hold the Old Man staring back inside the mirror for 1.2 seconds
        if (this.blackoutStage === 'mirror_stare' && this.climaxTimer >= 1.2) {
          this.room.setMirrorVultureOpacity(0);
          this.room.setMirrorSpotIntensity(0);
          this.stageMilestoneMirrorJumpscare();

          if (this.heartConditionMode) {
            this.oldManRig.setMirrorReveal(null, false, 0);
            this.completeMirrorClimaxTransition();
            return;
          }

          this.blackoutStage = 'jumpscare';
          this.climaxTimer = 0;
          // Lunge the exact 3D Old Man straight into the player's face for 0.5 seconds
          this.oldManRig.setActive(true);
          this.audio.playMirrorJumpscare();
          this.stressLevel = 92;
          this.pushHudSnapshot(true);
        }
        return;
      }

      if (this.blackoutStage === 'jumpscare') {
        if (!this.heartConditionMode) {
          this.oldManRig.update(this.climaxTimer, dt);
        }
        if (this.climaxTimer >= 0.5) {
          this.completeMirrorClimaxTransition();
        }
      }
    }
  }

  private completeMirrorClimaxTransition() {
    this.climaxState = 'done';
    this.oldManRig.setActive(false);
    this.room.setMirrorSpotIntensity(0);
    this.room.setMirrorVultureOpacity(0);
    this.room.setRoomBlackout(false);
    this.room.setCurtainsClosed(false);
    this.scene.environmentIntensity = 0.04;
    this.applyBrightnessCalibration(this.settings.brightnessCalibration);
    this.lantern.setBlackout(false);

    this.doorUnlocked = true;
    this.room.setDoorAjar(true);
    this.zoneManager.setZoneActive('hallway', true);
    this.room.setHallwayVisible(true);
    const ajarDoorMesh = getLivingRoomHallwayDoorMesh(this.room.livingRoomGroup);
    if (ajarDoorMesh) {
      soundManager.playDoorOpen(ajarDoorMesh);
    }
    void playVoiceCue('mom_act2_mirror_shatter', {
      queue: !this.doorNarratorAudioDone,
    });
    this.triggerCheckpointSave(
      1,
      'act1_mirror_climax_done',
      'پرده ۱ — گشوده شدن درِ راهرو',
      'Act 1 — Hallway Door Unlocked',
    );
    this.pushHudSnapshot(true);
  }

  // --- Part 2 Predictive Streaming: 360° Inspectables & Act 1 / Act 2 Story Milestone Hooks ---

  private prestageInspectItems(
    _jobPrefix: string,
    itemIds: readonly Inspect3DItemId[],
    tag: string,
    priority: StagingPriority = 'normal',
  ) {
    if (this.disposed || !this.inspectStage) return;
    for (let i = 0; i < itemIds.length; i++) {
      const itemId = itemIds[i];
      if (this.prestagedInspectItems.has(itemId)) continue;

      if (!this.isSoftwareGl) {
        this.predictiveStager.enqueueInspectPropWarmup(
          itemId,
          () => {
            if (this.disposed || this.prestagedInspectItems.has(itemId)) return null;
            this.prestagedInspectItems.add(itemId);
            return this.inspectStage.prebuildItem(itemId);
          },
          this.renderer,
          this.camera,
          this.scene,
          {
            tag,
            priority,
            texturesPerFrame: 2,
            meshesPerFrame: 0,
            compileShadersAsync: true,
            includeHidden: true,
          },
        );
      } else {
        this.predictiveStager.enqueue({
          id: `inspect_prebuild:${itemId}`,
          tag,
          priority,
          run: () => {
            if (this.disposed || this.prestagedInspectItems.has(itemId)) return true;
            this.prestagedInspectItems.add(itemId);
            this.inspectStage.prebuildItem(itemId);
            return true;
          },
        });
      }
    }
  }

  private stageLibraryBulbExplosionWarmup() {
    if (
      this.prestagedMilestones.has('m3_bulb_explosion_gpu_compiled') ||
      this.disposed ||
      this.studyDisposed ||
      this.studyBulb2Exploded
    ) {
      return;
    }
    this.prestagedMilestones.add('m3_bulb_explosion_gpu_compiled');

    soundManager.preload(['bulb_shatter']);
    if (!this.isSoftwareGl && this.study?.studyGroup) {
      // Force hidden GPU shader & texture compilation (visible = true, frustumCulled = false, then restored)
      // on all shattered glass shards, broken collar stubs, and spark/impact particles before the bulb bursts.
      this.predictiveStager.enqueueHiddenCompileWarmup(
        'm3_study_bulb_shards_gpu',
        this.study.studyGroup,
        this.renderer,
        this.camera,
        this.scene,
        {
          tag: 'study',
          priority: 'high',
          texturesPerFrame: 3,
          meshesPerFrame: 2,
          includeHidden: true,
          filter: (obj) =>
            obj === this.study.studyGroup ||
            !obj.visible ||
            obj instanceof THREE.Points ||
            obj instanceof THREE.Sprite,
        },
      );
    }
  }

  private stageMilestoneLanternCrafted() {
    if (this.prestagedMilestones.has('m1_lantern_crafted') || this.disposed) return;
    this.prestagedMilestones.add('m1_lantern_crafted');

    soundManager.preload(['mirror_jumpscare']);
    this.audio.prewarmAudioBuffers(['/audio/hallway_ambient.mp3']);
    if (!this.isSoftwareGl) {
      // Stream remaining hidden textures (mirror reflection / Old Man rig) in small slices
      if (this.oldManRig?.group) {
        this.predictiveStager.enqueueHiddenCompileWarmup(
          'm1_mirror_oldman_rig',
          this.oldManRig.group,
          this.renderer,
          this.camera,
          this.scene,
          {
            tag: 'living_room',
            priority: 'high',
            texturesPerFrame: 2,
            meshesPerFrame: 0,
            includeHidden: true,
          },
        );
      }
      if (this.room?.livingRoomGroup) {
        this.predictiveStager.enqueueHiddenCompileWarmup(
          'm1_mirror_hidden_curtain_reveal',
          this.room.livingRoomGroup,
          this.renderer,
          this.camera,
          this.scene,
          {
            tag: 'living_room',
            priority: 'high',
            texturesPerFrame: 2,
            meshesPerFrame: 0,
            includeHidden: true,
            filter: (obj) => obj === this.room.livingRoomGroup || !obj.visible,
          },
        );
      }
      this.zoneManager.prestageZone(
        'hallway',
        this.predictiveStager,
        this.renderer,
        this.camera,
        this.scene,
        {
          priority: 'low',
          texturesPerFrame: 2,
          meshesPerFrame: 0,
        },
      );
    }
  }

  private stageMilestoneMirrorJumpscare() {
    if (this.prestagedMilestones.has('m2_mirror_jumpscare') || this.disposed) return;
    this.prestagedMilestones.add('m2_mirror_jumpscare');

    soundManager.preload(['bulb_shatter', 'library_books_fall']);
    this.audio.prewarmAudioBuffers(['/audio/study_ambient.mp3']);
    if (!this.isSoftwareGl) {
      this.zoneManager.prestageZone(
        'hallway',
        this.predictiveStager,
        this.renderer,
        this.camera,
        this.scene,
        {
          priority: 'high',
          texturesPerFrame: 2,
          meshesPerFrame: 0,
        },
      );
      this.zoneManager.prestageZone(
        'study',
        this.predictiveStager,
        this.renderer,
        this.camera,
        this.scene,
        {
          priority: 'low',
          texturesPerFrame: 2,
          meshesPerFrame: 0,
        },
      );
    }
    // Pre-build & GPU-compile Library 360° inspectables (crumpled desk note, crimson book, kitchen key, cassette tape)
    this.prestageInspectItems(
      'study_room2',
      ['study_doctor_note', 'crimson_morse_book', 'rusty_kitchen_key', 'morse_cassette_tape'],
      'study',
      'normal',
    );
  }

  private stageMilestoneEnterLibrary() {
    if (this.prestagedMilestones.has('m3_enter_library') || this.disposed || this.studyDisposed) {
      return;
    }
    this.prestagedMilestones.add('m3_enter_library');

    this.prestageInspectItems(
      'study_room2',
      ['study_doctor_note', 'crimson_morse_book', 'rusty_kitchen_key', 'morse_cassette_tape'],
      'study',
      'high',
    );
    if (!this.isSoftwareGl && this.jigsawStage?.root) {
      this.predictiveStager.enqueueHiddenCompileWarmup(
        'm3_study_jigsaw_stage',
        this.jigsawStage.root,
        this.renderer,
        this.camera,
        this.scene,
        { tag: 'study', priority: 'low', texturesPerFrame: 2, meshesPerFrame: 1, includeHidden: true },
      );
    }
    // Begin pre-staging exploding bulb glass shards, broken collar, and sparks upon entering Library
    this.stageLibraryBulbExplosionWarmup();
  }

  private stageMilestoneLateLibraryPuzzle() {
    if (
      this.prestagedMilestones.has('m4_late_library_puzzle') ||
      this.disposed ||
      this.studyDisposed
    ) {
      return;
    }
    this.prestagedMilestones.add('m4_late_library_puzzle');

    if (!this.isSoftwareGl && this.study?.studyGroup) {
      // Pre-stage falling upper-shelf books, loose paper sheets, and billowing collapse dust meshes
      this.zoneManager.prestageSubtree(
        'm4_study_falling_books_papers',
        this.study.studyGroup,
        this.predictiveStager,
        this.renderer,
        this.camera,
        this.scene,
        {
          tag: 'study',
          priority: 'normal',
          texturesPerFrame: 2,
          meshesPerFrame: 3,
          includeHidden: true,
        },
      );
    }
  }

  private stageMilestoneLibraryBooksFall() {
    if (this.prestagedMilestones.has('m5_library_books_fall') || this.disposed) return;
    this.prestagedMilestones.add('m5_library_books_fall');

    if (!this.isSoftwareGl) {
      this.zoneManager.prestageZone(
        'hallway',
        this.predictiveStager,
        this.renderer,
        this.camera,
        this.scene,
        {
          priority: 'normal',
          texturesPerFrame: 2,
          meshesPerFrame: 0,
        },
      );
    }
  }

  private stageMilestoneEnterReturnHallway() {
    if (this.prestagedMilestones.has('m6_enter_return_hallway') || this.disposed) return;
    this.prestagedMilestones.add('m6_enter_return_hallway');

    soundManager.preload([
      'water_drip',
      'kitchen_clock',
      'fridge_hum',
      'key_pry_pipe',
      'cabinet_slam',
      'floorboard_open',
      'morse_0930',
    ]);
    if (!this.isSoftwareGl) {
      // Pre-stage Kitchen behind closed door including the Grandfather Clock puzzle inspect model
      // (procedural dial canvas texture, hands, pendulum, hidden lower crowbar) & cabinets
      this.zoneManager.prestageZone(
        'kitchen',
        this.predictiveStager,
        this.renderer,
        this.camera,
        this.scene,
        {
          priority: 'normal',
          texturesPerFrame: 2,
          meshesPerFrame: 2,
          includeHidden: true,
        },
      );
    }
    // Pre-build & GPU-compile Kitchen 360° inspectables (notes, crowbar, brass stairwell key)
    this.prestageInspectItems(
      'kitchen',
      [
        'kitchen_counter_note',
        'kitchen_morse_chart',
        'morse_code_guide',
        'iron_crowbar',
        'brass_stairwell_key',
      ],
      'kitchen',
      'normal',
    );
  }

  private stageMilestoneEnterKitchen() {
    if (this.prestagedMilestones.has('m7_enter_kitchen') || this.disposed) return;
    this.prestagedMilestones.add('m7_enter_kitchen');

    // Pre-warm clock jumpscare bell, cabinet slam & Living Room return TV static into memory/decoder
    this.audio.prewarmAudioBuffers(['/audio/tv_static.mp3']);
    soundManager.registerSound('clock_bell_jumpscare', {
      url: '/audio/clock_bell.mp3',
      profile: 'heavy_knock',
      volumeScale: 0.9,
    });
    soundManager.preload([
      'clock_bell_jumpscare',
      'key_pry_pipe',
      'cabinet_slam',
      'floorboard_open',
      'door_slam',
      'morse_0930',
    ]);
    this.prestageInspectItems(
      'kitchen',
      [
        'kitchen_counter_note',
        'kitchen_morse_chart',
        'morse_code_guide',
        'iron_crowbar',
        'brass_stairwell_key',
      ],
      'kitchen',
      'high',
    );

    if (!this.isSoftwareGl) {
      // Pre-stage rapid open/close animations & shader/matrix states for kitchen cabinets and doors
      if (this.kitchen?.kitchenGroup) {
        this.zoneManager.prestageSubtree(
          'm7_kitchen_cabinets_doors',
          this.kitchen.kitchenGroup,
          this.predictiveStager,
          this.renderer,
          this.camera,
          this.scene,
          {
            tag: 'kitchen',
            priority: 'normal',
            texturesPerFrame: 2,
            meshesPerFrame: 3,
            includeHidden: true,
          },
        );
      }
      if (this.room?.hallwayGroup) {
        this.zoneManager.prestageSubtree(
          'm7_hallway_library_doors_rig',
          this.room.hallwayGroup,
          this.predictiveStager,
          this.renderer,
          this.camera,
          this.scene,
          {
            tag: 'hallway',
            priority: 'low',
            texturesPerFrame: 2,
            meshesPerFrame: 2,
            includeHidden: false,
          },
        );
      }
    }
  }

  private stageMilestoneRoom1NonEuclideanLoop() {
    if (this.prestagedMilestones.has('m8_room1_loop_cctv') || this.disposed) return;
    this.prestagedMilestones.add('m8_room1_loop_cctv');

    this.audio.prewarmAudioBuffers(['/audio/tv_static.mp3']);
    soundManager.preload([
      'tv_static',
      'fireplace_crackle',
      'door_open_1',
      'door_open_2',
      'stone_dial_grind',
      'puzzle_solved',
    ]);

    // 0. Stream the 4-Painting Rotation Puzzle textures smoothly before the player returns
    if (!this.isSoftwareGl && this.canvasPuzzle) {
      this.zoneManager.prestageSubtree(
        'm8_canvas_rotation_puzzle_warmup',
        this.canvasPuzzle.rootGroup,
        this.predictiveStager,
        this.renderer,
        this.camera,
        this.scene,
        {
          tag: 'living_room',
          priority: 'normal',
          texturesPerFrame: 1,
          meshesPerFrame: 0,
          includeHidden: true,
        },
      );
    }

    // 1. Pre-stage Old Man rig textures cleanly without redundant whole-room re-compiles
    if (!this.isSoftwareGl && this.oldManRig?.group) {
      this.zoneManager.prestageSubtree(
        'm8_tv_face_jumpscare_oldman',
        this.oldManRig.group,
        this.predictiveStager,
        this.renderer,
        this.camera,
        this.scene,
        {
          tag: 'living_room',
          priority: 'high',
          texturesPerFrame: 2,
          meshesPerFrame: 0,
          includeHidden: true,
        },
      );
    }

    // 2. Warm the single Living Room CCTV <video> + VideoTexture safely before portal opens
    this.predictiveStager.enqueue({
      id: 'm8_cctv_video_decode_warmup',
      tag: 'living_room',
      priority: 'high',
      run: () => {
        if (this.disposed) return true;
        warmUpLivingRoomCctvVideo(this.room?.livingRoomGroup, this.renderer);
        return true;
      },
    });
  }

  // --- Part 3 Predictive Streaming: Act 3, Act 4 & Ending Story Milestone Hooks ---

  private stageMilestoneCctvEnded() {
    if (this.prestagedMilestones.has('m9_cctv_ended') || this.disposed) return;
    this.prestagedMilestones.add('m9_cctv_ended');

    soundManager.preload(['door_open_1', 'door_open_2', 'footstep_wood_normal']);

    if (!this.isSoftwareGl) {
      this.zoneManager.prestageZone(
        'hallway',
        this.predictiveStager,
        this.renderer,
        this.camera,
        this.scene,
        {
          priority: 'high',
          texturesPerFrame: 2,
          meshesPerFrame: 0,
        },
      );
      this.zoneManager.prestageZone(
        'stairwell',
        this.predictiveStager,
        this.renderer,
        this.camera,
        this.scene,
        {
          priority: 'normal',
          texturesPerFrame: 2,
          meshesPerFrame: 0,
        },
      );
    }
  }

  private stageMilestoneEnterHallwayTowardStairs() {
    if (this.prestagedMilestones.has('m10_hallway_toward_stairs') || this.disposed) return;
    this.prestagedMilestones.add('m10_hallway_toward_stairs');

    soundManager.preload(['oldman_window_rain']);

    if (!this.isSoftwareGl) {
      if (!this.zoneManager.isZoneActive('stairwell')) {
        this.zoneManager.prestageZone(
          'stairwell',
          this.predictiveStager,
          this.renderer,
          this.camera,
          this.scene,
          {
            priority: 'high',
            texturesPerFrame: 2,
            meshesPerFrame: 0,
          },
        );
      }
      // Pre-stage Old Man's upstairs bedroom at HIGH priority while climbing the stairs (parking
      // its shadowless lights at intensity 0 and compiling every bedroom mesh & procedural texture
      // before opening the door; excludes hidden Act 4 NPCs until Milestone 5).
      this.zoneManager.prestageZone(
        'bedroom',
        this.predictiveStager,
        this.renderer,
        this.camera,
        this.scene,
        {
          priority: 'high',
          texturesPerFrame: 3,
          meshesPerFrame: 2,
          includeHidden: false,
          parkLightsForWarmup: true,
        },
      );
    }
    // Pre-build & GPU-compile Old Man's Room 360° inspectables (golden pocket watch & old eyeglasses)
    this.prestageInspectItems(
      'bedroom',
      ['golden_pocket_watch', 'old_eyeglasses'],
      'bedroom',
      'normal',
    );
  }

  private stageMilestoneChessWonJumpscare() {
    if (this.prestagedMilestones.has('m11_chess_won_jumpscare') || this.disposed) return;
    this.prestagedMilestones.add('m11_chess_won_jumpscare');

    soundManager.preload(['jumpscare_impact', 'after_old_man_death']);
    // Guarantee golden pocket watch & old monocle/eyeglasses 360° inspectables are GPU-warmed
    this.prestageInspectItems(
      'bedroom',
      ['golden_pocket_watch', 'old_eyeglasses'],
      'bedroom',
      'high',
    );

    if (!this.isSoftwareGl) {
      const climaxInternals = this.oldManClimax as unknown as {
        jumpscareRigGroup?: THREE.Group;
        remainsGroup?: THREE.Group;
      };
      if (climaxInternals?.jumpscareRigGroup instanceof THREE.Object3D) {
        this.zoneManager.prestageSubtree(
          'm11_post_chess_oldman_jumpscare',
          climaxInternals.jumpscareRigGroup,
          this.predictiveStager,
          this.renderer,
          this.camera,
          this.scene,
          {
            tag: 'bedroom',
            priority: 'high',
            texturesPerFrame: 2,
            meshesPerFrame: 3,
            includeHidden: true,
          },
        );
      }
      if (climaxInternals?.remainsGroup instanceof THREE.Object3D) {
        this.zoneManager.prestageSubtree(
          'm11_post_chess_bed_remains',
          climaxInternals.remainsGroup,
          this.predictiveStager,
          this.renderer,
          this.camera,
          this.scene,
          {
            tag: 'bedroom',
            priority: 'normal',
            texturesPerFrame: 2,
            meshesPerFrame: 2,
            includeHidden: true,
          },
        );
      }
      if (this.oldManRig?.group) {
        this.zoneManager.prestageSubtree(
          'm11_fallback_oldman_rig',
          this.oldManRig.group,
          this.predictiveStager,
          this.renderer,
          this.camera,
          this.scene,
          {
            tag: 'bedroom',
            priority: 'low',
            texturesPerFrame: 2,
            meshesPerFrame: 2,
            includeHidden: true,
          },
        );
      }
    }
  }

  private stageMilestoneFloorboardSolved() {
    if (this.prestagedMilestones.has('m12_floorboard_solved_hallway') || this.disposed) return;
    this.prestagedMilestones.add('m12_floorboard_solved_hallway');

    soundManager.preload([
      'door_open_1',
      'door_open_2',
      'door_close',
      'after_old_man_death',
      'mental_attack',
    ]);

    if (!this.postBedroomHallwayMounted) {
      this.mountPostBedroomHallway();
    }

    if (!this.isSoftwareGl && this.postBedroomHallway) {
      this.zoneManager.prestageZone(
        'post_bedroom_hallway',
        this.predictiveStager,
        this.renderer,
        this.camera,
        this.scene,
        {
          priority: 'high',
          texturesPerFrame: 2,
          meshesPerFrame: 0,
          compileShadersAsync: true,
          includeHidden: true,
        },
      );
    }
  }

  private stageMilestoneFrontDoorKnockOrHallway() {
    if (this.prestagedMilestones.has('m13_act4_visitors_stage') || this.disposed) return;
    this.prestagedMilestones.add('m13_act4_visitors_stage');

    soundManager.preload(['mental_attack']);

    this.oldManRoom?.act4Interrogation?.prestageVisitors(
      this.predictiveStager,
      this.zoneManager,
      this.renderer,
      this.camera,
      this.scene,
      this.isSoftwareGl,
    );
  }

  private initGradualHallwayCollapse() {
    this.hallwayCollapseAppliedShiftX = 0;
    this.hallwayCollapseBedroomDoorOpened = false;
    this.hallwayCollapseSpanGroup = null;
    this.hallwayCollapseMidPropsGroup = null;
    this.hallwayCollapseEastGroup = null;

    const hallway = this.postBedroomHallway;
    if (!hallway) return;

    const spanObj = hallway.hallwayGroup.getObjectByName('post_hallway_span');
    const midObj = hallway.hallwayGroup.getObjectByName('post_hallway_mid_props');
    const eastObj = hallway.hallwayGroup.getObjectByName('post_hallway_east');
    if (spanObj instanceof THREE.Group) this.hallwayCollapseSpanGroup = spanObj;
    if (midObj instanceof THREE.Group) this.hallwayCollapseMidPropsGroup = midObj;
    if (eastObj instanceof THREE.Group) this.hallwayCollapseEastGroup = eastObj;
  }

  private stepGradualHallwayCollapse(speechProgress: number) {
    const hallway = this.postBedroomHallway;
    if (!hallway || !this.hallwayCollapseSpanGroup || !this.hallwayCollapseEastGroup) return;

    const START_X = -1.05;
    const FULL_LENGTH = 20.0;
    const TOTAL_SHIFT_X = -15.8; // COLLAPSED_END_X (3.15) - END_X (18.95)

    // Smoothly contract the corridor behind the player from 6% to 96% of the welcome speech
    const norm = THREE.MathUtils.clamp((speechProgress - 0.06) / 0.9, 0, 1);
    const eased = norm * norm * (3 - 2 * norm);
    const targetShiftX = TOTAL_SHIFT_X * eased;
    const deltaShiftX = targetShiftX - this.hallwayCollapseAppliedShiftX;

    if (Math.abs(deltaShiftX) > 1e-5) {
      this.hallwayCollapseAppliedShiftX = targetShiftX;
      const currentLength = FULL_LENGTH + targetShiftX;
      const currentEndX = START_X + currentLength;

      this.hallwayCollapseSpanGroup.scale.x = Math.max(4.2 / FULL_LENGTH, currentLength / FULL_LENGTH);
      this.hallwayCollapseEastGroup.position.x = targetShiftX;

      // Keep player, camera, Mother, and Officer locked seamlessly to the doorway porch
      if (this.playerPos.x > -0.95) {
        const nextPlayerX = Math.max(-0.68, this.playerPos.x + deltaShiftX);
        const appliedPlayerDelta = nextPlayerX - this.playerPos.x;
        this.playerPos.x = nextPlayerX;
        this.camera.position.x += appliedPlayerDelta;
      }
      this.oldManRoom?.act4Interrogation?.shiftVisitorsX(deltaShiftX);

      // Keep hallway wall & east-end colliders synchronized smoothly as corridor shortens
      const cols = hallway.colliders;
      if (cols.length >= 3) {
        cols[0].maxX = currentEndX + 0.2;
        cols[1].maxX = currentEndX + 0.2;
        cols[2].minX = currentEndX - 0.14;
        cols[2].maxX = currentEndX + 0.25;
      }

      // Hide swept visual props & zero swept light intensities (preserving light.visible=true so shaders never recompile)
      hallway.stepCollapse(currentEndX, eased);
    }

    // Ensure the bedroom exit door is open silently while the corridor contracts toward the room
    if (!this.hallwayCollapseBedroomDoorOpened && speechProgress >= 0.45) {
      this.hallwayCollapseBedroomDoorOpened = true;
      hallway.setBedroomDoorOpen(true, true);
    }
  }

  private stageMilestoneMotherMirrorCue() {
    if (this.prestagedMilestones.has('m15_mother_mirror_cue') || this.disposed) return;
    this.prestagedMilestones.add('m15_mother_mirror_cue');

    soundManager.preload(['ending_theme', 'credits_theme', 'ending2_theme', 'door_slam']);

    // Pre-stage cracked mirror monocle reflection + Ending 1 morning sunlight rig + Ending 2 seated Old Man
    this.oldManRoom?.act4Interrogation?.prestageEndingStates(
      this.predictiveStager,
      this.zoneManager,
      this.renderer,
      this.camera,
      this.scene,
      this.isSoftwareGl,
    );

    // Pre-stage Ending 1 floorboard trapdoor planks & cavity meshes so trapdoor burst-open has zero hitch
    if (!this.isSoftwareGl) {
      const trapdoor = this.oldManRoom?.trapdoorController;
      if (trapdoor?.cavityAnchor) {
        this.zoneManager.prestageSubtree(
          'm15_ending1_trapdoor_cavity',
          trapdoor.cavityAnchor,
          this.predictiveStager,
          this.renderer,
          this.camera,
          this.scene,
          {
            tag: 'bedroom',
            priority: 'normal',
            texturesPerFrame: 2,
            meshesPerFrame: 2,
            includeHidden: true,
          },
        );
      }
      const planks = this.oldManRoom?.carvedFloorboards;
      if (planks && planks.length > 0) {
        this.predictiveStager.enqueueChunkedList(
          'm15_ending1_floorboard_planks_warm',
          planks,
          (plank) => {
            plank.updateMatrixWorld(true);
          },
          { tag: 'bedroom', priority: 'normal', maxItemsPerFrame: 2 },
        );
      }
    }
  }

  private checkSmellZones() {
    if (!this.zoneManager.isZoneActive('living_room') || this.phase !== 'playing') return;
    const zones = this.room.smellZones;
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      if (z.fired) continue;
      if (this.playerPos.distanceTo(z.position) <= z.radius) {
        z.fired = true;
        const copy = COPY[this.settings.language];
        this.audio.showSubtitle(copy.narratorSpeaker, copy.smellReactions[z.id], 5800);
        break;
      }
    }
  }

  private updateStress(dt: number) {
    if (this.endingSilenceActive || this.phase === 'ending') {
      this.stressLevel = 0;
      return;
    }
    if (this.phase !== 'playing') return;
    if (
      !this.heartConditionMode &&
      this.climaxState === 'blackout' &&
      this.blackoutStage === 'jumpscare'
    ) {
      this.stressLevel = Math.max(this.stressLevel, 92);
      return;
    }

    const postOldManConcluded =
      (this.oldManClimax?.isAwakened() ?? false) ||
      this.floorboardBurialCompleted ||
      this.previousZonesUnloaded ||
      (this.oldManRoom?.act4Interrogation?.getStage() ?? 'inactive') !== 'inactive';

    if (postOldManConcluded) {
      this.stressLevel = Math.max(6, this.stressLevel - dt * 14);
    } else {
      const lanternMode = this.inventorySystem.lanternMode;
      if (lanternMode === 2) {
        this.stressLevel = Math.min(92, this.stressLevel + dt * 2.1);
      } else if (lanternMode === 1) {
        this.stressLevel = Math.max(12, this.stressLevel - dt * 1.4);
      } else {
        this.stressLevel = Math.max(6, this.stressLevel - dt * 4.2);
      }
    }

    if (this.act4HeartbeatIntensity > 0) {
      const minAct4Stress = 36 + this.act4HeartbeatIntensity * 62;
      this.stressLevel = Math.max(this.stressLevel, minAct4Stress);
    }
  }

  private updatePropRaycast(nowMs: number) {
    if (this.phase !== 'playing') {
      this.lastHoverPhase = this.phase;
      this.lastHoverUpdateMs = 0;
      const hadAnyHover =
        this.interactionSystem.hoveredProp !== null ||
        Boolean(this.chessPuzzle?.isHovered()) ||
        this.oldManClimax?.getHoveredItem() != null ||
        this.postBedroomHallway?.getHoveredId() != null ||
        this.hoveredDroppedItem !== null ||
        Boolean(this.floorboardPuzzle?.isHovered()) ||
        this.act4PlayerChairHovered ||
        Boolean(this.oldManRoom?.act4Interrogation?.isMirrorHovered()) ||
        Boolean(this.canvasPuzzle?.isHovered());
      if (!hadAnyHover) return;

      this.hoverPromptCtx.phase = this.phase;
      const changed = this.interactionSystem.updateRaycast(
        nowMs,
        this.camera,
        this.allInteractables,
        this.hoverPromptCtx,
      );
      const chessHoverChanged = this.chessPuzzle?.updateHover(this.camera, false, false) ?? false;
      const climaxHoverChanged = this.oldManClimax?.updateHover(this.camera, false, false) ?? false;
      const postHallwayHoverChanged = this.postBedroomHallway?.updateHover(this.camera, false) ?? false;
      const droppedHoverChanged = this.updateDroppedItemHover(false);
      const floorboardHoverChanged = this.floorboardPuzzle?.updateHover(this.camera, false, false) ?? false;
      const prevAct4ChairHovered = this.act4PlayerChairHovered;
      this.act4PlayerChairHovered = false;
      const mirrorHoverChanged =
        this.oldManRoom?.act4Interrogation?.updateMirrorHover(this.camera, false, false) ?? false;
      const canvasHoverChanged = this.canvasPuzzle?.updateHover(this.camera, false, false) ?? false;

      if (
        changed ||
        chessHoverChanged ||
        climaxHoverChanged ||
        postHallwayHoverChanged ||
        droppedHoverChanged ||
        floorboardHoverChanged ||
        prevAct4ChairHovered ||
        mirrorHoverChanged ||
        canvasHoverChanged
      ) {
        this.pushHudSnapshot(true);
      }
      return;
    }

    const invOpen = this.inventorySystem.isOpen;
    if (
      this.lastHoverPhase === 'playing' &&
      this.lastHoverInvOpen === invOpen &&
      nowMs - this.lastHoverUpdateMs < 58
    ) {
      return;
    }
    this.lastHoverPhase = 'playing';
    this.lastHoverInvOpen = invOpen;
    this.lastHoverUpdateMs = nowMs;

    const ctx = this.hoverPromptCtx;
    ctx.phase = this.phase;
    ctx.isBlackout = this.climaxState === 'blackout';
    ctx.language = this.settings.language;
    ctx.canAssembleLantern = this.inventorySystem.canAssembleLantern();
    ctx.doorUnlocked = this.doorUnlocked;
    ctx.doorWideOpen = this.doorWideOpen;
    ctx.hallwaySlamTriggered = this.hallwaySlamTriggered;
    ctx.archiveLedgerCollected = this.archiveLedgerCollected;
    ctx.studyPermanentlyLocked = this.studyPermanentlyLocked;
    ctx.isStudyDoorOpen = this.previousZonesUnloaded ? false : this.room.isStudyDoorOpen();
    ctx.isKitchenDoorUnlocked = this.inventorySystem.isKitchenDoorUnlocked();
    ctx.hasKitchenKey = this.inventorySystem.hasKitchenKey();
    ctx.isKitchenDoorOpen = this.previousZonesUnloaded ? false : this.room.isKitchenDoorOpen();
    ctx.kitchenClockSolved = this.previousZonesUnloaded
      ? true
      : this.kitchen.clockPuzzle.state.solved;
    ctx.kitchenRadioHasTape = this.kitchenRadioHasTape;
    ctx.hasCassetteTape = this.inventorySystem.hasItem('morse_cassette_tape');
    ctx.kitchenCrowbarAvailable =
      !this.previousZonesUnloaded &&
      this.kitchen.clockPuzzle.state.compartmentOpen &&
      !this.kitchen.clockPuzzle.state.pryingToolTaken;
    ctx.hasCrowbar = this.inventorySystem.hasCrowbar();
    ctx.kitchenSinkGratePried = this.previousZonesUnloaded
      ? true
      : this.kitchen.sinkPuzzle.state.gratePried;
    ctx.kitchenSinkPryingActive =
      !this.previousZonesUnloaded && this.kitchen.sinkPuzzle.state.pryingActive;
    ctx.kitchenStairwellKeyTaken = this.previousZonesUnloaded
      ? true
      : this.kitchen.sinkPuzzle.state.stairwellKeyTaken;
    ctx.isStairwellDoorUnlocked = this.previousZonesUnloaded
      ? true
      : (this.stairwell?.isStairwellDoorUnlocked() ?? false);
    ctx.isStairwellDoorOpen = this.previousZonesUnloaded
      ? false
      : (this.stairwell?.isStairwellDoorOpen() ?? false);
    ctx.isBedroomDoorOpen = this.previousZonesUnloaded
      ? (this.postBedroomHallway?.isBedroomDoorOpen() ?? false)
      : (this.stairwell?.isBedroomDoorOpen() ?? false);

    const changed = this.interactionSystem.updateRaycast(
      nowMs,
      this.camera,
      this.allInteractables,
      ctx,
    );
    const climaxActive = this.oldManClimax?.isChoreographyActive() ?? false;
    const baseCanHover = !climaxActive && !invOpen && !this.interactionSystem.hoveredProp;
    const chessHoverChanged =
      this.chessPuzzle?.updateHover(this.camera, this.inBedroom, baseCanHover) ?? false;
    const climaxHoverChanged =
      this.oldManClimax?.updateHover(
        this.camera,
        this.inBedroom,
        baseCanHover && !(this.chessPuzzle?.isHovered() ?? false),
      ) ?? false;
    const postHallwayHoverChanged =
      this.postBedroomHallway?.updateHover(
        this.camera,
        baseCanHover &&
          !(this.chessPuzzle?.isHovered() ?? false) &&
          !this.oldManClimax?.getHoveredItem(),
      ) ?? false;
    const droppedHoverChanged = this.updateDroppedItemHover(
      baseCanHover &&
        !(this.chessPuzzle?.isHovered() ?? false) &&
        !this.oldManClimax?.getHoveredItem() &&
        !this.postBedroomHallway?.getHoveredId(),
    );
    const floorboardHoverChanged =
      this.floorboardPuzzle?.updateHover(
        this.camera,
        this.inBedroom,
        baseCanHover &&
          !(this.chessPuzzle?.isHovered() ?? false) &&
          !this.oldManClimax?.getHoveredItem() &&
          !this.postBedroomHallway?.getHoveredId() &&
          !this.hoveredDroppedItem,
      ) ?? false;
    const prevAct4ChairHovered = this.act4PlayerChairHovered;
    this.act4PlayerChairHovered = false;
    const act4Stage = this.oldManRoom?.act4Interrogation?.getStage();
    const canHoverAct4Chair =
      baseCanHover &&
      !this.act4PlayerSeated &&
      this.inBedroom &&
      (act4Stage === 'walking_to_bedroom' || act4Stage === 'seated_in_bedroom') &&
      !(this.chessPuzzle?.isHovered() ?? false) &&
      !this.oldManClimax?.getHoveredItem() &&
      !this.postBedroomHallway?.getHoveredId() &&
      !this.hoveredDroppedItem &&
      !(this.floorboardPuzzle?.isHovered() ?? false);
    if (canHoverAct4Chair) {
      const chairPose = this.getAct4PlayerChairPose();
      if (chairPose) {
        const dx = chairPose.pos.x - this.playerPos.x;
        const dz = chairPose.pos.z - this.playerPos.z;
        const xzDist = Math.hypot(dx, dz);
        if (xzDist <= 2.75) {
          this.camera.getWorldDirection(_beamDir);
          _toDoor
            .set(
              chairPose.pos.x - this.camera.position.x,
              chairPose.pos.y + 0.45 - this.camera.position.y,
              chairPose.pos.z - this.camera.position.z,
            )
            .normalize();
          if (xzDist <= 1.5 || _beamDir.dot(_toDoor) >= 0.42) {
            this.act4PlayerChairHovered = true;
          }
        }
      }
    }

    const mirrorHoverChanged =
      this.oldManRoom?.act4Interrogation?.updateMirrorHover(
        this.camera,
        this.inBedroom,
        baseCanHover &&
          !this.endingCameraOverride &&
          !(this.chessPuzzle?.isHovered() ?? false) &&
          !this.oldManClimax?.getHoveredItem() &&
          !this.postBedroomHallway?.getHoveredId() &&
          !this.hoveredDroppedItem &&
          !(this.floorboardPuzzle?.isHovered() ?? false),
      ) ?? false;

    const canvasHoverChanged =
      this.canvasPuzzle?.updateHover(
        this.camera,
        !this.previousZonesUnloaded && this.zoneManager.isZoneActive('living_room'),
        baseCanHover &&
          this.climaxState !== 'blackout' &&
          !this.endingCameraOverride &&
          !(this.chessPuzzle?.isHovered() ?? false) &&
          !this.oldManClimax?.getHoveredItem() &&
          !this.postBedroomHallway?.getHoveredId() &&
          !this.hoveredDroppedItem &&
          !(this.floorboardPuzzle?.isHovered() ?? false) &&
          !(this.oldManRoom?.act4Interrogation?.isMirrorHovered() ?? false),
      ) ?? false;

    if (
      changed ||
      chessHoverChanged ||
      climaxHoverChanged ||
      postHallwayHoverChanged ||
      droppedHoverChanged ||
      floorboardHoverChanged ||
      prevAct4ChairHovered !== this.act4PlayerChairHovered ||
      mirrorHoverChanged ||
      canvasHoverChanged
    ) {
      this.pushHudSnapshot(true);
    }
  }

  private pushHudSnapshot(force = false) {
    const now = performance.now();
    if (!force && now - this.lastHudPushTime < 150) return;
    this.lastHudPushTime = now;

    const rawHoveredProp =
      this.interactionSystem.hoveredProp ??
      this.canvasPuzzle?.getHoveredPrompt(this.settings.language) ??
      this.chessPuzzle?.getHoveredPrompt(this.settings.language) ??
      this.oldManClimax?.getHoveredPrompt(this.settings.language) ??
      this.postBedroomHallway?.getHoveredPrompt(this.settings.language) ??
      this.getDroppedItemHoveredPrompt() ??
      this.floorboardPuzzle?.getHoveredPrompt(this.settings.language) ??
      this.oldManRoom?.act4Interrogation?.getMirrorHoverPrompt(this.settings.language) ??
      (this.act4PlayerChairHovered
        ? {
            id: 'oldman_bedroom_door' as const,
            label:
              this.settings.language === 'fa'
                ? 'صندلی چوبی (روی تخته‌های کف)'
                : 'Wooden Chair (Over Floorboards)',
            hint:
              this.settings.language === 'fa'
                ? 'نشستن روی صندلی [E / کلیک]'
                : 'Sit on chair [E / Click]',
          }
        : null);

    const formattedHoveredProp = rawHoveredProp
      ? {
          ...rawHoveredProp,
          hint: formatKeyHint(rawHoveredProp.hint, this.keybinds, this.settings.language),
        }
      : null;

    this.onHudUpdate({
      phase: this.phase,
      lanternMode: this.inventorySystem.lanternMode,
      stressLevel: Math.round(this.stressLevel),
      pointerLocked: this.pointerLocked,
      audioUnlocked: this.audioUnlocked,
      showAudioGate: this.showAudioGate,
      doorSecretDiscovered: this.doorSecretDiscovered,
      doorUnlocked: this.doorUnlocked,
      doorWideOpen: this.doorWideOpen,
      inHallway: this.inHallway,
      inStudy: this.inStudy,
      inKitchen: this.inKitchen,
      doctorNameDiscovered: this.doctorNameDiscovered,
      studyBulb2Exploded: this.studyBulb2Exploded,
      archiveLedgerCollected: this.archiveLedgerCollected,
      studyScrapsCollected: this.studyScrapsCollected,
      jigsawSolved: this.jigsawSolved,
      jigsawSnappedCount: this.jigsawSnappedCount,
      jigsawAvailableCount: this.jigsawAvailableCount,
      jigsawSelectedPiece: this.jigsawSelectedPiece,
      hollowBookCollected: this.hollowBookCollected,
      isCrouching: this.isCrouching,
      isFocusZoomed: this.isFocusZoomed,
      inspectZoom: Number((this.inspectStage?.getZoom() ?? 1).toFixed(2)),
      caseObjective: resolveCaseObjectiveStage({
        inStudy: this.inStudy,
        inKitchen: this.inKitchen,
        inHallway: this.inHallway || this.inPostBedroomHallway,
        inBedroom: this.inBedroom || this.previousZonesUnloaded,
        doorUnlocked: this.doorUnlocked,
        doorWideOpen: this.doorWideOpen,
        jigsawSolved: this.jigsawSolved,
        kitchenUnlocked: this.inventorySystem.isKitchenDoorUnlocked(),
        stairwellUnlocked: this.stairwell?.isStairwellDoorUnlocked() ?? false,
        inStairwellOrUpper: this.inStairwell || this.playerPos.y > 2.2,
      }),
      boxUnlocked: this.boxUnlocked,
      lanternAssembled: this.inventorySystem.lanternAssembled,
      hoveredProp: formattedHoveredProp,
      subtitle: this.subtitle,
      isTouchDevice: this.isTouchDevice,
      webglError: this.webglError,
      inventory: [
        ...this.inventorySystem.getSnapshot(),
        ...(this.floorboardPuzzle?.areRemainsBuried()
          ? []
          : (this.oldManClimax
              ?.getCollectedInventoryItems()
              .filter((item) => !this.droppedClimaxItemIds.has(item.id)) ?? [])),
      ],
      inventoryOpen: this.inventorySystem.isOpen,
      autoSelectInventoryItemId: this.autoSelectInventoryItemId,
      activeHintStatus: this.hintSystem.getActiveStatus(
        this.buildHintDetectionContext(),
      ),
      activeInspection: this.activeInspection ? { ...this.activeInspection } : null,
      endingFade: this.endingFade,
      endingChoiceVisible:
        this.oldManRoom?.act4Interrogation?.isEndingChoiceVisible() ?? false,
      endingVariant: this.endingVariant,
      endingStats: this.frozenEndingStats ?? this.buildEndingRunStats(),
      isSavingCheckpoint: this.savingIndicatorTimer > 0,
      resolvedGraphicsQuality: this.resolvedQuality,
      graphicsApplyProgress: this.graphicsApplyProgress
        ? { ...this.graphicsApplyProgress }
        : null,
      lowFpsNotice: this.lowFpsNoticeTimer > 0,
      hintsEnabled: this.hintsEnabled,
      heartConditionMode: this.heartConditionMode,
    });
  }

  private buildEndingRunStats(): EndingRunStats {
    this.updateStudyArchiveCompleteFlag();
    const uniqueClues = new Set<string>([
      ...this.cluesRead,
      ...this.buildCollectedInventoryIds().filter((id) => !isHintItemId(id)),
    ]);
    return {
      playTimeSeconds: Math.max(1, Math.round(this.getTotalPlayTimeSeconds())),
      cluesCount: uniqueClues.size,
      puzzlesSolvedCount: this.buildSolvedPuzzlesList().length,
      wrongAttempts: this.runWrongAttempts,
      totalHintsUsed: this.hintSystem.getTotalHintsUsed(),
      hintsEnabled: this.hintsEnabled,
      heartConditionMode: this.heartConditionMode,
      studyAllDocumentsCollected: this.studyArchiveComplete,
      chessSolved: this.chessCheckmateTriggered,
    };
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private unloadPreviousZonesOnChessStart() {
    if (this.previousZonesUnloaded) return;
    this.previousZonesUnloaded = true;

    // Rescue any items dropped in lower/earlier rooms onto the bedroom floor so nothing essential is lost
    let rescuedIdx = 0;
    for (let i = 0; i < this.droppedItems.length; i++) {
      const rec = this.droppedItems[i];
      if (rec.worldPos.x > -1.0 || rec.worldPos.z > -18.0 || rec.worldPos.y < 2.8) {
        const rx = -2.2 - (rescuedIdx % 3) * 0.28;
        const rz = -20.35 + Math.floor(rescuedIdx / 3) * 0.28;
        rec.worldPos.set(rx, 3.858, rz);
        rec.group.position.copy(rec.worldPos);
        rescuedIdx += 1;
      }
    }

    this.livingRoomChairVelocity = 0;
    this.tvArmed = false;
    this.jumpscareShakeTimer = 0;
    this.tvJumpscareGlitch = 0;
    this.room?.showTvShadowSilhouette(false);
    this.room?.setTvJumpscareLight(0);
    this.oldManRig?.setActive(false);
    this.room?.setMirrorVultureOpacity(0);
    this.nonEuclideanLivingRoom?.dispose();
    this.nonEuclideanLivingRoom = null;
    disposeLivingRoomCctvVideo(this.room?.livingRoomGroup);
    this.audio.detachPositionalDoorTargets();
    this.hallwayDoorAudioTarget = null;
    this.audio.setNonEuclideanLivingRoomActive(false);
    this.audio.stopLivingRoomAudio();
    this.audio.stopBulbBuzz();
    this.audio.stopStudyAmbient(true, 0.5);
    this.kitchen.clockPuzzle.setTickAudioEnvironment(
      false,
      this.settings.sfxVolume,
      this.settings.muted,
    );

    // Hide all previously explored zones immediately & drain their GPU resources via time-sliced disposal
    this.zoneManager.disposeZones(
      ['living_room', 'hallway', 'study', 'kitchen', 'stairwell'],
      {
        releaseParkedLights: true,
        batchSize: 5,
      },
    );

    // Queue any leftover wrapper meshes on roomGroup into the same time-sliced disposal queue
    this.predictiveStager.enqueueSubtreeDisposal(this.room.roomGroup, {
      protectedRoots: [this.oldManRoom.bedroomGroup],
      batchSize: 5,
    });
    this.room.colliders.length = 0;
    this.room.interactables.length = 0;
    this.allInteractables = [...this.oldManRoom.interactables];
  }

  private mountPostBedroomHallway() {
    if (this.postBedroomHallwayMounted) return;
    if (!this.previousZonesUnloaded) {
      this.unloadPreviousZonesOnChessStart();
    }
    this.postBedroomHallwayMounted = true;
    if (!this.postBedroomHallway) {
      const hallwayAnisotropy = Math.min(
        this.renderer.capabilities.getMaxAnisotropy(),
        GRAPHICS_TIER_PROFILES[this.resolvedQuality].anisotropy,
      );
      this.postBedroomHallway = buildPostBedroomStraightHallway(hallwayAnisotropy);
      this.postBedroomHallway.setGraphicsQuality?.(this.resolvedQuality);
      this.scene.add(this.postBedroomHallway.hallwayGroup);
      this.zoneManager.registerZone({
        id: 'post_bedroom_hallway',
        group: this.postBedroomHallway.hallwayGroup,
        lights: this.postBedroomHallway.lights,
        interactables: this.postBedroomHallway.interactables,
        colliders: this.postBedroomHallway.colliders,
        active: true,
        update: (el, delta) => {
          this.postBedroomHallway?.update(el, delta);
        },
        onDispose: () => {
          this.postBedroomHallway?.dispose();
          this.postBedroomHallway = null;
        },
      });
    } else {
      this.zoneManager.setZoneActive('post_bedroom_hallway', true);
    }

    // Hide the silent-locked static door mesh inside oldManRoom so the interactive hinged exit door renders cleanly
    this.oldManRoom.bedroomGroup.traverse((obj) => {
      if (
        obj.userData?.isLocked === true &&
        Math.abs(obj.position.x - -1.05) < 0.08 &&
        Math.abs(obj.position.z - -20.35) < 0.08
      ) {
        obj.visible = false;
      }
    });

    if (this.postBedroomDoorUnlockScheduled) {
      this.postBedroomHallway.setDoorUnlocked(true);
      this.postBedroomHallway.setFrontDoorUnlocked(true);
      this.stageMilestoneFrontDoorKnockOrHallway();
    } else if (this.floorboardBurialCompleted && this.postBedroomDoorUnlockTimer < 0) {
      this.postBedroomDoorUnlockTimer = 12.0;
    } else if (!this.floorboardBurialRequired && !this.floorboardBurialCompleted) {
      this.postBedroomDoorUnlockTimer = 1.2;
    }
  }

  private unlockBedroomDoorWithKnocking() {
    // Keep the bedroom door strictly closed and locked until both the Officer's knock line and Mother's plea finish
    this.postBedroomHallway?.setDoorUnlocked(false);
    this.postBedroomHallway?.setFrontDoorUnlocked(false);
    this.postBedroomHallway?.setBedroomDoorOpen(false, true);
    this.audio.playThreeHeavyEntranceKnocks(-1.05, 5.1, -20.35);
    this.stageMilestoneFrontDoorKnockOrHallway();
    this.pushHudSnapshot(true);

    void runLockedSequence([
      {
        cueId: 'officer_act3_door_knock',
        worldPosition: { x: -1.05, y: 5.1, z: -20.35 },
        postDelayMs: 450,
      },
      {
        cueId: 'mom_act3_door_plea',
        worldPosition: { x: -1.05, y: 5.1, z: -20.35 },
        postDelayMs: 500,
      },
      {
        cueId: 'narrator_act3_4am',
        postDelayMs: 350,
      },
    ]).finally(() => {
      if (this.disposed) return;
      this.postBedroomHallway?.setDoorUnlocked(true);
      this.postBedroomHallway?.setFrontDoorUnlocked(true);
      this.triggerCheckpointSave(
        4,
        'act4_door_knock_unlocked',
        'پرده ۴ — کوبیده شدن درِ ورودی و ورود مأمور و مادر',
        'Act 4 — Front Door Knocking & The Visitors',
      );
      this.pushHudSnapshot(true);
    });
  }

  private updatePostClimaxHallwayFlow(dt: number) {
    if (!this.oldManClimax?.isAwakened()) return;
    if (!this.postBedroomHallwayMounted) {
      this.mountPostBedroomHallway();
    }
    if (
      this.phase === 'playing' &&
      !this.floorboardBurialRequired &&
      !this.postBedroomDoorUnlockScheduled &&
      this.postBedroomDoorUnlockTimer >= 0
    ) {
      this.postBedroomDoorUnlockTimer -= dt;
      if (this.postBedroomDoorUnlockTimer <= 0) {
        this.postBedroomDoorUnlockScheduled = true;
        this.unlockBedroomDoorWithKnocking();
      }
    }
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed || !this.renderer) return;

      if (this.orientationBlocked) {
        this.clock.getDelta();
        if (this.isSoftwareGl) {
          this.afterDraw(tick);
        } else {
          this.frameId = requestAnimationFrame(tick);
        }
        return;
      }

      const dt = Math.min(0.08, this.clock.getDelta());
      const elapsed = this.clock.elapsedTime;
      const nowMs = performance.now();

      if (
        this.phase === 'playing' ||
        this.phase === 'inspect3d' ||
        this.phase === 'lockbox' ||
        this.phase === 'jigsaw' ||
        this.phase === 'clock'
      ) {
        this.currentSessionElapsedSeconds += dt;
      }

      if (this.savingIndicatorTimer > 0) {
        this.savingIndicatorTimer = Math.max(0, this.savingIndicatorTimer - dt);
        if (this.savingIndicatorTimer === 0) {
          this.pushHudSnapshot(true);
        }
      }

      const walkRatio = this.updateMovementAndCamera(dt, elapsed);
      this.updatePostClimaxHallwayFlow(dt);
      // Door hinges animate smoothly across thresholds, while ZoneManager runs ONLY active zones
      if (!this.previousZonesUnloaded) {
        this.room.updateHallwayAndDoors(elapsed, dt);
        this.nonEuclideanLivingRoom?.monitorKitchenExit(this.phase, this.inKitchen);
        this.nonEuclideanLivingRoom?.update(dt, elapsed, this.phase);
      }
      if (
        this.phase === 'playing' &&
        this.bulbExplosionDelayTimer >= 0 &&
        !this.studyBulb2Exploded
      ) {
        this.bulbExplosionDelayTimer -= dt;
        if (this.bulbExplosionDelayTimer <= 0) {
          this.triggerStudyBulb2Explosion();
        }
      }
      if (this.phase === 'playing' && this.bookCollapseDelayTimer >= 0) {
        this.bookCollapseDelayTimer -= dt;
        if (this.bookCollapseDelayTimer <= 0) {
          this.bookCollapseDelayTimer = -1;
          this.triggerStudyBookCollapse();
        }
      }
      if (
        (this.phase === 'playing' || this.phase === 'inspect3d') &&
        this.act1LivingRoomVoDelayRemainingSec >= 0
      ) {
        if (
          this.act1LivingRoomVoPlayed ||
          !this.zoneManager.isZoneActive('living_room') ||
          this.inStudy ||
          this.inKitchen ||
          this.inBedroom ||
          this.previousZonesUnloaded
        ) {
          this.act1LivingRoomVoDelayRemainingSec = -1;
        } else {
          this.act1LivingRoomVoDelayRemainingSec -= dt;
          if (this.act1LivingRoomVoDelayRemainingSec <= 0) {
            this.act1LivingRoomVoDelayRemainingSec = -1;
            this.act1LivingRoomVoPlayed = true;
            saveManager.markLivingroomNarratorPlayed();
            void playVoiceCue('narrator_act1_livingroom');
          }
        }
      }
      this.updateLanternAndShaders(dt, elapsed, walkRatio);
      this.zoneManager.updateActiveZones(elapsed, dt);
      if (this.chessPuzzle && !this.chessPuzzle.isOpen()) {
        this.chessPuzzle.update(dt);
      }
      if (this.floorboardPuzzle && (this.inBedroom || this.floorboardPuzzle.isAnimating())) {
        this.floorboardPuzzle.update(dt, elapsed);
      }
      if (this.phase === 'jigsaw') {
        this.jigsawStage.update(dt, this.camera.aspect);
      }
      if (this.phase === 'inspect3d') {
        this.inspectStage.update(dt);
      }
      this.updateTvProximityTrigger();
      this.updateMirrorClimaxSequence(dt, elapsed);
      if (this.phase === 'playing' && !this.endingCameraOverride) {
        this.oldManRoom?.act4Interrogation?.checkCloseMirrorGaze(this.camera, dt);
      }
      this.checkSmellZones();
      this.updateStress(dt);
      if (this.phase === 'playing' && !this.heartConditionMode && this.act4CameraTremor > 0.5) {
        this.act4FloorThumpTimer -= dt;
        if (this.act4FloorThumpTimer <= 0) {
          this.act4FloorThumpTimer = 0.44;
          const chairPose = this.getAct4PlayerChairPose();
          if (chairPose) {
            this.audio.playFloorboardCloseThud(
              chairPose.pos.x,
              chairPose.pos.y - 0.14,
              chairPose.pos.z,
            );
          }
        }
      }
      this.audio.update(
        dt,
        this.stressLevel,
        this.inventorySystem.lanternMode,
        this.phase !== 'playing',
        this.livingRoomChairVelocity,
      );
      soundManager.update(dt);
      this.predictiveStager.step(dt);
      this.updatePropRaycast(nowMs);

      if (this.lowFpsNoticeTimer > 0) {
        this.lowFpsNoticeTimer = Math.max(0, this.lowFpsNoticeTimer - dt);
        if (this.lowFpsNoticeTimer === 0) {
          this.pushHudSnapshot(true);
        }
      }

      const canMonitorFps =
        this.phase === 'playing' &&
        !this.isSoftwareGl &&
        !this.orientationBlocked &&
        !this.graphicsApplyProgress?.active &&
        !this.endingCameraOverride &&
        !this.lowFpsNoticeShownThisSession &&
        this.resolvedQuality !== 'potato';

      if (canMonitorFps) {
        if (this.fpsLastFrameMs > 0) {
          const rawFrameMs = nowMs - this.fpsLastFrameMs;
          if (rawFrameMs > 0 && rawFrameMs <= 450) {
            const instantFps = 1000 / rawFrameMs;
            this.rollingFps = this.rollingFps * 0.92 + instantFps * 0.08;
            if (this.rollingFps < 25) {
              this.lowFpsAccumSec += rawFrameMs / 1000;
              if (this.lowFpsAccumSec >= 7.0) {
                this.lowFpsNoticeShownThisSession = true;
                this.lowFpsNoticeTimer = 4.5;
                this.pushHudSnapshot(true);
              }
            } else {
              this.lowFpsAccumSec = Math.max(
                0,
                this.lowFpsAccumSec - (rawFrameMs / 1000) * 1.5,
              );
            }
          } else {
            this.lowFpsAccumSec = 0;
          }
        }
        this.fpsLastFrameMs = nowMs;
      } else {
        this.fpsLastFrameMs = 0;
        this.lowFpsAccumSec = 0;
      }

      this.pushHudSnapshot(false);

      if (this.renderer.shadowMap.enabled) {
        const spot = this.lantern?.spotLight;
        const lanternLitNow = Boolean(spot && spot.visible && spot.castShadow && spot.intensity > 0.001);
        if (this.forceShadowMapRefresh || lanternLitNow) {
          this.renderer.shadowMap.needsUpdate = true;
          this.forceShadowMapRefresh = false;
        }
      }

      const currentProfile = GRAPHICS_TIER_PROFILES[this.resolvedQuality];
      const useComposer =
        this.composer &&
        this.horrorPass &&
        !this.isSoftwareGl &&
        (currentProfile.postProcessingEnabled || this.phase === 'diving');
      if (useComposer && this.composer && this.horrorPass) {
        this.horrorPass.enabled = true;
        this.horrorPass.uniforms.uTime.value = elapsed;
        this.horrorPass.uniforms.uStress.value = this.stressLevel / 100;
        this.horrorPass.uniforms.uRadialBlur.value =
          this.phase === 'diving' ? this.diveBlurIntensity : 0;
        this.horrorPass.uniforms.uGlitch.value = this.tvJumpscareGlitch;
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  public dispose() {
    this.disposed = true;
    this.isFinalDoorViewLocked = false;
    this.cancelPendingLivingRoomNarratorTimer();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener(KEYBINDS_CHANGED_EVENT, this.handleKeybindsChanged);
    window.removeEventListener('storage', this.handleStorageChanged);
    window.removeEventListener(
      'cheshm:floorboardBurialStarted',
      this.handleFloorboardBurialStarted,
    );
    window.removeEventListener(
      'cheshm:floorboardBurialCompleted',
      this.handleFloorboardBurialCompleted,
    );
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    document.removeEventListener('pointerlockerror', this.handlePointerLockError);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('pointerdown', this.handleWindowPointerDown);
    window.removeEventListener('pointermove', this.handleWindowPointerMove);
    window.removeEventListener('pointerup', this.handleWindowPointerUp);

    const canvas = this.renderer?.domElement;
    if (canvas) {
      canvas.removeEventListener('pointerdown', this.handleCanvasPointerDown);
      canvas.removeEventListener('wheel', this.handleCanvasWheel);
      canvas.removeEventListener('contextmenu', this.handleCanvasContextMenu);
      canvas.removeEventListener('touchstart', this.handleCanvasTouchStart);
      canvas.removeEventListener('touchmove', this.handleCanvasTouchMove);
      canvas.removeEventListener('touchend', this.handleCanvasTouchEnd);
      canvas.removeEventListener('touchcancel', this.handleCanvasTouchEnd);
      canvas.removeEventListener('webglcontextlost', this.handleContextLost);
      canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    }

    this.zoneManager.dispose();
    this.predictiveStager?.dispose();
    this.networkCacheHandle?.dispose();
    this.networkCacheHandle = null;
    this.nonEuclideanLivingRoom?.dispose();
    this.nonEuclideanLivingRoom = null;
    disposeLivingRoomCctvVideo(this.room?.livingRoomGroup);
    this.postBedroomHallway?.dispose();
    this.hallwayCollapseSpanGroup = null;
    this.hallwayCollapseMidPropsGroup = null;
    this.hallwayCollapseEastGroup = null;
    this.floorboardPuzzle?.dispose();
    this.canvasPuzzle?.dispose();
    this.canvasPuzzle = null;
    this.oldManClimax?.dispose();
    this.chessPuzzle?.dispose();
    this.oldManRig?.dispose();
    this.oldManRoom?.dispose();
    if (!this.previousZonesUnloaded) {
      this.room?.disposeExitDoor();
      this.room?.disposeHallwayDoors();
      if (!this.studyDisposed) {
        this.study?.dispose();
        this.studyDisposed = true;
      }
      this.stairwell?.dispose();
      this.kitchen?.dispose();
    }
    this.jigsawStage?.dispose();
    this.inspectStage?.dispose();
    while (this.droppedItems.length > 0) {
      this.removeDroppedItemRecord(this.droppedItems[this.droppedItems.length - 1]);
    }
    this.lantern?.dispose();
    this.composer?.dispose();
    this.hallwayDoorAudioTarget = null;
    stopActiveVoice();
    soundManager.setSdhCueCallback(null);
    soundManager.dispose();
    this.audio.dispose();
    this.textures?.dispose();
    this.scene?.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => m?.dispose());
      }
    });
    this.scene?.environment?.dispose();
    this.renderer?.renderLists?.dispose();
    this.renderer?.dispose();
    if (canvas && canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
