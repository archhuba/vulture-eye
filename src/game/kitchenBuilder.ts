import * as THREE from 'three';
import { GRAPHICS_TIER_PROFILES } from './core/graphicsQuality';
import { soundManager } from './core/soundManager';
import type { AABB2D } from './roomBuilder';
import type { ProceduralTexturePack } from './textures';
import type { PropId, ResolvedGraphicsQuality } from './types';
import {
  createGrandfatherClockController,
  type GrandfatherClockController,
} from './kitchen/kitchenClockPuzzle';
import {
  createSinkDrainController,
  type SinkDrainController,
} from './kitchen/kitchenSinkPuzzle';

export interface KitchenRoomResult {
  kitchenGroup: THREE.Group;
  lights: THREE.Light[];
  colliders: AABB2D[];
  interactables: THREE.Object3D[];
  clockPuzzle: GrandfatherClockController;
  sinkPuzzle: SinkDrainController;
  clockDialWorldPos: THREE.Vector3;
  clockFocusCamPos: THREE.Vector3;
  sinkDrainWorldPos: THREE.Vector3;
  setClockFocusActive: (active: boolean) => void;
  playClockSolvedAudio: () => void;
  setWaterDripAudioActive: (active: boolean) => void;
  hasRadioCassetteTape: () => boolean;
  setRadioCassetteInserted: (inserted: boolean) => void;
  playRadioMorse: () => void;
  stopRadioMorse: () => void;
  isRadioMorsePlaying: () => boolean;
  toggleContainer: (containerId: string) => { isOpen: boolean; kind: 'drawer' | 'cabinet' } | null;
  isContainerOpen: (containerId: string) => boolean;
  getOpenContainerIds: () => string[];
  restoreOpenContainers: (openIds: readonly string[]) => void;
  collectMorseGuide: () => boolean;
  setMorseGuideCollected: (collected: boolean) => void;
  isMorseGuideCollected: () => boolean;
  collectCrowbar: () => boolean;
  prySinkGrate: (
    hasCrowbar: boolean,
    sfxVolume: number,
    muted: boolean,
  ) => 'missing_tool' | 'pried' | 'already_open';
  collectStairwellKey: (sfxVolume: number, muted: boolean) => boolean;
  isInsideKitchen: (x: number, z: number) => boolean;
  pulseDrainKeyGlint: () => void;
  setHeartConditionMode?: (enabled: boolean) => void;
  setGraphicsQuality?: (quality: ResolvedGraphicsQuality) => void;
  update: (
    elapsed: number,
    dt: number,
    lanternOrigin?: THREE.Vector3,
    lanternDir?: THREE.Vector3,
    lanternLit?: boolean,
    onWaterDrip?: (x: number, y: number, z: number) => void,
    onSinkKeyRetrieved?: () => void,
  ) => void;
  dispose: () => void;
}

const _keyWorldPos = new THREE.Vector3();
const _toKey = new THREE.Vector3();

function registerPropTarget(obj: THREE.Object3D, propId: PropId) {
  obj.userData.propId = propId;
  // Start disabled; ZoneManager enables layer 1 when the Kitchen zone activates
  obj.layers.disableAll();
}

function createSoftHaloTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 224, 158, 0.92)');
  grad.addColorStop(0.32, 'rgba(235, 178, 92, 0.36)');
  grad.addColorStop(1, 'rgba(210, 140, 58, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createVintageFridgeEnamelTexture(
  localTextures: THREE.CanvasTexture[],
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Worn cream/off-white retro enamel base
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#c8c0ad');
  grad.addColorStop(0.55, '#b8af9a');
  grad.addColorStop(1, '#988c76');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Grime & heavy rust patches along bottom skirt and vertical seams
  const bottomRust = ctx.createLinearGradient(0, 340, 0, 512);
  bottomRust.addColorStop(0, 'rgba(82, 42, 24, 0)');
  bottomRust.addColorStop(0.55, 'rgba(84, 42, 24, 0.45)');
  bottomRust.addColorStop(1, 'rgba(62, 28, 16, 0.88)');
  ctx.fillStyle = bottomRust;
  ctx.fillRect(0, 340, 512, 172);

  const rustSpots: Array<[number, number, number, number]> = [
    [68, 430, 58, 0.72],
    [190, 468, 72, 0.78],
    [390, 442, 66, 0.74],
    [475, 410, 48, 0.65],
    [34, 180, 34, 0.48],
    [468, 250, 40, 0.52],
    [220, 74, 28, 0.36],
    [140, 330, 22, 0.38],
  ];
  for (let i = 0; i < rustSpots.length; i++) {
    const [rx, ry, rad, alpha] = rustSpots[i];
    const rg = ctx.createRadialGradient(rx, ry, 4, rx, ry, rad);
    rg.addColorStop(0, `rgba(74, 34, 18, ${alpha})`);
    rg.addColorStop(0.6, `rgba(98, 48, 24, ${alpha * 0.55})`);
    rg.addColorStop(1, 'rgba(98, 48, 24, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(rx - rad, ry - rad, rad * 2, rad * 2);
  }

  // Subtle edge wear frame
  ctx.strokeStyle = 'rgba(58, 36, 24, 0.32)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 502, 502);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  localTextures.push(tex);
  return tex;
}

function createKitchenFridgeNoteTexture(
  localTextures: THREE.CanvasTexture[],
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 960;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 768, 960);
  grad.addColorStop(0, '#cfc2a6');
  grad.addColorStop(0.55, '#c1b294');
  grad.addColorStop(1, '#ab9b7b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 768, 960);

  const ringGrad = ctx.createRadialGradient(170, 760, 20, 170, 760, 130);
  ringGrad.addColorStop(0, 'rgba(95, 72, 46, 0.05)');
  ringGrad.addColorStop(0.75, 'rgba(84, 62, 38, 0.14)');
  ringGrad.addColorStop(1, 'rgba(84, 62, 38, 0)');
  ctx.fillStyle = ringGrad;
  ctx.fillRect(0, 580, 360, 380);

  ctx.strokeStyle = 'rgba(72, 60, 48, 0.16)';
  ctx.lineWidth = 2;
  for (let y = 170; y <= 840; y += 72) {
    ctx.beginPath();
    ctx.moveTo(56, y);
    ctx.lineTo(712, y);
    ctx.stroke();
  }

  const lines = [
    'باز هم آبِ ظرفشویی پایین نمیره...',
    'توریِ کفش انقدر زنگ زده و سفت',
    'گیر کرده که با دست تکون نمی‌خوره.',
  ];

  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(34, 27, 21, 0.86)';
  ctx.font = "600 36px 'Vazirmatn', 'IRANSans', 'Tahoma', sans-serif";

  let lineY = 310;
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], 688, lineY);
    lineY += 92;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  localTextures.push(tex);
  return tex;
}

function createKitchenNotebookTexture(
  localTextures: THREE.CanvasTexture[],
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 896;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  const paperGrad = ctx.createLinearGradient(0, 0, 896, 1024);
  paperGrad.addColorStop(0, '#c8ba9b');
  paperGrad.addColorStop(0.5, '#bba987');
  paperGrad.addColorStop(1, '#a28f6c');
  ctx.fillStyle = paperGrad;
  ctx.fillRect(0, 0, 896, 1024);

  const vig = ctx.createRadialGradient(448, 512, 220, 448, 512, 660);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(32, 22, 14, 0.24)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, 896, 1024);

  ctx.strokeStyle = 'rgba(42, 34, 26, 0.18)';
  ctx.lineWidth = 2;
  for (let y = 110; y <= 920; y += 64) {
    ctx.beginPath();
    ctx.moveTo(52, y);
    ctx.lineTo(844, y);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(36, 29, 22, 0.34)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(448, 86);
  ctx.lineTo(448, 944);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(36, 29, 22, 0.42)';
  ctx.lineWidth = 3;
  ctx.strokeRect(44, 62, 808, 900);

  const inkColor = 'rgba(34, 27, 21, 0.86)';
  const faintInk = 'rgba(34, 27, 21, 0.48)';
  ctx.fillStyle = inkColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = "700 32px 'Vazirmatn', 'IRANSans', 'Tahoma', sans-serif";
  ctx.fillText('راهنمای کد مورس صوتی', 448, 108);

  ctx.font = "600 22px 'Vazirmatn', 'IRANSans', 'Tahoma', sans-serif";
  ctx.fillStyle = 'rgba(42, 33, 25, 0.78)';
  ctx.fillText('نقطه ( · ) = بوق کوتاه     ·     خط‌تیره ( — ) = بوق بلند', 448, 152);

  ctx.strokeStyle = 'rgba(36, 29, 22, 0.36)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 184);
  ctx.lineTo(832, 184);
  ctx.stroke();

  // Pure 0-9 audio Morse cipher reference (uniform dark ink, zero highlights/spoilers)
  const entries: Array<{ digit: string; persian: string; code: string }> = [
    { digit: '0', persian: '۰', code: '-----' },
    { digit: '1', persian: '۱', code: '.----' },
    { digit: '2', persian: '۲', code: '..---' },
    { digit: '3', persian: '۳', code: '...--' },
    { digit: '4', persian: '۴', code: '....-' },
    { digit: '5', persian: '۵', code: '.....' },
    { digit: '6', persian: '۶', code: '-....' },
    { digit: '7', persian: '۷', code: '--...' },
    { digit: '8', persian: '۸', code: '---..' },
    { digit: '9', persian: '۹', code: '----.' },
  ];

  ctx.direction = 'ltr';
  ctx.textBaseline = 'middle';

  const rowHeight = 144;
  const startY = 258;

  for (let i = 0; i < entries.length; i++) {
    const col = i < 5 ? 0 : 1;
    const row = i % 5;
    const baseX = col === 0 ? 74 : 478;
    const cy = startY + row * rowHeight;
    const item = entries[i];

    ctx.strokeStyle = faintInk;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(baseX - 8, cy + 62);
    ctx.lineTo(baseX + 344, cy + 62);
    ctx.stroke();

    ctx.font = "700 36px 'Georgia', 'Times New Roman', serif";
    ctx.textAlign = 'left';
    ctx.fillStyle = inkColor;
    ctx.fillText(item.digit, baseX, cy);

    ctx.font = "700 30px 'Vazirmatn', 'Tahoma', sans-serif";
    ctx.fillStyle = 'rgba(42, 33, 25, 0.72)';
    ctx.fillText(`(${item.persian})`, baseX + 34, cy + 1);

    ctx.fillStyle = faintInk;
    ctx.fillRect(baseX + 96, cy - 1.5, 16, 3);

    ctx.fillStyle = inkColor;
    let gx = baseX + 128;
    for (let c = 0; c < item.code.length; c++) {
      if (item.code[c] === '.') {
        ctx.beginPath();
        ctx.arc(gx + 6, cy, 6, 0, Math.PI * 2);
        ctx.fill();
        gx += 24;
      } else {
        ctx.fillRect(gx, cy - 3.6, 26, 7.2);
        gx += 36;
      }
    }
  }

  ctx.fillStyle = 'rgba(42, 33, 25, 0.72)';
  ctx.textAlign = 'center';
  ctx.font = "600 18px 'Georgia', serif";
  ctx.fillText('DOT ( · ) = SHORT BEEP   ·   DASH ( — ) = LONG BEEP', 448, 926);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  localTextures.push(tex);
  return tex;
}

export function buildAct2Kitchen(textures: ProceduralTexturePack): KitchenRoomResult {
  const kitchenGroup = new THREE.Group();
  kitchenGroup.name = 'Act2OldKitchen';

  const FLOOR_Y = 0.28;
  const H = 3.55;
  const MIN_X = 1.5;
  const MAX_X = 7.7;
  const MIN_Z = -19.2;
  const MAX_Z = -12.6;
  const W = MAX_X - MIN_X; // 6.2m
  const D = MAX_Z - MIN_Z; // 6.6m
  const CX = (MIN_X + MAX_X) * 0.5; // 4.6
  const CZ = (MIN_Z + MAX_Z) * 0.5; // -15.9

  const DOOR_X = 4.4;
  const DOOR_W = 1.04;
  const DOOR_H = 2.3;
  const DOOR_MIN_X = DOOR_X - DOOR_W * 0.5; // 3.88
  const DOOR_MAX_X = DOOR_X + DOOR_W * 0.5; // 4.92

  const lights: THREE.Light[] = [];
  const colliders: AABB2D[] = [];
  const interactables: THREE.Object3D[] = [];
  const localTextures: THREE.CanvasTexture[] = [];

  interface HingedDoorAnimator {
    pivot: THREE.Group;
    baseRotY: number;
    openSign: number;
    phaseOffset: number;
    maxOpen: number;
  }
  interface SlidingDrawerAnimator {
    group: THREE.Group;
    axis: 'x' | 'z';
    dir: number;
    basePos: number;
    phaseOffset: number;
    maxPull: number;
  }
  interface InteractiveKitchenContainer {
    id: string;
    kind: 'drawer' | 'cabinet';
    isOpen: boolean;
    openProgress: number;
    soundTarget: THREE.Object3D;
    applyTransform: (ratio: number) => void;
  }
  const cabinetDoorAnimators: HingedDoorAnimator[] = [];
  const drawerAnimators: SlidingDrawerAnimator[] = [];
  const interactiveContainers = new Map<string, InteractiveKitchenContainer>();
  const MORSE_DRAWER_ID = 'west_n_drawer_2';
  let morseGuideCollected = false;
  let morseSheetGroupRef: THREE.Group | null = null;
  let morseProxyRef: THREE.Mesh | null = null;

  // ── Shared Kitchen PBR Materials ──────────────────────────────────────────
  const floorTileMat = new THREE.MeshStandardMaterial({
    map: textures.kitchenTileColor,
    bumpMap: textures.kitchenTileBump,
    bumpScale: 0.022,
    roughnessMap: textures.kitchenTileRoughness,
    roughness: 0.85,
    metalness: 0.05,
  });

  const wallTileMat = new THREE.MeshStandardMaterial({
    map: textures.kitchenWallTileColor,
    bumpMap: textures.kitchenWallTileBump,
    bumpScale: 0.018,
    roughness: 0.72,
    metalness: 0.04,
  });

  const dampPlasterMat = new THREE.MeshStandardMaterial({
    map: textures.wallpaperColor,
    bumpMap: textures.wallpaperBump,
    bumpScale: 0.024,
    color: new THREE.Color(0x5a5f58),
    roughness: 0.94,
    metalness: 0.0,
  });

  const ceilingMat = new THREE.MeshStandardMaterial({
    map: textures.darkOakColor,
    bumpMap: textures.darkOakBump,
    bumpScale: 0.015,
    color: new THREE.Color(0x2a2621),
    roughness: 0.92,
    metalness: 0.02,
  });

  const cabinetWoodMat = new THREE.MeshStandardMaterial({
    map: textures.darkOakColor,
    bumpMap: textures.darkOakBump,
    bumpScale: 0.018,
    color: new THREE.Color(0x463d30),
    roughness: 0.82,
    metalness: 0.04,
  });

  const darkWalnutMat = new THREE.MeshStandardMaterial({
    map: textures.darkOakColor,
    bumpMap: textures.darkOakBump,
    bumpScale: 0.02,
    color: new THREE.Color(0x3a2618),
    roughness: 0.74,
    metalness: 0.06,
  });

  const butcherTopMat = new THREE.MeshStandardMaterial({
    map: textures.woodFloorColor,
    bumpMap: textures.woodFloorBump,
    bumpScale: 0.016,
    color: new THREE.Color(0x6c5138),
    roughness: 0.78,
    metalness: 0.03,
  });

  const stoneCounterMat = new THREE.MeshStandardMaterial({
    color: 0x3b3d39,
    bumpMap: textures.brickBump,
    bumpScale: 0.01,
    roughness: 0.78,
    metalness: 0.08,
  });

  const rustIronMat = new THREE.MeshStandardMaterial({
    color: 0x4b2f21,
    roughness: 0.84,
    metalness: 0.58,
  });

  const darkIronMat = new THREE.MeshStandardMaterial({
    color: 0x201d1c,
    roughness: 0.7,
    metalness: 0.78,
  });

  const tarnishedBrassMat = new THREE.MeshStandardMaterial({
    color: 0x8e6f36,
    roughness: 0.36,
    metalness: 0.86,
  });

  const copperMat = new THREE.MeshStandardMaterial({
    color: 0x8a4d32,
    roughness: 0.42,
    metalness: 0.82,
  });

  const dustyGlassMat = new THREE.MeshStandardMaterial({
    color: 0x5c6866,
    roughness: 0.25,
    metalness: 0.08,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });

  // ── 1. Shell: Cracked Tile Floor, Damp Tiled Wainscoting, Plaster Walls & Ceiling ──
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorTileMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(CX, FLOOR_Y, CZ);
  floor.receiveShadow = true;
  kitchenGroup.add(floor);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, D), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(CX, H, CZ);
  kitchenGroup.add(ceiling);

  // Dark ceiling crossbeams for Persian-Gothic timber depth
  for (let bz = MIN_Z + 1.1; bz < MAX_Z - 0.6; bz += 1.8) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(W, 0.16, 0.18), darkWalnutMat);
    beam.position.set(CX, H - 0.08, bz);
    kitchenGroup.add(beam);
  }

  const wallH = H - FLOOR_Y;
  const tileBandH = 1.48;
  const upperWallH = wallH - tileBandH;

  const addTwoToneWall = (
    width: number,
    x: number,
    z: number,
    rotY: number,
  ) => {
    const g = new THREE.Group();
    g.position.set(x, FLOOR_Y, z);
    g.rotation.y = rotY;

    const lower = new THREE.Mesh(new THREE.PlaneGeometry(width, tileBandH), wallTileMat);
    lower.position.set(0, tileBandH * 0.5, 0);
    lower.receiveShadow = true;
    g.add(lower);

    const upper = new THREE.Mesh(new THREE.PlaneGeometry(width, upperWallH), dampPlasterMat);
    upper.position.set(0, tileBandH + upperWallH * 0.5, 0);
    upper.receiveShadow = true;
    g.add(upper);

    // Dark wooden dado rail between tile wainscoting & peeling plaster
    const rail = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, 0.04), darkWalnutMat);
    rail.position.set(0, tileBandH, 0.02);
    g.add(rail);

    kitchenGroup.add(g);
  };

  // North, West, East full walls
  addTwoToneWall(W, CX, MIN_Z, 0);
  addTwoToneWall(D, MIN_X, CZ, Math.PI / 2);
  addTwoToneWall(D, MAX_X, CZ, -Math.PI / 2);

  // South Wall (Z = MAX_Z = -12.6, facing -Z) split cleanly around Kitchen Doorway (X: 3.88..4.92)
  const southLeftW = DOOR_MIN_X - MIN_X; // 2.38
  const southRightW = MAX_X - DOOR_MAX_X; // 2.78
  addTwoToneWall(southLeftW, MIN_X + southLeftW * 0.5, MAX_Z, Math.PI);
  addTwoToneWall(southRightW, DOOR_MAX_X + southRightW * 0.5, MAX_Z, Math.PI);

  const transomH = H - (FLOOR_Y + DOOR_H);
  const southTransom = new THREE.Mesh(new THREE.PlaneGeometry(DOOR_W, transomH), dampPlasterMat);
  southTransom.rotation.y = Math.PI;
  southTransom.position.set(DOOR_X, FLOOR_Y + DOOR_H + transomH * 0.5, MAX_Z);
  kitchenGroup.add(southTransom);

  // Interior dark oak doorway trim framing the Hallway threshold
  const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.1, DOOR_H + 0.08, 0.1), darkWalnutMat);
  frameL.position.set(DOOR_MIN_X - 0.05, FLOOR_Y + DOOR_H * 0.5 + 0.04, MAX_Z - 0.03);
  kitchenGroup.add(frameL);
  const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.1, DOOR_H + 0.08, 0.1), darkWalnutMat);
  frameR.position.set(DOOR_MAX_X + 0.05, FLOOR_Y + DOOR_H * 0.5 + 0.04, MAX_Z - 0.03);
  kitchenGroup.add(frameR);
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(DOOR_W + 0.22, 0.11, 0.12), darkWalnutMat);
  frameTop.position.set(DOOR_X, FLOOR_Y + DOOR_H + 0.055, MAX_Z - 0.03);
  kitchenGroup.add(frameTop);

  // Kitchen Perimeter Colliders (South wall split around doorway)
  colliders.push(
    { minX: MIN_X - 0.25, maxX: MIN_X + 0.06, minZ: MIN_Z - 0.2, maxZ: MAX_Z + 0.2 },
    { minX: MAX_X - 0.06, maxX: MAX_X + 0.25, minZ: MIN_Z - 0.2, maxZ: MAX_Z + 0.2 },
    { minX: MIN_X - 0.2, maxX: MAX_X + 0.2, minZ: MIN_Z - 0.25, maxZ: MIN_Z + 0.08 },
    { minX: MIN_X - 0.2, maxX: DOOR_MIN_X, minZ: MAX_Z - 0.08, maxZ: MAX_Z + 0.16 },
    { minX: DOOR_MAX_X, maxX: MAX_X + 0.2, minZ: MAX_Z - 0.08, maxZ: MAX_Z + 0.16 },
  );

  // ── 2. West Wall: Wooden Base Cabinets, Upper Cabinets & Rusted Dripping Sink ──
  const sinkCenterZ = -15.9;
  const cabRunGroup = new THREE.Group();
  cabRunGroup.position.set(MIN_X, FLOOR_Y, 0);
  kitchenGroup.add(cabRunGroup);

  // Dark interior cavity wood material for opened drawers & cabinets
  const cavityWoodMat = new THREE.MeshStandardMaterial({
    color: 0x221912,
    roughness: 0.94,
    metalness: 0.02,
  });

  // Left & Right base cabinets flanking the sink basin (each has 2 top counter drawers + 2 lower hinged cabinets)
  const buildBaseCabinet = (zCenter: number, lenZ: number, sectionTag: 'west_n' | 'west_s') => {
    const g = new THREE.Group();
    g.position.set(0.36, 0, zCenter);

    // Hollow wooden carcass so opening drawers & lower doors reveals authentic dark interiors
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.86, lenZ), cavityWoodMat);
    backWall.position.set(-0.33, 0.43, 0);
    g.add(backWall);

    [-1, 1].forEach((s) => {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.86, 0.045), cabinetWoodMat);
      sideWall.position.set(0, 0.43, s * (lenZ * 0.5 - 0.0225));
      g.add(sideWall);
    });

    const centerDivider = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.84, 0.036), cavityWoodMat);
    centerDivider.position.set(-0.01, 0.42, 0);
    g.add(centerDivider);

    const plinthFloor = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, lenZ - 0.04), cavityWoodMat);
    plinthFloor.position.set(0, 0.04, 0);
    g.add(plinthFloor);

    const drawerBayFloor = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.03, lenZ - 0.04), cavityWoodMat);
    drawerBayFloor.position.set(0, 0.655, 0);
    g.add(drawerBayFloor);

    const lowerMidShelf = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.024, lenZ - 0.08), cabinetWoodMat);
    lowerMidShelf.position.set(-0.03, 0.36, 0);
    g.add(lowerMidShelf);

    // Minor atmospheric non-puzzle props inside a couple of lower cabinets
    if (sectionTag === 'west_n') {
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.16, 12), dustyGlassMat);
      jar.position.set(-0.08, 0.452, -0.38);
      g.add(jar);
      const jarLid = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.02, 12), rustIronMat);
      jarLid.position.set(-0.08, 0.54, -0.38);
      g.add(jarLid);
    } else {
      const tin = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.13, 12), copperMat);
      tin.position.set(-0.06, 0.145, 0.36);
      g.add(tin);
    }

    const top = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.045, lenZ + 0.02), stoneCounterMat);
    top.position.y = 0.882;
    g.add(top);

    // 2 Top Interactive Sliding Counter Drawers per base cabinet (starting CLOSED)
    const drawerCount = 2;
    const drawerW = (lenZ - 0.14) / drawerCount;
    for (let i = 0; i < drawerCount; i++) {
      const dz = i === 0 ? -lenZ * 0.25 : lenZ * 0.25;
      const drawerId = `${sectionTag}_drawer_${i + 1}`;
      const baseX = 0.355;
      const pullDist = 0.34;

      const drawerGroup = new THREE.Group();
      drawerGroup.position.set(baseX, 0.758, dz);
      g.add(drawerGroup);

      // Hollow open-topped wooden tray extending inward (-X)
      const innerW = drawerW - 0.06;
      const trayBottom = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.014, innerW), cabinetWoodMat);
      trayBottom.position.set(-0.18, -0.056, 0);
      drawerGroup.add(trayBottom);

      const traySideL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.105, 0.016), cabinetWoodMat);
      traySideL.position.set(-0.18, -0.008, -innerW * 0.5 + 0.008);
      drawerGroup.add(traySideL);

      const traySideR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.105, 0.016), cabinetWoodMat);
      traySideR.position.set(-0.18, -0.008, innerW * 0.5 - 0.008);
      drawerGroup.add(traySideR);

      const trayBack = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.105, innerW - 0.02), cabinetWoodMat);
      trayBack.position.set(-0.352, -0.008, 0);
      drawerGroup.add(trayBack);

      const face = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.155, drawerW), darkWalnutMat);
      drawerGroup.add(face);

      const handle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.007, 0.007, 0.1, 8),
        tarnishedBrassMat,
      );
      handle.rotation.x = Math.PI / 2;
      handle.position.set(0.02, 0, 0);
      drawerGroup.add(handle);

      // Tight front-face raycast proxy so open interior stays unobstructed for items inside
      const drawerProxy = new THREE.Mesh(
        new THREE.BoxGeometry(0.075, 0.16, drawerW - 0.02),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      drawerProxy.position.set(0.025, 0, 0);
      registerPropTarget(drawerProxy, 'kitchen_drawer');
      drawerProxy.userData.kitchenContainerId = drawerId;
      drawerGroup.add(drawerProxy);
      interactables.push(drawerProxy);

      // Relocated Collectable Morse Code Cipher Sheet hidden ONLY inside west_n_drawer_2!
      if (drawerId === MORSE_DRAWER_ID) {
        const notebookTex = createKitchenNotebookTexture(localTextures);
        const morseSheetGroup = new THREE.Group();
        morseSheetGroup.position.set(-0.165, -0.044, 0.01);
        morseSheetGroup.rotation.y = Math.PI / 2 - 0.08;
        morseSheetGroup.visible = false;
        drawerGroup.add(morseSheetGroup);
        morseSheetGroupRef = morseSheetGroup;

        const sheetBacking = new THREE.Mesh(
          new THREE.BoxGeometry(0.21, 0.004, 0.24),
          new THREE.MeshStandardMaterial({ color: 0xb9aa8c, roughness: 0.9, metalness: 0.0 }),
        );
        sheetBacking.position.y = -0.002;
        morseSheetGroup.add(sheetBacking);

        const morseGeo = new THREE.PlaneGeometry(0.205, 0.235, 6, 8);
        const mPos = morseGeo.attributes.position;
        for (let k = 0; k < mPos.count; k++) {
          const px = mPos.getX(k);
          const py = mPos.getY(k);
          mPos.setZ(k, Math.sin(px * 16) * 0.0014 + Math.cos(py * 12) * 0.0014);
        }
        morseGeo.computeVertexNormals();

        const morseMat = new THREE.MeshStandardMaterial({
          map: notebookTex,
          roughness: 0.88,
          metalness: 0.0,
          emissive: new THREE.Color(0x282015),
          emissiveMap: notebookTex,
          emissiveIntensity: 0.16,
        });
        const morseMesh = new THREE.Mesh(morseGeo, morseMat);
        morseMesh.rotation.x = -Math.PI / 2;
        morseMesh.position.y = 0.002;
        morseSheetGroup.add(morseMesh);

        const morseProxy = new THREE.Mesh(
          new THREE.BoxGeometry(0.27, 0.18, 0.3),
          new THREE.MeshBasicMaterial({ visible: false }),
        );
        morseProxy.position.set(0, 0.06, 0);
        registerPropTarget(morseProxy, 'kitchen_morse_chart');
        morseProxy.userData.lockedByPuzzle = true;
        morseSheetGroup.add(morseProxy);
        interactables.push(morseProxy);
        morseProxyRef = morseProxy;
      } else if (drawerId === 'west_s_drawer_1') {
        // Minor non-puzzle decorative wooden rolling pin inside one empty drawer
        const pinBody = new THREE.Mesh(
          new THREE.CylinderGeometry(0.022, 0.022, 0.28, 10),
          butcherTopMat,
        );
        pinBody.rotation.x = Math.PI / 2;
        pinBody.rotation.z = 0.14;
        pinBody.position.set(-0.17, -0.028, 0.02);
        drawerGroup.add(pinBody);
      }

      drawerAnimators.push({
        group: drawerGroup,
        axis: 'x',
        dir: 1,
        basePos: baseX,
        phaseOffset: (zCenter + i * 0.65) * 1.1,
        maxPull: 0.24,
      });

      interactiveContainers.set(drawerId, {
        id: drawerId,
        kind: 'drawer',
        isOpen: false,
        openProgress: 0,
        soundTarget: drawerGroup,
        applyTransform: (ratio) => {
          drawerGroup.position.x = baseX + ratio * pullDist;
        },
      });
    }

    // 2 Lower Interactive Hinged Cabinet Doors beneath the counter drawers (starting CLOSED)
    const doorCount = 2;
    const doorW = (lenZ - 0.08 * (doorCount + 1)) / doorCount;
    for (let i = 0; i < doorCount; i++) {
      const dz = -lenZ * 0.5 + 0.08 + doorW * 0.5 + i * (doorW + 0.08);
      const isLeftHinge = i % 2 === 0;
      const hingeZ = dz + (isLeftHinge ? -doorW * 0.5 : doorW * 0.5);
      const localDoorZ = isLeftHinge ? doorW * 0.5 : -doorW * 0.5;
      const localHandleZ = isLeftHinge ? doorW - 0.09 : -(doorW - 0.09);
      const cabId = `${sectionTag}_cab_${i + 1}`;
      const openSign = isLeftHinge ? 1 : -1;

      const doorPivot = new THREE.Group();
      doorPivot.position.set(0.355, 0, hingeZ);
      g.add(doorPivot);

      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(0.024, 0.56, doorW),
        darkWalnutMat,
      );
      panel.position.set(0, 0.365, localDoorZ);
      doorPivot.add(panel);

      const handle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.008, 0.008, 0.085, 8),
        tarnishedBrassMat,
      );
      handle.position.set(0.02, 0.48, localHandleZ);
      doorPivot.add(handle);

      const cabProxy = new THREE.Mesh(
        new THREE.BoxGeometry(0.075, 0.57, doorW - 0.02),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      cabProxy.position.set(0.02, 0.365, localDoorZ);
      registerPropTarget(cabProxy, 'kitchen_cabinet');
      cabProxy.userData.kitchenContainerId = cabId;
      doorPivot.add(cabProxy);
      interactables.push(cabProxy);

      cabinetDoorAnimators.push({
        pivot: doorPivot,
        baseRotY: 0,
        openSign,
        phaseOffset: (zCenter + i * 0.7) * 1.15,
        maxOpen: 0.78,
      });

      interactiveContainers.set(cabId, {
        id: cabId,
        kind: 'cabinet',
        isOpen: false,
        openProgress: 0,
        soundTarget: doorPivot,
        applyTransform: (ratio) => {
          doorPivot.rotation.y = openSign * ratio * 1.42;
        },
      });
    }

    cabRunGroup.add(g);
  };

  buildBaseCabinet(-17.28, 1.56, 'west_n');
  buildBaseCabinet(-14.52, 1.56, 'west_s');

  // Under-sink hollow cabinet base + Recessed Rusted Cast-Iron Sink Basin (Z: -16.5 .. -15.3)
  const sinkGroup = new THREE.Group();
  sinkGroup.position.set(0.36, 0, sinkCenterZ);
  cabRunGroup.add(sinkGroup);

  const underSinkBack = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.64, 1.18), cavityWoodMat);
  underSinkBack.position.set(-0.32, 0.32, 0);
  sinkGroup.add(underSinkBack);
  const underSinkFloor = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.06, 1.14), cavityWoodMat);
  underSinkFloor.position.set(0, 0.03, 0);
  sinkGroup.add(underSinkFloor);
  [-0.57, 0.57].forEach((sz) => {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.64, 0.04), cabinetWoodMat);
    side.position.set(0, 0.32, sz);
    sinkGroup.add(side);
  });
  // Rusted under-sink drain pipe visible when opening the twin under-sink doors
  const underPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.6, 10), rustIronMat);
  underPipe.position.set(0.02, 0.34, 0);
  sinkGroup.add(underPipe);

  // Interactive hinged under-sink recessed twin doors (starting CLOSED)
  [-0.27, 0.27].forEach((dz, idx) => {
    const isLeftHinge = dz < 0;
    const doorW = 0.48;
    const hingeZ = dz + (isLeftHinge ? -doorW * 0.5 : doorW * 0.5);
    const localDoorZ = isLeftHinge ? doorW * 0.5 : -doorW * 0.5;
    const localKnobZ = isLeftHinge ? doorW - 0.08 : -(doorW - 0.08);
    const cabId = idx === 0 ? 'sink_cab_left' : 'sink_cab_right';
    const openSign = isLeftHinge ? 1 : -1;

    const doorPivot = new THREE.Group();
    doorPivot.position.set(0.345, 0, hingeZ);
    sinkGroup.add(doorPivot);

    const door = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.52, doorW), darkWalnutMat);
    door.position.set(0, 0.32, localDoorZ);
    doorPivot.add(door);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), tarnishedBrassMat);
    knob.position.set(0.02, 0.44, localKnobZ);
    doorPivot.add(knob);

    const cabProxy = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.52, doorW - 0.02),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    cabProxy.position.set(0.02, 0.32, localDoorZ);
    registerPropTarget(cabProxy, 'kitchen_cabinet');
    cabProxy.userData.kitchenContainerId = cabId;
    doorPivot.add(cabProxy);
    interactables.push(cabProxy);

    cabinetDoorAnimators.push({
      pivot: doorPivot,
      baseRotY: 0,
      openSign,
      phaseOffset: 0.95 + idx * 1.4,
      maxOpen: 0.85,
    });

    interactiveContainers.set(cabId, {
      id: cabId,
      kind: 'cabinet',
      isOpen: false,
      openProgress: 0,
      soundTarget: doorPivot,
      applyTransform: (ratio) => {
        doorPivot.rotation.y = openSign * ratio * 1.38;
      },
    });
  });

  // Cast-iron sink walls surrounding an actual sunken basin cavity (Y: 0.64 .. 0.90)
  const sinkRimMat = new THREE.MeshStandardMaterial({
    color: 0x3b312a,
    roughness: 0.76,
    metalness: 0.48,
  });
  const sinkBottomMat = new THREE.MeshStandardMaterial({
    color: 0x261d17,
    roughness: 0.62,
    metalness: 0.42,
  });

  // Basin floor slab
  const basinFloor = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.04, 1.16), sinkBottomMat);
  basinFloor.position.y = 0.66;
  sinkGroup.add(basinFloor);

  // Four thick rim/wall cheeks creating the sunken sink bowl
  const basinBack = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 1.2), sinkRimMat);
  basinBack.position.set(-0.29, 0.78, 0);
  sinkGroup.add(basinBack);
  const basinFront = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.26, 1.2), sinkRimMat);
  basinFront.position.set(0.31, 0.78, 0);
  sinkGroup.add(basinFront);
  const basinLeft = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.26, 0.14), sinkRimMat);
  basinLeft.position.set(0, 0.78, -0.53);
  sinkGroup.add(basinLeft);
  const basinRight = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.26, 0.14), sinkRimMat);
  basinRight.position.set(0, 0.78, 0.53);
  sinkGroup.add(basinRight);

  // Standing shallow dark water puddle at bottom of basin
  const puddleMat = new THREE.MeshStandardMaterial({
    color: 0x111a1b,
    roughness: 0.12,
    metalness: 0.22,
    transparent: true,
    opacity: 0.72,
  });
  const puddle = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.9), puddleMat);
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.set(0.02, 0.684, 0);
  sinkGroup.add(puddle);

  // Dark Drain Recess + Brass Stairwell Key glinting beneath Rusted Grate!
  const drainHole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.064, 0.03, 18),
    new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.95 }),
  );
  drainHole.position.set(0.02, 0.676, 0);
  sinkGroup.add(drainHole);

  // Visible glinting Brass Stairwell Key wedged down inside the drain beneath the grate
  const drainKeyGroup = new THREE.Group();
  drainKeyGroup.position.set(0.02, 0.684, 0.005);
  drainKeyGroup.rotation.set(0.22, 0.65, 0.18);
  const drainKeyMat = new THREE.MeshStandardMaterial({
    color: 0xd4a44a,
    roughness: 0.22,
    metalness: 0.94,
    emissive: new THREE.Color(0xd99b3c),
    emissiveIntensity: 0.24,
  });
  const keyBow = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.004, 8, 16), drainKeyMat);
  keyBow.position.x = -0.022;
  drainKeyGroup.add(keyBow);
  const keyShank = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0035, 0.055, 10), drainKeyMat);
  keyShank.rotation.z = Math.PI / 2;
  keyShank.position.x = 0.012;
  drainKeyGroup.add(keyShank);
  const keyBit = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.014, 0.004), drainKeyMat);
  keyBit.position.set(0.032, -0.007, 0);
  drainKeyGroup.add(keyBit);
  sinkGroup.add(drainKeyGroup);

  // Rusted metallic drain rim & narrow iron grate bars sitting over the key (pried aside with Crowbar)
  const drainGrateGroup = new THREE.Group();
  drainGrateGroup.position.set(0.02, 0.692, 0);
  sinkGroup.add(drainGrateGroup);

  const drainCollar = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.009, 8, 18), rustIronMat);
  drainCollar.rotation.x = Math.PI / 2;
  drainGrateGroup.add(drainCollar);
  [-0.034, 0, 0.034].forEach((offset) => {
    const barA = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.007, 0.008), rustIronMat);
    barA.position.set(0, 0.002, offset);
    drainGrateGroup.add(barA);
  });
  const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.007, 0.125), rustIronMat);
  crossBar.position.set(0, 0.002, 0);
  drainGrateGroup.add(crossBar);

  // In-basin 3D Crowbar mesh animated during the ~4.0s Key-Retrieval Mini-Sequence
  const sinkPryCrowbarGroup = new THREE.Group();
  sinkPryCrowbarGroup.visible = false;
  sinkPryCrowbarGroup.position.set(0.03, 0.695, 0.015);
  sinkGroup.add(sinkPryCrowbarGroup);

  const pryShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.013, 0.56, 8),
    darkIronMat,
  );
  pryShaft.position.set(0.14, 0.24, 0.05);
  pryShaft.rotation.z = -0.46;
  pryShaft.rotation.x = 0.18;
  sinkPryCrowbarGroup.add(pryShaft);

  const pryHook = new THREE.Mesh(
    new THREE.TorusGeometry(0.038, 0.011, 8, 14, Math.PI * 0.82),
    rustIronMat,
  );
  pryHook.position.set(0.018, 0.024, 0.004);
  pryHook.rotation.set(0.2, 0.35, -2.4);
  sinkPryCrowbarGroup.add(pryHook);

  const pryClawTip = new THREE.Mesh(
    new THREE.BoxGeometry(0.034, 0.008, 0.016),
    rustIronMat,
  );
  pryClawTip.position.set(-0.008, 0.004, 0);
  pryClawTip.rotation.z = 0.38;
  sinkPryCrowbarGroup.add(pryClawTip);

  // Curved Gooseneck Faucet & Cross Handles (Composite TubeGeometry + Cylinders)
  const faucetCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.27, 0.9, 0),
    new THREE.Vector3(-0.27, 1.18, 0),
    new THREE.Vector3(-0.14, 1.24, 0),
    new THREE.Vector3(0.02, 1.16, 0),
  ]);
  const faucetPipe = new THREE.Mesh(
    new THREE.TubeGeometry(faucetCurve, 18, 0.016, 10, false),
    tarnishedBrassMat,
  );
  sinkGroup.add(faucetPipe);

  const faucetBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.034, 0.04, 12),
    rustIronMat,
  );
  faucetBase.position.set(-0.27, 0.92, 0);
  sinkGroup.add(faucetBase);

  [-0.14, 0.14].forEach((hz) => {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.07, 10), tarnishedBrassMat);
    stem.position.set(-0.27, 0.935, hz);
    sinkGroup.add(stem);
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.012, 0.012), rustIronMat);
    bar1.position.set(-0.27, 0.975, hz);
    sinkGroup.add(bar1);
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.07), rustIronMat);
    bar2.position.set(-0.27, 0.975, hz);
    sinkGroup.add(bar2);
  });

  // Animated Water Drop & Expanding Surface Ripple Ring
  const dropMat = new THREE.MeshStandardMaterial({
    color: 0xaad4e2,
    roughness: 0.08,
    metalness: 0.15,
    transparent: true,
    opacity: 0.85,
  });
  const waterDrop = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 10), dropMat);
  waterDrop.scale.set(0.85, 1.35, 0.85);
  waterDrop.position.set(0.02, 1.14, 0);
  sinkGroup.add(waterDrop);

  const rippleMat = new THREE.MeshBasicMaterial({
    color: 0x9fc2cc,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const waterRipple = new THREE.Mesh(new THREE.RingGeometry(0.018, 0.028, 20), rippleMat);
  waterRipple.rotation.x = -Math.PI / 2;
  waterRipple.position.set(0.02, 0.688, 0);
  sinkGroup.add(waterRipple);

  // Dedicated 3D HRTF audio anchor right at the dripping faucet basin & damp under-sink pipe
  const dripAudioAnchor = new THREE.Object3D();
  dripAudioAnchor.name = 'KitchenSinkWaterDripAnchor';
  dripAudioAnchor.position.set(0.02, 0.72, 0);
  sinkGroup.add(dripAudioAnchor);

  // Sink Drain Inspect Proxy
  const sinkProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.56, 1.18),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  sinkProxy.position.set(0.06, 0.88, 0);
  registerPropTarget(sinkProxy, 'kitchen_sink_drain');
  sinkGroup.add(sinkProxy);
  interactables.push(sinkProxy);

  // Upper Hanging Wooden Cabinets along West Wall (hollow carcasses + interactive glass doors, starting CLOSED)
  [
    { cz: -17.28, tag: 'upper_cab_n' },
    { cz: -14.52, tag: 'upper_cab_s' },
  ].forEach(({ cz, tag }) => {
    const upperCab = new THREE.Group();
    upperCab.position.set(0.22, 1.72, cz);

    const uBack = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.86, 1.48), cavityWoodMat);
    uBack.position.set(-0.195, 0.43, 0);
    upperCab.add(uBack);
    const uBottom = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.036, 1.48), cabinetWoodMat);
    uBottom.position.set(0, 0.018, 0);
    upperCab.add(uBottom);
    const uTop = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.036, 1.48), cabinetWoodMat);
    uTop.position.set(0, 0.842, 0);
    upperCab.add(uTop);
    const uMidShelf = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.024, 1.4), cabinetWoodMat);
    uMidShelf.position.set(-0.02, 0.42, 0);
    upperCab.add(uMidShelf);
    [-0.72, 0.72].forEach((uz) => {
      const uSide = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.86, 0.04), cabinetWoodMat);
      uSide.position.set(0, 0.43, uz);
      upperCab.add(uSide);
    });

    // Atmospheric dusty stoneware bowl inside one upper cabinet
    if (tag === 'upper_cab_n') {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.055, 0.06, 14), stoneCounterMat);
      bowl.position.set(-0.02, 0.066, -0.32);
      upperCab.add(bowl);
    }

    // Crown trim & interactive dusty glass twin doors
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 1.54), darkWalnutMat);
    crown.position.y = 0.88;
    upperCab.add(crown);

    [-0.36, 0.36].forEach((dz, idx) => {
      const isLeftHinge = dz < 0;
      const doorW = 0.56;
      const hingeZ = dz + (isLeftHinge ? -doorW * 0.5 : doorW * 0.5);
      const localDoorZ = isLeftHinge ? doorW * 0.5 : -doorW * 0.5;
      const localPullZ = isLeftHinge ? doorW - 0.06 : -(doorW - 0.06);
      const cabId = `${tag}_${idx + 1}`;
      const openSign = isLeftHinge ? 1 : -1;

      const doorPivot = new THREE.Group();
      doorPivot.position.set(0.215, 0, hingeZ);
      upperCab.add(doorPivot);

      const glass = new THREE.Mesh(new THREE.PlaneGeometry(doorW, 0.66), dustyGlassMat);
      glass.rotation.y = Math.PI / 2;
      glass.position.set(0, 0.43, localDoorZ);
      doorPivot.add(glass);

      const stile = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.68, 0.036), darkWalnutMat);
      stile.position.set(0, 0.43, isLeftHinge ? doorW - 0.018 : -(doorW - 0.018));
      doorPivot.add(stile);

      const pull = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), tarnishedBrassMat);
      pull.position.set(0.016, 0.32, localPullZ);
      doorPivot.add(pull);

      const upperProxy = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.68, doorW - 0.02),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      upperProxy.position.set(0.02, 0.43, localDoorZ);
      registerPropTarget(upperProxy, 'kitchen_cabinet');
      upperProxy.userData.kitchenContainerId = cabId;
      doorPivot.add(upperProxy);
      interactables.push(upperProxy);

      cabinetDoorAnimators.push({
        pivot: doorPivot,
        baseRotY: 0,
        openSign,
        phaseOffset: 2.1 + (cz + idx * 0.6),
        maxOpen: 0.92,
      });

      interactiveContainers.set(cabId, {
        id: cabId,
        kind: 'cabinet',
        isOpen: false,
        openProgress: 0,
        soundTarget: doorPivot,
        applyTransform: (ratio) => {
          doorPivot.rotation.y = openSign * ratio * 1.35;
        },
      });
    });
    cabRunGroup.add(upperCab);
  });

  // West Cabinet Counter Collider
  colliders.push({
    minX: MIN_X,
    maxX: MIN_X + 0.78,
    minZ: -18.12,
    maxZ: -13.68,
  });

  // ── 3. Central Wooden Kitchen Counter + Dead Radio + Note + Morse Chart ──
  const counterX = 4.5;
  const counterZ = -15.8;
  const counterGroup = new THREE.Group();
  counterGroup.position.set(counterX, FLOOR_Y, counterZ);
  kitchenGroup.add(counterGroup);

  const cW = 2.18;
  const cD = 0.94;
  const cH = 0.9;

  // Butcher-block countertop slab
  const cTop = new THREE.Mesh(new THREE.BoxGeometry(cW, 0.07, cD), butcherTopMat);
  cTop.position.y = cH - 0.035;
  cTop.receiveShadow = true;
  counterGroup.add(cTop);

  // Apron frame beneath top
  const cApron = new THREE.Mesh(new THREE.BoxGeometry(cW - 0.14, 0.14, cD - 0.14), cabinetWoodMat);
  cApron.position.y = cH - 0.14;
  counterGroup.add(cApron);

  // Four interactive center table drawers (ALL start CLOSED; Morse sheet relocated to west counter drawer)
  [
    { id: 'island_drawer_sw', x: -0.48, dir: 1, phase: 0.25 },
    { id: 'island_drawer_se', x: 0.48, dir: 1, phase: 1.55 },
    { id: 'island_drawer_nw', x: -0.48, dir: -1, phase: 0.9 },
    { id: 'island_drawer_ne', x: 0.48, dir: -1, phase: 2.15 },
  ].forEach((dCfg) => {
    const baseClosedZ = dCfg.dir * (cD * 0.5 - 0.068);
    const pullDist = 0.28;
    const drawerGroup = new THREE.Group();
    drawerGroup.position.set(dCfg.x, cH - 0.14, baseClosedZ);
    counterGroup.add(drawerGroup);

    // Open-topped hollow wooden drawer tray (all center table drawers are empty / minor clutter only)
    const trayDepth = 0.26;
    const inwardZ = -dCfg.dir * (trayDepth * 0.5);
    const trayBottom = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.014, trayDepth), cabinetWoodMat);
    trayBottom.position.set(0, -0.044, inwardZ);
    drawerGroup.add(trayBottom);

    const trayLeft = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.095, trayDepth), cabinetWoodMat);
    trayLeft.position.set(-0.332, -0.002, inwardZ);
    drawerGroup.add(trayLeft);

    const trayRight = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.095, trayDepth), cabinetWoodMat);
    trayRight.position.set(0.332, -0.002, inwardZ);
    drawerGroup.add(trayRight);

    const trayBack = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.095, 0.016), cabinetWoodMat);
    trayBack.position.set(0, -0.002, -dCfg.dir * (trayDepth - 0.008));
    drawerGroup.add(trayBack);

    // Tiny non-puzzle decorative rusted spoon inside one island drawer
    if (dCfg.id === 'island_drawer_se') {
      const spoonHandle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.004, 0.012), rustIronMat);
      spoonHandle.position.set(0.06, -0.032, inwardZ);
      spoonHandle.rotation.y = 0.28;
      drawerGroup.add(spoonHandle);
      const spoonBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.005, 10), rustIronMat);
      spoonBowl.position.set(-0.015, -0.032, inwardZ + 0.02);
      drawerGroup.add(spoonBowl);
    }

    const face = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.115, 0.02), darkWalnutMat);
    drawerGroup.add(face);

    const pull = new THREE.Mesh(
      new THREE.CylinderGeometry(0.007, 0.007, 0.095, 8),
      tarnishedBrassMat,
    );
    pull.rotation.z = Math.PI / 2;
    pull.position.z = dCfg.dir * 0.016;
    drawerGroup.add(pull);

    const islandDrawerProxy = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.135, 0.08),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    islandDrawerProxy.position.set(0, 0, dCfg.dir * 0.025);
    registerPropTarget(islandDrawerProxy, 'kitchen_drawer');
    islandDrawerProxy.userData.kitchenContainerId = dCfg.id;
    drawerGroup.add(islandDrawerProxy);
    interactables.push(islandDrawerProxy);

    drawerAnimators.push({
      group: drawerGroup,
      axis: 'z',
      dir: dCfg.dir,
      basePos: baseClosedZ,
      phaseOffset: dCfg.phase,
      maxPull: 0.26,
    });

    interactiveContainers.set(dCfg.id, {
      id: dCfg.id,
      kind: 'drawer',
      isOpen: false,
      openProgress: 0,
      soundTarget: drawerGroup,
      applyTransform: (ratio) => {
        drawerGroup.position.z = baseClosedZ + dCfg.dir * ratio * pullDist;
      },
    });
  });

  // Four heavy square wooden legs
  [
    [-cW * 0.5 + 0.1, -cD * 0.5 + 0.1],
    [cW * 0.5 - 0.1, -cD * 0.5 + 0.1],
    [-cW * 0.5 + 0.1, cD * 0.5 - 0.1],
    [cW * 0.5 - 0.1, cD * 0.5 - 0.1],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, cH - 0.07, 0.09), darkWalnutMat);
    leg.position.set(lx, (cH - 0.07) * 0.5, lz);
    counterGroup.add(leg);
  });

  // Lower slatted storage shelf + tarnished copper pot & stoneware pitcher
  const lowerShelf = new THREE.Mesh(new THREE.BoxGeometry(cW - 0.18, 0.04, cD - 0.18), cabinetWoodMat);
  lowerShelf.position.y = 0.24;
  counterGroup.add(lowerShelf);

  const potBody = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.18, 16), copperMat);
  potBody.position.set(-0.56, 0.35, 0.04);
  counterGroup.add(potBody);
  const potLid = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 16), tarnishedBrassMat);
  potLid.position.set(-0.56, 0.45, 0.04);
  counterGroup.add(potLid);

  const jugBody = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 0.26, 14), stoneCounterMat);
  jugBody.position.set(0.45, 0.39, -0.06);
  counterGroup.add(jugBody);

  // Central Counter Collider
  colliders.push({
    minX: counterX - cW * 0.5 - 0.04,
    maxX: counterX + cW * 0.5 + 0.04,
    minZ: counterZ - cD * 0.5 - 0.04,
    maxZ: counterZ + cD * 0.5 + 0.04,
  });

  // ── 3A. Interactive Antique Table Radio-Cassette on Counter (Right side) ──
  const radioGroup = new THREE.Group();
  radioGroup.position.set(0.68, cH, -0.04);
  radioGroup.rotation.y = -0.34;
  counterGroup.add(radioGroup);

  // 3D spatial audio anchor directly at the radio's speaker grille for morse_0930.mp3
  const radioAudioAnchor = new THREE.Object3D();
  radioAudioAnchor.name = 'KitchenRadioAudioAnchor';
  radioAudioAnchor.position.set(-0.075, 0.145, 0.12);
  radioGroup.add(radioAudioAnchor);

  const bakeliteMat = new THREE.MeshStandardMaterial({
    color: 0x2f1d14,
    roughness: 0.46,
    metalness: 0.12,
  });
  const radioBody = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.22), bakeliteMat);
  radioBody.position.y = 0.13;
  radioGroup.add(radioBody);

  const radioBaseTrim = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.028, 0.24), darkWalnutMat);
  radioBaseTrim.position.y = 0.014;
  radioGroup.add(radioBaseTrim);

  // Slatted speaker grille
  const grilleCloth = new THREE.Mesh(
    new THREE.PlaneGeometry(0.21, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x62543e, roughness: 0.94 }),
  );
  grilleCloth.position.set(-0.075, 0.145, 0.112);
  radioGroup.add(grilleCloth);
  for (let i = 0; i < 4; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.215, 0.009, 0.01), tarnishedBrassMat);
    slat.position.set(-0.075, 0.095 + i * 0.032, 0.114);
    radioGroup.add(slat);
  }

  // Frequency dial window (subtly glows warm amber when cassette tape plays)
  const dialFrame = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.075, 0.012), tarnishedBrassMat);
  dialFrame.position.set(0.115, 0.18, 0.11);
  radioGroup.add(dialFrame);
  const radioDialMat = new THREE.MeshStandardMaterial({
    color: 0x1d201c,
    emissive: new THREE.Color(0xcf8430),
    emissiveIntensity: 0,
    roughness: 0.28,
    metalness: 0.15,
  });
  const dialGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.118, 0.058), radioDialMat);
  dialGlass.position.set(0.115, 0.18, 0.117);
  radioGroup.add(dialGlass);

  // Cassette tape deck slot bay on front-right panel + inserted tape indicator plate
  const deckSlotFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.132, 0.052, 0.012),
    new THREE.MeshStandardMaterial({ color: 0x161413, roughness: 0.72, metalness: 0.2 }),
  );
  deckSlotFrame.position.set(0.115, 0.106, 0.109);
  radioGroup.add(deckSlotFrame);

  const insertedCassetteMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.112, 0.034, 0.014),
    new THREE.MeshStandardMaterial({ color: 0xcab998, roughness: 0.78, metalness: 0.06 }),
  );
  insertedCassetteMesh.position.set(0.115, 0.106, 0.113);
  insertedCassetteMesh.visible = false;
  radioGroup.add(insertedCassetteMesh);

  // Dual Bakelite/brass tuning knobs
  [0.075, 0.155].forEach((kx) => {
    const knob = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.02, 0.022, 14),
      tarnishedBrassMat,
    );
    knob.rotation.x = Math.PI / 2;
    knob.position.set(kx, 0.054, 0.118);
    radioGroup.add(knob);
  });

  const radioProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.32, 0.3),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  radioProxy.position.y = 0.15;
  registerPropTarget(radioProxy, 'kitchen_radio');
  radioGroup.add(radioProxy);
  interactables.push(radioProxy);

  // ── 4. North Wall: Interactive Antique Grandfather Clock (09:30 -> Iron Crowbar) ──
  const clockPuzzle = createGrandfatherClockController(3, 25);
  const sinkPuzzle = createSinkDrainController();
  const clockX = 4.5;
  const clockZ = MIN_Z + 0.38;
  clockPuzzle.setClockSpatialPosition(clockX, FLOOR_Y + 1.85, clockZ);
  const clockGroup = new THREE.Group();
  clockGroup.position.set(clockX, FLOOR_Y, clockZ);
  kitchenGroup.add(clockGroup);

  const clockAudioAnchor = new THREE.Object3D();
  clockAudioAnchor.name = 'KitchenClockAudioAnchor';
  clockAudioAnchor.position.set(0, 1.85, 0.14);
  clockGroup.add(clockAudioAnchor);

  const clockDialWorldPos = new THREE.Vector3(clockX, FLOOR_Y + 2.12, clockZ + 0.22);
  const clockFocusCamPos = new THREE.Vector3(clockX, FLOOR_Y + 2.1, clockZ + 0.96);

  // Stepped carved plinth base
  const plinthLower = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.5), darkWalnutMat);
  plinthLower.position.y = 0.07;
  clockGroup.add(plinthLower);

  const plinthBody = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.42, 0.44), darkWalnutMat);
  plinthBody.position.y = 0.35;
  clockGroup.add(plinthBody);

  const plinthMold = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.06, 0.48), cabinetWoodMat);
  plinthMold.position.y = 0.59;
  clockGroup.add(plinthMold);

  // Tall waist trunk housing pendulum, brass weights & hidden Iron Crowbar compartment
  const waistBack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.18, 0.06), darkWalnutMat);
  waistBack.position.set(0, 1.21, -0.17);
  clockGroup.add(waistBack);
  [-0.25, 0.25].forEach((sx) => {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.18, 0.4), darkWalnutMat);
    side.position.set(sx, 1.21, 0);
    clockGroup.add(side);
  });

  // Pivoted Brass Pendulum hanging inside waist cavity
  const pendulumPivot = new THREE.Group();
  pendulumPivot.position.set(0, 1.75, -0.04);
  clockGroup.add(pendulumPivot);

  const pendRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.006, 0.006, 0.86, 8),
    tarnishedBrassMat,
  );
  pendRod.position.set(0, -0.43, 0);
  pendulumPivot.add(pendRod);
  const pendBob = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.085, 0.024, 20),
    tarnishedBrassMat,
  );
  pendBob.rotation.x = Math.PI / 2;
  pendBob.position.set(0, -0.87, 0);
  pendulumPivot.add(pendBob);

  [-0.12, 0.12].forEach((wx, idx) => {
    const chain = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0025, 0.0025, 0.62, 6),
      darkIronMat,
    );
    chain.position.set(wx, 1.44, -0.1);
    clockGroup.add(chain);
    const weight = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 0.19, 12),
      tarnishedBrassMat,
    );
    weight.position.set(wx, 1.08 + idx * 0.07, -0.1);
    clockGroup.add(weight);
  });

  // Composite 3D Iron Crowbar (دیلم آهنی) hidden inside the lower clock cabinet!
  const crowbarMat = new THREE.MeshStandardMaterial({
    color: 0x3b3532,
    roughness: 0.46,
    metalness: 0.86,
    emissive: new THREE.Color(0x523b24),
    emissiveIntensity: 0.08,
  });
  const crowbarTipMat = new THREE.MeshStandardMaterial({
    color: 0x766c63,
    roughness: 0.34,
    metalness: 0.92,
    emissive: new THREE.Color(0x6e5232),
    emissiveIntensity: 0.14,
  });

  const crowbarGroup = new THREE.Group();
  crowbarGroup.position.set(0.11, 0.64, 0.05);
  crowbarGroup.rotation.set(0.08, -0.35, -0.12);
  clockGroup.add(crowbarGroup);

  const cbShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.014, 0.66, 8), crowbarMat);
  cbShaft.position.y = 0.36;
  crowbarGroup.add(cbShaft);

  // Curved swan-neck hooked pry claw at top
  const clawCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.68, 0),
    new THREE.Vector3(0.018, 0.77, 0),
    new THREE.Vector3(0.082, 0.79, 0),
    new THREE.Vector3(0.115, 0.73, 0),
  ]);
  const cbNeck = new THREE.Mesh(new THREE.TubeGeometry(clawCurve, 14, 0.012, 8, false), crowbarMat);
  crowbarGroup.add(cbNeck);

  // Split beveled claw prongs
  [-0.008, 0.008].forEach((cz) => {
    const prong = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.009, 0.009), crowbarTipMat);
    prong.position.set(0.122, 0.718, cz);
    prong.rotation.z = -0.82;
    crowbarGroup.add(prong);
  });

  // Flat chiseled heel bar at bottom
  const cbHeel = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.08, 0.026), crowbarTipMat);
  cbHeel.position.set(-0.006, 0.03, 0);
  cbHeel.rotation.z = 0.24;
  crowbarGroup.add(cbHeel);

  // Dedicated pickup raycast proxy for the Iron Crowbar (enabled ONLY once lower door opens)
  const crowbarProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.95, 0.36),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  crowbarProxy.position.set(0.06, 1.12, 0.06);
  registerPropTarget(crowbarProxy, 'kitchen_grandfather_clock');
  crowbarProxy.userData.kitchenSubTarget = 'crowbar';
  clockGroup.add(crowbarProxy);
  interactables.push(crowbarProxy);

  // Hinged Lower Wooden Cabinet Door (pivots cleanly outward to the left at X = -0.24)
  const cabinetDoorPivot = new THREE.Group();
  cabinetDoorPivot.position.set(-0.24, 0, 0.195);
  clockGroup.add(cabinetDoorPivot);

  const doorStileL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.14, 0.038), darkWalnutMat);
  doorStileL.position.set(0.028, 1.21, 0);
  cabinetDoorPivot.add(doorStileL);
  const doorStileR = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.14, 0.038), darkWalnutMat);
  doorStileR.position.set(0.452, 1.21, 0);
  cabinetDoorPivot.add(doorStileR);
  const doorRailTop = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.065, 0.038), darkWalnutMat);
  doorRailTop.position.set(0.24, 1.75, 0);
  cabinetDoorPivot.add(doorRailTop);
  const doorRailBot = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.065, 0.038), darkWalnutMat);
  doorRailBot.position.set(0.24, 0.67, 0);
  cabinetDoorPivot.add(doorRailBot);
  const doorLowerPanel = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.022), cabinetWoodMat);
  doorLowerPanel.position.set(0.24, 0.86, 0);
  cabinetDoorPivot.add(doorLowerPanel);
  const waistGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.7), dustyGlassMat);
  waistGlass.position.set(0.24, 1.37, 0);
  cabinetDoorPivot.add(waistGlass);
  const doorLatchKnob = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 10), tarnishedBrassMat);
  doorLatchKnob.position.set(0.445, 1.18, 0.028);
  cabinetDoorPivot.add(doorLatchKnob);

  // Upper Hood / Bonnet housing the Roman-numeral clock face
  const hoodBox = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 0.44), darkWalnutMat);
  hoodBox.position.set(0, 2.11, -0.01);
  clockGroup.add(hoodBox);

  // Twin turned corner colonnettes flanking the dial
  [-0.31, 0.31].forEach((cx) => {
    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.03, 0.58, 12),
      cabinetWoodMat,
    );
    col.position.set(cx, 2.11, 0.21);
    clockGroup.add(col);
  });

  // Brass bezel + Enamel Roman-numeral dial + Real Pivoted Hour & Minute Hands
  const dialBezel = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.018, 10, 28), tarnishedBrassMat);
  dialBezel.position.set(0, 2.12, 0.216);
  clockGroup.add(dialBezel);

  const dialFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.22, 28),
    new THREE.MeshStandardMaterial({
      map: textures.clockFaceColor,
      roughness: 0.58,
      metalness: 0.08,
    }),
  );
  dialFace.position.set(0, 2.12, 0.214);
  clockGroup.add(dialFace);

  const hourHandMat = new THREE.MeshStandardMaterial({
    color: 0x161414,
    roughness: 0.44,
    metalness: 0.82,
    emissive: new THREE.Color(0x9b7a3d),
    emissiveIntensity: 0,
  });
  const minuteHandMat = new THREE.MeshStandardMaterial({
    color: 0x161414,
    roughness: 0.44,
    metalness: 0.82,
    emissive: new THREE.Color(0x9b7a3d),
    emissiveIntensity: 0,
  });

  // Pivoted Hour Hand centered cleanly at spindle (0, 2.12, 0.223)
  const hourHandPivot = new THREE.Group();
  hourHandPivot.position.set(0, 2.12, 0.223);
  clockGroup.add(hourHandPivot);
  const hourShaft = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.115, 0.005), hourHandMat);
  hourShaft.position.y = 0.048;
  hourHandPivot.add(hourShaft);
  const hourSpade = new THREE.Mesh(new THREE.OctahedronGeometry(0.015, 0), hourHandMat);
  hourSpade.scale.set(0.95, 1.35, 0.35);
  hourSpade.position.y = 0.095;
  hourHandPivot.add(hourSpade);

  // Pivoted Minute Hand centered cleanly at spindle (0, 2.12, 0.229)
  const minuteHandPivot = new THREE.Group();
  minuteHandPivot.position.set(0, 2.12, 0.229);
  clockGroup.add(minuteHandPivot);
  const minShaft = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.165, 0.005), minuteHandMat);
  minShaft.position.y = 0.072;
  minuteHandPivot.add(minShaft);
  const minTip = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.028, 4), minuteHandMat);
  minTip.position.y = 0.16;
  minuteHandPivot.add(minTip);

  const centerPin = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 10), tarnishedBrassMat);
  centerPin.position.set(0, 2.12, 0.234);
  clockGroup.add(centerPin);

  // Dedicated warm close-up dial lamp (intensifies only when inspecting the clock face)
  const clockFocusLight = new THREE.PointLight(0xffdca2, 0, 2.8, 1.7);
  clockFocusLight.position.set(clockX, FLOOR_Y + 2.24, clockZ + 0.72);
  clockFocusLight.castShadow = false;
  kitchenGroup.add(clockFocusLight);
  lights.push(clockFocusLight);

  // Arched Gothic Pediment Crown & Turned Brass Finials
  const crownCornice = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.5), darkWalnutMat);
  crownCornice.position.set(0, 2.45, 0);
  clockGroup.add(crownCornice);
  const crownArch = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.26, 0.44, 18, 1, false, 0, Math.PI),
    darkWalnutMat,
  );
  crownArch.rotation.z = Math.PI / 2;
  crownArch.rotation.y = Math.PI / 2;
  crownArch.position.set(0, 2.49, 0);
  clockGroup.add(crownArch);

  [-0.31, 0, 0.31].forEach((fx, i) => {
    const finialY = i === 1 ? 2.79 : 2.55;
    const finial = new THREE.Mesh(
      new THREE.ConeGeometry(0.026, 0.11, 10),
      tarnishedBrassMat,
    );
    finial.position.set(fx, finialY, 0.14);
    clockGroup.add(finial);
  });

  // Grandfather Clock Inspect Proxy & Collider
  const clockProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.84, 2.6, 0.62),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  clockProxy.position.set(0, 1.32, 0.06);
  registerPropTarget(clockProxy, 'kitchen_grandfather_clock');
  clockGroup.add(clockProxy);
  interactables.push(clockProxy);

  colliders.push({
    minX: clockX - 0.44,
    maxX: clockX + 0.44,
    minZ: MIN_Z,
    maxZ: clockZ + 0.32,
  });

  // ── 5. Supporting Persian-Gothic Kitchen Props (Stove, Pantry, Boarded Window) ──
  // Old Cast-Iron Stove + Tarnished Kettle in North-East Corner
  const stoveGroup = new THREE.Group();
  stoveGroup.position.set(6.72, FLOOR_Y, MIN_Z + 0.52);
  kitchenGroup.add(stoveGroup);

  const stoveBody = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.84, 0.72), darkIronMat);
  stoveBody.position.y = 0.42;
  stoveGroup.add(stoveBody);
  [-0.24, 0.24].forEach((bx) => {
    const burner = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.015, 8, 16), rustIronMat);
    burner.rotation.x = Math.PI / 2;
    burner.position.set(bx, 0.855, 0);
    stoveGroup.add(burner);
  });
  const kettle = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 12), copperMat);
  kettle.scale.set(1.05, 0.85, 1.05);
  kettle.position.set(-0.24, 0.94, 0);
  stoveGroup.add(kettle);
  const fluePipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.09, 2.35, 12),
    rustIronMat,
  );
  fluePipe.position.set(0.28, 2.02, -0.22);
  stoveGroup.add(fluePipe);

  colliders.push({
    minX: 6.18,
    maxX: 7.28,
    minZ: MIN_Z,
    maxZ: MIN_Z + 0.96,
  });

  // Boarded-up Damp Kitchen Window on North-West Wall
  const winGroup = new THREE.Group();
  winGroup.position.set(2.65, FLOOR_Y + 1.88, MIN_Z + 0.04);
  kitchenGroup.add(winGroup);
  const winRecess = new THREE.Mesh(
    new THREE.BoxGeometry(1.16, 1.18, 0.05),
    new THREE.MeshStandardMaterial({ color: 0x0b0e11, roughness: 0.9 }),
  );
  winGroup.add(winRecess);
  [-0.36, -0.06, 0.24, 0.46].forEach((py, idx) => {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.16, 0.04), darkWalnutMat);
    plank.position.set(0, py, 0.045);
    plank.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.04;
    winGroup.add(plank);
  });

  // East Wall: Vintage Rusted Refrigerator (with pinned Sink Note & Thumbtack on Door)
  const fridgeGroup = new THREE.Group();
  fridgeGroup.position.set(MAX_X - 0.45, FLOOR_Y, -15.9);
  kitchenGroup.add(fridgeGroup);

  const fridgeAudioAnchor = new THREE.Object3D();
  fridgeAudioAnchor.name = 'KitchenFridgeHumAnchor';
  fridgeAudioAnchor.position.set(0, 0.95, 0);
  fridgeGroup.add(fridgeAudioAnchor);

  const fridgeEnamelTex = createVintageFridgeEnamelTexture(localTextures);
  const fridgeEnamelMat = new THREE.MeshStandardMaterial({
    map: fridgeEnamelTex,
    roughness: 0.56,
    metalness: 0.24,
  });
  const fridgeChromeMat = new THREE.MeshStandardMaterial({
    color: 0xbac0bd,
    roughness: 0.28,
    metalness: 0.9,
  });
  const fridgeGasketMat = new THREE.MeshStandardMaterial({
    color: 0x1b1a18,
    roughness: 0.92,
    metalness: 0.04,
  });

  // Heavy rusted plinth legs & recessed condenser grille
  const fridgeSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 0.86), rustIronMat);
  fridgeSkirt.position.y = 0.07;
  fridgeGroup.add(fridgeSkirt);
  for (let s = 0; s < 4; s++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.012, 0.68), darkIronMat);
    slat.position.set(-0.362, 0.045 + s * 0.025, 0);
    fridgeGroup.add(slat);
  }

  // Main vintage cream enamel cabinet body & rounded top cap
  const fridgeBody = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.62, 0.88), fridgeEnamelMat);
  fridgeBody.position.y = 0.95;
  fridgeGroup.add(fridgeBody);

  const fridgeTopCap = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.07, 0.84), fridgeEnamelMat);
  fridgeTopCap.position.y = 1.79;
  fridgeGroup.add(fridgeTopCap);

  // Rusted bottom trim & dark rubber gasket seal along front edge
  const fridgeRustBand = new THREE.Mesh(new THREE.BoxGeometry(0.73, 0.06, 0.89), rustIronMat);
  fridgeRustBand.position.y = 0.16;
  fridgeGroup.add(fridgeRustBand);

  const fridgeGasket = new THREE.Mesh(new THREE.BoxGeometry(0.022, 1.54, 0.85), fridgeGasketMat);
  fridgeGasket.position.set(-0.355, 0.97, 0);
  fridgeGroup.add(fridgeGasket);

  // Hinged Refrigerator Door (pivots on -Z edge, opens outward toward -X during Climax Surge)
  const fridgeDoorPivot = new THREE.Group();
  fridgeDoorPivot.position.set(-0.365, 0, -0.425);
  fridgeGroup.add(fridgeDoorPivot);

  const fridgeDoorMain = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.54, 0.85), fridgeEnamelMat);
  fridgeDoorMain.position.set(-0.012, 0.97, 0.425);
  fridgeDoorPivot.add(fridgeDoorMain);

  const fridgeDoorBevel = new THREE.Mesh(new THREE.BoxGeometry(0.022, 1.46, 0.78), fridgeEnamelMat);
  fridgeDoorBevel.position.set(-0.036, 0.97, 0.425);
  fridgeDoorPivot.add(fridgeDoorBevel);

  const fridgeDoorRustLip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.855), rustIronMat);
  fridgeDoorRustLip.position.set(-0.012, 0.22, 0.425);
  fridgeDoorPivot.add(fridgeDoorRustLip);

  // Retro chrome nameplate badge near upper center of fridge door
  const badgePlate = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.028, 0.18), fridgeChromeMat);
  badgePlate.position.set(-0.048, 1.59, 0.425);
  fridgeDoorPivot.add(badgePlate);

  // Retro Chrome Latch Handle (+Z latch side of door)
  const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 12), fridgeChromeMat);
  handleBar.position.set(-0.072, 1.06, 0.76);
  fridgeDoorPivot.add(handleBar);
  [0.95, 1.17].forEach((hy) => {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.026, 0.028), fridgeChromeMat);
    bracket.position.set(-0.054, hy, 0.76);
    fridgeDoorPivot.add(bracket);
  });
  const latchArm = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.045, 0.048), rustIronMat);
  latchArm.position.set(-0.052, 1.06, 0.79);
  fridgeDoorPivot.add(latchArm);

  // Pinned Kitchen Note held onto Refrigerator Door by a 3D Red/Metal Thumbtack (پونز)
  const fridgeNoteTex = createKitchenFridgeNoteTexture(localTextures);
  const noteGroup = new THREE.Group();
  noteGroup.position.set(-0.05, 1.33, 0.42);
  noteGroup.rotation.x = 0.055;
  fridgeDoorPivot.add(noteGroup);

  const noteGeo = new THREE.PlaneGeometry(0.22, 0.27, 6, 8);
  const nPos = noteGeo.attributes.position;
  for (let i = 0; i < nPos.count; i++) {
    const x = nPos.getX(i);
    const y = nPos.getY(i);
    nPos.setZ(i, Math.sin(x * 16) * 0.002 + Math.cos(y * 14) * 0.0025);
  }
  noteGeo.computeVertexNormals();

  const noteMat = new THREE.MeshStandardMaterial({
    map: fridgeNoteTex,
    roughness: 0.9,
    metalness: 0.0,
    emissive: new THREE.Color(0x282014),
    emissiveMap: fridgeNoteTex,
    emissiveIntensity: 0.14,
  });
  const noteMesh = new THREE.Mesh(noteGeo, noteMat);
  noteMesh.rotation.y = -Math.PI / 2;
  noteGroup.add(noteMesh);

  // Small 3D red & metal thumbtack (پونز) pinning the top center of the note
  const tackPin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0018, 0.0012, 0.014, 6),
    fridgeChromeMat,
  );
  tackPin.rotation.z = Math.PI / 2;
  tackPin.position.set(0.002, 0.114, 0);
  noteGroup.add(tackPin);

  const tackCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.006, 0.006, 0.004, 12),
    fridgeChromeMat,
  );
  tackCollar.rotation.z = Math.PI / 2;
  tackCollar.position.set(-0.004, 0.114, 0);
  noteGroup.add(tackCollar);

  const tackCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0105, 0.0075, 0.0075, 14),
    new THREE.MeshStandardMaterial({ color: 0xa4241e, roughness: 0.36, metalness: 0.14 }),
  );
  tackCap.rotation.z = Math.PI / 2;
  tackCap.position.set(-0.009, 0.114, 0);
  noteGroup.add(tackCap);

  const noteProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.34, 0.28),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  noteProxy.position.set(-0.03, 0, 0);
  registerPropTarget(noteProxy, 'kitchen_counter_note');
  noteGroup.add(noteProxy);
  interactables.push(noteProxy);

  // Include Refrigerator Door in Kitchen Climax Surge slamming animation
  cabinetDoorAnimators.push({
    pivot: fridgeDoorPivot,
    baseRotY: 0,
    openSign: -1,
    phaseOffset: 1.55,
    maxOpen: 0.78,
  });

  colliders.push({
    minX: MAX_X - 0.92,
    maxX: MAX_X,
    minZ: -16.44,
    maxZ: -15.36,
  });

  // ── 6. Dim Flickering Overhead Hanging Bulb + Subtle Damp Fill Light ──
  const bulbX = counterX;
  const bulbY = FLOOR_Y + 2.48;
  const bulbZ = counterZ;

  const pendantGroup = new THREE.Group();
  pendantGroup.position.set(bulbX, bulbY, bulbZ);
  kitchenGroup.add(pendantGroup);

  const cordLen = H - bulbY;
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, cordLen, 6), darkIronMat);
  cord.position.y = cordLen * 0.5;
  pendantGroup.add(cord);

  const shadeMat = new THREE.MeshStandardMaterial({
    color: 0x1c2822,
    roughness: 0.58,
    metalness: 0.42,
    side: THREE.DoubleSide,
  });
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.13, 18, 1, true), shadeMat);
  shade.position.y = 0.05;
  pendantGroup.add(shade);

  const bulbGlassMat = new THREE.MeshStandardMaterial({
    color: 0xffd28c,
    emissive: new THREE.Color(0xffa43c),
    emissiveIntensity: 1.15,
    roughness: 0.22,
    transparent: true,
    opacity: 0.9,
  });
  const bulbMesh = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), bulbGlassMat);
  bulbMesh.position.y = -0.025;
  pendantGroup.add(bulbMesh);

  const haloTex = createSoftHaloTexture();
  const haloMat = new THREE.SpriteMaterial({
    map: haloTex,
    color: 0xffc168,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const bulbHalo = new THREE.Sprite(haloMat);
  bulbHalo.scale.set(0.72, 0.72, 1);
  bulbHalo.position.y = -0.025;
  pendantGroup.add(bulbHalo);

  // Shadowless point lights keep mobile FPS rock-solid
  const overheadLight = new THREE.PointLight(0xe2a858, 2.6, 11.0, 1.85);
  overheadLight.position.set(bulbX, bulbY - 0.12, bulbZ);
  overheadLight.castShadow = false;
  kitchenGroup.add(overheadLight);
  lights.push(overheadLight);

  const dampFillLight = new THREE.PointLight(0x4b6a78, 0.34, 10.5, 1.9);
  dampFillLight.position.set(3.4, FLOOR_Y + 2.1, -17.2);
  dampFillLight.castShadow = false;
  kitchenGroup.add(dampFillLight);
  lights.push(dampFillLight);

  // ── Runtime State & Update Loop ──────────────────────────────────────────
  let kitchenDisposed = false;
  let volumetricEnabled = true;
  let dripTimer = 0.9;
  let dropFalling = false;
  let dropY = 1.14;
  let dropVy = 0;
  let rippleAge = 99;
  let inspectGlintBoost = 0;
  let clockFocusActive = false;
  let crowbarRevealed = false;
  let wasSurgeActive = false;
  let lastSfxVolume = 0.85;
  let lastMuted = false;
  let heartConditionMode = false;

  const setHeartConditionMode = (enabled: boolean) => {
    heartConditionMode = enabled;
  };

  const setGraphicsQuality = (quality: ResolvedGraphicsQuality) => {
    if (kitchenDisposed) return;
    const profile = GRAPHICS_TIER_PROFILES[quality];
    volumetricEnabled = profile.volumetricEnabled;
    bulbHalo.visible = volumetricEnabled;
    dampFillLight.visible = true;
    dampFillLight.intensity = 0.34 * profile.secondaryLightsScale;
  };

  // Stagger schedule (100ms–180ms intervals across erratic room-wide permutation) for cabinet slams
  const errCabinetOrder = [0, 6, 4, 2, 8, 10, 1, 7, 5, 3, 9];
  const primarySlamStarts = [0.0, 0.13, 0.27, 0.42, 0.56, 0.71, 0.86, 1.01, 1.17, 1.32, 1.48];
  const secondarySlamStarts = [1.62, 1.76, 1.91, 2.05, 2.19, -1, -1, -1, -1, -1, -1];
  const cabinetStaggerState = cabinetDoorAnimators.map((_, idx) => {
    const orderRank = errCabinetOrder.indexOf(idx);
    const rank = orderRank >= 0 ? orderRank : idx;
    return {
      start1: primarySlamStarts[rank] ?? idx * 0.14,
      dur1: 0.33 + (rank % 3) * 0.03,
      fired1: false,
      start2: secondarySlamStarts[rank] ?? -1,
      dur2: 0.29,
      fired2: false,
    };
  });

  const drawerStaggerState = drawerAnimators.map((_, idx) => ({
    start1: 0.18 + idx * 0.44,
    dur1: 0.34,
    fired1: false,
  }));

  const triggerSpatialCabinetSlam = (target: THREE.Object3D, isHeavy = false) => {
    const playbackRate = 0.85 + Math.random() * 0.3; // 0.85 .. 1.15 pitch variation
    const baseVol = isHeavy ? 0.74 + Math.random() * 0.22 : 0.54 + Math.random() * 0.34;
    if (soundManager.isInitialized()) {
      soundManager.playCabinetSlam(target, {
        playbackRate,
        volume: baseVol,
      });
    } else {
      sinkPuzzle.playCabinetSlamHit(lastSfxVolume, lastMuted, playbackRate, baseVol);
    }
  };

  const dripWorldX = MIN_X + 0.38;
  const dripWorldY = FLOOR_Y + 0.72;
  const dripWorldZ = sinkCenterZ;
  const sinkDrainWorldPos = new THREE.Vector3(dripWorldX, dripWorldY, dripWorldZ);

  const isInsideKitchen = (x: number, z: number): boolean => {
    if (kitchenDisposed) return false;
    return z < MAX_Z - 0.08 && z >= MIN_Z - 0.2 && x >= MIN_X - 0.2 && x <= MAX_X + 0.2;
  };

  const pulseDrainKeyGlint = () => {
    inspectGlintBoost = 1.0;
  };

  const setClockFocusActive = (active: boolean) => {
    clockFocusActive = active;
  };

  const collectCrowbar = (): boolean => {
    if (!clockPuzzle.takePryingTool()) return false;
    crowbarGroup.visible = false;
    crowbarProxy.layers.disableAll();
    return true;
  };

  const resetCabinetSlamFlags = () => {
    for (let i = 0; i < cabinetStaggerState.length; i++) {
      cabinetStaggerState[i].fired1 = false;
      cabinetStaggerState[i].fired2 = false;
    }
    for (let i = 0; i < drawerStaggerState.length; i++) {
      drawerStaggerState[i].fired1 = false;
    }
  };

  const prySinkGrate = (
    hasCrowbar: boolean,
    sfxVolume: number,
    muted: boolean,
  ): 'missing_tool' | 'pried' | 'already_open' => {
    lastSfxVolume = sfxVolume;
    lastMuted = muted;

    // Silent checkpoint restoration path (muted && sfxVolume === 0)
    if (muted && sfxVolume === 0) {
      return sinkPuzzle.tryPryGrate(hasCrowbar);
    }

    const seqRes = sinkPuzzle.startKeyRetrievalSequence(hasCrowbar);
    if (seqRes === 'missing_tool') return 'missing_tool';
    if (seqRes === 'already_done' || seqRes === 'in_progress') return 'already_open';

    // Immediately trigger /audio/key_pry_pipe.mp3 (~4.0s realistic metallic prying/fishing audio)
    if (soundManager.isInitialized()) {
      soundManager.playKeyPryPipe(dripAudioAnchor, 0.88);
    } else {
      sinkPuzzle.playPryGrateAudio(sfxVolume, muted);
    }
    sinkPryCrowbarGroup.visible = true;
    inspectGlintBoost = 1.45;
    return 'pried';
  };

  const collectStairwellKey = (sfxVolume: number, muted: boolean): boolean => {
    lastSfxVolume = sfxVolume;
    lastMuted = muted;
    if (!sinkPuzzle.takeStairwellKey(sfxVolume, muted)) return false;
    sinkPryCrowbarGroup.visible = false;
    drainKeyGroup.visible = false;
    resetCabinetSlamFlags();
    return true;
  };

  const evaluateOpenSlamCycle = (
    elapsedInSurge: number,
    cycleStart: number,
    cycleDur: number,
  ): { openRatio: number; reachedSlam: boolean } => {
    if (cycleStart < 0 || elapsedInSurge < cycleStart) {
      return { openRatio: 0, reachedSlam: false };
    }
    const localT = elapsedInSurge - cycleStart;
    if (localT >= cycleDur) {
      return { openRatio: 0, reachedSlam: true };
    }
    const u = localT / cycleDur;
    const peakU = 0.68;
    if (u < peakU) {
      // Smoothly swing open over first 68% of cycle
      const openPhase = u / peakU;
      return {
        openRatio: 1 - (1 - openPhase) * (1 - openPhase),
        reachedSlam: false,
      };
    }
    // Whip shut rapidly over final 32% of cycle
    const closePhase = (u - peakU) / (1 - peakU);
    const openRatio = Math.max(0, 1 - closePhase * closePhase * closePhase);
    return {
      openRatio,
      reachedSlam: closePhase >= 0.82,
    };
  };

  const update = (
    elapsed: number,
    dt: number,
    lanternOrigin?: THREE.Vector3,
    lanternDir?: THREE.Vector3,
    lanternLit = false,
    onWaterDrip?: (x: number, y: number, z: number) => void,
    onSinkKeyRetrieved?: () => void,
  ) => {
    if (kitchenDisposed) return;

    // 0A. Advance ~4.0s Crowbar Key-Retrieval Mini-Sequence if active
    const pryJustCompleted = sinkPuzzle.updatePrying(dt);
    if (pryJustCompleted) {
      sinkPryCrowbarGroup.visible = false;
      drainKeyGroup.visible = false;
      resetCabinetSlamFlags();
      onSinkKeyRetrieved?.();
    }

    // 0B. Check 2.5s Kitchen Climax Supernatural Cabinet Slam Surge
    const surgeActive = sinkPuzzle.updateSurge(dt);

    // 1. Overhead kitchen bulb & staggered cabinet door / drawer slams (100ms–180ms stagger)
    if (surgeActive) {
      if (heartConditionMode) {
        wasSurgeActive = true;
        overheadLight.intensity = 2.15;
        bulbGlassMat.emissiveIntensity = 1.1;
        if (volumetricEnabled) {
          haloMat.opacity = 0.4;
        }
        return;
      }
      if (!wasSurgeActive) {
        wasSurgeActive = true;
        resetCabinetSlamFlags();
      }
      const surgeElapsed = sinkPuzzle.state.climaxSurgeElapsed;
      const p = Math.min(1, surgeElapsed / 2.5);
      const env = p < 0.9 ? 1 : Math.max(0, 1 - (p - 0.9) / 0.1);
      const strobe = Math.sin(elapsed * 78) * Math.cos(elapsed * 123);
      const surgeBulb = strobe > 0.08 ? 1.68 : strobe > -0.35 ? 0.18 : 0.02;
      overheadLight.intensity = 2.6 * surgeBulb;
      bulbGlassMat.emissiveIntensity = 1.35 * surgeBulb;
      if (volumetricEnabled) {
        haloMat.opacity = 0.56 * surgeBulb;
      }
      pendantGroup.rotation.z = Math.sin(elapsed * 20) * 0.13 * env;
      pendantGroup.rotation.x = Math.cos(elapsed * 16.5) * 0.08 * env;

      for (let i = 0; i < cabinetDoorAnimators.length; i++) {
        const d = cabinetDoorAnimators[i];
        const st = cabinetStaggerState[i];

        const c1 = evaluateOpenSlamCycle(surgeElapsed, st.start1, st.dur1);
        if (c1.reachedSlam && !st.fired1) {
          st.fired1 = true;
          triggerSpatialCabinetSlam(d.pivot, i === cabinetDoorAnimators.length - 1);
        }

        const c2 = evaluateOpenSlamCycle(surgeElapsed, st.start2, st.dur2);
        if (c2.reachedSlam && !st.fired2) {
          st.fired2 = true;
          triggerSpatialCabinetSlam(d.pivot, false);
        }

        const openAmt = Math.max(c1.openRatio, c2.openRatio * 0.88) * d.maxOpen * env;
        d.pivot.rotation.y = d.baseRotY + d.openSign * openAmt;
      }

      for (let i = 0; i < drawerAnimators.length; i++) {
        const dr = drawerAnimators[i];
        const dst = drawerStaggerState[i];
        const dc = evaluateOpenSlamCycle(surgeElapsed, dst.start1, dst.dur1);
        if (dc.reachedSlam && !dst.fired1) {
          dst.fired1 = true;
          triggerSpatialCabinetSlam(dr.group, false);
        }
        const pullAmt = dc.openRatio * dr.maxPull * env;
        if (dr.axis === 'x') {
          dr.group.position.x = dr.basePos + dr.dir * pullAmt;
        } else {
          dr.group.position.z = dr.basePos + dr.dir * pullAmt;
        }
      }
    } else {
      if (wasSurgeActive) {
        wasSurgeActive = false;
        for (let i = 0; i < cabinetDoorAnimators.length; i++) {
          const d = cabinetDoorAnimators[i];
          d.pivot.rotation.y = d.baseRotY;
        }
        for (let i = 0; i < drawerAnimators.length; i++) {
          const dr = drawerAnimators[i];
          if (dr.axis === 'x') {
            dr.group.position.x = dr.basePos;
          } else {
            dr.group.position.z = dr.basePos;
          }
        }
      }

      // Smoothly animate interactive kitchen drawers & cabinets toward their toggled open/closed states
      let morseDrawerMoved = false;
      interactiveContainers.forEach((c) => {
        const target = c.isOpen ? 1 : 0;
        if (Math.abs(c.openProgress - target) > 0.0005) {
          c.openProgress = THREE.MathUtils.damp(c.openProgress, target, 10, dt);
          if (Math.abs(c.openProgress - target) <= 0.001) {
            c.openProgress = target;
          }
          c.applyTransform(c.openProgress);
          if (c.id === MORSE_DRAWER_ID) {
            morseDrawerMoved = true;
          }
        }
      });

      // Keep the Morse cipher sheet visible & raycastable ONLY when its drawer is open and uncollected
      if (morseDrawerMoved) {
        syncMorseSheetVisibility();
      }
      if (Math.abs(pendantGroup.rotation.z) > 0.0005 || Math.abs(pendantGroup.rotation.x) > 0.0005) {
        pendantGroup.rotation.z = THREE.MathUtils.damp(pendantGroup.rotation.z, 0, 5, dt);
        pendantGroup.rotation.x = THREE.MathUtils.damp(pendantGroup.rotation.x, 0, 5, dt);
      } else if (pendantGroup.rotation.z !== 0 || pendantGroup.rotation.x !== 0) {
        pendantGroup.rotation.z = 0;
        pendantGroup.rotation.x = 0;
      }

      const slowWave = Math.sin(elapsed * 1.9) * Math.cos(elapsed * 3.7);
      const jitter = Math.sin(elapsed * 29.4) * Math.cos(elapsed * 43.1);
      let bulbLevel = 0.82 + jitter * 0.09;
      if (slowWave > 0.68) {
        bulbLevel = jitter > 0.2 ? 0.98 : 0.22;
      } else if (slowWave < -0.78) {
        bulbLevel = jitter > 0.45 ? 0.62 : 0.14;
      }
      overheadLight.intensity = 2.6 * bulbLevel;
      bulbGlassMat.emissiveIntensity = 1.15 * bulbLevel;
      if (volumetricEnabled) {
        haloMat.opacity = 0.42 * bulbLevel;
      }
    }

    // 2. Synced 3D HRTF water droplet impact + 12:00 solved clock chime/ticking audio
    if (clockPuzzle.state.solved && !clockSolvedAudioPlayed) {
      playClockSolvedAudio();
    }
    if (!dropFalling) {
      dripTimer -= dt;
      const swell = THREE.MathUtils.clamp(1 - dripTimer / 2.65, 0.25, 1.0);
      waterDrop.visible = true;
      waterDrop.position.set(0.02, 1.145 - swell * 0.014, 0);
      waterDrop.scale.set(0.65 * swell, 1.15 * swell, 0.65 * swell);
      if (dripTimer <= 0) {
        dropFalling = true;
        dropY = 1.13;
        dropVy = -0.25;
      }
    } else {
      dropVy -= 9.8 * dt;
      dropY += dropVy * dt;
      waterDrop.position.set(0.02, dropY, 0);
      waterDrop.scale.set(0.75, 1.45, 0.75);
      if (dropY <= 0.688) {
        dropFalling = false;
        waterDrop.visible = false;
        dripTimer = 2.45 + ((Math.sin(elapsed * 7.3) + 1) * 0.42);
        rippleAge = 0;
        if (kitchenAudioActive && kitchenGroup.visible && !kitchenDisposed && soundManager.isInitialized()) {
          soundManager.playPositionalSound('water_drip', dripAudioAnchor);
        }
        onWaterDrip?.(dripWorldX, dripWorldY, dripWorldZ);
      }
    }

    if (rippleAge < 0.75) {
      rippleAge += dt;
      const t = Math.min(1, rippleAge / 0.75);
      const sc = 0.8 + t * 5.2;
      waterRipple.scale.set(sc, sc, 1);
      rippleMat.opacity = (1 - t) * (1 - t) * 0.48;
      waterRipple.visible = true;
    } else {
      waterRipple.visible = false;
    }

    // 3. Rusted Sink Grate lift, ~4.0s Crowbar Prying Animation & Brass Stairwell Key glint
    if (sinkPuzzle.state.pryingActive) {
      sinkPryCrowbarGroup.visible = true;
      const pryT = sinkPuzzle.state.pryingElapsed;
      const pryP = THREE.MathUtils.clamp(pryT / Math.max(0.1, sinkPuzzle.state.pryingDuration), 0, 1);
      const strainJitter = Math.sin(pryT * 42) * 0.0045;

      if (pryP < 0.36) {
        // Phase 1 (0.0s .. 1.44s): Crowbar wedged under grate, wrenching and levering it loose
        const u = pryP / 0.36;
        const leverCycle = Math.sin(u * Math.PI * 3.0);
        sinkPryCrowbarGroup.position.set(
          0.025 + strainJitter,
          0.692 + u * 0.022,
          0.01 + leverCycle * 0.008,
        );
        sinkPryCrowbarGroup.rotation.set(
          0.12 + leverCycle * 0.16,
          -0.25 + u * 0.2,
          -0.18 - Math.abs(leverCycle) * 0.24 - u * 0.22,
        );

        drainGrateGroup.position.set(
          0.02 - u * 0.035 + strainJitter,
          0.692 + u * 0.038 + Math.max(0, leverCycle) * 0.012,
          u * 0.06,
        );
        drainGrateGroup.rotation.set(u * 0.24, u * 0.18, -u * 0.32 + leverCycle * 0.08);
      } else if (pryP < 0.72) {
        // Phase 2 (1.44s .. 2.88s): Grate shifts aside onto basin floor; crowbar hooks key inside pipe
        const u = (pryP - 0.36) / 0.36;
        drainGrateGroup.position.x = THREE.MathUtils.damp(drainGrateGroup.position.x, -0.14, 7, dt);
        drainGrateGroup.position.y = THREE.MathUtils.damp(drainGrateGroup.position.y, 0.725, 7, dt);
        drainGrateGroup.position.z = THREE.MathUtils.damp(drainGrateGroup.position.z, 0.25, 7, dt);
        drainGrateGroup.rotation.x = THREE.MathUtils.damp(drainGrateGroup.rotation.x, 0.32, 7, dt);
        drainGrateGroup.rotation.y = THREE.MathUtils.damp(drainGrateGroup.rotation.y, 0.42, 7, dt);
        drainGrateGroup.rotation.z = THREE.MathUtils.damp(drainGrateGroup.rotation.z, -0.52, 7, dt);

        const fishWave = Math.sin(u * Math.PI * 2.5);
        sinkPryCrowbarGroup.position.set(
          0.02 + fishWave * 0.012 + strainJitter * 0.7,
          0.682 + u * 0.028,
          0.005 + Math.cos(u * Math.PI * 2) * 0.01,
        );
        sinkPryCrowbarGroup.rotation.set(
          0.08 + fishWave * 0.11,
          -0.05 + fishWave * 0.22,
          -0.32 + u * 0.18,
        );

        drainKeyGroup.position.set(
          0.02 + fishWave * 0.008,
          0.684 + u * 0.035,
          0.005,
        );
        drainKeyGroup.rotation.set(
          0.22 + fishWave * 0.15,
          0.65 + u * 0.4,
          0.18 + u * 0.35,
        );
      } else {
        // Phase 3 (2.88s .. 4.0s): Crowbar lifts the hooked brass key free out of the drain pipe
        const u = (pryP - 0.72) / 0.28;
        const easeLift = 1 - Math.pow(1 - u, 2);
        const liftY = 0.719 + easeLift * 0.24;
        const liftX = 0.02 + easeLift * 0.12;

        sinkPryCrowbarGroup.position.set(liftX, liftY - 0.012, 0.01);
        sinkPryCrowbarGroup.rotation.set(0.05, 0.12 * easeLift, -0.14 + easeLift * 0.22);

        drainKeyGroup.position.set(liftX - 0.01, liftY, 0.008);
        drainKeyGroup.rotation.set(
          0.25 + easeLift * 0.3,
          1.05 + easeLift * 0.5,
          0.53 + Math.sin(pryT * 18) * 0.08,
        );
      }
    } else if (sinkPuzzle.state.gratePried) {
      sinkPryCrowbarGroup.visible = false;
      drainGrateGroup.position.x = THREE.MathUtils.damp(drainGrateGroup.position.x, -0.14, 8, dt);
      drainGrateGroup.position.y = THREE.MathUtils.damp(drainGrateGroup.position.y, 0.725, 8, dt);
      drainGrateGroup.position.z = THREE.MathUtils.damp(drainGrateGroup.position.z, 0.25, 8, dt);
      drainGrateGroup.rotation.x = THREE.MathUtils.damp(drainGrateGroup.rotation.x, 0.32, 8, dt);
      drainGrateGroup.rotation.y = THREE.MathUtils.damp(drainGrateGroup.rotation.y, 0.42, 8, dt);
      drainGrateGroup.rotation.z = THREE.MathUtils.damp(drainGrateGroup.rotation.z, -0.52, 8, dt);
      if (!sinkPuzzle.state.stairwellKeyTaken) {
        drainKeyGroup.position.y = THREE.MathUtils.damp(drainKeyGroup.position.y, 0.694, 7, dt);
      }
    }

    inspectGlintBoost = Math.max(0, inspectGlintBoost - dt * 0.45);
    let beamGlint = 0;
    if (!sinkPuzzle.state.stairwellKeyTaken && lanternLit && lanternOrigin && lanternDir) {
      drainKeyGroup.getWorldPosition(_keyWorldPos);
      _toKey.subVectors(_keyWorldPos, lanternOrigin);
      const dist = _toKey.length();
      if (dist < 4.2 && dist > 0.05) {
        const align = _toKey.divideScalar(dist).dot(lanternDir);
        if (align > 0.72) {
          const cone = THREE.MathUtils.smoothstep(align, 0.72, 0.94);
          const distFade = 1 - THREE.MathUtils.smoothstep(dist, 1.4, 4.2);
          beamGlint = cone * distFade;
        }
      }
    }
    const openRevealBoost =
      (sinkPuzzle.state.pryingActive || sinkPuzzle.state.gratePried) &&
      !sinkPuzzle.state.stairwellKeyTaken
        ? 0.65
        : 0;
    const pulse = 0.82 + Math.sin(elapsed * 3.8) * 0.18;
    const targetEmissive = (0.16 + openRevealBoost + beamGlint * 0.85 + inspectGlintBoost * 0.95) * pulse;
    drainKeyMat.emissiveIntensity = THREE.MathUtils.damp(
      drainKeyMat.emissiveIntensity,
      targetEmissive,
      9,
      dt,
    );

    // 4. Grandfather Clock hands, lower cabinet door swing, close-up dial lamp & Iron Crowbar reveal
    clockPuzzle.update(dt, hourHandPivot, minuteHandPivot, cabinetDoorPivot, pendulumPivot);

    const targetClockLight = clockFocusActive ? 1.55 : clockPuzzle.state.compartmentOpen && !clockPuzzle.state.pryingToolTaken ? 0.35 : 0;
    clockFocusLight.intensity = THREE.MathUtils.damp(
      clockFocusLight.intensity,
      targetClockLight,
      7.5,
      dt,
    );

    const hourGlow = clockFocusActive && !clockPuzzle.state.solved && clockPuzzle.state.activeHand === 'hour' ? 0.42 : 0;
    const minGlow = clockFocusActive && !clockPuzzle.state.solved && clockPuzzle.state.activeHand === 'minute' ? 0.42 : 0;
    hourHandMat.emissiveIntensity = THREE.MathUtils.damp(hourHandMat.emissiveIntensity, hourGlow, 10, dt);
    minuteHandMat.emissiveIntensity = THREE.MathUtils.damp(minuteHandMat.emissiveIntensity, minGlow, 10, dt);

    if (clockPuzzle.state.compartmentOpen && !crowbarRevealed) {
      crowbarRevealed = true;
      // Play real wooden door creak (door_open_1.mp3 / door_open_2.mp3) as the lower clock cabinet door swings open
      if (soundManager.isInitialized()) {
        soundManager.playDoorOpen(cabinetDoorPivot);
      }
      // Shift upper clock proxy cleanly above the cabinet opening so crowbarProxy is never blocked
      clockProxy.scale.set(1, 0.38, 1);
      clockProxy.position.set(0, 2.22, 0.06);
    }

    // Keep crowbarProxy strictly raycastable ONLY while cabinet is open and crowbar is uncollected
    if (clockPuzzle.state.compartmentOpen && !clockPuzzle.state.pryingToolTaken) {
      crowbarProxy.layers.enable(1);
      const cbPulse = 0.5 + 0.5 * Math.sin(elapsed * 3.2);
      crowbarTipMat.emissiveIntensity = 0.2 + cbPulse * 0.28;
    } else {
      crowbarProxy.layers.disableAll();
    }

    // 5. Subtle warm amber tube glow on the table radio dial while morse_0930.mp3 plays
    const radioPlaying = !kitchenDisposed && soundManager.isSoundPlayingOnObject('morse_0930', radioAudioAnchor);
    const targetRadioGlow = radioPlaying ? 0.58 + Math.sin(elapsed * 8.5) * 0.12 : radioHasCassetteTape ? 0.12 : 0;
    radioDialMat.emissiveIntensity = THREE.MathUtils.damp(
      radioDialMat.emissiveIntensity,
      targetRadioGlow,
      8,
      dt,
    );
  };

  let kitchenAudioActive = false;
  let clockSolvedAudioPlayed = false;
  let fridgeLoopActive = false;
  let radioHasCassetteTape = false;

  const hasRadioCassetteTape = () => radioHasCassetteTape;
  const setRadioCassetteInserted = (inserted: boolean) => {
    radioHasCassetteTape = inserted;
    insertedCassetteMesh.visible = inserted;
  };
  const playRadioMorse = () => {
    if (kitchenDisposed || !soundManager.isInitialized()) return;
    // Stop cleanly first if already playing so every replay starts crisply from 0.0s
    soundManager.stopLoopOnObject(radioAudioAnchor, 'morse_0930');
    soundManager.playOnObject('morse_0930', radioAudioAnchor, {
      profile: 'kitchen_radio',
      pitchJitterCents: 0,
      loop: false,
      occluded: false,
    });
  };
  const stopRadioMorse = () => {
    soundManager.stopLoopOnObject(radioAudioAnchor, 'morse_0930');
  };
  const isRadioMorsePlaying = () =>
    !kitchenDisposed && soundManager.isSoundPlayingOnObject('morse_0930', radioAudioAnchor);

  const syncMorseSheetVisibility = () => {
    const morseDrawer = interactiveContainers.get(MORSE_DRAWER_ID);
    const openProg = morseDrawer?.openProgress ?? 0;
    const meshVisible = !morseGuideCollected && openProg > 0.08;
    const raycastable = !morseGuideCollected && openProg >= 0.35;
    if (morseSheetGroupRef) {
      morseSheetGroupRef.visible = meshVisible;
    }
    if (morseProxyRef) {
      morseProxyRef.userData.lockedByPuzzle = !raycastable;
      morseProxyRef.userData.disabledByPickup = morseGuideCollected;
      if (raycastable && kitchenGroup.visible && !kitchenDisposed) {
        morseProxyRef.layers.enable(0);
        morseProxyRef.layers.enable(1);
      } else {
        morseProxyRef.layers.disableAll();
      }
    }
  };

  const toggleContainer = (
    containerId: string,
  ): { isOpen: boolean; kind: 'drawer' | 'cabinet' } | null => {
    if (kitchenDisposed) return null;
    const c = interactiveContainers.get(containerId);
    if (!c) return null;
    c.isOpen = !c.isOpen;
    if (soundManager.isInitialized()) {
      if (c.kind === 'drawer') {
        soundManager.playKitchenDrawerSlide(c.soundTarget, c.isOpen);
      } else {
        soundManager.playKitchenCabinetToggle(c.soundTarget, c.isOpen);
      }
    }
    return { isOpen: c.isOpen, kind: c.kind };
  };

  const isContainerOpen = (containerId: string): boolean => {
    return interactiveContainers.get(containerId)?.isOpen ?? false;
  };

  const getOpenContainerIds = (): string[] => {
    const openIds: string[] = [];
    interactiveContainers.forEach((c) => {
      if (c.isOpen) openIds.push(c.id);
    });
    return openIds;
  };

  const restoreOpenContainers = (openIds: readonly string[]) => {
    const openSet = new Set(openIds);
    interactiveContainers.forEach((c) => {
      c.isOpen = openSet.has(c.id);
      c.openProgress = c.isOpen ? 1 : 0;
      c.applyTransform(c.openProgress);
    });
    syncMorseSheetVisibility();
  };

  const collectMorseGuide = (): boolean => {
    if (morseGuideCollected) return false;
    morseGuideCollected = true;
    syncMorseSheetVisibility();
    return true;
  };

  const setMorseGuideCollected = (collected: boolean) => {
    morseGuideCollected = collected;
    syncMorseSheetVisibility();
  };

  const isMorseGuideCollected = () => morseGuideCollected;

  const playClockSolvedAudio = () => {
    if (kitchenDisposed || clockSolvedAudioPlayed || !soundManager.isInitialized()) return;
    clockSolvedAudioPlayed = true;
    soundManager.playKitchenClockSolved(clockAudioAnchor);
  };
  const setWaterDripAudioActive = (active: boolean) => {
    if (active) {
      if (kitchenDisposed || !soundManager.isInitialized() || kitchenAudioActive) return;
      kitchenAudioActive = true;
      soundManager.attachLoopToObject('fridge_hum', fridgeAudioAnchor);
      soundManager.warmSpatialEmitter('morse_0930', radioAudioAnchor, 'kitchen_radio');
      fridgeLoopActive = true;
    } else {
      if (!kitchenAudioActive && !fridgeLoopActive) return;
      kitchenAudioActive = false;
      stopRadioMorse();
      if (fridgeLoopActive) {
        soundManager.stopLoopOnObject(fridgeAudioAnchor, 'fridge_hum');
        fridgeLoopActive = false;
      }
    }
  };

  const dispose = () => {
    if (kitchenDisposed) return;
    kitchenDisposed = true;
    setWaterDripAudioActive(false);
    soundManager.detachFromObject(kitchenGroup);
    clockPuzzle.dispose();
    sinkPuzzle.dispose();
    for (let i = 0; i < lights.length; i++) {
      lights[i].intensity = 0;
      lights[i].visible = false;
    }
    lights.length = 0;
    for (let i = 0; i < interactables.length; i++) {
      interactables[i].layers.disableAll();
    }
    interactables.length = 0;
    colliders.length = 0;

    haloTex.dispose();
    for (let i = 0; i < localTextures.length; i++) {
      localTextures[i].dispose();
    }
    localTextures.length = 0;
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    kitchenGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
        if ('geometry' in obj && obj.geometry && !disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (let i = 0; i < mats.length; i++) {
          const m = mats[i];
          if (m && !disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      }
    });
    kitchenGroup.visible = false;
    kitchenGroup.parent?.remove(kitchenGroup);
    kitchenGroup.clear();
  };

  return {
    kitchenGroup,
    lights,
    colliders,
    interactables,
    clockPuzzle,
    sinkPuzzle,
    clockDialWorldPos,
    clockFocusCamPos,
    sinkDrainWorldPos,
    setClockFocusActive,
    playClockSolvedAudio,
    setWaterDripAudioActive,
    hasRadioCassetteTape,
    setRadioCassetteInserted,
    playRadioMorse,
    stopRadioMorse,
    isRadioMorsePlaying,
    toggleContainer,
    isContainerOpen,
    getOpenContainerIds,
    restoreOpenContainers,
    collectMorseGuide,
    setMorseGuideCollected,
    isMorseGuideCollected,
    collectCrowbar,
    prySinkGrate,
    collectStairwellKey,
    isInsideKitchen,
    pulseDrainKeyGlint,
    setHeartConditionMode,
    setGraphicsQuality,
    update,
    dispose,
  };
}
