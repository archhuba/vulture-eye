import * as THREE from "three";

export type MotherState = "idle" | "walk" | "sitting_down" | "seated";
export interface MotherOptions {
  initialState?: MotherState;
  seatHeight?: number;
}
export interface MotherJoints {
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
export interface MotherController {
  group: THREE.Group;
  joints: MotherJoints;
  setState: (state: MotherState) => void;
  getState: () => MotherState;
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

function buildLoftGeo(
  rings: Ring[],
  segs: number,
  hUV = false,
): THREE.BufferGeometry {
  const pos: number[] = [],
    uvs: number[] = [],
    idx: number[] = [];
  const cols = segs + 1;
  let minY = Infinity,
    maxY = -Infinity;
  for (const r of rings) {
    minY = Math.min(minY, r.c[1]);
    maxY = Math.max(maxY, r.c[1]);
  }
  const spanY = Math.max(0.0001, maxY - minY);

  for (let r = 0; r < rings.length; r++) {
    const rg = rings[r],
      vr = rings.length > 1 ? r / (rings.length - 1) : 0;
    const cx = Math.cos(rg.tx ?? 0),
      sx = Math.sin(rg.tx ?? 0);
    const cz = Math.cos(rg.tz ?? 0),
      sz = Math.sin(rg.tz ?? 0);
    for (let s = 0; s < cols; s++) {
      const u = s / segs,
        th = (u - 0.5) * Math.PI * 2,
        m = rg.p ? rg.p(th) : 1;
      const lx = Math.sin(th) * rg.rx * m,
        lz = Math.cos(th) * rg.rz * m;
      const y1 = -lz * sx,
        z1 = lz * cx,
        wy = rg.c[1] + lx * sz + y1 * cz;
      pos.push(rg.c[0] + lx * cz - y1 * sz, wy, rg.c[2] + z1);
      uvs.push(u, hUV ? THREE.MathUtils.clamp((wy - minY) / spanY, 0, 1) : vr);
    }
  }
  const dy = rings[rings.length - 1].c[1] - rings[0].c[1];
  const dz = rings[rings.length - 1].c[2] - rings[0].c[2];
  const flip = Math.abs(dy) >= Math.abs(dz) ? dy < 0 : dz < 0;

  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * cols + s,
        b = a + 1,
        c = (r + 1) * cols + s,
        d = c + 1;
      if (flip) idx.push(a, d, b, a, c, d);
      else idx.push(a, b, d, a, d, c);
    }
  }
  const bot = pos.length / 3;
  pos.push(...rings[0].c);
  uvs.push(0.5, 0);
  for (let s = 0; s < segs; s++)
    idx.push(...(flip ? [bot, s, s + 1] : [bot, s + 1, s]));
  const top = pos.length / 3,
    ts = (rings.length - 1) * cols;
  pos.push(...rings[rings.length - 1].c);
  uvs.push(0.5, 1);
  for (let s = 0; s < segs; s++)
    idx.push(...(flip ? [top, ts + s + 1, ts + s] : [top, ts + s, ts + s + 1]));

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function loftMesh(
  rings: Ring[],
  segs: number,
  mat: THREE.Material,
  hUV = false,
  castShadow = true,
): THREE.Mesh {
  const m = new THREE.Mesh(buildLoftGeo(rings, segs, hUV), mat);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  return m;
}

function skinnedChain(
  rings: Ring[],
  segs: number,
  mat: THREE.Material,
  j1Y: number,
  endY: number,
  socketTop = false,
) {
  const geo = buildLoftGeo(rings, segs, false);
  const pa = geo.getAttribute("position");
  const si: number[] = [],
    sw: number[] = [];

  for (let i = 0; i < pa.count; i++) {
    const y = pa.getY(i);
    if (socketTop && y > -0.04) {
      const t = THREE.MathUtils.clamp((0.03 - y) / 0.07, 0, 1);
      const w = t * t * (3 - 2 * t);
      si.push(0, 1, 0, 0);
      sw.push(1 - w, w, 0, 0);
    } else {
      const b0 = socketTop ? 1 : 0,
        b1 = socketTop ? 2 : 1;
      const t = THREE.MathUtils.clamp((j1Y + 0.065 - y) / 0.13, 0, 1);
      const w = t * t * (3 - 2 * t);
      si.push(b0, b1, 0, 0);
      sw.push(1 - w, w, 0, 0);
    }
  }
  geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));

  const root = new THREE.Bone();
  const b1 = new THREE.Bone();
  const b2 = new THREE.Bone();
  const b3 = new THREE.Bone();
  const bones: THREE.Bone[] = socketTop ? [root, b1, b2, b3] : [root, b1, b2];
  if (socketTop) {
    b1.position.set(0, -0.015, 0);
    root.add(b1);
    b2.position.set(0, j1Y + 0.015, 0);
    b1.add(b2);
    b3.position.set(0, endY - j1Y, 0);
    b2.add(b3);
  } else {
    b1.position.set(0, j1Y, 0);
    root.add(b1);
    b2.position.set(0, endY - j1Y, 0);
    b1.add(b2);
  }

  const sm = new THREE.SkinnedMesh(geo, mat);
  sm.castShadow = true;
  sm.receiveShadow = true;
  sm.add(root);
  sm.updateMatrixWorld(true);
  sm.bind(new THREE.Skeleton(bones));
  return {
    sm,
    bA: socketTop ? b1 : root,
    bB: socketTop ? b2 : b1,
    bC: socketTop ? b3 : b2,
  };
}

function makeTex(
  w: number,
  h: number,
  fn: (c: CanvasRenderingContext2D) => void,
  col = true,
) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  fn(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = col ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

function createMotherTextures() {
  const faceMap = makeTex(512, 512, (c) => {
    const gr = c.createLinearGradient(0, 20, 0, 512);
    gr.addColorStop(0, "#d5b59c");
    gr.addColorStop(0.55, "#cca98e");
    gr.addColorStop(1, "#ae8b72");
    c.fillStyle = gr;
    c.fillRect(0, 0, 512, 512);

    const blob = (
      x: number,
      y: number,
      rx: number,
      ry: number,
      col: string,
    ) => {
      c.save();
      c.translate(x, y);
      c.scale(1, ry / rx);
      const rg = c.createRadialGradient(0, 0, 2, 0, 0, rx);
      rg.addColorStop(0, col);
      rg.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = rg;
      c.beginPath();
      c.arc(0, 0, rx, 0, Math.PI * 2);
      c.fill();
      c.restore();
    };

    blob(206, 260, 24, 18, "rgba(175,112,96,0.16)");
    blob(306, 260, 24, 18, "rgba(175,112,96,0.16)");
    blob(256, 398, 72, 22, "rgba(72,46,36,0.28)");

    [224, 288].forEach((cx) => {
      const cy = 200;
      blob(cx, cy + 5, 22, 14, "rgba(66,42,38,0.34)");
      c.fillStyle = "#e2dcd3";
      c.beginPath();
      c.moveTo(cx - 13, cy);
      c.quadraticCurveTo(cx, cy - 8.5, cx + 13, cy);
      c.quadraticCurveTo(cx, cy + 7, cx - 13, cy);
      c.fill();
      c.fillStyle = "#33221a";
      c.beginPath();
      c.arc(cx, cy, 5.4, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#0d0908";
      c.beginPath();
      c.arc(cx, cy, 2.5, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "rgba(255,255,255,0.88)";
      c.beginPath();
      c.arc(cx - 1.7, cy - 1.7, 1.1, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = "rgba(28,16,14,0.9)";
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(cx - 14, cy);
      c.quadraticCurveTo(cx, cy - 9, cx + 14, cy);
      c.stroke();
    });

    c.strokeStyle = "#38302d";
    c.lineWidth = 3.2;
    c.beginPath();
    c.moveTo(203, 184);
    c.quadraticCurveTo(222, 177, 241, 178);
    c.moveTo(309, 184);
    c.quadraticCurveTo(290, 177, 271, 178);
    c.stroke();

    blob(256, 250, 9, 8, "rgba(92,62,48,0.25)");
    c.fillStyle = "rgba(54,32,24,0.62)";
    c.beginPath();
    c.arc(250, 254, 2.4, 0, Math.PI * 2);
    c.arc(262, 254, 2.4, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "rgba(96,64,52,0.28)";
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(238, 254);
    c.quadraticCurveTo(228, 278, 230, 300);
    c.moveTo(274, 254);
    c.quadraticCurveTo(284, 278, 282, 300);
    c.stroke();

    c.fillStyle = "#9c645e";
    c.beginPath();
    c.moveTo(236, 300);
    c.quadraticCurveTo(256, 292, 276, 300);
    c.quadraticCurveTo(256, 311, 236, 300);
    c.fill();
    c.strokeStyle = "rgba(65,32,30,0.65)";
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(237, 300);
    c.quadraticCurveTo(256, 302, 275, 300);
    c.stroke();

    c.fillStyle = "#252120";
    c.fillRect(0, 0, 512, 95);
    c.fillRect(0, 82, 156, 240);
    c.fillRect(356, 82, 156, 240);
    c.beginPath();
    c.moveTo(150, 128);
    c.quadraticCurveTo(212, 82, 256, 94);
    c.quadraticCurveTo(300, 82, 362, 128);
    c.lineTo(362, 65);
    c.lineTo(150, 65);
    c.fill();

    for (let i = 0; i < 720; i++) {
      const ux = h01(i * 4.3) * 512;
      const ys =
        Math.abs(ux - 256) < 100 ? h01(i * 7.1) * 92 : 25 + h01(i * 7.1) * 235;
      const silver = i % 4 === 0 && Math.abs(ux - 256) < 135;
      c.strokeStyle = silver ? "rgba(198,196,192,0.72)" : "rgba(22,19,18,0.68)";
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(ux, ys);
      c.lineTo(ux + (ux < 256 ? -16 : 16), ys + 38);
      c.stroke();
    }
  });

  // Soft muted knit grain helper (no harsh vertical stripes!)
  const paintKnit = (c: CanvasRenderingContext2D, w: number, h: number) => {
    c.fillStyle = "#38352d";
    c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 6) {
      c.fillStyle =
        x % 12 === 0 ? "rgba(235,230,218,0.035)" : "rgba(0,0,0,0.12)";
      c.fillRect(x, 0, 3, h);
    }
    for (let y = 0; y < h; y += 6) {
      c.fillStyle =
        y % 12 === 0 ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.02)";
      c.fillRect(0, y, w, 2);
    }
  };

  // Torso: Olive-charcoal ribbed knit cardigan + V-neck vintage floral blouse
  const torsoMap = makeTex(512, 512, (c) => {
    paintKnit(c, 512, 512);
    c.save();
    c.beginPath();
    c.moveTo(214, 0);
    c.lineTo(298, 0);
    c.lineTo(256, 225);
    c.closePath();
    c.clip();
    c.fillStyle = "#4e4646";
    c.fillRect(210, 0, 92, 230);
    for (let i = 0; i < 85; i++) {
      const fx = 214 + h01(i * 3.7) * 84,
        fy = h01(i * 6.3) * 220;
      c.fillStyle = i % 2 === 0 ? "#a96c5a" : "#b8a99a";
      c.beginPath();
      c.arc(fx, fy, 2.5, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = "#352f2f";
    c.fillRect(253, 0, 6, 225);
    c.restore();

    c.strokeStyle = "#27251f";
    c.lineWidth = 10;
    c.beginPath();
    c.moveTo(214, 0);
    c.lineTo(256, 225);
    c.lineTo(298, 0);
    c.stroke();
    c.fillStyle = "#27251f";
    c.fillRect(251, 225, 10, 287);
    [275, 355, 435].forEach((by) => {
      c.fillStyle = "#1b1915";
      c.beginPath();
      c.arc(256, by, 5.5, 0, Math.PI * 2);
      c.fill();
    });
  });

  // Matching knit texture for sleeves so shoulder blends seamlessly into cardigan!
  const sleeveMap = makeTex(256, 256, (c) => paintKnit(c, 256, 256));

  const knitBump = makeTex(
    256,
    256,
    (c) => {
      c.fillStyle = "#808080";
      c.fillRect(0, 0, 256, 256);
      for (let x = 0; x < 256; x += 6) {
        c.fillStyle = x % 12 === 0 ? "#9c9c9c" : "#646464";
        c.fillRect(x, 0, 3, 256);
      }
    },
    false,
  );

  const cuffMap = makeTex(128, 128, (c) => {
    c.fillStyle = "#4e4646";
    c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 40; i++) {
      c.fillStyle = i % 2 === 0 ? "#a96c5a" : "#b8a99a";
      c.beginPath();
      c.arc(h01(i * 4.1) * 128, h01(i * 7.3) * 128, 2.8, 0, Math.PI * 2);
      c.fill();
    }
  });

  const pantsMap = makeTex(512, 512, (c) => {
    c.fillStyle = "#18191c";
    c.fillRect(0, 0, 512, 512);
    const hl = c.createLinearGradient(140, 0, 372, 0);
    hl.addColorStop(0, "rgba(0,0,0,0.5)");
    hl.addColorStop(0.5, "rgba(195,200,210,0.12)");
    hl.addColorStop(1, "rgba(0,0,0,0.5)");
    c.fillStyle = hl;
    c.fillRect(0, 0, 512, 512);
  });

  return { faceMap, torsoMap, sleeveMap, knitBump, cuffMap, pantsMap };
}

export function createMotherCharacter(
  options: MotherOptions = {},
): MotherController {
  const seatHeight = options.seatHeight ?? 0.48;
  let state: MotherState = options.initialState ?? "idle";
  let talking = false,
    sitTimer = 0,
    animT = 0;

  const group = new THREE.Group();
  group.name = "MotherCharacter";

  const tx = createMotherTextures();
  const skinMat = new THREE.MeshStandardMaterial({
    map: tx.faceMap,
    roughness: 0.65,
    metalness: 0.02,
  });
  const mouthMat = new THREE.MeshStandardMaterial({
    color: 0x2a1010,
    roughness: 0.9,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x2c2827,
    roughness: 0.85,
  });
  const torsoMat = new THREE.MeshStandardMaterial({
    map: tx.torsoMap,
    bumpMap: tx.knitBump,
    bumpScale: 0.004,
    roughness: 0.9,
  });
  const sleeveMat = new THREE.MeshStandardMaterial({
    map: tx.sleeveMap,
    bumpMap: tx.knitBump,
    bumpScale: 0.004,
    roughness: 0.9,
  });
  const cuffMat = new THREE.MeshStandardMaterial({
    map: tx.cuffMap,
    roughness: 0.85,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    map: tx.pantsMap,
    roughness: 0.88,
  });
  const handMat = new THREE.MeshStandardMaterial({
    color: 0xcaa88e,
    roughness: 0.68,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0x171413,
    roughness: 0.58,
  });

  // 1. Unified Rig (Torso, Fitted Collar Shawl, Arms & Neck ALL move cleanly together!)
  const hips = new THREE.Group();
  hips.position.set(0, 0.86, 0);
  group.add(hips);

  hips.add(
    loftMesh(
      [
        {
          c: [0, -0.064, 0.004],
          rx: 0.145,
          rz: 0.102,
          p: (t) => 1 - Math.exp(-Math.pow(Math.sin(t), 2) * 12) * 0.1,
        },
        { c: [0, -0.012, 0.004], rx: 0.166, rz: 0.12 },
        { c: [0, 0.046, 0.002], rx: 0.15, rz: 0.112 },
      ],
      18,
      pantsMat,
    ),
  );

  const spine = new THREE.Group();
  spine.position.set(0, 0.04, 0);
  hips.add(spine);

  const chest = new THREE.Group();
  chest.position.set(0, 0.0, 0);
  spine.add(chest);

  // Smoothly rounded continuous cardigan torso attached to chest (zero separation from shoulders!)
  chest.add(
    loftMesh(
      [
        { c: [0, -0.025, 0], rx: 0.156, rz: 0.116 },
        { c: [0, 0.08, 0.004], rx: 0.14, rz: 0.11 },
        { c: [0, 0.19, 0.009], rx: 0.152, rz: 0.12 },
        {
          c: [0, 0.3, 0.014],
          rx: 0.162,
          rz: 0.126,
          p: (t) => 1 + (Math.cos(t) > 0.2 ? 0.1 * Math.cos(t) : 0),
        },
        { c: [0, 0.38, 0.014], rx: 0.16, rz: 0.112 },
        { c: [0, 0.425, 0.012], rx: 0.132, rz: 0.094 },
        { c: [0, 0.455, 0.01], rx: 0.088, rz: 0.072 },
        { c: [0, 0.472, 0.008], rx: 0.056, rz: 0.054 },
      ],
      24,
      torsoMat,
      true,
    ),
  );

  // 2. Clean Continuous Oval Head, Hair Bun & Flush Articulated Speech Mouth (jawPivot)
  const neck = new THREE.Group();
  neck.position.set(0, 0.46, 0.01);
  chest.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 0.082, 0.008);
  neck.add(head);

  head.add(
    loftMesh(
      [
        { c: [0, -0.095, -0.01], rx: 0.054, rz: 0.052 },
        { c: [0, -0.048, -0.005], rx: 0.046, rz: 0.047 },
        { c: [0, -0.014, 0.002], rx: 0.048, rz: 0.054 },
        {
          c: [0, 0.004, 0.012],
          rx: 0.052,
          rz: 0.068,
          p: (t) => 1 + Math.max(0, Math.cos(t)) * 0.15,
        },
        { c: [0, 0.036, 0.011], rx: 0.066, rz: 0.08 },
        {
          c: [0, 0.072, 0.011],
          rx: 0.074,
          rz: 0.086,
          p: (t) => 1 + Math.exp(-t * t * 20) * 0.2,
        },
        {
          c: [0, 0.106, 0.009],
          rx: 0.076,
          rz: 0.089,
          p: (t) =>
            1 +
            Math.exp(-t * t * 24) * 0.1 -
            Math.exp(-Math.pow(Math.abs(t) - 0.44, 2) * 18) * 0.07,
        },
        { c: [0, 0.142, 0.005], rx: 0.077, rz: 0.091 },
        { c: [0, 0.182, -0.004], rx: 0.07, rz: 0.085 },
        { c: [0, 0.214, -0.012], rx: 0.044, rz: 0.054 },
      ],
      24,
      skinMat,
      true,
    ),
  );

  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, 0.036, 0.078);
  head.add(jawPivot);
  const mouthDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.016, 14),
    mouthMat,
  );
  mouthDisc.scale.set(1.15, 0.05, 1);
  mouthDisc.position.set(0, 0, 0.013);
  jawPivot.add(mouthDisc);

  const bun = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 12), hairMat);
  bun.position.set(0, 0.085, -0.102);
  bun.scale.set(1.08, 0.88, 0.82);
  bun.castShadow = false;
  head.add(bun);

  // 3. Seamless Rounded-Shoulder GPU-Skinned Cardigan Sleeves + Floral Blouse Cuffs + Slender Hands
  const buildArm = (s: -1 | 1) => {
    const holder = new THREE.Group();
    holder.position.set(s * 0.154, 0.398, 0.012);
    chest.add(holder);

    const arm = skinnedChain(
      [
        { c: [s * -0.026, 0.026, -0.002], rx: 0.034, rz: 0.036 }, // Smoothly tucked inside torso shoulder
        { c: [s * -0.004, 0.008, 0], rx: 0.05, rz: 0.052 }, // Rounded deltoid cap
        { c: [0, -0.045, 0], rx: 0.05, rz: 0.05 },
        { c: [0, -0.13, 0], rx: 0.045, rz: 0.045 },
        { c: [0, -0.23, 0.002], rx: 0.041, rz: 0.042 },
        { c: [0, -0.35, 0], rx: 0.036, rz: 0.036 },
        { c: [0, -0.45, 0], rx: 0.032, rz: 0.031 },
      ],
      16,
      sleeveMat,
      -0.23,
      -0.45,
      true,
    );
    holder.add(arm.sm);

    arm.bC.add(
      loftMesh(
        [
          { c: [0, 0.015, 0], rx: 0.033, rz: 0.032 },
          { c: [0, -0.022, 0], rx: 0.031, rz: 0.029 },
        ],
        12,
        cuffMat,
        false,
        false,
      ),
      loftMesh(
        [
          { c: [0, -0.015, 0], rx: 0.023, rz: 0.017 },
          { c: [0, -0.052, 0.004], rx: 0.03, rz: 0.013 },
          { c: [0, -0.106, 0.016], rx: 0.024, rz: 0.009, tx: -0.38 },
        ],
        14,
        handMat,
      ),
    );
    return { sh: arm.bA, el: arm.bB, wr: arm.bC };
  };
  const lA = buildArm(-1),
    rA = buildArm(1);

  // 4. Continuous GPU-Skinned Dark Trousers + Low-Heel Shoes
  const thighP = (t: number) => (Math.cos(t) < 0 ? 1 + Math.cos(t) * 0.25 : 1);
  const buildLeg = (s: -1 | 1) => {
    const holder = new THREE.Group();
    holder.position.set(s * 0.09, -0.006, 0.008);
    hips.add(holder);

    const leg = skinnedChain(
      [
        { c: [0, 0.03, 0], rx: 0.078, rz: 0.072, p: thighP },
        { c: [0, -0.18, 0], rx: 0.068, rz: 0.064, p: thighP },
        { c: [0, -0.375, 0.004], rx: 0.056, rz: 0.058 },
        { c: [0, -0.58, -0.003], rx: 0.051, rz: 0.054 },
        { c: [0, -0.788, 0.002], rx: 0.046, rz: 0.05 },
      ],
      14,
      pantsMat,
      -0.375,
      -0.788,
      false,
    );
    holder.add(leg.sm);

    leg.bC.add(
      loftMesh(
        [
          { c: [0, -0.068, 0.046], rx: 0.04, rz: 0.104 },
          { c: [0, -0.042, 0.046], rx: 0.042, rz: 0.106 },
          { c: [0, 0.018, 0], rx: 0.036, rz: 0.042 },
        ],
        14,
        shoeMat,
      ),
    );
    return { hip: leg.bA, kn: leg.bB, an: leg.bC };
  };
  const lL = buildLeg(-1),
    rL = buildLeg(1);

  const joints: MotherJoints = {
    hips,
    spine,
    chest,
    neck,
    head,
    jawPivot,
    leftShoulder: lA.sh,
    leftElbow: lA.el,
    leftWrist: lA.wr,
    rightShoulder: rA.sh,
    rightElbow: rA.el,
    rightWrist: rA.wr,
    leftHip: lL.hip,
    leftKnee: lL.kn,
    leftAnkle: lL.an,
    rightHip: rL.hip,
    rightKnee: rL.kn,
    rightAnkle: rL.an,
  };

  const damp = (a: number, b: number, k: number) => a + (b - a) * k;

  function setState(next: MotherState) {
    if (next === "sitting_down") sitTimer = 0;
    state = next;
  }

  function update(dt: number) {
    const safeDt = Math.min(dt, 0.08);
    animT += safeDt;
    const k = Math.min(1, safeDt * 8.5);
    const breath = Math.sin(animT * 1.9);

    let hy = 0.86,
      hz = 0,
      hx = 0,
      hRotY = 0;
    let spX = 0.05,
      chX = 0.03 + breath * 0.014;
    let hdX = -0.04,
      hdY = Math.sin(animT * 0.42) * 0.12,
      hdZ = Math.sin(animT * 0.65) * 0.03;
    let lHipX = -0.03,
      lKnX = 0.06,
      lAnX = -0.03;
    let rHipX = -0.03,
      rKnX = 0.06,
      rAnX = -0.03;
    let lShX = -0.06,
      lShZ = 0.07,
      lElX = -0.24;
    let rShX = -0.06,
      rShZ = -0.07,
      rElX = -0.24;

    if (state === "idle") {
      hx = Math.sin(animT * 0.7) * 0.012;
      lShZ = 0.07 + breath * 0.01;
      rShZ = -0.07 - breath * 0.01;
    } else if (state === "walk") {
      const ph = animT * 5.2,
        sw = Math.sin(ph);
      hy = 0.855 + Math.abs(Math.sin(ph)) * 0.022;
      spX = 0.08;
      hRotY = sw * 0.06;
      hdY = Math.sin(animT * 0.7) * 0.05;
      lHipX = sw * 0.42;
      rHipX = -sw * 0.42;
      lKnX = Math.max(0.06, -Math.cos(ph) * 0.65 + 0.18);
      rKnX = Math.max(0.06, Math.cos(ph) * 0.65 + 0.18);
      lAnX = -lHipX * 0.35;
      rAnX = -rHipX * 0.35;
      lShX = -sw * 0.32;
      rShX = sw * 0.32;
      lElX = -0.3 - Math.max(0, -sw) * 0.24;
      rElX = -0.3 - Math.max(0, sw) * 0.24;
    } else if (state === "sitting_down") {
      sitTimer = Math.min(1, sitTimer + safeDt / 1.5);
      const e = sitTimer * sitTimer * (3 - 2 * sitTimer);
      const lean = Math.sin(sitTimer * Math.PI) * 0.24;
      hy = THREE.MathUtils.lerp(0.86, seatHeight + 0.068, e);
      hz = THREE.MathUtils.lerp(0, -0.03, e);
      spX = 0.09 + lean;
      chX = 0.05 + lean * 0.3;
      lHipX = rHipX = THREE.MathUtils.lerp(-0.04, -1.44, e);
      lKnX = rKnX = THREE.MathUtils.lerp(0.08, 1.44, e);
      lAnX = rAnX = 0;
      lShX = rShX = THREE.MathUtils.lerp(-0.06, -0.44, e);
      lElX = rElX = THREE.MathUtils.lerp(-0.24, -0.76, e);
      lShZ = THREE.MathUtils.lerp(0.07, -0.05, e);
      rShZ = THREE.MathUtils.lerp(-0.07, 0.05, e);
      if (sitTimer >= 1) state = "seated";
    } else if (state === "seated") {
      hy = seatHeight + 0.068;
      hz = -0.03;
      spX = 0.09;
      chX = 0.06 + breath * 0.014;
      hdY = Math.sin(animT * 0.48) * 0.22;
      lHipX = rHipX = -1.44;
      lKnX = rKnX = 1.44;
      lAnX = rAnX = 0;
      lShX = rShX = -0.44;
      lElX = rElX = -0.76;
      lShZ = -0.05;
      rShZ = 0.05;
    }

    let openAmt = 0;
    if (talking) {
      const gate = Math.sin(animT * 2.3) > -0.35 ? 1 : 0;
      const syl = Math.max(
        0,
        Math.sin(animT * 13.5) * 0.55 +
          Math.sin(animT * 21.7) * 0.35 +
          Math.sin(animT * 7.2) * 0.3,
      );
      openAmt = gate * Math.min(1, syl * 0.95);
      hdX += Math.sin(animT * 4.8) * 0.04;
      hdZ += Math.sin(animT * 3.1) * 0.03;
      if (state === 'seated') {
        spX += 0.025 + Math.sin(animT * 2.1) * 0.01;
        lShX -= 0.09 + Math.sin(animT * 2.5) * 0.04;
        lElX -= 0.12 + Math.cos(animT * 3.0) * 0.05;
        rShX -= 0.08 + Math.cos(animT * 2.3) * 0.03;
        rElX -= 0.10 + Math.sin(animT * 2.8) * 0.04;
      }
    }

    mouthDisc.visible = openAmt > 0.03;
    mouthDisc.scale.y = damp(
      mouthDisc.scale.y,
      0.05 + openAmt * 0.72,
      Math.min(1, safeDt * 24),
    );
    jawPivot.rotation.x = damp(
      jawPivot.rotation.x,
      openAmt * 0.14,
      Math.min(1, safeDt * 22),
    );

    hips.position.set(
      damp(hips.position.x, hx, k),
      damp(hips.position.y, hy, k),
      damp(hips.position.z, hz, k),
    );
    hips.rotation.y = damp(hips.rotation.y, hRotY, k);
    spine.rotation.x = damp(spine.rotation.x, spX, k);
    chest.rotation.x = damp(chest.rotation.x, chX, k);
    head.rotation.set(
      damp(head.rotation.x, hdX, k),
      damp(head.rotation.y, hdY, k),
      damp(head.rotation.z, hdZ, k),
    );

    lL.hip.rotation.x = damp(lL.hip.rotation.x, lHipX, k);
    lL.kn.rotation.x = damp(lL.kn.rotation.x, lKnX, k);
    lL.an.rotation.x = damp(lL.an.rotation.x, lAnX, k);
    rL.hip.rotation.x = damp(rL.hip.rotation.x, rHipX, k);
    rL.kn.rotation.x = damp(rL.kn.rotation.x, rKnX, k);
    rL.an.rotation.x = damp(rL.an.rotation.x, rAnX, k);

    lA.sh.rotation.set(
      damp(lA.sh.rotation.x, lShX, k),
      0,
      damp(lA.sh.rotation.z, lShZ, k),
    );
    lA.el.rotation.x = damp(lA.el.rotation.x, lElX, k);
    rA.sh.rotation.set(
      damp(rA.sh.rotation.x, rShX, k),
      0,
      damp(rA.sh.rotation.z, rShZ, k),
    );
    rA.el.rotation.x = damp(rA.el.rotation.x, rElX, k);
  }

  function dispose() {
    group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
    });
    [
      tx.faceMap,
      tx.torsoMap,
      tx.sleeveMap,
      tx.knitBump,
      tx.cuffMap,
      tx.pantsMap,
    ].forEach((t) => t.dispose());
    [
      skinMat,
      mouthMat,
      hairMat,
      torsoMat,
      sleeveMat,
      cuffMat,
      pantsMat,
      handMat,
      shoeMat,
    ].forEach((m) => m.dispose());
  }

  return {
    group,
    joints,
    setState,
    getState: () => state,
    setTalking: (active: boolean) => {
      talking = active;
    },
    isTalking: () => talking,
    update,
    dispose,
  };
}
