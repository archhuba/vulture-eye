import * as THREE from 'three';
import type { LanternMode } from './types';

export interface HeldLanternRig {
  group: THREE.Group;
  spotLight: THREE.SpotLight;
  spotTarget: THREE.Object3D;
  pointLight: THREE.PointLight;
  update: (
    dt: number,
    elapsed: number,
    mode: LanternMode,
    walkSpeedRatio: number,
    bobEnabled: boolean,
    assembled?: boolean,
  ) => void;
  setBlackout: (active: boolean) => void;
  getBeamWorldPosition: (out: THREE.Vector3) => THREE.Vector3;
  getBeamWorldDirection: (out: THREE.Vector3) => THREE.Vector3;
  dispose: () => void;
}

const _worldPos = new THREE.Vector3();
const _targetPos = new THREE.Vector3();

function buildFlameHaloTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  grad.addColorStop(0, 'rgba(255, 240, 195, 0.95)');
  grad.addColorStop(0.28, 'rgba(255, 168, 60, 0.65)');
  grad.addColorStop(0.65, 'rgba(235, 105, 24, 0.16)');
  grad.addColorStop(1, 'rgba(180, 60, 10, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Mode 2 Full Open Gobo Map:
 * Projects warm radial lantern illumination broken up by dark guard-bar ribs,
 * top/bottom ring silhouettes, and subtle smoked-glass mottling onto walls.
 */
function buildCageGoboTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  // Base warm radial spotlight pool
  const radial = ctx.createRadialGradient(cx, cy, 18, cx, cy, 246);
  radial.addColorStop(0, '#fff2db');
  radial.addColorStop(0.45, '#e8c493');
  radial.addColorStop(0.78, '#7a542c');
  radial.addColorStop(1, '#000000');
  ctx.fillStyle = radial;
  ctx.beginPath();
  ctx.arc(cx, cy, 248, 0, Math.PI * 2);
  ctx.fill();

  // Subtle glass soot & imperfections
  for (let i = 0; i < 36; i++) {
    const px = 60 + ((i * 137) % 390);
    const py = 60 + ((i * 193) % 390);
    const pr = 18 + (i % 30);
    const soot = ctx.createRadialGradient(px, py, 2, px, py, pr);
    soot.addColorStop(0, 'rgba(18, 12, 8, 0.24)');
    soot.addColorStop(1, 'rgba(18, 12, 8, 0)');
    ctx.fillStyle = soot;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Eerie lantern cage bar shadows radiating and curving across the projection
  ctx.save();
  ctx.strokeStyle = 'rgba(8, 5, 3, 0.88)';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
  ctx.shadowBlur = 10;

  // Vertical / slightly bowed guard bars casting sharp shadow lines
  const barOffsets = [-165, -72, 72, 165];
  barOffsets.forEach((bx) => {
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(cx + bx * 0.72, 14);
    ctx.quadraticCurveTo(cx + bx * 1.12, cy, cx + bx * 0.72, size - 14);
    ctx.stroke();
  });

  // Upper & lower cage ring shadows
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.arc(cx, cy, 198, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 9;
  ctx.strokeStyle = 'rgba(12, 8, 5, 0.65)';
  ctx.beginPath();
  ctx.arc(cx, cy, 118, -Math.PI * 0.85, -Math.PI * 0.15);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 118, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Mode 1 Narrow Slit Gobo Map:
 * Tight vertical/spider-web slit aperture with crisp shutter edges.
 */
function buildSlitGoboTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(0.68, 1.0);
  const grad = ctx.createRadialGradient(0, 0, 16, 0, 0, 235);
  grad.addColorStop(0, '#fff7e6');
  grad.addColorStop(0.5, '#f0ce99');
  grad.addColorStop(0.82, '#694722');
  grad.addColorStop(1, '#000000');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 236, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Subtle horizontal & diagonal shutter wire shadows inside the slit
  ctx.strokeStyle = 'rgba(10, 6, 4, 0.72)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(110, cy - 115);
  ctx.lineTo(402, cy - 95);
  ctx.moveTo(110, cy + 108);
  ctx.lineTo(402, cy + 92);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createHeldLantern(
  camera: THREE.PerspectiveCamera,
  scene: THREE.Scene,
  isSoftwareGl: boolean,
): HeldLanternRig {
  const group = new THREE.Group();
  const restPos = new THREE.Vector3(0.27, -0.24, -0.43);
  group.position.copy(restPos);
  group.rotation.set(0.06, -0.14, 0.04);

  const haloTexture = buildFlameHaloTexture();
  const cageGoboMap = buildCageGoboTexture();
  const slitGoboMap = buildSlitGoboTexture();

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xa07c3d,
    roughness: 0.34,
    metalness: 0.88,
  });
  const darkBrassMat = new THREE.MeshStandardMaterial({
    color: 0x382b18,
    roughness: 0.58,
    metalness: 0.72,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd5c9b0,
    roughness: 0.15,
    metalness: 0.0,
    transparent: true,
    opacity: isSoftwareGl ? 0.32 : 0.38,
    depthWrite: false,
  });

  // 1. Oil Reservoir Base
  const baseMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.064, 0.072, 0.052, 20),
    brassMat,
  );
  baseMesh.position.y = 0.026;
  group.add(baseMesh);

  // 2. Decorative Reservoir Rim
  const rimMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.065, 0.006, 10, 24),
    darkBrassMat,
  );
  rimMesh.rotation.x = Math.PI / 2;
  rimMesh.position.y = 0.052;
  group.add(rimMesh);

  // 3. Inner Brass Wick Burner
  const burnerMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.022, 0.025, 12),
    darkBrassMat,
  );
  burnerMesh.position.y = 0.062;
  group.add(burnerMesh);

  // 4. Layered Inner Glowing Flame
  const flameGroup = new THREE.Group();
  flameGroup.position.y = 0.078;

  const outerFlameMat = new THREE.MeshBasicMaterial({
    color: 0xff8c2a,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const outerFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.013, 0.038, 12),
    outerFlameMat,
  );
  outerFlame.position.y = 0.017;
  flameGroup.add(outerFlame);

  const innerCoreMat = new THREE.MeshBasicMaterial({
    color: 0xfff1c4,
  });
  const innerCore = new THREE.Mesh(
    new THREE.ConeGeometry(0.0065, 0.022, 10),
    innerCoreMat,
  );
  innerCore.position.y = 0.011;
  flameGroup.add(innerCore);

  const haloSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: haloTexture,
      color: 0xffb85c,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  haloSprite.position.y = 0.019;
  haloSprite.scale.set(0.085, 0.095, 1);
  flameGroup.add(haloSprite);

  group.add(flameGroup);

  // 5. Smoked Glass Cylinder
  const glassMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.048, 0.11, 20, 1, true),
    glassMat,
  );
  glassMesh.position.y = 0.11;
  glassMesh.renderOrder = 2;
  group.add(glassMesh);

  // 6. Rotating Slotted Shutter Sleeve
  const shutterPivot = new THREE.Group();
  shutterPivot.position.y = 0.11;

  const shieldMat = new THREE.MeshStandardMaterial({
    color: 0x221b11,
    roughness: 0.48,
    metalness: 0.82,
    side: THREE.DoubleSide,
  });
  const shieldMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(
      0.053,
      0.053,
      0.106,
      24,
      1,
      true,
      Math.PI * 0.18,
      Math.PI * 1.48,
    ),
    shieldMat,
  );
  shutterPivot.add(shieldMesh);

  const baffleLeft = new THREE.Mesh(
    new THREE.BoxGeometry(0.02, 0.102, 0.008),
    darkBrassMat,
  );
  baffleLeft.position.set(-0.014, 0, -0.051);
  shutterPivot.add(baffleLeft);

  const baffleRight = new THREE.Mesh(
    new THREE.BoxGeometry(0.02, 0.102, 0.008),
    darkBrassMat,
  );
  baffleRight.position.set(0.014, 0, -0.051);
  shutterPivot.add(baffleRight);
  group.add(shutterPivot);

  // 7. Four Protective Guard Rods
  const rodGeo = new THREE.CylinderGeometry(0.003, 0.003, 0.125, 8);
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const rod = new THREE.Mesh(rodGeo, brassMat);
    rod.position.set(Math.cos(angle) * 0.059, 0.114, Math.sin(angle) * 0.059);
    group.add(rod);
  }

  // 8. Crown Cap & Chimney Cone
  const capMesh = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.044, 20), brassMat);
  capMesh.position.y = 0.188;
  group.add(capMesh);

  const chimneyMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.026, 0.032, 14),
    darkBrassMat,
  );
  chimneyMesh.position.y = 0.214;
  group.add(chimneyMesh);

  // 9. Top Bail Handle Ring
  const bailMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.03, 0.0035, 8, 20),
    brassMat,
  );
  bailMesh.position.y = 0.236;
  group.add(bailMesh);

  // Lantern SpotLight with Gobo Shadow Projection Map + PCFSoftShadowMap
  // Mounted directly on camera (always visible=true, controlled by intensity) so hiding
  // lantern.group during 360° inspection or puzzles NEVER alters NUM_SPOT_LIGHTS / shadow counts.
  const spotLight = new THREE.SpotLight(0xffb458, 0, 13.5, Math.PI / 12, 0.35, 1.8);
  spotLight.position.set(restPos.x, restPos.y + 0.11, restPos.z - 0.06);
  spotLight.map = slitGoboMap;
  spotLight.castShadow = true;
  spotLight.shadow.mapSize.set(512, 512);
  spotLight.shadow.bias = -0.0004;
  spotLight.shadow.normalBias = 0.02;
  spotLight.shadow.radius = 3.5;
  spotLight.shadow.camera.near = 0.18;
  spotLight.shadow.camera.far = 13.5;
  camera.add(spotLight);

  const spotTarget = new THREE.Object3D();
  spotTarget.position.set(0, 0.08, -6);
  camera.add(spotTarget);
  spotLight.target = spotTarget;

  // Local warm point spill around the held lantern (mounted directly on camera)
  const pointLight = new THREE.PointLight(0xff9c38, 0, 5.2, 2.0);
  pointLight.position.set(restPos.x, restPos.y + 0.11, restPos.z);
  camera.add(pointLight);

  let groupVisible = true;
  Object.defineProperty(group, 'visible', {
    configurable: true,
    enumerable: true,
    get() {
      return groupVisible;
    },
    set(v: boolean) {
      groupVisible = Boolean(v);
      if (!groupVisible) {
        spotLight.intensity = 0;
        pointLight.intensity = 0;
      }
    },
  });

  camera.add(group);
  scene.add(camera);

  let currentShutterYaw = Math.PI;
  let currentSpotIntensity = 0;
  let currentSpotAngle = 0.19;
  let currentSpotPenumbra = 0.24;
  let currentPointIntensity = 0;
  let currentFlameScale = 0.25;
  let lastMode: LanternMode = 1;
  let blackoutActive = false;

  const setBlackout = (active: boolean) => {
    blackoutActive = active;
    if (active) {
      spotLight.intensity = 0;
      pointLight.intensity = 0;
      flameGroup.visible = false;
      haloSprite.material.opacity = 0;
    }
  };

  const update = (
    dt: number,
    elapsed: number,
    mode: LanternMode,
    walkSpeedRatio: number,
    bobEnabled: boolean,
    assembled = true,
  ) => {
    const effectiveMode: LanternMode = !assembled && mode === 1 ? 2 : mode;
    if (effectiveMode !== lastMode) {
      lastMode = effectiveMode;
      spotLight.map = effectiveMode === 1 ? slitGoboMap : cageGoboMap;
    }

    if (blackoutActive || !group.visible) {
      spotLight.intensity = 0;
      pointLight.intensity = 0;
      flameGroup.visible = false;
      haloSprite.material.opacity = 0;
      return;
    }

    let targetShutterYaw = Math.PI;
    let targetSpotIntensity = 0;
    let targetSpotAngle = 0.19;
    let targetSpotPenumbra = 0.22;
    let targetPointIntensity = 0;
    let targetFlameScale = 0.05;

    const powerMult = assembled ? 1.0 : 0.48;

    if (effectiveMode === 1) {
      targetShutterYaw = 0;
      targetSpotIntensity = 19.5;
      targetSpotAngle = 0.205;
      targetSpotPenumbra = 0.28;
      targetPointIntensity = 0.3;
      targetFlameScale = 0.95;
    } else if (effectiveMode === 2) {
      targetShutterYaw = Math.PI * 0.72;
      targetSpotIntensity = 17.5 * powerMult;
      targetSpotAngle = assembled ? 0.72 : 0.62;
      targetSpotPenumbra = 0.65;
      targetPointIntensity = 2.6 * powerMult;
      targetFlameScale = assembled ? 1.2 : 0.72;
    }

    currentShutterYaw = THREE.MathUtils.damp(currentShutterYaw, targetShutterYaw, 10, dt);
    currentSpotIntensity = THREE.MathUtils.damp(
      currentSpotIntensity,
      targetSpotIntensity,
      12,
      dt,
    );
    currentSpotAngle = THREE.MathUtils.damp(currentSpotAngle, targetSpotAngle, 10, dt);
    currentSpotPenumbra = THREE.MathUtils.damp(
      currentSpotPenumbra,
      targetSpotPenumbra,
      10,
      dt,
    );
    currentPointIntensity = THREE.MathUtils.damp(
      currentPointIntensity,
      targetPointIntensity,
      10,
      dt,
    );
    currentFlameScale = THREE.MathUtils.damp(currentFlameScale, targetFlameScale, 12, dt);

    const flicker =
      mode === 0
        ? 1
        : 0.94 + Math.sin(elapsed * 11.3) * 0.04 + Math.cos(elapsed * 23.7) * 0.025;

    shutterPivot.rotation.y = currentShutterYaw;
    spotLight.intensity = currentSpotIntensity * flicker;
    spotLight.angle = currentSpotAngle;
    spotLight.penumbra = currentSpotPenumbra;
    pointLight.intensity = currentPointIntensity * flicker;

    flameGroup.visible = currentFlameScale > 0.14;
    flameGroup.scale.set(
      currentFlameScale,
      currentFlameScale * (0.95 + Math.sin(elapsed * 16) * 0.09),
      currentFlameScale,
    );
    haloSprite.material.opacity = mode === 0 ? 0 : 0.68 * flicker;

    const swayAmt = bobEnabled ? walkSpeedRatio : walkSpeedRatio * 0.25;
    const swayX = Math.sin(elapsed * 7.2) * 0.014 * swayAmt;
    const swayY =
      Math.abs(Math.cos(elapsed * 7.2)) * 0.012 * swayAmt +
      Math.sin(elapsed * 1.6) * 0.004;

    group.position.x = restPos.x + swayX;
    group.position.y = restPos.y + swayY;
    group.rotation.z = 0.04 - swayX * 1.6;
    spotLight.position.set(group.position.x, group.position.y + 0.11, group.position.z - 0.06);
    pointLight.position.set(group.position.x, group.position.y + 0.11, group.position.z);
  };

  const getBeamWorldPosition = (out: THREE.Vector3) => {
    spotLight.getWorldPosition(out);
    return out;
  };

  const getBeamWorldDirection = (out: THREE.Vector3) => {
    spotLight.getWorldPosition(_worldPos);
    spotTarget.getWorldPosition(_targetPos);
    out.subVectors(_targetPos, _worldPos).normalize();
    return out;
  };

  const dispose = () => {
    haloTexture.dispose();
    cageGoboMap.dispose();
    slitGoboMap.dispose();
  };

  return {
    group,
    spotLight,
    spotTarget,
    pointLight,
    update,
    setBlackout,
    getBeamWorldPosition,
    getBeamWorldDirection,
    dispose,
  };
}
