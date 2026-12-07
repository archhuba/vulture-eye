import * as THREE from 'three';

export type OfficerState = 'idle' | 'walk' | 'sitting_down' | 'seated';
export interface OfficerOptions {
  initialState?: OfficerState;
  seatHeight?: number;
}
export interface OfficerJoints {
  hips: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  jawPivot: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  leftWrist: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  rightWrist: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  leftAnkle: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  rightAnkle: THREE.Group;
}
export interface OfficerController {
  group: THREE.Group;
  joints: OfficerJoints;
  setState: (state: OfficerState) => void;
  getState: () => OfficerState;
  setTalking: (active: boolean) => void;
  isTalking: () => boolean;
  update: (dt: number) => void;
  dispose: () => void;
}

interface Ring {
  c: [number, number, number];
  rx: number;
  rz: number;
  tx?: number;
  tz?: number;
  p?: (th: number) => number;
}

const h01 = (s: number) => {
  const x = Math.sin(s * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

function buildLoftGeo(rings: Ring[], segs: number, hUV = false): THREE.BufferGeometry {
  const pos: number[] = [], uvs: number[] = [], idx: number[] = [];
  const cols = segs + 1;
  let minY = Infinity, maxY = -Infinity;
  for (const r of rings) { minY = Math.min(minY, r.c[1]); maxY = Math.max(maxY, r.c[1]); }
  const spanY = Math.max(0.0001, maxY - minY);

  for (let r = 0; r < rings.length; r++) {
    const rg = rings[r], vr = rings.length > 1 ? r / (rings.length - 1) : 0;
    const cx = Math.cos(rg.tx ?? 0), sx = Math.sin(rg.tx ?? 0);
    const cz = Math.cos(rg.tz ?? 0), sz = Math.sin(rg.tz ?? 0);
    for (let s = 0; s < cols; s++) {
      const u = s / segs, th = (u - 0.5) * Math.PI * 2, m = rg.p ? rg.p(th) : 1;
      const lx = Math.sin(th) * rg.rx * m, lz = Math.cos(th) * rg.rz * m;
      const y1 = -lz * sx, z1 = lz * cx, wy = rg.c[1] + lx * sz + y1 * cz;
      pos.push(rg.c[0] + lx * cz - y1 * sz, wy, rg.c[2] + z1);
      uvs.push(u, hUV ? THREE.MathUtils.clamp((wy - minY) / spanY, 0, 1) : vr);
    }
  }
  const dy = rings[rings.length - 1].c[1] - rings[0].c[1];
  const dz = rings[rings.length - 1].c[2] - rings[0].c[2];
  const flip = Math.abs(dy) >= Math.abs(dz) ? dy < 0 : dz < 0;

  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * cols + s, b = a + 1, c = (r + 1) * cols + s, d = c + 1;
      if (flip) idx.push(a, d, b, a, c, d);
      else idx.push(a, b, d, a, d, c);
    }
  }
  const bot = pos.length / 3;
  pos.push(...rings[0].c); uvs.push(0.5, 0);
  for (let s = 0; s < segs; s++) idx.push(...(flip ? [bot, s, s + 1] : [bot, s + 1, s]));
  const top = pos.length / 3, ts = (rings.length - 1) * cols;
  pos.push(...rings[rings.length - 1].c); uvs.push(0.5, 1);
  for (let s = 0; s < segs; s++) idx.push(...(flip ? [top, ts + s + 1, ts + s] : [top, ts + s, ts + s + 1]));

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function loftMesh(rings: Ring[], segs: number, mat: THREE.Material, hUV = false, castShadow = true): THREE.Mesh {
  const m = new THREE.Mesh(buildLoftGeo(rings, segs, hUV), mat);
  m.castShadow = castShadow; m.receiveShadow = true;
  return m;
}

function skinnedChain(rings: Ring[], segs: number, mat: THREE.Material, j1Y: number, endY: number, socketTop = false) {
  const geo = buildLoftGeo(rings, segs, false);
  const pa = geo.getAttribute('position');
  const si: number[] = [], sw: number[] = [];

  for (let i = 0; i < pa.count; i++) {
    const y = pa.getY(i);
    if (socketTop && y > -0.04) {
      const t = THREE.MathUtils.clamp((0.03 - y) / 0.07, 0, 1);
      const w = t * t * (3 - 2 * t);
      si.push(0, 1, 0, 0); sw.push(1 - w, w, 0, 0);
    } else {
      const b0 = socketTop ? 1 : 0, b1 = socketTop ? 2 : 1;
      const t = THREE.MathUtils.clamp((j1Y + 0.068 - y) / 0.136, 0, 1);
      const w = t * t * (3 - 2 * t);
      si.push(b0, b1, 0, 0); sw.push(1 - w, w, 0, 0);
    }
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));

  const root = new THREE.Bone(), b1 = new THREE.Bone(), b2 = new THREE.Bone(), b3 = new THREE.Bone();
  const bones: THREE.Bone[] = socketTop ? [root, b1, b2, b3] : [root, b1, b2];
  if (socketTop) {
    b1.position.set(0, -0.015, 0); root.add(b1);
    b2.position.set(0, j1Y + 0.015, 0); b1.add(b2);
    b3.position.set(0, endY - j1Y, 0); b2.add(b3);
  } else {
    b1.position.set(0, j1Y, 0); root.add(b1);
    b2.position.set(0, endY - j1Y, 0); b1.add(b2);
  }

  const sm = new THREE.SkinnedMesh(geo, mat);
  sm.castShadow = true; sm.receiveShadow = true;
  sm.add(root);
  sm.updateMatrixWorld(true);
  sm.bind(new THREE.Skeleton(bones));
  return { sm, bA: socketTop ? b1 : root, bB: socketTop ? b2 : b1, bC: socketTop ? b3 : b2 };
}

function makeTex(w: number, h: number, fn: (c: CanvasRenderingContext2D) => void, col = true) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  fn(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = col ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

function createOfficerTextures() {
  const faceMap = makeTex(512, 512, (c) => {
    const gr = c.createLinearGradient(0, 20, 0, 512);
    gr.addColorStop(0, '#c6ab94'); gr.addColorStop(0.55, '#b89a82'); gr.addColorStop(1, '#927662');
    c.fillStyle = gr; c.fillRect(0, 0, 512, 512);

    const blob = (x: number, y: number, rx: number, ry: number, col: string) => {
      c.save(); c.translate(x, y); c.scale(1, ry / rx);
      const rg = c.createRadialGradient(0, 0, 2, 0, 0, rx);
      rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = rg; c.beginPath(); c.arc(0, 0, rx, 0, Math.PI * 2); c.fill(); c.restore();
    };

    blob(202, 274, 24, 32, 'rgba(58,38,32,0.34)');
    blob(310, 274, 24, 32, 'rgba(58,38,32,0.34)');
    c.strokeStyle = 'rgba(62,38,30,0.5)'; c.lineWidth = 2.2;
    c.beginPath(); c.moveTo(248, 160); c.lineTo(250, 186); c.moveTo(264, 160); c.lineTo(262, 186); c.stroke();

    [223, 289].forEach((cx) => {
      const cy = 198;
      blob(cx, cy + 7, 26, 18, 'rgba(34,20,22,0.68)');
      c.strokeStyle = 'rgba(48,26,24,0.72)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(cx - 16, cy + 9); c.quadraticCurveTo(cx, cy + 18, cx + 16, cy + 9); c.stroke();
      c.fillStyle = '#dad4cc';
      c.beginPath(); c.moveTo(cx - 13.5, cy); c.quadraticCurveTo(cx, cy - 8, cx + 13.5, cy); c.quadraticCurveTo(cx, cy + 7, cx - 13.5, cy); c.fill();
      c.fillStyle = '#4f5d5c'; c.beginPath(); c.arc(cx, cy, 5.2, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#0d0b0a'; c.beginPath(); c.arc(cx, cy, 2.4, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.arc(cx - 1.6, cy - 1.6, 1, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(25,14,12,0.9)'; c.lineWidth = 2.4;
      c.beginPath(); c.moveTo(cx - 14.5, cy); c.quadraticCurveTo(cx, cy - 8.5, cx + 14.5, cy); c.stroke();
    });

    c.strokeStyle = '#332d29'; c.lineWidth = 4.2;
    c.beginPath(); c.moveTo(200, 180); c.lineTo(242, 182); c.moveTo(312, 180); c.lineTo(270, 182); c.stroke();

    blob(256, 248, 11, 9, 'rgba(72,44,34,0.34)');
    c.fillStyle = 'rgba(38,20,16,0.75)';
    c.beginPath(); c.arc(249, 252, 2.8, 0, Math.PI * 2); c.arc(263, 252, 2.8, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(56,34,26,0.48)'; c.lineWidth = 2.2;
    c.beginPath(); c.moveTo(236, 244); c.quadraticCurveTo(222, 272, 224, 302);
    c.moveTo(276, 244); c.quadraticCurveTo(290, 272, 288, 302); c.stroke();

    blob(256, 330, 74, 58, 'rgba(38,34,32,0.36)');
    for (let i = 0; i < 2000; i++) {
      const sx = 178 + h01(i * 1.9) * 156, sy = 264 + h01(i * 3.7) * 124;
      const dx = (sx - 256) / 76, dy = (sy - 328) / 62;
      if (dx * dx + dy * dy > 1.0) continue;
      if (sy < 292 && Math.abs(sx - 256) > 26 && Math.abs(sx - 256) < 58) continue;
      c.fillStyle = i % 4 === 0 ? 'rgba(155,150,145,0.38)' : 'rgba(32,28,26,0.48)';
      c.fillRect(sx, sy, 1.8, 2.2);
    }

    c.fillStyle = '#704a46';
    c.beginPath(); c.moveTo(236, 298); c.quadraticCurveTo(256, 293, 276, 298);
    c.quadraticCurveTo(256, 306, 236, 298); c.fill();
    c.strokeStyle = 'rgba(35,18,16,0.8)'; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(237, 298); c.lineTo(275, 298); c.stroke();

    c.fillStyle = '#262321';
    c.fillRect(0, 0, 512, 130); c.fillRect(0, 120, 160, 175); c.fillRect(352, 120, 160, 175);
  });

  const paintGrime = (c: CanvasRenderingContext2D, w: number, h: number) => {
    c.fillStyle = '#262724'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      const gx = h01(i * 4.3) * w, gy = h01(i * 7.9) * h, r = 14 + h01(i * 2.1) * 42;
      const g = c.createRadialGradient(gx, gy, 2, gx, gy, r);
      g.addColorStop(0, i % 3 === 0 ? 'rgba(122,108,86,0.22)' : 'rgba(8,8,7,0.32)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(gx - r, gy - r, r * 2, r * 2);
    }
  };

  const shirtMap = makeTex(512, 512, (c) => {
    paintGrime(c, 512, 512);
    c.fillStyle = '#8b877e';
    c.beginPath(); c.moveTo(222, 0); c.lineTo(290, 0); c.lineTo(256, 118); c.closePath(); c.fill();
    c.strokeStyle = '#181917'; c.lineWidth = 6;
    c.beginPath(); c.moveTo(222, 0); c.lineTo(256, 118); c.lineTo(290, 0); c.stroke();
    c.fillStyle = '#1f201d'; c.fillRect(249, 118, 14, 394);
    [160, 235, 310, 385, 455].forEach((by) => {
      c.fillStyle = '#48453e'; c.beginPath(); c.arc(256, by, 4.5, 0, Math.PI * 2); c.fill();
    });
    [186, 274].forEach((px) => {
      c.strokeStyle = 'rgba(10,10,9,0.85)'; c.lineWidth = 3;
      c.strokeRect(px, 210, 52, 66);
      c.fillStyle = 'rgba(20,21,18,0.45)';
      c.beginPath(); c.moveTo(px, 210); c.lineTo(px + 52, 210); c.lineTo(px + 52, 232); c.lineTo(px + 26, 242); c.lineTo(px, 232); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#6c685e'; c.beginPath(); c.arc(px + 26, 234, 3.5, 0, Math.PI * 2); c.fill();
    });
    c.fillStyle = '#7c786e'; c.fillRect(194, 186, 36, 11);
    c.strokeStyle = '#1a1a18'; c.lineWidth = 1.5; c.strokeRect(194, 186, 36, 11);
  });

  const sleeveMap = makeTex(256, 256, (c) => paintGrime(c, 256, 256));
  const pantsMap = makeTex(512, 512, (c) => {
    paintGrime(c, 512, 512);
    const hl = c.createLinearGradient(140, 0, 372, 0);
    hl.addColorStop(0, 'rgba(0,0,0,0.45)'); hl.addColorStop(0.5, 'rgba(180,185,180,0.1)'); hl.addColorStop(1, 'rgba(0,0,0,0.45)');
    c.fillStyle = hl; c.fillRect(0, 0, 512, 512);
  });

  return { faceMap, shirtMap, sleeveMap, pantsMap };
}

function createShieldBadge(mat: THREE.Material, scale = 1): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.024 * scale);
  shape.lineTo(0.017 * scale, 0.017 * scale);
  shape.lineTo(0.015 * scale, -0.008 * scale);
  shape.quadraticCurveTo(0, -0.025 * scale, 0, -0.025 * scale);
  shape.quadraticCurveTo(-0.015 * scale, -0.008 * scale, -0.015 * scale, -0.008 * scale);
  shape.lineTo(-0.017 * scale, 0.017 * scale);
  shape.closePath();
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.005 * scale, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015 }), mat);
  m.castShadow = false;
  return m;
}

export function createOfficerCharacter(options: OfficerOptions = {}): OfficerController {
  const seatHeight = options.seatHeight ?? 0.48;
  let state: OfficerState = options.initialState ?? 'idle';
  let talking = false, sitTimer = 0, animT = 0;

  const group = new THREE.Group();
  group.name = 'OfficerCharacter';

  const tx = createOfficerTextures();
  const skinMat = new THREE.MeshStandardMaterial({ map: tx.faceMap, roughness: 0.72, metalness: 0.02 });
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x240c0c, roughness: 0.9 });
  const teethMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c5, roughness: 0.4 });
  const lipMat = new THREE.MeshStandardMaterial({ color: 0x6f4a45, roughness: 0.65 });
  const shirtMat = new THREE.MeshStandardMaterial({ map: tx.shirtMap, roughness: 0.88 });
  const sleeveMat = new THREE.MeshStandardMaterial({ map: tx.sleeveMap, roughness: 0.88 });
  const pantsMat = new THREE.MeshStandardMaterial({ map: tx.pantsMap, roughness: 0.88 });
  const handMat = new THREE.MeshStandardMaterial({ color: 0xb79982, roughness: 0.72 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x171412, roughness: 0.52, metalness: 0.12 });
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x0e0f11, roughness: 0.22, metalness: 0.25 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.85 });
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xc2beb2, metalness: 0.85, roughness: 0.26 });

  const hips = new THREE.Group();
  hips.position.set(0, 0.89, 0);
  group.add(hips);

  hips.add(loftMesh([
    { c: [0, -0.065, 0.004], rx: 0.155, rz: 0.106, p: (t) => 1 - Math.exp(-Math.pow(Math.sin(t), 2) * 12) * 0.1 },
    { c: [0, -0.012, 0.004], rx: 0.172, rz: 0.124 },
    { c: [0, 0.052, 0.002], rx: 0.168, rz: 0.122 },
  ], 18, pantsMat));

  // Tactical Leather Duty Belt + Silver Buckle + Pouches + Holster
  hips.add(loftMesh([
    { c: [0, 0.018, 0.003], rx: 0.176, rz: 0.129 },
    { c: [0, 0.058, 0.003], rx: 0.176, rz: 0.129 },
  ], 20, leatherMat, false, false));

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.044, 0.014), silverMat);
  buckle.position.set(0, 0.038, 0.132);
  hips.add(buckle);

  [0.088, 0.138].forEach((px) => {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.072, 0.034), leatherMat);
    pouch.position.set(px, 0.034, 0.116 - (px - 0.088) * 0.45);
    pouch.rotation.y = px * 3.5; pouch.castShadow = false;
    hips.add(pouch);
  });
  const holster = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.105, 0.052), leatherMat);
  holster.position.set(-0.175, 0.015, 0.04); holster.rotation.z = 0.12;
  hips.add(holster);

  const spine = new THREE.Group();
  spine.position.set(0, 0.045, 0);
  hips.add(spine);

  const chest = new THREE.Group();
  spine.add(chest);

  chest.add(loftMesh([
    { c: [0, -0.02, 0], rx: 0.168, rz: 0.122 },
    { c: [0, 0.10, 0.004], rx: 0.166, rz: 0.124 },
    { c: [0, 0.24, 0.008], rx: 0.184, rz: 0.136 },
    { c: [0, 0.36, 0.012], rx: 0.194, rz: 0.138, p: (t) => 1 + 0.08 * Math.abs(Math.sin(t)) },
    { c: [0, 0.44, 0.010], rx: 0.174, rz: 0.114 },
    { c: [0, 0.485, 0.008], rx: 0.112, rz: 0.084 },
    { c: [0, 0.505, 0.006], rx: 0.068, rz: 0.064 },
  ], 24, shirtMat, true));

  [-1, 1].forEach((s) => {
    chest.add(loftMesh([
      { c: [s * 0.048, 0.465, 0.122], rx: 0.016, rz: 0.008 },
      { c: [s * 0.068, 0.505, 0.098], rx: 0.024, rz: 0.014, tz: s * -0.38 },
    ], 8, sleeveMat, false, false));
  });
  const chestBadge = createShieldBadge(silverMat, 1.05);
  chestBadge.position.set(0.086, 0.355, 0.134); chestBadge.rotation.y = 0.25;
  chest.add(chestBadge);

  const neck = new THREE.Group();
  neck.position.set(0, 0.495, 0.008);
  chest.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 0.084, 0.008);
  neck.add(head);

  head.add(loftMesh([
    { c: [0, -0.098, -0.008], rx: 0.062, rz: 0.060 },
    { c: [0, -0.050, -0.004], rx: 0.054, rz: 0.055 },
    { c: [0, -0.012, 0.004], rx: 0.058, rz: 0.064 },
    { c: [0, 0.006, 0.015], rx: 0.064, rz: 0.078, p: (t) => 1 + Math.max(0, Math.cos(t)) * 0.16 },
    { c: [0, 0.040, 0.014], rx: 0.074, rz: 0.088 },
    { c: [0, 0.076, 0.013], rx: 0.079, rz: 0.093, p: (t) => 1 + Math.exp(-t * t * 18) * 0.24 },
    { c: [0, 0.112, 0.010], rx: 0.081, rz: 0.095, p: (t) => 1 + Math.exp(-t * t * 24) * 0.12 - Math.exp(-Math.pow(Math.abs(t) - 0.44, 2) * 18) * 0.10 },
    { c: [0, 0.146, 0.006], rx: 0.082, rz: 0.097 },
    { c: [0, 0.188, -0.004], rx: 0.074, rz: 0.089 },
    { c: [0, 0.220, -0.012], rx: 0.046, rz: 0.058 },
  ], 24, skinMat, true));

  [-1, 1].forEach((s) => {
    head.add(loftMesh([
      { c: [s * 0.081, 0.082, -0.008], rx: 0.009, rz: 0.014 },
      { c: [s * 0.087, 0.104, -0.010], rx: 0.011, rz: 0.016 },
      { c: [s * 0.080, 0.124, -0.008], rx: 0.008, rz: 0.012 },
    ], 8, skinMat, false, false));
  });

  // Visible Articulated Talking Mouth (positioned cleanly in front of skin at z = 0.1035)
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, 0.035, 0.1035);
  head.add(jawPivot);

  const mouthDisc = new THREE.Mesh(new THREE.CircleGeometry(0.018, 16), mouthMat);
  mouthDisc.scale.set(1.15, 0.04, 1);
  mouthDisc.visible = false;
  jawPivot.add(mouthDisc);

  const upperTeeth = new THREE.Mesh(new THREE.PlaneGeometry(0.022, 0.0045), teethMat);
  upperTeeth.position.set(0, 0.005, 0.0012);
  upperTeeth.visible = false;
  jawPivot.add(upperTeeth);

  const lowerLip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.0045, 0.005), lipMat);
  lowerLip.position.set(0, -0.002, 0.0015);
  lowerLip.visible = false;
  jawPivot.add(lowerLip);

  // Peaked Police Cap
  const capGroup = new THREE.Group();
  capGroup.position.set(0, 0.156, 0.002);
  capGroup.rotation.x = -0.08;
  head.add(capGroup);

  capGroup.add(loftMesh([
    { c: [0, 0.0, 0], rx: 0.086, rz: 0.102 },
    { c: [0, 0.032, 0.002], rx: 0.088, rz: 0.104 },
    { c: [0, 0.072, 0.012], rx: 0.114, rz: 0.122 },
    { c: [0, 0.095, 0.018], rx: 0.104, rz: 0.114 },
  ], 18, capMat));

  const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.098, 0.008, 18, 1, false, -Math.PI * 0.42, Math.PI * 0.84), visorMat);
  visor.position.set(0, 0.002, 0.045); visor.rotation.x = 0.26; visor.scale.set(1, 1, 1.18);
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.090, 0.0055, 6, 18, Math.PI), leatherMat);
  strap.rotation.x = Math.PI / 2; strap.position.set(0, 0.014, 0.014);
  const capBadge = createShieldBadge(silverMat, 0.92);
  capBadge.position.set(0, 0.056, 0.118); capBadge.rotation.x = -0.22;
  capGroup.add(visor, strap, capBadge);

  const buildArm = (s: -1 | 1) => {
    const holder = new THREE.Group();
    holder.position.set(s * 0.192, 0.425, 0.010);
    chest.add(holder);

    const arm = skinnedChain([
      { c: [s * -0.032, 0.028, -0.002], rx: 0.040, rz: 0.042 },
      { c: [s * -0.004, 0.008, 0], rx: 0.058, rz: 0.058 },
      { c: [0, -0.05, 0], rx: 0.056, rz: 0.056 },
      { c: [0, -0.15, 0], rx: 0.051, rz: 0.051 },
      { c: [0, -0.25, 0.002], rx: 0.047, rz: 0.048 },
      { c: [0, -0.37, 0], rx: 0.042, rz: 0.042 },
      { c: [0, -0.47, 0], rx: 0.037, rz: 0.036 },
    ], 16, sleeveMat, -0.25, -0.47, true);
    holder.add(arm.sm);

    arm.bC.add(loftMesh([
      { c: [0, 0.014, 0], rx: 0.028, rz: 0.021 },
      { c: [0, -0.048, 0.004], rx: 0.035, rz: 0.016 },
      { c: [0, -0.115, 0.018], rx: 0.029, rz: 0.011, tx: -0.4 },
    ], 14, handMat));
    return { sh: arm.bA, el: arm.bB, wr: arm.bC };
  };
  const lA = buildArm(-1), rA = buildArm(1);

  const thighP = (t: number) => (Math.cos(t) < 0 ? 1 + Math.cos(t) * 0.25 : 1);
  const buildLeg = (s: -1 | 1) => {
    const holder = new THREE.Group();
    holder.position.set(s * 0.098, -0.006, 0.008);
    hips.add(holder);

    const leg = skinnedChain([
      { c: [0, 0.03, 0], rx: 0.084, rz: 0.076, p: thighP },
      { c: [0, -0.19, 0], rx: 0.074, rz: 0.068, p: thighP },
      { c: [0, -0.39, 0.004], rx: 0.062, rz: 0.064 },
      { c: [0, -0.60, -0.003], rx: 0.056, rz: 0.059 },
      { c: [0, -0.812, 0.002], rx: 0.052, rz: 0.056 },
    ], 14, pantsMat, -0.39, -0.812, false);
    holder.add(leg.sm);

    leg.bC.add(loftMesh([
      { c: [0, -0.074, 0.052], rx: 0.047, rz: 0.118 },
      { c: [0, -0.046, 0.052], rx: 0.049, rz: 0.120 },
      { c: [0, 0.022, 0], rx: 0.042, rz: 0.048 },
    ], 14, leatherMat));
    return { hip: leg.bA, kn: leg.bB, an: leg.bC };
  };
  const lL = buildLeg(-1), rL = buildLeg(1);

  const joints: OfficerJoints = {
    hips, spine, chest, neck, head, jawPivot,
    leftShoulder: lA.sh, leftElbow: lA.el, leftWrist: lA.wr,
    rightShoulder: rA.sh, rightElbow: rA.el, rightWrist: rA.wr,
    leftHip: lL.hip, leftKnee: lL.kn, leftAnkle: lL.an,
    rightHip: rL.hip, rightKnee: rL.kn, rightAnkle: rL.an,
  };

  const damp = (a: number, b: number, k: number) => a + (b - a) * k;

  function setState(next: OfficerState) {
    if (next === 'sitting_down') sitTimer = 0;
    state = next;
  }

  function update(dt: number) {
    const safeDt = Math.min(dt, 0.08);
    animT += safeDt;
    const k = Math.min(1, safeDt * 8.5);
    const breath = Math.sin(animT * 1.65);

    let hy = 0.89, hz = 0, hx = 0, hRotY = 0;
    let spX = 0.03, chX = 0.02 + breath * 0.012;
    let hdX = -0.02, hdY = Math.sin(animT * 0.36) * 0.14, hdZ = Math.sin(animT * 0.52) * 0.025;
    let lHipX = -0.02, lKnX = 0.04, lAnX = -0.02;
    let rHipX = -0.02, rKnX = 0.04, rAnX = -0.02;
    let lShX = -0.05, lShZ = 0.08, lElX = -0.22;
    let rShX = -0.05, rShZ = -0.08, rElX = -0.22;

    if (state === 'idle') {
      hx = Math.sin(animT * 0.55) * 0.01;
    } else if (state === 'walk') {
      const ph = animT * 4.8, sw = Math.sin(ph);
      hy = 0.885 + Math.abs(Math.sin(ph)) * 0.024;
      spX = 0.06; hRotY = sw * 0.05; hdY = Math.sin(animT * 0.6) * 0.05;
      lHipX = sw * 0.40; rHipX = -sw * 0.40;
      lKnX = Math.max(0.05, -Math.cos(ph) * 0.62 + 0.16);
      rKnX = Math.max(0.05, Math.cos(ph) * 0.62 + 0.16);
      lAnX = -lHipX * 0.35; rAnX = -rHipX * 0.35;
      lShX = -sw * 0.30; rShX = sw * 0.30;
      lElX = -0.26 - Math.max(0, -sw) * 0.22;
      rElX = -0.26 - Math.max(0, sw) * 0.22;
    } else if (state === 'sitting_down') {
      sitTimer = Math.min(1, sitTimer + safeDt / 1.5);
      const e = sitTimer * sitTimer * (3 - 2 * sitTimer);
      const lean = Math.sin(sitTimer * Math.PI) * 0.24;
      hy = THREE.MathUtils.lerp(0.89, seatHeight + 0.068, e);
      hz = THREE.MathUtils.lerp(0, -0.03, e);
      spX = 0.08 + lean; chX = 0.05 + lean * 0.3;
      lHipX = rHipX = THREE.MathUtils.lerp(-0.03, -1.44, e);
      lKnX = rKnX = THREE.MathUtils.lerp(0.06, 1.44, e);
      lAnX = rAnX = 0;
      lShX = rShX = THREE.MathUtils.lerp(-0.05, -0.44, e);
      lElX = rElX = THREE.MathUtils.lerp(-0.22, -0.78, e);
      if (sitTimer >= 1) state = 'seated';
    } else if (state === 'seated') {
      hy = seatHeight + 0.068; hz = -0.03;
      spX = 0.09; chX = 0.06 + breath * 0.012;
      hdY = Math.sin(animT * 0.42) * 0.18;
      lHipX = rHipX = -1.44; lKnX = rKnX = 1.44; lAnX = rAnX = 0;
      lShX = -0.44; lElX = -0.76; lShZ = -0.04;
      rShX = -0.46; rElX = -0.82; rShZ = 0.04;
    }

    let openAmt = 0;
    if (talking) {
      const gate = Math.sin(animT * 2.1) > -0.3 ? 1 : 0;
      const syl = Math.max(0, Math.sin(animT * 12.8) * 0.55 + Math.sin(animT * 20.4) * 0.35 + Math.sin(animT * 6.8) * 0.3);
      openAmt = gate * Math.min(1, syl * 0.95);
      hdX += Math.sin(animT * 4.2) * 0.04;
      hdZ += Math.sin(animT * 2.8) * 0.028;
      if (state === 'idle') {
        spX += 0.024 + Math.sin(animT * 2.2) * 0.012;
        hdY = hdY * 0.35 + Math.sin(animT * 2.4) * 0.04;
        rShX -= 0.24 + Math.sin(animT * 3.6) * 0.08;
        rShZ -= 0.04;
        rElX -= 0.32 + Math.cos(animT * 4.4) * 0.12;
        lShX -= 0.07 + Math.sin(animT * 2.6) * 0.03;
        lElX -= 0.14 + Math.sin(animT * 3.1) * 0.05;
      } else if (state === 'seated') {
        rShX -= 0.22 + Math.sin(animT * 3.6) * 0.08;
        rElX -= 0.28 + Math.cos(animT * 4.4) * 0.12;
      }
    }

    const isOpen = openAmt > 0.04;
    mouthDisc.visible = isOpen;
    upperTeeth.visible = openAmt > 0.2;
    lowerLip.visible = isOpen;
    mouthDisc.scale.y = damp(mouthDisc.scale.y, 0.04 + openAmt * 0.72, Math.min(1, safeDt * 26));
    lowerLip.position.y = damp(lowerLip.position.y, -0.002 - openAmt * 0.013, Math.min(1, safeDt * 26));
    jawPivot.rotation.x = damp(jawPivot.rotation.x, openAmt * 0.16, Math.min(1, safeDt * 22));

    hips.position.set(damp(hips.position.x, hx, k), damp(hips.position.y, hy, k), damp(hips.position.z, hz, k));
    hips.rotation.y = damp(hips.rotation.y, hRotY, k);
    spine.rotation.x = damp(spine.rotation.x, spX, k);
    chest.rotation.x = damp(chest.rotation.x, chX, k);
    head.rotation.set(damp(head.rotation.x, hdX, k), damp(head.rotation.y, hdY, k), damp(head.rotation.z, hdZ, k));

    lL.hip.rotation.x = damp(lL.hip.rotation.x, lHipX, k);
    lL.kn.rotation.x = damp(lL.kn.rotation.x, lKnX, k);
    lL.an.rotation.x = damp(lL.an.rotation.x, lAnX, k);
    rL.hip.rotation.x = damp(rL.hip.rotation.x, rHipX, k);
    rL.kn.rotation.x = damp(rL.kn.rotation.x, rKnX, k);
    rL.an.rotation.x = damp(rL.an.rotation.x, rAnX, k);

    lA.sh.rotation.set(damp(lA.sh.rotation.x, lShX, k), 0, damp(lA.sh.rotation.z, lShZ, k));
    lA.el.rotation.x = damp(lA.el.rotation.x, lElX, k);
    rA.sh.rotation.set(damp(rA.sh.rotation.x, rShX, k), 0, damp(rA.sh.rotation.z, rShZ, k));
    rA.el.rotation.x = damp(rA.el.rotation.x, rElX, k);
  }

  function dispose() {
    group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
    [tx.faceMap, tx.shirtMap, tx.sleeveMap, tx.pantsMap].forEach((t) => t.dispose());
    [skinMat, mouthMat, teethMat, lipMat, shirtMat, sleeveMat, pantsMat, handMat, leatherMat, visorMat, capMat, silverMat].forEach((m) => m.dispose());
  }

  return {
    group, joints, setState,
    getState: () => state,
    setTalking: (active: boolean) => { talking = active; },
    isTalking: () => talking,
    update, dispose,
  };
}