import * as THREE from 'three';
import type { AudioManager } from '../audio';
import type { ProceduralTexturePack } from '../textures';
import type { HoveredPropInfo, Language } from '../types';

export interface CanvasRotationPuzzleCallbacks {
  getLanguage: () => Language;
  onSolved: () => void;
  onPuzzleReset?: () => void;
}

interface CanvasPaintingDef {
  id: 'seed' | 'worm' | 'bird' | 'vulture';
  orderIndex: number;
  position: readonly [number, number, number];
  rotY: number;
  startDeg: number;
  targetDegs: readonly number[];
  baseTextureRotationRad: number;
  uCenter: number;
  vCenter: number;
  medallionPxRadius: number;
  labelFa: string;
  labelEn: string;
}

interface CanvasDialState {
  def: CanvasPaintingDef;
  paintingGroup: THREE.Group;
  dialPivot: THREE.Group;
  dialMesh: THREE.Mesh;
  worldPos: THREE.Vector3;
  currentDeg: number;
  locked: boolean;
  animating: boolean;
  animFromRad: number;
  animToRad: number;
  animElapsed: number;
  animDuration: number;
  prevRotationZ: number;
}

const IMAGE_W = 1200;
const IMAGE_H = 896;
const FRAME_W = 2.1;
const FRAME_H = FRAME_W * (IMAGE_H / IMAGE_W); // 1.568m (exact 1200:896 ratio)
const DIAL_DIAMETER = 1.2;
const DIAL_RADIUS = DIAL_DIAMETER * 0.5; // 0.60m -> 1.2m wide circular dial
const TURN_DURATION_SEC = 0.5;
const RESET_DURATION_SEC = 0.72;
const DUST_COUNT = 96;

const CANVAS_DEFS: readonly CanvasPaintingDef[] = [
  {
    id: 'seed',
    orderIndex: 0,
    // Left (West) wall between Fireplace chimney and Window bay
    position: [-4.965, 2.08, -1.48],
    rotY: Math.PI / 2,
    startDeg: 180,
    targetDegs: [0],
    baseTextureRotationRad: 0,
    uCenter: 592 / IMAGE_W,
    vCenter: 1 - 438 / IMAGE_H,
    medallionPxRadius: 232,
    labelFa: 'تابلوی بذر و ریشه‌ها',
    labelEn: 'Painting: Seed & Roots',
  },
  {
    id: 'worm',
    orderIndex: 1,
    // Left (West) wall between Window bay and CRT TV
    position: [-4.965, 1.98, 3.02],
    rotY: Math.PI / 2,
    startDeg: 90,
    targetDegs: [0, 180],
    // Raw canvas_2.webp paints the worm vertically; +90° UV offset maps 90° -> vertical, 0°/180° -> horizontal
    baseTextureRotationRad: Math.PI / 2,
    uCenter: 598 / IMAGE_W,
    vCenter: 1 - 444 / IMAGE_H,
    medallionPxRadius: 230,
    labelFa: 'تابلوی کرم و ترک دیوار',
    labelEn: 'Painting: Worm & Wall Cracks',
  },
  {
    id: 'bird',
    orderIndex: 2,
    // Right (East) wall between Samovar and Bookshelf
    position: [4.965, 2.06, -0.58],
    rotY: -Math.PI / 2,
    startDeg: 0,
    targetDegs: [180],
    baseTextureRotationRad: 0,
    uCenter: 598 / IMAGE_W,
    vCenter: 1 - 444 / IMAGE_H,
    medallionPxRadius: 230,
    labelFa: 'تابلوی پرنده و انعکاس ماه',
    labelEn: 'Painting: Bird & Moon Reflection',
  },
  {
    id: 'vulture',
    orderIndex: 3,
    // Right (East) wall centered cleanly above the Searchable Cabinet
    position: [4.965, 2.14, 3.85],
    rotY: -Math.PI / 2,
    startDeg: 0,
    targetDegs: [180],
    baseTextureRotationRad: 0,
    uCenter: 598 / IMAGE_W,
    vCenter: 1 - 444 / IMAGE_H,
    medallionPxRadius: 230,
    labelFa: 'تابلوی کرکس و صخره‌ها',
    labelEn: 'Painting: Fallen Vulture',
  },
];

const _raycaster = new THREE.Raycaster();
const _ndcCenter = new THREE.Vector2(0, 0);

function degToShortestWrappedRad(deg: number): number {
  const norm = ((deg % 360) + 360) % 360;
  const signed = norm > 180 ? norm - 360 : norm;
  return (signed * Math.PI) / 180;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function createMedallionDialGeometry(def: CanvasPaintingDef): THREE.CircleGeometry {
  const geo = new THREE.CircleGeometry(DIAL_RADIUS, 64);
  const posAttr = geo.attributes.position;
  const uvAttr = geo.attributes.uv;

  // Preserve default [0..1] disk UVs in uv1 so the circular alphaMask samples full dial bounds
  const uv1Array = new Float32Array(uvAttr.count * 2);
  for (let i = 0; i < uvAttr.count; i++) {
    uv1Array[i * 2] = uvAttr.getX(i);
    uv1Array[i * 2 + 1] = uvAttr.getY(i);
  }
  geo.setAttribute('uv1', new THREE.BufferAttribute(uv1Array, 2));

  // Remap primary UV to sample strictly the circular medallion region of canvas_X.webp
  const rU = def.medallionPxRadius / IMAGE_W;
  const rV = def.medallionPxRadius / IMAGE_H;
  const cosA = Math.cos(def.baseTextureRotationRad);
  const sinA = Math.sin(def.baseTextureRotationRad);

  for (let i = 0; i < posAttr.count; i++) {
    const nx = posAttr.getX(i) / DIAL_RADIUS;
    const ny = posAttr.getY(i) / DIAL_RADIUS;
    const rx = nx * cosA - ny * sinA;
    const ry = nx * sinA + ny * cosA;
    uvAttr.setXY(i, def.uCenter + rx * rU, def.vCenter + ry * rV);
  }
  uvAttr.needsUpdate = true;
  return geo;
}

export class CanvasRotationPuzzle {
  public readonly rootGroup = new THREE.Group();
  private readonly dials: CanvasDialState[] = [];
  private readonly dialMeshes: THREE.Object3D[] = [];
  private readonly geometriesToDispose: THREE.BufferGeometry[] = [];
  private readonly materialsToDispose: THREE.Material[] = [];

  private readonly rewardLight: THREE.PointLight;
  private readonly dustGeo: THREE.BufferGeometry;
  private readonly dustMat: THREE.PointsMaterial;
  private readonly dustPoints: THREE.Points;
  private readonly dustBasePositions = new Float32Array(DUST_COUNT * 3);
  private readonly dustVelocities = new Float32Array(DUST_COUNT * 3);

  private readonly interactionOrder: number[] = [];
  private readonly dialJustFinished = [false, false, false, false];
  private awaitingFinalEvaluation = false;
  private finalEvaluationTimer = 0;
  private lastAdjustedDialIndex: number | null = null;
  private solved = false;
  private isResetting = false;
  private celebrationActive = false;
  private celebrationTimer = 0;
  private hoveredDialIndex: number | null = null;
  private enabled = true;
  private lastRaycastMs = 0;
  private disposed = false;

  constructor(
    livingRoomGroup: THREE.Group,
    textures: ProceduralTexturePack,
    frameWoodMat: THREE.MeshStandardMaterial,
    private readonly audio: AudioManager,
    private readonly callbacks: CanvasRotationPuzzleCallbacks,
  ) {
    this.rootGroup.name = 'living_room_4canvas_puzzle';
    _raycaster.layers.set(1);
    _raycaster.far = 2.6;

    // Configure radial dial alpha mask to sample uv1 [0..1]
    const dialMaskTex = textures.puzzleDialMaskTexture;
    dialMaskTex.channel = 1;

    const frameBackingGeo = new THREE.BoxGeometry(FRAME_W + 0.04, FRAME_H + 0.04, 0.024);
    const outerCanvasGeo = new THREE.PlaneGeometry(FRAME_W, FRAME_H);
    const dialShadowGeo = new THREE.RingGeometry(DIAL_RADIUS * 0.96, DIAL_RADIUS * 1.035, 64);
    const dialShadowMat = new THREE.MeshBasicMaterial({
      color: 0x070503,
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
    });
    this.geometriesToDispose.push(frameBackingGeo, outerCanvasGeo, dialShadowGeo);
    this.materialsToDispose.push(dialShadowMat);

    CANVAS_DEFS.forEach((def, idx) => {
      const paintingGroup = new THREE.Group();
      paintingGroup.name = `puzzle_canvas_${def.id}`;
      paintingGroup.position.set(def.position[0], def.position[1], def.position[2]);
      paintingGroup.rotation.y = def.rotY;

      // Solid wooden outer frame backing
      const backing = new THREE.Mesh(frameBackingGeo, frameWoodMat);
      backing.position.z = -0.014;
      backing.castShadow = true;
      backing.receiveShadow = true;
      paintingGroup.add(backing);

      // Static rectangular oil painting background + outer carved frame artwork
      const canvasTex = textures.puzzleCanvasTextures[idx];
      const outerMat = new THREE.MeshStandardMaterial({
        map: canvasTex,
        roughness: 0.74,
        metalness: 0.04,
      });
      this.materialsToDispose.push(outerMat);
      const outerMesh = new THREE.Mesh(outerCanvasGeo, outerMat);
      outerMesh.position.z = 0;
      outerMesh.receiveShadow = true;
      paintingGroup.add(outerMesh);

      // Subtle bevel drop shadow beneath the protruding circular dial
      const dialShadow = new THREE.Mesh(dialShadowGeo, dialShadowMat);
      dialShadow.position.z = 0.005;
      paintingGroup.add(dialShadow);

      // Forward-offset (Z +0.01) 1.2m circular rotating Dial mesh
      const dialPivot = new THREE.Group();
      dialPivot.position.set(0, 0, 0.01);
      dialPivot.rotation.z = degToShortestWrappedRad(def.startDeg);

      const dialGeo = createMedallionDialGeometry(def);
      const dialMat = new THREE.MeshStandardMaterial({
        map: canvasTex,
        alphaMap: dialMaskTex,
        alphaTest: 0.42,
        roughness: 0.68,
        metalness: 0.08,
      });
      this.geometriesToDispose.push(dialGeo);
      this.materialsToDispose.push(dialMat);

      const dialMesh = new THREE.Mesh(dialGeo, dialMat);
      dialMesh.name = `puzzle_canvas_dial_${def.id}`;
      dialMesh.castShadow = true;
      dialMesh.receiveShadow = true;
      // ONLY the circular center dial receives click/interact raycasts (layer 1)
      dialMesh.layers.enable(1);
      dialMesh.userData.canvasDialIndex = idx;
      dialPivot.add(dialMesh);

      paintingGroup.add(dialPivot);
      this.rootGroup.add(paintingGroup);

      const worldPos = new THREE.Vector3(def.position[0], def.position[1], def.position[2]);
      this.dials.push({
        def,
        paintingGroup,
        dialPivot,
        dialMesh,
        worldPos,
        currentDeg: def.startDeg,
        locked: false,
        animating: false,
        animFromRad: dialPivot.rotation.z,
        animToRad: dialPivot.rotation.z,
        animElapsed: 0,
        animDuration: TURN_DURATION_SEC,
        prevRotationZ: dialPivot.rotation.z,
      });
      this.dialMeshes.push(dialMesh);
      this.audio.registerStoneDialPositionalTarget(idx, dialMesh);
    });

    // Pre-parked completion reward light attached to livingRoomGroup so ZoneManager
    // always tracks & parks it for invariant scene light counts from boot onward.
    this.rewardLight = new THREE.PointLight(0xebd29a, 0, 9.5, 1.65);
    this.rewardLight.position.set(0, 1.95, -4.4);
    this.rewardLight.castShadow = false;
    this.rewardLight.visible = true;
    livingRoomGroup.add(this.rewardLight);

    // Pre-allocated completion dust motes bursting from the 4 medallions & hallway door
    const posBuf = new Float32Array(DUST_COUNT * 3);
    for (let i = 0; i < DUST_COUNT; i++) {
      if (i < 64) {
        const c = CANVAS_DEFS[i % 4];
        const inwardSign = c.position[0] < 0 ? 1 : -1;
        this.dustBasePositions[i * 3] = c.position[0] + inwardSign * 0.08;
        this.dustBasePositions[i * 3 + 1] = c.position[1] + (Math.random() - 0.5) * 0.7;
        this.dustBasePositions[i * 3 + 2] = c.position[2] + (Math.random() - 0.5) * 0.7;
        this.dustVelocities[i * 3] = inwardSign * (0.28 + Math.random() * 0.45);
        this.dustVelocities[i * 3 + 1] = 0.08 + Math.random() * 0.25;
        this.dustVelocities[i * 3 + 2] = (Math.random() - 0.5) * 0.3;
      } else {
        // Golden shimmer along the Hallway Door seal as it releases
        this.dustBasePositions[i * 3] = (Math.random() - 0.5) * 0.9;
        this.dustBasePositions[i * 3 + 1] = 0.55 + Math.random() * 1.9;
        this.dustBasePositions[i * 3 + 2] = -5.72;
        this.dustVelocities[i * 3] = (Math.random() - 0.5) * 0.25;
        this.dustVelocities[i * 3 + 1] = 0.14 + Math.random() * 0.28;
        this.dustVelocities[i * 3 + 2] = 0.22 + Math.random() * 0.42;
      }
      posBuf[i * 3] = this.dustBasePositions[i * 3];
      posBuf[i * 3 + 1] = this.dustBasePositions[i * 3 + 1];
      posBuf[i * 3 + 2] = this.dustBasePositions[i * 3 + 2];
    }

    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(posBuf, 3));
    this.dustMat = new THREE.PointsMaterial({
      map: textures.dustSpriteTexture,
      color: 0xf4dca4,
      size: 0.14,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustPoints = new THREE.Points(this.dustGeo, this.dustMat);
    this.dustPoints.visible = false;
    this.dustPoints.frustumCulled = false;
    this.rootGroup.add(this.dustPoints);

    livingRoomGroup.add(this.rootGroup);
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getRewardLight(): THREE.PointLight {
    return this.rewardLight;
  }

  public setEnabled(enabled: boolean): void {
    if (this.disposed) return;
    this.enabled = enabled;
    this.rootGroup.visible = enabled;
    if (!enabled) {
      this.hoveredDialIndex = null;
      this.rewardLight.intensity = 0;
      this.dustPoints.visible = false;
      this.audio.stopAllStoneDialGrinds(false);
      for (let i = 0; i < this.dials.length; i++) {
        this.dials[i].dialMesh.layers.disableAll();
      }
    } else {
      for (let i = 0; i < this.dials.length; i++) {
        const dial = this.dials[i];
        if (!dial.locked && !this.solved) {
          dial.dialMesh.layers.enable(1);
        }
      }
    }
  }

  public isSolved(): boolean {
    return this.solved;
  }

  public isHovered(): boolean {
    return this.enabled && this.hoveredDialIndex !== null;
  }

  public getHoveredPrompt(language: Language): HoveredPropInfo | null {
    if (!this.enabled || this.hoveredDialIndex === null || this.solved) return null;
    const dial = this.dials[this.hoveredDialIndex];
    if (!dial || dial.locked) return null;
    return {
      id: 'canvas_puzzle_dial',
      label: language === 'fa' ? dial.def.labelFa : dial.def.labelEn,
      hint:
        language === 'fa'
          ? 'چرخاندن صفحه دایره‌ای (۹۰ درجه) [E / کلیک]'
          : 'Rotate central medallion (90°) [E / Click]',
    };
  }

  public updateHover(
    camera: THREE.Camera,
    roomActive: boolean,
    allowHover: boolean,
  ): boolean {
    const prev = this.hoveredDialIndex;
    if (
      !this.enabled ||
      !roomActive ||
      !allowHover ||
      this.solved ||
      this.isResetting ||
      this.disposed
    ) {
      this.hoveredDialIndex = null;
      return prev !== null;
    }

    const nowMs = performance.now();
    if (nowMs - this.lastRaycastMs < 55) {
      return false;
    }
    this.lastRaycastMs = nowMs;

    _raycaster.setFromCamera(_ndcCenter, camera);
    const hits = _raycaster.intersectObjects(this.dialMeshes, false);
    if (hits.length > 0) {
      const idx = hits[0].object.userData.canvasDialIndex;
      if (typeof idx === 'number' && this.dials[idx] && !this.dials[idx].locked) {
        this.hoveredDialIndex = idx;
      } else {
        this.hoveredDialIndex = null;
      }
    } else {
      this.hoveredDialIndex = null;
    }

    return prev !== this.hoveredDialIndex;
  }

  public interact(): boolean {
    if (
      !this.enabled ||
      this.solved ||
      this.isResetting ||
      this.hoveredDialIndex === null ||
      this.disposed
    ) {
      return false;
    }
    const dial = this.dials[this.hoveredDialIndex];
    if (!dial || dial.locked || dial.animating) {
      return false;
    }

    const paintingNumber = dial.def.orderIndex + 1; // 1: Seed, 2: Worm, 3: Bird, 4: Vulture
    const lastIdx = this.interactionOrder.length - 1;

    // If 4 sequence entries are already recorded and the player switches to another painting,
    // immediately treat the attempt as failed and reset all 4 dials blindly.
    if (
      this.interactionOrder.length >= this.dials.length &&
      this.interactionOrder[lastIdx] !== paintingNumber
    ) {
      this.triggerReset();
      return true;
    }

    // Consecutive clicks on the same dial update its angle without counting extra sequence entries
    if (lastIdx < 0 || this.interactionOrder[lastIdx] !== paintingNumber) {
      this.interactionOrder.push(paintingNumber);
    }

    this.awaitingFinalEvaluation = false;
    this.finalEvaluationTimer = 0;
    this.lastAdjustedDialIndex = this.hoveredDialIndex;

    // Rotate 90° clockwise smoothly over 0.5s (motion-driven stone_dial_grind runs in update)
    dial.currentDeg = (dial.currentDeg + 270) % 360;
    dial.animFromRad = dial.dialPivot.rotation.z;
    dial.animToRad = dial.animFromRad - Math.PI / 2;
    dial.animElapsed = 0;
    dial.animDuration = TURN_DURATION_SEC;
    dial.animating = true;
    return true;
  }

  private isBlindCombinationCorrect(): boolean {
    if (this.interactionOrder.length !== this.dials.length) {
      return false;
    }
    // Condition A: Exact sequence [1, 2, 3, 4] (Seed -> Worm -> Bird -> Vulture)
    for (let i = 0; i < this.dials.length; i++) {
      if (this.interactionOrder[i] !== i + 1) {
        return false;
      }
    }
    // Condition B: Target angles for all 4 dials
    for (let i = 0; i < this.dials.length; i++) {
      const dial = this.dials[i];
      if (!dial.def.targetDegs.includes(dial.currentDeg)) {
        return false;
      }
    }
    return true;
  }

  private triggerReset() {
    this.isResetting = true;
    this.interactionOrder.length = 0;
    this.awaitingFinalEvaluation = false;
    this.finalEvaluationTimer = 0;
    this.lastAdjustedDialIndex = null;
    this.hoveredDialIndex = null;

    for (let i = 0; i < this.dials.length; i++) {
      const dial = this.dials[i];
      dial.locked = false;
      dial.dialMesh.layers.enable(1);
      dial.currentDeg = dial.def.startDeg;
      dial.animFromRad = dial.dialPivot.rotation.z;
      dial.animToRad = degToShortestWrappedRad(dial.def.startDeg);
      dial.animElapsed = 0;
      dial.animDuration = RESET_DURATION_SEC;
      dial.animating = Math.abs(dial.animToRad - dial.animFromRad) > 0.001;
      if (!dial.animating) {
        dial.dialPivot.rotation.z = dial.animToRad;
      }
    }

    this.callbacks.onPuzzleReset?.();
  }

  private triggerSolvedCelebration(lastWorldPos: THREE.Vector3) {
    this.solved = true;
    this.awaitingFinalEvaluation = false;
    this.finalEvaluationTimer = 0;
    this.lastAdjustedDialIndex = null;
    this.hoveredDialIndex = null;
    for (let i = 0; i < this.dials.length; i++) {
      this.dials[i].locked = true;
      this.dials[i].dialMesh.layers.disableAll();
    }
    this.celebrationActive = true;
    this.celebrationTimer = 0;

    // Position the reward light cleanly near the hallway door / Vulture wall pulse
    this.rewardLight.position.set(
      THREE.MathUtils.lerp(lastWorldPos.x, 0, 0.72),
      2.05,
      -4.6,
    );
    this.rewardLight.intensity = 4.4;

    const posAttr = this.dustGeo.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    arr.set(this.dustBasePositions);
    posAttr.needsUpdate = true;
    this.dustMat.opacity = 0.9;
    this.dustPoints.visible = true;

    this.audio.playCanvasPuzzleComplete(lastWorldPos);
    this.callbacks.onSolved();
  }

  public update(dt: number) {
    if (!this.enabled || this.disposed) return;

    let anyAnimating = false;
    for (let i = 0; i < this.dials.length; i++) {
      const dial = this.dials[i];
      this.dialJustFinished[i] = false;
      if (!dial.animating) continue;

      dial.animElapsed += dt;
      const t = Math.min(1, dial.animElapsed / Math.max(0.01, dial.animDuration));
      const eased = easeInOutCubic(t);
      dial.dialPivot.rotation.z = THREE.MathUtils.lerp(
        dial.animFromRad,
        dial.animToRad,
        eased,
      );

      if (t >= 1) {
        dial.dialPivot.rotation.z = dial.animToRad;
        dial.animating = false;
        this.dialJustFinished[i] = true;

        // Blind evaluation only once all 4 sequence steps have been interacted with
        if (
          !this.isResetting &&
          !this.solved &&
          this.interactionOrder.length >= this.dials.length
        ) {
          if (this.isBlindCombinationCorrect()) {
            this.triggerSolvedCelebration(dial.worldPos);
          } else {
            // Allow brief consecutive-click grace on the 4th dial (for 180°/270° turns)
            // before resetting all 4 dials cleanly without per-dial clues.
            this.awaitingFinalEvaluation = true;
            this.finalEvaluationTimer = 0;
          }
        }
      } else {
        anyAnimating = true;
      }
    }

    if (this.isResetting && !anyAnimating) {
      this.isResetting = false;
    }

    if (this.awaitingFinalEvaluation && !this.isResetting && !this.solved && !anyAnimating) {
      this.finalEvaluationTimer += dt;
      const stillHoveringLastDial =
        this.hoveredDialIndex !== null &&
        this.hoveredDialIndex === this.lastAdjustedDialIndex;
      const settleThresholdSec = stillHoveringLastDial ? 1.65 : 0.55;
      if (this.finalEvaluationTimer >= settleThresholdSec) {
        this.triggerReset();
      }
    }

    // Drive each dial's attached 3D positional stone_dial_grind.mp3 independently based on motion.
    // On failure reset, all 4 rotating dials trigger simultaneously and stop the exact frame they land.
    for (let i = 0; i < this.dials.length; i++) {
      const dial = this.dials[i];
      const currentRotationZ = dial.dialPivot.rotation.z;
      const deltaRotation = Math.abs(currentRotationZ - dial.prevRotationZ);
      dial.prevRotationZ = currentRotationZ;

      const dialMoving =
        !this.solved &&
        (dial.animating || (!this.dialJustFinished[i] && deltaRotation > 0.001));

      if (dialMoving) {
        const angularVelocity = deltaRotation / Math.max(dt, 1 / 120);
        const playbackRate =
          deltaRotation > 0.0005
            ? THREE.MathUtils.clamp(0.85 + (angularVelocity / 5.2) * 0.3, 0.85, 1.15)
            : 0.92;
        this.audio.updateStoneDialGrindForDial(i, true, playbackRate);
      } else {
        this.audio.updateStoneDialGrindForDial(i, false);
      }
    }

    if (this.celebrationActive) {
      this.celebrationTimer += dt;
      const dur = 3.2;
      const p = Math.min(1, this.celebrationTimer / dur);

      // Warm golden-ivory pulse decaying cleanly back to 0
      this.rewardLight.intensity = 4.4 * Math.pow(1 - p, 1.7);

      const posAttr = this.dustGeo.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < DUST_COUNT; i++) {
        const i3 = i * 3;
        arr[i3] += this.dustVelocities[i3] * dt;
        arr[i3 + 1] += this.dustVelocities[i3 + 1] * dt;
        arr[i3 + 2] += this.dustVelocities[i3 + 2] * dt;
      }
      posAttr.needsUpdate = true;
      this.dustMat.opacity = Math.max(0, 0.88 * (1 - p));

      if (p >= 1) {
        this.celebrationActive = false;
        this.rewardLight.intensity = 0;
        this.dustPoints.visible = false;
      }
    }
  }

  public forceSolve() {
    this.solved = true;
    this.isResetting = false;
    this.interactionOrder.length = 0;
    this.awaitingFinalEvaluation = false;
    this.finalEvaluationTimer = 0;
    this.lastAdjustedDialIndex = null;
    this.hoveredDialIndex = null;
    for (let i = 0; i < this.dials.length; i++) {
      const dial = this.dials[i];
      const targetDeg = dial.def.targetDegs[0];
      dial.currentDeg = targetDeg;
      dial.locked = true;
      dial.animating = false;
      dial.dialPivot.rotation.z = degToShortestWrappedRad(targetDeg);
      dial.prevRotationZ = dial.dialPivot.rotation.z;
      dial.dialMesh.layers.disableAll();
    }
    this.audio.stopAllStoneDialGrinds(false);
    this.celebrationActive = false;
    this.rewardLight.intensity = 0;
    this.dustPoints.visible = false;
  }

  public dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;
    this.audio.stopAllStoneDialGrinds(true);
    this.celebrationActive = false;
    this.rewardLight.intensity = 0;
    this.rewardLight.removeFromParent();
    this.rootGroup.removeFromParent();
    this.dustGeo.dispose();
    this.dustMat.dispose();
    for (let i = 0; i < this.geometriesToDispose.length; i++) {
      this.geometriesToDispose[i].dispose();
    }
    for (let i = 0; i < this.materialsToDispose.length; i++) {
      this.materialsToDispose[i].dispose();
    }
  }
}
