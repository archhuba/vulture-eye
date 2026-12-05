import * as THREE from 'three';

export interface OilCanOptions {
  /** Optional scale multiplier (default 1.0) */
  scale?: number;
}

export interface OilCanController {
  /** Root group (flat base rests cleanly at local y = 0) */
  group: THREE.Group;
  getTriangleCount: () => number;
  setInspectMode: (enabled: boolean) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

const h01 = (s: number) => {
  const x = Math.sin(s * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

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

function createOilCanTextures() {
  // 256x256 Aged Brass Patina, Scratches & Dark Oil Stain Drips near Spout Base (x ~ 64)
  const colorMap = makeTex(256, 256, (c) => {
    const gr = c.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#a8843e');
    gr.addColorStop(0.35, '#be994a');
    gr.addColorStop(0.75, '#9d7936');
    gr.addColorStop(1, '#785a24');
    c.fillStyle = gr;
    c.fillRect(0, 0, 256, 256);

    // Subtle horizontal lathe polish rings & patina scratches
    for (let i = 0; i < 90; i++) {
      const y = h01(i * 3.7) * 256;
      c.strokeStyle = i % 3 === 0 ? 'rgba(42,28,10,0.22)' : 'rgba(235,205,135,0.16)';
      c.lineWidth = 0.8 + h01(i * 5.3) * 1.1;
      c.beginPath(); c.moveTo(0, y); c.lineTo(256, y); c.stroke();
    }
    for (let i = 0; i < 45; i++) {
      const sx = h01(i * 7.1) * 240, sy = 30 + h01(i * 2.9) * 200;
      c.strokeStyle = 'rgba(245,220,150,0.24)';
      c.lineWidth = 0.7;
      c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + 10 + h01(i) * 18, sy + (h01(i * 3) - 0.5) * 10); c.stroke();
    }

    // Dark kerosene oil stain drips cascading down from the spout weld (u = 0.25 -> x = 64)
    const dripBlob = (x: number, y: number, rx: number, ry: number, alpha: number) => {
      c.save(); c.translate(x, y); c.scale(1, ry / rx);
      const g = c.createRadialGradient(0, 0, 1, 0, 0, rx);
      g.addColorStop(0, `rgba(24,14,6,${alpha})`);
      g.addColorStop(1, 'rgba(24,14,6,0)');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, rx, 0, Math.PI * 2); c.fill(); c.restore();
    };
    dripBlob(64, 96, 18, 28, 0.72);
    [54, 60, 66, 73].forEach((dx, idx) => {
      const len = 45 + (idx % 3) * 28;
      const dg = c.createLinearGradient(dx, 92, dx, 92 + len);
      dg.addColorStop(0, 'rgba(22,12,5,0.78)');
      dg.addColorStop(1, 'rgba(22,12,5,0)');
      c.fillStyle = dg;
      c.fillRect(dx - 1.8, 92, 3.6, len);
    });
  });

  // Matching 256x256 Roughness Map (glossy oily streaks = dark, tarnished base/grooves = bright)
  const roughnessMap = makeTex(256, 256, (c) => {
    c.fillStyle = '#9a9a9a';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 65; i++) {
      const y = h01(i * 4.1) * 256;
      c.fillStyle = i % 2 === 0 ? 'rgba(65,65,65,0.35)' : 'rgba(190,190,190,0.28)';
      c.fillRect(0, y, 256, 2);
    }
    // Glossy wet kerosene drip sheen around spout base
    [54, 60, 66, 73].forEach((dx, idx) => {
      c.fillStyle = '#282828';
      c.fillRect(dx - 2, 88, 4, 48 + (idx % 3) * 26);
    });
  }, false);

  return { colorMap, roughnessMap };
}

/**
 * Builds a gracefully curved, tapered spout with a turned nozzle tip (<= 10 radial segments)
 */
function createTaperedSpoutGeometry(): THREE.BufferGeometry {
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0.036, 0.095, 0),
    new THREE.Vector3(0.088, 0.118, 0),
    new THREE.Vector3(0.146, 0.168, 0)
  );
  const steps = 9;
  const segs = 10;
  const radii = [0.0115, 0.0085, 0.0070, 0.0058, 0.0049, 0.0042, 0.0036, 0.0045, 0.0030, 0.0022];

  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const up = new THREE.Vector3(0, 0, 1);

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt = curve.getPoint(t);
    const tan = curve.getTangent(t).normalize();
    const binorm = new THREE.Vector3().crossVectors(tan, up).normalize();
    const norm = new THREE.Vector3().crossVectors(binorm, tan).normalize();
    const r = radii[i];

    for (let s = 0; s <= segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const ca = Math.cos(a) * r, sa = Math.sin(a) * r;
      pos.push(
        pt.x + binorm.x * ca + norm.x * sa,
        pt.y + binorm.y * ca + norm.y * sa,
        pt.z + binorm.z * ca + norm.z * sa
      );
      uv.push(s / segs, t);
    }
  }

  const cols = segs + 1;
  for (let i = 0; i < steps; i++) {
    for (let s = 0; s < segs; s++) {
      const a = i * cols + s, b = a + 1, c = (i + 1) * cols + s, d = c + 1;
      idx.push(a, c, d, a, d, b);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Builds a curved flat-strap brass thumb handle welded opposite the spout (-X side)
 */
function createFlatStrapHandleGeometry(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.032, 0.104, 0),
    new THREE.Vector3(-0.072, 0.108, 0),
    new THREE.Vector3(-0.088, 0.072, 0),
    new THREE.Vector3(-0.078, 0.034, 0),
    new THREE.Vector3(-0.052, 0.022, 0),
  ]);
  const steps = 10;
  const hw = 0.007, ht = 0.0018;
  const rect: Array<[number, number]> = [[-ht, -hw], [ht, -hw], [ht, hw], [-ht, hw]];

  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const zAxis = new THREE.Vector3(0, 0, 1);

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt = curve.getPoint(t);
    const tan = curve.getTangent(t).normalize();
    const out = new THREE.Vector3().crossVectors(tan, zAxis).normalize();
    for (let s = 0; s <= 4; s++) {
      const [ox, oz] = rect[s % 4];
      pos.push(pt.x + out.x * ox, pt.y + out.y * ox, pt.z + oz);
      uv.push(s / 4, t);
    }
  }
  for (let i = 0; i < steps; i++) {
    for (let s = 0; s < 4; s++) {
      const a = i * 5 + s, b = a + 1, c = (i + 1) * 5 + s, d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function createOilCan(options: OilCanOptions = {}): OilCanController {
  const group = new THREE.Group();
  group.name = 'VintageBrassOilCan';
  if (options.scale) group.scale.setScalar(options.scale);

  let inspectMode = false;
  const tx = createOilCanTextures();

  // Single shared brushed antique brass material
  const brassMat = new THREE.MeshStandardMaterial({
    map: tx.colorMap,
    roughnessMap: tx.roughnessMap,
    metalness: 0.85,
    roughness: 0.34,
  });

  // 1. Body LatheGeometry (20 radial segments <= 24):
  // Wide flat base -> ribbed mid-body grip bands -> domed shoulder -> threaded brass filler cap
  const bodyProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.056, 0.0),
    new THREE.Vector2(0.058, 0.005),  // Rolled base bead
    new THREE.Vector2(0.054, 0.010),
    new THREE.Vector2(0.054, 0.038),
    new THREE.Vector2(0.0565, 0.043), // Grip rib 1
    new THREE.Vector2(0.0535, 0.048),
    new THREE.Vector2(0.0565, 0.053), // Grip rib 2
    new THREE.Vector2(0.0535, 0.058),
    new THREE.Vector2(0.0565, 0.063), // Grip rib 3
    new THREE.Vector2(0.053, 0.068),
    new THREE.Vector2(0.050, 0.084),  // Domed shoulder
    new THREE.Vector2(0.037, 0.103),
    new THREE.Vector2(0.019, 0.114),
    new THREE.Vector2(0.019, 0.123),  // Threaded filler neck
    new THREE.Vector2(0.022, 0.125),  // Knurled cap lip
    new THREE.Vector2(0.021, 0.135),  // Filler cap top
    new THREE.Vector2(0.0, 0.136),
  ];
  const bodyMesh = new THREE.Mesh(new THREE.LatheGeometry(bodyProfile, 20), brassMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // 2. Small Air-Vent Screw on Domed Shoulder
  const ventScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.007, 8), brassMat);
  ventScrew.position.set(-0.022, 0.114, 0.016);
  ventScrew.rotation.z = 0.42;
  group.add(ventScrew);

  // 3. Long Gracefully Tapered Spout + Tip Nozzle
  const spoutMesh = new THREE.Mesh(createTaperedSpoutGeometry(), brassMat);
  spoutMesh.castShadow = true;
  group.add(spoutMesh);

  // 4. Curved Flat-Strap Thumb Handle
  const handleMesh = new THREE.Mesh(createFlatStrapHandleGeometry(), brassMat);
  handleMesh.castShadow = true;
  group.add(handleMesh);

  function getTriangleCount(): number {
    let tris = 0;
    group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry) {
        tris += m.geometry.index ? m.geometry.index.count / 3 : m.geometry.getAttribute('position').count / 3;
      }
    });
    return Math.round(tris);
  }

  function update(dt: number) {
    if (inspectMode) group.rotation.y += dt * 0.45;
  }

  function dispose() {
    group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
    tx.colorMap.dispose();
    tx.roughnessMap.dispose();
    brassMat.dispose();
  }

  return {
    group,
    getTriangleCount,
    setInspectMode: (enabled: boolean) => { inspectMode = enabled; },
    update,
    dispose,
  };
}