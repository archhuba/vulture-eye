import * as THREE from 'three';
import type { HoveredPropInfo, Inspect3DItemId, InventoryItem, Language, PropId } from '../types';
import { createOldManCharacter, type OldManController } from './oldManCharacter';
import { sampleBedImprintHeight } from '../rooms/oldManRoomBuilder';

export type ClimaxItemId = 'golden_pocket_watch' | 'old_eyeglasses';

type ClimaxStage =
  | 'idle'
  | 'look_at_bed'
  | 'wait_turn_around'
  | 'nobody_behind'
  | 'wait_turn_back'
  | 'jumpscare_flash'
  | 'blackout'
  | 'fade_in'
  | 'awakened';

export interface ClimaxAudioOptions {
  sfxVolume: number;
  muted: boolean;
}

export interface OldManClimaxCallbacks {
  showSubtitle: (speaker: string, text: string, durationMs: number) => void;
  onVanishOldManFromBed: () => void;
  onSetBedNeatAndEmpty: () => void;
  onTriggerLightningFlash: (intensity: number) => void;
  onSetJumpscareRigActive: (active: boolean, elapsed?: number) => void;
  onBoostStress: (minStress: number) => void;
  getLanguage: () => Language;
  getAudioOptions: () => ClimaxAudioOptions;
  isHeartConditionMode?: () => boolean;
}

export interface ClimaxUpdateOutput {
  yaw: number;
  pitch: number;
  blockPlayerLook: boolean;
}

const CLIMAX_ITEM_METADATA: Record<
  ClimaxItemId,
  {
    nameFa: string;
    nameEn: string;
    descFa: string;
    descEn: string;
    noteFa: string;
    noteEn: string;
  }
> = {
  golden_pocket_watch: {
    nameFa: 'ساعت جیبی طلایی',
    nameEn: 'Golden Pocket Watch',
    descFa: 'ساعت جیبی طلایی با عقربه‌های متوقف‌شده',
    descEn: 'Antique gold pocket watch with stopped hands',
    noteFa:
      'قاب طلایی کهنه با صفحه ترک‌خورده. عقربه‌ها روی یک لحظه بی‌حرکت مانده‌اند، اما زنجیرش هنوز اندکی گرم است.',
    noteEn:
      'An aged gold pocket watch with a hairline crack across the enamel face. Its hands have stopped, yet the chain still holds a faint warmth.',
  },
  old_eyeglasses: {
    nameFa: 'عینک کهنه',
    nameEn: 'Old Eyeglasses',
    descFa: 'عینک سیمی قدیمی با یک شیشه کدر',
    descEn: 'Bent wire-rim spectacles with one clouded lens',
    noteFa:
      'قاب سیمی خمیده با لولای شل. شیشه سمت راست آن کدر و شیری‌رنگ است، انگار سال‌ها فقط از یک چشم دنیا را می‌دید.',
    noteEn:
      'Bent wire-rim spectacles with a loose hinge. The right lens is clouded and milky, worn down as if only one eye ever looked through them.',
  },
};

const BED_LOOK_TARGET = new THREE.Vector3(-4.1, 4.58, -23.62);
const _raycaster = new THREE.Raycaster();
const _centerNdc = new THREE.Vector2(0, 0);
const _camForward = new THREE.Vector3();
const _refForwardXZ = new THREE.Vector3();
const _curForwardXZ = new THREE.Vector3();

function shortestAngleDiff(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function createWatchDialTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e8dfc9';
  ctx.beginPath();
  ctx.arc(128, 128, 122, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#70582c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle hairline crack across dial
  ctx.strokeStyle = 'rgba(40, 34, 28, 0.42)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(46, 74);
  ctx.lineTo(116, 124);
  ctx.lineTo(168, 186);
  ctx.stroke();

  // Roman numerals around perimeter
  const numerals = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  ctx.fillStyle = '#1f1b18';
  ctx.font = "700 18px 'Georgia', serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.fillText(numerals[i], 128 + Math.cos(ang) * 86, 128 + Math.sin(ang) * 86);
  }

  // Sub-seconds ring
  ctx.strokeStyle = '#6c5a3f';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(128, 170, 22, 0, Math.PI * 2);
  ctx.stroke();

  // Blued-steel watch hands stopped at 12:00
  ctx.strokeStyle = '#182230';
  ctx.lineCap = 'round';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(128, 134);
  ctx.lineTo(128, 72);
  ctx.stroke();

  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(128, 136);
  ctx.lineTo(128, 52);
  ctx.stroke();

  ctx.fillStyle = '#9c7834';
  ctx.beginPath();
  ctx.arc(128, 128, 6, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildGoldenPocketWatchMesh(
  trackedGeoms?: THREE.BufferGeometry[],
  trackedMats?: THREE.Material[],
  trackedTex?: THREE.CanvasTexture[],
): THREE.Group {
  const g = new THREE.Group();
  const trackG = <T extends THREE.BufferGeometry>(geo: T): T => {
    trackedGeoms?.push(geo);
    return geo;
  };
  const trackM = <T extends THREE.Material>(mat: T): T => {
    trackedMats?.push(mat);
    return mat;
  };

  const goldMat = trackM(
    new THREE.MeshStandardMaterial({
      color: 0xd4a64a,
      roughness: 0.24,
      metalness: 0.92,
    }),
  );
  const agedGoldMat = trackM(
    new THREE.MeshStandardMaterial({
      color: 0x9b742a,
      roughness: 0.38,
      metalness: 0.86,
    }),
  );
  const dialTex = createWatchDialTexture();
  trackedTex?.push(dialTex);
  const dialMat = trackM(
    new THREE.MeshStandardMaterial({
      map: dialTex,
      roughness: 0.45,
      metalness: 0.05,
    }),
  );
  const glassMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: 0xeaf2f8,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.34,
      clearcoat: 1.0,
    }),
  );

  // Main watch body case
  const caseBody = new THREE.Mesh(
    trackG(new THREE.CylinderGeometry(0.036, 0.036, 0.013, 28)),
    goldMat,
  );
  g.add(caseBody);

  // Beveled outer bezel ring
  const bezel = new THREE.Mesh(
    trackG(new THREE.TorusGeometry(0.0355, 0.0036, 10, 28)),
    goldMat,
  );
  bezel.rotation.x = Math.PI / 2;
  bezel.position.y = 0.0055;
  g.add(bezel);

  // Enamel dial face & crystal
  const dial = new THREE.Mesh(trackG(new THREE.CircleGeometry(0.032, 26)), dialMat);
  dial.rotation.x = -Math.PI / 2;
  dial.position.y = 0.0068;
  g.add(dial);

  const crystal = new THREE.Mesh(trackG(new THREE.CircleGeometry(0.0325, 24)), glassMat);
  crystal.rotation.x = -Math.PI / 2;
  crystal.position.y = 0.008;
  g.add(crystal);

  // Hinged open hunter lid propped back
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.006, -0.036);
  lidPivot.rotation.x = -Math.PI * 0.58;
  const lidDisc = new THREE.Mesh(
    trackG(new THREE.CylinderGeometry(0.035, 0.035, 0.003, 24)),
    agedGoldMat,
  );
  lidDisc.position.set(0, 0, 0.036);
  lidPivot.add(lidDisc);
  const lidRim = new THREE.Mesh(
    trackG(new THREE.TorusGeometry(0.0345, 0.0022, 8, 24)),
    goldMat,
  );
  lidRim.rotation.x = Math.PI / 2;
  lidRim.position.set(0, 0, 0.036);
  lidPivot.add(lidRim);
  g.add(lidPivot);

  // Winding crown stem & bow ring
  const stem = new THREE.Mesh(
    trackG(new THREE.CylinderGeometry(0.004, 0.005, 0.012, 12)),
    goldMat,
  );
  stem.rotation.x = Math.PI / 2;
  stem.position.set(0, 0.001, -0.042);
  g.add(stem);

  const crown = new THREE.Mesh(
    trackG(new THREE.CylinderGeometry(0.0065, 0.0065, 0.005, 14)),
    agedGoldMat,
  );
  crown.rotation.x = Math.PI / 2;
  crown.position.set(0, 0.001, -0.049);
  g.add(crown);

  const bow = new THREE.Mesh(
    trackG(new THREE.TorusGeometry(0.009, 0.002, 8, 18)),
    goldMat,
  );
  bow.position.set(0, 0.002, -0.056);
  g.add(bow);

  // Worn dark leather wrist/fob strap bands & gold buckle resting flat on the wrist imprint
  const strapMat = trackM(
    new THREE.MeshStandardMaterial({
      color: 0x2c1b12,
      roughness: 0.84,
      metalness: 0.06,
    }),
  );
  [-1, 1].forEach((dir) => {
    const lug = new THREE.Mesh(
      trackG(new THREE.BoxGeometry(0.022, 0.004, 0.008)),
      agedGoldMat,
    );
    lug.position.set(dir * 0.038, 0.0, 0);
    g.add(lug);

    const strapBand = new THREE.Mesh(
      trackG(new THREE.BoxGeometry(0.044, 0.0032, 0.018)),
      strapMat,
    );
    strapBand.position.set(dir * 0.064, -0.001, 0);
    strapBand.rotation.z = dir * 0.09;
    g.add(strapBand);
  });

  const buckle = new THREE.Mesh(
    trackG(new THREE.BoxGeometry(0.008, 0.0045, 0.021)),
    goldMat,
  );
  buckle.position.set(0.088, 0.0015, 0);
  g.add(buckle);

  // Curving antique watch chain draped gently beside the watch along the fabric crease
  const chainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.002, -0.062),
    new THREE.Vector3(-0.025, 0.0045, -0.082),
    new THREE.Vector3(-0.058, 0.0055, -0.058),
    new THREE.Vector3(-0.072, 0.004, -0.015),
    new THREE.Vector3(-0.055, 0.0025, 0.032),
  ]);
  const chainMesh = new THREE.Mesh(
    trackG(new THREE.TubeGeometry(chainCurve, 22, 0.0018, 6, false)),
    agedGoldMat,
  );
  g.add(chainMesh);

  return g;
}

export function buildOldEyeglassesMesh(
  trackedGeoms?: THREE.BufferGeometry[],
  trackedMats?: THREE.Material[],
): THREE.Group {
  const g = new THREE.Group();
  const trackG = <T extends THREE.BufferGeometry>(geo: T): T => {
    trackedGeoms?.push(geo);
    return geo;
  };
  const trackM = <T extends THREE.Material>(mat: T): T => {
    trackedMats?.push(mat);
    return mat;
  };

  const wireMat = trackM(
    new THREE.MeshStandardMaterial({
      color: 0x8d7244,
      roughness: 0.36,
      metalness: 0.86,
    }),
  );
  const darkPadMat = trackM(
    new THREE.MeshStandardMaterial({
      color: 0x5c5346,
      roughness: 0.72,
      metalness: 0.1,
    }),
  );
  const clearLensMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: 0xd4e2ec,
      roughness: 0.14,
      metalness: 0.04,
      transparent: true,
      opacity: 0.3,
      clearcoat: 0.9,
      side: THREE.DoubleSide,
    }),
  );
  const cloudedLensMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: 0xbccad6,
      roughness: 0.62,
      metalness: 0.02,
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
    }),
  );

  // Twin oval wire rims + lenses (oriented horizontally resting on pillow)
  [-0.031, 0.031].forEach((lx, idx) => {
    const rim = new THREE.Mesh(
      trackG(new THREE.TorusGeometry(0.022, 0.0021, 8, 24)),
      wireMat,
    );
    rim.scale.set(1.06, 0.88, 1);
    rim.position.set(lx, 0.02, 0);
    g.add(rim);

    const lens = new THREE.Mesh(
      trackG(new THREE.CircleGeometry(0.021, 22)),
      idx === 1 ? cloudedLensMat : clearLensMat,
    );
    lens.scale.set(1.04, 0.86, 1);
    lens.position.set(lx, 0.02, 0);
    g.add(lens);

    const pad = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.004, 0.007, 0.003)), darkPadMat);
    pad.position.set(lx * 0.38, 0.017, -0.005);
    g.add(pad);
  });

  // Curved nose bridge
  const bridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.009, 0.023, 0),
    new THREE.Vector3(0, 0.028, 0.003),
    new THREE.Vector3(0.009, 0.023, 0),
  ]);
  g.add(
    new THREE.Mesh(trackG(new THREE.TubeGeometry(bridgeCurve, 10, 0.0018, 6, false)), wireMat),
  );

  // Slender folded temple arms tucked neatly inward across the frame
  [-1, 1].forEach((side, idx) => {
    const zOff = idx === 0 ? -0.014 : -0.022;
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.053, 0.021, -0.002),
      new THREE.Vector3(side * 0.044, 0.021, zOff * 0.7),
      new THREE.Vector3(0, 0.02 + idx * 0.004, zOff),
      new THREE.Vector3(-side * 0.046, 0.018 + idx * 0.004, zOff + 0.005),
      new THREE.Vector3(-side * 0.056, 0.012 + idx * 0.004, zOff - 0.004),
    ]);
    const arm = new THREE.Mesh(
      trackG(new THREE.TubeGeometry(armCurve, 14, 0.0017, 6, false)),
      wireMat,
    );
    g.add(arm);
  });

  // Lay the folded spectacles flat onto the pillow
  g.rotation.x = -Math.PI * 0.49;
  return g;
}

/**
 * Spatial Web Audio synthesizer for the Old Man's behind-the-back creaks,
 * eerie wheezing breath, and sharp thunderclap sting.
 */
class ClimaxHorrorAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private ensureContext(): AudioContext | null {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
      const len = Math.floor(this.ctx.sampleRate * 2.2);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.05 * white) / 1.05;
        ch[i] = last * 2.4 + white * 0.3;
      }
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createBehindPanner(
    ctx: AudioContext,
    playerPos: THREE.Vector3,
    yaw: number,
  ): PannerNode | null {
    if (!ctx.createPanner) return null;
    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 0.8;
    panner.maxDistance = 12;
    panner.rolloffFactor = 1.3;

    // Position 1.15m directly behind player
    const bx = playerPos.x + Math.sin(yaw) * 1.15;
    const bz = playerPos.z + Math.cos(yaw) * 1.15;
    panner.positionX.value = bx;
    panner.positionY.value = playerPos.y - 0.15;
    panner.positionZ.value = bz;

    if (ctx.listener.positionX) {
      ctx.listener.positionX.value = playerPos.x;
      ctx.listener.positionY.value = playerPos.y;
      ctx.listener.positionZ.value = playerPos.z;
      ctx.listener.forwardX.value = -Math.sin(yaw);
      ctx.listener.forwardY.value = 0;
      ctx.listener.forwardZ.value = -Math.cos(yaw);
      ctx.listener.upX.value = 0;
      ctx.listener.upY.value = 1;
      ctx.listener.upZ.value = 0;
    }

    panner.connect(ctx.destination);
    return panner;
  }

  public playBehindCreakAndWheeze(
    opts: ClimaxAudioOptions,
    playerPos: THREE.Vector3,
    yaw: number,
  ) {
    if (opts.muted || opts.sfxVolume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const vol = THREE.MathUtils.clamp(opts.sfxVolume, 0, 1);
    const dest: AudioNode = this.createBehindPanner(ctx, playerPos, yaw) ?? ctx.destination;

    // 1. Heavy wooden floorboard creak right behind player
    const creakOsc = ctx.createOscillator();
    creakOsc.type = 'sawtooth';
    creakOsc.frequency.setValueAtTime(118, now + 0.05);
    creakOsc.frequency.linearRampToValueAtTime(78, now + 0.38);
    creakOsc.frequency.linearRampToValueAtTime(92, now + 0.56);

    const creakBp = ctx.createBiquadFilter();
    creakBp.type = 'bandpass';
    creakBp.frequency.value = 310;
    creakBp.Q.value = 3.6;

    const creakGain = ctx.createGain();
    creakGain.gain.setValueAtTime(0.0001, now);
    creakGain.gain.linearRampToValueAtTime(0.28 * vol, now + 0.14);
    creakGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.64);

    creakOsc.connect(creakBp);
    creakBp.connect(creakGain);
    creakGain.connect(dest);
    creakOsc.start(now + 0.04);
    creakOsc.stop(now + 0.68);

    // 2. Raspy, eerie wheezing breath behind the neck
    const breathSrc = ctx.createBufferSource();
    breathSrc.buffer = this.noiseBuffer;

    const raspBp1 = ctx.createBiquadFilter();
    raspBp1.type = 'bandpass';
    raspBp1.frequency.setValueAtTime(640, now + 0.25);
    raspBp1.frequency.linearRampToValueAtTime(420, now + 1.45);
    raspBp1.Q.value = 5.2;

    const breathGain = ctx.createGain();
    breathGain.gain.setValueAtTime(0.0001, now + 0.22);
    breathGain.gain.linearRampToValueAtTime(0.42 * vol, now + 0.58);
    breathGain.gain.linearRampToValueAtTime(0.26 * vol, now + 1.05);
    breathGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.68);

    breathSrc.connect(raspBp1);
    raspBp1.connect(breathGain);
    breathGain.connect(dest);
    breathSrc.start(now + 0.22, 0.1, 1.55);
  }

  public playJumpscareLightningCrash(opts: ClimaxAudioOptions) {
    if (opts.muted || opts.sfxVolume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const vol = THREE.MathUtils.clamp(opts.sfxVolume, 0, 1);

    // Sharp dissonant metallic/horror sting + thunder crack
    const crackSrc = ctx.createBufferSource();
    crackSrc.buffer = this.noiseBuffer;

    const crackHp = ctx.createBiquadFilter();
    crackHp.type = 'lowpass';
    crackHp.frequency.setValueAtTime(4200, now);
    crackHp.frequency.exponentialRampToValueAtTime(110, now + 1.85);

    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.88 * vol, now);
    crackGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.95);

    crackSrc.connect(crackHp);
    crackHp.connect(crackGain);
    crackGain.connect(ctx.destination);
    crackSrc.start(now, 0, 2.0);

    // Sub bass impact + dissonant shriek overtone
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(98, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.45);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.75 * vol, now);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);

    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.52);

    const sting = ctx.createOscillator();
    sting.type = 'sawtooth';
    sting.frequency.setValueAtTime(590, now);
    sting.frequency.exponentialRampToValueAtTime(340, now + 0.36);

    const stingGain = ctx.createGain();
    stingGain.gain.setValueAtTime(0.32 * vol, now);
    stingGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

    sting.connect(stingGain);
    stingGain.connect(ctx.destination);
    sting.start(now);
    sting.stop(now + 0.4);
  }

  public dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export class OldManClimaxController {
  private callbacks: OldManClimaxCallbacks;
  private horrorAudio = new ClimaxHorrorAudio();

  private stage: ClimaxStage = 'idle';
  private stageTimer = 0;
  private wheezeCooldown = 0;
  private behindConfirmTimer = 0;
  private waitTurnTimeout = 0;
  private behindSoundPlayed = false;
  private snapLookToBed = false;

  // Bed pillow props (Golden Pocket Watch & Old Eyeglasses)
  private remainsGroup = new THREE.Group();
  private watchGroup: THREE.Group | null = null;
  private glassesGroup: THREE.Group | null = null;
  private watchHitProxy: THREE.Mesh | null = null;
  private glassesHitProxy: THREE.Mesh | null = null;
  private hoveredItem: ClimaxItemId | null = null;
  private collectedItems: Record<ClimaxItemId, boolean> = {
    golden_pocket_watch: false,
    old_eyeglasses: false,
  };

  private ownedGeoms: THREE.BufferGeometry[] = [];
  private ownedMats: THREE.Material[] = [];
  private ownedTex: THREE.CanvasTexture[] = [];

  // Standing Old Man close-up front jumpscare rig (Fears-to-Fathom character)
  private standingJumpscareChar: OldManController;
  private jumpscareRigGroup = new THREE.Group();
  private jumpscareKeyLight: THREE.PointLight;
  private jumpscareRimLight: THREE.PointLight;
  private jumpscareMountedToCamera = false;

  // Instant Cut-to-Black & Smooth Fade-in Overlay
  private blackoutEl: HTMLDivElement | null = null;
  private blackoutOpacity = 0;

  private handleChessVanishOldMan = () => {
    this.callbacks.onVanishOldManFromBed();
  };

  constructor(callbacks: OldManClimaxCallbacks) {
    this.callbacks = callbacks;
    this.standingJumpscareChar = createOldManCharacter({ pose: 'standing' });
    this.standingJumpscareChar.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.frustumCulled = false;
      }
    });

    // Position the standing Old Man so his gaunt face, spectacles, Vulture Eye, and upper torso fill the close-up camera frame
    this.standingJumpscareChar.group.position.set(0, -1.43, -0.78);
    this.standingJumpscareChar.group.rotation.set(-0.04, 0, 0);
    this.jumpscareRigGroup.add(this.standingJumpscareChar.group);

    this.jumpscareKeyLight = new THREE.PointLight(0xd4e6ff, 0, 2.4, 1.5);
    this.jumpscareKeyLight.castShadow = false;
    this.jumpscareKeyLight.position.set(0.05, 0.08, -0.18);

    this.jumpscareRimLight = new THREE.PointLight(0x88b4e8, 0, 1.8, 1.5);
    this.jumpscareRimLight.castShadow = false;
    this.jumpscareRimLight.position.set(-0.14, -0.14, -0.22);

    this.jumpscareRigGroup.visible = false;

    window.addEventListener('cheshm:chessVanishOldMan', this.handleChessVanishOldMan);
  }

  /**
   * Mounts the close-up standing Old Man jumpscare rig onto `camera` at startup and parks its
   * shadowless key/rim lights directly on `camera` (`visible = true, intensity = 0`) so
   * triggering the post-chess face jumpscare causes zero light-count changes and zero shader compiles.
   */
  public mountJumpscareRig(camera: THREE.Camera): void {
    if (this.jumpscareMountedToCamera) return;
    camera.add(this.jumpscareRigGroup);
    camera.add(this.jumpscareKeyLight);
    camera.add(this.jumpscareRimLight);
    this.jumpscareKeyLight.visible = true;
    this.jumpscareKeyLight.intensity = 0;
    this.jumpscareRimLight.visible = true;
    this.jumpscareRimLight.intensity = 0;
    this.jumpscareMountedToCamera = true;
  }

  public getJumpscareGroup(): THREE.Group {
    return this.jumpscareRigGroup;
  }

  public setMirrorRevealActive(mount: THREE.Object3D | null, active: boolean, dt = 0): void {
    if (active && mount) {
      this.jumpscareRigGroup.visible = false;
      this.jumpscareKeyLight.intensity = 0;
      this.jumpscareRimLight.intensity = 0;
      if (this.standingJumpscareChar.group.parent !== mount) {
        mount.add(this.standingJumpscareChar.group);
        this.standingJumpscareChar.setPose('standing');
        this.standingJumpscareChar.group.scale.setScalar(1);
        this.standingJumpscareChar.group.position.set(0, 0, 0);
        this.standingJumpscareChar.group.rotation.set(0, 0, 0);
      }
      this.standingJumpscareChar.group.visible = true;
      if (dt > 0) {
        this.standingJumpscareChar.update(dt);
      }
      return;
    }

    if (this.standingJumpscareChar.group.parent !== this.jumpscareRigGroup) {
      this.jumpscareRigGroup.add(this.standingJumpscareChar.group);
      this.standingJumpscareChar.setPose('standing');
      this.standingJumpscareChar.group.scale.setScalar(1);
      this.standingJumpscareChar.group.position.set(0, -1.43, -0.78);
      this.standingJumpscareChar.group.rotation.set(-0.04, 0, 0);
    }
  }

  public setExternalJumpscareActive(
    camera: THREE.Camera,
    active: boolean,
    elapsed = 0,
    dt = 0,
  ): void {
    this.setMirrorRevealActive(null, false, 0);
    this.standingJumpscareChar.setPose('standing');
    this.standingJumpscareChar.group.scale.setScalar(1);
    this.setStandingJumpscareActive(camera, active, elapsed, dt);
  }

  private setStandingJumpscareActive(
    camera: THREE.Camera,
    active: boolean,
    elapsed = 0,
    dt = 0,
  ): void {
    if (!this.jumpscareMountedToCamera) {
      this.mountJumpscareRig(camera);
    }

    if (this.standingJumpscareChar.group.parent !== this.jumpscareRigGroup) {
      this.jumpscareRigGroup.add(this.standingJumpscareChar.group);
    }

    this.jumpscareRigGroup.visible = active;
    this.standingJumpscareChar.group.visible = active;
    if (!active) {
      this.jumpscareKeyLight.intensity = 0;
      this.jumpscareRimLight.intensity = 0;
      this.standingJumpscareChar.group.position.set(0, -1.43, -0.78);
      this.standingJumpscareChar.group.rotation.set(-0.04, 0, 0);
      return;
    }

    // Rapid close-up lunge toward the player's face synchronized with the blinding lightning flash
    const lungeT = Math.min(1, elapsed / 0.14);
    const easeOut = 1 - Math.pow(1 - lungeT, 3);
    const zPos = THREE.MathUtils.lerp(-0.82, -0.64, easeOut);
    const shakeX = Math.sin(elapsed * 68) * 0.008;
    const shakeY = Math.cos(elapsed * 54) * 0.006;

    this.standingJumpscareChar.group.position.set(shakeX, -1.43 + shakeY, zPos);
    this.standingJumpscareChar.group.rotation.set(
      -0.05 + Math.sin(elapsed * 42) * 0.015,
      Math.sin(elapsed * 36) * 0.02,
      Math.sin(elapsed * 48) * 0.014,
    );
    if (dt > 0) {
      this.standingJumpscareChar.update(dt);
    }

    // Double-pulse lightning strobe across his face & upper cardigan torso
    const strobe =
      elapsed < 0.08
        ? 4.2
        : elapsed < 0.15
          ? 1.6
          : elapsed < 0.27
            ? 4.6
            : 2.8;
    this.jumpscareKeyLight.intensity = strobe;
    this.jumpscareRimLight.intensity = strobe * 0.55;
  }

  public attachToBed(bedGroup: THREE.Group): void {
    this.remainsGroup.visible = false;
    bedGroup.add(this.remainsGroup);

    // 1. Stopped Watch resting directly on top of the right wrist/hand indentation on the mattress (zero surface clipping)
    const watch = buildGoldenPocketWatchMesh(this.ownedGeoms, this.ownedMats, this.ownedTex);
    const wx = 0.43;
    const wz = 0.04;
    const watchScale = 1.32;
    const watchYaw = -0.28;
    const dSlope = 0.045;
    const slopeX =
      (sampleBedImprintHeight(wx + dSlope, wz) - sampleBedImprintHeight(wx - dSlope, wz)) /
      (2 * dSlope);
    const slopeZ =
      (sampleBedImprintHeight(wx, wz + dSlope) - sampleBedImprintHeight(wx, wz - dSlope)) /
      (2 * dSlope);
    const tiltX = THREE.MathUtils.clamp(-Math.atan(slopeZ) * 0.85, -0.18, 0.18);
    const tiltZ = THREE.MathUtils.clamp(Math.atan(slopeX) * 0.85, -0.18, 0.18);

    watch.scale.setScalar(watchScale);
    watch.rotation.set(tiltX, watchYaw, tiltZ);
    watch.updateMatrix();

    // Sample contact points across the watch case, straps, buckle, and chain so no part intersects the fabric crease
    const localContactPoints: Array<[number, number, number]> = [
      [0, -0.0065, 0],
      [-0.086, -0.0026, 0],
      [0.088, -0.0008, 0],
      [-0.025, 0.0025, -0.082],
      [-0.058, 0.0035, -0.058],
      [-0.072, 0.002, -0.015],
    ];
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      localContactPoints.push([Math.cos(ang) * 0.038, -0.0065, Math.sin(ang) * 0.038]);
    }
    const contactQuat = new THREE.Quaternion().setFromEuler(watch.rotation);
    const probe = new THREE.Vector3();
    let watchOriginY = sampleBedImprintHeight(wx, wz) + 0.009;
    for (const [lx, ly, lz] of localContactPoints) {
      probe.set(lx * watchScale, ly * watchScale, lz * watchScale).applyQuaternion(contactQuat);
      const surfaceY = sampleBedImprintHeight(wx + probe.x, wz + probe.z);
      watchOriginY = Math.max(watchOriginY, surfaceY - probe.y + 0.003);
    }

    watch.position.set(wx, watchOriginY, wz);
    this.remainsGroup.add(watch);
    this.watchGroup = watch;

    const watchProxy = new THREE.Mesh(
      this.trackGeom(new THREE.BoxGeometry(0.28, 0.2, 0.28)),
      this.trackMat(new THREE.MeshBasicMaterial({ visible: false })),
    );
    watchProxy.position.set(wx, watchOriginY + 0.035, wz);
    watchProxy.userData.climaxItemId = 'golden_pocket_watch';
    this.remainsGroup.add(watchProxy);
    this.watchHitProxy = watchProxy;

    // 2. Old Eyeglasses resting directly on top of the head/eye indentation on the right pillow (zero pillow clipping)
    const glasses = buildOldEyeglassesMesh(this.ownedGeoms, this.ownedMats);
    glasses.position.set(0.29, 0.728, -0.75);
    glasses.rotation.z = 0.08;
    glasses.scale.setScalar(1.45);
    this.remainsGroup.add(glasses);
    this.glassesGroup = glasses;

    const glassesProxy = new THREE.Mesh(
      this.trackGeom(new THREE.BoxGeometry(0.28, 0.2, 0.26)),
      this.trackMat(new THREE.MeshBasicMaterial({ visible: false })),
    );
    glassesProxy.position.set(0.29, 0.74, -0.75);
    glassesProxy.userData.climaxItemId = 'old_eyeglasses';
    this.remainsGroup.add(glassesProxy);
    this.glassesHitProxy = glassesProxy;
  }

  private trackGeom<T extends THREE.BufferGeometry>(g: T): T {
    this.ownedGeoms.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.ownedMats.push(m);
    return m;
  }

  private ensureBlackoutOverlay(container: HTMLElement) {
    if (this.blackoutEl) return;
    const div = document.createElement('div');
    div.className = 'pointer-events-none fixed inset-0 z-40 bg-[#020305]';
    div.style.opacity = '0';
    div.style.display = 'none';
    container.appendChild(div);
    this.blackoutEl = div;
  }

  private setBlackoutOpacity(val: number) {
    this.blackoutOpacity = THREE.MathUtils.clamp(val, 0, 1);
    if (!this.blackoutEl) return;
    this.blackoutEl.style.opacity = this.blackoutOpacity.toFixed(3);
    this.blackoutEl.style.display = this.blackoutOpacity > 0.002 ? 'block' : 'none';
  }

  public start(container: HTMLElement): void {
    if (this.stage !== 'idle') return;
    this.ensureBlackoutOverlay(container);
    this.callbacks.onVanishOldManFromBed();
    this.stage = 'look_at_bed';
    this.stageTimer = 0;
    this.behindSoundPlayed = false;
    this.snapLookToBed = true;
  }

  public isChoreographyActive(): boolean {
    return this.stage !== 'idle' && this.stage !== 'awakened';
  }

  public isAwakened(): boolean {
    return this.stage === 'awakened';
  }

  public restoreAwakenedState(watchCollected = false, glassesCollected = false): void {
    this.stage = 'awakened';
    this.stageTimer = 0;
    this.setBlackoutOpacity(0);
    this.callbacks.onVanishOldManFromBed();
    this.callbacks.onSetBedNeatAndEmpty();
    window.dispatchEvent(new CustomEvent('cheshm:revealBedroomWallCouplet'));
    this.remainsGroup.visible = true;
    this.collectedItems.golden_pocket_watch = watchCollected;
    this.collectedItems.old_eyeglasses = glassesCollected;
    if (this.watchGroup) this.watchGroup.visible = !watchCollected;
    if (this.watchHitProxy) this.watchHitProxy.visible = !watchCollected;
    if (this.glassesGroup) this.glassesGroup.visible = !glassesCollected;
    if (this.glassesHitProxy) this.glassesHitProxy.visible = !glassesCollected;
  }

  public isClimaxInspectItem(id: string): id is ClimaxItemId {
    return id === 'golden_pocket_watch' || id === 'old_eyeglasses';
  }

  public isItemCollected(id: ClimaxItemId): boolean {
    return this.collectedItems[id];
  }

  public collectItem(id: string): boolean {
    if (!this.isClimaxInspectItem(id) || this.collectedItems[id]) return false;
    this.collectedItems[id] = true;
    if (id === 'golden_pocket_watch') {
      if (this.watchGroup) this.watchGroup.visible = false;
      if (this.watchHitProxy) this.watchHitProxy.visible = false;
    } else {
      if (this.glassesGroup) this.glassesGroup.visible = false;
      if (this.glassesHitProxy) this.glassesHitProxy.visible = false;
    }
    this.hoveredItem = null;
    return true;
  }

  public getInspectCopy(
    itemId: string,
    language: Language,
  ): { title: string; note: string } | null {
    if (!this.isClimaxInspectItem(itemId)) return null;
    const meta = CLIMAX_ITEM_METADATA[itemId];
    return {
      title: language === 'fa' ? meta.nameFa : meta.nameEn,
      note: language === 'fa' ? meta.noteFa : meta.noteEn,
    };
  }

  public getCollectedInventoryItems(): InventoryItem[] {
    const out: InventoryItem[] = [];
    (['golden_pocket_watch', 'old_eyeglasses'] as ClimaxItemId[]).forEach((id) => {
      if (!this.collectedItems[id]) return;
      const meta = CLIMAX_ITEM_METADATA[id];
      out.push({
        id: id as Inspect3DItemId,
        nameFa: meta.nameFa,
        nameEn: meta.nameEn,
        descFa: meta.descFa,
        descEn: meta.descEn,
        collected: true,
      });
    });
    return out;
  }

  public updateHover(camera: THREE.Camera, inBedroom: boolean, allowHover: boolean): boolean {
    let next: ClimaxItemId | null = null;
    if (allowHover && inBedroom && this.stage === 'awakened' && this.remainsGroup.visible) {
      const candidates: THREE.Object3D[] = [];
      if (this.watchHitProxy && !this.collectedItems.golden_pocket_watch) {
        candidates.push(this.watchHitProxy);
      }
      if (this.glassesHitProxy && !this.collectedItems.old_eyeglasses) {
        candidates.push(this.glassesHitProxy);
      }
      if (candidates.length > 0) {
        _raycaster.setFromCamera(_centerNdc, camera);
        _raycaster.far = 2.45;
        const hits = _raycaster.intersectObjects(candidates, false);
        _raycaster.far = Infinity;
        if (hits.length > 0) {
          const cid = hits[0].object.userData.climaxItemId;
          if (this.isClimaxInspectItem(cid)) {
            next = cid;
          }
        }
      }
    }

    if (next !== this.hoveredItem) {
      this.hoveredItem = next;
      return true;
    }
    return false;
  }

  public getHoveredItem(): ClimaxItemId | null {
    return this.hoveredItem;
  }

  public getHoveredPrompt(language: Language): HoveredPropInfo | null {
    if (!this.hoveredItem) return null;
    const meta = CLIMAX_ITEM_METADATA[this.hoveredItem];
    return {
      id: this.hoveredItem as PropId,
      label: language === 'fa' ? meta.nameFa : meta.nameEn,
      hint: language === 'fa' ? 'بررسی [E]' : 'Inspect [E]',
    };
  }

  public update(
    dt: number,
    camera: THREE.Camera,
    playerPos: THREE.Vector3,
    yaw: number,
    pitch: number,
    paused: boolean,
  ): ClimaxUpdateOutput {
    if (paused || this.stage === 'idle' || this.stage === 'awakened') {
      return { yaw, pitch, blockPlayerLook: false };
    }

    this.stageTimer += dt;

    if (this.stage === 'look_at_bed') {
      const dx = BED_LOOK_TARGET.x - playerPos.x;
      const dy = BED_LOOK_TARGET.y - playerPos.y;
      const dz = BED_LOOK_TARGET.z - playerPos.z;
      const horiz = Math.max(0.01, Math.hypot(dx, dz));
      const targetYaw = Math.atan2(-dx, -dz);
      const targetPitch = THREE.MathUtils.clamp(Math.atan2(dy, horiz), -0.75, 0.5);

      let nextYaw: number;
      let nextPitch: number;
      if (this.snapLookToBed) {
        this.snapLookToBed = false;
        nextYaw = targetYaw;
        nextPitch = targetPitch;
      } else {
        nextYaw = yaw + shortestAngleDiff(yaw, targetYaw) * Math.min(1, dt * 6.5);
        nextPitch = THREE.MathUtils.damp(pitch, targetPitch, 6.5, dt);
      }

      // Hold on the completely empty bed for a beat, then play behind-back wheeze & creak
      if (!this.behindSoundPlayed && this.stageTimer >= 0.65) {
        this.behindSoundPlayed = true;
        this.horrorAudio.playBehindCreakAndWheeze(
          this.callbacks.getAudioOptions(),
          playerPos,
          nextYaw,
        );
      }

      if (this.stageTimer >= 1.35) {
        _refForwardXZ.set(-Math.sin(nextYaw), 0, -Math.cos(nextYaw)).normalize();
        this.stage = 'wait_turn_around';
        this.stageTimer = 0;
        this.wheezeCooldown = 2.4;
        this.waitTurnTimeout = 0;
        return { yaw: nextYaw, pitch: nextPitch, blockPlayerLook: false };
      }
      return { yaw: nextYaw, pitch: nextPitch, blockPlayerLook: true };
    }

    if (this.stage === 'wait_turn_around') {
      camera.getWorldDirection(_camForward);
      _curForwardXZ.set(_camForward.x, 0, _camForward.z).normalize();
      const dot = _curForwardXZ.dot(_refForwardXZ);

      this.wheezeCooldown -= dt;
      if (this.wheezeCooldown <= 0) {
        this.wheezeCooldown = 2.5;
        this.horrorAudio.playBehindCreakAndWheeze(
          this.callbacks.getAudioOptions(),
          playerPos,
          yaw,
        );
      }

      this.waitTurnTimeout += dt;
      if (dot < -0.42 || this.waitTurnTimeout >= 12.0) {
        this.stage = 'nobody_behind';
        this.stageTimer = 0;
        this.behindConfirmTimer = 0;
      }
      return { yaw, pitch, blockPlayerLook: false };
    }

    if (this.stage === 'nobody_behind') {
      this.behindConfirmTimer += dt;
      if (this.behindConfirmTimer >= 0.45) {
        this.stage = 'wait_turn_back';
        this.stageTimer = 0;
      }
      return { yaw, pitch, blockPlayerLook: false };
    }

    if (this.stage === 'wait_turn_back') {
      camera.getWorldDirection(_camForward);
      _curForwardXZ.set(_camForward.x, 0, _camForward.z).normalize();
      const dot = _curForwardXZ.dot(_refForwardXZ);

      if (dot > 0.56 || this.stageTimer >= 10.0) {
        if (this.callbacks.isHeartConditionMode?.()) {
          // Heart Condition Mode: smoothly fade to black & reveal without jumpscare lunge or flash
          this.stage = 'blackout';
          this.stageTimer = 0;
          this.setStandingJumpscareActive(camera, false);
          this.setBlackoutOpacity(0.02);
        } else {
          // Trigger Standing Old Man in face + blinding lightning flash + thunderclap!
          this.stage = 'jumpscare_flash';
          this.stageTimer = 0;
          this.callbacks.onBoostStress(98);
          this.setStandingJumpscareActive(camera, true, 0, dt);
          this.callbacks.onTriggerLightningFlash(2.1);
          this.horrorAudio.playJumpscareLightningCrash(this.callbacks.getAudioOptions());
        }
      }
      return { yaw, pitch, blockPlayerLook: false };
    }

    if (this.stage === 'jumpscare_flash') {
      this.setStandingJumpscareActive(camera, true, this.stageTimer, dt);
      if (this.stageTimer >= 0.36) {
        // Instant Cut to Black!
        this.stage = 'blackout';
        this.stageTimer = 0;
        this.setStandingJumpscareActive(camera, false);
        this.setBlackoutOpacity(1);
        this.callbacks.onSetBedNeatAndEmpty();
        window.dispatchEvent(new CustomEvent('cheshm:revealBedroomWallCouplet'));
        this.remainsGroup.visible = true;
      }
      return { yaw, pitch, blockPlayerLook: true };
    }

    if (this.stage === 'blackout') {
      if (this.callbacks.isHeartConditionMode?.()) {
        const fadeInBlack = Math.min(1, this.stageTimer / 0.45);
        this.setBlackoutOpacity(fadeInBlack);
        if (fadeInBlack >= 1 && !this.remainsGroup.visible) {
          this.callbacks.onSetBedNeatAndEmpty();
          window.dispatchEvent(new CustomEvent('cheshm:revealBedroomWallCouplet'));
          this.remainsGroup.visible = true;
        }
      }
      if (this.stageTimer >= 2.0) {
        this.stage = 'fade_in';
        this.stageTimer = 0;
      }
      return { yaw, pitch, blockPlayerLook: true };
    }

    if (this.stage === 'fade_in') {
      const fadeDuration = 1.45;
      const t = Math.min(1, this.stageTimer / fadeDuration);
      this.setBlackoutOpacity(1 - t);
      if (t >= 1) {
        this.setBlackoutOpacity(0);
        this.stage = 'awakened';
        this.stageTimer = 0;
        window.dispatchEvent(new CustomEvent('cheshm:revealBedroomWallCouplet'));
      }
      return { yaw, pitch, blockPlayerLook: false };
    }

    return { yaw, pitch, blockPlayerLook: false };
  }

  public dispose(): void {
    window.removeEventListener('cheshm:chessVanishOldMan', this.handleChessVanishOldMan);
    this.horrorAudio.dispose();
    this.setMirrorRevealActive(null, false, 0);
    if (this.jumpscareRigGroup.parent) {
      this.jumpscareRigGroup.parent.remove(this.jumpscareRigGroup);
    }
    this.standingJumpscareChar.dispose();
    if (this.blackoutEl && this.blackoutEl.parentElement) {
      this.blackoutEl.parentElement.removeChild(this.blackoutEl);
    }
    this.blackoutEl = null;
    for (const g of this.ownedGeoms) g.dispose();
    for (const m of this.ownedMats) m.dispose();
    for (const t of this.ownedTex) t.dispose();
    this.ownedGeoms = [];
    this.ownedMats = [];
    this.ownedTex = [];
  }
}
