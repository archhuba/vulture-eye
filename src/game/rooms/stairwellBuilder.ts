import * as THREE from 'three';
import { GRAPHICS_TIER_PROFILES } from '../core/graphicsQuality';
import type { AABB2D } from '../roomBuilder';
import type { PropId, ResolvedGraphicsQuality } from '../types';
import { createHorrorDoor, type HorrorDoorController } from './door';

export interface StairwellResult {
  stairwellGroup: THREE.Group;
  lights: THREE.Light[];
  interactables: THREE.Object3D[];
  colliders: AABB2D[];
  stairwellDoorBlocker: AABB2D;
  bedroomDoorBlocker: AABB2D;
  isStairwellDoorUnlocked: () => boolean;
  isStairwellDoorOpen: () => boolean;
  unlockAndToggleStairwellDoor: (hasKey: boolean) => 'unlocked_opened' | 'toggled' | 'locked';
  isBedroomDoorOpen: () => boolean;
  toggleBedroomDoor: () => boolean;
  isInsideStairwellBounds: (x: number, z: number) => boolean;
  isOnStairs: (x: number, z: number) => boolean;
  groundHeightAt: (x: number, z: number) => number;
  patchHallwayColliders: (hallwayColliders: AABB2D[]) => AABB2D[];
  setGraphicsQuality?: (quality: ResolvedGraphicsQuality) => void;
  update: (elapsed: number, dt: number) => void;
  dispose: () => void;
}

const LOWER_Y = 0.35;
const UPPER_Y = 3.85;
const STAIR_START_Z = -13.65;
const STAIR_END_Z = -19.25;
const STAIR_RUN = STAIR_START_Z - STAIR_END_Z; // 5.60 m
const LANDING_NORTH_Z = -21.45;
const STAIR_HALF_W = 1.05;
const CEIL_UPPER_Y = 7.4;

function findMeshMaterialsFromHallway(hallwayGroup: THREE.Group) {
  let floorMat: THREE.Material | null = null;
  let wallMat: THREE.Material | null = null;
  let ceilingMat: THREE.Material | null = null;
  let trimWoodMat: THREE.Material | null = null;

  const refs: {
    hallNorthLeftMesh: THREE.Mesh | null;
    hallNorthBaseboardMesh: THREE.Mesh | null;
    stairDoorProxy: THREE.Object3D | null;
    stairHorrorDoor: HorrorDoorController | null;
    padlockParts: THREE.Object3D[];
  } = {
    hallNorthLeftMesh: null,
    hallNorthBaseboardMesh: null,
    stairDoorProxy: null,
    stairHorrorDoor: null,
    padlockParts: [],
  };

  hallwayGroup.traverse((obj) => {
    if (obj.userData?.propId === 'hall_stairwell_door') {
      refs.stairDoorProxy = obj;
    }
    if (obj.userData?.horrorDoor && obj.userData?.padlockParts) {
      refs.stairHorrorDoor = obj.userData.horrorDoor as HorrorDoorController;
      refs.padlockParts = obj.userData.padlockParts as THREE.Object3D[];
    }
    if (!(obj instanceof THREE.Mesh)) return;
    const geom = obj.geometry;

    if (geom instanceof THREE.PlaneGeometry) {
      const params = geom.parameters;
      if (
        Math.abs(obj.position.z - -12.6) < 0.05 &&
        Math.abs(obj.position.x - 1.34) < 0.1 &&
        Math.abs(params.width - 5.08) < 0.1
      ) {
        refs.hallNorthLeftMesh = obj;
        wallMat = obj.material as THREE.Material;
      } else if (
        Math.abs(obj.rotation.x + Math.PI / 2) < 0.05 &&
        Math.abs(obj.position.y - LOWER_Y) < 0.03
      ) {
        floorMat = obj.material as THREE.Material;
      } else if (
        Math.abs(obj.rotation.x - Math.PI / 2) < 0.05 &&
        obj.position.y > 3.2
      ) {
        ceilingMat = obj.material as THREE.Material;
      }
    } else if (geom instanceof THREE.BoxGeometry) {
      const params = geom.parameters;
      if (
        Math.abs(obj.position.z - -12.58) < 0.05 &&
        Math.abs(obj.position.x - 1.34) < 0.1 &&
        Math.abs(params.width - 5.08) < 0.1
      ) {
        refs.hallNorthBaseboardMesh = obj;
        trimWoodMat = obj.material as THREE.Material;
      }
    }
  });

  if (!refs.stairHorrorDoor && refs.stairDoorProxy) {
    let cur: THREE.Object3D | null = refs.stairDoorProxy;
    while (cur) {
      if (cur.userData?.horrorDoor) {
        refs.stairHorrorDoor = cur.userData.horrorDoor as HorrorDoorController;
        refs.padlockParts = (cur.userData.padlockParts as THREE.Object3D[] | undefined) ?? [];
        break;
      }
      cur = cur.parent;
    }
  }

  return {
    floorMat:
      floorMat ??
      new THREE.MeshStandardMaterial({ color: 0x3b271a, roughness: 0.86, metalness: 0.04 }),
    wallMat:
      wallMat ??
      new THREE.MeshStandardMaterial({ color: 0x3b352c, roughness: 0.92, metalness: 0.02 }),
    ceilingMat:
      ceilingMat ??
      new THREE.MeshStandardMaterial({ color: 0x26211c, roughness: 0.95, metalness: 0.0 }),
    darkOakMat: new THREE.MeshStandardMaterial({
      color: 0x26170f,
      roughness: 0.84,
      metalness: 0.06,
    }),
    trimWoodMat:
      trimWoodMat ??
      new THREE.MeshStandardMaterial({ color: 0x2f1e14, roughness: 0.84, metalness: 0.05 }),
    brassMat: new THREE.MeshStandardMaterial({
      color: 0xb28b42,
      roughness: 0.42,
      metalness: 0.82,
    }),
    ironMat: new THREE.MeshStandardMaterial({
      color: 0x2c2e33,
      roughness: 0.62,
      metalness: 0.72,
    }),
    hallNorthLeftMesh: refs.hallNorthLeftMesh,
    hallNorthBaseboardMesh: refs.hallNorthBaseboardMesh,
    stairHorrorDoor: refs.stairHorrorDoor,
    padlockParts: refs.padlockParts,
  };
}

function registerStairwellProp(mesh: THREE.Object3D, propId: PropId) {
  mesh.userData.propId = propId;
  mesh.layers.enable(1);
}

export function buildAct3Stairwell(hallwayGroup: THREE.Group): StairwellResult {
  const {
    floorMat,
    wallMat,
    ceilingMat,
    darkOakMat,
    trimWoodMat,
    hallNorthLeftMesh,
    hallNorthBaseboardMesh,
    stairHorrorDoor,
    padlockParts,
  } = findMeshMaterialsFromHallway(hallwayGroup);

  const stairwellGroup = new THREE.Group();
  stairwellGroup.visible = false;

  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];
  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMaterials.push(m);
    return m;
  };

  // --- 1. Split Hallway North Wall & Baseboard around the Stairwell Doorway (X: -0.54 .. +0.54) ---
  const hallH = 3.7;
  if (hallNorthLeftMesh) {
    hallNorthLeftMesh.visible = false;
    const westW = 0.66; // -1.20 .. -0.54
    const westWall = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(westW, hallH)), wallMat);
    westWall.position.set(-0.87, hallH / 2, -12.6);
    westWall.receiveShadow = true;
    hallwayGroup.add(westWall);

    const eastW = 3.34; // +0.54 .. +3.88
    const eastWall = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(eastW, hallH)), wallMat);
    eastWall.position.set(2.21, hallH / 2, -12.6);
    eastWall.receiveShadow = true;
    hallwayGroup.add(eastWall);

    const stairTopY = LOWER_Y + 2.32; // 2.67
    const transH = hallH - stairTopY;
    const transom = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(1.08, transH)), wallMat);
    transom.position.set(0, stairTopY + transH / 2, -12.6);
    hallwayGroup.add(transom);
  }

  if (hallNorthBaseboardMesh) {
    hallNorthBaseboardMesh.visible = false;
    const bWest = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.66, 0.16, 0.05)),
      trimWoodMat,
    );
    bWest.position.set(-0.87, LOWER_Y + 0.08, -12.58);
    hallwayGroup.add(bWest);

    const bEast = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(3.34, 0.16, 0.05)),
      trimWoodMat,
    );
    bEast.position.set(2.21, LOWER_Y + 0.08, -12.58);
    hallwayGroup.add(bEast);
  }

  // Stairwell door is already instantiated as a HorrorDoorController in hallwayBuilder.ts

  // --- 3. Entry Vestibule (Z: -13.65 .. -12.60, Y = 0.35) & South Return Walls ---
  const vestFloor = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(STAIR_HALF_W * 2, 1.05)),
    floorMat,
  );
  vestFloor.rotation.x = -Math.PI / 2;
  vestFloor.position.set(0, LOWER_Y, -13.125);
  vestFloor.receiveShadow = true;
  stairwellGroup.add(vestFloor);

  // Back-facing south walls flanking doorway inside stairwell (Z = -12.60, facing -Z)
  const southWestReturn = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(0.51, hallH)),
    wallMat,
  );
  southWestReturn.rotation.y = Math.PI;
  southWestReturn.position.set(-0.795, hallH / 2, -12.61);
  stairwellGroup.add(southWestReturn);

  const southEastReturn = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(0.51, hallH)),
    wallMat,
  );
  southEastReturn.rotation.y = Math.PI;
  southEastReturn.position.set(0.795, hallH / 2, -12.61);
  stairwellGroup.add(southEastReturn);

  const southTransomReturn = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(1.08, hallH - (LOWER_Y + 2.32))),
    wallMat,
  );
  southTransomReturn.rotation.y = Math.PI;
  southTransomReturn.position.set(0, LOWER_Y + 2.32 + (hallH - (LOWER_Y + 2.32)) / 2, -12.61);
  stairwellGroup.add(southTransomReturn);

  // --- 4. Ascending Wooden Staircase (16 Steps: Z = -13.65 .. -19.25, Y = 0.35 .. 3.85) ---
  const stepCount = 16;
  const stepDepth = STAIR_RUN / stepCount; // 0.35 m
  const totalRise = UPPER_Y - LOWER_Y; // 3.50 m
  const stepRise = totalRise / stepCount; // 0.21875 m

  for (let i = 0; i < stepCount; i++) {
    const zStart = STAIR_START_Z - i * stepDepth;
    const yBase = LOWER_Y + i * stepRise;
    const yTop = yBase + stepRise;

    // Riser board
    const riser = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(1.94, stepRise, 0.032)),
      trimWoodMat,
    );
    riser.position.set(0, yBase + stepRise / 2, zStart - 0.016);
    stairwellGroup.add(riser);

    // Worn hardwood tread with slight bullnose overhang
    const tread = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(1.98, 0.038, stepDepth + 0.04)),
      floorMat,
    );
    tread.position.set(0, yTop - 0.019, zStart - stepDepth / 2 + 0.012);
    tread.receiveShadow = true;
    stairwellGroup.add(tread);
  }

  // Angled Staircase Stringers & Handrails on both sides
  const slopeAngle = Math.atan2(totalRise, STAIR_RUN);
  const slopeLen = Math.hypot(STAIR_RUN, totalRise);
  const midZ = (STAIR_START_Z + STAIR_END_Z) / 2;
  const midY = (LOWER_Y + UPPER_Y) / 2;

  [-0.96, 0.96].forEach((sideX) => {
    // Diagonal stringer beam
    const stringer = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.11, 0.22, slopeLen + 0.35)),
      trimWoodMat,
    );
    stringer.position.set(sideX, midY - 0.05, midZ);
    stringer.rotation.x = slopeAngle;
    stairwellGroup.add(stringer);

    // Handrail post at bottom & top
    const bottomPost = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.085, 0.96, 0.085)),
      darkOakMat,
    );
    bottomPost.position.set(sideX * 0.92, LOWER_Y + 0.48, STAIR_START_Z + 0.05);
    stairwellGroup.add(bottomPost);

    const postCapB = new THREE.Mesh(
      trackGeom(new THREE.SphereGeometry(0.052, 10, 8)),
      darkOakMat,
    );
    postCapB.position.set(sideX * 0.92, LOWER_Y + 0.98, STAIR_START_Z + 0.05);
    stairwellGroup.add(postCapB);

    const topPost = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.085, 0.96, 0.085)),
      darkOakMat,
    );
    topPost.position.set(sideX * 0.92, UPPER_Y + 0.48, STAIR_END_Z - 0.05);
    stairwellGroup.add(topPost);

    const postCapT = new THREE.Mesh(
      trackGeom(new THREE.SphereGeometry(0.052, 10, 8)),
      darkOakMat,
    );
    postCapT.position.set(sideX * 0.92, UPPER_Y + 0.98, STAIR_END_Z - 0.05);
    stairwellGroup.add(postCapT);

    // Continuous sloped handrail
    const rail = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.06, 0.05, slopeLen + 0.2)),
      darkOakMat,
    );
    rail.position.set(sideX * 0.92, midY + 0.88, midZ);
    rail.rotation.x = slopeAngle;
    stairwellGroup.add(rail);

    // Vertical balusters every 2 steps
    for (let s = 1; s < stepCount; s += 2) {
      const bz = STAIR_START_Z - (s + 0.5) * stepDepth;
      const by = LOWER_Y + (s + 0.5) * stepRise;
      const baluster = new THREE.Mesh(
        trackGeom(new THREE.CylinderGeometry(0.015, 0.02, 0.86, 6)),
        trimWoodMat,
      );
      baluster.position.set(sideX * 0.92, by + 0.43, bz);
      stairwellGroup.add(baluster);
    }
  });

  // --- 5. Sloped Stairwell Side Walls & Ceiling Soffit ---
  const wallTotalLen = -12.6 - LANDING_NORTH_Z; // 8.85 m
  const wallCenterZ = (-12.6 + LANDING_NORTH_Z) / 2; // -17.025
  const fullWallH = CEIL_UPPER_Y - LOWER_Y; // 7.05 m

  // East Stairwell Wall (X = +1.05, facing -X)
  const eastStairWall = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(wallTotalLen, fullWallH)),
    wallMat,
  );
  eastStairWall.rotation.y = -Math.PI / 2;
  eastStairWall.position.set(STAIR_HALF_W, LOWER_Y + fullWallH / 2, wallCenterZ);
  eastStairWall.receiveShadow = true;
  stairwellGroup.add(eastStairWall);

  // West Stairwell Wall (X = -1.05, facing +X) split around Upper Bedroom Door (Z: -20.87 .. -19.83, Y: 3.85 .. 6.15)
  const westLowerSlopeSpan = -12.6 - -19.83; // 7.23 m
  const westLowerWall = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(westLowerSlopeSpan, fullWallH)),
    wallMat,
  );
  westLowerWall.rotation.y = Math.PI / 2;
  westLowerWall.position.set(-STAIR_HALF_W, LOWER_Y + fullWallH / 2, (-12.6 + -19.83) / 2);
  westLowerWall.receiveShadow = true;
  stairwellGroup.add(westLowerWall);

  const westNorthSpan = -20.87 - LANDING_NORTH_Z; // 0.58 m
  const westNorthWall = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(westNorthSpan, fullWallH)),
    wallMat,
  );
  westNorthWall.rotation.y = Math.PI / 2;
  westNorthWall.position.set(-STAIR_HALF_W, LOWER_Y + fullWallH / 2, (-20.87 + LANDING_NORTH_Z) / 2);
  stairwellGroup.add(westNorthWall);

  // Transom & under-floor infill around Bedroom door
  const bedDoorTopY = UPPER_Y + 2.3; // 6.15
  const westTransomH = CEIL_UPPER_Y - bedDoorTopY; // 1.25
  const westDoorTransom = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(1.04, westTransomH)),
    wallMat,
  );
  westDoorTransom.rotation.y = Math.PI / 2;
  westDoorTransom.position.set(-STAIR_HALF_W, bedDoorTopY + westTransomH / 2, -20.35);
  stairwellGroup.add(westDoorTransom);

  // Sloped ceiling soffit rising above stairs + flat ceiling above landing & vestibule
  const vestCeil = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(STAIR_HALF_W * 2, 1.05)),
    ceilingMat,
  );
  vestCeil.rotation.x = Math.PI / 2;
  vestCeil.position.set(0, hallH, -13.125);
  stairwellGroup.add(vestCeil);

  const stairCeilLen = Math.hypot(STAIR_RUN, CEIL_UPPER_Y - hallH);
  const stairCeilPitch = Math.atan2(CEIL_UPPER_Y - hallH, STAIR_RUN);
  const stairCeil = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(STAIR_HALF_W * 2, stairCeilLen + 0.15)),
    ceilingMat,
  );
  stairCeil.rotation.x = Math.PI / 2 + stairCeilPitch;
  stairCeil.position.set(0, (hallH + CEIL_UPPER_Y) / 2, midZ);
  stairwellGroup.add(stairCeil);

  // Decorative dark oak rafters along sloped ceiling
  for (let b = 0; b < 4; b++) {
    const t = (b + 0.5) / 4;
    const bz = STAIR_START_Z - t * STAIR_RUN;
    const by = hallH + t * (CEIL_UPPER_Y - hallH) - 0.06;
    const beam = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(STAIR_HALF_W * 2, 0.14, 0.14)),
      darkOakMat,
    );
    beam.position.set(0, by, bz);
    stairwellGroup.add(beam);
  }

  // --- 6. Upper Landing (X: -1.05 .. +1.05, Z: -21.45 .. -19.25, Y = 3.85) ---
  const landingFloor = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(STAIR_HALF_W * 2, 2.2)),
    floorMat,
  );
  landingFloor.rotation.x = -Math.PI / 2;
  landingFloor.position.set(0, UPPER_Y, -20.35);
  landingFloor.receiveShadow = true;
  stairwellGroup.add(landingFloor);

  const landingCeil = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(STAIR_HALF_W * 2, 2.2)),
    ceilingMat,
  );
  landingCeil.rotation.x = Math.PI / 2;
  landingCeil.position.set(0, CEIL_UPPER_Y, -20.35);
  stairwellGroup.add(landingCeil);

  // Upper landing baseboards
  const landBaseEast = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.05, 0.15, 2.2)),
    trimWoodMat,
  );
  landBaseEast.position.set(STAIR_HALF_W - 0.025, UPPER_Y + 0.075, -20.35);
  stairwellGroup.add(landBaseEast);

  // --- 7. North Landing Wall with Small Moonlit Window (Z = -21.45, X = 0.0) ---
  // Window opening: X [-0.46 .. +0.46] (w = 0.92), Y [UPPER_Y + 1.05 .. UPPER_Y + 2.35] (4.90 .. 6.20)
  const winW = 0.92;
  const winBottomY = UPPER_Y + 1.05; // 4.90
  const winTopY = UPPER_Y + 2.35; // 6.20
  const winH = winTopY - winBottomY; // 1.30

  const northLeft = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(STAIR_HALF_W - 0.46, CEIL_UPPER_Y - UPPER_Y)),
    wallMat,
  );
  northLeft.position.set(-0.755, (UPPER_Y + CEIL_UPPER_Y) / 2, LANDING_NORTH_Z);
  stairwellGroup.add(northLeft);

  const northRight = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(STAIR_HALF_W - 0.46, CEIL_UPPER_Y - UPPER_Y)),
    wallMat,
  );
  northRight.position.set(0.755, (UPPER_Y + CEIL_UPPER_Y) / 2, LANDING_NORTH_Z);
  stairwellGroup.add(northRight);

  const northBelow = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(winW, winBottomY - UPPER_Y)),
    wallMat,
  );
  northBelow.position.set(0, UPPER_Y + (winBottomY - UPPER_Y) / 2, LANDING_NORTH_Z);
  stairwellGroup.add(northBelow);

  const northAbove = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(winW, CEIL_UPPER_Y - winTopY)),
    wallMat,
  );
  northAbove.position.set(0, winTopY + (CEIL_UPPER_Y - winTopY) / 2, LANDING_NORTH_Z);
  stairwellGroup.add(northAbove);

  // Recessed Window Frame, Sill, Mullions & Storm Sky Backdrop
  const winSill = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(winW + 0.16, 0.06, 0.16)),
    darkOakMat,
  );
  winSill.position.set(0, winBottomY - 0.02, LANDING_NORTH_Z + 0.04);
  stairwellGroup.add(winSill);

  [-winW / 2 - 0.04, winW / 2 + 0.04].forEach((fx) => {
    const jamb = new THREE.Mesh(
      trackGeom(new THREE.BoxGeometry(0.08, winH + 0.12, 0.12)),
      darkOakMat,
    );
    jamb.position.set(fx, (winBottomY + winTopY) / 2, LANDING_NORTH_Z + 0.02);
    stairwellGroup.add(jamb);
  });
  const winHeader = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(winW + 0.16, 0.09, 0.12)),
    darkOakMat,
  );
  winHeader.position.set(0, winTopY + 0.04, LANDING_NORTH_Z + 0.02);
  stairwellGroup.add(winHeader);

  // Mullions (2x2 grid)
  const vMullion = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.035, winH, 0.04)),
    darkOakMat,
  );
  vMullion.position.set(0, (winBottomY + winTopY) / 2, LANDING_NORTH_Z - 0.02);
  stairwellGroup.add(vMullion);

  const hMullion = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(winW, 0.035, 0.04)),
    darkOakMat,
  );
  hMullion.position.set(0, (winBottomY + winTopY) / 2, LANDING_NORTH_Z - 0.02);
  stairwellGroup.add(hMullion);

  // Cold moonlit glass & exterior night backdrop
  const moonBackdropMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x162438,
    }),
  );
  const moonBackdrop = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(winW + 0.6, winH + 0.6)),
    moonBackdropMat,
  );
  moonBackdrop.position.set(0, (winBottomY + winTopY) / 2, LANDING_NORTH_Z - 0.35);
  stairwellGroup.add(moonBackdrop);

  const glassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b5878,
      emissive: 0x1a304d,
      emissiveIntensity: 0.72,
      roughness: 0.18,
      metalness: 0.1,
      transparent: true,
      opacity: 0.42,
    }),
  );
  const landingGlass = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(winW, winH)), glassMat);
  landingGlass.position.set(0, (winBottomY + winTopY) / 2, LANDING_NORTH_Z - 0.03);
  stairwellGroup.add(landingGlass);

  // --- 8. Old Man's Bedroom Door on West Wall of Upper Landing (X = -1.05, Y = 3.85, Z = -20.35) ---
  const bedroomHorrorDoor: HorrorDoorController = createHorrorDoor({
    openAngle: 1.48,
    swingSign: 1,
  });
  bedroomHorrorDoor.group.position.set(-STAIR_HALF_W, UPPER_Y, -20.35);
  bedroomHorrorDoor.group.rotation.y = Math.PI / 2;
  const bedDoorScaleX = 1.04 / 0.9;
  const bedDoorScaleY = 2.3 / 2.05;
  bedroomHorrorDoor.group.scale.set(bedDoorScaleX, bedDoorScaleY, bedDoorScaleX);
  bedroomHorrorDoor.doorLeaf.userData.horrorDoor = bedroomHorrorDoor;

  const bedroomDoorProxy = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.96, 2.08, 0.28)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false })),
  );
  bedroomDoorProxy.position.set(0.45, 1.025, 0);
  registerStairwellProp(bedroomDoorProxy, 'oldman_bedroom_door');
  bedroomDoorProxy.layers.disableAll();
  bedroomHorrorDoor.doorLeaf.add(bedroomDoorProxy);

  stairwellGroup.add(bedroomHorrorDoor.group);

  // --- 9. Shadowless Cold Moonlight Lights ---
  const landingMoonLight = new THREE.PointLight(0x6b90c4, 0.85, 7.6, 1.7);
  landingMoonLight.position.set(0, UPPER_Y + 2.0, LANDING_NORTH_Z + 0.55);
  landingMoonLight.castShadow = false;
  stairwellGroup.add(landingMoonLight);

  const midStairSpill = new THREE.PointLight(0x4b658c, 0.28, 6.4, 2.0);
  midStairSpill.position.set(0, midY + 2.0, midZ);
  midStairSpill.castShadow = false;
  stairwellGroup.add(midStairSpill);

  const lights: THREE.Light[] = [landingMoonLight, midStairSpill];
  const interactables: THREE.Object3D[] = [bedroomDoorProxy];

  // --- 10. Colliders ---
  const colliders: AABB2D[] = [
    // East wall
    { minX: STAIR_HALF_W, maxX: STAIR_HALF_W + 0.25, minZ: -21.6, maxZ: -12.6 },
    // West wall south of bedroom doorway
    { minX: -STAIR_HALF_W - 0.25, maxX: -STAIR_HALF_W, minZ: -19.83, maxZ: -12.6 },
    // West wall north of bedroom doorway
    { minX: -STAIR_HALF_W - 0.25, maxX: -STAIR_HALF_W, minZ: -21.6, maxZ: -20.87 },
    // North landing wall
    { minX: -STAIR_HALF_W - 0.25, maxX: STAIR_HALF_W + 0.25, minZ: -21.7, maxZ: LANDING_NORTH_Z },
  ];

  const stairwellDoorBlocker: AABB2D = {
    minX: -0.58,
    maxX: 0.58,
    minZ: -12.84,
    maxZ: -12.5,
  };

  const bedroomDoorBlocker: AABB2D = {
    minX: -1.22,
    maxX: -0.94,
    minZ: -20.9,
    maxZ: -19.8,
  };

  // --- 11. Door State & Helpers ---
  let stairwellDoorUnlocked = false;
  let stairwellDoorOpen = false;

  const unlockAndToggleStairwellDoor = (
    hasKey: boolean,
  ): 'unlocked_opened' | 'toggled' | 'locked' => {
    if (!stairwellDoorUnlocked) {
      if (!hasKey) return 'locked';
      stairwellDoorUnlocked = true;
      stairwellDoorOpen = true;
      for (let i = 0; i < padlockParts.length; i++) {
        padlockParts[i].visible = false;
      }
      stairHorrorDoor?.open(0.55);
      return 'unlocked_opened';
    }
    stairwellDoorOpen = !stairwellDoorOpen;
    if (stairwellDoorOpen) {
      stairHorrorDoor?.open(0.55);
    } else {
      stairHorrorDoor?.close(0.55);
    }
    return 'toggled';
  };

  const toggleBedroomDoor = (): boolean => {
    bedroomHorrorDoor.toggle(0.55);
    return bedroomHorrorDoor.isOpen();
  };

  const isInsideStairwellBounds = (x: number, z: number): boolean => {
    return x >= -STAIR_HALF_W - 0.15 && x <= STAIR_HALF_W + 0.15 && z <= -12.55 && z >= -21.6;
  };

  const isOnStairs = (x: number, z: number): boolean => {
    return (
      stairwellDoorUnlocked &&
      x >= -STAIR_HALF_W - 0.05 &&
      x <= STAIR_HALF_W + 0.05 &&
      z <= STAIR_START_Z &&
      z >= STAIR_END_Z
    );
  };

  const groundHeightAt = (_x: number, z: number): number => {
    if (z >= STAIR_START_Z) return LOWER_Y;
    if (z <= STAIR_END_Z) return UPPER_Y;
    const t = THREE.MathUtils.clamp((STAIR_START_Z - z) / STAIR_RUN, 0, 1);
    return LOWER_Y + t * totalRise;
  };

  let cachedHallwaySource: AABB2D[] | null = null;
  let cachedHallwaySourceLen = -1;
  let cachedPatchedHallwayColliders: AABB2D[] | null = null;

  const patchHallwayColliders = (hallwayColliders: AABB2D[]): AABB2D[] => {
    if (
      cachedPatchedHallwayColliders &&
      cachedHallwaySource === hallwayColliders &&
      cachedHallwaySourceLen === hallwayColliders.length
    ) {
      return cachedPatchedHallwayColliders;
    }
    const patched: AABB2D[] = [];
    for (const c of hallwayColliders) {
      if (
        Math.abs(c.minX - -1.48) < 0.06 &&
        Math.abs(c.maxX - 3.88) < 0.06 &&
        Math.abs(c.minZ - -12.88) < 0.06
      ) {
        patched.push({ minX: -1.48, maxX: -0.54, minZ: -12.88, maxZ: -12.6 });
        patched.push({ minX: 0.54, maxX: 3.88, minZ: -12.88, maxZ: -12.6 });
      } else {
        patched.push(c);
      }
    }
    cachedHallwaySource = hallwayColliders;
    cachedHallwaySourceLen = hallwayColliders.length;
    cachedPatchedHallwayColliders = patched;
    return patched;
  };

  const setGraphicsQuality = (quality: ResolvedGraphicsQuality) => {
    const profile = GRAPHICS_TIER_PROFILES[quality];
    midStairSpill.visible = true;
    midStairSpill.intensity = 0.28 * profile.secondaryLightsScale;
  };

  const update = (elapsed: number, dt: number) => {
    bedroomHorrorDoor.update(dt);

    // Subtle stormy moonlight cloud drift intensity modulation
    const cloudDrift = 0.92 + Math.sin(elapsed * 0.42) * 0.08;
    landingMoonLight.intensity = 0.85 * cloudDrift;
  };

  const dispose = () => {
    bedroomHorrorDoor.dispose();
    for (const g of ownedGeometries) g.dispose();
    for (const m of ownedMaterials) m.dispose();
  };

  return {
    stairwellGroup,
    lights,
    interactables,
    colliders,
    stairwellDoorBlocker,
    bedroomDoorBlocker,
    isStairwellDoorUnlocked: () => stairwellDoorUnlocked,
    isStairwellDoorOpen: () => stairHorrorDoor?.isOpen() ?? stairwellDoorOpen,
    unlockAndToggleStairwellDoor,
    isBedroomDoorOpen: () => bedroomHorrorDoor.isOpen(),
    toggleBedroomDoor,
    isInsideStairwellBounds,
    isOnStairs,
    groundHeightAt,
    patchHallwayColliders,
    setGraphicsQuality,
    update,
    dispose,
  };
}
