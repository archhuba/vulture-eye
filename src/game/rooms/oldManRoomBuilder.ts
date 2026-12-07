import * as THREE from 'three';
import type { AABB2D } from '../roomBuilder';
import { createOldManCharacter } from '../core/oldManCharacter';
import {
  createFloorboardTrapdoor,
  type FloorboardTrapdoorController,
} from './floorboardTrapdoor';
import {
  createAct4Interrogation,
  type Act4InterrogationController,
  type Act4SeatingConfig,
} from '../core/act4Interrogation';
import { createHorrorDoor, type HorrorDoorController } from './door';
import { soundManager } from '../core/soundManager';
import { GRAPHICS_TIER_PROFILES } from '../core/graphicsQuality';
import type { ResolvedGraphicsQuality } from '../types';

export type FloorboardSymbolId = 'moon' | 'clock' | 'eye' | 'mask' | 'blade' | 'sun';

export interface OldManBedroomResult {
  bedroomGroup: THREE.Group;
  bedGroup: THREE.Group;
  chessAreaGroup: THREE.Group;
  carvedFloorboards?: THREE.Group[];
  trapdoorController?: FloorboardTrapdoorController;
  act4Interrogation?: Act4InterrogationController;
  act4Seating?: Act4SeatingConfig;
  lights: THREE.Light[];
  interactables: THREE.Object3D[];
  colliders: AABB2D[];
  isInsideBedroom: (x: number, z: number) => boolean;
  isOnRug: (x: number, z: number) => boolean;
  groundHeightAt: () => number;
  vanishOldMan: () => void;
  setBedNeatAndEmpty: () => void;
  revealWallCouplet?: () => void;
  silentlyLockDoor?: () => void;
  isDoorLocked?: () => boolean;
  triggerLightningFlash: (intensity?: number) => void;
  setAudioEnvironment: (
    active: boolean,
    paused: boolean,
    ambienceVolume: number,
    sfxVolume: number,
    muted: boolean,
  ) => void;
  setHeartConditionMode?: (enabled: boolean) => void;
  setGraphicsQuality?: (quality: ResolvedGraphicsQuality) => void;
  update: (elapsed: number, dt: number) => void;
  dispose: () => void;
}

const ROOM_MIN_X = -7.85;
const ROOM_MAX_X = -1.05;
const ROOM_MIN_Z = -24.65;
const ROOM_MAX_Z = -19.05;
const FLOOR_Y = 3.85;
const CEIL_Y = 7.4;
const ROOM_H = CEIL_Y - FLOOR_Y; // 3.55 m
const ROOM_W = ROOM_MAX_X - ROOM_MIN_X; // 6.80 m
const ROOM_D = ROOM_MAX_Z - ROOM_MIN_Z; // 5.60 m
const CENTER_X = (ROOM_MIN_X + ROOM_MAX_X) / 2; // -4.45
const CENTER_Z = (ROOM_MIN_Z + ROOM_MAX_Z) / 2; // -21.85

function extractMaterialsFromHallway(hallwayGroup: THREE.Group) {
  let wallMat: THREE.Material | null = null;
  let ceilingMat: THREE.Material | null = null;
  let darkOakMat: THREE.Material | null = null;
  let trimWoodMat: THREE.Material | null = null;
  let brassMat: THREE.Material | null = null;

  hallwayGroup.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const geom = obj.geometry;
    if (geom instanceof THREE.PlaneGeometry) {
      if (Math.abs(obj.rotation.x - Math.PI / 2) < 0.05 && obj.position.y > 3.2) {
        ceilingMat = obj.material as THREE.Material;
      } else if (Math.abs(obj.position.z - -10.2) < 0.06) {
        wallMat = obj.material as THREE.Material;
      }
    } else if (geom instanceof THREE.BoxGeometry) {
      const p = geom.parameters;
      if (Math.abs(p.width - 1.08) < 0.05 && Math.abs(p.height - 2.3) < 0.05) {
        darkOakMat = obj.material as THREE.Material;
      } else if (Math.abs(p.width - 0.095) < 0.02) {
        brassMat = obj.material as THREE.Material;
      } else if (Math.abs(p.height - 0.16) < 0.02 && Math.abs(p.depth - 0.05) < 0.02) {
        trimWoodMat = obj.material as THREE.Material;
      }
    }
  });

  return {
    wallMat:
      wallMat ??
      new THREE.MeshStandardMaterial({ color: 0x373129, roughness: 0.92, metalness: 0.02 }),
    ceilingMat:
      ceilingMat ??
      new THREE.MeshStandardMaterial({ color: 0x25201b, roughness: 0.95, metalness: 0.0 }),
    darkOakMat:
      darkOakMat ??
      new THREE.MeshStandardMaterial({ color: 0x24160e, roughness: 0.84, metalness: 0.06 }),
    trimWoodMat:
      trimWoodMat ??
      new THREE.MeshStandardMaterial({ color: 0x2d1d13, roughness: 0.85, metalness: 0.05 }),
    brassMat:
      brassMat ??
      new THREE.MeshStandardMaterial({ color: 0xb28b42, roughness: 0.42, metalness: 0.82 }),
  };
}

function createChessboardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#23150d';
  ctx.fillRect(0, 0, 512, 512);

  const pad = 24;
  const sq = (512 - pad * 2) / 8;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const light = (r + c) % 2 === 0;
      ctx.fillStyle = light ? '#bba989' : '#2f1e14';
      ctx.fillRect(pad + c * sq, pad + r * sq, sq, sq);

      // Subtle age patina & wood grain noise
      ctx.fillStyle = light ? 'rgba(62,40,22,0.08)' : 'rgba(220,195,155,0.04)';
      ctx.fillRect(pad + c * sq + 2, pad + r * sq + ((r * 7) % 11), sq - 4, 2);
    }
  }

  ctx.strokeStyle = '#6f5131';
  ctx.lineWidth = 3;
  ctx.strokeRect(pad - 2, pad - 2, 512 - pad * 2 + 4, 512 - pad * 2 + 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWindowRainTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(18, 28, 42, 0.34)';
  ctx.fillRect(0, 0, 256, 512);

  // Subtle condensation haze & vertical raindrop trails
  for (let i = 0; i < 110; i++) {
    const x = ((i * 73) % 248) + 4;
    const y = (i * 137) % 512;
    const len = 18 + (i % 5) * 14;
    const grad = ctx.createLinearGradient(x, y, x - 3, y + len);
    grad.addColorStop(0, 'rgba(170, 200, 235, 0.0)');
    grad.addColorStop(0.6, 'rgba(170, 200, 235, 0.32)');
    grad.addColorStop(1, 'rgba(220, 240, 255, 0.65)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.2 + (i % 3) * 0.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 3, y + len);
    ctx.stroke();

    // Small droplet bead at streak tail
    ctx.fillStyle = 'rgba(215, 235, 255, 0.55)';
    ctx.beginPath();
    ctx.arc(x - 3, y + len, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createWoolQuiltTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2d2420';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 8) {
    ctx.fillStyle = y % 16 === 0 ? 'rgba(68,46,38,0.45)' : 'rgba(22,17,15,0.45)';
    ctx.fillRect(0, y, 256, 4);
  }
  for (let x = 0; x < 256; x += 8) {
    ctx.fillStyle = x % 16 === 0 ? 'rgba(78,56,46,0.28)' : 'rgba(16,13,12,0.32)';
    ctx.fillRect(x, 0, 3, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMedicineLabelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#d3c29c';
  ctx.fillRect(0, 0, 128, 96);
  ctx.strokeStyle = '#5c452b';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 116, 84);
  ctx.fillStyle = '#2a1d14';
  ctx.fillRect(18, 24, 92, 6);
  ctx.fillRect(24, 42, 80, 4);
  ctx.fillRect(24, 54, 68, 4);
  ctx.fillRect(32, 68, 52, 4);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCandleSmokeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 96, 256);

  // Soft vertical sinuous wisp with feathered alpha edges
  for (let y = 0; y < 256; y++) {
    const v = y / 255; // 0 = top, 1 = bottom (wick)
    const verticalFade = Math.sin(v * Math.PI) * Math.pow(v, 0.45);
    const centerX = 48 + Math.sin(v * 9.0) * (10 * (1 - v * 0.55));
    const width = 5 + (1 - v) * 22;
    const grad = ctx.createRadialGradient(centerX, y, 1, centerX, y, width);
    grad.addColorStop(0, `rgba(210, 218, 228, ${0.42 * verticalFade})`);
    grad.addColorStop(0.5, `rgba(180, 192, 208, ${0.18 * verticalFade})`);
    grad.addColorStop(1, 'rgba(160, 175, 195, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, 96, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWallCoupletTexture(): {
  tex: THREE.CanvasTexture;
  redraw: () => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  const draw = () => {
    ctx.clearRect(0, 0, 1024, 384);

    // Subtle weathered chalk-smudge patina behind the couplet lines (zero hard rectangle)
    const smudge = ctx.createRadialGradient(512, 192, 60, 512, 192, 470);
    smudge.addColorStop(0, 'rgba(22, 18, 15, 0.34)');
    smudge.addColorStop(0.7, 'rgba(16, 14, 12, 0.14)');
    smudge.addColorStop(1, 'rgba(12, 10, 9, 0)');
    ctx.fillStyle = smudge;
    ctx.fillRect(0, 0, 1024, 384);

    const line1 = '«چو شب‌گردِ فلک بر بامِ گردون، نقاب از چهره‌ی تابان گشاید،';
    const line2 = 'به فرمانِ دو تیغِ بی‌زبانش، زِ چشمه‌ی روشنایی خواب آید.»';

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 32px Vazirmatn, Tahoma, Arial, sans-serif';

    // Etched charcoal shadow halo
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(10, 8, 6, 0.92)';
    ctx.lineWidth = 6;
    ctx.strokeText(line1, 512, 142);
    ctx.strokeText(line2, 512, 236);

    // Aged bone-chalk / faded sepia-ivory pigment (lights up crisply under narrow lantern beam)
    ctx.fillStyle = '#ddd2bc';
    ctx.fillText(line1, 512, 142);
    ctx.fillText(line2, 512, 236);
  };

  draw();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const redraw = () => {
    draw();
    tex.needsUpdate = true;
  };

  return { tex, redraw };
}

/**
 * Helper: shortest distance squared from point (px, pz) to 2D line segment (ax, az)->(bx, bz)
 */
function distToSegmentSq2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq <= 1e-8) return wx * wx + wz * wz;
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq));
  const dx = px - (ax + t * vx);
  const dz = pz - (az + t * vz);
  return dx * dx + dz * dz;
}

/**
 * Builds a softly sculpted, organic pillow geometry with rounded edges, pinched corners,
 * subtle perimeter seam piping crease, gentle central head depression, and baked fabric vertex shading.
 */
function createOrganicPillowGeometry(
  width: number,
  height: number,
  depth: number,
  headHollowDepth = 0.014,
  headHollowOffsetX = 0,
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(width, height, depth, 26, 10, 18);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const hw = width / 2;
  const hh = height / 2;
  const hd = depth / 2;

  for (let i = 0; i < pos.count; i++) {
    const x0 = pos.getX(i);
    const y0 = pos.getY(i);
    const z0 = pos.getZ(i);

    const nx = x0 / hw; // -1..1
    const ny = y0 / hh; // -1..1
    const nz = z0 / hd; // -1..1

    const ax = Math.min(1, Math.abs(nx));
    const az = Math.min(1, Math.abs(nz));

    // Rounded plump pillow loft across X and Z (cosine/elliptical billow)
    const puffX = Math.pow(Math.max(0, 1 - Math.pow(ax, 2.35)), 0.56);
    const puffZ = Math.pow(Math.max(0, 1 - Math.pow(az, 2.15)), 0.56);
    const puff = puffX * puffZ;

    // Pinched fabric corners + slight outward ear flare at the 4 corners
    const cornerFactor = Math.pow(ax * az, 1.45);
    const cornerFlare = 1 + 0.065 * cornerFactor - 0.03 * (1 - az) * ax;

    // Soften vertical profile so sides are smoothly curved rather than flat walls
    const verticalArch = Math.sin(ny * (Math.PI / 2));

    let x = x0 * cornerFlare * (0.94 + 0.06 * Math.cos(ny * 1.1));
    let z = z0 * (1 + 0.045 * cornerFactor) * (0.94 + 0.06 * Math.cos(ny * 1.1));
    let y = verticalArch * hh * (0.16 + 0.84 * puff);

    // Subtle fabric crease gathers radiating inward from the 4 pinched corners
    const cornerAngle = Math.atan2(az, ax + 1e-4);
    const creaseWave =
      Math.sin(cornerAngle * 14.0 + (nx * nz >= 0 ? 0.4 : -0.4)) *
      cornerFactor *
      (1 - cornerFactor) *
      0.0045;
    y += creaseWave * (ny >= 0 ? 1 : -0.5);

    // Head/eye depression on the upper pillow surface + surrounding soft fabric bolster rim
    let headDip = 0;
    let headRim = 0;
    if (ny > -0.15) {
      const topWeight = Math.max(0, (ny + 0.15) / 1.15);
      const hx = (x - headHollowOffsetX) / (hw * 0.46);
      const hz = (z - 0.01) / (hd * 0.52);
      const r2 = hx * hx + hz * hz;
      headDip = Math.exp(-r2 * 1.65) * topWeight;
      headRim = Math.exp(-Math.pow(Math.sqrt(r2) - 1.05, 2) / 0.18) * topWeight;
      y -= headHollowDepth * headDip;
      y += headHollowDepth * 0.24 * headRim;
    }

    // Flatten the bottom face slightly where it rests on the mattress
    if (y < -hh * 0.62) {
      y = -hh * 0.62 + (y + hh * 0.62) * 0.25;
    }

    pos.setXYZ(i, x, y, z);

    // Natural linen/cotton shading (warm grey-ivory with soft ambient occlusion in the head hollow & seams)
    const seamDarken = (1 - puff) * 0.12;
    const bottomDarken = ny < 0 ? Math.abs(ny) * 0.14 : 0;
    const shade =
      0.62 -
      headDip * (headHollowDepth > 0.02 ? 0.19 : 0.09) +
      headRim * 0.045 -
      seamDarken -
      bottomDarken +
      creaseWave * 3.2;

    colors[i * 3] = shade * 1.03;
    colors[i * 3 + 1] = shade * 0.98;
    colors[i * 3 + 2] = shade * 0.89;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

const BED_IMPRINT_BASE_Y = 0.612;

function evaluateBedImprintAt(vx: number, bz: number): { y: number; shade: number } {
  // 1. Anatomical body segments (Old Man lying supine on the right-center side of the bed, centered around x = +0.20)
  // Neck & upper cervical hollow leading from pillow
  const dNeck = distToSegmentSq2D(vx, bz, 0.2, -0.56, 0.2, -0.44) / (0.085 * 0.085);
  // Slumped broad shoulders across X = +0.02 .. +0.38 at Z = -0.43
  const dShoulders = distToSegmentSq2D(vx, bz, 0.03, -0.42, 0.37, -0.43) / (0.115 * 0.115);
  // Frail ribcage & upper torso
  const dTorso = distToSegmentSq2D(vx, bz, 0.2, -0.41, 0.19, -0.1) / (0.155 * 0.155);
  // Pelvis & hips
  const dPelvis = distToSegmentSq2D(vx, bz, 0.12, -0.05, 0.26, -0.05) / (0.145 * 0.145);
  // Left arm tucked slightly toward abdomen
  const dLeftArm = distToSegmentSq2D(vx, bz, 0.02, -0.4, -0.02, -0.08) / (0.072 * 0.072);
  // Right upper arm & forearm resting alongside his right hip (from right shoulder to right wrist/hand)
  const dRightUpperArm = distToSegmentSq2D(vx, bz, 0.37, -0.42, 0.45, -0.22) / (0.078 * 0.078);
  const dRightForearm = distToSegmentSq2D(vx, bz, 0.45, -0.22, 0.43, 0.02) / (0.074 * 0.074);
  // Gently cradled right wrist & resting hand hollow at (x = +0.43, bz = +0.04) where the stopped watch rests
  const dRightWristHand =
    Math.pow((vx - 0.43) / 0.096, 2) + Math.pow((bz - 0.04) / 0.112, 2);
  // Upper thighs extending under the pulled-back blanket
  const dLeftThigh = distToSegmentSq2D(vx, bz, 0.11, -0.04, 0.09, 0.32) / (0.095 * 0.095);
  const dRightThigh = distToSegmentSq2D(vx, bz, 0.26, -0.04, 0.27, 0.32) / (0.095 * 0.095);

  const impNeck = Math.exp(-dNeck * 1.25) * 0.62;
  const impShoulders = Math.exp(-dShoulders * 1.15) * 0.95;
  const impTorso = Math.exp(-dTorso * 1.1) * 1.0;
  const impPelvis = Math.exp(-dPelvis * 1.15) * 0.88;
  const impLeftArm = Math.exp(-dLeftArm * 1.35) * 0.58;
  const impRightArm =
    Math.max(Math.exp(-dRightUpperArm * 1.3), Math.exp(-dRightForearm * 1.35)) * 0.76;
  const impRightWrist = Math.exp(-dRightWristHand * 1.4) * 0.84;
  const impThighs =
    Math.max(Math.exp(-dLeftThigh * 1.2), Math.exp(-dRightThigh * 1.2)) * 0.72;

  const bodyHollow = Math.min(
    1.15,
    Math.max(
      impNeck,
      impShoulders,
      impTorso,
      impPelvis,
      impLeftArm,
      impRightArm,
      impRightWrist,
      impThighs,
    ) +
      0.18 * (impTorso * impShoulders + impRightArm * impRightWrist),
  );

  // 2. Soft displaced fabric ridge & radiating blanket wrinkles framing the silhouette
  const minDistNorm = Math.min(
    dShoulders,
    dTorso,
    dPelvis,
    dRightUpperArm,
    dRightForearm,
    dRightWristHand,
  );
  const perimeterRidge =
    Math.exp(-Math.pow(Math.sqrt(minDistNorm) - 1.22, 2) / 0.22) * 0.013;

  const wrinkle1 =
    Math.sin(vx * 22.0 + bz * 14.0) *
    Math.cos(vx * 11.0 - bz * 19.0) *
    0.0032 *
    Math.exp(-minDistNorm * 0.25);
  const wrinkle2 =
    Math.sin((vx - 0.2) * 34.0 + Math.cos(bz * 16.0) * 1.5) *
    0.0018 *
    (0.4 + 0.6 * bodyHollow);

  // Smooth edge taper so sheet meets mattress perimeter & stays flat beneath the pillows
  const edgeFadeX = THREE.MathUtils.smoothstep(0.71 - Math.abs(vx), 0.0, 0.12);
  const edgeFadeZ = THREE.MathUtils.smoothstep(0.99 - Math.abs(bz), 0.0, 0.14);
  const pillowFlatMask = THREE.MathUtils.smoothstep(bz, -0.76, -0.52);
  const edgeMask = edgeFadeX * edgeFadeZ * pillowFlatMask;

  const yDisp = (-0.044 * bodyHollow + perimeterRidge + wrinkle1 + wrinkle2) * edgeMask;

  const wristHighlight = Math.exp(-Math.pow(Math.sqrt(dRightWristHand) - 1.05, 2) / 0.2) * 0.05;
  const shade =
    0.55 -
    0.23 * bodyHollow * edgeMask +
    perimeterRidge * edgeMask * 3.4 +
    wristHighlight * edgeMask +
    (wrinkle1 + wrinkle2) * edgeMask * 6.5;

  return { y: BED_IMPRINT_BASE_Y + yDisp, shade };
}

/**
 * Returns the exact bed-local surface height Y of the post-blackout mattress indentation sheet
 * at bed-local coordinates (bx, bz) so props like the Golden Pocket Watch rest cleanly on top.
 */
export function sampleBedImprintHeight(bx: number, bz: number): number {
  return evaluateBedImprintAt(bx, bz).y;
}

/**
 * Builds a high-density sculpted mattress sheet & rumpled bedspread mesh covering the full mattress
 * top (X: -0.71..+0.71, Z: -0.99..+0.99) featuring an anatomically believable full-body depression.
 */
function createAnatomicalBodyImprintGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1.42, 1.98, 72, 96);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const bz = pos.getZ(i);
    const { y, shade } = evaluateBedImprintAt(vx, bz);
    pos.setY(i, y - BED_IMPRINT_BASE_Y);

    colors[i * 3] = shade * 1.03;
    colors[i * 3 + 1] = shade * 0.98;
    colors[i * 3 + 2] = shade * 0.89;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * 3D HRTF Spatial Audio controller for the Old Man's bedroom rainstorm window
 * (`/audio/oldman_window_rain.mp3`), replacing the old procedural noise storm generator.
 */
class BedroomStormAudio {
  private readonly anchor: THREE.Object3D;
  private playing = false;
  private disposed = false;

  constructor(anchor: THREE.Object3D) {
    this.anchor = anchor;
  }

  public setEnvironment(
    active: boolean,
    paused: boolean,
    ambienceVolume: number,
    _sfxVolume: number,
    muted: boolean,
  ) {
    if (this.disposed) return;
    const shouldPlay = active && !paused && !muted && soundManager.isInitialized();

    if (shouldPlay) {
      const volScale = THREE.MathUtils.clamp(ambienceVolume / 0.72, 0.05, 1.35);
      if (!this.playing) {
        soundManager.attachLoopToObject('oldman_window_rain', this.anchor, {
          volumeScale: volScale,
        });
        this.playing = true;
      } else {
        soundManager.setLoopVolumeOnObject(this.anchor, 'oldman_window_rain', volScale);
      }
    } else if (this.playing) {
      soundManager.stopLoopOnObject(this.anchor, 'oldman_window_rain');
      this.playing = false;
    }
  }

  public playThunder(_intensity: number) {
    // Thunder is naturally integrated inside /audio/oldman_window_rain.mp3
  }

  public dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.playing) {
      soundManager.stopLoopOnObject(this.anchor, 'oldman_window_rain');
      this.playing = false;
    }
    soundManager.detachFromObject(this.anchor);
  }
}

export function buildAct3OldManBedroom(hallwayGroup: THREE.Group): OldManBedroomResult {
  const { wallMat, ceilingMat, darkOakMat, trimWoodMat, brassMat } =
    extractMaterialsFromHallway(hallwayGroup);

  const bedroomGroup = new THREE.Group();
  bedroomGroup.visible = false;

  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];
  const ownedTextures: THREE.Texture[] = [];

  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMaterials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    ownedTextures.push(t);
    return t;
  };

  // --- 1. Ceiling & Heavy Oak Beams (Floor replaced below by 16-plank parquet trapdoor measured to walls) ---
  const ceiling = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(ROOM_W, ROOM_D)), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(CENTER_X, CEIL_Y, CENTER_Z);
  bedroomGroup.add(ceiling);

  // Heavy oak ceiling beams
  [-23.5, -21.85, -20.2].forEach((bz) => {
    const beam = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(ROOM_W, 0.16, 0.18)),
      darkOakMat,
    );
    beam.position.set(CENTER_X, CEIL_Y - 0.08, bz);
    bedroomGroup.add(beam);
  });

  // --- 2. Room Perimeter Walls ---
  // North Wall (Z = -24.65, facing +Z)
  const northWall = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(ROOM_W, ROOM_H)), wallMat);
  northWall.position.set(CENTER_X, FLOOR_Y + ROOM_H / 2, ROOM_MIN_Z);
  northWall.receiveShadow = true;
  bedroomGroup.add(northWall);

  // Post-Chess Wall Riddle Inscription above the Old Man's Bed (hidden until post-blackout awakening)
  const { tex: wallCoupletTex, redraw: redrawWallCouplet } = createWallCoupletTexture();
  trackTex(wallCoupletTex);
  const wallCoupletMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: wallCoupletTex,
      color: 0xe6dcc8,
      emissive: new THREE.Color(0x362c20),
      emissiveIntensity: 0.16,
      roughness: 0.9,
      metalness: 0.02,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const wallCoupletMesh = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(2.15, 0.8)),
    wallCoupletMat,
  );
  wallCoupletMesh.name = 'bed_wall_couplet_clue';
  wallCoupletMesh.position.set(-4.1, FLOOR_Y + 2.02, ROOM_MIN_Z + 0.016);
  wallCoupletMesh.visible = false;
  bedroomGroup.add(wallCoupletMesh);

  // South Wall (Z = -19.05, facing -Z)
  const southWall = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(ROOM_W, ROOM_H)), wallMat);
  southWall.rotation.y = Math.PI;
  southWall.position.set(CENTER_X, FLOOR_Y + ROOM_H / 2, ROOM_MAX_Z);
  southWall.receiveShadow = true;
  bedroomGroup.add(southWall);

  // East Wall (X = -1.05, facing -X) split around Bedroom Doorway (Z: -20.87 .. -19.83, Y: 3.85 .. 6.15)
  const eastSouthSpan = -19.05 - -19.83; // 0.78
  const eastSouthWall = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(eastSouthSpan, ROOM_H)),
    wallMat,
  );
  eastSouthWall.rotation.y = -Math.PI / 2;
  eastSouthWall.position.set(ROOM_MAX_X, FLOOR_Y + ROOM_H / 2, (-19.05 + -19.83) / 2);
  bedroomGroup.add(eastSouthWall);

  const eastNorthSpan = -20.87 - ROOM_MIN_Z; // 3.78
  const eastNorthWall = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(eastNorthSpan, ROOM_H)),
    wallMat,
  );
  eastNorthWall.rotation.y = -Math.PI / 2;
  eastNorthWall.position.set(ROOM_MAX_X, FLOOR_Y + ROOM_H / 2, (-20.87 + ROOM_MIN_Z) / 2);
  bedroomGroup.add(eastNorthWall);

  const eastTransomH = CEIL_Y - (FLOOR_Y + 2.3); // 1.25
  const eastTransom = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(1.04, eastTransomH)),
    wallMat,
  );
  eastTransom.rotation.y = -Math.PI / 2;
  eastTransom.position.set(ROOM_MAX_X, FLOOR_Y + 2.3 + eastTransomH / 2, -20.35);
  bedroomGroup.add(eastTransom);

  // West Wall (X = -7.85, facing +X) split around Tall Curtained Window (Z: -22.80 .. -20.90, Y: 4.45 .. 7.00)
  const winZCenter = -21.85;
  const winW = 1.9;
  const winMinZ = winZCenter - winW / 2; // -22.80
  const winMaxZ = winZCenter + winW / 2; // -20.90
  const winBottomY = FLOOR_Y + 0.6; // 4.45
  const winTopY = FLOOR_Y + 3.15; // 7.00
  const winH = winTopY - winBottomY; // 2.55

  const westSouthSpan = ROOM_MAX_Z - winMaxZ; // 1.85
  const westSouthWall = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(westSouthSpan, ROOM_H)),
    wallMat,
  );
  westSouthWall.rotation.y = Math.PI / 2;
  westSouthWall.position.set(ROOM_MIN_X, FLOOR_Y + ROOM_H / 2, (ROOM_MAX_Z + winMaxZ) / 2);
  bedroomGroup.add(westSouthWall);

  const westNorthSpan = winMinZ - ROOM_MIN_Z; // 1.85
  const westNorthWall = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(westNorthSpan, ROOM_H)),
    wallMat,
  );
  westNorthWall.rotation.y = Math.PI / 2;
  westNorthWall.position.set(ROOM_MIN_X, FLOOR_Y + ROOM_H / 2, (winMinZ + ROOM_MIN_Z) / 2);
  bedroomGroup.add(westNorthWall);

  const westBelowWall = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(winW, winBottomY - FLOOR_Y)),
    wallMat,
  );
  westBelowWall.rotation.y = Math.PI / 2;
  westBelowWall.position.set(ROOM_MIN_X, FLOOR_Y + (winBottomY - FLOOR_Y) / 2, winZCenter);
  bedroomGroup.add(westBelowWall);

  const westAboveWall = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(winW, CEIL_Y - winTopY)),
    wallMat,
  );
  westAboveWall.rotation.y = Math.PI / 2;
  westAboveWall.position.set(ROOM_MIN_X, winTopY + (CEIL_Y - winTopY) / 2, winZCenter);
  bedroomGroup.add(westAboveWall);

  // Baseboards around perimeter
  const addBaseboard = (w: number, d: number, x: number, z: number) => {
    const b = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(w, 0.16, d)), trimWoodMat);
    b.position.set(x, FLOOR_Y + 0.08, z);
    bedroomGroup.add(b);
  };
  addBaseboard(ROOM_W, 0.05, CENTER_X, ROOM_MIN_Z + 0.025);
  addBaseboard(ROOM_W, 0.05, CENTER_X, ROOM_MAX_Z - 0.025);
  addBaseboard(0.05, ROOM_D, ROOM_MIN_X + 0.025, CENTER_Z);
  addBaseboard(0.05, eastNorthSpan, ROOM_MAX_X - 0.025, (-20.87 + ROOM_MIN_Z) / 2);
  addBaseboard(0.05, eastSouthSpan, ROOM_MAX_X - 0.025, (-19.05 + -19.83) / 2);

  // Measure exact perimeter wall bounds so the 16-plank parquet floor fits edge-to-edge with zero gaps or overlaps
  bedroomGroup.updateMatrixWorld(true);
  const wallBounds = new THREE.Box3();
  for (const wallMesh of [
    northWall,
    southWall,
    eastNorthWall,
    eastSouthWall,
    westNorthWall,
    westSouthWall,
  ]) {
    wallBounds.expandByObject(wallMesh);
  }
  const wallSize = new THREE.Vector3();
  const wallCenter = new THREE.Vector3();
  wallBounds.getSize(wallSize);
  wallBounds.getCenter(wallCenter);

  const measuredW = wallSize.x > 0.1 ? wallSize.x : ROOM_W;
  const measuredD = wallSize.z > 0.1 ? wallSize.z : ROOM_D;
  const measuredCenterX = wallSize.x > 0.1 ? wallCenter.x : CENTER_X;
  const measuredCenterZ = wallSize.z > 0.1 ? wallCenter.z : CENTER_Z;

  // Position the 16-plank trapdoor bay in open walkable space clear of the bed, chess table, and door swing
  const trapdoorController = createFloorboardTrapdoor({
    roomWidth: measuredW,
    roomDepth: measuredD,
    trapdoorOffsetX: -3.9 - measuredCenterX,
    trapdoorOffsetZ: -20.75 - measuredCenterZ,
  });
  trapdoorController.floorGroup.position.set(measuredCenterX, FLOOR_Y, measuredCenterZ);
  bedroomGroup.add(trapdoorController.floorGroup);
  const carvedFloorboards: THREE.Group[] = [];

  // --- 3. Tall Curtained Rainstorm Window & Animated Exterior Storm ---
  const windowGroup = new THREE.Group();
  windowGroup.position.set(ROOM_MIN_X, 0, winZCenter);

  const windowRainAudioAnchor = new THREE.Object3D();
  windowRainAudioAnchor.name = 'BedroomWindowRainAudioAnchor';
  windowRainAudioAnchor.position.set(0.05, (winBottomY + winTopY) / 2, 0);
  windowGroup.add(windowRainAudioAnchor);

  // Sill & carved outer frame
  const sill = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.24, 0.06, winW + 0.24)), darkOakMat);
  sill.position.set(0.06, winBottomY - 0.02, 0);
  windowGroup.add(sill);

  const header = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.2, 0.12, winW + 0.24)),
    darkOakMat,
  );
  header.position.set(0.04, winTopY + 0.05, 0);
  windowGroup.add(header);

  [-winW / 2 - 0.05, winW / 2 + 0.05].forEach((fz) => {
    const jamb = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.18, winH + 0.14, 0.1)),
      darkOakMat,
    );
    jamb.position.set(0.03, (winBottomY + winTopY) / 2, fz);
    windowGroup.add(jamb);
  });

  // Wooden window grid muntins
  [-0.32, 0.32].forEach((mz) => {
    const vm = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.04, winH, 0.04)), darkOakMat);
    vm.position.set(-0.02, (winBottomY + winTopY) / 2, mz);
    windowGroup.add(vm);
  });
  for (let r = 1; r <= 3; r++) {
    const my = winBottomY + (r / 4) * winH;
    const hm = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.04, 0.04, winW)), darkOakMat);
    hm.position.set(-0.02, my, 0);
    windowGroup.add(hm);
  }

  // Rain-streaked window glass pane
  const rainTex = trackTex(createWindowRainTexture());
  const windowGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: rainTex,
      color: 0x5c7aa0,
      emissive: 0x16263d,
      emissiveIntensity: 0.65,
      roughness: 0.14,
      metalness: 0.15,
      transparent: true,
      opacity: 0.56,
    }),
  );
  const windowGlass = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(winW, winH)),
    windowGlassMat,
  );
  windowGlass.rotation.y = Math.PI / 2;
  windowGlass.position.set(-0.04, (winBottomY + winTopY) / 2, 0);
  windowGroup.add(windowGlass);

  // Curtain rod & draped tattered dark velvet curtains
  const curtainRod = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.018, 0.018, winW + 0.56, 8)),
    darkOakMat,
  );
  curtainRod.rotation.x = Math.PI / 2;
  curtainRod.position.set(0.14, winTopY + 0.16, 0);
  windowGroup.add(curtainRod);

  const curtainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x26171b,
      roughness: 0.94,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );

  const buildCurtainPanel = (zOffset: number) => {
    const panel = new THREE.Group();
    panel.position.set(0.12, winTopY + 0.14, zOffset);
    for (let f = 0; f < 4; f++) {
      const fold = new THREE.Mesh(
        trackGeom(new THREE.CylinderGeometry(0.045, 0.065, winH + 0.48, 7, 1, true)),
        curtainMat,
      );
      fold.position.set((f % 2 === 0 ? 1 : -1) * 0.015, -(winH + 0.48) / 2, (f - 1.5) * 0.09);
      panel.add(fold);
    }
    windowGroup.add(panel);
    return panel;
  };
  const curtainLeft = buildCurtainPanel(-winW / 2 - 0.06);
  const curtainRight = buildCurtainPanel(winW / 2 + 0.06);

  // Storm exterior night sky & silhouetted winter tree branches
  const stormSkyMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x09101b,
    }),
  );
  const stormSky = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(5.6, 5.4)), stormSkyMat);
  stormSky.rotation.y = Math.PI / 2;
  stormSky.position.set(-1.95, FLOOR_Y + 2.0, 0);
  windowGroup.add(stormSky);

  const silhouetteMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x04070c,
    }),
  );
  const treeGroup = new THREE.Group();
  treeGroup.position.set(-1.15, FLOOR_Y - 0.2, -0.15);
  const trunk = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.07, 0.12, 3.8, 6)),
    silhouetteMat,
  );
  trunk.position.set(0, 1.8, 0);
  trunk.rotation.x = 0.08;
  treeGroup.add(trunk);

  const branchSpecs = [
    { y: 2.3, z: 0.35, len: 1.35, rotX: 0.62, r: 0.035 },
    { y: 2.65, z: -0.45, len: 1.5, rotX: -0.74, r: 0.032 },
    { y: 3.1, z: 0.25, len: 1.1, rotX: 0.45, r: 0.022 },
    { y: 2.85, z: -0.18, len: 0.95, rotX: -0.52, r: 0.02 },
  ];
  for (const b of branchSpecs) {
    const br = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(b.r * 0.4, b.r, b.len, 5)),
      silhouetteMat,
    );
    br.position.set(0, b.y, b.z);
    br.rotation.x = b.rotX;
    treeGroup.add(br);
  }
  windowGroup.add(treeGroup);

  // 3D Falling Rain Streaks outside the window (140 diagonal streaks)
  const rainCount = 140;
  const rainPositions = new Float32Array(rainCount * 6);
  const rainSeeds = new Float32Array(rainCount);
  for (let i = 0; i < rainCount; i++) {
    rainSeeds[i] = Math.random();
    const rx = -0.25 - Math.random() * 1.1;
    const ry = winBottomY - 0.5 + Math.random() * (winH + 1.4);
    const rz = (Math.random() - 0.5) * (winW + 1.4);
    rainPositions[i * 6 + 0] = rx;
    rainPositions[i * 6 + 1] = ry;
    rainPositions[i * 6 + 2] = rz;
    rainPositions[i * 6 + 3] = rx;
    rainPositions[i * 6 + 4] = ry - 0.32;
    rainPositions[i * 6 + 5] = rz - 0.08;
  }
  const rainGeom = trackGeom(new THREE.BufferGeometry());
  rainGeom.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainLineMat = trackMat(
    new THREE.LineBasicMaterial({
      color: 0x8fb0d8,
      transparent: true,
      opacity: 0.45,
    }),
  );
  const rainStreaks = new THREE.LineSegments(rainGeom, rainLineMat);
  windowGroup.add(rainStreaks);

  bedroomGroup.add(windowGroup);

  // --- 4. Old Wooden Bed & Shadowy Seated Old Man Figure (North Wall: X = -4.10, Z = -23.52) ---
  const bedGroup = new THREE.Group();
  bedGroup.position.set(-4.1, FLOOR_Y, -23.52);

  // Carved oak bed posts & headboard (against Z_local = -1.06)
  const postPositions = [
    [-0.76, -1.04, 1.38],
    [0.76, -1.04, 1.38],
    [-0.76, 1.04, 0.92],
    [0.76, 1.04, 0.92],
  ];
  for (const [px, pz, ph] of postPositions) {
    const post = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.09, ph, 0.09)), darkOakMat);
    post.position.set(px, ph / 2, pz);
    bedGroup.add(post);

    const finial = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.055, 10, 8)), darkOakMat);
    finial.position.set(px, ph + 0.04, pz);
    bedGroup.add(finial);
  }

  const headboard = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(1.48, 0.95, 0.07)),
    darkOakMat,
  );
  headboard.position.set(0, 0.85, -1.04);
  bedGroup.add(headboard);

  const footboard = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(1.48, 0.48, 0.06)),
    darkOakMat,
  );
  footboard.position.set(0, 0.62, 1.04);
  bedGroup.add(footboard);

  const bedFrame = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.5, 0.16, 2.08)), trimWoodMat);
  bedFrame.position.set(0, 0.34, 0);
  bedGroup.add(bedFrame);

  // Mattress & rumpled dark wool quilt
  const mattressMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7a7063, roughness: 0.96, metalness: 0 }),
  );
  const mattress = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.42, 0.22, 1.98)), mattressMat);
  mattress.position.set(0, 0.5, 0);
  bedGroup.add(mattress);

  const quiltTex = trackTex(createWoolQuiltTexture());
  const quiltMat = trackMat(
    new THREE.MeshStandardMaterial({ map: quiltTex, roughness: 0.95, metalness: 0 }),
  );
  const quilt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(1.46, 0.2, 1.48)), quiltMat);
  quilt.position.set(0, 0.53, 0.24);
  bedGroup.add(quilt);

  const pillowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd6cfc2,
      vertexColors: true,
      roughness: 0.92,
      metalness: 0,
    }),
  );
  const pillows: THREE.Mesh[] = [];
  // Left pillow (gentle natural loft) & Right pillow (deeper head/eye depression where the Old Man's head rested)
  const leftPillowGeo = trackGeom(createOrganicPillowGeometry(0.58, 0.135, 0.39, 0.01, 0));
  const rightPillowGeo = trackGeom(createOrganicPillowGeometry(0.6, 0.135, 0.4, 0.028, -0.02));
  [
    { px: -0.35, geo: leftPillowGeo, rz: 0.035, ry: 0.05 },
    { px: 0.33, geo: rightPillowGeo, rz: -0.025, ry: -0.04 },
  ].forEach(({ px, geo, rz, ry }) => {
    const pillow = new THREE.Mesh(geo, pillowMat);
    pillow.position.set(px, 0.648, -0.76);
    pillow.rotation.z = rz;
    pillow.rotation.y = ry;
    bedGroup.add(pillow);
    pillows.push(pillow);
  });

  // Post-blackout visual storytelling meshes (recessed mattress core + full-coverage anatomical sheet + pulled-back blanket folds)
  const postPassingBedGroup = new THREE.Group();
  postPassingBedGroup.visible = false;

  // Lower mattress core (y: 0.39..0.545) replaces flat-top mattress during post-blackout so the 0.568..0.612 depression never clips
  const recessedMattressCore = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(1.42, 0.155, 1.98)),
    mattressMat,
  );
  recessedMattressCore.position.set(0, 0.4675, 0);
  postPassingBedGroup.add(recessedMattressCore);

  // Fitted sheet side band bridging y = 0.545 up to the sheet perimeter y = 0.612
  const sheetSkirtMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8a8274, roughness: 0.95, metalness: 0 }),
  );
  [
    { w: 1.42, d: 0.014, x: 0, z: -0.983 },
    { w: 1.42, d: 0.014, x: 0, z: 0.983 },
    { w: 0.014, d: 1.98, x: -0.703, z: 0 },
    { w: 0.014, d: 1.98, x: 0.703, z: 0 },
  ].forEach(({ w, d, x, z }) => {
    const skirt = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(w, 0.072, d)), sheetSkirtMat);
    skirt.position.set(x, 0.576, z);
    postPassingBedGroup.add(skirt);
  });

  const indentSheetMat = trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      metalness: 0,
    }),
  );
  const bodyIndentGeo = trackGeom(createAnatomicalBodyImprintGeometry());
  const bodyIndentSheet = new THREE.Mesh(bodyIndentGeo, indentSheetMat);
  bodyIndentSheet.position.set(0, BED_IMPRINT_BASE_Y, 0);
  postPassingBedGroup.add(bodyIndentSheet);

  // Softly sculpted, rumpled pulled-back blanket fold draped diagonally across the lower waist/hips
  const foldGeo = trackGeom(new THREE.BoxGeometry(1.44, 0.075, 0.24, 28, 4, 10));
  const foldPos = foldGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < foldPos.count; i++) {
    const fx = foldPos.getX(i);
    const fy = foldPos.getY(i);
    const fz = foldPos.getZ(i);
    const nx = fx / 0.72;
    const nz = fz / 0.12;
    // Diagonal push-back on the right side where the Old Man's right arm and hip rested
    const armClearance = Math.exp(-Math.pow((fx - 0.26) / 0.34, 2)) * 0.11;
    const ripple = Math.sin(fx * 11.0 + fz * 9.0) * 0.012;
    const roundProfile = Math.sqrt(Math.max(0, 1 - nz * nz * 0.85));
    foldPos.setY(
      i,
      fy * roundProfile + ripple - Math.exp(-Math.pow((fx - 0.2) / 0.28, 2)) * 0.014,
    );
    foldPos.setZ(i, fz + armClearance + Math.sin(nx * Math.PI) * 0.03);
  }
  foldGeo.computeVertexNormals();
  const pulledBackFold = new THREE.Mesh(foldGeo, quiltMat);
  pulledBackFold.position.set(0, 0.634, 0.26);
  pulledBackFold.rotation.set(0.08, 0.05, 0);
  postPassingBedGroup.add(pulledBackFold);

  bedGroup.add(postPassingBedGroup);

  // Fears-to-Fathom-style Seated Old Man on the East side edge of the mattress facing into the room
  const seatedOldMan = createOldManCharacter({ pose: 'seated', seatHeight: 0.62 });
  const oldManFigure = seatedOldMan.group;
  oldManFigure.position.set(0.76, 0.0, 0.24);
  oldManFigure.rotation.y = Math.PI / 2 - 0.38;

  bedGroup.add(oldManFigure);
  bedroomGroup.add(bedGroup);

  // --- 5. Bedside Table with Vintage Medicine Bottles & Glass of Water (X = -2.68, Z = -24.18) ---
  const nightstandGroup = new THREE.Group();
  nightstandGroup.position.set(-2.68, FLOOR_Y, -24.18);

  const nsTop = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.58, 0.04, 0.54)), darkOakMat);
  nsTop.position.set(0, 0.68, 0);
  nightstandGroup.add(nsTop);

  const nsBody = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.5, 0.24, 0.48)), trimWoodMat);
  nsBody.position.set(0, 0.54, 0);
  nightstandGroup.add(nsBody);

  const nsKnob = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.02, 8, 6)), brassMat);
  nsKnob.position.set(0, 0.54, 0.25);
  nightstandGroup.add(nsKnob);

  [
    [-0.22, -0.21],
    [0.22, -0.21],
    [-0.22, 0.21],
    [0.22, 0.21],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.045, 0.66, 0.045)), darkOakMat);
    leg.position.set(lx, 0.33, lz);
    nightstandGroup.add(leg);
  });

  // Vintage Medicine Bottles (Amber & Cobalt glass + Cork + Paper Label)
  const labelTex = trackTex(createMedicineLabelTexture());
  const labelMat = trackMat(
    new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.9, metalness: 0 }),
  );
  const corkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7c5c3e, roughness: 0.92 }),
  );

  const buildBottle = (
    x: number,
    z: number,
    radius: number,
    height: number,
    colorHex: number,
  ) => {
    const bGroup = new THREE.Group();
    bGroup.position.set(x, 0.7, z);
    const bMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness: 0.16,
        metalness: 0.08,
        transparent: true,
        opacity: 0.84,
      }),
    );
    const body = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(radius, radius, height, 12)),
      bMat,
    );
    body.position.y = height / 2;
    bGroup.add(body);

    const liquidMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness: 0.3,
        metalness: 0.02,
      }),
    );
    const liquid = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(radius * 0.82, radius * 0.82, height * 0.48, 10)),
      liquidMat,
    );
    liquid.position.y = height * 0.27;
    bGroup.add(liquid);

    const neck = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(radius * 0.42, radius * 0.55, 0.04, 10)),
      bMat,
    );
    neck.position.y = height + 0.02;
    bGroup.add(neck);

    const cork = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(radius * 0.38, radius * 0.34, 0.028, 8)),
      corkMat,
    );
    cork.position.y = height + 0.045;
    bGroup.add(cork);

    const lbl = new THREE.Mesh(
      trackGeom(
        new THREE.CylinderGeometry(
          radius + 0.002,
          radius + 0.002,
          height * 0.52,
          10,
          1,
          true,
          -0.9,
          1.8,
        ),
      ),
      labelMat,
    );
    lbl.position.y = height * 0.48;
    bGroup.add(lbl);

    nightstandGroup.add(bGroup);
    return { group: bGroup, liquid, cork, glassMat: bMat };
  };

  buildBottle(-0.14, -0.06, 0.036, 0.145, 0x6e350d); // Amber bottle
  buildBottle(-0.04, -0.11, 0.028, 0.115, 0x163c6e); // Cobalt apothecary bottle
  const frontVial = buildBottle(-0.1, 0.06, 0.024, 0.092, 0x2b573b); // Front medicine vial (knocked over empty post-blackout)

  // Popped cork & spilled pills beside overturned bottle (hidden until post-blackout)
  const spilledVialClues = new THREE.Group();
  spilledVialClues.visible = false;
  const poppedCork = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.009, 0.008, 0.026, 8)),
    corkMat,
  );
  poppedCork.position.set(0.01, 0.709, 0.15);
  poppedCork.rotation.set(0.2, 0.4, Math.PI / 2);
  spilledVialClues.add(poppedCork);

  const pillMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd9d2c2, roughness: 0.72, metalness: 0.02 }),
  );
  [
    [-0.02, 0.105],
    [-0.045, 0.132],
  ].forEach(([px, pz], idx) => {
    const pill = new THREE.Mesh(trackGeom(new THREE.CapsuleGeometry(0.004, 0.007, 4, 6)), pillMat);
    pill.position.set(px, 0.704, pz);
    pill.rotation.set(Math.PI / 2, 0, idx === 0 ? 0.5 : -0.8);
    spilledVialClues.add(pill);
  });
  nightstandGroup.add(spilledVialClues);

  // Brass Candlestick & Candle (lit initially, newly extinguished with rising smoke post-blackout)
  const candleGroup = new THREE.Group();
  candleGroup.position.set(0.15, 0.7, -0.11);

  const saucer = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.048, 0.036, 0.014, 14)),
    brassMat,
  );
  saucer.position.y = 0.007;
  candleGroup.add(saucer);

  const waxMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd8ceb4, roughness: 0.72, metalness: 0.02 }),
  );
  const candleStick = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.021, 0.024, 0.108, 12)),
    waxMat,
  );
  candleStick.position.y = 0.066;
  candleGroup.add(candleStick);

  const wick = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.0018, 0.0022, 0.014, 6)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0x161210 })),
  );
  wick.position.y = 0.125;
  candleGroup.add(wick);

  const candleFlameMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xffb84d, transparent: true, opacity: 0.92 }),
  );
  const candleFlame = new THREE.Mesh(trackGeom(new THREE.ConeGeometry(0.0075, 0.026, 8)), candleFlameMat);
  candleFlame.position.y = 0.14;
  candleGroup.add(candleFlame);

  const smokeTex = trackTex(createCandleSmokeTexture());
  const smokeMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: smokeTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const candleSmokeGroup = new THREE.Group();
  candleSmokeGroup.position.set(0, 0.132, 0);
  candleSmokeGroup.visible = false;
  const smokeWisps: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const wisp = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(0.055, 0.22)), smokeMat);
    wisp.position.y = 0.1 + i * 0.035;
    wisp.rotation.y = (i / 4) * Math.PI;
    candleSmokeGroup.add(wisp);
    smokeWisps.push(wisp);
  }
  candleGroup.add(candleSmokeGroup);
  nightstandGroup.add(candleGroup);

  // Glass of Water
  const glassGroup = new THREE.Group();
  glassGroup.position.set(0.13, 0.7, 0.07);

  const tumblerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcfe2ee,
      roughness: 0.08,
      metalness: 0.12,
      transparent: true,
      opacity: 0.34,
    }),
  );
  const tumbler = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.042, 0.035, 0.115, 14, 1, true)),
    tumblerMat,
  );
  tumbler.position.y = 0.058;
  glassGroup.add(tumbler);

  const glassBase = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.035, 0.035, 0.012, 14)),
    tumblerMat,
  );
  glassBase.position.y = 0.006;
  glassGroup.add(glassBase);

  const waterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x92b8cc,
      roughness: 0.06,
      metalness: 0.1,
      transparent: true,
      opacity: 0.46,
    }),
  );
  const waterVol = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(0.038, 0.033, 0.072, 14)),
    waterMat,
  );
  waterVol.position.y = 0.046;
  glassGroup.add(waterVol);

  nightstandGroup.add(glassGroup);
  bedroomGroup.add(nightstandGroup);

  // --- 6. Worn Wooden Chess Table & Two Chairs Beside the Rain-Streaked Window (X = -6.42, Z = -21.85) ---
  const chessAreaGroup = new THREE.Group();
  chessAreaGroup.position.set(-6.42, FLOOR_Y, -21.85);

  const tableTop = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.84, 0.048, 0.84)),
    trimWoodMat,
  );
  tableTop.position.set(0, 0.74, 0);
  tableTop.receiveShadow = true;
  chessAreaGroup.add(tableTop);

  const tableApron = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.72, 0.07, 0.72)),
    darkOakMat,
  );
  tableApron.position.set(0, 0.68, 0);
  chessAreaGroup.add(tableApron);

  [
    [-0.33, -0.33],
    [0.33, -0.33],
    [-0.33, 0.33],
    [0.33, 0.33],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.055, 0.72, 0.055)), darkOakMat);
    leg.position.set(lx, 0.36, lz);
    chessAreaGroup.add(leg);
  });

  // Shared wooden chair factory (backrest along local -Z; rotY = 0 faces +Z, rotY = PI faces -Z)
  const createWoodenChair = (
    parent: THREE.Group,
    cx: number,
    cy: number,
    cz: number,
    rotY: number,
    name?: string,
  ) => {
    const chair = new THREE.Group();
    if (name) chair.name = name;
    chair.position.set(cx, cy, cz);
    chair.rotation.y = rotY;

    const seat = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.44, 0.04, 0.44)), trimWoodMat);
    seat.position.y = 0.45;
    chair.add(seat);

    [
      [-0.18, -0.18],
      [0.18, -0.18],
      [-0.18, 0.18],
      [0.18, 0.18],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.04, 0.44, 0.04)), darkOakMat);
      leg.position.set(lx, 0.22, lz);
      chair.add(leg);
    });

    // Chair backrest along local -Z
    [-0.18, 0.18].forEach((bx) => {
      const stile = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.04, 0.56, 0.04)), darkOakMat);
      stile.position.set(bx, 0.74, -0.19);
      chair.add(stile);
    });
    const topRail = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.42, 0.07, 0.035)), darkOakMat);
    topRail.position.set(0, 0.99, -0.19);
    chair.add(topRail);
    const midSlat = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.32, 0.05, 0.025)), trimWoodMat);
    midSlat.position.set(0, 0.76, -0.19);
    chair.add(midSlat);

    parent.add(chair);
    return chair;
  };

  createWoodenChair(chessAreaGroup, 0.04, 0, -0.74, 0.14); // North chair slightly angled
  createWoodenChair(chessAreaGroup, -0.08, 0, 0.78, Math.PI - 0.28); // South chair pushed back slightly as if vacated

  // Wooden Chessboard & Mid-Game 3D Chess Pieces
  const boardTex = trackTex(createChessboardTexture());
  const boardFrame = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.48, 0.022, 0.48)),
    darkOakMat,
  );
  boardFrame.position.set(0, 0.775, 0);
  chessAreaGroup.add(boardFrame);

  const boardTop = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(0.46, 0.46)),
    trackMat(new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.74, metalness: 0.04 })),
  );
  boardTop.rotation.x = -Math.PI / 2;
  boardTop.position.set(0, 0.787, 0);
  chessAreaGroup.add(boardTop);

  const ivoryPieceMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcabca0, roughness: 0.58, metalness: 0.04 }),
  );
  const ebonyPieceMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x181514, roughness: 0.52, metalness: 0.06 }),
  );

  // Board squares span roughly [-0.215 .. +0.215], step = 0.432 / 8 = 0.054 m
  const sqSize = 0.432 / 8;
  const squareToLocal = (file: number, rank: number): [number, number] => [
    (file - 3.5) * sqSize,
    (rank - 3.5) * sqSize,
  ];

  type PieceKind = 'P' | 'R' | 'N' | 'B' | 'Q' | 'K';
  const addChessPiece = (
    kind: PieceKind,
    isWhite: boolean,
    px: number,
    pz: number,
    tipped = false,
  ) => {
    const pGroup = new THREE.Group();
    const mat = isWhite ? ivoryPieceMat : ebonyPieceMat;
    const baseR = kind === 'P' ? 0.013 : 0.016;
    const bodyH =
      kind === 'K'
        ? 0.072
        : kind === 'Q'
          ? 0.064
          : kind === 'B' || kind === 'N'
            ? 0.054
            : kind === 'R'
              ? 0.048
              : 0.038;

    const base = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(baseR * 0.85, baseR, 0.01, 10)),
      mat,
    );
    base.position.y = 0.005;
    pGroup.add(base);

    const stem = new THREE.Mesh(
      trackGeom(new THREE.CylinderGeometry(baseR * 0.45, baseR * 0.72, bodyH * 0.72, 9)),
      mat,
    );
    stem.position.y = 0.01 + bodyH * 0.36;
    pGroup.add(stem);

    if (kind === 'K') {
      const crown = new THREE.Mesh(
        trackGeom(new THREE.CylinderGeometry(0.013, 0.01, 0.016, 8)),
        mat,
      );
      crown.position.y = bodyH * 0.85;
      pGroup.add(crown);
      const crossV = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.004, 0.015, 0.004)), mat);
      crossV.position.y = bodyH + 0.006;
      pGroup.add(crossV);
      const crossH = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.011, 0.004, 0.004)), mat);
      crossH.position.y = bodyH + 0.008;
      pGroup.add(crossH);
    } else if (kind === 'Q') {
      const crown = new THREE.Mesh(trackGeom(new THREE.SphereGeometry(0.011, 8, 6)), mat);
      crown.position.y = bodyH * 0.9;
      pGroup.add(crown);
    } else if (kind === 'R') {
      const turret = new THREE.Mesh(
        trackGeom(new THREE.CylinderGeometry(0.013, 0.012, 0.014, 8)),
        mat,
      );
      turret.position.y = bodyH * 0.88;
      pGroup.add(turret);
    } else if (kind === 'N') {
      const head = new THREE.Mesh(trackGeom(new THREE.BoxGeometry(0.014, 0.022, 0.02)), mat);
      head.position.set(0, bodyH * 0.85, 0.003);
      head.rotation.x = 0.32;
      pGroup.add(head);
    } else {
      const topBall = new THREE.Mesh(
        trackGeom(new THREE.SphereGeometry(kind === 'B' ? 0.01 : 0.0085, 8, 6)),
        mat,
      );
      topBall.position.y = bodyH * 0.88;
      pGroup.add(topBall);
    }

    pGroup.position.set(px, 0.787, pz);
    if (tipped) {
      pGroup.rotation.z = Math.PI / 2 - 0.1;
      pGroup.position.y = 0.799;
    }
    chessAreaGroup.add(pGroup);
  };

  // Captured pieces resting beside the board on the walnut table
  addChessPiece('P', true, 0.31, -0.14);
  addChessPiece('N', false, 0.33, 0.08);
  addChessPiece('R', true, -0.31, 0.16);
  addChessPiece('P', false, -0.33, -0.05, true);

  bedroomGroup.add(chessAreaGroup);

  // --- 6b. Act 4 Interrogation Seating Arrangement & Hidden Placeholder NPCs ---
  // Two visitor chairs side-by-side near the South wall (clear of 16-plank trapdoor Z: -21.44..-20.06)
  // plus one single chair directly facing them right beside the North edge of the trapdoor bay.
  const act4Seating: Act4SeatingConfig = {
    motherChair: {
      position: new THREE.Vector3(-4.36, FLOOR_Y, -19.44),
      rotationY: Math.PI,
      seatHeight: 0.47,
    },
    officerChair: {
      position: new THREE.Vector3(-3.44, FLOOR_Y, -19.44),
      rotationY: Math.PI,
      seatHeight: 0.47,
    },
    playerChair: {
      position: new THREE.Vector3(-3.9, FLOOR_Y, -21.68),
      rotationY: 0,
      seatHeight: 0.47,
    },
  };

  const act4ChairsGroup = new THREE.Group();
  act4ChairsGroup.name = 'act4_interrogation_chairs';
  createWoodenChair(
    act4ChairsGroup,
    act4Seating.motherChair.position.x,
    FLOOR_Y,
    act4Seating.motherChair.position.z,
    act4Seating.motherChair.rotationY,
    'act4_visitor_chair_mother',
  );
  createWoodenChair(
    act4ChairsGroup,
    act4Seating.officerChair.position.x,
    FLOOR_Y,
    act4Seating.officerChair.position.z,
    act4Seating.officerChair.rotationY,
    'act4_visitor_chair_officer',
  );
  createWoodenChair(
    act4ChairsGroup,
    act4Seating.playerChair!.position.x,
    FLOOR_Y,
    act4Seating.playerChair!.position.z,
    act4Seating.playerChair!.rotationY,
    'act4_player_chair',
  );
  bedroomGroup.add(act4ChairsGroup);
  bedroomGroup.userData.act4Seating = act4Seating;

  // Placeholder NPCs remain hidden/inactive until the front entrance door opens at the end of the hallway
  const act4Interrogation = createAct4Interrogation(act4Seating);
  bedroomGroup.add(act4Interrogation.npcGroup);

  // --- 7. Shadowless Bedroom Storm & Candle Lighting ---
  // Cool storm moonlight entering from West window
  const windowMoonLight = new THREE.PointLight(0x6183ba, 0.62, 8.8, 1.75);
  windowMoonLight.position.set(ROOM_MIN_X + 0.85, FLOOR_Y + 2.15, winZCenter);
  windowMoonLight.castShadow = false;
  bedroomGroup.add(windowMoonLight);

  // Dynamic Lightning Flash Light (pulsing sharply during thunderclaps)
  const lightningLight = new THREE.PointLight(0xd9e8ff, 0, 14.0, 1.35);
  lightningLight.position.set(ROOM_MIN_X + 1.0, FLOOR_Y + 2.35, winZCenter);
  lightningLight.castShadow = false;
  bedroomGroup.add(lightningLight);

  // Subtle dim amber accent near nightstand so glass & medicine bottles gleam softly
  const nightstandAccent = new THREE.PointLight(0xb8783e, 0.18, 4.0, 2.0);
  nightstandAccent.position.set(-2.95, FLOOR_Y + 1.15, -23.75);
  nightstandAccent.castShadow = false;
  bedroomGroup.add(nightstandAccent);

  const lights: THREE.Light[] = [windowMoonLight, lightningLight, nightstandAccent];
  const interactables: THREE.Object3D[] = [];

  // Fallback closed locked bedroom door (shown only if no closed external stairwell door leaf covers the doorway)
  const silentLockedDoor: HorrorDoorController = createHorrorDoor({
    openAngle: 0,
    swingSign: 1,
  });
  silentLockedDoor.group.position.set(ROOM_MAX_X, FLOOR_Y, -20.35);
  silentLockedDoor.group.rotation.y = Math.PI / 2;
  const silentDoorScaleX = 1.04 / 0.9;
  const silentDoorScaleY = 2.3 / 2.05;
  silentLockedDoor.group.scale.set(silentDoorScaleX, silentDoorScaleY, silentDoorScaleX);
  silentLockedDoor.group.visible = false;
  silentLockedDoor.group.userData.isLocked = true;
  silentLockedDoor.group.userData.isOpen = false;
  silentLockedDoor.doorLeaf.userData.isLocked = true;
  silentLockedDoor.doorLeaf.userData.isOpen = false;
  bedroomGroup.add(silentLockedDoor.group);

  // --- 8. Bedroom Colliders ---
  const eastNorthWallCollider: AABB2D = {
    minX: ROOM_MAX_X,
    maxX: ROOM_MAX_X + 0.25,
    minZ: ROOM_MIN_Z - 0.2,
    maxZ: -20.87,
  };
  const colliders: AABB2D[] = [
    // Perimeter walls
    { minX: ROOM_MIN_X - 0.3, maxX: ROOM_MIN_X, minZ: ROOM_MIN_Z - 0.2, maxZ: ROOM_MAX_Z + 0.2 },
    { minX: ROOM_MIN_X - 0.2, maxX: ROOM_MAX_X + 0.2, minZ: ROOM_MIN_Z - 0.3, maxZ: ROOM_MIN_Z },
    { minX: ROOM_MIN_X - 0.2, maxX: ROOM_MAX_X + 0.2, minZ: ROOM_MAX_Z, maxZ: ROOM_MAX_Z + 0.3 },
    eastNorthWallCollider,
    { minX: ROOM_MAX_X, maxX: ROOM_MAX_X + 0.25, minZ: -19.83, maxZ: ROOM_MAX_Z + 0.2 },
    // Bed + Old Man silhouette footprint
    { minX: -4.92, maxX: -2.95, minZ: -24.62, maxZ: -22.38 },
    // Nightstand
    { minX: -3.02, maxX: -2.34, minZ: -24.52, maxZ: -23.86 },
    // Chess table & chairs
    { minX: -6.96, maxX: -5.88, minZ: -22.86, maxZ: -20.82 },
    // Act 4 visitor chairs (Mother & Officer) & player chair beside trapdoor
    { minX: -4.6, maxX: -4.12, minZ: -19.68, maxZ: -19.2 },
    { minX: -3.68, maxX: -3.2, minZ: -19.68, maxZ: -19.2 },
    { minX: -4.14, maxX: -3.66, minZ: -21.92, maxZ: -21.44 },
  ];

  // --- 9. Storm Animation & Lightning Timer State ---
  const stormAudio = new BedroomStormAudio(windowRainAudioAnchor);
  let nextLightningTimer = 3.2;
  let lightningPhase = 0; // >0 while a double-flicker flash is playing
  let lightningIntensity = 0;
  let lightningFlashScale = 1.0;
  let thunderPlayedForBolt = false;

  let isCandleLit = true;
  let doorLockedSilently = false;
  let externalDoorPivot: THREE.Object3D | null = null;
  let externalDoorClosedRotY = 0;

  const _doorBox = new THREE.Box3();
  const _doorSize = new THREE.Vector3();
  const _doorCenter = new THREE.Vector3();

  const findAndSyncExternalDoor = (): boolean => {
    const sceneRoot = bedroomGroup.parent ?? hallwayGroup.parent;
    if (!sceneRoot) return false;

    const candidates: THREE.Object3D[] = [];
    for (const topChild of sceneRoot.children) {
      if (
        topChild === bedroomGroup ||
        topChild === hallwayGroup ||
        topChild.name === 'post_bedroom_straight_hallway' ||
        !topChild.visible
      ) {
        continue;
      }
      topChild.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        _doorBox.setFromObject(obj);
        if (_doorBox.isEmpty()) return;
        _doorBox.getCenter(_doorCenter);
        _doorBox.getSize(_doorSize);
        const nearDoorway =
          Math.abs(_doorCenter.x - ROOM_MAX_X) < 1.25 &&
          Math.abs(_doorCenter.z - -20.35) < 1.25 &&
          _doorCenter.y > FLOOR_Y + 0.6 &&
          _doorCenter.y < FLOOR_Y + 2.1;
        const looksLikeDoorSlab =
          _doorSize.y >= 1.8 &&
          _doorSize.y <= 2.5 &&
          Math.max(_doorSize.x, _doorSize.z) >= 0.72 &&
          Math.min(_doorSize.x, _doorSize.z) <= 0.25;
        const hasDoorMeta =
          'isLocked' in obj.userData ||
          'locked' in obj.userData ||
          'isOpen' in obj.userData ||
          'doorId' in obj.userData ||
          obj.name.toLowerCase().includes('door');
        if (nearDoorway && (looksLikeDoorSlab || hasDoorMeta)) {
          candidates.push(obj);
        }
      });
    }

    let closedLeafPresent = false;
    for (const obj of candidates) {
      const targetPivot =
        obj.parent && obj.parent !== sceneRoot ? obj.parent : obj;
      const nodesToFlag = [obj, targetPivot];
      for (const n of nodesToFlag) {
        n.userData.isLocked = true;
        n.userData.locked = true;
        n.userData.isOpen = false;
        n.userData.open = false;
      }

      const ctrl = (obj.userData?.horrorDoor ??
        targetPivot.userData?.horrorDoor) as HorrorDoorController | undefined;
      if (ctrl) {
        ctrl.close(0.01);
        ctrl.update(1.0);
        targetPivot.updateMatrixWorld(true);
        externalDoorPivot = targetPivot;
        externalDoorClosedRotY = 0;
        closedLeafPresent = true;
        break;
      }

      _doorBox.setFromObject(obj);
      _doorBox.getCenter(_doorCenter);
      _doorBox.getSize(_doorSize);

      // Already closed in the East-wall YZ doorway plane
      if (
        _doorSize.z >= 0.68 &&
        _doorSize.x <= 0.26 &&
        Math.abs(_doorCenter.x - ROOM_MAX_X) < 0.22 &&
        Math.abs(_doorCenter.z - -20.35) < 0.35
      ) {
        externalDoorPivot = targetPivot;
        externalDoorClosedRotY = targetPivot.rotation.y;
        closedLeafPresent = true;
        break;
      }

      // If swung open, find the exact Y rotation that closes it onto (-1.05, -20.35)
      if (!externalDoorPivot && _doorSize.x > 0.45 && _doorSize.z < 0.4) {
        const origRotY = targetPivot.rotation.y;
        let bestRotY = origRotY;
        let bestDist = Infinity;
        for (const testRotY of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
          targetPivot.rotation.y = testRotY;
          targetPivot.updateMatrixWorld(true);
          _doorBox.setFromObject(obj);
          _doorBox.getCenter(_doorCenter);
          _doorBox.getSize(_doorSize);
          if (_doorSize.z >= 0.68 && _doorSize.x <= 0.26) {
            const dist = Math.hypot(_doorCenter.x - ROOM_MAX_X, _doorCenter.z - -20.35);
            if (dist < bestDist) {
              bestDist = dist;
              bestRotY = testRotY;
            }
          }
        }
        if (bestDist < 0.45) {
          targetPivot.rotation.y = bestRotY;
          targetPivot.updateMatrixWorld(true);
          externalDoorPivot = targetPivot;
          externalDoorClosedRotY = bestRotY;
          closedLeafPresent = true;
          break;
        } else {
          targetPivot.rotation.y = origRotY;
          targetPivot.updateMatrixWorld(true);
        }
      }
    }

    return closedLeafPresent;
  };

  const silentlyLockDoor = () => {
    if (!doorLockedSilently) {
      doorLockedSilently = true;
      // Seal doorway gap in-place on existing collider reference (silent, zero audio)
      eastNorthWallCollider.maxZ = -19.83;
      bedroomGroup.userData.doorLocked = true;
    }
    const closedExternalFound = findAndSyncExternalDoor();
    silentLockedDoor.group.visible = !closedExternalFound;
  };

  let isDisposed = false;
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    void document.fonts.ready.then(() => {
      if (!isDisposed) {
        redrawWallCouplet();
      }
    });
  }

  const revealWallCouplet = () => {
    wallCoupletMesh.visible = true;
  };

  const handleRevealCoupletEvent = () => {
    revealWallCouplet();
  };
  window.addEventListener('cheshm:revealBedroomWallCouplet', handleRevealCoupletEvent);

  const handleSilentDoorLockEvent = () => {
    silentlyLockDoor();
  };
  window.addEventListener('cheshm:silentlyLockOldManDoor', handleSilentDoorLockEvent);

  const vanishOldMan = () => {
    oldManFigure.visible = false;
  };

  const setBedNeatAndEmpty = () => {
    oldManFigure.visible = false;
    mattress.visible = false;
    revealWallCouplet();

    // 1. Align organic pillows & reveal full-body anatomical indentation + pulled-back blanket
    pillows.forEach((p, idx) => {
      p.position.set(idx === 0 ? -0.35 : 0.31, 0.648, -0.76);
      p.rotation.set(0, idx === 0 ? 0.03 : -0.015, 0);
    });
    quilt.scale.set(1, 1, 0.5);
    quilt.position.set(0, 0.535, 0.62);
    quilt.rotation.set(0, 0.02, 0);
    postPassingBedGroup.visible = true;

    // 2. Overturned empty medicine bottle & spilled pills on bedside table
    frontVial.group.position.set(-0.09, 0.724, 0.08);
    frontVial.group.rotation.set(0.14, 0.36, Math.PI / 2);
    frontVial.liquid.visible = false;
    frontVial.cork.visible = false;
    frontVial.glassMat.opacity = 0.42;
    spilledVialClues.visible = true;

    // 3. Newly extinguished candle with rising smoke wisp
    isCandleLit = false;
    candleFlame.visible = false;
    nightstandAccent.intensity = 0;
    candleSmokeGroup.visible = true;
  };

  let heartConditionMode = false;

  const setHeartConditionMode = (enabled: boolean) => {
    heartConditionMode = enabled;
    if (enabled) {
      lightningPhase = 0;
      lightningIntensity = 0;
      lightningFlashScale = 1.0;
      lightningLight.intensity = 0;
    }
  };

  const triggerLightningFlash = (intensity = 2.0) => {
    if (heartConditionMode) return;
    lightningPhase = 0.001;
    lightningIntensity = intensity;
    lightningFlashScale = Math.max(1.0, intensity);
    thunderPlayedForBolt = true;
    nextLightningTimer = 8.5 + Math.random() * 6.5;
    stormAudio.playThunder(1.0);
  };

  const isInsideBedroom = (x: number, z: number): boolean => {
    return x >= ROOM_MIN_X - 0.1 && x <= ROOM_MAX_X && z >= ROOM_MIN_Z - 0.1 && z <= ROOM_MAX_Z + 0.1;
  };

  const isOnRug = (_x: number, _z: number): boolean => {
    return false;
  };

  const setAudioEnvironment = (
    active: boolean,
    paused: boolean,
    ambienceVolume: number,
    sfxVolume: number,
    muted: boolean,
  ) => {
    stormAudio.setEnvironment(active, paused, ambienceVolume, sfxVolume, muted);
  };

  let activeRainCount = rainCount;
  let currentQuality: ResolvedGraphicsQuality = 'high';
  let currentProfile = GRAPHICS_TIER_PROFILES.high;

  const setGraphicsQuality = (quality: ResolvedGraphicsQuality) => {
    currentQuality = quality;
    currentProfile = GRAPHICS_TIER_PROFILES[quality];
    rainStreaks.visible = currentProfile.rainEnabled;
    activeRainCount = currentProfile.rainEnabled
      ? Math.max(1, Math.round(rainCount * currentProfile.rainDensity))
      : 0;
    rainGeom.setDrawRange(0, activeRainCount * 2);

    // Keep nightstandAccent.visible = true at all times so NUM_POINT_LIGHTS never changes mid-game
    nightstandAccent.visible = true;
    if (quality === 'potato' || quality === 'low' || !isCandleLit) {
      nightstandAccent.intensity = 0;
    } else {
      nightstandAccent.intensity = 0.22 * currentProfile.secondaryLightsScale;
    }
  };

  const update = (elapsed: number, dt: number) => {
    // 1 & 2. Scroll windowpane rain texture & animate exterior rain streaks (100% skipped on potato)
    if (currentProfile.rainEnabled && activeRainCount > 0) {
      rainTex.offset.y = (rainTex.offset.y + dt * 0.42) % 1;
      rainTex.offset.x = Math.sin(elapsed * 0.7) * 0.015;

      const posAttr = rainGeom.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < activeRainCount; i++) {
        const idx = i * 6;
        const speed = 7.4 + rainSeeds[i] * 3.8;
        arr[idx + 1] -= speed * dt;
        arr[idx + 2] -= 1.8 * dt;
        arr[idx + 4] = arr[idx + 1] - 0.34;
        arr[idx + 5] = arr[idx + 2] - 0.085;

        if (arr[idx + 1] < winBottomY - 0.4) {
          const resetY = winTopY + 0.65 + (i % 7) * 0.12;
          const resetZ = ((rainSeeds[i] * 97.3 + elapsed * 0.1) % 1 - 0.5) * (winW + 1.4);
          arr[idx + 1] = resetY;
          arr[idx + 2] = resetZ;
          arr[idx + 4] = resetY - 0.34;
          arr[idx + 5] = resetZ - 0.085;
        }
      }
      posAttr.needsUpdate = true;
    }

    // 3. Subtle wind draft sway on curtains & exterior tree
    curtainLeft.rotation.z = Math.sin(elapsed * 1.45) * 0.018;
    curtainRight.rotation.z = Math.sin(elapsed * 1.3 + 0.8) * 0.016;
    treeGroup.rotation.x = Math.sin(elapsed * 2.1) * 0.035 + Math.sin(elapsed * 4.7) * 0.014;

    // 4. Old Man character breathing/micro-animation + nightstand candle/smoke
    if (oldManFigure.visible) {
      seatedOldMan.update(dt);
    }

    if (isCandleLit) {
      const flicker = 0.92 + Math.sin(elapsed * 17.3) * 0.06 + Math.cos(elapsed * 29.1) * 0.04;
      candleFlame.scale.set(1, flicker, 1);
      candleFlame.rotation.z = Math.sin(elapsed * 11.4) * 0.08;
      nightstandAccent.intensity =
        currentQuality === 'potato' || currentQuality === 'low'
          ? 0
          : 0.22 * currentProfile.secondaryLightsScale * flicker;
    } else if (candleSmokeGroup.visible) {
      for (let i = 0; i < smokeWisps.length; i++) {
        const wisp = smokeWisps[i];
        const phase = ((elapsed * 0.32 + i * 0.25) % 1);
        wisp.position.y = 0.07 + phase * 0.18;
        wisp.position.x = Math.sin(elapsed * 1.8 + i * 1.4) * 0.012 * (0.4 + phase);
        wisp.rotation.z = Math.sin(elapsed * 1.3 + i) * 0.14;
      }
      smokeMat.opacity = 0.36 + Math.sin(elapsed * 2.4) * 0.06;
    }

    // 5. Periodic Lightning Flash & Synchronized Thunder (suppressed in Heart Condition Mode)
    if (heartConditionMode) {
      lightningPhase = 0;
      lightningIntensity = 0;
      lightningFlashScale = 1.0;
    } else if (lightningPhase > 0) {
      lightningPhase += dt;
      // Double-pulse natural lightning curve (~0.75s total)
      if (lightningPhase < 0.09) {
        lightningIntensity = lightningPhase / 0.09;
      } else if (lightningPhase < 0.2) {
        lightningIntensity = 0.22;
      } else if (lightningPhase < 0.32) {
        lightningIntensity = 0.92;
      } else if (lightningPhase < 0.78) {
        lightningIntensity = Math.max(0, 0.92 * (1 - (lightningPhase - 0.32) / 0.46));
      } else {
        lightningPhase = 0;
        lightningIntensity = 0;
        lightningFlashScale = 1.0;
      }

      if (!thunderPlayedForBolt && lightningPhase >= 0.18) {
        thunderPlayedForBolt = true;
        stormAudio.playThunder(0.85);
      }
    } else {
      nextLightningTimer -= dt;
      if (nextLightningTimer <= 0) {
        lightningPhase = 0.001;
        lightningFlashScale = 1.0;
        thunderPlayedForBolt = false;
        nextLightningTimer = 7.5 + Math.random() * 7.5;
      }
    }

    const boostedIntensity = lightningIntensity * lightningFlashScale;
    const skyIntensity = Math.min(1, boostedIntensity);
    lightningLight.intensity = boostedIntensity * 5.2;
    const skyR = THREE.MathUtils.lerp(0.035, 0.68, skyIntensity);
    const skyG = THREE.MathUtils.lerp(0.063, 0.79, skyIntensity);
    const skyB = THREE.MathUtils.lerp(0.106, 0.98, skyIntensity);
    stormSkyMat.color.setRGB(skyR, skyG, skyB);
    windowGlassMat.emissiveIntensity = 0.65 + boostedIntensity * 1.65;

    // 6. 16-plank parquet trapdoor opening/closing animation + Act 4 NPC idle (only when active)
    trapdoorController.update(dt);
    act4Interrogation.update(dt, elapsed);

    // Keep bedroom door silently closed & locked once chess puzzle has begun
    if (doorLockedSilently && externalDoorPivot) {
      externalDoorPivot.rotation.y = externalDoorClosedRotY;
      externalDoorPivot.userData.isLocked = true;
      externalDoorPivot.userData.locked = true;
      externalDoorPivot.userData.isOpen = false;
      externalDoorPivot.userData.open = false;
    }
  };

  const dispose = () => {
    isDisposed = true;
    window.removeEventListener('cheshm:revealBedroomWallCouplet', handleRevealCoupletEvent);
    window.removeEventListener('cheshm:silentlyLockOldManDoor', handleSilentDoorLockEvent);
    stormAudio.dispose();
    soundManager.detachFromObject(bedroomGroup);
    seatedOldMan.dispose();
    trapdoorController.dispose();
    act4Interrogation.dispose();
    silentLockedDoor.dispose();
    for (const g of ownedGeometries) g.dispose();
    for (const m of ownedMaterials) m.dispose();
    for (const t of ownedTextures) t.dispose();
  };

  return {
    bedroomGroup,
    bedGroup,
    chessAreaGroup,
    carvedFloorboards,
    trapdoorController,
    act4Interrogation,
    act4Seating,
    lights,
    interactables,
    colliders,
    isInsideBedroom,
    isOnRug,
    groundHeightAt: () => FLOOR_Y,
    vanishOldMan,
    setBedNeatAndEmpty,
    revealWallCouplet,
    silentlyLockDoor,
    isDoorLocked: () => doorLockedSilently,
    triggerLightningFlash,
    setAudioEnvironment,
    setHeartConditionMode,
    setGraphicsQuality,
    update,
    dispose,
  };
}
