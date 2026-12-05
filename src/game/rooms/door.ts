import * as THREE from 'three';
import { soundManager } from '../core/soundManager';

export const DOOR_OPEN_SOUND_URLS = ['/audio/door_open_1.mp3', '/audio/door_open_2.mp3'] as const;
export const DOOR_CLOSE_SOUND_URL = '/audio/door_close.mp3';

export interface HorrorDoorOptions {
  openAngle?: number;
  swingSign?: 1 | -1;
}

export interface HorrorDoorController {
  group: THREE.Group;
  doorLeaf: THREE.Group;
  frame: THREE.Group;
  open: (duration?: number) => void;
  close: (duration?: number) => void;
  toggle: (duration?: number) => void;
  isOpen: () => boolean;
  onPointerClick: (raycaster: THREE.Raycaster) => boolean;
  update: (dt: number) => void;
  dispose: () => void;
}

const h01 = (s: number) => {
  const x = Math.sin(s * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

function mergeBoxSpecs(
  specs: Array<[number, number, number, number, number, number]>,
  worldUVScale?: { w: number; h: number }
): THREE.BufferGeometry {
  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let vertOffset = 0;

  for (const [w, h, d, x, y, z] of specs) {
    const b = new THREE.BoxGeometry(w, h, d);
    const p = b.getAttribute('position');
    const n = b.getAttribute('normal');
    const u = b.getAttribute('uv');
    const bi = b.getIndex()!;

    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i) + x;
      const vy = p.getY(i) + y;
      const vz = p.getZ(i) + z;
      pos.push(vx, vy, vz);
      norm.push(n.getX(i), n.getY(i), n.getZ(i));
      if (worldUVScale) {
        uv.push(THREE.MathUtils.clamp(vx / worldUVScale.w, 0, 1), THREE.MathUtils.clamp(vy / worldUVScale.h, 0, 1));
      } else {
        uv.push(u.getX(i), u.getY(i));
      }
    }
    for (let i = 0; i < bi.count; i++) idx.push(bi.getX(i) + vertOffset);
    vertOffset += p.count;
    b.dispose();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

function makeTex(w: number, h: number, fn: (c: CanvasRenderingContext2D) => void, isColor = true) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  fn(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 2;
  return t;
}

function createDoorTextures() {
  const doorMap = makeTex(256, 512, (c) => {
    c.fillStyle = '#332b25'; c.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 95; i++) {
      const gx = h01(i * 3.1) * 256;
      c.strokeStyle = i % 3 === 0 ? 'rgba(14,10,8,0.45)' : 'rgba(92,78,64,0.16)';
      c.lineWidth = 1 + h01(i * 7.3) * 1.6;
      c.beginPath(); c.moveTo(gx, 0); c.bezierCurveTo(gx + 3, 170, gx - 3, 340, gx, 512); c.stroke();
    }

    const blob = (x: number, y: number, rx: number, ry: number, col: string) => {
      c.save(); c.translate(x, y); c.scale(1, ry / rx);
      const g = c.createRadialGradient(0, 0, 2, 0, 0, rx);
      g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, rx, 0, Math.PI * 2); c.fill(); c.restore();
    };
    blob(225, 260, 40, 56, 'rgba(10,8,6,0.58)');
    blob(128, 490, 130, 48, 'rgba(10,7,5,0.65)');

    const chip = (x: number, y: number, w: number, h: number, s: number) => {
      c.fillStyle = '#9b7b55';
      c.beginPath(); c.moveTo(x, y);
      for (let k = 1; k <= 5; k++) c.lineTo(x + (w * k) / 5, y + (h01(s + k) - 0.5) * h);
      c.lineTo(x + w, y + h); c.lineTo(x, y + h * 0.8); c.closePath(); c.fill();
    };
    chip(196, 215, 38, 78, 11);
    chip(14, 432, 92, 48, 23);
    chip(178, 448, 66, 58, 37);
    chip(110, 176, 82, 20, 49);

    c.strokeStyle = 'rgba(176,148,112,0.52)';
    for (let i = 0; i < 40; i++) {
      const sx = h01(i * 5.1) * 240, sy = 100 + h01(i * 8.7) * 390;
      c.lineWidth = 0.9;
      c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + 10 + h01(i * 4.3) * 28, sy + (h01(i * 6.1) - 0.5) * 7); c.stroke();
    }

    const rg = c.createLinearGradient(224, 260, 224, 380);
    rg.addColorStop(0, 'rgba(138,52,18,0.88)');
    rg.addColorStop(0.55, 'rgba(112,42,14,0.55)');
    rg.addColorStop(1, 'rgba(80,30,10,0)');
    c.fillStyle = rg; c.fillRect(214, 260, 22, 115);
    blob(224, 268, 14, 34, 'rgba(148,58,20,0.65)');
  });

  const doorBump = makeTex(256, 512, (c) => {
    c.fillStyle = '#868686'; c.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 80; i++) {
      const gx = h01(i * 3.1) * 256;
      c.strokeStyle = i % 2 === 0 ? '#525252' : '#b2b2b2'; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(gx, 0); c.lineTo(gx, 512); c.stroke();
    }
    c.strokeStyle = '#181818';
    for (let i = 0; i < 35; i++) {
      const sx = h01(i * 5.1) * 240, sy = 100 + h01(i * 8.7) * 390;
      c.lineWidth = 1.5; c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + 20, sy + (h01(i) - 0.5) * 5); c.stroke();
    }
  }, false);

  const frameMap = makeTex(128, 256, (c) => {
    c.fillStyle = '#625e56'; c.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 40; i++) {
      const gx = h01(i * 4.7) * 128;
      c.strokeStyle = i % 2 === 0 ? 'rgba(22,20,18,0.42)' : 'rgba(130,126,118,0.22)';
      c.lineWidth = 1.5; c.beginPath(); c.moveTo(gx, 0); c.lineTo(gx, 256); c.stroke();
    }
    for (let i = 0; i < 24; i++) {
      const x = h01(i * 9.1) * 128, y = h01(i * 3.7) * 256, r = 8 + h01(i * 6.3) * 18;
      const g = c.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, 'rgba(16,14,12,0.48)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });

  const rustMap = makeTex(64, 128, (c) => {
    c.fillStyle = '#25211f'; c.fillRect(0, 0, 64, 128);
    for (let i = 0; i < 25; i++) {
      const x = h01(i * 3.3) * 64, y = h01(i * 7.1) * 128, r = 4 + h01(i * 2.7) * 12;
      const g = c.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(132,54,22,0.68)' : 'rgba(65,58,52,0.35)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    c.fillStyle = '#070606';
    c.beginPath(); c.arc(32, 88, 4.5, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.moveTo(29, 89); c.lineTo(35, 89); c.lineTo(37, 103); c.lineTo(27, 103); c.closePath(); c.fill();
  });

  return { doorMap, doorBump, frameMap, rustMap };
}

export function createHorrorDoor(options: HorrorDoorOptions = {}): HorrorDoorController {
  const openAngle = options.openAngle ?? 1.52;
  const swingSign = options.swingSign ?? 1;

  const group = new THREE.Group();
  group.name = 'HorrorDoorRoot';

  const tx = createDoorTextures();
  const doorMat = new THREE.MeshStandardMaterial({
    map: tx.doorMap, bumpMap: tx.doorBump, bumpScale: 0.014, roughness: 0.86, metalness: 0.04,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    map: tx.frameMap, bumpMap: tx.doorBump, bumpScale: 0.01, roughness: 0.88,
  });
  const rustIronMat = new THREE.MeshStandardMaterial({
    map: tx.rustMap, roughness: 0.62, metalness: 0.72,
  });
  const leverMat = new THREE.MeshStandardMaterial({
    color: 0x262220, roughness: 0.52, metalness: 0.82,
  });

  // 1. SINGLE-DRAW-CALL FRAME (Strict non-overlapping corner joints — ZERO Z-fighting!)
  const frame = new THREE.Group();
  frame.name = 'HorrorDoorFrame';
  group.add(frame);

  const oW = 0.92, oH = 2.07, fD = 0.15, jW = 0.075;
  const stopH = oH - 0.018;
  const frameBoxes: Array<[number, number, number, number, number, number]> = [
    // Side jambs stop cleanly at y = oH; top header beam sits strictly ON TOP (oH .. oH + jW)
    [jW, oH, fD, -(oW + jW) / 2, oH / 2, 0],
    [jW, oH, fD, +(oW + jW) / 2, oH / 2, 0],
    [oW + jW * 2, jW, fD, 0, oH + jW / 2, 0],
    // Inner door-stops: sides stop cleanly below top stop strip
    [0.018, stopH, 0.022, -(oW / 2 - 0.009), stopH / 2, swingSign * 0.036],
    [0.018, stopH, 0.022, +(oW / 2 - 0.009), stopH / 2, swingSign * 0.036],
    [oW, 0.018, 0.022, 0, oH - 0.009, swingSign * 0.036],
  ];
  // Outer architrave moldings: side casings stop cleanly at y = oH + 0.015; top casing sits ON TOP
  const sideMoldH = oH + 0.015;
  [-1, 1].forEach((sz) => {
    const mz = sz * (fD / 2 + 0.012);
    frameBoxes.push(
      [0.095, sideMoldH, 0.024, -(oW / 2 + 0.055), sideMoldH / 2, mz],
      [0.095, sideMoldH, 0.024, +(oW / 2 + 0.055), sideMoldH / 2, mz],
      [oW + 0.21, 0.095, 0.024, 0, sideMoldH + 0.0475, mz]
    );
  });

  const frameMesh = new THREE.Mesh(mergeBoxSpecs(frameBoxes), frameMat);
  frameMesh.castShadow = true;
  frameMesh.receiveShadow = true;
  frame.add(frameMesh);

  // 2. SINGLE-DRAW-CALL 5-PANEL DOOR LEAF (Pivot strictly at x = -0.45m hinge edge)
  const W = 0.90, H = 2.05, D = 0.045, zMid = swingSign * (D / 2);
  const doorLeaf = new THREE.Group();
  doorLeaf.name = 'HorrorDoorLeafPivot';
  doorLeaf.position.set(-W / 2, 0, swingSign * -0.022);
  group.add(doorLeaf);

  const sW = 0.125;
  const leafBoxes: Array<[number, number, number, number, number, number]> = [
    [W - 0.006, H - 0.006, D * 0.56, W / 2, H / 2, zMid],
    [sW, H, D, sW / 2, H / 2, zMid],
    [sW, H, D, W - sW / 2, H / 2, zMid],
    [W - sW * 2, 0.13, D, W / 2, H - 0.065, zMid],
    [W - sW * 2, 0.13, D, W / 2, 1.24, zMid],
    [W - sW * 2, 0.13, D, W / 2, 0.88, zMid],
    [W - sW * 2, 0.20, D, W / 2, 0.10, zMid],
    [0.088, 0.615, D, W / 2, 1.6125, zMid],
    [0.088, 0.615, D, W / 2, 0.5075, zMid],
  ];

  // Non-overlapping panel trim frames
  const trimD = D * 0.78, t = 0.018;
  [
    [0.27, 1.61, 0.27, 0.61], [0.63, 1.61, 0.27, 0.61],
    [0.45, 1.06, 0.63, 0.22],
    [0.27, 0.51, 0.27, 0.61], [0.63, 0.51, 0.27, 0.61],
  ].forEach(([px, py, pw, ph]) => {
    leafBoxes.push(
      [pw, t, trimD, px, py + ph / 2, zMid],
      [pw, t, trimD, px, py - ph / 2, zMid],
      [t, ph - t, trimD, px - pw / 2 + t / 2, py, zMid],
      [t, ph - t, trimD, px + pw / 2 - t / 2, py, zMid]
    );
  });

  const doorWoodMesh = new THREE.Mesh(mergeBoxSpecs(leafBoxes, { w: W, h: H }), doorMat);
  doorWoodMesh.castShadow = true;
  doorWoodMesh.receiveShadow = true;
  doorWoodMesh.userData = { isHorrorDoor: true };
  doorLeaf.add(doorWoodMesh);

  // 3. SINGLE-DRAW-CALL STATIC RUSTED HARDWARE (Hinges + Backplates + Latch Bolt)
  const hwBoxes: Array<[number, number, number, number, number, number]> = [
    [0.022, 0.026, 0.012, W + 0.007, 1.02, zMid],
    [0.052, 0.22, 0.008, W - 0.068, 0.99, zMid + (D / 2 + 0.004)],
    [0.052, 0.22, 0.008, W - 0.068, 0.99, zMid - (D / 2 + 0.004)],
  ];
  [0.28, 1.02, 1.76].forEach((hy) => {
    hwBoxes.push(
      [0.022, 0.105, 0.022, 0, hy, swingSign * 0.004],
      [0.055, 0.095, 0.006, 0.028, hy, zMid + swingSign * (D / 2 + 0.002)]
    );
  });
  doorLeaf.add(new THREE.Mesh(mergeBoxSpecs(hwBoxes), rustIronMat));

  // 4. TWO LIGHTWEIGHT ANIMATED LEVER HANDLES
  const handlePivots: THREE.Group[] = [];
  [-1, 1].forEach((side) => {
    const faceZ = zMid + side * (D / 2 + 0.008);
    const hPivot = new THREE.Group();
    hPivot.position.set(W - 0.068, 1.045, faceZ);
    hPivot.rotation.z = 0.10;
    doorLeaf.add(hPivot);
    handlePivots.push(hPivot);

    const handleGeo = mergeBoxSpecs([
      [0.018, 0.018, 0.044, 0, 0, side * 0.022],
      [0.125, 0.017, 0.017, -0.056, 0, side * 0.044],
    ]);
    hPivot.add(new THREE.Mesh(handleGeo, leverMat));
  });

  // 5. SMOOTH DOOR SWING & LEVER DIP CONTROLLER
  let openState = false, animElapsed = 0, animDuration = 1.0;
  let startAngle = 0, targetAngle = 0, isAnimating = false;
  let pendingCloseLatchSound = false;

  function animateTo(shouldOpen: boolean, duration = 1.1) {
    if (openState === shouldOpen && !isAnimating) return;
    openState = shouldOpen;
    startAngle = doorLeaf.rotation.y;
    targetAngle = shouldOpen ? swingSign * openAngle : 0;
    animDuration = Math.max(0.01, duration);
    animElapsed = 0;
    isAnimating = true;

    // Silent snap resets (e.g. duration <= 0.05) never emit door audio
    if (duration <= 0.05) {
      pendingCloseLatchSound = false;
      return;
    }

    if (shouldOpen) {
      pendingCloseLatchSound = false;
      // Subtle 3D HRTF PositionalAudio on doorLeaf (~0.18-0.24, refDistance 1.0, maxDistance 7.0)
      soundManager.playDoorOpen(doorLeaf);
    } else if (duration > 0.22) {
      // Normal door closing: play /audio/door_close.mp3 (~0.22) as the door swings into latch
      // (Fast scripted slams <= 0.22s use dedicated door_slam_lock.mp3 without double-playback)
      pendingCloseLatchSound = true;
    } else {
      pendingCloseLatchSound = false;
    }
  }

  function update(dt: number) {
    if (!isAnimating) return;
    animElapsed = Math.min(animDuration, animElapsed + Math.min(dt, 0.08));
    const t = animElapsed / animDuration;
    const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    doorLeaf.rotation.y = startAngle + (targetAngle - startAngle) * ease;

    const dip = openState && t < 0.35 ? Math.sin((t / 0.35) * Math.PI) * 0.36 : 0;
    handlePivots.forEach((hp) => { hp.rotation.z = 0.10 + dip; });

    if (pendingCloseLatchSound && !openState && t >= 0.45) {
      pendingCloseLatchSound = false;
      soundManager.playDoorClose(doorLeaf);
    }

    if (t >= 1) {
      if (pendingCloseLatchSound && !openState) {
        pendingCloseLatchSound = false;
        soundManager.playDoorClose(doorLeaf);
      }
      doorLeaf.rotation.y = targetAngle;
      handlePivots.forEach((hp) => { hp.rotation.z = 0.10; });
      isAnimating = false;
    }
  }

  function onPointerClick(raycaster: THREE.Raycaster): boolean {
    if (!raycaster.intersectObject(doorWoodMesh, false).length) return false;
    animateTo(!openState, 1.15);
    return true;
  }

  function dispose() {
    soundManager.detachFromObject(group);
    group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
    [tx.doorMap, tx.doorBump, tx.frameMap, tx.rustMap].forEach((t) => t.dispose());
    [doorMat, frameMat, rustIronMat, leverMat].forEach((m) => m.dispose());
  }

  return {
    group, doorLeaf, frame,
    open: (d = 1.15) => animateTo(true, d),
    close: (d = 0.95) => animateTo(false, d),
    toggle: (d = 1.1) => animateTo(!openState, d),
    isOpen: () => openState,
    onPointerClick, update, dispose,
  };
}