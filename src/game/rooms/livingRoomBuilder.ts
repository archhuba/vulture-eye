import * as THREE from 'three';
import { getCachedAssetBlobUrl } from '../core/assetPreloader';
import { soundManager } from '../core/soundManager';
import { GRAPHICS_TIER_PROFILES } from '../core/graphicsQuality';
import type { ProceduralTexturePack } from '../textures';
import type { Language, PropId, ResolvedGraphicsQuality } from '../types';
import { createHorrorDoor, type HorrorDoorController } from './door';
import { createPuzzleBox812 } from './puzzleBox812';
import { createOilCan } from './oilCan';

export interface AABB2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface SmellZone {
  id: 'samovar' | 'oil' | 'hearth';
  position: THREE.Vector3;
  radius: number;
  fired: boolean;
}

export interface SharedRoomMaterials {
  floorMat: THREE.MeshStandardMaterial;
  wallMat: THREE.MeshStandardMaterial;
  trimWoodMat: THREE.MeshStandardMaterial;
  darkOakMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
  ironMat: THREE.MeshStandardMaterial;
  ceilingMat: THREE.MeshStandardMaterial;
  rugMat: THREE.MeshStandardMaterial;
}

export interface SharedRoomDims {
  H: number;
  UPPER_Y: number;
  doorTopY: number;
  bwTransomH: number;
}

export interface LivingRoomResult {
  roomGroup: THREE.Group;
  livingRoomGroup: THREE.Group;
  sharedMaterials: SharedRoomMaterials;
  dims: SharedRoomDims;
  livingRoomLights: THREE.Light[];
  livingRoomInteractables: THREE.Object3D[];
  allInteractables: THREE.Object3D[];
  colliders: AABB2D[];
  exitDoorBlocker: AABB2D;
  smellZones: SmellZone[];
  hiddenTextMaterial: THREE.ShaderMaterial;
  hiddenTextMesh: THREE.Mesh;
  dustMaterial: THREE.ShaderMaterial;
  moonLight: THREE.DirectionalLight;
  tvPosition: THREE.Vector3;
  tvCharacterMount: THREE.Group;
  mirrorFocusPos: THREE.Vector3;
  mirrorCharacterMount: THREE.Group;
  groundHeightAt: (z: number) => number;
  isOnLivingRugAt: (x: number, z: number) => boolean;
  toggleDrawer: (id: 'drawer_upper' | 'drawer_lower') => boolean;
  toggleWardrobe: () => boolean;
  hideClueMesh: (
    id: 'clue_photo' | 'clue_prescription' | 'brass_oil_can' | 'smoked_lens',
  ) => void;
  setHiddenTextLanguage: (lang: Language) => void;
  hideHiddenDoorText: () => void;
  triggerTVOn: () => boolean;
  openLockedBox: () => void;
  setDoorAjar: (open: boolean) => void;
  setDoorWideOpen: (open: boolean) => void;
  setLivingRoomVisible: (visible: boolean) => void;
  resetForNonEuclideanReturn: () => void;
  slamExitDoor: () => void;
  setOnLivingRoomSlamComplete: (cb: () => void) => void;
  setRoomBlackout: (active: boolean) => void;
  setCurtainsClosed: (closed: boolean) => void;
  setMirrorSpotIntensity: (intensity: number) => void;
  setMirrorClothDropped: (dropped: boolean) => void;
  setMirrorVultureOpacity: (alpha: number) => void;
  setMenuEyeHover: (hovering: boolean, activeInMenu: boolean) => void;
  setMenuPreviewDoorOpen: (open: boolean) => void;
  isExitDoorClosed: () => boolean;
  setMenuPreviewTVGlow: (active: boolean) => void;
  setCctvHoldStaticAfterEnd: (hold: boolean) => void;
  showTvShadowSilhouette: (active: boolean) => void;
  setTvJumpscareLight: (intensity: number) => void;
  triggerTvCrtShutoff: () => void;
  updateExitDoor: (dt: number) => void;
  updateLivingRoom: (elapsed: number, dt: number) => { chairRockVelocity: number };
  disposeExitDoor: () => void;
  hallwayDoorMesh: THREE.Mesh;
  hallwayDoorAudioAnchor: THREE.Object3D;
  playCctvVideo?: (audioOpts?: { muted?: boolean; volume?: number }) => Promise<boolean>;
  pauseCctvVideo?: () => void;
  resumeCctvVideo?: () => void;
  setCctvAudio?: (audioOpts: { muted: boolean; volume: number }) => void;
  disposeCctvVideo?: () => void;
  setGraphicsQuality?: (quality: ResolvedGraphicsQuality) => void;
}

export interface LivingRoomCctvCallbacks {
  onDoorCreak7s?: () => void;
  onEnded?: () => void;
}

export interface LivingRoomCctvController {
  playCctvVideo: (audioOpts?: { muted?: boolean; volume?: number }) => Promise<boolean>;
  warmUpCctvVideo: (renderer?: THREE.WebGLRenderer) => void;
  pauseCctvVideo: () => void;
  resumeCctvVideo: () => void;
  setCctvAudio: (audioOpts: { muted: boolean; volume: number }) => void;
  disposeCctvVideo: () => void;
  isCctvActive: () => boolean;
  setCallbacks: (callbacks: LivingRoomCctvCallbacks) => void;
}

function getCctvController(livingRoomGroup: THREE.Group | undefined): LivingRoomCctvController | null {
  return (livingRoomGroup?.userData?.cctvController as LivingRoomCctvController | undefined) ?? null;
}

export function getLivingRoomHallwayDoorMesh(
  livingRoomGroup: THREE.Group | undefined,
): THREE.Mesh | null {
  return (livingRoomGroup?.userData?.hallwayDoorMesh as THREE.Mesh | undefined) ?? null;
}

export function setLivingRoomCctvCallbacks(
  livingRoomGroup: THREE.Group | undefined,
  callbacks: LivingRoomCctvCallbacks,
): void {
  getCctvController(livingRoomGroup)?.setCallbacks(callbacks);
}

export function warmUpLivingRoomCctvVideo(
  livingRoomGroup: THREE.Group | undefined,
  renderer?: THREE.WebGLRenderer,
): void {
  getCctvController(livingRoomGroup)?.warmUpCctvVideo(renderer);
}

export function playLivingRoomCctvVideo(
  livingRoomGroup: THREE.Group | undefined,
  audioOpts?: { muted?: boolean; volume?: number },
): Promise<boolean> {
  const ctrl = getCctvController(livingRoomGroup);
  return ctrl ? ctrl.playCctvVideo(audioOpts) : Promise.resolve(false);
}

export function setLivingRoomCctvPaused(
  livingRoomGroup: THREE.Group | undefined,
  paused: boolean,
): void {
  const ctrl = getCctvController(livingRoomGroup);
  if (!ctrl) return;
  if (paused) {
    ctrl.pauseCctvVideo();
  } else {
    ctrl.resumeCctvVideo();
  }
}

export function setLivingRoomCctvAudio(
  livingRoomGroup: THREE.Group | undefined,
  audioOpts: { muted: boolean; volume: number },
): void {
  getCctvController(livingRoomGroup)?.setCctvAudio(audioOpts);
}

export function disposeLivingRoomCctvVideo(livingRoomGroup: THREE.Group | undefined): void {
  getCctvController(livingRoomGroup)?.disposeCctvVideo();
}

export function setLivingRoomFireplaceAudio(
  livingRoomGroup: THREE.Group | undefined,
  active: boolean,
): void {
  const fn = livingRoomGroup?.userData?.setFireplaceAudioActive as
    | ((enable: boolean) => void)
    | undefined;
  fn?.(active);
}

export function registerPropTarget(mesh: THREE.Object3D, propId: PropId) {
  mesh.userData.propId = propId;
  mesh.layers.enable(1);
}

export function buildLivingRoom(
  textures: ProceduralTexturePack,
  initialLanguage: Language,
): LivingRoomResult {
  const roomGroup = new THREE.Group();
  const livingRoomGroup = new THREE.Group();
  roomGroup.add(livingRoomGroup);
  const colliders: AABB2D[] = [];
  const allInteractables: THREE.Object3D[] = [];

  const W = 10.0; // X: -5..+5
  const D = 12.0; // Z: -6..+6
  const H = 3.7;
  const UPPER_Y = 0.35;

  // Shared Aged/Decaying PBR Materials
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.woodFloorColor,
    bumpMap: textures.woodFloorBump,
    bumpScale: 0.028,
    roughnessMap: textures.woodFloorRoughness,
    roughness: 0.9,
    metalness: 0.03,
  });

  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.wallpaperColor,
    bumpMap: textures.wallpaperBump,
    bumpScale: 0.024,
    roughnessMap: textures.wallpaperRoughness,
    roughness: 0.94,
    metalness: 0.01,
  });

  const trimWoodMat = new THREE.MeshStandardMaterial({
    map: textures.darkOakColor,
    bumpMap: textures.darkOakBump,
    bumpScale: 0.02,
    roughnessMap: textures.darkOakRoughness,
    color: 0x35251a,
    roughness: 0.8,
    metalness: 0.04,
  });

  const darkOakMat = new THREE.MeshStandardMaterial({
    map: textures.darkOakColor,
    bumpMap: textures.darkOakBump,
    bumpScale: 0.022,
    roughnessMap: textures.darkOakRoughness,
    color: 0x523929,
    roughness: 0.76,
    metalness: 0.06,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0x8f6f36,
    roughness: 0.4,
    metalness: 0.84,
  });

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x202226,
    roughness: 0.65,
    metalness: 0.72,
  });

  const brickMat = new THREE.MeshStandardMaterial({
    map: textures.brickColor,
    bumpMap: textures.brickBump,
    bumpScale: 0.035,
    roughness: 0.95,
    metalness: 0.02,
  });

  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x0b0d11,
    roughness: 0.96,
    metalness: 0.0,
  });

  // --- 1. Split-Level Floor, Step, Large Worn Persian Rug, Walls & Moldings ---
  // Lower Salon floor (Z from -0.8 to +6.0, length 6.8)
  const lowerFloor = new THREE.Mesh(new THREE.PlaneGeometry(W, 6.8), floorMat);
  lowerFloor.rotation.x = -Math.PI / 2;
  lowerFloor.position.set(0, 0, 2.6);
  lowerFloor.receiveShadow = true;
  livingRoomGroup.add(lowerFloor);

  // Upper Gallery floor (Z from -6.0 to -1.15, length 4.85)
  const upperFloor = new THREE.Mesh(new THREE.PlaneGeometry(W, 4.85), floorMat);
  upperFloor.rotation.x = -Math.PI / 2;
  upperFloor.position.set(0, UPPER_Y, -3.575);
  upperFloor.receiveShadow = true;
  livingRoomGroup.add(upperFloor);

  // Two broad creaky wooden steps spanning full width between Z = -0.8 and Z = -1.15
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(W, 0.175, 0.36), trimWoodMat);
  step1.position.set(0, 0.0875, -0.98);
  step1.castShadow = true;
  step1.receiveShadow = true;
  livingRoomGroup.add(step1);

  const step2 = new THREE.Mesh(new THREE.BoxGeometry(W, 0.175, 0.19), trimWoodMat);
  step2.position.set(0, 0.2625, -1.07);
  step2.castShadow = true;
  step2.receiveShadow = true;
  livingRoomGroup.add(step2);

  // Flank balustrade posts framing the split-level step
  [-4.4, -3.5, 3.5, 4.4].forEach((bx) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.78, 0.14), trimWoodMat);
    post.position.set(bx, 0.39, -0.95);
    post.castShadow = true;
    livingRoomGroup.add(post);
  });

  // Large worn traditional Persian rug covering most of the lower salon floor
  const rugMat = new THREE.MeshStandardMaterial({
    map: textures.persianRugColor,
    bumpMap: textures.persianRugBump,
    bumpScale: 0.018,
    roughness: 0.96,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 5.2), rugMat);
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.012, 2.55);
  rug.receiveShadow = true;
  livingRoomGroup.add(rug);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, D), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = H;
  ceiling.receiveShadow = true;
  livingRoomGroup.add(ceiling);

  // Perimeter Walls — split North wall cleanly around Hallway Door opening (X: -0.55..+0.55, Y: UPPER_Y..UPPER_Y+2.34)
  const bwLeft = new THREE.Mesh(new THREE.PlaneGeometry(4.45, H), wallMat);
  bwLeft.position.set(-2.775, H / 2, -D / 2);
  bwLeft.receiveShadow = true;
  livingRoomGroup.add(bwLeft);

  const bwRight = new THREE.Mesh(new THREE.PlaneGeometry(4.45, H), wallMat);
  bwRight.position.set(2.775, H / 2, -D / 2);
  bwRight.receiveShadow = true;
  livingRoomGroup.add(bwRight);

  const doorTopY = UPPER_Y + 2.34;
  const bwTransomH = H - doorTopY;
  const bwTransom = new THREE.Mesh(new THREE.PlaneGeometry(1.1, bwTransomH), wallMat);
  bwTransom.position.set(0, doorTopY + bwTransomH / 2, -D / 2);
  bwTransom.receiveShadow = true;
  livingRoomGroup.add(bwTransom);

  // Living Room perimeter colliders (allowing open doorway X: -0.55..+0.55 at Z = -6.0)
  colliders.push(
    { minX: -5.3, maxX: -5.0, minZ: -6.2, maxZ: 6.2 },
    { minX: 5.0, maxX: 5.3, minZ: -6.2, maxZ: 6.2 },
    { minX: -5.3, maxX: 5.3, minZ: 6.0, maxZ: 6.3 },
    { minX: -5.3, maxX: -0.55, minZ: -6.12, maxZ: -5.98 },
    { minX: 0.55, maxX: 5.3, minZ: -6.12, maxZ: -5.98 },
  );
  const exitDoorBlocker: AABB2D = {
    minX: -0.62,
    maxX: 0.62,
    minZ: -6.12,
    maxZ: -5.88,
  };

  // Dark doorframe reveals bridging Living Room and Hallway threshold
  const jambDepthL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.42, 0.14), trimWoodMat);
  jambDepthL.position.set(-0.58, UPPER_Y + 1.21, -D / 2 - 0.03);
  roomGroup.add(jambDepthL);
  const jambDepthR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.42, 0.14), trimWoodMat);
  jambDepthR.position.set(0.58, UPPER_Y + 1.21, -D / 2 - 0.03);
  roomGroup.add(jambDepthR);

  const frontWall = new THREE.Mesh(new THREE.PlaneGeometry(W, H), wallMat);
  frontWall.rotation.y = Math.PI;
  frontWall.position.set(0, H / 2, D / 2);
  frontWall.receiveShadow = true;
  livingRoomGroup.add(frontWall);

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(D, H), wallMat);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(W / 2, H / 2, 0);
  rightWall.receiveShadow = true;
  livingRoomGroup.add(rightWall);

  // West wall (-X) around window bay (Z -0.2 to +1.8, Y 0.8 to 2.9)
  const lwBack = new THREE.Mesh(new THREE.PlaneGeometry(5.8, H), wallMat);
  lwBack.rotation.y = Math.PI / 2;
  lwBack.position.set(-W / 2, H / 2, -3.1);
  lwBack.receiveShadow = true;
  livingRoomGroup.add(lwBack);

  const lwFront = new THREE.Mesh(new THREE.PlaneGeometry(4.2, H), wallMat);
  lwFront.rotation.y = Math.PI / 2;
  lwFront.position.set(-W / 2, H / 2, 3.9);
  lwFront.receiveShadow = true;
  livingRoomGroup.add(lwFront);

  const lwBottom = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.8), wallMat);
  lwBottom.rotation.y = Math.PI / 2;
  lwBottom.position.set(-W / 2, 0.4, 0.8);
  lwBottom.receiveShadow = true;
  livingRoomGroup.add(lwBottom);

  const lwTop = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.8), wallMat);
  lwTop.rotation.y = Math.PI / 2;
  lwTop.position.set(-W / 2, 3.3, 0.8);
  lwTop.receiveShadow = true;
  livingRoomGroup.add(lwTop);

  // Moldings & Baseboards
  const addTrim = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    rotY: number,
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), trimWoodMat);
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    m.receiveShadow = true;
    livingRoomGroup.add(m);
  };
  // Split North wall baseboard cleanly around the hallway doorway (X: -0.62 .. +0.62)
  addTrim(4.38, 0.18, 0.05, -2.81, UPPER_Y + 0.09, -D / 2 + 0.025, 0);
  addTrim(4.38, 0.18, 0.05, 2.81, UPPER_Y + 0.09, -D / 2 + 0.025, 0);
  addTrim(W, 0.18, 0.05, 0, 0.09, D / 2 - 0.025, 0);
  addTrim(D, 0.18, 0.05, W / 2 - 0.025, 0.09, 0, Math.PI / 2);
  addTrim(W, 0.12, 0.07, 0, H - 0.06, -D / 2 + 0.035, 0);
  addTrim(W, 0.12, 0.07, 0, H - 0.06, D / 2 - 0.035, 0);
  addTrim(D, 0.12, 0.07, W / 2 - 0.035, H - 0.06, 0, Math.PI / 2);
  addTrim(D, 0.12, 0.07, -W / 2 + 0.035, H - 0.06, 0, Math.PI / 2);

  // --- 2. Moonlit Gothic Window, Cratered Moon & Tattered Curtains (-X wall, Z=0.8) ---
  const windowGroup = new THREE.Group();
  windowGroup.position.set(-W / 2, 0, 0.8);

  const nightSky = new THREE.Mesh(
    new THREE.PlaneGeometry(5.0, 5.0),
    new THREE.MeshBasicMaterial({ color: 0x03060c }),
  );
  nightSky.rotation.y = Math.PI / 2;
  nightSky.position.set(-1.7, 2.1, 0);
  windowGroup.add(nightSky);

  const moonPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.25, 1.25),
    new THREE.MeshBasicMaterial({
      map: textures.moonTexture,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );
  moonPlane.rotation.y = Math.PI / 2;
  moonPlane.position.set(-1.55, 2.55, -0.2);
  windowGroup.add(moonPlane);

  const windowGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x5c7aa8,
    bumpMap: textures.windowRainBump,
    bumpScale: 0.02,
    alphaMap: textures.windowRainAlpha,
    roughness: 0.22,
    metalness: 0.05,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
  });
  const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(1.96, 2.08), windowGlassMat);
  glassPane.rotation.y = Math.PI / 2;
  glassPane.position.set(-0.02, 1.85, 0);
  windowGroup.add(glassPane);

  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 2.12), trimWoodMat);
  frameTop.position.set(0.03, 2.9, 0);
  frameTop.castShadow = true;
  windowGroup.add(frameTop);

  const frameSill = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 2.2), trimWoodMat);
  frameSill.position.set(0.07, 0.78, 0);
  frameSill.castShadow = true;
  frameSill.receiveShadow = true;
  windowGroup.add(frameSill);

  [-1.0, 0, 1.0].forEach((zOff) => {
    const stile = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.12, 0.07), trimWoodMat);
    stile.position.set(0.03, 1.85, zOff);
    stile.castShadow = true;
    windowGroup.add(stile);
  });
  const crossbar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 2.0), trimWoodMat);
  crossbar.position.set(0.03, 1.92, 0);
  crossbar.castShadow = true;
  windowGroup.add(crossbar);

  // Tattered asymmetrical curtains (animated to snap shut during blackout climax)
  const curtainMat = new THREE.MeshStandardMaterial({
    map: textures.clothSheetColor,
    bumpMap: textures.clothSheetBump,
    bumpScale: 0.03,
    color: 0x4b5b73,
    roughness: 0.96,
    transparent: true,
    opacity: 0.94,
    side: THREE.DoubleSide,
  });
  const curtains: THREE.Mesh[] = [];
  [-0.96, 0.94].forEach((zSide, idx) => {
    const curtain = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.22, idx === 0 ? 2.55 : 2.46, 16, 1, false, 0, Math.PI),
      curtainMat,
    );
    curtain.position.set(0.13, 1.72, zSide);
    curtain.rotation.y = Math.PI / 2;
    curtain.rotation.z = idx === 0 ? 0.02 : -0.03;
    curtain.scale.set(1.6, 1, 0.48);
    curtain.castShadow = true;
    curtain.receiveShadow = true;
    windowGroup.add(curtain);
    curtains.push(curtain);
  });

  livingRoomGroup.add(windowGroup);

  const moonLight = new THREE.DirectionalLight(0x7ca6e8, 0.6);
  moonLight.position.set(-7.2, 4.1, 0.4);
  moonLight.target.position.set(1.2, 0, 1.4);
  moonLight.castShadow = false;
  livingRoomGroup.add(moonLight);
  livingRoomGroup.add(moonLight.target);

  const windowBounce = new THREE.SpotLight(0x6388c7, 1.8, 6.8, Math.PI / 4, 0.78, 2.0);
  windowBounce.position.set(-4.95, 2.4, 0.8);
  windowBounce.target.position.set(-0.5, 0.0, 1.2);
  livingRoomGroup.add(windowBounce);
  livingRoomGroup.add(windowBounce.target);

  // --- 3. Locked Hallway Door (HorrorDoorController for Ajar Reveal) + Mode 1 Truth-Beam Shader ---
  const exitHorrorDoor: HorrorDoorController = createHorrorDoor({
    openAngle: 1.42,
    swingSign: 1,
  });
  exitHorrorDoor.group.position.set(0, UPPER_Y, -D / 2);
  const exitDoorScaleX = 1.1 / 0.9;
  const exitDoorScaleY = 2.34 / 2.05;
  exitHorrorDoor.group.scale.set(exitDoorScaleX, exitDoorScaleY, exitDoorScaleX);

  const hiddenTextMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uMap: {
        value: initialLanguage === 'fa' ? textures.hiddenDoorFa : textures.hiddenDoorEn,
      },
      uLightPos: { value: new THREE.Vector3(0, 1.8, 0) },
      uLightDir: { value: new THREE.Vector3(0, 0, -1) },
      uSlitActive: { value: 0.0 },
      uCosInner: { value: Math.cos(0.11) },
      uCosOuter: { value: Math.cos(0.24) },
      uMaxDist: { value: 6.4 },
      uTime: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uLightPos;
      uniform vec3 uLightDir;
      uniform float uSlitActive;
      uniform float uCosInner;
      uniform float uCosOuter;
      uniform float uMaxDist;
      uniform float uTime;

      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        if (tex.a < 0.04 || uSlitActive <= 0.001) {
          discard;
        }
        vec3 toFrag = vWorldPos - uLightPos;
        float dist = length(toFrag);
        vec3 dirToFrag = toFrag / max(dist, 0.0001);
        float cosAngle = dot(dirToFrag, normalize(uLightDir));
        float coneFactor = smoothstep(uCosOuter, uCosInner, cosAngle);
        float distFactor = 1.0 - smoothstep(uMaxDist * 0.45, uMaxDist, dist);
        float shimmer = 0.92 + 0.08 * sin(uTime * 5.0 + vUv.y * 14.0);
        float reveal = coneFactor * distFactor * uSlitActive;
        if (reveal < 0.02) discard;
        vec3 warmInk = mix(vec3(0.84, 0.70, 0.48), vec3(1.0, 0.90, 0.72), coneFactor);
        gl_FragColor = vec4(warmInk * shimmer, tex.a * reveal * 0.95);
      }
    `,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const hiddenTextMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.78, 1.82),
    hiddenTextMaterial,
  );
  hiddenTextMesh.position.set(0.45, 1.03, 0.056);
  hiddenTextMesh.renderOrder = 3;
  exitHorrorDoor.doorLeaf.add(hiddenTextMesh);

  const doorProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.96, 2.08, 0.24),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  doorProxy.position.set(0.45, 1.025, 0.04);
  registerPropTarget(doorProxy, 'hallway_door');
  exitHorrorDoor.doorLeaf.add(doorProxy);
  allInteractables.push(doorProxy);
  roomGroup.add(exitHorrorDoor.group);

  const exitDoorAudioMesh =
    exitHorrorDoor.doorLeaf.children.find((c): c is THREE.Mesh => c instanceof THREE.Mesh) ??
    (exitHorrorDoor.doorLeaf as unknown as THREE.Mesh);

  const exitDoorCenterAnchor = new THREE.Object3D();
  exitDoorCenterAnchor.name = 'living_room_exit_door_audio_anchor';
  exitDoorCenterAnchor.position.set(0.45, 1.15, 0.04);
  exitHorrorDoor.doorLeaf.add(exitDoorCenterAnchor);

  // --- 4. Stone/Brick Fireplace with Dying Embers (Upper West Wall, X=-4.6, Z=-3.4) ---
  const hearthGroup = new THREE.Group();
  hearthGroup.position.set(-4.62, UPPER_Y, -3.4);
  hearthGroup.rotation.y = Math.PI / 2;

  const hearthBase = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.1, 0.92), brickMat);
  hearthBase.position.y = 0.05;
  hearthBase.receiveShadow = true;
  hearthGroup.add(hearthBase);

  [-0.64, 0.64].forEach((px) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.35, 0.72), brickMat);
    pillar.position.set(px, 0.72, 0);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    hearthGroup.add(pillar);
  });

  const hearthBack = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.3, 0.16), brickMat);
  hearthBack.position.set(0, 0.7, -0.28);
  hearthGroup.add(hearthBack);

  const chimneyBreast = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.05, 0.56), brickMat);
  chimneyBreast.position.set(0, 2.35, -0.06);
  chimneyBreast.castShadow = true;
  chimneyBreast.receiveShadow = true;
  hearthGroup.add(chimneyBreast);

  const mantle = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.12, 0.82), trimWoodMat);
  mantle.position.set(0, 1.42, 0.02);
  mantle.castShadow = true;
  hearthGroup.add(mantle);

  // Charred logs & dying glowing embers
  [-0.14, 0.1, 0.0].forEach((lx, i) => {
    const log = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.065, 0.58, 8),
      new THREE.MeshStandardMaterial({ color: 0x161210, roughness: 0.96 }),
    );
    log.rotation.z = Math.PI / 2 + (i - 1) * 0.12;
    log.rotation.y = (i - 1) * 0.3;
    log.position.set(lx, 0.15 + i * 0.03, 0.05);
    hearthGroup.add(log);
  });

  const emberMat = new THREE.MeshBasicMaterial({ color: 0xd94b16 });
  const emberBed = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), emberMat);
  emberBed.scale.set(1.4, 0.22, 0.9);
  emberBed.position.set(0, 0.11, 0.05);
  hearthGroup.add(emberBed);

  const emberLight = new THREE.PointLight(0xd94f1a, 0.42, 3.3, 2.1);
  emberLight.position.set(-4.1, UPPER_Y + 0.35, -3.4);
  livingRoomGroup.add(emberLight);

  livingRoomGroup.add(hearthGroup);
  colliders.push({ minX: -5.0, maxX: -4.1, minZ: -4.35, maxZ: -2.45 });

  // --- 5. Antique Warped Self-Rocking Wooden Chair (Next to Fireplace) ---
  const rockingChairGroup = new THREE.Group();
  rockingChairGroup.position.set(-3.25, UPPER_Y + 0.09, -3.55);
  rockingChairGroup.rotation.y = Math.PI * 0.78;

  const chairPivot = new THREE.Group();
  chairPivot.position.y = 0;

  // Two curved rockers
  [-0.26, 0.26].forEach((rx) => {
    const rockerCurve = new THREE.TorusGeometry(0.55, 0.022, 8, 24, Math.PI * 0.42);
    const rocker = new THREE.Mesh(rockerCurve, trimWoodMat);
    rocker.rotation.y = Math.PI / 2;
    rocker.rotation.z = -Math.PI * 0.71;
    rocker.position.set(rx, 0.46, 0);
    rocker.castShadow = true;
    chairPivot.add(rocker);

    [-0.2, 0.2].forEach((rz) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.42, 8), trimWoodMat);
      leg.position.set(rx, 0.21, rz);
      leg.castShadow = true;
      chairPivot.add(leg);
    });
  });

  const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.52), darkOakMat);
  chairSeat.position.y = 0.42;
  chairSeat.castShadow = true;
  chairSeat.receiveShadow = true;
  chairPivot.add(chairSeat);

  // Tilted high back slats
  const backGroup = new THREE.Group();
  backGroup.position.set(0, 0.44, -0.23);
  backGroup.rotation.x = -0.18;
  [-0.24, 0.24].forEach((bx) => {
    const stile = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.76, 0.04), trimWoodMat);
    stile.position.set(bx, 0.38, 0);
    stile.castShadow = true;
    backGroup.add(stile);
  });
  [-0.12, 0, 0.12].forEach((sx) => {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.66, 0.018), darkOakMat);
    slat.position.set(sx, 0.36, 0);
    slat.rotation.z = sx * 0.1; // Slight warped crookedness
    backGroup.add(slat);
  });
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.045), trimWoodMat);
  topRail.position.set(0, 0.76, 0);
  backGroup.add(topRail);
  chairPivot.add(backGroup);

  rockingChairGroup.add(chairPivot);
  livingRoomGroup.add(rockingChairGroup);
  colliders.push({ minX: -3.7, maxX: -2.8, minZ: -4.0, maxZ: -3.1 });

  // --- 6. Rebuilt Ornate Standing Covered Mirror (Zero Z-Fighting, Smooth Non-Clipping Cloth) ---
  const mirrorFocusPos = new THREE.Vector3(-3.82, UPPER_Y + 1.25, -5.12);
  const mirrorGroup = new THREE.Group();
  mirrorGroup.position.set(-3.82, UPPER_Y, -5.12);
  mirrorGroup.rotation.y = Math.PI * 0.24;

  // Trestle feet & lower plinth
  [-0.44, 0.44].forEach((fx) => {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.54), trimWoodMat);
    foot.position.set(fx, 0.045, 0);
    foot.castShadow = true;
    foot.receiveShadow = true;
    mirrorGroup.add(foot);

    const riser = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.12), trimWoodMat);
    riser.position.set(fx, 0.16, 0);
    riser.castShadow = true;
    mirrorGroup.add(riser);
  });
  const stretcher = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.065, 0.09), trimWoodMat);
  stretcher.position.set(0, 0.16, 0);
  stretcher.castShadow = true;
  mirrorGroup.add(stretcher);

  // Solid wooden backing panel (at z = -0.024, cleanly separated behind mirror glass)
  const mirrorBackPanel = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.76, 0.026), darkOakMat);
  mirrorBackPanel.position.set(0, 1.12, -0.024);
  mirrorBackPanel.castShadow = true;
  mirrorGroup.add(mirrorBackPanel);

  // Ornate dark wood perimeter frame rails (front face ends at z = +0.046)
  [-0.43, 0.43].forEach((sx) => {
    const stile = new THREE.Mesh(new THREE.BoxGeometry(0.085, 1.88, 0.072), trimWoodMat);
    stile.position.set(sx, 1.12, 0.01);
    stile.castShadow = true;
    stile.receiveShadow = true;
    mirrorGroup.add(stile);

    // Flush ornate brass corner medallions on upper stiles (never poke through draped cloth)
    const medallion = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.014, 14), brassMat);
    medallion.rotation.x = Math.PI / 2;
    medallion.position.set(sx, 2.02, 0.048);
    mirrorGroup.add(medallion);
  });

  const bottomRail = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.078), trimWoodMat);
  bottomRail.position.set(0, 0.22, 0.01);
  bottomRail.castShadow = true;
  mirrorGroup.add(bottomRail);

  const mirrorTopRail = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.1, 0.082), trimWoodMat);
  mirrorTopRail.position.set(0, 2.02, 0.01);
  mirrorTopRail.castShadow = true;
  mirrorGroup.add(mirrorTopRail);

  const crownCornice = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.065, 0.1), trimWoodMat);
  crownCornice.position.set(0, 2.095, 0.015);
  crownCornice.castShadow = true;
  mirrorGroup.add(crownCornice);

  // Inner tarnished brass bezel framing the glass opening
  const bezelThin = 0.02;
  const bezelZ = 0.026;
  const bezelTop = new THREE.Mesh(new THREE.BoxGeometry(0.77, bezelThin, 0.018), brassMat);
  bezelTop.position.set(0, 1.96, bezelZ);
  mirrorGroup.add(bezelTop);
  const bezelBot = new THREE.Mesh(new THREE.BoxGeometry(0.77, bezelThin, 0.018), brassMat);
  bezelBot.position.set(0, 0.28, bezelZ);
  mirrorGroup.add(bezelBot);
  [-0.375, 0.375].forEach((bx) => {
    const bezelSide = new THREE.Mesh(new THREE.BoxGeometry(bezelThin, 1.68, 0.018), brassMat);
    bezelSide.position.set(bx, 1.12, bezelZ);
    mirrorGroup.add(bezelSide);
  });

  // Reflective antique tarnished mirror plane (strictly at z = +0.008 — 19mm in front of backing, zero Z-fighting)
  const mirrorGlassMat = new THREE.MeshPhysicalMaterial({
    map: textures.mirrorGlassColor,
    color: 0x8ea2b8,
    metalness: 0.9,
    roughness: 0.12,
    clearcoat: 0.75,
    clearcoatRoughness: 0.18,
    transparent: true,
    opacity: 1.0,
  });
  const mirrorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.68), mirrorGlassMat);
  mirrorGlass.position.set(0, 1.12, 0.008);
  mirrorGlass.renderOrder = 2;
  mirrorGroup.add(mirrorGlass);

  // Mount point behind the tarnished mirror glass where the 3D Old Man stands during the Act 1 reveal
  const mirrorCharacterMount = new THREE.Group();
  mirrorCharacterMount.position.set(0, 0.04, -0.23);
  mirrorGroup.add(mirrorCharacterMount);

  // Legacy reflection overlay kept inactive (replaced by real 3D Old Man inside mirrorCharacterMount)
  const vultureRefMat = new THREE.MeshBasicMaterial({
    map: textures.vultureEyeReflection,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const vultureRefPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 1.66), vultureRefMat);
  vultureRefPlane.position.set(0, 1.12, 0.018);
  vultureRefPlane.renderOrder = 2;
  vultureRefPlane.visible = false;
  mirrorGroup.add(vultureRefPlane);

  // Smoothly Sculpted Non-Clipping Draped Linen Cloth Mesh
  const clothMat = new THREE.MeshStandardMaterial({
    map: textures.clothSheetColor,
    bumpMap: textures.clothSheetBump,
    bumpScale: 0.028,
    roughness: 0.96,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  // C1-continuous non-clipping draped linen cloth mesh (local pivot at y = 1.12)
  const clothGeo = new THREE.PlaneGeometry(1.12, 2.1, 26, 38);
  const cPos = clothGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i); // -0.56 .. +0.56
    const y = cPos.getY(i); // -1.05 .. +1.05
    const u = (y + 1.05) / 2.1; // 0 = bottom hem, 1 = rear top edge behind crown

    let z = 0.088; // Strictly proud of cornice front face (+0.065) so zero clipping
    let wy = 0;
    let wx = x;

    if (u <= 0.84) {
      // Smooth front hanging sheet from y = 0.24 up to y = 2.10 (pivot-relative: -0.88 .. +0.98)
      const v = u / 0.84; // 0 at hem, 1 at crown front edge
      const hangFrac = 1.0 - v; // 0 at crown edge, 1 at hem
      const pleats = Math.sin(x * 16.5) * 0.015 * hangFrac * (0.4 + 0.6 * hangFrac);
      // Gentle side wrap strictly outside the cornice edges (|x| > 0.53)
      const edgeWrap = Math.max(0, (Math.abs(x) - 0.525) / 0.035);
      z = 0.088 + hangFrac * 0.022 + pleats - edgeWrap * edgeWrap * 0.018;
      wx = x * (1.0 + hangFrac * 0.028);
      wy = -0.88 + v * 1.86; // -0.88 .. +0.98
    } else {
      // Smooth elliptical arc over top cornice (center local y = +0.98, z = +0.015; peak y = +1.04 => world 2.16)
      const t = (u - 0.84) / 0.16; // 0 .. 1
      const angle = t * Math.PI;
      z = 0.015 + Math.cos(angle) * 0.073; // +0.088 -> +0.015 -> -0.058
      wy = 0.98 + Math.sin(angle) * 0.06; // +0.98 -> +1.04 -> +0.98
      wx = x;
    }
    cPos.setXYZ(i, wx, wy, z);
  }
  clothGeo.computeVertexNormals();

  const mirrorClothMesh = new THREE.Mesh(clothGeo, clothMat);
  mirrorClothMesh.position.set(0, 1.12, 0.0);
  mirrorClothMesh.castShadow = true;
  mirrorClothMesh.receiveShadow = true;
  mirrorGroup.add(mirrorClothMesh);

  // Dedicated Cold Eerie Spotlight + Tight Face Beacon illuminating ONLY the Mirror during blackout
  const mirrorSpotLight = new THREE.SpotLight(0x98c2f0, 0, 7.5, 0.4, 0.72, 1.35);
  mirrorSpotLight.position.set(-2.35, UPPER_Y + 2.55, -3.55);
  mirrorSpotLight.target.position.copy(mirrorFocusPos);
  mirrorSpotLight.castShadow = false;
  livingRoomGroup.add(mirrorSpotLight);
  livingRoomGroup.add(mirrorSpotLight.target);

  const mirrorFaceLight = new THREE.PointLight(0x9ec7f5, 0, 2.6, 1.8);
  mirrorFaceLight.position.set(0, 1.38, 0.52);
  mirrorFaceLight.castShadow = false;
  mirrorGroup.add(mirrorFaceLight);

  // Subtle pale milky-blue Vulture Eye emissive aura bleeding through the mirror shroud on menu hover
  const eyeGlowCanvas = document.createElement('canvas');
  eyeGlowCanvas.width = 256;
  eyeGlowCanvas.height = 256;
  const egCtx = eyeGlowCanvas.getContext('2d')!;
  const outerHalo = egCtx.createRadialGradient(128, 128, 6, 128, 128, 122);
  outerHalo.addColorStop(0, 'rgba(218, 240, 255, 0.92)');
  outerHalo.addColorStop(0.18, 'rgba(150, 198, 242, 0.68)');
  outerHalo.addColorStop(0.45, 'rgba(84, 138, 196, 0.24)');
  outerHalo.addColorStop(1, 'rgba(40, 80, 130, 0)');
  egCtx.fillStyle = outerHalo;
  egCtx.fillRect(0, 0, 256, 256);

  // Faint slit iris & cataract pupil silhouette
  egCtx.fillStyle = 'rgba(235, 248, 255, 0.85)';
  egCtx.beginPath();
  egCtx.ellipse(128, 128, 30, 15, 0, 0, Math.PI * 2);
  egCtx.fill();
  egCtx.fillStyle = 'rgba(18, 34, 52, 0.72)';
  egCtx.beginPath();
  egCtx.arc(128, 128, 6.5, 0, Math.PI * 2);
  egCtx.fill();

  const menuEyeGlowTex = new THREE.CanvasTexture(eyeGlowCanvas);
  menuEyeGlowTex.colorSpace = THREE.SRGBColorSpace;
  const menuEyeGlowMat = new THREE.MeshBasicMaterial({
    map: menuEyeGlowTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const menuEyeGlowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.44, 0.44),
    menuEyeGlowMat,
  );
  menuEyeGlowMesh.position.set(0.03, 1.34, 0.118);
  menuEyeGlowMesh.renderOrder = 3;
  mirrorGroup.add(menuEyeGlowMesh);

  const mirrorProxy = new THREE.Mesh(
    new THREE.BoxGeometry(1.05, 2.1, 0.52),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  mirrorProxy.position.y = 1.05;
  registerPropTarget(mirrorProxy, 'covered_mirror');
  mirrorGroup.add(mirrorProxy);
  allInteractables.push(mirrorProxy);
  livingRoomGroup.add(mirrorGroup);
  colliders.push({ minX: -4.45, maxX: -3.22, minZ: -5.72, maxZ: -4.55 });

  // --- 7. Old Brass Samovar + Steam Particles (Upper East Side Table, X=4.25, Z=-2.4) ---
  const samovarTableGroup = new THREE.Group();
  samovarTableGroup.position.set(4.25, UPPER_Y, -2.4);

  const sTableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 18), darkOakMat);
  sTableTop.position.y = 0.72;
  sTableTop.castShadow = true;
  sTableTop.receiveShadow = true;
  samovarTableGroup.add(sTableTop);

  const sPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.7, 12), trimWoodMat);
  sPedestal.position.y = 0.35;
  sPedestal.castShadow = true;
  samovarTableGroup.add(sPedestal);

  // Composite Brass Samovar (base, urn body, handles, spout, top teapot)
  const samBase = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.24), brassMat);
  samBase.position.y = 0.77;
  samovarTableGroup.add(samBase);

  const samUrn = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.32, 16), brassMat);
  samUrn.position.y = 0.96;
  samUrn.castShadow = true;
  samovarTableGroup.add(samUrn);

  const samNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 0.09, 14), brassMat);
  samNeck.position.y = 1.15;
  samovarTableGroup.add(samNeck);

  const samTeapot = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 12), brassMat);
  samTeapot.scale.set(1, 0.8, 1);
  samTeapot.position.y = 1.24;
  samovarTableGroup.add(samTeapot);

  [-0.14, 0.14].forEach((hx) => {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.009, 8, 14), brassMat);
    handle.position.set(hx, 0.98, 0);
    samovarTableGroup.add(handle);
  });

  // Rising Samovar Steam Sprite Particles
  const steamCount = 26;
  const steamPos = new Float32Array(steamCount * 3);
  const steamPhase = new Float32Array(steamCount);
  for (let i = 0; i < steamCount; i++) {
    steamPhase[i] = i / steamCount;
    steamPos[i * 3] = (Math.random() - 0.5) * 0.08;
    steamPos[i * 3 + 1] = 1.3 + steamPhase[i] * 0.75;
    steamPos[i * 3 + 2] = (Math.random() - 0.5) * 0.08;
  }
  const steamGeo = new THREE.BufferGeometry();
  steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPos, 3));
  const steamMat = new THREE.PointsMaterial({
    map: textures.steamSpriteTexture,
    color: 0xd0d8e0,
    size: 0.16,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  });
  const steamPoints = new THREE.Points(steamGeo, steamMat);
  samovarTableGroup.add(steamPoints);

  livingRoomGroup.add(samovarTableGroup);
  colliders.push({ minX: 3.75, maxX: 4.75, minZ: -2.9, maxZ: -1.9 });

  // --- 8. Carpenter's Workbench + Locked Box + Wall Calendar (Upper East, Z=-4.2) ---
  const benchGroup = new THREE.Group();
  benchGroup.position.set(4.32, UPPER_Y, -4.15);
  benchGroup.rotation.y = -Math.PI / 2;

  const benchTop = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 0.78), darkOakMat);
  benchTop.position.y = 0.84;
  benchTop.castShadow = true;
  benchTop.receiveShadow = true;
  benchGroup.add(benchTop);

  [
    [-0.78, -0.31],
    [0.78, -0.31],
    [-0.78, 0.31],
    [0.78, 0.31],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.8, 0.08), trimWoodMat);
    leg.position.set(lx, 0.4, lz);
    leg.castShadow = true;
    benchGroup.add(leg);
  });

  const lowerShelf = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.04, 0.62), trimWoodMat);
  lowerShelf.position.y = 0.24;
  benchGroup.add(lowerShelf);

  const benchProxy = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.92, 0.84),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  benchProxy.position.y = 0.46;
  registerPropTarget(benchProxy, 'workbench');
  benchGroup.add(benchProxy);
  allInteractables.push(benchProxy);
  livingRoomGroup.add(benchGroup);
  colliders.push({ minX: 3.85, maxX: 4.95, minZ: -5.1, maxZ: -3.2 });

  // Locked 3-Digit Wooden Box on workbench (createPuzzleBox812 with animated dials, lid & Fresnel lens)
  const puzzleBox = createPuzzleBox812({ initialDigits: [0, 0, 0] });
  const boxGroup = puzzleBox.boxGroup;
  boxGroup.position.set(4.28, UPPER_Y + 0.88, -4.55);
  boxGroup.rotation.y = -Math.PI / 2 + 0.16;

  const boxProxyMat = new THREE.MeshBasicMaterial({ visible: false });
  const boxProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.2, 0.28),
    boxProxyMat,
  );
  boxProxy.position.y = 0.08;
  registerPropTarget(boxProxy, 'locked_box');
  boxGroup.add(boxProxy);
  allInteractables.push(boxProxy);

  const lensPickupProxyMat = new THREE.MeshBasicMaterial({ visible: false });
  const lensPickupProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.09, 0.18),
    lensPickupProxyMat,
  );
  lensPickupProxy.position.y = 0.015;
  registerPropTarget(lensPickupProxy, 'smoked_lens_pickup');
  lensPickupProxy.layers.disableAll();
  puzzleBox.lensMesh.add(lensPickupProxy);
  allInteractables.push(lensPickupProxy);

  livingRoomGroup.add(boxGroup);

  // Wall Calendar with circled "8" (NO prompt — player reads visually!)
  const calBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.56, 0.015),
    new THREE.MeshStandardMaterial({
      map: textures.calendarColor,
      roughness: 0.9,
    }),
  );
  calBoard.position.set(W / 2 - 0.02, UPPER_Y + 1.52, -4.15);
  calBoard.rotation.y = -Math.PI / 2;
  calBoard.rotation.z = -0.04; // Slightly crooked
  calBoard.castShadow = true;
  livingRoomGroup.add(calBoard);

  // --- 9. Tall Walnut Wardrobe (Shifted cleanly away from Workbench to prevent door clipping!) ---
  const wardGroup = new THREE.Group();
  wardGroup.position.set(2.58, UPPER_Y, -5.52);

  const wardBack = new THREE.Mesh(new THREE.BoxGeometry(1.36, 2.15, 0.06), darkOakMat);
  wardBack.position.set(0, 1.075, -0.31);
  wardGroup.add(wardBack);

  [-0.66, 0.66].forEach((sx) => {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.15, 0.66), darkOakMat);
    side.position.set(sx, 1.075, 0);
    side.castShadow = true;
    wardGroup.add(side);
  });

  const wardShelf = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.04, 0.58), trimWoodMat);
  wardShelf.position.set(0, 1.08, -0.02);
  wardGroup.add(wardShelf);

  const wardCrown = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.12, 0.74), trimWoodMat);
  wardCrown.position.set(0, 2.21, 0);
  wardCrown.castShadow = true;
  wardGroup.add(wardCrown);

  // Vintage Brass Lamp Oil Can (createOilCan) & unlabeled pill bottles inside wardrobe
  const oilCan = createOilCan({ scale: 1.05 });
  const oilCanGroup = oilCan.group;
  oilCanGroup.position.set(-0.26, 1.1, 0.04);

  const oilCanProxyMat = new THREE.MeshBasicMaterial({ visible: false });
  const oilCanProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.28, 0.24),
    oilCanProxyMat,
  );
  oilCanProxy.position.y = 0.1;
  registerPropTarget(oilCanProxy, 'brass_oil_can');
  oilCanProxy.layers.disableAll();
  oilCanGroup.add(oilCanProxy);
  allInteractables.push(oilCanProxy);
  wardGroup.add(oilCanGroup);

  [-0.02, 0.12].forEach((px) => {
    const pillJar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.09, 10),
      new THREE.MeshStandardMaterial({ color: 0x8b4816, roughness: 0.3 }),
    );
    pillJar.position.set(px, 1.145, 0.05);
    wardGroup.add(pillJar);
  });

  // Left & Right Swinging Doors (capped swing angle stops cleanly before neighboring furniture)
  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.position.set(-0.64, 1.08, 0.32);
  const leftDoorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.62, 2.06, 0.04), trimWoodMat);
  leftDoorMesh.position.x = 0.31;
  leftDoorMesh.castShadow = true;
  leftDoorPivot.add(leftDoorMesh);
  const handleL = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), brassMat);
  handleL.position.set(0.54, 0, 0.035);
  leftDoorPivot.add(handleL);
  const leftDoorProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 2.12, 0.14),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  leftDoorProxy.position.set(0.32, 0, 0.02);
  registerPropTarget(leftDoorProxy, 'wardrobe_doors');
  leftDoorPivot.add(leftDoorProxy);
  allInteractables.push(leftDoorProxy);
  wardGroup.add(leftDoorPivot);

  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.position.set(0.64, 1.08, 0.32);
  const rightDoorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.62, 2.06, 0.04), trimWoodMat);
  rightDoorMesh.position.x = -0.31;
  rightDoorMesh.castShadow = true;
  rightDoorPivot.add(rightDoorMesh);
  const handleR = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), brassMat);
  handleR.position.set(-0.54, 0, 0.035);
  rightDoorPivot.add(handleR);
  const rightDoorProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 2.12, 0.14),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  rightDoorProxy.position.set(-0.32, 0, 0.02);
  registerPropTarget(rightDoorProxy, 'wardrobe_doors');
  rightDoorPivot.add(rightDoorProxy);
  allInteractables.push(rightDoorProxy);
  wardGroup.add(rightDoorPivot);

  livingRoomGroup.add(wardGroup);
  colliders.push({ minX: 1.84, maxX: 3.32, minZ: -5.95, maxZ: -5.04 });

  // --- 10. Searchable Cabinet with Physical Sliding Drawers + 3D Inspectable Clues (Lower East, X=4.45, Z=3.85) ---
  const cabinetGroup = new THREE.Group();
  cabinetGroup.position.set(4.45, 0, 3.85);
  cabinetGroup.rotation.y = -Math.PI / 2;

  const cabFrame = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.86, 0.62), trimWoodMat);
  cabFrame.position.y = 0.43;
  cabFrame.castShadow = true;
  cabFrame.receiveShadow = true;
  cabinetGroup.add(cabFrame);

  const cabTop = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.05, 0.68), darkOakMat);
  cabTop.position.y = 0.88;
  cabTop.castShadow = true;
  cabTop.receiveShadow = true;
  cabinetGroup.add(cabTop);

  // Sliding Upper Drawer + Prescription Clue inside
  const drawerUpperPivot = new THREE.Group();
  drawerUpperPivot.position.set(0, 0.68, 0.28);
  const duFront = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.18, 0.04), darkOakMat);
  drawerUpperPivot.add(duFront);
  const duBox = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.12, 0.44), trimWoodMat);
  duBox.position.set(0, -0.02, -0.22);
  drawerUpperPivot.add(duBox);
  const duHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.12, 8), brassMat);
  duHandle.rotation.z = Math.PI / 2;
  duHandle.position.set(0, 0, 0.035);
  drawerUpperPivot.add(duHandle);

  // Prescription Note resting inside upper drawer
  const rxMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22, 0.28),
    new THREE.MeshStandardMaterial({
      map: textures.prescriptionColor,
      roughness: 0.9,
      side: THREE.DoubleSide,
    }),
  );
  rxMesh.rotation.x = -Math.PI / 2;
  rxMesh.rotation.z = 0.24;
  rxMesh.position.set(-0.18, 0.045, -0.18);
  drawerUpperPivot.add(rxMesh);

  const rxProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.14, 0.34),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  rxProxy.position.set(-0.18, 0.06, -0.18);
  registerPropTarget(rxProxy, 'clue_prescription');
  rxProxy.layers.disableAll();
  drawerUpperPivot.add(rxProxy);
  allInteractables.push(rxProxy);

  const duProxy = new THREE.Mesh(
    new THREE.BoxGeometry(1.16, 0.2, 0.12),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  duProxy.position.set(0, 0, 0.04);
  registerPropTarget(duProxy, 'drawer_upper');
  drawerUpperPivot.add(duProxy);
  allInteractables.push(duProxy);
  cabinetGroup.add(drawerUpperPivot);

  // Sliding Lower Drawer
  const drawerLowerPivot = new THREE.Group();
  drawerLowerPivot.position.set(0, 0.42, 0.28);
  const dlFront = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.2, 0.04), darkOakMat);
  drawerLowerPivot.add(dlFront);
  const dlBox = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.13, 0.44), trimWoodMat);
  dlBox.position.set(0, -0.02, -0.22);
  drawerLowerPivot.add(dlBox);
  const dlHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.12, 8), brassMat);
  dlHandle.rotation.z = Math.PI / 2;
  dlHandle.position.set(0, 0, 0.035);
  drawerLowerPivot.add(dlHandle);

  const dlProxy = new THREE.Mesh(
    new THREE.BoxGeometry(1.16, 0.22, 0.12),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  dlProxy.position.set(0, 0, 0.04);
  registerPropTarget(dlProxy, 'drawer_lower');
  drawerLowerPivot.add(dlProxy);
  allInteractables.push(dlProxy);
  cabinetGroup.add(drawerLowerPivot);

  // Framed Portrait Clue on top of Cabinet (Resident Evil 3D Inspectable!)
  const photoGroup = new THREE.Group();
  photoGroup.position.set(0.22, 1.05, 0.02);
  photoGroup.rotation.y = -0.25;
  photoGroup.rotation.x = -0.14;

  const photoBorder = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.024), brassMat);
  photoBorder.castShadow = true;
  photoGroup.add(photoBorder);
  const photoPic = new THREE.Mesh(
    new THREE.PlaneGeometry(0.19, 0.25),
    new THREE.MeshStandardMaterial({ map: textures.portraitColor, roughness: 0.65 }),
  );
  photoPic.position.z = 0.014;
  photoGroup.add(photoPic);

  const photoProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.36, 0.12),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  registerPropTarget(photoProxy, 'clue_photo');
  photoGroup.add(photoProxy);
  allInteractables.push(photoProxy);
  cabinetGroup.add(photoGroup);

  // Non-interactive atmospheric candle beside frame (no hover prompt)
  const candleStick = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.04, 0.16, 10), brassMat);
  candleStick.position.set(-0.34, 0.98, 0.06);
  cabinetGroup.add(candleStick);

  livingRoomGroup.add(cabinetGroup);
  colliders.push({ minX: 4.02, maxX: 4.98, minZ: 3.12, maxZ: 4.58 });

  // --- 11. Vintage B&W CRT Television — Powered OFF by Default (Lower SW Corner, X=-4.1, Z=4.65) ---
  const tvPosition = new THREE.Vector3(-4.1, 1.22, 4.65);
  const tvGroup = new THREE.Group();
  tvGroup.position.set(-4.1, 0, 4.65);
  tvGroup.rotation.y = Math.PI * 0.72;
  tvGroup.scale.setScalar(1.45);

  const tvStand = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.56, 0.56), trimWoodMat);
  tvStand.position.y = 0.28;
  tvStand.castShadow = true;
  tvGroup.add(tvStand);

  const tvCabinet = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.54, 0.5), darkOakMat);
  tvCabinet.position.y = 0.83;
  tvCabinet.castShadow = true;
  tvGroup.add(tvCabinet);

  const crtOffTex = new THREE.DataTexture(new Uint8Array([5, 7, 10, 255]), 1, 1);
  crtOffTex.colorSpace = THREE.SRGBColorSpace;
  crtOffTex.minFilter = THREE.LinearFilter;
  crtOffTex.magFilter = THREE.LinearFilter;
  crtOffTex.generateMipmaps = false;
  crtOffTex.needsUpdate = true;

  // Keep emissiveMap permanently bound (swapping only Texture instances, never null <-> Texture)
  // so crtMat NEVER triggers mid-game WebGL shader recompilations when TV/static/CCTV toggles.
  const crtMat = new THREE.MeshStandardMaterial({
    color: 0x05070a,
    roughness: 0.14,
    metalness: 0.25,
    emissive: 0x000000,
    emissiveMap: crtOffTex,
    emissiveIntensity: 0,
  });

  const crtScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.4), crtMat);
  crtScreen.position.set(-0.06, 0.84, 0.255);
  tvGroup.add(crtScreen);

  const tvCharacterMount = new THREE.Group();
  tvCharacterMount.name = 'tv_screen_character_mount';
  tvCharacterMount.position.set(-0.06, 0.84, 0.255);
  tvGroup.add(tvCharacterMount);

  // Rotary channel dials & rabbit-ear antennas
  [0.92, 0.78].forEach((dy) => {
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.02, 12), brassMat);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0.28, dy, 0.255);
    tvGroup.add(dial);
  });
  [-0.14, 0.14].forEach((ax, i) => {
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.45, 6), ironMat);
    ant.position.set(ax, 1.28, 0);
    ant.rotation.z = i === 0 ? 0.35 : -0.4;
    tvGroup.add(ant);
  });

  const crtLight = new THREE.PointLight(0xaec2d8, 0, 4.6, 2.0);
  crtLight.position.set(-3.62, 1.24, 4.08);
  crtLight.visible = true;
  livingRoomGroup.add(crtLight);
  livingRoomGroup.add(tvGroup);
  colliders.push({ minX: -4.85, maxX: -3.35, minZ: 3.9, maxZ: 5.4 });

  // --- 12. Tall Warped Wooden Bookshelves + Leaning Books + Crooked Paintings ---
  const buildBookshelf = (x: number, y: number, z: number, rotY: number) => {
    const shelfGroup = new THREE.Group();
    shelfGroup.position.set(x, y, z);
    shelfGroup.rotation.y = rotY;

    const back = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.45, 0.05), trimWoodMat);
    back.position.set(0, 1.225, -0.2);
    shelfGroup.add(back);

    [-0.73, 0.73].forEach((sx) => {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.45, 0.42), darkOakMat);
      side.position.set(sx, 1.225, 0);
      side.castShadow = true;
      shelfGroup.add(side);
    });

    const bookColors = [0x3d1919, 0x1a2820, 0x262133, 0x3b2d1b, 0x22262b];
    [0.12, 0.65, 1.18, 1.72, 2.26].forEach((sy, sIdx) => {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.04, 0.4), darkOakMat);
      plank.position.set(0, sy, 0);
      plank.rotation.z = sIdx === 2 ? -0.018 : 0.01; // Slightly warped sagging shelves
      plank.castShadow = true;
      shelfGroup.add(plank);

      if (sIdx < 4) {
        let bx = -0.62;
        for (let b = 0; b < 11; b++) {
          const bw = 0.04 + ((b + sIdx) % 3) * 0.012;
          const bh = 0.28 + ((b * 7 + sIdx * 3) % 10) * 0.012;
          const bookMat = new THREE.MeshStandardMaterial({
            color: bookColors[(b + sIdx) % bookColors.length],
            roughness: 0.9,
          });
          const book = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.26), bookMat);
          book.position.set(bx, sy + 0.02 + bh / 2, 0.02);
          if (b === 9) {
            book.rotation.z = -0.26; // Leaning old tome
            book.position.x += 0.04;
          }
          shelfGroup.add(book);
          bx += bw + 0.032;
          if (bx > 0.58) break;
        }
      }
    });
    livingRoomGroup.add(shelfGroup);
  };

  buildBookshelf(4.56, 0, 1.45, -Math.PI / 2);
  colliders.push({ minX: 4.18, maxX: 4.98, minZ: 0.65, maxZ: 2.25 });

  buildBookshelf(1.85, 0, 5.56, Math.PI);
  colliders.push({ minX: 1.05, maxX: 2.65, minZ: 5.18, maxZ: 5.98 });

  // 4 Distinct Gothic-Persian Oil Paintings with Cracked Varnish
  const addCrookedPainting = (
    tex: THREE.CanvasTexture,
    x: number,
    y: number,
    z: number,
    rotY: number,
    tiltZ: number,
  ) => {
    const pg = new THREE.Group();
    pg.position.set(x, y, z);
    pg.rotation.y = rotY;
    pg.rotation.z = tiltZ;

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.16, 0.05), trimWoodMat);
    frame.castShadow = true;
    pg.add(frame);

    const art = new THREE.Mesh(
      new THREE.PlaneGeometry(0.76, 1.0),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78 }),
    );
    art.position.z = 0.028;
    pg.add(art);
    livingRoomGroup.add(pg);
  };
  addCrookedPainting(textures.paintingOldMan, -1.8, 1.98, 5.96, Math.PI, 0.05);
  addCrookedPainting(textures.paintingShadowChair, -2.05, UPPER_Y + 1.88, -5.96, 0, 0.035);

  // --- 13. Room-Wide Lantern-Reactive Microscopic Dust Particles (180 optimized for 60 FPS mobile) ---
  const dustCount = 180;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustSeeds = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = (Math.random() - 0.5) * 9.4;
    dustPositions[i * 3 + 1] = 0.25 + Math.random() * 3.1;
    dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 11.2;
    dustSeeds[i] = Math.random() * 6.283;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dustSeeds, 1));

  const dustMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uLightPos: { value: new THREE.Vector3(0, 1.5, 2) },
      uLightDir: { value: new THREE.Vector3(0, 0, -1) },
      uCosOuter: { value: Math.cos(0.45) },
      uLanternStrength: { value: 1.0 },
      uMoonCenter: { value: new THREE.Vector3(-2.8, 1.4, 0.95) },
      uTime: { value: 0 },
    },
    vertexShader: `
      attribute float aSeed;
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vAlphaSeed;
      void main() {
        vec3 p = position;
        p.y += sin(uTime * 0.35 + aSeed) * 0.06;
        p.x += cos(uTime * 0.25 + aSeed * 1.3) * 0.04;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vAlphaSeed = 0.65 + 0.35 * sin(uTime * 0.9 + aSeed);
        vec4 mvPos = viewMatrix * wp;
        gl_PointSize = clamp(18.0 / max(-mvPos.z, 0.4), 1.5, 7.5);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uLightPos;
      uniform vec3 uLightDir;
      uniform float uCosOuter;
      uniform float uLanternStrength;
      uniform vec3 uMoonCenter;
      varying vec3 vWorldPos;
      varying float vAlphaSeed;

      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float softCircle = smoothstep(0.5, 0.05, d);

        // Moonlight shaft catch
        float moonDist = length(vWorldPos - uMoonCenter);
        float moonVis = (1.0 - smoothstep(1.0, 3.3, moonDist)) * 0.34;

        // Lantern beam cone catch
        vec3 toPart = vWorldPos - uLightPos;
        float distL = length(toPart);
        float cosA = dot(toPart / max(distL, 0.001), normalize(uLightDir));
        float cone = smoothstep(uCosOuter, 0.985, cosA);
        float distFade = 1.0 - smoothstep(1.0, 7.5, distL);
        float lanternVis = cone * distFade * uLanternStrength * 0.55;

        float alpha = softCircle * vAlphaSeed * clamp(0.02 + moonVis + lanternVis, 0.02, 0.62);
        vec3 col = mix(vec3(0.72, 0.83, 0.98), vec3(1.0, 0.84, 0.62), clamp(lanternVis * 2.0, 0.0, 1.0));
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const dustPoints = new THREE.Points(dustGeo, dustMaterial);
  livingRoomGroup.add(dustPoints);

  // Collect zone lights & interactables cleanly for ZoneManager
  const livingRoomLights: THREE.Light[] = [
    moonLight,
    windowBounce,
    emberLight,
    mirrorSpotLight,
    mirrorFaceLight,
    crtLight,
  ];
  const livingRoomInteractables = allInteractables.filter((obj) => obj !== doorProxy);

  // --- 14. One-Time Proximity Smell Zones (1.2m radius) ---
  const smellZones: SmellZone[] = [
    {
      id: 'samovar',
      position: new THREE.Vector3(4.25, UPPER_Y + 1.0, -2.4),
      radius: 1.35,
      fired: false,
    },
    {
      id: 'oil',
      position: new THREE.Vector3(2.58, UPPER_Y + 1.0, -4.95),
      radius: 1.3,
      fired: false,
    },
    {
      id: 'hearth',
      position: new THREE.Vector3(-4.2, UPPER_Y + 0.8, -3.4),
      radius: 1.35,
      fired: false,
    },
  ];

  // Interactive Animation State (drawers, wardrobe, pickups, TV, mirror, exit door)
  let drawerUpperOpen = false;
  let drawerLowerOpen = false;
  let wardrobeOpen = false;
  let rxCollected = false;
  let oilCanCollected = false;
  let lensCollected = false;
  let drawerUpperZ = 0.28;
  let drawerLowerZ = 0.28;
  let wardrobeAngle = 0;

  const toggleDrawer = (id: 'drawer_upper' | 'drawer_lower') => {
    if (id === 'drawer_upper') {
      drawerUpperOpen = !drawerUpperOpen;
      if (drawerUpperOpen && !rxCollected) {
        rxProxy.layers.enable(1);
      } else {
        rxProxy.layers.disableAll();
      }
      return drawerUpperOpen;
    }
    drawerLowerOpen = !drawerLowerOpen;
    return drawerLowerOpen;
  };

  const toggleWardrobe = () => {
    wardrobeOpen = !wardrobeOpen;
    if (wardrobeOpen && !oilCanCollected) {
      oilCanProxy.layers.enable(1);
    } else {
      oilCanProxy.layers.disableAll();
    }
    return wardrobeOpen;
  };

  const hideClueMesh = (
    id: 'clue_photo' | 'clue_prescription' | 'brass_oil_can' | 'smoked_lens',
  ) => {
    if (id === 'clue_photo') {
      photoGroup.visible = false;
      photoProxy.layers.disableAll();
    } else if (id === 'clue_prescription') {
      rxCollected = true;
      rxMesh.visible = false;
      rxProxy.layers.disableAll();
    } else if (id === 'brass_oil_can') {
      oilCanCollected = true;
      oilCanGroup.visible = false;
      oilCanProxy.layers.disableAll();
    } else if (id === 'smoked_lens') {
      lensCollected = true;
      puzzleBox.lensMesh.visible = false;
      lensPickupProxy.layers.disableAll();
      boxProxy.layers.enable(1);
    }
  };

  const groundHeightAt = (z: number) => {
    if (z >= -0.8) return 0;
    if (z <= -1.15) return UPPER_Y;
    const t = (-0.8 - z) / 0.35;
    return t * UPPER_Y;
  };

  const isOnLivingRugAt = (x: number, z: number) =>
    x >= -3.6 && x <= 3.6 && z >= -0.05 && z <= 5.15;

  const setHiddenTextLanguage = (lang: Language) => {
    hiddenTextMaterial.uniforms.uMap.value =
      lang === 'fa' ? textures.hiddenDoorFa : textures.hiddenDoorEn;
  };

  const hideHiddenDoorText = () => {
    hiddenTextMesh.visible = false;
    hiddenTextMaterial.uniforms.uSlitActive.value = 0;
  };

  let tvPoweredOn = false;
  let cctvActive = false;
  let hasPlayedCctvVideo = false;
  let cctvPlayStarting = false;
  let cctvEnded = false;
  let cctvHoldStaticAfterEnd = false;
  let cctvSilhouetteActive = false;
  let tvJumpscareLightIntensity = 0;
  let doorCreakAt7sTriggered = false;
  let crtShutoffAnimTimer = -1;
  let crtShutoffCanvas: HTMLCanvasElement | null = null;
  let crtShutoffTex: THREE.CanvasTexture | null = null;
  let cctvCallbacks: LivingRoomCctvCallbacks = {};
  let cctvDisposed = false;
  let cctvVideo: HTMLVideoElement | null = null;
  let cctvVideoTexture: THREE.VideoTexture | null = null;
  let roomBlackout = false;
  let curtainsClosed = false;
  let curtainBlend = 0;
  let doorAjar = false;
  let doorWideOpen = false;
  let doorSlammed = false;
  let doorSlamElapsed = 0;
  let livingRoomCulled = false;
  let exitDoorMode: 'closed' | 'ajar' | 'open' | 'slammed' = 'closed';
  let mirrorClothDropped = false;
  let clothDropBlend = 0;
  let menuEyeTarget = 0.2;
  let menuEyeCurrent = 0.2;
  let menuEyeActive = true;
  let menuDoorPreview = false;
  let menuTvPreview = false;

  let cctvWarmupAttempted = false;

  const turnOffCrtScreenImmediate = () => {
    crtShutoffAnimTimer = -1;
    cctvSilhouetteActive = false;
    if (crtShutoffTex) {
      crtShutoffTex.dispose();
      crtShutoffTex = null;
    }
    crtShutoffCanvas = null;
    crtMat.emissiveMap = crtOffTex;
    crtMat.color.setHex(0x05070a);
    crtMat.emissive.setHex(0x000000);
    crtMat.emissiveIntensity = 0;
    crtMat.roughness = 0.14;
    crtMat.metalness = 0.25;
    crtLight.intensity = 0;
  };

  const startCrtTurnOffAnimation = () => {
    if (roomBlackout || typeof document === 'undefined') {
      turnOffCrtScreenImmediate();
      return;
    }
    if (!crtShutoffCanvas) {
      crtShutoffCanvas = document.createElement('canvas');
      crtShutoffCanvas.width = 128;
      crtShutoffCanvas.height = 96;
    }
    if (!crtShutoffTex) {
      crtShutoffTex = new THREE.CanvasTexture(crtShutoffCanvas);
      crtShutoffTex.colorSpace = THREE.SRGBColorSpace;
      crtShutoffTex.minFilter = THREE.LinearFilter;
      crtShutoffTex.magFilter = THREE.LinearFilter;
      crtShutoffTex.generateMipmaps = false;
    }
    crtShutoffAnimTimer = 0;
    crtMat.emissiveMap = crtShutoffTex;
    crtMat.color.setHex(0x0d1016);
    crtMat.emissive.setHex(0xdceaff);
    crtMat.emissiveIntensity = 1.05;
    crtMat.roughness = 0.22;
  };

  const checkCctvDoorCreakTrigger = () => {
    if (
      cctvActive &&
      !cctvEnded &&
      !doorCreakAt7sTriggered &&
      cctvVideo &&
      cctvVideo.currentTime >= 6.5
    ) {
      doorCreakAt7sTriggered = true;
      cctvCallbacks.onDoorCreak7s?.();
    }
  };

  const handleCctvVideoEnded = () => {
    if (cctvDisposed || cctvEnded) return;
    cctvEnded = true;
    cctvActive = false;
    menuTvPreview = false;
    if (cctvVideo) {
      try {
        cctvVideo.pause();
      } catch {
        // Ignore
      }
    }
    if (cctvHoldStaticAfterEnd) {
      tvPoweredOn = true;
      textures.updateCrtStatic(0, cctvSilhouetteActive, true);
      crtMat.emissiveMap = textures.crtStaticTexture;
      crtMat.color.setHex(0x0c0e14);
      crtMat.emissive.setHex(0xdce6f2);
      crtMat.emissiveIntensity = roomBlackout ? 0 : cctvSilhouetteActive ? 1.05 : 0.92;
      crtMat.roughness = 0.38;
      crtLight.intensity = roomBlackout ? 0 : cctvSilhouetteActive ? 0.65 : 0.55;
      return;
    }
    tvPoweredOn = false;
    cctvCallbacks.onEnded?.();
    startCrtTurnOffAnimation();
  };

  const setCctvHoldStaticAfterEnd = (hold: boolean) => {
    cctvHoldStaticAfterEnd = hold;
  };

  const showTvShadowSilhouette = (active: boolean) => {
    cctvSilhouetteActive = active;
    if (active) {
      cctvHoldStaticAfterEnd = true;
      cctvActive = false;
      cctvEnded = true;
      tvPoweredOn = true;
      menuTvPreview = false;
      if (cctvVideo && !cctvVideo.paused) {
        try {
          cctvVideo.pause();
        } catch {
          // Ignore
        }
      }
      textures.updateCrtStatic(0, true, true);
      crtMat.emissiveMap = textures.crtStaticTexture;
      crtMat.color.setHex(0x0c0e14);
      crtMat.emissive.setHex(0xdce6f2);
      crtMat.emissiveIntensity = roomBlackout ? 0 : 1.08;
      crtMat.roughness = 0.34;
      crtMat.metalness = 0.06;
      crtLight.intensity = roomBlackout ? 0 : 0.68;
    }
  };

  const setTvJumpscareLight = (intensity: number) => {
    tvJumpscareLightIntensity = Math.max(0, intensity);
    if (tvJumpscareLightIntensity > 0.01 && !roomBlackout) {
      crtLight.intensity = tvJumpscareLightIntensity;
      crtMat.emissiveIntensity = 1.35;
    } else if (!cctvActive && !tvPoweredOn) {
      crtLight.intensity = 0;
    }
  };

  const triggerTvCrtShutoff = () => {
    cctvHoldStaticAfterEnd = false;
    cctvSilhouetteActive = false;
    tvJumpscareLightIntensity = 0;
    if (!cctvEnded) {
      cctvEnded = true;
    }
    cctvActive = false;
    tvPoweredOn = false;
    menuTvPreview = false;
    if (cctvVideo && !cctvVideo.paused) {
      try {
        cctvVideo.pause();
      } catch {
        // Ignore
      }
    }
    cctvCallbacks.onEnded?.();
    startCrtTurnOffAnimation();
  };

  const ensureCctvVideoTexture = (): {
    video: HTMLVideoElement;
    texture: THREE.VideoTexture;
  } | null => {
    if (cctvDisposed) return null;
    if (cctvVideo && cctvVideoTexture) {
      return { video: cctvVideo, texture: cctvVideoTexture };
    }
    if (typeof document === 'undefined') return null;

    const resolvedVideoUrl =
      getCachedAssetBlobUrl('/video/old_man_cctv.mp4') ?? '/video/old_man_cctv.mp4';
    const video = document.createElement('video');
    video.src = resolvedVideoUrl;
    video.crossOrigin = 'anonymous';
    video.loop = false;
    video.playsInline = true;
    video.preload = 'auto';
    video.muted = true;
    video.volume = 0;

    video.ontimeupdate = () => {
      checkCctvDoorCreakTrigger();
    };
    video.onended = () => {
      handleCctvVideoEnded();
    };

    const vTex = new THREE.VideoTexture(video);
    vTex.colorSpace = THREE.SRGBColorSpace;
    vTex.minFilter = THREE.LinearFilter;
    vTex.magFilter = THREE.LinearFilter;
    vTex.generateMipmaps = false;

    cctvVideo = video;
    cctvVideoTexture = vTex;
    return { video, texture: vTex };
  };

  const warmUpCctvVideo = (renderer?: THREE.WebGLRenderer) => {
    if (cctvDisposed || cctvWarmupAttempted) return;
    cctvWarmupAttempted = true;
    const media = ensureCctvVideoTexture();
    if (!media) return;
    const { video, texture } = media;
    const uploadFirstFrame = () => {
      if (cctvDisposed || cctvActive) return;
      if (renderer && video.readyState >= 2) {
        try {
          renderer.initTexture(texture);
        } catch {
          // Ignore WebGL texture init errors before frame decode
        }
      }
    };
    if (video.readyState >= 2) {
      uploadFirstFrame();
    } else {
      video.addEventListener('loadeddata', uploadFirstFrame, { once: true });
      try {
        video.load();
      } catch {
        // Ignore transient video load warning
      }
    }
  };

  const playCctvVideo = async (_audioOpts?: { muted?: boolean; volume?: number }): Promise<boolean> => {
    if (cctvDisposed || hasPlayedCctvVideo || cctvEnded || cctvPlayStarting) {
      return false;
    }
    const media = ensureCctvVideoTexture();
    if (!media || cctvDisposed) return false;

    cctvPlayStarting = true;
    const { video, texture } = media;
    video.loop = false;
    video.muted = true;
    video.volume = 0;
    try {
      if (video.currentTime > 0) {
        video.currentTime = 0;
      }
    } catch {
      // Ignore if metadata not loaded yet
    }

    cctvActive = true;
    tvPoweredOn = true;

    crtMat.emissiveMap = texture;
    crtMat.color.setHex(0x0c0e14);
    crtMat.emissive.setHex(0xffffff);
    crtMat.emissiveIntensity = roomBlackout ? 0 : 1.05;
    crtMat.roughness = 0.26;
    crtMat.metalness = 0.04;

    crtLight.intensity = roomBlackout ? 0 : 0.72;

    try {
      await video.play();
      hasPlayedCctvVideo = true;
      cctvPlayStarting = false;
      return true;
    } catch {
      cctvPlayStarting = false;
      return false;
    }
  };

  const pauseCctvVideo = () => {
    if (cctvVideo && !cctvVideo.paused) {
      try {
        cctvVideo.pause();
      } catch {
        // Ignore
      }
    }
  };

  const resumeCctvVideo = () => {
    if (cctvActive && !cctvEnded && !cctvDisposed && cctvVideo && cctvVideo.paused) {
      void cctvVideo.play().catch(() => {});
    }
  };

  const setCctvAudio = (_audioOpts: { muted: boolean; volume: number }) => {
    if (!cctvVideo || cctvDisposed) return;
    cctvVideo.muted = true;
    cctvVideo.volume = 0;
  };

  const disposeCctvVideo = () => {
    if (cctvDisposed) return;
    cctvDisposed = true;
    cctvActive = false;
    crtShutoffAnimTimer = -1;

    if (cctvVideo) {
      try {
        cctvVideo.ontimeupdate = null;
        cctvVideo.onended = null;
        cctvVideo.pause();
        cctvVideo.removeAttribute('src');
        cctvVideo.load();
      } catch {
        // Ignore
      }
      cctvVideo = null;
    }

    if (cctvVideoTexture) {
      cctvVideoTexture.dispose();
      cctvVideoTexture = null;
    }

    if (crtShutoffTex) {
      crtShutoffTex.dispose();
      crtShutoffTex = null;
    }
    crtShutoffCanvas = null;

    crtMat.emissiveMap = crtOffTex;
    crtOffTex.dispose();
  };

  const setMenuEyeHover = (hovering: boolean, activeInMenu: boolean) => {
    menuEyeActive = activeInMenu;
    menuEyeTarget = activeInMenu ? (hovering ? 1.0 : 0.22) : 0;
  };

  const setMenuPreviewDoorOpen = (open: boolean) => {
    if (doorSlammed) return;
    menuDoorPreview = open;
  };

  const isExitDoorClosed = () =>
    !exitHorrorDoor.isOpen() && Math.abs(exitHorrorDoor.doorLeaf.rotation.y) < 0.04;

  const setMenuPreviewTVGlow = (active: boolean) => {
    menuTvPreview = active;
    if (tvPoweredOn || cctvActive || hasPlayedCctvVideo || cctvEnded) return;
    if (active) {
      crtMat.emissiveMap = textures.crtStaticTexture;
      crtMat.color.setHex(0x0c0e14);
      crtMat.emissive.setHex(0x9fb8d4);
      crtMat.emissiveIntensity = 0.56;
      crtMat.roughness = 0.36;
      crtLight.intensity = roomBlackout ? 0 : 0.32;
    } else {
      turnOffCrtScreenImmediate();
    }
  };

  const triggerTVOn = () => {
    if (cctvActive || hasPlayedCctvVideo || cctvEnded) return false;
    if (tvPoweredOn) return false;
    tvPoweredOn = true;
    crtMat.emissiveMap = textures.crtStaticTexture;
    crtMat.color.setHex(0x0c0e14);
    crtMat.emissive.setHex(0xd8e4f0);
    crtMat.emissiveIntensity = 0.96;
    crtMat.roughness = 0.45;
    crtLight.intensity = roomBlackout ? 0 : 0.5;
    return true;
  };

  const openLockedBox = () => {
    if (!puzzleBox.isUnlocked()) {
      puzzleBox.setDigits(8, 1, 2);
    }
    if (!lensCollected) {
      boxProxy.layers.disableAll();
      puzzleBox.lensMesh.visible = true;
      lensPickupProxy.layers.enable(1);
    }
  };

  const setDoorAjar = (open: boolean) => {
    if (doorSlammed) return;
    doorAjar = open;
    if (open) {
      hideHiddenDoorText();
    }
  };

  const setDoorWideOpen = (open: boolean) => {
    if (doorSlammed) return;
    doorWideOpen = open;
    if (open) {
      doorAjar = true;
      hideHiddenDoorText();
    }
  };

  let onLivingRoomSlamComplete: (() => void) | null = null;
  const setOnLivingRoomSlamComplete = (cb: () => void) => {
    onLivingRoomSlamComplete = cb;
  };

  const slamExitDoor = () => {
    if (doorSlammed) return;
    doorSlammed = true;
    exitDoorMode = 'slammed';
    doorWideOpen = false;
    doorAjar = false;
    doorSlamElapsed = 0;
    exitHorrorDoor.close(0.15);
    hideHiddenDoorText();
  };

  let fireplaceAudioActive = false;
  const setFireplaceAudioActive = (active: boolean) => {
    if (active) {
      if (roomBlackout || livingRoomCulled || !livingRoomGroup.visible) return;
      if (!soundManager.isInitialized()) return;
      soundManager.attachLoopToObject('fireplace_crackle', emberBed);
      fireplaceAudioActive = true;
    } else if (fireplaceAudioActive) {
      soundManager.stopLoopOnObject(emberBed, 'fireplace_crackle');
      fireplaceAudioActive = false;
    }
  };

  const setLivingRoomVisible = (visible: boolean) => {
    livingRoomGroup.visible = visible;
    livingRoomCulled = !visible;
    if (!visible) {
      setFireplaceAudioActive(false);
    }
  };

  const resetForNonEuclideanReturn = () => {
    doorSlammed = false;
    doorAjar = false;
    doorWideOpen = false;
    menuDoorPreview = false;
    cctvSilhouetteActive = false;
    exitDoorMode = 'closed';
    exitHorrorDoor.close(0.01);
    exitHorrorDoor.update(1.0);
    exitHorrorDoor.doorLeaf.rotation.y = 0;
    livingRoomCulled = false;
    livingRoomGroup.visible = true;
    if (!cctvActive && !hasPlayedCctvVideo && !cctvEnded) {
      tvPoweredOn = false;
      triggerTVOn();
    }
  };

  const setCurtainsClosed = (closed: boolean) => {
    curtainsClosed = closed;
  };

  const setMirrorSpotIntensity = (intensity: number) => {
    mirrorSpotLight.intensity = intensity;
    mirrorFaceLight.intensity = intensity > 0 ? Math.min(2.1, intensity * 0.14) : 0;
  };

  const setMirrorClothDropped = (dropped: boolean) => {
    mirrorClothDropped = dropped;
  };

  const setMirrorVultureOpacity = (alpha: number) => {
    const clamped = THREE.MathUtils.clamp(alpha, 0, 1);
    vultureRefMat.opacity = 0;
    vultureRefPlane.visible = false;
    const revealing = clamped > 0.01;
    mirrorBackPanel.visible = !revealing;
    mirrorGlassMat.opacity = revealing ? THREE.MathUtils.lerp(1.0, 0.24, clamped) : 1.0;
    mirrorGlassMat.depthWrite = !revealing;
  };

  let currentQuality: ResolvedGraphicsQuality = 'high';
  let currentProfile = GRAPHICS_TIER_PROFILES.high;

  const setGraphicsQuality = (quality: ResolvedGraphicsQuality) => {
    currentQuality = quality;
    currentProfile = GRAPHICS_TIER_PROFILES[quality];

    dustPoints.visible = currentProfile.dustEnabled;
    if (currentProfile.dustEnabled) {
      dustGeo.setDrawRange(0, Math.max(1, Math.round(dustCount * currentProfile.dustDensity)));
    } else {
      dustGeo.setDrawRange(0, 0);
    }

    steamPoints.visible = currentProfile.dustEnabled;
    if (currentProfile.dustEnabled) {
      steamGeo.setDrawRange(0, Math.max(1, Math.round(steamCount * currentProfile.dustDensity)));
    } else {
      steamGeo.setDrawRange(0, 0);
    }

    mirrorGlassMat.clearcoat =
      quality === 'potato'
        ? 0
        : quality === 'low'
          ? 0.25
          : quality === 'medium_low'
            ? 0.45
            : quality === 'medium'
              ? 0.55
              : 0.75;

    if (!roomBlackout) {
      windowBounce.intensity =
        quality === 'potato' || quality === 'low'
          ? 0
          : quality === 'medium_low'
            ? 0.95
            : quality === 'medium'
              ? 1.35
              : 1.8;
      if (currentProfile.secondaryLightsScale <= 0) {
        emberLight.intensity = 0;
      }
    }
  };

  const setRoomBlackout = (active: boolean) => {
    roomBlackout = active;
    if (active) {
      setFireplaceAudioActive(false);
      menuEyeActive = false;
      menuEyeTarget = 0;
      menuEyeCurrent = 0;
      menuEyeGlowMat.opacity = 0;
      menuEyeGlowMesh.visible = false;
      hideHiddenDoorText();
      moonLight.intensity = 0;
      windowBounce.intensity = 0;
      moonPlane.visible = false;
      emberLight.intensity = 0;
      emberBed.visible = false;
      crtLight.intensity = 0;
      if (tvPoweredOn) {
        crtMat.emissiveIntensity = 0;
      }
    } else {
      moonLight.intensity = 0.6;
      windowBounce.intensity =
        currentQuality === 'potato' || currentQuality === 'low'
          ? 0
          : currentQuality === 'medium_low'
            ? 0.95
            : currentQuality === 'medium'
              ? 1.35
              : 1.8;
      moonPlane.visible = true;
      emberBed.visible = true;
      if (tvPoweredOn) {
        crtLight.intensity = 0.5;
        crtMat.emissiveIntensity = 0.9;
      }
    }
  };

  const updateExitDoor = (dt: number) => {
    // High-speed ~0.15s exit door slam -> invokes ZoneManager to fully disable Act 1 Living Room
    if (doorSlammed) {
      doorSlamElapsed += dt;
      exitHorrorDoor.update(dt);
      if (
        (!exitHorrorDoor.isOpen() && Math.abs(exitHorrorDoor.doorLeaf.rotation.y) <= 0.015) ||
        doorSlamElapsed >= 0.22
      ) {
        exitHorrorDoor.doorLeaf.rotation.y = 0;
        if (!livingRoomCulled) {
          setLivingRoomVisible(false);
          onLivingRoomSlamComplete?.();
        }
      }
    } else if (doorWideOpen || menuDoorPreview) {
      if (exitDoorMode !== 'open') {
        exitDoorMode = 'open';
        exitHorrorDoor.open(0.65);
      }
      exitHorrorDoor.update(dt);
    } else if (doorAjar) {
      exitDoorMode = 'ajar';
      exitHorrorDoor.doorLeaf.rotation.y = THREE.MathUtils.damp(
        exitHorrorDoor.doorLeaf.rotation.y,
        0.36,
        5.2,
        dt,
      );
    } else {
      if (exitDoorMode !== 'closed') {
        exitDoorMode = 'closed';
        exitHorrorDoor.close(0.55);
      }
      exitHorrorDoor.update(dt);
    }
  };

  const updateLivingRoom = (elapsed: number, dt: number) => {
    // Skip Living Room animations completely once disabled by ZoneManager
    if (!livingRoomGroup.visible) {
      return { chairRockVelocity: 0 };
    }

    hiddenTextMaterial.uniforms.uTime.value = elapsed;
    if (dustPoints.visible) {
      dustMaterial.uniforms.uTime.value = elapsed;
    }

    // Animated rain trickle down window (disabled on potato tier)
    if (currentProfile.rainEnabled) {
      textures.windowRainBump.offset.y = (textures.windowRainBump.offset.y + dt * 0.09) % 1;
      textures.windowRainAlpha.offset.y = textures.windowRainBump.offset.y;
    }

    // Animated B&W CRT static snow, CCTV video playback, OR CRT turn-off collapse animation
    if (crtShutoffAnimTimer >= 0) {
      crtShutoffAnimTimer += dt;
      const dur = 0.26;
      const p = Math.min(1, crtShutoffAnimTimer / dur);
      if (crtShutoffCanvas && crtShutoffTex) {
        const c2d = crtShutoffCanvas.getContext('2d');
        if (c2d) {
          const w = crtShutoffCanvas.width;
          const h = crtShutoffCanvas.height;
          c2d.fillStyle = '#05070a';
          c2d.fillRect(0, 0, w, h);
          if (p < 0.55) {
            const hp = p / 0.55;
            const barH = Math.max(2, h * (1 - hp) * 0.65);
            c2d.fillStyle = '#dceaff';
            c2d.fillRect(0, (h - barH) * 0.5, w, barH);
          } else {
            const wp = (p - 0.55) / 0.45;
            const barW = Math.max(2, w * (1 - wp));
            const alpha = Math.max(0, 1 - wp * 0.9);
            c2d.fillStyle = `rgba(235, 245, 255, ${alpha.toFixed(3)})`;
            c2d.fillRect((w - barW) * 0.5, h * 0.5 - 1.5, barW, 3);
          }
          crtShutoffTex.needsUpdate = true;
        }
      }
      crtMat.emissiveIntensity = roomBlackout ? 0 : Math.max(0, (1 - p) * 1.15);
      crtLight.intensity = roomBlackout ? 0 : Math.max(0, (1 - p) * 0.55);
      if (p >= 1) {
        turnOffCrtScreenImmediate();
      }
    } else if (cctvActive && !cctvEnded) {
      checkCctvDoorCreakTrigger();
      if (cctvVideo?.ended) {
        handleCctvVideoEnded();
      } else if (!roomBlackout) {
        crtLight.intensity =
          tvJumpscareLightIntensity > 0.01
            ? tvJumpscareLightIntensity
            : 0.68 + Math.sin(elapsed * 14) * 0.08;
      }
    } else if ((tvPoweredOn || menuTvPreview) && !roomBlackout && !cctvEnded) {
      textures.updateCrtStatic(elapsed, cctvSilhouetteActive);
      if (tvJumpscareLightIntensity > 0.01) {
        crtLight.intensity = tvJumpscareLightIntensity;
        crtMat.emissiveIntensity = 1.35;
      } else if (tvPoweredOn) {
        crtLight.intensity = 0.42 + Math.random() * 0.2;
      } else {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 9.3) * Math.cos(elapsed * 4.1);
        crtMat.emissiveIntensity = 0.42 + pulse * 0.14;
        crtLight.intensity = 0.26 + pulse * 0.12;
      }
    } else if (tvPoweredOn && !roomBlackout && (cctvHoldStaticAfterEnd || cctvSilhouetteActive)) {
      textures.updateCrtStatic(elapsed, cctvSilhouetteActive);
      if (tvJumpscareLightIntensity > 0.01) {
        crtLight.intensity = tvJumpscareLightIntensity;
        crtMat.emissiveIntensity = 1.35;
      } else {
        crtLight.intensity = cctvSilhouetteActive
          ? 0.58 + Math.random() * 0.14
          : 0.46 + Math.random() * 0.18;
      }
    }

    // Dying fireplace embers pulse + cozy low-volume 3D HRTF crackle loop (suppressed during blackout)
    if (!roomBlackout) {
      emberLight.intensity =
        (0.34 + Math.sin(elapsed * 5.2) * 0.08 + Math.cos(elapsed * 11.7) * 0.05) *
        currentProfile.secondaryLightsScale;
      if (!fireplaceAudioActive && !livingRoomCulled && livingRoomGroup.visible) {
        setFireplaceAudioActive(true);
      }
    }

    // Antique warped chair slowly rocks on its own
    const rockAngle = Math.sin(elapsed * 1.15) * 0.085;
    const rockVel = Math.cos(elapsed * 1.15) * 0.098;
    chairPivot.rotation.x = rockAngle;

    // Gentle rising steam from boiling brass samovar (skipped when indoor particles disabled)
    if (steamPoints.visible) {
      const sAttr = steamGeo.getAttribute('position') as THREE.BufferAttribute;
      const activeSteam = Math.max(1, Math.round(steamCount * currentProfile.dustDensity));
      for (let i = 0; i < activeSteam; i++) {
        steamPhase[i] = (steamPhase[i] + dt * 0.22) % 1;
        const p = steamPhase[i];
        sAttr.setY(i, 1.32 + p * 0.78);
        sAttr.setX(i, Math.sin(elapsed * 1.6 + i) * 0.03 * (0.5 + p));
      }
      sAttr.needsUpdate = true;
    }

    // Damped drawer slide & capped wardrobe door swing animations (zero clipping!)
    drawerUpperZ = THREE.MathUtils.damp(
      drawerUpperZ,
      drawerUpperOpen ? 0.56 : 0.28,
      10,
      dt,
    );
    drawerUpperPivot.position.z = drawerUpperZ;

    drawerLowerZ = THREE.MathUtils.damp(
      drawerLowerZ,
      drawerLowerOpen ? 0.54 : 0.28,
      10,
      dt,
    );
    drawerLowerPivot.position.z = drawerLowerZ;

    wardrobeAngle = THREE.MathUtils.damp(
      wardrobeAngle,
      wardrobeOpen ? 1.0 : 0,
      8,
      dt,
    );
    leftDoorPivot.rotation.y = -wardrobeAngle * 1.18;
    rightDoorPivot.rotation.y = wardrobeAngle * 1.05;

    // 812 puzzle box dials, hinged lid & brass oil can update
    puzzleBox.update(dt);
    oilCan.update(dt);

    // Window curtains snap shut during blackout
    curtainBlend = THREE.MathUtils.damp(curtainBlend, curtainsClosed ? 1 : 0, 18, dt);
    if (curtains.length === 2) {
      curtains[0].position.z = THREE.MathUtils.lerp(-0.96, -0.46, curtainBlend);
      curtains[1].position.z = THREE.MathUtils.lerp(0.94, 0.46, curtainBlend);
      const sx = THREE.MathUtils.lerp(1.6, 2.75, curtainBlend);
      curtains[0].scale.x = sx;
      curtains[1].scale.x = sx;
    }

    // Mirror cloth slipping smoothly down into a crumpled heap cleanly in front of the mirror base
    clothDropBlend = THREE.MathUtils.damp(
      clothDropBlend,
      mirrorClothDropped ? 1 : 0,
      5.5,
      dt,
    );
    if (clothDropBlend > 0.001) {
      const ease = clothDropBlend * clothDropBlend * (3 - 2 * clothDropBlend);
      mirrorClothMesh.position.y = THREE.MathUtils.lerp(1.12, 0.16, ease);
      mirrorClothMesh.position.z = THREE.MathUtils.lerp(0.0, 0.34, ease);
      mirrorClothMesh.rotation.x = THREE.MathUtils.lerp(0.0, -1.24, ease);
      mirrorClothMesh.scale.set(
        THREE.MathUtils.lerp(1.0, 1.06, ease),
        THREE.MathUtils.lerp(1.0, 0.22, ease),
        THREE.MathUtils.lerp(1.0, 1.2, ease),
      );
    }

    // Menu Vulture Eye emissive glow inside mirror (damps smoothly to 0 once diving/playing)
    if (!roomBlackout && (menuEyeActive || menuEyeCurrent > 0.002)) {
      menuEyeCurrent = THREE.MathUtils.damp(menuEyeCurrent, menuEyeTarget, 6.2, dt);
      if (menuEyeCurrent <= 0.002 && !menuEyeActive) {
        menuEyeCurrent = 0;
        menuEyeGlowMat.opacity = 0;
        menuEyeGlowMesh.visible = false;
        mirrorFaceLight.intensity = 0;
        mirrorSpotLight.intensity = 0;
      } else {
        menuEyeGlowMesh.visible = true;
        const pulse = 0.88 + Math.sin(elapsed * 2.4) * 0.12;
        menuEyeGlowMat.opacity = menuEyeCurrent * 0.62 * pulse;
        const s = 0.94 + menuEyeCurrent * 0.24;
        menuEyeGlowMesh.scale.set(s, s, 1);
        mirrorFaceLight.intensity = menuEyeCurrent * 1.35 * pulse;
        mirrorSpotLight.intensity = menuEyeCurrent * 2.6 * pulse;
      }
    }

    return { chairRockVelocity: rockVel };
  };

  const disposeExitDoor = () => {
    setFireplaceAudioActive(false);
    soundManager.detachFromObject(hearthGroup);
    disposeCctvVideo();
    puzzleBox.dispose();
    oilCan.dispose();
    boxProxyMat.dispose();
    lensPickupProxyMat.dispose();
    oilCanProxyMat.dispose();
    exitHorrorDoor.dispose();
  };

  livingRoomGroup.userData.hallwayDoorMesh = exitDoorAudioMesh;
  livingRoomGroup.userData.hallwayDoorAudioAnchor = exitDoorCenterAnchor;
  livingRoomGroup.userData.setFireplaceAudioActive = setFireplaceAudioActive;
  livingRoomGroup.userData.cctvController = {
    playCctvVideo,
    warmUpCctvVideo,
    pauseCctvVideo,
    resumeCctvVideo,
    setCctvAudio,
    disposeCctvVideo,
    isCctvActive: () => cctvActive,
    setCallbacks: (callbacks: LivingRoomCctvCallbacks) => {
      cctvCallbacks = { ...callbacks };
    },
  } satisfies LivingRoomCctvController;

  return {
    roomGroup,
    livingRoomGroup,
    hallwayDoorMesh: exitDoorAudioMesh,
    hallwayDoorAudioAnchor: exitDoorCenterAnchor,
    sharedMaterials: {
      floorMat,
      wallMat,
      trimWoodMat,
      darkOakMat,
      brassMat,
      ironMat,
      ceilingMat,
      rugMat,
    },
    dims: { H, UPPER_Y, doorTopY, bwTransomH },
    livingRoomLights,
    livingRoomInteractables,
    allInteractables,
    colliders,
    exitDoorBlocker,
    smellZones,
    hiddenTextMaterial,
    hiddenTextMesh,
    dustMaterial,
    moonLight,
    tvPosition,
    tvCharacterMount,
    mirrorFocusPos,
    mirrorCharacterMount,
    groundHeightAt,
    isOnLivingRugAt,
    toggleDrawer,
    toggleWardrobe,
    hideClueMesh,
    setHiddenTextLanguage,
    hideHiddenDoorText,
    triggerTVOn,
    openLockedBox,
    setDoorAjar,
    setDoorWideOpen,
    setLivingRoomVisible,
    resetForNonEuclideanReturn,
    slamExitDoor,
    setOnLivingRoomSlamComplete,
    setRoomBlackout,
    setCurtainsClosed,
    setMirrorSpotIntensity,
    setMirrorClothDropped,
    setMirrorVultureOpacity,
    setMenuEyeHover,
    setMenuPreviewDoorOpen,
    isExitDoorClosed,
    setMenuPreviewTVGlow,
    setCctvHoldStaticAfterEnd,
    showTvShadowSilhouette,
    setTvJumpscareLight,
    triggerTvCrtShutoff,
    updateExitDoor,
    updateLivingRoom,
    disposeExitDoor,
    playCctvVideo,
    pauseCctvVideo,
    resumeCctvVideo,
    setCctvAudio,
    disposeCctvVideo,
    setGraphicsQuality,
  };
}
