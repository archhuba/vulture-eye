import * as THREE from 'three';
import type { ProceduralTexturePack } from './textures';

export const TOTAL_JIGSAW_PIECES = 14;
export const STARTER_JIGSAW_PIECES = 11;

export interface CollectedScrapsMask {
  scrap1: boolean; // Piece A: "قفسه ۳" (Bookshelf 3)
  scrap2: boolean; // Piece B: "طبقه ۲" (Shelf 2)
  scrap3: boolean; // Piece C: "کتاب ۷" (Book 7)
}

export interface JigsawCallbacks {
  onSelectPiece: (pieceIdx: number | null) => void;
  onGrab: () => void;
  onRotate: () => void;
  onSnap: (
    snappedCount: number,
    solved: boolean,
    criticalCoordsConnected: boolean,
    keyRowConnected: boolean,
  ) => void;
}

export interface JigsawStage {
  root: THREE.Group;
  open: (collectedScraps: CollectedScrapsMask, alreadySolved: boolean) => void;
  close: () => void;
  isOpen: () => boolean;
  getSnappedCount: () => number;
  getAvailableCount: () => number;
  getTotalCount: () => number;
  areCriticalCoordsConnected: () => boolean;
  isKeyRowConnected: () => boolean;
  getSelectedPieceIndex: () => number | null;
  handlePointerDown: (
    ndcX: number,
    ndcY: number,
    button: number,
  ) => boolean;
  handlePointerMove: (
    ndcX: number,
    ndcY: number,
    deltaPxX: number,
  ) => void;
  handlePointerUp: () => void;
  handleWheel: (deltaY: number, ndcX: number, ndcY: number) => void;
  rotateSelectedBy: (deltaRad: number) => void;
  update: (dt: number, aspect: number) => void;
  dispose: () => void;
}

type RequiredScrapKey = keyof CollectedScrapsMask | null;

interface TornPieceState {
  index: number;
  requiredScrap: RequiredScrapKey;
  isCriticalCoord: boolean;
  isKeyRow: boolean;
  available: boolean;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  faceMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshBasicMaterial;
  targetX: number;
  targetY: number;
  x: number;
  y: number;
  z: number;
  targetZ: number;
  rot: number;
  targetRot: number;
  locked: boolean;
  snapFlash: number;
  stackOrder: number;
}

// Slightly compact page scale on a generously sized lectern so all 14 smaller pieces
// sit comfortably on the left and right flanks and remain easy to drag & rotate.
const PAGE_W = 0.37;
const PAGE_H = 0.465;
const HALF_W = PAGE_W * 0.5;
const HALF_H = PAGE_H * 0.5;
const BOARD_BOUND_X = 0.505;
const BOARD_BOUND_Y = 0.305;
const SNAP_DIST = 0.044;
const SNAP_ANGLE_RAD = 0.42; // ~24 degrees tolerance for crisp, forgiving snapping

const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _planeNormal = new THREE.Vector3();
const _planeOrigin = new THREE.Vector3();
const _boardPlane = new THREE.Plane();
const _worldHit = new THREE.Vector3();
const _localHit = new THREE.Vector3();
const _invBoardMat = new THREE.Matrix4();

function normalizeAngle(rad: number): number {
  let a = (rad + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
}

/**
 * Deterministic multi-harmonic jagged tear offset so every interior AND exterior edge
 * reads as authentically hand-torn aged parchment with zero straight lines.
 */
function jaggedTear(seed: number, t: number, amp: number): number {
  const w1 = Math.sin(t * 19.7 + seed * 2.31) * 0.44;
  const w2 = Math.cos(t * 43.1 + seed * 5.87) * 0.28;
  const w3 = Math.sin(t * 79.3 + seed * 1.17) * 0.18;
  const w4 = Math.cos(t * 127.9 + seed * 8.43) * 0.1;
  return (w1 + w2 + w3 + w4) * amp;
}

/**
 * Builds the 14 interlocking jagged torn-page polygons in a 3-4-4-3 band layout aligned
 * precisely to the ruled rows & columns of buildArchivePageTexture():
 *
 * - Band 0 (Bottom, v: 0.000..0.250 — Row 4 + Footer): 3 starter pieces
 * - Band 1 (Key Row, v: 0.250..0.465 — دکتر کامران مهر): 4 pieces:
 *     - Col 0 (0.000..0.255): Missing Scrap 3 -> "کتاب ۷" (Book 7)   [critical]
 *     - Col 1 (0.255..0.465): Missing Scrap 2 -> "طبقه ۲" (Shelf 2)  [critical]
 *     - Col 2 (0.465..0.670): Missing Scrap 1 -> "قفسه ۳" (Shelf 3)  [critical]
 *     - Col 3 (0.670..1.000): Starter piece   -> "دکتر کامران مهر"   [keyRow]
 * - Band 2 (Upper-Mid, v: 0.465..0.706 — Rows 1 & 2): 4 starter pieces
 * - Band 3 (Top, v: 0.706..1.000 — Header + Row 0): 3 starter pieces
 *
 * All four outer edges are deeply torn and all four corners are obliquely ripped away
 * inside the safe blank margins so NO piece has a straight outer edge or 90-degree corner.
 */
function buildTornPagePolygons(): Array<{
  points: Array<[number, number]>;
  cx: number;
  cy: number;
  requiredScrap: RequiredScrapKey;
  isCriticalCoord: boolean;
  isKeyRow: boolean;
}> {
  const uCuts = [0.0, 0.255, 0.465, 0.67, 1.0];
  // 0 = bottom (canvas y=1280), 1 = top (canvas y=0)
  // v=0.250 -> y=960, v=0.465 -> y=685, v=0.706 -> y=376 (exact table row rules!)
  const vBands = [0.0, 0.25, 0.465, 0.706, 1.0];

  const uToX = (u: number) => -HALF_W + u * PAGE_W;
  const vToY = (v: number) => -HALF_H + v * PAGE_H;

  // Corner oblique-rip cutbacks (strictly inside blank margins so zero text is ever clipped)
  const CORNER_U = 0.068;
  const CORNER_V = 0.052;

  // Deeply jagged organic outer-perimeter curves (kept safely inside blank parchment margins)
  const outerLeftX = (v: number): number =>
    -HALF_W + 0.0115 + jaggedTear(211, v, 0.0098);
  const outerRightX = (v: number): number =>
    HALF_W - 0.0115 + jaggedTear(223, v, 0.0098);
  const outerBottomY = (u: number): number =>
    -HALF_H + 0.0105 + jaggedTear(239, u, 0.0086);
  const outerTopY = (u: number): number =>
    HALF_H - 0.0105 + jaggedTear(251, u, 0.0086);

  // Deterministic horizontal interior tear seam y(u) for band lines 1, 2, 3
  const hSeamY = (bandLine: 1 | 2 | 3, u: number): number => {
    const base = vToY(vBands[bandLine]);
    const seed = bandLine === 1 ? 29 : bandLine === 2 ? 47 : 63;
    return base + jaggedTear(seed, u, 0.0092);
  };

  // Deterministic vertical interior tear seam x(v) for column cuts 1, 2, 3
  const vSeamX = (cutIdx: 1 | 2 | 3, v: number): number => {
    const base = uToX(uCuts[cutIdx]);
    if (cutIdx === 1) {
      return base + jaggedTear(13, v, 0.0086);
    }
    if (cutIdx === 3) {
      return base + jaggedTear(37, v, 0.0086);
    }
    const localT = THREE.MathUtils.clamp(
      (v - vBands[1]) / (vBands[3] - vBands[1]),
      0,
      1,
    );
    return base + jaggedTear(71, localT, 0.0082);
  };

  // Exact shared corner/intersection coordinates so neighbors interlock with zero gaps
  const hEndpointX = (u: number, bandLine: 1 | 2 | 3): number => {
    if (Math.abs(u) < 1e-4) return outerLeftX(vBands[bandLine]);
    if (Math.abs(u - 1) < 1e-4) return outerRightX(vBands[bandLine]);
    if (Math.abs(u - uCuts[1]) < 1e-4) return vSeamX(1, vBands[bandLine]);
    if (Math.abs(u - uCuts[2]) < 1e-4 && bandLine === 2) return vSeamX(2, vBands[bandLine]);
    if (Math.abs(u - uCuts[3]) < 1e-4) return vSeamX(3, vBands[bandLine]);
    return uToX(u);
  };

  const vEndpointY = (v: number, cutIdx: 1 | 2 | 3): number => {
    if (Math.abs(v) < 1e-4) return outerBottomY(uCuts[cutIdx]);
    if (Math.abs(v - 1) < 1e-4) return outerTopY(uCuts[cutIdx]);
    if (Math.abs(v - vBands[1]) < 1e-4) return hSeamY(1, uCuts[cutIdx]);
    if (Math.abs(v - vBands[2]) < 1e-4) return hSeamY(2, uCuts[cutIdx]);
    if (Math.abs(v - vBands[3]) < 1e-4) return hSeamY(3, uCuts[cutIdx]);
    return vToY(v);
  };

  // Sample horizontal interior seam segment from u0 to u1 (shares exact vertices across neighbors)
  const sampleHSeam = (
    bandLine: 1 | 2 | 3,
    u0: number,
    u1: number,
    reverse = false,
  ): Array<[number, number]> => {
    const steps = 7;
    const xStart = hEndpointX(u0, bandLine);
    const xEnd = hEndpointX(u1, bandLine);
    const pts: Array<[number, number]> = [];
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      const u = u0 + (u1 - u0) * f;
      const x = xStart + (xEnd - xStart) * f;
      pts.push([x, hSeamY(bandLine, u)]);
    }
    return reverse ? pts.reverse() : pts;
  };

  // Sample vertical interior seam segment from v0 to v1
  const sampleVSeam = (
    cutIdx: 1 | 2 | 3,
    v0: number,
    v1: number,
    reverse = false,
  ): Array<[number, number]> => {
    const steps = 7;
    const yStart = vEndpointY(v0, cutIdx);
    const yEnd = vEndpointY(v1, cutIdx);
    const pts: Array<[number, number]> = [];
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      const v = v0 + (v1 - v0) * f;
      const y = yStart + (yEnd - yStart) * f;
      pts.push([vSeamX(cutIdx, v), y]);
    }
    return reverse ? pts.reverse() : pts;
  };

  // Sample jagged outer horizontal edge (bottom or top)
  const sampleOuterH = (
    side: 'bottom' | 'top',
    u0: number,
    u1: number,
    xStart: number,
    xEnd: number,
  ): Array<[number, number]> => {
    const steps = 7;
    const evalY = side === 'bottom' ? outerBottomY : outerTopY;
    const pts: Array<[number, number]> = [];
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      const u = u0 + (u1 - u0) * f;
      const x = xStart + (xEnd - xStart) * f;
      pts.push([x, evalY(u)]);
    }
    return pts;
  };

  // Sample jagged outer vertical edge (left or right)
  const sampleOuterV = (
    side: 'left' | 'right',
    v0: number,
    v1: number,
    yStart: number,
    yEnd: number,
  ): Array<[number, number]> => {
    const steps = 7;
    const evalX = side === 'left' ? outerLeftX : outerRightX;
    const pts: Array<[number, number]> = [];
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      const v = v0 + (v1 - v0) * f;
      const y = yStart + (yEnd - yStart) * f;
      pts.push([evalX(v), y]);
    }
    return pts;
  };

  // Sample an irregular oblique torn-corner rip between two outer-edge anchor points
  // so none of the 4 outer corner pieces has a giveaway 90-degree corner.
  const sampleCornerRip = (
    p0: [number, number],
    p1: [number, number],
    seed: number,
  ): Array<[number, number]> => {
    const steps = 4;
    const dx = p1[0] - p0[0];
    const dy = p1[1] - p0[1];
    const len = Math.max(1e-4, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;
    const pts: Array<[number, number]> = [];
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      const env = Math.sin(f * Math.PI);
      const jitter = s === 0 || s === steps ? 0 : jaggedTear(seed, f, 0.0055) * env;
      pts.push([p0[0] + dx * f + nx * jitter, p0[1] + dy * f + ny * jitter]);
    }
    return pts;
  };

  const finalizePoly = (
    edges: Array<Array<[number, number]>>,
    requiredScrap: RequiredScrapKey,
    isCriticalCoord = false,
    isKeyRow = false,
  ) => {
    const combined: Array<[number, number]> = [];
    edges.forEach((e) => {
      for (let i = 0; i < e.length - 1; i++) {
        combined.push(e[i]);
      }
    });
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < combined.length; i++) {
      sx += combined[i][0];
      sy += combined[i][1];
    }
    return {
      points: combined,
      cx: sx / combined.length,
      cy: sy / combined.length,
      requiredScrap,
      isCriticalCoord,
      isKeyRow,
    };
  };

  const polygons: Array<{
    points: Array<[number, number]>;
    cx: number;
    cy: number;
    requiredScrap: RequiredScrapKey;
    isCriticalCoord: boolean;
    isKeyRow: boolean;
  }> = [];

  // Precomputed outer corner rip endpoints
  const blLeft: [number, number] = [outerLeftX(CORNER_V), vToY(CORNER_V)];
  const blBot: [number, number] = [uToX(CORNER_U), outerBottomY(CORNER_U)];
  const brBot: [number, number] = [uToX(1 - CORNER_U), outerBottomY(1 - CORNER_U)];
  const brRight: [number, number] = [outerRightX(CORNER_V), vToY(CORNER_V)];
  const trRight: [number, number] = [outerRightX(1 - CORNER_V), vToY(1 - CORNER_V)];
  const trTop: [number, number] = [uToX(1 - CORNER_U), outerTopY(1 - CORNER_U)];
  const tlTop: [number, number] = [uToX(CORNER_U), outerTopY(CORNER_U)];
  const tlLeft: [number, number] = [outerLeftX(1 - CORNER_V), vToY(1 - CORNER_V)];

  // ================= BAND 0: BOTTOM (v: 0.000 -> 0.250) — 3 STARTER PIECES =================
  // 0. Bottom-Left (u: 0 -> 0.255) — jagged bottom, jagged left, obliquely ripped BL corner
  polygons.push(
    finalizePoly(
      [
        sampleOuterH('bottom', CORNER_U, uCuts[1], blBot[0], vSeamX(1, 0)),
        sampleVSeam(1, vBands[0], vBands[1], false),
        sampleHSeam(1, uCuts[0], uCuts[1], true),
        sampleOuterV('left', vBands[1], CORNER_V, hSeamY(1, 0), blLeft[1]),
        sampleCornerRip(blLeft, blBot, 301),
      ],
      null,
    ),
  );

  // 1. Bottom-Center (u: 0.255 -> 0.670)
  polygons.push(
    finalizePoly(
      [
        sampleOuterH('bottom', uCuts[1], uCuts[3], vSeamX(1, 0), vSeamX(3, 0)),
        sampleVSeam(3, vBands[0], vBands[1], false),
        sampleHSeam(1, uCuts[2], uCuts[3], true),
        sampleHSeam(1, uCuts[1], uCuts[2], true),
        sampleVSeam(1, vBands[0], vBands[1], true),
      ],
      null,
    ),
  );

  // 2. Bottom-Right (u: 0.670 -> 1.000) — obliquely ripped BR corner
  polygons.push(
    finalizePoly(
      [
        sampleOuterH('bottom', uCuts[3], 1 - CORNER_U, vSeamX(3, 0), brBot[0]),
        sampleCornerRip(brBot, brRight, 307),
        sampleOuterV('right', CORNER_V, vBands[1], brRight[1], hSeamY(1, 1)),
        sampleHSeam(1, uCuts[3], uCuts[4], true),
        sampleVSeam(3, vBands[0], vBands[1], true),
      ],
      null,
    ),
  );

  // ============ BAND 1: KEY ROW — دکتر کامران مهر (v: 0.250 -> 0.465) — 4 PIECES ============
  // 3. Key Row Col 0 — MISSING SCRAP 3 ("کتاب ۷" / Book 7)
  polygons.push(
    finalizePoly(
      [
        sampleHSeam(1, uCuts[0], uCuts[1], false),
        sampleVSeam(1, vBands[1], vBands[2], false),
        sampleHSeam(2, uCuts[0], uCuts[1], true),
        sampleOuterV('left', vBands[2], vBands[1], hSeamY(2, 0), hSeamY(1, 0)),
      ],
      'scrap3',
      true,
      true,
    ),
  );

  // 4. Key Row Col 1 — MISSING SCRAP 2 ("طبقه ۲" / Shelf 2)
  polygons.push(
    finalizePoly(
      [
        sampleHSeam(1, uCuts[1], uCuts[2], false),
        sampleVSeam(2, vBands[1], vBands[2], false),
        sampleHSeam(2, uCuts[1], uCuts[2], true),
        sampleVSeam(1, vBands[1], vBands[2], true),
      ],
      'scrap2',
      true,
      true,
    ),
  );

  // 5. Key Row Col 2 — MISSING SCRAP 1 ("قفسه ۳" / Bookshelf 3)
  polygons.push(
    finalizePoly(
      [
        sampleHSeam(1, uCuts[2], uCuts[3], false),
        sampleVSeam(3, vBands[1], vBands[2], false),
        sampleHSeam(2, uCuts[2], uCuts[3], true),
        sampleVSeam(2, vBands[1], vBands[2], true),
      ],
      'scrap1',
      true,
      true,
    ),
  );

  // 6. Key Row Col 3 (Starter — "دکتر کامران مهر")
  polygons.push(
    finalizePoly(
      [
        sampleHSeam(1, uCuts[3], uCuts[4], false),
        sampleOuterV('right', vBands[1], vBands[2], hSeamY(1, 1), hSeamY(2, 1)),
        sampleHSeam(2, uCuts[3], uCuts[4], true),
        sampleVSeam(3, vBands[1], vBands[2], true),
      ],
      null,
      false,
      true,
    ),
  );

  // ============ BAND 2: UPPER-MID (v: 0.465 -> 0.706) — 4 STARTER PIECES ============
  // 7. Upper-Mid Col 0 (u: 0 -> 0.255)
  polygons.push(
    finalizePoly(
      [
        sampleHSeam(2, uCuts[0], uCuts[1], false),
        sampleVSeam(1, vBands[2], vBands[3], false),
        sampleHSeam(3, uCuts[0], uCuts[1], true),
        sampleOuterV('left', vBands[3], vBands[2], hSeamY(3, 0), hSeamY(2, 0)),
      ],
      null,
    ),
  );

  // 8. Upper-Mid Col 1 (u: 0.255 -> 0.465)
  polygons.push(
    finalizePoly(
      [
        sampleHSeam(2, uCuts[1], uCuts[2], false),
        sampleVSeam(2, vBands[2], vBands[3], false),
        sampleHSeam(3, uCuts[1], uCuts[2], true),
        sampleVSeam(1, vBands[2], vBands[3], true),
      ],
      null,
    ),
  );

  // 9. Upper-Mid Col 2 (u: 0.465 -> 0.670)
  polygons.push(
    finalizePoly(
      [
        sampleHSeam(2, uCuts[2], uCuts[3], false),
        sampleVSeam(3, vBands[2], vBands[3], false),
        sampleHSeam(3, uCuts[2], uCuts[3], true),
        sampleVSeam(2, vBands[2], vBands[3], true),
      ],
      null,
    ),
  );

  // 10. Upper-Mid Col 3 (u: 0.670 -> 1.000)
  polygons.push(
    finalizePoly(
      [
        sampleHSeam(2, uCuts[3], uCuts[4], false),
        sampleOuterV('right', vBands[2], vBands[3], hSeamY(2, 1), hSeamY(3, 1)),
        sampleHSeam(3, uCuts[3], uCuts[4], true),
        sampleVSeam(3, vBands[2], vBands[3], true),
      ],
      null,
    ),
  );

  // ================= BAND 3: TOP (v: 0.706 -> 1.000) — 3 STARTER PIECES =================
  // 11. Top-Left (u: 0 -> 0.255) — obliquely ripped TL corner
  polygons.push(
    finalizePoly(
      [
        sampleHSeam(3, uCuts[0], uCuts[1], false),
        sampleVSeam(1, vBands[3], vBands[4], false),
        sampleOuterH('top', uCuts[1], CORNER_U, vSeamX(1, 1), tlTop[0]),
        sampleCornerRip(tlTop, tlLeft, 313),
        sampleOuterV('left', 1 - CORNER_V, vBands[3], tlLeft[1], hSeamY(3, 0)),
      ],
      null,
    ),
  );

  // 12. Top-Center (u: 0.255 -> 0.670)
  polygons.push(
    finalizePoly(
      [
        sampleHSeam(3, uCuts[1], uCuts[2], false),
        sampleHSeam(3, uCuts[2], uCuts[3], false),
        sampleVSeam(3, vBands[3], vBands[4], false),
        sampleOuterH('top', uCuts[3], uCuts[1], vSeamX(3, 1), vSeamX(1, 1)),
        sampleVSeam(1, vBands[3], vBands[4], true),
      ],
      null,
    ),
  );

  // 13. Top-Right (u: 0.670 -> 1.000) — obliquely ripped TR corner
  polygons.push(
    finalizePoly(
      [
        sampleHSeam(3, uCuts[3], uCuts[4], false),
        sampleOuterV('right', vBands[3], 1 - CORNER_V, hSeamY(3, 1), trRight[1]),
        sampleCornerRip(trRight, trTop, 319),
        sampleOuterH('top', 1 - CORNER_U, uCuts[3], trTop[0], vSeamX(3, 1)),
        sampleVSeam(3, vBands[3], vBands[4], true),
      ],
      null,
    ),
  );

  return polygons;
}

export function createJigsawStage(
  camera: THREE.PerspectiveCamera,
  textures: ProceduralTexturePack,
  callbacks: JigsawCallbacks,
): JigsawStage {
  const root = new THREE.Group();
  root.position.set(0, 0.01, -0.82);
  root.visible = false;

  // Dedicated warm brass desk/lectern reading spotlight mounted on camera
  const lecternLight = new THREE.SpotLight(0xffe1b0, 0, 2.9, Math.PI / 2.45, 0.52, 1.2);
  lecternLight.position.set(0.18, 0.34, 0.44);
  const lightTarget = new THREE.Object3D();
  lightTarget.position.set(0, 0.01, -0.82);
  camera.add(lightTarget);
  lecternLight.target = lightTarget;
  camera.add(lecternLight);

  // Subtle fill light so leather & walnut lectern bevels read cleanly
  const fillLight = new THREE.PointLight(0xffcb88, 0, 2.2, 1.45);
  fillLight.position.set(-0.28, -0.18, -0.25);
  camera.add(fillLight);

  // --- Carved Walnut Reading Lectern Board & Dark Leather Blotter ---
  const walnutMat = new THREE.MeshStandardMaterial({
    map: textures.darkOakColor,
    bumpMap: textures.darkOakBump,
    bumpScale: 0.014,
    color: 0x3b2619,
    roughness: 0.72,
    metalness: 0.08,
  });
  const leatherBlotterMat = new THREE.MeshStandardMaterial({
    color: 0x1c1210,
    roughness: 0.86,
    metalness: 0.04,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0x9c7838,
    roughness: 0.36,
    metalness: 0.86,
  });

  const boardW = 1.16;
  const boardH = 0.72;
  const boardMesh = new THREE.Mesh(new THREE.BoxGeometry(boardW, boardH, 0.024), walnutMat);
  boardMesh.position.z = -0.016;
  root.add(boardMesh);

  // Inlaid leather writing blotter surface
  const blotterMesh = new THREE.Mesh(
    new THREE.BoxGeometry(boardW - 0.06, boardH - 0.055, 0.006),
    leatherBlotterMat,
  );
  blotterMesh.position.z = -0.004;
  root.add(blotterMesh);

  // Subtle brass corner brackets on the lectern frame
  [
    [-boardW * 0.5 + 0.026, boardH * 0.5 - 0.026],
    [boardW * 0.5 - 0.026, boardH * 0.5 - 0.026],
    [-boardW * 0.5 + 0.026, -boardH * 0.5 + 0.026],
    [boardW * 0.5 - 0.026, -boardH * 0.5 + 0.026],
  ].forEach(([bx, by]) => {
    const corner = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.028), brassMat);
    corner.position.set(bx, by, -0.015);
    root.add(corner);
  });

  // Open dark leather blotter with NO rectangular placement border or inset box —
  // players must assemble pieces purely by reading handwriting and interlocking torn edges.

  // --- Build the 14 Jagged Torn-Parchment 3D Pieces ---
  const polygons = buildTornPagePolygons();
  const pieces: TornPieceState[] = [];
  const hitMeshes: THREE.Mesh[] = [];

  // 14 clean, non-crowded staging slots on the left & right flanks of the walnut lectern
  // (7 slots left flank, 7 slots right flank, staggered in two tidy columns each side)
  const scatterPresets: Array<{ x: number; y: number; rot: number }> = [
    // Band 0 (Bottom starters)
    { x: -0.45, y: -0.22, rot: Math.PI * 0.5 }, // 0: Bottom-Left
    { x: 0.33, y: -0.22, rot: Math.PI }, // 1: Bottom-Center
    { x: 0.46, y: -0.19, rot: -Math.PI * 0.25 }, // 2: Bottom-Right
    // Band 1 (Key Doctor Row — 3 missing critical scraps + 1 starter)
    { x: -0.31, y: -0.14, rot: -Math.PI * 0.75 }, // 3: Scrap 3 (کتاب ۷)
    { x: 0.31, y: 0.01, rot: Math.PI * 0.25 }, // 4: Scrap 2 (طبقه ۲)
    { x: -0.31, y: 0.04, rot: Math.PI }, // 5: Scrap 1 (قفسه ۳)
    { x: 0.45, y: -0.05, rot: -Math.PI * 0.5 }, // 6: Starter (دکتر کامران مهر)
    // Band 2 (Upper-Mid starters)
    { x: -0.45, y: -0.08, rot: Math.PI * 0.25 }, // 7: Upper-Mid Col 0
    { x: -0.45, y: 0.07, rot: -Math.PI * 0.5 }, // 8: Upper-Mid Col 1
    { x: 0.45, y: 0.08, rot: Math.PI * 0.75 }, // 9: Upper-Mid Col 2
    { x: 0.31, y: -0.11, rot: Math.PI * 0.5 }, // 10: Upper-Mid Col 3
    // Band 3 (Top starters)
    { x: -0.44, y: 0.21, rot: -Math.PI * 0.75 }, // 11: Top-Left
    { x: -0.31, y: 0.2, rot: Math.PI * 0.5 }, // 12: Top-Center
    { x: 0.42, y: 0.21, rot: -Math.PI * 0.25 }, // 13: Top-Right
  ];

  polygons.forEach((poly, idx) => {
    const shape = new THREE.Shape();
    poly.points.forEach(([px, py], pIdx) => {
      const lx = px - poly.cx;
      const ly = py - poly.cy;
      if (pIdx === 0) shape.moveTo(lx, ly);
      else shape.lineTo(lx, ly);
    });
    shape.closePath();

    const geo = new THREE.ShapeGeometry(shape, 1);
    const posAttr = geo.attributes.position;
    const uvArray = new Float32Array(posAttr.count * 2);
    for (let i = 0; i < posAttr.count; i++) {
      const lx = posAttr.getX(i);
      const ly = posAttr.getY(i);
      const u = THREE.MathUtils.clamp((lx + poly.cx + HALF_W) / PAGE_W, 0, 1);
      const v = THREE.MathUtils.clamp((ly + poly.cy + HALF_H) / PAGE_H, 0, 1);
      uvArray[i * 2] = u;
      uvArray[i * 2 + 1] = v;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvArray, 2));

    const group = new THREE.Group();

    // Soft contact shadow under each torn paper piece
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x050302,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const shadowMesh = new THREE.Mesh(geo, shadowMat);
    shadowMesh.position.set(0.0036, -0.0036, -0.002);
    group.add(shadowMesh);

    // Subtle warm golden selection rim behind active piece
    const rimMat = new THREE.MeshBasicMaterial({
      color: 0xe8a246,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const rimMesh = new THREE.Mesh(geo, rimMat);
    rimMesh.scale.set(1.06, 1.06, 1);
    rimMesh.position.z = -0.0009;
    group.add(rimMesh);

    // Main parchment piece face mapped directly to the master archive page texture
    const faceMat = new THREE.MeshStandardMaterial({
      map: textures.archivePageColor,
      roughness: 0.88,
      metalness: 0.0,
      emissive: new THREE.Color(0x3a2e1e),
      emissiveMap: textures.archivePageColor,
      emissiveIntensity: 0.38,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const faceMesh = new THREE.Mesh(geo, faceMat);
    faceMesh.userData.jigsawPieceIndex = idx;
    group.add(faceMesh);
    hitMeshes.push(faceMesh);

    const preset = scatterPresets[idx];
    const zBase = 0.004 + idx * 0.00095;
    group.position.set(preset.x, preset.y, zBase);
    group.rotation.z = preset.rot;
    const isStarter = poly.requiredScrap === null;
    group.visible = isStarter;
    root.add(group);

    pieces.push({
      index: idx,
      requiredScrap: poly.requiredScrap,
      isCriticalCoord: poly.isCriticalCoord,
      isKeyRow: poly.isKeyRow,
      available: isStarter,
      group,
      hitMesh: faceMesh,
      faceMat,
      rimMat,
      targetX: poly.cx,
      targetY: poly.cy,
      x: preset.x,
      y: preset.y,
      z: zBase,
      targetZ: zBase,
      rot: preset.rot,
      targetRot: preset.rot,
      locked: false,
      snapFlash: 0,
      stackOrder: idx,
    });
  });

  camera.add(root);

  let opened = false;
  let solved = false;
  let anchorEstablished = false;
  let anchorX = 0;
  let anchorY = 0;
  let topStackCounter = 20;
  let selectedIdx: number | null = null;
  let dragMode: 'none' | 'move' | 'rotate' = 'none';
  let dragOffsetX = 0;
  let dragOffsetY = 0;

  const getBoardIntersection = (ndcX: number, ndcY: number): THREE.Vector3 | null => {
    root.updateMatrixWorld(true);
    _ndc.set(ndcX, ndcY);
    _raycaster.setFromCamera(_ndc, camera);
    _planeOrigin.set(0, 0, 0).applyMatrix4(root.matrixWorld);
    _planeNormal.set(0, 0, 1).transformDirection(root.matrixWorld).normalize();
    _boardPlane.setFromNormalAndCoplanarPoint(_planeNormal, _planeOrigin);
    if (!_raycaster.ray.intersectPlane(_boardPlane, _worldHit)) return null;
    _invBoardMat.copy(root.matrixWorld).invert();
    return _localHit.copy(_worldHit).applyMatrix4(_invBoardMat);
  };

  const pickPieceAt = (ndcX: number, ndcY: number): TornPieceState | null => {
    _ndc.set(ndcX, ndcY);
    _raycaster.setFromCamera(_ndc, camera);
    const hits = _raycaster.intersectObjects(hitMeshes, false);
    if (hits.length === 0) return null;

    // Prefer available, unlocked pieces with highest stack order (frontmost on lectern)
    let best: TornPieceState | null = null;
    for (let i = 0; i < hits.length; i++) {
      const idx = hits[i].object.userData.jigsawPieceIndex as number | undefined;
      if (idx === undefined) continue;
      const p = pieces[idx];
      if (!p.available || p.locked) continue;
      if (!best || p.stackOrder > best.stackOrder) {
        best = p;
      }
    }
    return best;
  };

  const getSnappedCount = (): number => {
    let count = 0;
    for (let i = 0; i < pieces.length; i++) {
      if (pieces[i].locked) count++;
    }
    return count;
  };

  const getAvailableCount = (): number => {
    let count = 0;
    for (let i = 0; i < pieces.length; i++) {
      if (pieces[i].available) count++;
    }
    return count;
  };

  const areCriticalCoordsConnected = (): boolean => {
    for (let i = 0; i < pieces.length; i++) {
      if (pieces[i].isCriticalCoord && !pieces[i].locked) return false;
    }
    return true;
  };

  const isKeyRowConnected = (): boolean => {
    for (let i = 0; i < pieces.length; i++) {
      if (pieces[i].isKeyRow && !pieces[i].locked) return false;
    }
    return true;
  };

  const lockPieceIntoCluster = (piece: TornPieceState) => {
    piece.locked = true;
    piece.x = piece.targetX + anchorX;
    piece.y = piece.targetY + anchorY;
    piece.targetZ = 0.002;
    piece.targetRot = 0;
    piece.snapFlash = 1.0;
    if (selectedIdx === piece.index) {
      selectedIdx = null;
      callbacks.onSelectPiece(null);
    }
  };

  const checkSnap = (p: TornPieceState): boolean => {
    if (!p.available || p.locked) return false;
    const angErr = Math.abs(normalizeAngle(p.targetRot));
    if (angErr > SNAP_ANGLE_RAD) return false;

    let snappedAny = false;

    if (anchorEstablished) {
      const dist = Math.hypot(p.x - (p.targetX + anchorX), p.y - (p.targetY + anchorY));
      if (dist <= SNAP_DIST) {
        lockPieceIntoCluster(p);
        snappedAny = true;
      }
    } else {
      // No rectangular guide box: establish the assembly cluster organically when any two
      // adjacent pieces are aligned and brought together on the open leather blotter.
      let bestPartner: TornPieceState | null = null;
      let bestErr = Infinity;
      for (let i = 0; i < pieces.length; i++) {
        const q = pieces[i];
        if (q.index === p.index || !q.available || q.locked) continue;
        if (Math.abs(normalizeAngle(q.targetRot)) > SNAP_ANGLE_RAD) continue;
        const dxExp = p.targetX - q.targetX;
        const dyExp = p.targetY - q.targetY;
        // Restrict pairing to neighboring pieces so far-apart scraps don't accidentally lock
        if (Math.hypot(dxExp, dyExp) > 0.24) continue;
        const err = Math.hypot(p.x - q.x - dxExp, p.y - q.y - dyExp);
        if (err <= SNAP_DIST * 1.15 && err < bestErr) {
          bestErr = err;
          bestPartner = q;
        }
      }

      if (bestPartner) {
        anchorX = THREE.MathUtils.clamp(
          (p.x - p.targetX + (bestPartner.x - bestPartner.targetX)) * 0.5,
          -0.14,
          0.14,
        );
        anchorY = THREE.MathUtils.clamp(
          (p.y - p.targetY + (bestPartner.y - bestPartner.targetY)) * 0.5,
          -0.055,
          0.055,
        );
        anchorEstablished = true;
        lockPieceIntoCluster(bestPartner);
        lockPieceIntoCluster(p);
        snappedAny = true;

        // Also gently absorb any other upright piece already sitting right in place next to them
        for (let i = 0; i < pieces.length; i++) {
          const r = pieces[i];
          if (!r.available || r.locked) continue;
          if (Math.abs(normalizeAngle(r.targetRot)) > SNAP_ANGLE_RAD) continue;
          const rDist = Math.hypot(r.x - (r.targetX + anchorX), r.y - (r.targetY + anchorY));
          if (rDist <= SNAP_DIST * 0.85) {
            lockPieceIntoCluster(r);
          }
        }
      }
    }

    if (!snappedAny) return false;

    const snapped = getSnappedCount();
    if (snapped === pieces.length) {
      solved = true;
    }
    callbacks.onSnap(
      snapped,
      solved,
      areCriticalCoordsConnected(),
      isKeyRowConnected(),
    );
    return true;
  };

  const selectPiece = (p: TornPieceState | null) => {
    const nextIdx = p ? p.index : null;
    if (p) {
      topStackCounter += 1;
      p.stackOrder = topStackCounter;
      p.targetZ = 0.004 + Math.min(0.02, topStackCounter * 0.00022);
    }
    if (selectedIdx !== nextIdx) {
      selectedIdx = nextIdx;
      callbacks.onSelectPiece(selectedIdx);
    }
  };

  const open = (collectedScraps: CollectedScrapsMask, alreadySolved: boolean) => {
    opened = true;
    root.visible = true;
    lecternLight.intensity = 8.6;
    fillLight.intensity = 1.15;
    dragMode = 'none';
    selectedIdx = null;

    if (alreadySolved) {
      anchorEstablished = true;
      anchorX = 0;
      anchorY = 0;
    }

    pieces.forEach((p) => {
      const avail =
        alreadySolved ||
        p.requiredScrap === null ||
        collectedScraps[p.requiredScrap];
      p.available = avail;
      p.group.visible = avail;

      if (alreadySolved) {
        p.locked = true;
        p.x = p.targetX + anchorX;
        p.y = p.targetY + anchorY;
        p.z = 0.002;
        p.targetZ = 0.002;
        p.rot = 0;
        p.targetRot = 0;
        p.group.position.set(p.x, p.y, p.z);
        p.group.rotation.z = 0;
      }
    });

    if (alreadySolved) {
      solved = true;
    }
    callbacks.onSelectPiece(null);
  };

  const close = () => {
    opened = false;
    dragMode = 'none';
    root.visible = false;
    lecternLight.intensity = 0;
    fillLight.intensity = 0;
  };

  const handlePointerDown = (ndcX: number, ndcY: number, button: number): boolean => {
    if (!opened || solved) return false;
    const hitPiece = pickPieceAt(ndcX, ndcY);

    if (button === 2) {
      const target = hitPiece ?? (selectedIdx !== null ? pieces[selectedIdx] : null);
      if (target && target.available && !target.locked) {
        selectPiece(target);
        dragMode = 'rotate';
        target.targetZ = 0.024;
        callbacks.onGrab();
        return true;
      }
      return false;
    }

    if (hitPiece) {
      selectPiece(hitPiece);
      const localPt = getBoardIntersection(ndcX, ndcY);
      if (localPt) {
        dragOffsetX = hitPiece.x - localPt.x;
        dragOffsetY = hitPiece.y - localPt.y;
      } else {
        dragOffsetX = 0;
        dragOffsetY = 0;
      }
      dragMode = 'move';
      hitPiece.targetZ = 0.026;
      callbacks.onGrab();
      return true;
    }

    selectPiece(null);
    return false;
  };

  const handlePointerMove = (ndcX: number, ndcY: number, deltaPxX: number) => {
    if (!opened || solved || selectedIdx === null || dragMode === 'none') return;
    const p = pieces[selectedIdx];
    if (!p || !p.available || p.locked) return;

    if (dragMode === 'move') {
      const localPt = getBoardIntersection(ndcX, ndcY);
      if (!localPt) return;
      p.x = THREE.MathUtils.clamp(localPt.x + dragOffsetX, -BOARD_BOUND_X, BOARD_BOUND_X);
      p.y = THREE.MathUtils.clamp(localPt.y + dragOffsetY, -BOARD_BOUND_Y, BOARD_BOUND_Y);
    } else if (dragMode === 'rotate') {
      p.targetRot -= deltaPxX * 0.014;
    }
  };

  const handlePointerUp = () => {
    if (!opened || dragMode === 'none') return;
    const prevMode = dragMode;
    dragMode = 'none';
    if (selectedIdx !== null) {
      const p = pieces[selectedIdx];
      if (p && p.available && !p.locked) {
        p.targetZ = 0.004 + Math.min(0.02, p.stackOrder * 0.00022);
        if (prevMode === 'move' || prevMode === 'rotate') {
          checkSnap(p);
        }
      }
    }
  };

  const handleWheel = (deltaY: number, ndcX: number, ndcY: number) => {
    if (!opened || solved) return;
    let target = selectedIdx !== null ? pieces[selectedIdx] : null;
    if (!target || !target.available || target.locked) {
      target = pickPieceAt(ndcX, ndcY);
      if (target) selectPiece(target);
    }
    if (!target || !target.available || target.locked) return;

    const step = deltaY > 0 ? -Math.PI / 8 : Math.PI / 8;
    target.targetRot += step;
    callbacks.onRotate();
    checkSnap(target);
  };

  const rotateSelectedBy = (deltaRad: number) => {
    if (!opened || solved) return;
    let target = selectedIdx !== null ? pieces[selectedIdx] : null;
    if (!target || !target.available || target.locked) {
      target = pieces.find((p) => p.available && !p.locked) ?? null;
      if (target) selectPiece(target);
    }
    if (!target || !target.available || target.locked) return;

    target.targetRot += deltaRad;
    callbacks.onRotate();
    checkSnap(target);
  };

  const update = (dt: number, aspect: number) => {
    if (!opened) return;

    const safeScale =
      aspect < 1.44 ? THREE.MathUtils.clamp(aspect / 1.44, 0.54, 1.0) : 1.0;
    root.scale.setScalar(safeScale);

    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i];
      if (!p.available) continue;
      p.z = THREE.MathUtils.damp(p.z, p.targetZ, 18, dt);
      p.rot = THREE.MathUtils.damp(p.rot, p.targetRot, 18, dt);

      p.group.position.x = THREE.MathUtils.damp(p.group.position.x, p.x, 22, dt);
      p.group.position.y = THREE.MathUtils.damp(p.group.position.y, p.y, 22, dt);
      p.group.position.z = p.z;
      p.group.rotation.z = p.rot;

      if (p.snapFlash > 0) {
        p.snapFlash = Math.max(0, p.snapFlash - dt * 2.2);
      }

      const isSelected = !p.locked && selectedIdx === p.index;
      const targetRimOpacity = p.snapFlash > 0 ? p.snapFlash * 0.72 : isSelected ? 0.55 : 0;
      p.rimMat.opacity = THREE.MathUtils.damp(p.rimMat.opacity, targetRimOpacity, 16, dt);

      const targetEmissive = p.snapFlash > 0 ? 0.55 + p.snapFlash * 0.35 : solved ? 0.48 : 0.38;
      p.faceMat.emissiveIntensity = THREE.MathUtils.damp(
        p.faceMat.emissiveIntensity,
        targetEmissive,
        12,
        dt,
      );
    }
  };

  const dispose = () => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => m?.dispose());
      }
    });
  };

  return {
    root,
    open,
    close,
    isOpen: () => opened,
    getSnappedCount,
    getAvailableCount,
    getTotalCount: () => pieces.length,
    areCriticalCoordsConnected,
    isKeyRowConnected,
    getSelectedPieceIndex: () => selectedIdx,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handleWheel,
    rotateSelectedBy,
    update,
    dispose,
  };
}
