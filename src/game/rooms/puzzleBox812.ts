import * as THREE from 'three';

export interface PuzzleBoxOptions {
  /** Initial 3-digit dial values (default [0, 0, 0]; unlocks at [8, 1, 2]) */
  initialDigits?: [number, number, number];
  onDialClick?: (dialIndex: 0 | 1 | 2, newDigit: number) => void;
  onUnlock?: () => void;
  onLensCollect?: () => void;
}

export interface PuzzleBoxController {
  boxGroup: THREE.Group;
  lidGroup: THREE.Group;
  lensMesh: THREE.Group;
  getDigits: () => [number, number, number];
  setDigits: (d0: number, d1: number, d2: number) => void;
  stepDial: (index: 0 | 1 | 2, delta?: number) => void;
  isUnlocked: () => boolean;
  isLensCollected: () => boolean;
  setInspectMode: (enabled: boolean) => void;
  getTriangleCount: () => number;
  onPointerClick: (raycaster: THREE.Raycaster) => boolean;
  update: (dt: number) => void;
  dispose: () => void;
}

const TARGET_CODE: readonly [number, number, number] = [8, 1, 2];

const h01 = (s: number) => {
  const x = Math.sin(s * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

function mergeBoxes(
  specs: Array<[number, number, number, number, number, number]>
): THREE.BufferGeometry {
  const pos: number[] = [], norm: number[] = [], uv: number[] = [], idx: number[] = [];
  let offset = 0;

  for (const [w, h, d, x, y, z] of specs) {
    const b = new THREE.BoxGeometry(w, h, d);
    const p = b.getAttribute('position');
    const n = b.getAttribute('normal');
    const u = b.getAttribute('uv');
    const bi = b.getIndex()!;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z);
      norm.push(n.getX(i), n.getY(i), n.getZ(i));
      uv.push(u.getX(i), u.getY(i));
    }
    for (let i = 0; i < bi.count; i++) idx.push(bi.getX(i) + offset);
    offset += p.count;
    b.dispose();
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function makeTex(
  w: number,
  h: number,
  fn: (c: CanvasRenderingContext2D) => void,
  isColor = true
): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  fn(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 2;
  return t;
}

function createBoxTextures() {
  // 1. Mahogany / Walnut Wood Grain (256x256)
  const woodMap = makeTex(256, 256, (c) => {
    c.fillStyle = '#381e14';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 85; i++) {
      const y = h01(i * 3.1) * 256;
      c.strokeStyle = i % 3 === 0 ? 'rgba(18,7,4,0.48)' : 'rgba(105,54,32,0.22)';
      c.lineWidth = 1 + h01(i * 6.7) * 1.8;
      c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(85, y + 4, 170, y - 4, 256, y); c.stroke();
    }
    c.strokeStyle = 'rgba(10,4,2,0.55)';
    c.lineWidth = 6;
    c.strokeRect(3, 3, 250, 250);
  });

  // 2. Crimson Velvet Liner (128x128)
  const velvetMap = makeTex(128, 128, (c) => {
    c.fillStyle = '#4a121b';
    c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 300; i++) {
      c.fillStyle = i % 2 === 0 ? 'rgba(110,28,40,0.22)' : 'rgba(20,4,8,0.28)';
      c.fillRect(h01(i * 2.1) * 128, h01(i * 5.3) * 128, 3, 3);
    }
  });

  // 3. Engraved 0-9 Brass Dial Strip (256x64)
  const dialMap = makeTex(256, 64, (c) => {
    c.fillStyle = '#a58442';
    c.fillRect(0, 0, 256, 64);
    for (let d = 0; d < 10; d++) {
      const cx = ((d + 0.5) / 10) * 256;
      c.strokeStyle = 'rgba(42,30,12,0.65)';
      c.lineWidth = 1.5;
      c.beginPath(); c.moveTo((d / 10) * 256, 0); c.lineTo((d / 10) * 256, 64); c.stroke();

      // Rotate +90deg so digits read upright on X-aligned CylinderGeometry
      c.save();
      c.translate(cx, 32);
      c.rotate(Math.PI / 2);
      c.fillStyle = '#1b1307';
      c.font = 'bold 24px Georgia, serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(String(d), 0, 0);
      c.restore();
    }
  });

  // 4. Concentric Fresnel Lens Rings Bump/Roughness Map (256x256)
  const fresnelBump = makeTex(256, 256, (c) => {
    c.fillStyle = '#909090';
    c.fillRect(0, 0, 256, 256);
    for (let r = 14; r <= 118; r += 13) {
      c.strokeStyle = '#383838'; c.lineWidth = 3.2;
      c.beginPath(); c.arc(128, 128, r, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = '#d4d4d4'; c.lineWidth = 1.6;
      c.beginPath(); c.arc(128, 128, r + 2.5, 0, Math.PI * 2); c.stroke();
    }
  }, false);

  return { woodMap, velvetMap, dialMap, fresnelBump };
}

export function createPuzzleBox812(options: PuzzleBoxOptions = {}): PuzzleBoxController {
  const digits: [number, number, number] = options.initialDigits
    ? [...options.initialDigits] as [number, number, number]
    : [0, 0, 0];

  let unlocked = digits[0] === TARGET_CODE[0] && digits[1] === TARGET_CODE[1] && digits[2] === TARGET_CODE[2];
  let lensCollected = false;
  let inspectMode = false;

  const boxGroup = new THREE.Group();
  boxGroup.name = 'AntiquePuzzleBox812';

  const tx = createBoxTextures();
  const woodMat = new THREE.MeshStandardMaterial({
    map: tx.woodMap, roughness: 0.56, metalness: 0.06,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb69148, roughness: 0.34, metalness: 0.84,
  });
  const velvetMat = new THREE.MeshStandardMaterial({
    map: tx.velvetMap, roughness: 0.92, metalness: 0.02,
  });
  const dialMat = new THREE.MeshStandardMaterial({
    map: tx.dialMap, roughness: 0.38, metalness: 0.78,
  });
  // Lightweight semi-translucent bluish-amber glass lens (avoiding expensive physical transmission)
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x9fc2cc,
    emissive: 0x3b2810,
    emissiveIntensity: 0.18,
    bumpMap: tx.fresnelBump,
    bumpScale: 0.005,
    roughnessMap: tx.fresnelBump,
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.72,
  });

  // Compact Lockbox Dimensions: 0.32m (W) x 0.12m (H) x 0.22m (D)
  const W = 0.32, D = 0.22, baseH = 0.088, lidH = 0.032, wallT = 0.016;

  // =========================================================================
  // 1. LOWER WOODEN BOX + VELVET INTERIOR CRADLE (Merged Low-Poly Geometry)
  // =========================================================================
  const baseWoodGeo = mergeBoxes([
    [W, 0.014, D, 0, 0.007, 0],                                // Bottom slab
    [W, baseH - 0.014, wallT, 0, 0.014 + (baseH - 0.014) / 2, -(D - wallT) / 2], // Back wall
    [W, baseH - 0.014, wallT, 0, 0.014 + (baseH - 0.014) / 2, +(D - wallT) / 2], // Front wall
    [wallT, baseH - 0.014, D - wallT * 2, -(W - wallT) / 2, 0.014 + (baseH - 0.014) / 2, 0], // Left wall
    [wallT, baseH - 0.014, D - wallT * 2, +(W - wallT) / 2, 0.014 + (baseH - 0.014) / 2, 0], // Right wall
  ]);
  const baseWoodMesh = new THREE.Mesh(baseWoodGeo, woodMat);
  baseWoodMesh.castShadow = true; baseWoodMesh.receiveShadow = true;
  boxGroup.add(baseWoodMesh);

  // Crimson velvet interior liner + molded recessed cradle framing the lens slot
  const inW = W - wallT * 2, inD = D - wallT * 2;
  const velvetGeo = mergeBoxes([
    [inW, 0.012, inD, 0, 0.020, 0],                            // Velvet bed floor
    [0.068, 0.024, inD, -inW / 2 + 0.034, 0.038, 0],           // Left velvet bolster
    [0.068, 0.024, inD, +inW / 2 - 0.034, 0.038, 0],           // Right velvet bolster
    [inW - 0.136, 0.024, 0.018, 0, 0.038, -inD / 2 + 0.009],   // Rear cradle rim
    [inW - 0.136, 0.024, 0.018, 0, 0.038, +inD / 2 - 0.009],   // Front cradle rim
  ]);
  const velvetMesh = new THREE.Mesh(velvetGeo, velvetMat);
  velvetMesh.receiveShadow = true;
  boxGroup.add(velvetMesh);

  // =========================================================================
  // 2. ANTIQUE BRASS BRACKETS, HINGES, FRONT LOCKPLATE & 3 DIALS ('812')
  // =========================================================================
  const cSz = 0.028, cT = 0.003;
  const baseBrassSpecs: Array<[number, number, number, number, number, number]> = [
    // Front brass lockplate + top/bottom dial frame bars
    [0.104, 0.044, 0.005, 0, 0.052, D / 2 + 0.002],
    // 2 rear mini-hinges (lower leaves)
    [0.026, 0.024, 0.004, -0.09, baseH - 0.014, -D / 2 - 0.002],
    [0.026, 0.024, 0.004, +0.09, baseH - 0.014, -D / 2 - 0.002],
    // Thin bottom brass trim rail
    [W + 0.004, 0.005, 0.004, 0, 0.004, D / 2 + 0.001],
  ];
  // 4 Lower brass corner brackets
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
    baseBrassSpecs.push(
      [cSz, cSz, cT, sx * (W / 2 - cSz / 2 + 0.002), cSz / 2, sz * (D / 2 + 0.0015)],
      [cT, cSz, cSz, sx * (W / 2 + 0.0015), cSz / 2, sz * (D / 2 - cSz / 2 + 0.002)]
    );
  });
  boxGroup.add(new THREE.Mesh(mergeBoxes(baseBrassSpecs), brassMat));

  // Three Rotating Brass Combination Dials (0-9) at x = -0.026, 0, +0.026
  const dialGeo = new THREE.CylinderGeometry(0.0145, 0.0145, 0.012, 20, 1);
  const dialPivots: THREE.Group[] = [];
  const dialHitMeshes: THREE.Mesh[] = [];
  const dialTargetRot = [0, 0, 0];

  ([-0.026, 0, 0.026] as const).forEach((dx, idx) => {
    const pivot = new THREE.Group();
    pivot.name = `dialPivot_${idx}`;
    pivot.position.set(dx, 0.052, D / 2 + 0.002);
    boxGroup.add(pivot);

    const cyl = new THREE.Mesh(dialGeo, dialMat);
    cyl.rotation.z = Math.PI / 2;
    cyl.userData = { dialIndex: idx };
    pivot.add(cyl);

    dialPivots.push(pivot);
    dialHitMeshes.push(cyl);
    const angle = ((digits[idx] + 0.5) / 10) * Math.PI * 2;
    pivot.rotation.x = angle;
    dialTargetRot[idx] = angle;
  });

  // =========================================================================
  // 3. HINGED LID GROUP (Pivot strictly along rear top edge z = -0.11, y = 0.088)
  // =========================================================================
  const lidGroup = new THREE.Group();
  lidGroup.name = 'PuzzleBoxLid';
  lidGroup.position.set(0, baseH, -D / 2);
  boxGroup.add(lidGroup);

  const lidWoodGeo = mergeBoxes([
    [W, 0.012, D, 0, lidH - 0.006, D / 2],
    [W, lidH - 0.012, wallT, 0, (lidH - 0.012) / 2, wallT / 2],
    [W, lidH - 0.012, wallT, 0, (lidH - 0.012) / 2, D - wallT / 2],
    [wallT, lidH - 0.012, D - wallT * 2, -(W - wallT) / 2, (lidH - 0.012) / 2, D / 2],
    [wallT, lidH - 0.012, D - wallT * 2, +(W - wallT) / 2, (lidH - 0.012) / 2, D / 2],
  ]);
  const lidWoodMesh = new THREE.Mesh(lidWoodGeo, woodMat);
  lidWoodMesh.castShadow = true; lidWoodMesh.receiveShadow = true;
  lidGroup.add(lidWoodMesh);

  const lidBrassSpecs: Array<[number, number, number, number, number, number]> = [
    [0.036, 0.016, 0.004, 0, 0.006, D + 0.002], // Front brass clasp hasp
    [0.026, 0.018, 0.004, -0.09, 0.010, -0.002],
    [0.026, 0.018, 0.004, +0.09, 0.010, -0.002],
  ];
  [[-1, 0], [1, 0], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
    const zPos = sz === 0 ? cSz / 2 : D - cSz / 2;
    lidBrassSpecs.push(
      [cSz, cT, cSz, sx * (W / 2 - cSz / 2 + 0.002), lidH + 0.001, zPos],
      [cT, 0.020, cSz, sx * (W / 2 + 0.0015), lidH - 0.008, zPos]
    );
  });
  lidGroup.add(new THREE.Mesh(mergeBoxes(lidBrassSpecs), brassMat));

  // =========================================================================
  // 4. CURVED FRESNEL GLASS LANTERN LENS + TARNISHED BRASS RIM (<= 20 segs)
  // =========================================================================
  const lensMesh = new THREE.Group();
  lensMesh.name = 'LanternLensItem';
  lensMesh.position.set(0, 0.029, 0);
  boxGroup.add(lensMesh);

  // Curved convex fresnel glass lathe profile (20 radial segments)
  const glassProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.056, 0.0),
    new THREE.Vector2(0.056, 0.008),
    new THREE.Vector2(0.042, 0.015),
    new THREE.Vector2(0.020, 0.020),
    new THREE.Vector2(0.0, 0.022),
  ];
  const glassMesh = new THREE.Mesh(new THREE.LatheGeometry(glassProfile, 20), lensMat);
  glassMesh.userData = { isLanternLens: true };
  lensMesh.add(glassMesh);

  // Thin tarnished brass mounting ring around lens rim (20 radial segments)
  const rimProfile = [
    new THREE.Vector2(0.054, -0.001),
    new THREE.Vector2(0.062, -0.001),
    new THREE.Vector2(0.062, 0.011),
    new THREE.Vector2(0.054, 0.011),
  ];
  const rimMesh = new THREE.Mesh(new THREE.LatheGeometry(rimProfile, 20), brassMat);
  rimMesh.userData = { isLanternLens: true };
  lensMesh.add(rimMesh);

  // =========================================================================
  // 5. '812' UNLOCK LOGIC & 360° INSPECTION HOOK
  // =========================================================================
  let targetLidRotX = unlocked ? -1.78 : 0;
  lidGroup.rotation.x = targetLidRotX;

  function checkUnlock() {
    if (
      !unlocked &&
      digits[0] === TARGET_CODE[0] &&
      digits[1] === TARGET_CODE[1] &&
      digits[2] === TARGET_CODE[2]
    ) {
      unlocked = true;
      targetLidRotX = -1.78;
      options.onUnlock?.();
    }
  }

  function setDigits(d0: number, d1: number, d2: number) {
    const next: [number, number, number] = [((d0 % 10) + 10) % 10, ((d1 % 10) + 10) % 10, ((d2 % 10) + 10) % 10];
    next.forEach((d, i) => {
      digits[i] = d;
      dialTargetRot[i] = ((d + 0.5) / 10) * Math.PI * 2;
    });
    checkUnlock();
  }

  function stepDial(index: 0 | 1 | 2, delta = 1) {
    if (unlocked) return;
    digits[index] = (((digits[index] + delta) % 10) + 10) % 10;
    dialTargetRot[index] += (delta / 10) * Math.PI * 2;
    options.onDialClick?.(index, digits[index]);
    checkUnlock();
  }

  function onPointerClick(raycaster: THREE.Raycaster): boolean {
    if (!unlocked) {
      const dialHits = raycaster.intersectObjects(dialHitMeshes, false);
      if (dialHits.length > 0) {
        const idx = dialHits[0].object.userData.dialIndex as 0 | 1 | 2;
        stepDial(idx, 1);
        return true;
      }
      return false;
    }

    if (!lensCollected && lensMesh.visible) {
      const lensHits = raycaster.intersectObjects(lensMesh.children, false);
      if (lensHits.length > 0) {
        lensCollected = true;
        lensMesh.visible = false;
        options.onLensCollect?.();
        return true;
      }
    }
    return false;
  }

  function getTriangleCount(): number {
    let tris = 0;
    boxGroup.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry) {
        tris += m.geometry.index ? m.geometry.index.count / 3 : m.geometry.getAttribute('position').count / 3;
      }
    });
    return Math.round(tris);
  }

  function update(dt: number) {
    const k = Math.min(1, dt * 11);
    for (let i = 0; i < 3; i++) {
      dialPivots[i].rotation.x += (dialTargetRot[i] - dialPivots[i].rotation.x) * k;
    }
    lidGroup.rotation.x += (targetLidRotX - lidGroup.rotation.x) * Math.min(1, dt * 6.5);
  }

  function dispose() {
    boxGroup.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
    [tx.woodMap, tx.velvetMap, tx.dialMap, tx.fresnelBump].forEach((t) => t.dispose());
    [woodMat, brassMat, velvetMat, dialMat, lensMat].forEach((m) => m.dispose());
  }

  return {
    boxGroup,
    lidGroup,
    lensMesh,
    getDigits: () => [digits[0], digits[1], digits[2]],
    setDigits,
    stepDial,
    isUnlocked: () => unlocked,
    isLensCollected: () => lensCollected,
    setInspectMode: (enabled: boolean) => { inspectMode = enabled; },
    getTriangleCount,
    onPointerClick,
    update,
    dispose,
  };
}