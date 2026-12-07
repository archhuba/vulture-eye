import * as THREE from 'three';

export type OldManPose = 'seated' | 'standing' | 'tv_emerge';
export interface OldManOptions {
  pose?: OldManPose;
  seatHeight?: number;
}
export interface OldManController {
  group: THREE.Group;
  setPose: (pose: OldManPose) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

interface LoftRing {
  center: [number, number, number];
  rx: number;
  rz: number;
  tiltX?: number;
  tiltZ?: number;
  profile?: (theta: number) => number;
}

const hash01 = (s: number) => {
  const x = Math.sin(s * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

function buildLoftedGeo(rings: LoftRing[], segs: number, heightUV = false): THREE.BufferGeometry {
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  const cols = segs + 1;

  let minY = Infinity;
  let maxY = -Infinity;
  for (const r of rings) {
    if (r.center[1] < minY) minY = r.center[1];
    if (r.center[1] > maxY) maxY = r.center[1];
  }
  const spanY = Math.max(0.0001, maxY - minY);

  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    const vRing = rings.length > 1 ? r / (rings.length - 1) : 0;
    const cx = Math.cos(ring.tiltX ?? 0);
    const sx = Math.sin(ring.tiltX ?? 0);
    const cz = Math.cos(ring.tiltZ ?? 0);
    const sz = Math.sin(ring.tiltZ ?? 0);

    for (let s = 0; s < cols; s++) {
      const u = s / segs;
      const th = (u - 0.5) * Math.PI * 2;
      const m = ring.profile ? ring.profile(th) : 1;
      const lx = Math.sin(th) * ring.rx * m;
      const lz = Math.cos(th) * ring.rz * m;
      const y1 = -lz * sx;
      const z1 = lz * cx;
      const wy = ring.center[1] + lx * sz + y1 * cz;
      pos.push(ring.center[0] + lx * cz - y1 * sz, wy, ring.center[2] + z1);
      uvs.push(u, heightUV ? THREE.MathUtils.clamp((wy - minY) / spanY, 0, 1) : vRing);
    }
  }

  const dy = rings[rings.length - 1].center[1] - rings[0].center[1];
  const dz = rings[rings.length - 1].center[2] - rings[0].center[2];
  const flip = Math.abs(dy) >= Math.abs(dz) ? dy < 0 : dz < 0;

  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * cols + s;
      const b = a + 1;
      const c = (r + 1) * cols + s;
      const d = c + 1;
      if (flip) idx.push(a, d, b, a, c, d);
      else idx.push(a, b, d, a, d, c);
    }
  }

  const bot = pos.length / 3;
  pos.push(...rings[0].center);
  uvs.push(0.5, 0);
  for (let s = 0; s < segs; s++) idx.push(...(flip ? [bot, s, s + 1] : [bot, s + 1, s]));

  const top = pos.length / 3;
  const topStart = (rings.length - 1) * cols;
  pos.push(...rings[rings.length - 1].center);
  uvs.push(0.5, 1);
  for (let s = 0; s < segs; s++) idx.push(...(flip ? [top, topStart + s + 1, topStart + s] : [top, topStart + s, topStart + s + 1]));

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function loftMesh(rings: LoftRing[], segs: number, mat: THREE.Material, heightUV = false): THREE.Mesh {
  const m = new THREE.Mesh(buildLoftedGeo(rings, segs, heightUV), mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * 4-Bone Skinned Arm:
 * Bone 0 (clavicle socket welded into torso) -> Bone 1 (shoulder) -> Bone 2 (elbow) -> Bone 3 (wrist)
 */
function createSkinnedArmChain(rings: LoftRing[], segs: number, mat: THREE.Material) {
  const geo = buildLoftedGeo(rings, segs, false);
  const pa = geo.getAttribute('position');
  const si: number[] = [];
  const sw: number[] = [];

  for (let i = 0; i < pa.count; i++) {
    const y = pa.getY(i);
    if (y > -0.05) {
      // Blend from Bone 0 (torso socket) to Bone 1 (upper arm shoulder)
      const t = THREE.MathUtils.clamp((0.045 - y) / 0.095, 0, 1);
      const w1 = t * t * (3 - 2 * t);
      si.push(0, 1, 0, 0);
      sw.push(1 - w1, w1, 0, 0);
    } else if (y > -0.37) {
      // Blend from Bone 1 (upper arm) to Bone 2 (forearm at elbow y = -0.25)
      const t = THREE.MathUtils.clamp((-0.185 - y) / 0.13, 0, 1);
      const w2 = t * t * (3 - 2 * t);
      si.push(1, 2, 0, 0);
      sw.push(1 - w2, w2, 0, 0);
    } else {
      // Blend from Bone 2 (forearm) to Bone 3 (wrist joint at y = -0.47)
      const t = THREE.MathUtils.clamp((-0.42 - y) / 0.08, 0, 1);
      const w3 = t * t * (3 - 2 * t);
      si.push(2, 3, 0, 0);
      sw.push(1 - w3, w3, 0, 0);
    }
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));

  const socketBone = new THREE.Bone();
  const shoulderBone = new THREE.Bone();
  shoulderBone.position.set(0, -0.01, 0);
  socketBone.add(shoulderBone);

  const elbowBone = new THREE.Bone();
  elbowBone.position.set(0, -0.24, 0);
  shoulderBone.add(elbowBone);

  const wristBone = new THREE.Bone();
  wristBone.position.set(0, -0.22, 0);
  elbowBone.add(wristBone);

  const skinnedMesh = new THREE.SkinnedMesh(geo, mat);
  skinnedMesh.castShadow = true;
  skinnedMesh.receiveShadow = true;
  skinnedMesh.add(socketBone);
  skinnedMesh.updateMatrixWorld(true);
  skinnedMesh.bind(new THREE.Skeleton([socketBone, shoulderBone, elbowBone, wristBone]));
  return { socketBone, shoulderBone, elbowBone, wristBone, skinnedMesh };
}

function skinnedLegLimb(rings: LoftRing[], segs: number, mat: THREE.Material, jointY: number, blend: number, endY: number) {
  const geo = buildLoftedGeo(rings, segs, false);
  const pa = geo.getAttribute('position');
  const si: number[] = [];
  const sw: number[] = [];
  for (let i = 0; i < pa.count; i++) {
    const t = THREE.MathUtils.clamp((jointY + blend - pa.getY(i)) / (blend * 2), 0, 1);
    const w1 = t * t * (3 - 2 * t);
    si.push(0, 1, 0, 0);
    sw.push(1 - w1, w1, 0, 0);
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));

  const rootBone = new THREE.Bone();
  const midBone = new THREE.Bone();
  midBone.position.set(0, jointY, 0);
  rootBone.add(midBone);
  const endBone = new THREE.Bone();
  endBone.position.set(0, endY - jointY, 0);
  midBone.add(endBone);

  const skinnedMesh = new THREE.SkinnedMesh(geo, mat);
  skinnedMesh.castShadow = true;
  skinnedMesh.receiveShadow = true;
  skinnedMesh.add(rootBone);
  skinnedMesh.updateMatrixWorld(true);
  skinnedMesh.bind(new THREE.Skeleton([rootBone, midBone, endBone]));
  return { rootBone, midBone, endBone, skinnedMesh };
}

function createCryOfFearHand(side: -1 | 1, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const groove = (th: number, d: number) => 1 + Math.cos(Math.sin(th) * Math.PI * 3.5) * d;
  g.add(
    loftMesh([
      { center: [0, 0.022, 0], rx: 0.029, rz: 0.023 }, // Deep wrist joint socket
      { center: [0, 0.002, 0], rx: 0.029, rz: 0.021 },
      { center: [0, -0.012, 0], rx: 0.029, rz: 0.020 },
      { center: [side * -0.003, -0.034, 0.003], rx: 0.036, rz: 0.017, profile: (t) => 1 + (Math.sin(t) * -side > 0.3 ? 0.16 : 0) },
      { center: [0, -0.056, 0.005], rx: 0.037, rz: 0.015 },
      { center: [0, -0.076, 0.006], rx: 0.036, rz: 0.014, profile: (t) => groove(t, 0.04) },
      { center: [0, -0.100, 0.012], rx: 0.034, rz: 0.012, tiltX: -0.25, profile: (t) => groove(t, 0.07) },
      { center: [0, -0.120, 0.022], rx: 0.031, rz: 0.010, tiltX: -0.45, profile: (t) => groove(t, 0.08) },
      { center: [side * -0.003, -0.134, 0.033], rx: 0.024, rz: 0.008, tiltX: -0.58, profile: (t) => groove(t, 0.06) },
    ], 20, mat),
    loftMesh([
      { center: [side * -0.020, -0.026, 0.007], rx: 0.014, rz: 0.013 },
      { center: [side * -0.034, -0.048, 0.015], rx: 0.011, rz: 0.010, tiltZ: side * 0.35 },
      { center: [side * -0.038, -0.070, 0.022], rx: 0.009, rz: 0.0085, tiltZ: side * 0.2 },
      { center: [side * -0.035, -0.085, 0.026], rx: 0.0065, rz: 0.006 },
    ], 10, mat)
  );
  return g;
}

/**
 * Vintage Gold Wristwatch attached to the left wrist joint
 */
function createGoldWatch(): THREE.Group {
  const watchGroup = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.88, roughness: 0.22 });
  const strapMat = new THREE.MeshStandardMaterial({ color: 0x261710, roughness: 0.72 });

  const dialTex = makeTex(128, 128, (c) => {
    c.fillStyle = '#f3ead8';
    c.beginPath(); c.arc(64, 64, 60, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#3a2e21';
    c.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      c.beginPath();
      c.moveTo(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46);
      c.lineTo(64 + Math.cos(a) * 55, 64 + Math.sin(a) * 55);
      c.stroke();
    }
    // Watch hands stuck near 3:40
    c.lineWidth = 4;
    c.beginPath(); c.moveTo(64, 64); c.lineTo(92, 74); c.stroke();
    c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(64, 64); c.lineTo(30, 86); c.stroke();
  });
  const dialMat = new THREE.MeshStandardMaterial({ map: dialTex, roughness: 0.3 });

  // Leather wrist band
  const strap = loftMesh([
    { center: [0, -0.009, 0], rx: 0.032, rz: 0.025 },
    { center: [0, 0.009, 0], rx: 0.032, rz: 0.025 },
  ], 16, strapMat);
  watchGroup.add(strap);

  // Gold bezel case on outer/back side of wrist
  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.007, 18), goldMat);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.set(0, 0, -0.024);
  watchGroup.add(bezel);

  // Dial face
  const dial = new THREE.Mesh(new THREE.CircleGeometry(0.0125, 18), dialMat);
  dial.rotation.y = Math.PI;
  dial.position.set(0, 0, -0.0278);
  watchGroup.add(dial);

  // Gold winding crown & lugs
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.004, 8), goldMat);
  crown.rotation.z = Math.PI / 2;
  crown.position.set(0.016, 0, -0.024);
  watchGroup.add(crown);

  return watchGroup;
}

/**
 * Vintage Wire-Rim Glasses resting on his nose bridge & ears
 */
function createSpectacles(): THREE.Group {
  const glasses = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x8c7148, metalness: 0.82, roughness: 0.32 });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: 0xdcebf7,
    transparent: true,
    opacity: 0.16,
    roughness: 0.1,
    metalness: 0.1,
  });

  [-1, 1].forEach((s) => {
    const cx = s * 0.032;
    const cy = 0.114;
    const cz = 0.092;

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.020, 0.0018, 8, 22), frameMat);
    rim.position.set(cx, cy, cz);
    rim.scale.set(1.12, 0.92, 1);
    glasses.add(rim);

    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.019, 20), lensMat);
    lens.position.set(cx, cy, cz + 0.0005);
    lens.scale.set(1.12, 0.92, 1);
    glasses.add(lens);

    // Temple arms extending back to ears
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.0022, 0.0028, 0.098), frameMat);
    arm.position.set(s * 0.056, cy, cz - 0.048);
    arm.rotation.y = s * -0.14;
    glasses.add(arm);
  });

  // Curved nose bridge
  const bridge = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0016, 6, 12, Math.PI), frameMat);
  bridge.position.set(0, 0.116, 0.094);
  glasses.add(bridge);

  return glasses;
}

function makeTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, color = true): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

function createHeadTextures() {
  const map = makeTex(512, 512, (c) => {
    const gr = c.createLinearGradient(0, 30, 0, 512);
    gr.addColorStop(0, '#c99f7d'); gr.addColorStop(0.45, '#b98b68'); gr.addColorStop(0.8, '#9d7050'); gr.addColorStop(1, '#755038');
    c.fillStyle = gr;
    c.fillRect(0, 0, 512, 512);

    const blob = (x: number, y: number, rx: number, ry: number, col: string) => {
      c.save(); c.translate(x, y); c.scale(1, ry / rx);
      const rg = c.createRadialGradient(0, 0, 2, 0, 0, rx);
      rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = rg; c.beginPath(); c.arc(0, 0, rx, 0, Math.PI * 2); c.fill(); c.restore();
    };

    blob(256, 105, 62, 36, 'rgba(236,204,172,0.3)');
    c.strokeStyle = 'rgba(68,34,18,0.72)';
    c.lineWidth = 2.8;
    [96, 110, 124, 138].forEach((fy, i) => {
      c.beginPath(); c.moveTo(190 + i * 3, fy); c.bezierCurveTo(228, fy - 5, 284, fy - 5, 322 - i * 3, fy); c.stroke();
    });
    c.beginPath(); c.moveTo(247, 142); c.lineTo(249, 174); c.moveTo(265, 142); c.lineTo(263, 174); c.stroke();

    // LEFT EYE (cx=222): Normal weary dark-brown human eye
    // RIGHT EYE (cx=290): Spooky, cold, unblinking pale milky-blue VULTURE EYE
    [222, 290].forEach((cx) => {
      const isVulture = cx === 290;
      const cy = 184;
      blob(cx, cy + 4, 28, 23, isVulture ? 'rgba(24,18,28,0.85)' : 'rgba(34,16,10,0.78)');

      c.strokeStyle = 'rgba(52,24,14,0.82)';
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(cx - 17, cy + 8); c.quadraticCurveTo(cx, cy + 19, cx + 17, cy + 8);
      c.moveTo(cx - 19, cy + 15); c.quadraticCurveTo(cx, cy + 27, cx + 19, cy + 15);
      c.stroke();

      // Widened unblinking aperture for Vulture Eye
      const openTop = isVulture ? 12.5 : 9.5;
      const openBot = isVulture ? 11.0 : 8.5;
      c.fillStyle = isVulture ? '#c7d5e0' : '#d8d0c5';
      c.beginPath();
      c.moveTo(cx - 15, cy);
      c.quadraticCurveTo(cx, cy - openTop, cx + 15, cy);
      c.quadraticCurveTo(cx, cy + openBot, cx - 15, cy);
      c.fill();

      if (isVulture) {
        // Faint cold bloodshot/blue capillaries around Vulture sclera
        c.strokeStyle = 'rgba(115, 45, 55, 0.45)';
        c.lineWidth = 1;
        c.beginPath(); c.moveTo(cx - 13, cy + 1); c.lineTo(cx - 7, cy); c.moveTo(cx + 13, cy - 1); c.lineTo(cx + 7, cy); c.stroke();

        // Chilling pale ice-blue iris + cloudy milky cataract veil
        const vGrad = c.createRadialGradient(cx, cy, 1, cx, cy, 7.2);
        vGrad.addColorStop(0, '#eef7ff');
        vGrad.addColorStop(0.55, '#9ec7e6');
        vGrad.addColorStop(0.88, '#5a82a3');
        vGrad.addColorStop(1, '#24384a');
        c.fillStyle = vGrad;
        c.beginPath(); c.arc(cx, cy, 7.2, 0, Math.PI * 2); c.fill();

        // Pinpoint dead constricted pupil + milky cataract haze over it
        c.fillStyle = '#182430';
        c.beginPath(); c.arc(cx, cy, 1.5, 0, Math.PI * 2); c.fill();
        c.fillStyle = 'rgba(225, 242, 255, 0.52)';
        c.beginPath(); c.arc(cx - 0.8, cy - 0.6, 5.4, 0, Math.PI * 2); c.fill();
      } else {
        // Normal warm dark-brown human eye
        c.fillStyle = '#473325';
        c.beginPath(); c.arc(cx, cy, 5.6, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#0c0a09';
        c.beginPath(); c.arc(cx, cy, 2.7, 0, Math.PI * 2); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.85)';
        c.beginPath(); c.arc(cx - 1.8, cy - 1.8, 1.1, 0, Math.PI * 2); c.fill();
      }

      c.strokeStyle = 'rgba(28,12,8,0.92)';
      c.lineWidth = 2.5;
      c.beginPath(); c.moveTo(cx - 15.5, cy); c.quadraticCurveTo(cx, cy - (openTop + 0.5), cx + 15.5, cy); c.stroke();
    });

    [[200, 166, 242, 162], [312, 166, 270, 162]].forEach(([x1, y1, x2, y2]) => {
      for (let i = 0; i < 28; i++) {
        const t = i / 27;
        c.strokeStyle = i % 2 === 0 ? '#d8d3ca' : '#7e7870';
        c.lineWidth = 2.2;
        c.beginPath(); c.moveTo(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t + 3); c.lineTo(x1 + (x2 - x1) * t + (x2 > x1 ? 5 : -5), y1 + (y2 - y1) * t - 4); c.stroke();
      }
    });

    blob(256, 218, 8, 26, 'rgba(238,204,174,0.28)');
    blob(256, 246, 14, 10, 'rgba(70,36,22,0.45)');
    c.fillStyle = 'rgba(32,14,10,0.85)';
    c.beginPath(); c.arc(249, 249, 3.4, 0, Math.PI * 2); c.arc(263, 249, 3.4, 0, Math.PI * 2); c.fill();

    c.strokeStyle = 'rgba(52,24,14,0.85)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(237, 236); c.quadraticCurveTo(212, 268, 214, 304);
    c.moveTo(275, 236); c.quadraticCurveTo(300, 268, 298, 304);
    c.stroke();

    c.save();
    c.beginPath();
    c.moveTo(164, 195); c.quadraticCurveTo(162, 295, 192, 365); c.quadraticCurveTo(256, 418, 320, 365);
    c.quadraticCurveTo(350, 295, 348, 195); c.lineTo(324, 195);
    c.quadraticCurveTo(318, 268, 294, 286); c.quadraticCurveTo(282, 254, 256, 254);
    c.quadraticCurveTo(230, 254, 218, 286); c.quadraticCurveTo(194, 268, 188, 195);
    c.closePath();
    c.clip();

    const bg = c.createRadialGradient(256, 330, 12, 256, 340, 115);
    bg.addColorStop(0, '#dbd6ce'); bg.addColorStop(0.5, '#b8b2a8'); bg.addColorStop(0.8, '#7e7870'); bg.addColorStop(1, '#4c4742');
    c.fillStyle = bg;
    c.fillRect(155, 190, 205, 230);

    for (let i = 0; i < 2400; i++) {
      const hx = 162 + hash01(i * 1.73) * 188;
      const hy = 195 + hash01(i * 2.91) * 210;
      const sh = hash01(i * 5.37);
      c.strokeStyle = sh > 0.55 ? 'rgba(244,240,234,0.92)' : sh > 0.22 ? 'rgba(195,189,180,0.85)' : 'rgba(92,86,80,0.82)';
      c.lineWidth = 1.4 + (i % 2) * 0.5;
      c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + ((hx - 256) / 85) * 4.5, hy + 7 + hash01(i * 4.1) * 9); c.stroke();
    }
    c.restore();

    blob(256, 282, 38, 18, 'rgba(215,210,202,0.92)');
    for (let i = 0; i < 200; i++) {
      const t = (i / 199) * 2 - 1;
      const jit = (hash01(i * 6.1) - 0.5) * 5;
      const mx = 256 + t * 34 + jit * 0.4;
      const my = 258 + Math.abs(t) * 12 + jit;
      c.strokeStyle = i % 3 === 0 ? '#f0ece4' : i % 3 === 1 ? '#c8c2b8' : '#7d776f';
      c.lineWidth = 1.8;
      c.beginPath(); c.moveTo(mx, my); c.lineTo(mx + t * 6, my + 16); c.stroke();
    }
    c.fillStyle = '#1f0e0b';
    c.beginPath(); c.ellipse(256, 304, 16, 4.8, 0, 0, Math.PI * 2); c.fill();

    for (let i = 0; i < 300; i++) {
      const t = (hash01(i * 9.7) - 0.5) * 2;
      const cx = 256 + t * 34;
      const cy = 312 + hash01(i * 10.3) * 52;
      c.strokeStyle = i % 2 === 0 ? 'rgba(246,243,236,0.94)' : 'rgba(198,192,184,0.85)';
      c.lineWidth = 1.7;
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + t * 4, cy + 10); c.stroke();
    }

    for (let i = 0; i < 700; i++) {
      const ux = hash01(i * 12.1) * 512;
      const dc = Math.abs(ux - 256);
      if (dc < 76 && hash01(i * 14.3) > 0.16) continue;
      const ys = dc < 76 ? 36 + hash01(i * 15.7) * 24 : 45 + hash01(i * 17.9) * 135;
      c.strokeStyle = i % 2 === 0 ? 'rgba(226,222,214,0.84)' : 'rgba(128,123,116,0.78)';
      c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(ux, ys); c.lineTo(ux + (ux < 256 ? -18 : 18), ys + 36 + hash01(i * 19.1) * 48); c.stroke();
    }
  });

  const bumpMap = makeTex(512, 512, (c) => {
    c.fillStyle = '#808080';
    c.fillRect(0, 0, 512, 512);
    c.strokeStyle = '#2a2a2a';
    c.lineWidth = 3;
    [96, 110, 124, 138].forEach((fy) => { c.beginPath(); c.moveTo(190, fy); c.lineTo(322, fy); c.stroke(); });
    for (let i = 0; i < 1400; i++) {
      const bx = 175 + hash01(i * 1.73) * 162;
      const by = 258 + hash01(i * 2.91) * 135;
      c.strokeStyle = i % 2 === 0 ? '#d8d8d8' : '#484848';
      c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(bx, by); c.lineTo(bx, by + 8); c.stroke();
    }
  }, false);

  return { map, bumpMap };
}

function createOutfitTextures() {
  const torsoMap = makeTex(512, 512, (c) => {
    c.fillStyle = '#2b241e'; c.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 6) {
      c.fillStyle = x % 12 === 0 ? 'rgba(255,240,220,0.06)' : 'rgba(0,0,0,0.25)';
      c.fillRect(x, 0, 3, 512);
    }
    const sg = c.createLinearGradient(204, 0, 308, 0);
    sg.addColorStop(0, '#584d40'); sg.addColorStop(0.5, '#786b5a'); sg.addColorStop(1, '#564b3e');
    c.fillStyle = sg; c.fillRect(204, 0, 104, 512);
    c.fillStyle = '#6b5e4e'; c.fillRect(250, 45, 12, 467);
    [135, 220, 305, 390].forEach((by) => {
      c.fillStyle = '#b9ad99'; c.beginPath(); c.arc(256, by, 4.2, 0, Math.PI * 2); c.fill();
    });
    c.strokeStyle = 'rgba(38,31,24,0.65)'; c.lineWidth = 2; c.strokeRect(268, 175, 28, 44);
    c.fillStyle = '#201a15'; c.fillRect(190, 0, 16, 512); c.fillRect(306, 0, 16, 512);
  });

  const knitBump = makeTex(256, 256, (c) => {
    c.fillStyle = '#808080'; c.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 6) {
      c.fillStyle = x % 12 === 0 ? '#b2b2b2' : '#4e4e4e'; c.fillRect(x, 0, 3, 256);
    }
  }, false);

  const sleeveMap = makeTex(256, 256, (c) => {
    c.fillStyle = '#2b241e'; c.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 6) {
      c.fillStyle = x % 12 === 0 ? 'rgba(255,240,220,0.06)' : 'rgba(0,0,0,0.24)'; c.fillRect(x, 0, 3, 256);
    }
    c.strokeStyle = 'rgba(10,8,6,0.55)'; c.lineWidth = 4;
    [118, 132, 146].forEach((y) => { c.beginPath(); c.moveTo(20, y); c.quadraticCurveTo(128, y + 10, 236, y); c.stroke(); });
  });

  const slacksMap = makeTex(512, 512, (c) => {
    c.fillStyle = '#1d1d20'; c.fillRect(0, 0, 512, 512);
    const hl = c.createLinearGradient(140, 0, 372, 0);
    hl.addColorStop(0, 'rgba(0,0,0,0.45)'); hl.addColorStop(0.5, 'rgba(205,210,220,0.14)'); hl.addColorStop(1, 'rgba(0,0,0,0.45)');
    c.fillStyle = hl; c.fillRect(0, 0, 512, 512);
    c.strokeStyle = 'rgba(6,6,8,0.65)'; c.lineWidth = 5;
    [55, 82, 225, 248, 270, 445, 470].forEach((y, i) => {
      c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(170, y + (i % 2 === 0 ? 14 : -10), 340, y + 8, 512, y); c.stroke();
    });
  });

  const handMap = makeTex(256, 256, (c) => {
    const gr = c.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#b58969'); gr.addColorStop(1, '#94684b');
    c.fillStyle = gr; c.fillRect(0, 0, 256, 256);
    c.strokeStyle = 'rgba(42,22,14,0.68)'; c.lineWidth = 3.5;
    [92, 116, 140, 164].forEach((fx) => { c.beginPath(); c.moveTo(fx, 140); c.lineTo(fx, 256); c.stroke(); });
  });

  const shoeMap = makeTex(256, 256, (c) => {
    c.fillStyle = '#181412'; c.fillRect(0, 0, 256, 256);
    c.fillStyle = '#2d2622'; c.fillRect(0, 220, 256, 36);
  });

  return { torsoMap, knitBump, sleeveMap, slacksMap, handMap, shoeMap };
}

export function createOldManCharacter(options: OldManOptions = {}): OldManController {
  const seatHeight = options.seatHeight ?? 0.48;
  let currentPose: OldManPose = options.pose ?? 'seated';

  const group = new THREE.Group();
  group.name = 'OldManCharacter';

  const headTex = createHeadTextures();
  const outfit = createOutfitTextures();

  const skinMat = new THREE.MeshStandardMaterial({ map: headTex.map, bumpMap: headTex.bumpMap, bumpScale: 0.005, roughness: 0.76, metalness: 0.02 });
  const torsoMat = new THREE.MeshStandardMaterial({ map: outfit.torsoMap, bumpMap: outfit.knitBump, bumpScale: 0.006, roughness: 0.9 });
  const sleeveMat = new THREE.MeshStandardMaterial({ map: outfit.sleeveMap, bumpMap: outfit.knitBump, bumpScale: 0.006, roughness: 0.9 });
  const collarMat = new THREE.MeshStandardMaterial({ color: 0x736655, roughness: 0.85 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0xc8c3ba, roughness: 0.92 });
  const slacksMat = new THREE.MeshStandardMaterial({ map: outfit.slacksMap, roughness: 0.86 });
  const handMat = new THREE.MeshStandardMaterial({ map: outfit.handMap, roughness: 0.76 });
  const shoeMat = new THREE.MeshStandardMaterial({ map: outfit.shoeMap, roughness: 0.65, metalness: 0.08 });
  const caneMat = new THREE.MeshStandardMaterial({ color: 0x332014, roughness: 0.65 });

  const pelvis = new THREE.Group();
  group.add(pelvis);

  const pelvisMesh = loftMesh([
    { center: [0, -0.075, 0.005], rx: 0.162, rz: 0.116, profile: (t) => 1 - Math.exp(-Math.sin(t) * Math.sin(t) * 12) * 0.12 },
    { center: [0, -0.02, 0.004], rx: 0.172, rz: 0.125 },
    { center: [0, 0.045, 0.002], rx: 0.168, rz: 0.126 },
  ], 20, slacksMat);
  pelvis.add(pelvisMesh);

  const spine = new THREE.Group();
  spine.position.set(0, 0.04, 0);
  pelvis.add(spine);

  spine.add(loftMesh([
    { center: [0, -0.03, 0], rx: 0.172, rz: 0.130 },
    { center: [0, 0.08, 0.014], rx: 0.166, rz: 0.134 },
    { center: [0, 0.21, 0.025], rx: 0.180, rz: 0.146 },
    { center: [0, 0.34, 0.045], rx: 0.196, rz: 0.148, tiltX: 0.12, profile: (t) => 1 + 0.12 * Math.pow(Math.abs(Math.sin(t)), 2) + (Math.cos(t) < 0 ? 0.14 : 0) },
    { center: [0, 0.45, 0.075], rx: 0.176, rz: 0.124, tiltX: 0.22, profile: (t) => 1 + 0.1 * Math.pow(Math.abs(Math.sin(t)), 2) },
    { center: [0, 0.50, 0.092], rx: 0.092, rz: 0.080, tiltX: 0.24 },
  ], 22, torsoMat));

  [-1, 1].forEach((s) => {
    spine.add(loftMesh([
      { center: [s * 0.048, 0.455, 0.152], rx: 0.016, rz: 0.008 },
      { center: [s * 0.068, 0.495, 0.135], rx: 0.024, rz: 0.014, tiltZ: s * -0.4 },
      { center: [s * 0.056, 0.525, 0.112], rx: 0.015, rz: 0.012 },
    ], 8, collarMat));
  });

  const neck = new THREE.Group();
  neck.position.set(0, 0.49, 0.095);
  spine.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 0.075, 0.025);
  neck.add(head);

  head.add(loftMesh([
    { center: [0, -0.090, -0.024], rx: 0.066, rz: 0.062 },
    { center: [0, -0.055, -0.012], rx: 0.055, rz: 0.055 },
    { center: [0, -0.024, -0.002], rx: 0.056, rz: 0.060 },
    { center: [0, -0.004, 0.014], rx: 0.070, rz: 0.084, profile: (t) => 1 + 0.24 * Math.max(0, Math.cos(t)) },
    { center: [0, 0.018, 0.017], rx: 0.078, rz: 0.092, profile: (t) => 1 + 0.20 * Math.max(0, Math.cos(t)) },
    { center: [0, 0.036, 0.015], rx: 0.080, rz: 0.092, profile: (t) => 1 + Math.max(0, Math.cos(t)) * 0.12 },
    { center: [0, 0.052, 0.016], rx: 0.082, rz: 0.095, profile: (t) => 1 + Math.exp(-t * t * 7.5) * 0.18 + Math.exp(-Math.pow(Math.abs(t) - 0.85, 2) * 6) * 0.07 },
    { center: [0, 0.074, 0.013], rx: 0.083, rz: 0.095, profile: (t) => 1 + Math.exp(-t * t * 18) * 0.26 + Math.exp(-Math.pow(Math.abs(t) - 0.65, 2) * 9) * 0.08 },
    { center: [0, 0.095, 0.011], rx: 0.084, rz: 0.096, profile: (t) => 1 + Math.exp(-t * t * 22) * 0.18 },
    { center: [0, 0.115, 0.010], rx: 0.084, rz: 0.096, profile: (t) => 1 + Math.exp(-t * t * 24) * 0.14 - Math.exp(-Math.pow(Math.abs(t) - 0.44, 2) * 18) * 0.11 },
    { center: [0, 0.136, 0.007], rx: 0.085, rz: 0.098, profile: (t) => 1 + Math.max(0, Math.cos(t)) * 0.08 },
    { center: [0, 0.172, -0.003], rx: 0.082, rz: 0.095 },
    { center: [0, 0.205, -0.012], rx: 0.068, rz: 0.079 },
    { center: [0, 0.230, -0.016], rx: 0.034, rz: 0.040 },
  ], 26, skinMat, true));

  // 3D Glossy Milky Cataract Orb on the Right Eye (The Vulture Eye)
  const vultureOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.0105, 14, 14),
    new THREE.MeshStandardMaterial({
      color: 0xc2def2,
      emissive: 0x4b7496,
      emissiveIntensity: 0.32,
      roughness: 0.12,
      transparent: true,
      opacity: 0.72,
    })
  );
  vultureOrb.position.set(0.033, 0.114, 0.079);
  head.add(vultureOrb);

  // Add Vintage Wire-Rim Spectacles to Head
  head.add(createSpectacles());

  [-1, 1].forEach((s) => {
    head.add(
      loftMesh([
        { center: [s * 0.083, 0.085, -0.008], rx: 0.009, rz: 0.014 },
        { center: [s * 0.090, 0.105, -0.012], rx: 0.011, rz: 0.016 },
        { center: [s * 0.082, 0.125, -0.010], rx: 0.008, rz: 0.012 },
      ], 8, skinMat),
      loftMesh([
        { center: [s * 0.078, 0.095, -0.025], rx: 0.018, rz: 0.042 },
        { center: [s * 0.096, 0.138, -0.018], rx: 0.026, rz: 0.056 },
        { center: [s * 0.094, 0.178, -0.012], rx: 0.024, rz: 0.052 },
        { center: [s * 0.066, 0.208, -0.018], rx: 0.018, rz: 0.038 },
      ], 10, hairMat)
    );
  });

  head.add(loftMesh([
    { center: [0, 0.075, -0.072], rx: 0.068, rz: 0.024 },
    { center: [0, 0.135, -0.084], rx: 0.082, rz: 0.028 },
    { center: [0, 0.195, -0.068], rx: 0.072, rz: 0.032 },
    { center: [0, 0.222, -0.032], rx: 0.048, rz: 0.024 },
  ], 12, hairMat));

  // 4-Bone Skinned Arm with Torso-Socket Joint + Wrist Joint + Gold Watch
  const buildArm = (s: -1 | 1) => {
    const holder = new THREE.Group();
    holder.position.set(s * 0.178, 0.425, 0.068);
    spine.add(holder);

    const limb = createSkinnedArmChain([
      { center: [s * -0.038, 0.045, -0.005], rx: 0.066, rz: 0.066 }, // Anchored inside torso shoulder socket
      { center: [0, 0.005, 0], rx: 0.064, rz: 0.064 },               // Shoulder deltoid joint
      { center: [0, -0.07, 0], rx: 0.058, rz: 0.058 },
      { center: [0, -0.16, 0], rx: 0.053, rz: 0.053 },
      { center: [0, -0.25, 0.003], rx: 0.049, rz: 0.050 },           // Elbow joint
      { center: [0, -0.34, 0], rx: 0.045, rz: 0.045 },
      { center: [0, -0.43, 0], rx: 0.039, rz: 0.039 },
      { center: [0, -0.47, 0], rx: 0.036, rz: 0.035 },               // Wrist cuff joint
    ], 16, sleeveMat);

    holder.add(limb.skinnedMesh);
    limb.wristBone.add(createCryOfFearHand(s, handMat));

    if (s === -1) {
      const watch = createGoldWatch();
      watch.position.set(0, -0.002, 0);
      limb.wristBone.add(watch);
    }

    return { holder, shoulder: limb.shoulderBone, elbow: limb.elbowBone, wrist: limb.wristBone };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  const buildLeg = (s: -1 | 1) => {
    const holder = new THREE.Group();
    holder.position.set(s * 0.095, -0.03, 0);
    pelvis.add(holder);
    const limb = skinnedLegLimb([
      { center: [0, 0.05, 0], rx: 0.088, rz: 0.094 },
      { center: [0, -0.06, 0], rx: 0.083, rz: 0.086 },
      { center: [0, -0.18, 0], rx: 0.075, rz: 0.078 },
      { center: [0, -0.30, 0.003], rx: 0.066, rz: 0.069 },
      { center: [0, -0.37, 0.005], rx: 0.063, rz: 0.066 },
      { center: [0, -0.44, -0.003], rx: 0.062, rz: 0.066 },
      { center: [0, -0.56, -0.004], rx: 0.056, rz: 0.060 },
      { center: [0, -0.67, 0.002], rx: 0.053, rz: 0.058 },
      { center: [0, -0.72, 0.004], rx: 0.054, rz: 0.060 },
    ], 16, slacksMat, -0.37, 0.075, -0.72);
    holder.add(limb.skinnedMesh);

    limb.endBone.add(loftMesh([
      { center: [0, -0.068, 0.050], rx: 0.046, rz: 0.114 },
      { center: [0, -0.046, 0.052], rx: 0.048, rz: 0.118 },
      { center: [0, -0.018, 0.028], rx: 0.043, rz: 0.084, profile: (t) => 1 - Math.max(0, Math.cos(t)) * 0.15 },
      { center: [0, 0.020, 0.0], rx: 0.039, rz: 0.045 },
    ], 16, shoeMat));
    return { holder, hip: limb.rootBone, knee: limb.midBone, ankle: limb.endBone };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  const walkingCane = loftMesh([
    { center: [0, 0.0, 0], rx: 0.011, rz: 0.011 },
    { center: [0, 0.62, 0], rx: 0.014, rz: 0.014 },
    { center: [0, 0.66, 0.02], rx: 0.016, rz: 0.026 },
    { center: [0, 0.68, 0.055], rx: 0.014, rz: 0.022 },
  ], 10, caneMat);
  walkingCane.position.set(0.24, 0.0, 0.34);
  group.add(walkingCane);

  let baseSpineX = 0.22;
  let baseHeadX = -0.16;

  function setPose(pose: OldManPose) {
    currentPose = pose;
    const showLowerBody = pose !== 'tv_emerge';
    pelvisMesh.visible = showLowerBody;
    leftLeg.holder.visible = showLowerBody;
    rightLeg.holder.visible = showLowerBody;

    if (pose === 'tv_emerge') {
      pelvis.position.set(0, 0, 0);
      baseSpineX = 0.78;
      spine.rotation.set(baseSpineX, 0, 0);
      neck.rotation.set(-0.32, 0, 0);
      baseHeadX = -0.40;
      head.rotation.set(baseHeadX, 0, 0);

      leftLeg.hip.rotation.set(0, 0, 0); leftLeg.knee.rotation.set(0, 0, 0); leftLeg.ankle.rotation.set(0, 0, 0);
      rightLeg.hip.rotation.set(0, 0, 0); rightLeg.knee.rotation.set(0, 0, 0); rightLeg.ankle.rotation.set(0, 0, 0);
      leftArm.shoulder.rotation.set(-2.10, 0.12, 0.18); leftArm.elbow.rotation.set(-0.35, 0, 0); leftArm.wrist.rotation.set(0.16, 0.14, -0.08);
      rightArm.shoulder.rotation.set(-2.18, -0.12, -0.18); rightArm.elbow.rotation.set(-0.30, 0, 0); rightArm.wrist.rotation.set(0.14, -0.14, 0.08);
      walkingCane.visible = false;
    } else if (pose === 'standing') {
      pelvis.position.set(0, 0.815, 0);
      baseSpineX = 0.20;
      spine.rotation.set(baseSpineX, 0, 0);
      neck.rotation.set(0.11, 0, 0);
      baseHeadX = -0.15;
      head.rotation.set(baseHeadX, 0, 0);

      leftLeg.hip.rotation.set(-0.05, 0.04, 0); leftLeg.knee.rotation.set(0.10, 0, 0); leftLeg.ankle.rotation.set(-0.05, 0, 0);
      rightLeg.hip.rotation.set(-0.05, -0.04, 0); rightLeg.knee.rotation.set(0.10, 0, 0); rightLeg.ankle.rotation.set(-0.05, 0, 0);
      leftArm.shoulder.rotation.set(-0.08, 0, 0.07); leftArm.elbow.rotation.set(-0.28, 0, 0); leftArm.wrist.rotation.set(0, 0.18, -0.06);
      rightArm.shoulder.rotation.set(-0.06, 0, -0.07); rightArm.elbow.rotation.set(-0.32, 0, 0); rightArm.wrist.rotation.set(0, -0.18, 0.06);
      walkingCane.visible = false;
    } else {
      const pelvisY = seatHeight + 0.075;
      pelvis.position.set(0, pelvisY, -0.02);
      baseSpineX = 0.26;
      spine.rotation.set(baseSpineX, 0, 0);
      neck.rotation.set(0.10, 0, 0);
      baseHeadX = -0.18;
      head.rotation.set(baseHeadX, 0, 0);

      // Compute hip/knee flexion from seatHeight so thighs rest cleanly on the seat while shoe soles stay planted on y = 0
      const cosHip = THREE.MathUtils.clamp((pelvisY - 0.448) / 0.37, -0.25, 0.92);
      const hipFlex = Math.acos(cosHip);
      leftLeg.hip.rotation.set(-hipFlex, 0.11, 0); leftLeg.knee.rotation.set(hipFlex, 0, 0); leftLeg.ankle.rotation.set(0, 0, 0);
      rightLeg.hip.rotation.set(-hipFlex, -0.11, 0); rightLeg.knee.rotation.set(hipFlex, 0, 0); rightLeg.ankle.rotation.set(0, 0, 0);
      leftArm.shoulder.rotation.set(-0.36, -0.12, 0.08); leftArm.elbow.rotation.set(-0.72, 0, 0); leftArm.wrist.rotation.set(-0.18, 0.12, -0.06);
      rightArm.shoulder.rotation.set(-0.48, 0.08, -0.12); rightArm.elbow.rotation.set(-0.62, 0, 0); rightArm.wrist.rotation.set(0.10, -0.18, 0.06);
      walkingCane.visible = true;
    }
  }

  setPose(currentPose);

  let t = 0;
  function update(dt: number) {
    t += Math.min(dt, 0.08);
    const bp = t * 1.45;
    const breath = Math.sin(bp) * 0.5 + 0.5;
    const heave = Math.sin(bp - 0.35);

    spine.rotation.x = baseSpineX + heave * 0.018;
    spine.scale.set(1 + breath * 0.014, 1, 1 + breath * 0.02);
    leftArm.holder.position.y = 0.425 + breath * 0.004;
    rightArm.holder.position.y = 0.425 + breath * 0.004;

    head.rotation.x = baseHeadX + heave * 0.02;
    head.rotation.y = Math.sin(t * 0.38) * 0.07;
    head.rotation.z = Math.sin(t * 0.55) * 0.045 + Math.sin(t * 1.9) * 0.01;
  }

  function dispose() {
    group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
    [headTex.map, headTex.bumpMap, outfit.torsoMap, outfit.knitBump, outfit.sleeveMap, outfit.slacksMap, outfit.handMap, outfit.shoeMap].forEach((tx) => tx.dispose());
    [skinMat, torsoMat, sleeveMat, collarMat, hairMat, slacksMat, handMat, shoeMat, caneMat].forEach((m) => m.dispose());
  }

  return { group, setPose, update, dispose };
}