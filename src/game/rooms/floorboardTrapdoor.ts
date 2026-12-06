import * as THREE from "three";
import { soundManager } from "../core/soundManager";

// Paste your own recorded plank audio path here (e.g. '/audio/plank.mp3')
export const PLANK_SOUND_URL = "./JirJir2.mp3";

export type PlankId =
  | "plank_01"
  | "plank_02"
  | "plank_03"
  | "plank_04"
  | "plank_05"
  | "plank_06"
  | "plank_07"
  | "plank_08"
  | "plank_09"
  | "plank_10"
  | "plank_11"
  | "plank_12"
  | "plank_13"
  | "plank_14"
  | "plank_15"
  | "plank_16";

export type SymType =
  | "moon"
  | "mask1"
  | "clock"
  | "blade1"
  | "dbl1"
  | "eye"
  | "sun1"
  | "key"
  | "mask2"
  | "sun2"
  | "dbl2"
  | "hourglass"
  | "star"
  | "scales"
  | "chains"
  | "lock";

export interface FloorboardPlankHandle {
  id: PlankId;
  symbol: SymType;
  row: "top" | "bottom";
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  isOpen: boolean;
}

export interface FloorboardTrapdoorOptions {
  roomWidth?: number;
  roomDepth?: number;
  trapdoorOffsetX?: number;
  trapdoorOffsetZ?: number;
}

export interface FloorboardTrapdoorController {
  floorGroup: THREE.Group;
  planks: Record<PlankId, FloorboardPlankHandle>;
  cavityAnchor: THREE.Group;
  crowbarMesh: THREE.Group;
  setPlankOpen: (id: PlankId, open: boolean, silent?: boolean) => void;
  togglePlank: (id: PlankId) => boolean;
  setAllOpen: (open: boolean, silent?: boolean) => void;
  onPointerClick: (raycaster: THREE.Raycaster) => PlankId | null;
  update: (dt: number) => void;
  dispose: () => void;
}

const SYMS: readonly SymType[] = [
  "moon",
  "mask1",
  "clock",
  "blade1",
  "dbl1",
  "eye",
  "sun1",
  "key",
  "mask2",
  "sun2",
  "dbl2",
  "hourglass",
  "star",
  "scales",
  "chains",
  "lock",
];

const IDS: readonly PlankId[] = [
  "plank_01",
  "plank_02",
  "plank_03",
  "plank_04",
  "plank_05",
  "plank_06",
  "plank_07",
  "plank_08",
  "plank_09",
  "plank_10",
  "plank_11",
  "plank_12",
  "plank_13",
  "plank_14",
  "plank_15",
  "plank_16",
];

function playPlankSound(
  target: THREE.Object3D,
  open: boolean,
  detuneOffsetCents = 0,
): void {
  soundManager.playOnObject("floorboard_plank", target, {
    url: PLANK_SOUND_URL || undefined,
    profile: "floorboard_wood",
    fallback: "floorboard_wood",
    volumeScale: open ? 1.0 : 0.86,
    detuneOffsetCents: detuneOffsetCents + (open ? 0 : -60),
  });
}

const h01 = (s: number) => {
  const x = Math.sin(s * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

function makeTex(
  w: number,
  h: number,
  fn: (c: CanvasRenderingContext2D) => void,
  color = true,
  rep = true,
) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  fn(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = rep ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = 8;
  return t;
}

function dagger(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  sc: number,
  rot = 0,
) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(sc, sc);
  c.beginPath();
  c.moveTo(0, -64);
  c.lineTo(13, 10);
  c.lineTo(0, 18);
  c.lineTo(-13, 10);
  c.closePath();
  c.stroke();
  c.beginPath();
  c.moveTo(0, -52);
  c.lineTo(0, 12);
  c.moveTo(-26, 15);
  c.quadraticCurveTo(0, 22, 26, 15);
  c.moveTo(0, 18);
  c.lineTo(0, 52);
  c.stroke();
  c.beginPath();
  c.arc(0, 58, 6.5, 0, Math.PI * 2);
  c.stroke();
  c.restore();
}

function drawSym(
  c: CanvasRenderingContext2D,
  sym: SymType,
  cx: number,
  cy: number,
  sc: number,
  col: string,
  lw: number,
) {
  c.save();
  c.translate(cx, cy);
  c.scale(sc, sc);
  c.strokeStyle = col;
  c.fillStyle = col;
  c.lineWidth = lw;
  c.lineCap = "round";
  c.lineJoin = "round";

  if (sym === "moon") {
    const a1 = 0.42 * Math.PI,
      a2 = 1.58 * Math.PI;
    c.beginPath();
    c.arc(6, 0, 54, a1, a2);
    c.quadraticCurveTo(-22, 0, 6 + Math.cos(a1) * 54, Math.sin(a1) * 54);
    c.closePath();
    c.stroke();
  } else if (sym === "mask1" || sym === "mask2") {
    const s = sym === "mask1";
    c.beginPath();
    c.moveTo(-44, -44);
    c.quadraticCurveTo(0, -56, 44, -44);
    c.quadraticCurveTo(50, 18, 0, 58);
    c.quadraticCurveTo(-50, 18, -44, -44);
    c.closePath();
    c.stroke();
    c.beginPath();
    c.ellipse(-18, -10, 11, 7, s ? -0.18 : 0.14, 0, Math.PI * 2);
    c.ellipse(18, -10, 11, 7, s ? 0.18 : -0.14, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    if (s) {
      c.moveTo(-20, 30);
      c.quadraticCurveTo(0, 15, 20, 30);
    } else {
      c.moveTo(-22, 20);
      c.quadraticCurveTo(0, 38, 22, 20);
    }
    c.stroke();
  } else if (sym === "clock") {
    c.beginPath();
    c.arc(0, 0, 56, 0, Math.PI * 2);
    c.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2,
        r = i % 3 === 0 ? 40 : 46;
      c.beginPath();
      c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      c.lineTo(Math.cos(a) * 54, Math.sin(a) * 54);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(0, 8);
    c.lineTo(0, -40);
    c.moveTo(0, 4);
    c.lineTo(25, -16);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, 5.5, 0, Math.PI * 2);
    c.fill();
  } else if (sym === "blade1") {
    dagger(c, 0, 0, 1, 0);
  } else if (sym === "dbl1") {
    dagger(c, -22, 0, 0.82, 0);
    dagger(c, 22, 0, 0.82, Math.PI);
  } else if (sym === "dbl2") {
    dagger(c, -10, -14, 0.78, 0.85);
    dagger(c, 10, 18, 0.78, 0.85);
  } else if (sym === "eye") {
    c.beginPath();
    c.moveTo(-60, 0);
    c.quadraticCurveTo(0, -40, 60, 0);
    c.quadraticCurveTo(0, 40, -60, 0);
    c.closePath();
    c.stroke();
    c.beginPath();
    c.arc(0, 0, 21, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, 7, 0, Math.PI * 2);
    c.fill();
  } else if (sym === "sun1" || sym === "sun2") {
    const n = sym === "sun1" ? 12 : 10;
    c.beginPath();
    c.arc(0, 0, 24, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, 11, 0, Math.PI * 2);
    c.stroke();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2,
        r = i % 2 === 0 ? 58 : 46;
      c.beginPath();
      c.moveTo(Math.cos(a) * 28, Math.sin(a) * 28);
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      c.stroke();
    }
  } else if (sym === "key") {
    c.beginPath();
    c.arc(0, -34, 22, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(0, -34, 9, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.moveTo(0, -12);
    c.lineTo(0, 58);
    c.moveTo(0, 34);
    c.lineTo(22, 34);
    c.moveTo(0, 50);
    c.lineTo(18, 50);
    c.stroke();
  } else if (sym === "hourglass") {
    c.beginPath();
    c.moveTo(-36, -54);
    c.lineTo(36, -54);
    c.moveTo(-36, 54);
    c.lineTo(36, 54);
    c.moveTo(-28, -54);
    c.bezierCurveTo(-28, -12, -5, -8, -4, 0);
    c.bezierCurveTo(-5, 8, -28, 12, -28, 54);
    c.moveTo(28, -54);
    c.bezierCurveTo(28, -12, 5, -8, 4, 0);
    c.bezierCurveTo(5, 8, 28, 12, 28, 54);
    c.stroke();
    c.beginPath();
    c.moveTo(-16, 48);
    c.lineTo(0, 26);
    c.lineTo(16, 48);
    c.closePath();
    c.fill();
  } else if (sym === "star") {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 58 : 24,
        a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath();
    c.stroke();
  } else if (sym === "scales") {
    c.beginPath();
    c.moveTo(0, -48);
    c.lineTo(0, 52);
    c.moveTo(-26, 52);
    c.lineTo(26, 52);
    c.moveTo(-46, -28);
    c.lineTo(46, -28);
    c.moveTo(-42, -28);
    c.lineTo(-56, 12);
    c.lineTo(-28, 12);
    c.closePath();
    c.moveTo(42, -28);
    c.lineTo(28, 12);
    c.lineTo(56, 12);
    c.closePath();
    c.stroke();
  } else if (sym === "chains") {
    [-36, 0, 36].forEach((ly, i) => {
      c.beginPath();
      c.ellipse(0, ly, i === 1 ? 12 : 17, 22, 0, 0, Math.PI * 2);
      c.stroke();
    });
  } else if (sym === "lock") {
    c.beginPath();
    c.arc(0, -24, 24, Math.PI, 0);
    c.lineTo(24, -4);
    c.moveTo(-24, -24);
    c.lineTo(-24, -4);
    c.stroke();
    c.strokeRect(-36, -4, 72, 58);
    c.beginPath();
    c.arc(0, 18, 8, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.moveTo(0, 24);
    c.lineTo(0, 42);
    c.stroke();
  }
  c.restore();
}

export function createFloorboardTrapdoor(
  options: FloorboardTrapdoorOptions = {},
): FloorboardTrapdoorController {
  const floorGroup = new THREE.Group();
  floorGroup.name = "BedroomParquet16PlankTrapdoor";
  const texList: THREE.Texture[] = [];
  const matList: THREE.Material[] = [];

  const IW = 1.92,
    IL = 1.38,
    FW = 0.068;
  const OW = IW + FW * 2,
    OL = IL + FW * 2,
    DEPTH = 0.26;
  const roomWidth = Math.max(OW + 0.2, options.roomWidth ?? 6.0);
  const roomDepth = Math.max(OL + 0.2, options.roomDepth ?? 6.0);
  const halfRoomW = roomWidth / 2;
  const halfRoomD = roomDepth / 2;
  const BED_Y = -0.005,
    FTOP = 0.008,
    TROUGH = 0.11;
  const PW = IW / 8 - 0.012,
    PL = (IL - TROUGH) / 2 - 0.014,
    PH = 0.026;

  const maxOffsetX = Math.max(0, halfRoomW - OW / 2 - 0.05);
  const maxOffsetZ = Math.max(0, halfRoomD - OL / 2 - 0.05);
  const bayOffsetX = THREE.MathUtils.clamp(
    options.trapdoorOffsetX ?? 0,
    -maxOffsetX,
    maxOffsetX,
  );
  const bayOffsetZ = THREE.MathUtils.clamp(
    options.trapdoorOffsetZ ?? 0,
    -maxOffsetZ,
    maxOffsetZ,
  );

  // Parquet & AO Maps
  const pMap = makeTex(512, 512, (c) => {
    c.fillStyle = "#120b07";
    c.fillRect(0, 0, 512, 512);
    for (let r = 0; r < 8; r++)
      for (let col = -1; col <= 4; col++) {
        const x = col * 128 + (r % 2) * 64,
          y = r * 64,
          s = r * 29 + col * 17;
        const tn = Math.floor(h01(s) * 18);
        c.fillStyle = `rgb(${46 + tn},${31 + Math.floor(tn * 0.7)},${21 + Math.floor(tn * 0.5)})`;
        c.fillRect(x + 2, y + 2, 124, 60);
        for (let g = 0; g < 12; g++) {
          c.strokeStyle =
            g % 3 === 0 ? "rgba(12,7,4,0.44)" : "rgba(98,68,45,0.16)";
          const gy = y + 4 + h01(s + g * 3.1) * 56;
          c.beginPath();
          c.moveTo(x + 2, gy);
          c.lineTo(x + 126, gy);
          c.stroke();
        }
        c.strokeStyle = "rgba(0,0,0,0.86)";
        c.lineWidth = 2;
        c.strokeRect(x + 1, y + 1, 126, 62);
      }
  });
  const pBump = makeTex(
    256,
    256,
    (c) => {
      c.fillStyle = "#909090";
      c.fillRect(0, 0, 256, 256);
      for (let r = 0; r < 8; r++)
        for (let col = -1; col <= 4; col++) {
          c.strokeStyle = "#141414";
          c.lineWidth = 2;
          c.strokeRect(col * 64 + (r % 2) * 32 + 1, r * 32 + 1, 62, 30);
        }
    },
    false,
  );
  const cavTex = makeTex(
    256,
    256,
    (c) => {
      c.fillStyle = "#140f0b";
      c.fillRect(0, 0, 256, 256);
      const g = c.createRadialGradient(128, 128, 28, 128, 128, 158);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(0,0,0,0.92)");
      c.fillStyle = g;
      c.fillRect(0, 0, 256, 256);
    },
    true,
    false,
  );
  const aoTex = makeTex(
    256,
    256,
    (c) => {
      c.strokeStyle = "rgba(0,0,0,0.72)";
      c.lineWidth = 24;
      c.filter = "blur(8px)";
      c.strokeRect(24, 24, 208, 208);
    },
    true,
    false,
  );
  texList.push(pMap, pBump, cavTex, aoTex);

  const pMat = new THREE.MeshStandardMaterial({
    map: pMap,
    bumpMap: pBump,
    bumpScale: 0.009,
    roughness: 0.72,
  });
  const fMat = new THREE.MeshStandardMaterial({
    color: 0x1a110b,
    bumpMap: pBump,
    bumpScale: 0.012,
    roughness: 0.86,
  });
  const cMat = new THREE.MeshStandardMaterial({ map: cavTex, roughness: 0.98 });
  const aMat = new THREE.MeshBasicMaterial({
    map: aoTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.85,
  });
  const sMat = new THREE.MeshStandardMaterial({
    color: 0x1f140d,
    roughness: 0.9,
  });
  matList.push(pMat, fMat, cMat, aMat, sMat);

  // 4 Flush Non-Overlapping Parquet Slabs (ZERO Z-Fighting, exact room width/depth fit)
  const cxCut = OW / 2 + 0.002,
    czCut = OL / 2 + 0.002;
  const holeX0 = bayOffsetX - cxCut;
  const holeX1 = bayOffsetX + cxCut;
  const holeZ0 = bayOffsetZ - czCut;
  const holeZ1 = bayOffsetZ + czCut;

  const slab = (x0: number, x1: number, z0: number, z1: number) => {
    const w = x1 - x0;
    const d = z1 - z0;
    if (w <= 0.001 || d <= 0.001) return;
    const geo = new THREE.BoxGeometry(w, 0.04, d);
    const uv = geo.getAttribute("uv"),
      pos = geo.getAttribute("position");
    const cx = (x0 + x1) / 2,
      cz = (z0 + z1) / 2;
    for (let i = 0; i < pos.count; i++)
      uv.setXY(i, (pos.getX(i) + cx) / 1.5, (pos.getZ(i) + cz) / 1.5);
    const m = new THREE.Mesh(geo, pMat);
    m.position.set(cx, -0.02, cz);
    m.receiveShadow = true;
    floorGroup.add(m);
  };
  slab(-halfRoomW, halfRoomW, -halfRoomD, holeZ0);
  slab(-halfRoomW, halfRoomW, holeZ1, halfRoomD);
  slab(-halfRoomW, holeX0, holeZ0, holeZ1);
  slab(holeX1, halfRoomW, holeZ0, holeZ1);

  const trapdoorBayGroup = new THREE.Group();
  trapdoorBayGroup.name = "TrapdoorBayGroup";
  trapdoorBayGroup.position.set(bayOffsetX, 0, bayOffsetZ);
  floorGroup.add(trapdoorBayGroup);

  const aoCollar = new THREE.Mesh(
    new THREE.PlaneGeometry(OW + 0.34, OL + 0.34),
    aMat,
  );
  aoCollar.rotation.x = -Math.PI / 2;
  aoCollar.position.y = 0.0015;
  trapdoorBayGroup.add(aoCollar);

  // Thick Dark Transition Frame & Deep AO Cavity
  const fH = DEPTH + FTOP,
    fY = FTOP - fH / 2;
  const box = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), fMat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    trapdoorBayGroup.add(m);
  };
  box(OW, fH, FW, 0, fY, -(IL + FW) / 2);
  box(OW, fH, FW, 0, fY, +(IL + FW) / 2);
  box(FW, fH, IL, -(IW + FW) / 2, fY, 0);
  box(FW, fH, IL, +(IW + FW) / 2, fY, 0);
  box(IW, DEPTH - 0.055, TROUGH - 0.01, 0, -DEPTH / 2 - 0.028, 0);
  box(IW, 0.032, 0.045, 0, BED_Y - PH - 0.016, -IL / 2 + 0.023);
  box(IW, 0.032, 0.045, 0, BED_Y - PH - 0.016, +IL / 2 - 0.023);

  const cavFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(IW + 0.02, IL + 0.02),
    cMat,
  );
  cavFloor.rotation.x = -Math.PI / 2;
  cavFloor.position.y = -DEPTH;
  cavFloor.receiveShadow = true;
  trapdoorBayGroup.add(cavFloor);

  const cavityAnchor = new THREE.Group();
  cavityAnchor.name = "TrapdoorCavityAnchor";
  cavityAnchor.position.set(0, -DEPTH + 0.005, 0);
  trapdoorBayGroup.add(cavityAnchor);

  // 16 Pivot-Rigged Carved Oak Planks (plank_01 .. plank_16)
  const planks = {} as Record<PlankId, FloorboardPlankHandle>;
  const targetAngles = {} as Record<PlankId, number>;

  IDS.forEach((id, idx) => {
    const sym = SYMS[idx],
      row = idx < 8 ? "top" : "bottom",
      col = idx % 8;
    const map = makeTex(
      256,
      768,
      (c) => {
        const tn = (idx % 4) * 5;
        c.fillStyle = `rgb(${56 + tn},${39 + tn},${26 + Math.floor(tn * 0.7)})`;
        c.fillRect(0, 0, 256, 768);
        for (let g = 0; g < 32; g++) {
          const gx = h01(idx * 37 + g * 3.1) * 256;
          c.strokeStyle =
            g % 3 === 0 ? "rgba(14,8,5,0.48)" : "rgba(122,88,58,0.18)";
          c.lineWidth = 1.5;
          c.beginPath();
          c.moveTo(gx, 0);
          c.lineTo(gx, 768);
          c.stroke();
        }
        c.strokeStyle = "rgba(0,0,0,0.82)";
        c.lineWidth = 8;
        c.strokeRect(2, 2, 252, 764);
        drawSym(c, sym, 130.5, 370.5, 1.32, "rgba(158,120,82,0.42)", 7.2);
        drawSym(c, sym, 128, 368, 1.32, "rgba(10,5,3,0.96)", 6.2);
      },
      true,
      false,
    );

    const bump = makeTex(
      256,
      768,
      (c) => {
        c.fillStyle = "#9a9a9a";
        c.fillRect(0, 0, 256, 768);
        drawSym(c, sym, 130, 370, 1.32, "#e2e2e2", 8);
        drawSym(c, sym, 128, 368, 1.32, "#0c0c0c", 6.8);
      },
      false,
      false,
    );
    texList.push(map, bump);

    const topMat = new THREE.MeshStandardMaterial({
      map,
      bumpMap: bump,
      bumpScale: 0.018,
      roughness: 0.72,
    });
    matList.push(topMat);

    const pivot = new THREE.Group();
    pivot.name = `pivot_${id}`;
    pivot.position.set(
      -IW / 2 + (IW / 8) * (col + 0.5),
      BED_Y,
      row === "top" ? -IL / 2 + 0.006 : TROUGH / 2 + 0.006,
    );
    trapdoorBayGroup.add(pivot);

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(PW, PH, PL), [
      sMat,
      sMat,
      topMat,
      sMat,
      sMat,
      sMat,
    ]);
    mesh.name = id;
    mesh.position.set(0, -PH / 2, PL / 2);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { isTrapdoorPlank: true, plankId: id, symbol: sym };
    pivot.add(mesh);

    planks[id] = { id, symbol: sym, row, pivot, mesh, isOpen: false };
    targetAngles[id] = 0;
  });

  // Forged Iron Crowbar resting nearby on parquet
  const crowbarMesh = new THREE.Group();
  crowbarMesh.name = "CrowbarProp";
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x3b2c25,
    roughness: 0.72,
    metalness: 0.78,
  });
  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0x736c66,
    roughness: 0.42,
    metalness: 0.88,
  });
  matList.push(ironMat, edgeMat);

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.38, 0.012, 0),
    new THREE.Vector3(-0.1, 0.016, 0.006),
    new THREE.Vector3(0.2, 0.018, -0.005),
    new THREE.Vector3(0.38, 0.072, -0.045),
  ]);
  const shaft = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 16, 0.013, 8, false),
    ironMat,
  );
  shaft.castShadow = true;
  crowbarMesh.add(shaft);
  const chisel = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.008, 0.042),
    edgeMat,
  );
  chisel.position.set(-0.42, 0.009, 0);
  chisel.rotation.z = 0.08;
  crowbarMesh.add(chisel);

  [-0.014, 0.014].forEach((dz) => {
    const p = new THREE.Mesh(
      new THREE.BoxGeometry(0.068, 0.009, 0.014),
      edgeMat,
    );
    p.position.set(0.39, 0.082, -0.048 + dz);
    p.rotation.z = 0.72;
    crowbarMesh.add(p);
  });

  crowbarMesh.position.set(0.32, 0, -OL / 2 - 0.24);
  crowbarMesh.rotation.y = 0.08;
  trapdoorBayGroup.add(crowbarMesh);

  const setPlankOpen = (id: PlankId, open: boolean, silent = false) => {
    if (planks[id].isOpen === open) return;
    planks[id].isOpen = open;
    targetAngles[id] = open ? -1.22 : 0;
    if (!silent) playPlankSound(planks[id].mesh, open);
  };

  const togglePlank = (id: PlankId) => {
    const next = !planks[id].isOpen;
    setPlankOpen(id, next, false);
    return next;
  };

  const setAllOpen = (open: boolean, silent = false) => {
    let ch = false;
    IDS.forEach((id) => {
      if (planks[id].isOpen !== open) ch = true;
      setPlankOpen(id, open, true);
    });
    if (ch && !silent) playPlankSound(cavityAnchor, open, -110);
  };

  const onPointerClick = (raycaster: THREE.Raycaster): PlankId | null => {
    const hits = raycaster.intersectObjects(
      IDS.map((id) => planks[id].mesh),
      false,
    );
    const id = hits[0]?.object.userData?.plankId as PlankId | undefined;
    if (!id) return null;
    togglePlank(id);
    return id;
  };

  const update = (dt: number) => {
    const k = Math.min(1, dt * 6.8);
    IDS.forEach((id) => {
      planks[id].pivot.rotation.x +=
        (targetAngles[id] - planks[id].pivot.rotation.x) * k;
    });
  };

  const dispose = () => {
    soundManager.detachFromObject(floorGroup);
    floorGroup.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
    });
    texList.forEach((t) => t.dispose());
    matList.forEach((m) => m.dispose());
  };

  return {
    floorGroup,
    planks,
    cavityAnchor,
    crowbarMesh,
    setPlankOpen,
    togglePlank,
    setAllOpen,
    onPointerClick,
    update,
    dispose,
  };
}
