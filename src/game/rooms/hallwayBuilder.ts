import * as THREE from 'three';
import {
  getCachedAssetBlobUrl,
  getPreloadedHallwayPaintingImage,
  preloadHallwayPaintingImages,
} from '../core/assetPreloader';
import { GRAPHICS_TIER_PROFILES } from '../core/graphicsQuality';
import type { ProceduralTexturePack } from '../textures';
import type { HoveredPropInfo, Language, ResolvedGraphicsQuality } from '../types';
import {
  registerPropTarget,
  type AABB2D,
  type SharedRoomDims,
  type SharedRoomMaterials,
} from './livingRoomBuilder';
import { createHorrorDoor, type HorrorDoorController } from './door';

function buildHallwayPaintingTexture(
  url: string,
  anisotropy: number,
  isDisposedFn: () => boolean,
): THREE.Texture {
  const preloaded = getPreloadedHallwayPaintingImage(url);
  if (preloaded) {
    const tex = new THREE.Texture(preloaded);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.max(1, anisotropy);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  }

  const fallbackCanvas = document.createElement('canvas');
  fallbackCanvas.width = 16;
  fallbackCanvas.height = 16;
  const ctx = fallbackCanvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#181410';
    ctx.fillRect(0, 0, 16, 16);
  }

  const tex = new THREE.Texture<TexImageSource>(fallbackCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;

  void preloadHallwayPaintingImages();
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.decoding = 'async';
  img.onload = () => {
    if (isDisposedFn()) return;
    tex.image = img;
    tex.needsUpdate = true;
  };
  img.src = getCachedAssetBlobUrl(url) ?? url;
  return tex;
}

function createDecorativeFramedPainting(options: {
  url: string;
  artWidth: number;
  artHeight: number;
  anisotropy: number;
  frameMaterial: THREE.Material;
  isDisposedFn: () => boolean;
  trackGeom: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  trackTex: <T extends THREE.Texture>(t: T) => T;
}): THREE.Group {
  const {
    url,
    artWidth,
    artHeight,
    anisotropy,
    frameMaterial,
    isDisposedFn,
    trackGeom,
    trackMat,
    trackTex,
  } = options;

  const group = new THREE.Group();
  const frameBorder = 0.14;
  const frameDepth = 0.04;

  const frameMesh = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(artWidth + frameBorder, artHeight + frameBorder, frameDepth)),
    frameMaterial,
  );
  frameMesh.castShadow = false;
  frameMesh.receiveShadow = true;
  group.add(frameMesh);

  const texture = trackTex(buildHallwayPaintingTexture(url, anisotropy, isDisposedFn));
  const artMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.78,
      metalness: 0.02,
      envMapIntensity: 0.65,
    }),
  );

  const artMesh = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(artWidth, artHeight)),
    artMat,
  );
  artMesh.position.z = frameDepth * 0.5 + 0.004;
  artMesh.castShadow = false;
  artMesh.receiveShadow = true;
  group.add(artMesh);

  return group;
}

export interface HallwayResult {
  hallwayGroup: THREE.Group;
  hallwayLights: THREE.Light[];
  hallwayInteractables: THREE.Object3D[];
  colliders: AABB2D[];
  studyDoorBlocker: AABB2D;
  kitchenDoorBlocker: AABB2D;
  isOnHallwayRugAt: (x: number, z: number) => boolean;
  setHallwayVisible: (visible: boolean) => void;
  setHallwayGraphicsQuality?: (quality: ResolvedGraphicsQuality) => void;
  toggleStudyDoor: () => boolean;
  closeStudyDoor: (fastSlam?: boolean, permanentLock?: boolean) => boolean;
  isStudyDoorOpen: () => boolean;
  isStudyPermanentlyLocked: () => boolean;
  setOnStudyDoorSlamComplete: (cb: () => void) => void;
  toggleKitchenDoor: () => boolean;
  isKitchenDoorOpen: () => boolean;
  updateHallwayDoors: (dt: number) => void;
  disposeHallwayDoors: () => void;
}

export function buildHallway(
  textures: ProceduralTexturePack,
  materials: SharedRoomMaterials,
  dims: SharedRoomDims,
): HallwayResult {
  const {
    floorMat,
    wallMat,
    trimWoodMat,
    darkOakMat,
    brassMat,
    ironMat,
    ceilingMat,
    rugMat,
  } = materials;
  const { H, UPPER_Y, doorTopY, bwTransomH } = dims;

  // --- L-Shaped Main Hallway Hub (Zone Culled until Exit Door Unlocks!) ---
  // Leg 1: X [-1.2 .. +1.2], Z [-6.0 .. -12.6]
  // Leg 2: X [+1.2 .. +7.8], Z [-10.2 .. -12.6]
  const hallwayGroup = new THREE.Group();
  hallwayGroup.visible = false; // Zone Culling Optimization

  const hallwayDoorProxies: THREE.Object3D[] = [];
  const colliders: AABB2D[] = [];

  // Hallway Floors & Ceilings
  const hallLeg1Floor = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 6.6), floorMat);
  hallLeg1Floor.rotation.x = -Math.PI / 2;
  hallLeg1Floor.position.set(0, UPPER_Y, -9.3);
  hallLeg1Floor.receiveShadow = true;
  hallwayGroup.add(hallLeg1Floor);

  const hallLeg2Floor = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 2.4), floorMat);
  hallLeg2Floor.rotation.x = -Math.PI / 2;
  hallLeg2Floor.position.set(4.5, UPPER_Y, -11.4);
  hallLeg2Floor.receiveShadow = true;
  hallwayGroup.add(hallLeg2Floor);

  const hallLeg1Ceil = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 6.6), ceilingMat);
  hallLeg1Ceil.rotation.x = Math.PI / 2;
  hallLeg1Ceil.position.set(0, H, -9.3);
  hallwayGroup.add(hallLeg1Ceil);

  const hallLeg2Ceil = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 2.4), ceilingMat);
  hallLeg2Ceil.rotation.x = Math.PI / 2;
  hallLeg2Ceil.position.set(4.5, H, -11.4);
  hallwayGroup.add(hallLeg2Ceil);

  // Hallway Persian Runner Rugs
  const hallRunner1 = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 5.6), rugMat);
  hallRunner1.rotation.x = -Math.PI / 2;
  hallRunner1.position.set(0, UPPER_Y + 0.012, -9.2);
  hallRunner1.receiveShadow = true;
  hallwayGroup.add(hallRunner1);

  const hallRunner2 = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.12), rugMat);
  hallRunner2.rotation.x = -Math.PI / 2;
  hallRunner2.position.set(4.3, UPPER_Y + 0.012, -11.4);
  hallRunner2.receiveShadow = true;
  hallwayGroup.add(hallRunner2);

  // Hallway South Return Walls around Living Room exit door (Z = -6.04, facing -Z)
  const hallSouthL = new THREE.Mesh(new THREE.PlaneGeometry(0.65, H), wallMat);
  hallSouthL.rotation.y = Math.PI;
  hallSouthL.position.set(-0.875, H / 2, -6.02);
  hallwayGroup.add(hallSouthL);

  const hallSouthR = new THREE.Mesh(new THREE.PlaneGeometry(0.65, H), wallMat);
  hallSouthR.rotation.y = Math.PI;
  hallSouthR.position.set(0.875, H / 2, -6.02);
  hallwayGroup.add(hallSouthR);

  const hallSouthTransom = new THREE.Mesh(new THREE.PlaneGeometry(1.1, bwTransomH), wallMat);
  hallSouthTransom.rotation.y = Math.PI;
  hallSouthTransom.position.set(0, doorTopY + bwTransomH / 2, -6.02);
  hallwayGroup.add(hallSouthTransom);

  // Leg 1 West Wall (X = -1.2, facing +X) split around Study Door opening (Z: -9.52 .. -8.48)
  const hallWestFront = new THREE.Mesh(new THREE.PlaneGeometry(2.48, H), wallMat);
  hallWestFront.rotation.y = Math.PI / 2;
  hallWestFront.position.set(-1.2, H / 2, -7.24);
  hallWestFront.receiveShadow = true;
  hallwayGroup.add(hallWestFront);

  const hallWestBack = new THREE.Mesh(new THREE.PlaneGeometry(3.08, H), wallMat);
  hallWestBack.rotation.y = Math.PI / 2;
  hallWestBack.position.set(-1.2, H / 2, -11.06);
  hallWestBack.receiveShadow = true;
  hallwayGroup.add(hallWestBack);

  const studyTopY = UPPER_Y + 2.3;
  const studyTransomH = H - studyTopY;
  const hallWestTransom = new THREE.Mesh(new THREE.PlaneGeometry(1.04, studyTransomH), wallMat);
  hallWestTransom.rotation.y = Math.PI / 2;
  hallWestTransom.position.set(-1.2, studyTopY + studyTransomH / 2, -9.0);
  hallwayGroup.add(hallWestTransom);
  // Real Act 2 Study / Library mounts directly behind this doorway (X: -9.4 .. -1.2)

  // Leg 1 East Wall (X = +1.2, facing -X, Z: -6.0 .. -10.2)
  const hallEastLeg1 = new THREE.Mesh(new THREE.PlaneGeometry(4.2, H), wallMat);
  hallEastLeg1.rotation.y = -Math.PI / 2;
  hallEastLeg1.position.set(1.2, H / 2, -8.1);
  hallEastLeg1.receiveShadow = true;
  hallwayGroup.add(hallEastLeg1);

  // North Wall across Leg 1 + Leg 2 (X: -1.2 .. +7.8, Z = -12.6, facing +Z) split around Kitchen Door (X: 3.88 .. 4.92)
  const hallNorthLeft = new THREE.Mesh(new THREE.PlaneGeometry(5.08, H), wallMat);
  hallNorthLeft.position.set(1.34, H / 2, -12.6);
  hallNorthLeft.receiveShadow = true;
  hallwayGroup.add(hallNorthLeft);

  const hallNorthRight = new THREE.Mesh(new THREE.PlaneGeometry(2.88, H), wallMat);
  hallNorthRight.position.set(6.36, H / 2, -12.6);
  hallNorthRight.receiveShadow = true;
  hallwayGroup.add(hallNorthRight);

  const kitchenTopY = UPPER_Y + 2.3;
  const kitchenTransomH = H - kitchenTopY;
  const hallNorthKitchenTransom = new THREE.Mesh(
    new THREE.PlaneGeometry(1.04, kitchenTransomH),
    wallMat,
  );
  hallNorthKitchenTransom.position.set(4.4, kitchenTopY + kitchenTransomH / 2, -12.6);
  hallwayGroup.add(hallNorthKitchenTransom);
  // Real Act 2 Old Kitchen mounts directly behind this doorway (X: 1.5 .. 7.7, Z: -19.2 .. -12.6)

  // Leg 2 South Wall (X: +1.2 .. +7.8, length 6.6, Z = -10.2, facing -Z)
  const hallSouthLeg2 = new THREE.Mesh(new THREE.PlaneGeometry(6.6, H), wallMat);
  hallSouthLeg2.rotation.y = Math.PI;
  hallSouthLeg2.position.set(4.5, H / 2, -10.2);
  hallSouthLeg2.receiveShadow = true;
  hallwayGroup.add(hallSouthLeg2);

  // Leg 2 East Wall (X = +7.8, Z: -10.2 .. -12.6, facing -X)
  const hallEastEnd = new THREE.Mesh(new THREE.PlaneGeometry(2.4, H), wallMat);
  hallEastEnd.rotation.y = -Math.PI / 2;
  hallEastEnd.position.set(7.8, H / 2, -11.4);
  hallEastEnd.receiveShadow = true;
  hallwayGroup.add(hallEastEnd);

  // Hallway Baseboards & Crown Trim
  const addHallTrim = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    rotY = 0,
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), trimWoodMat);
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    hallwayGroup.add(m);
  };
  addHallTrim(5.08, 0.16, 0.05, 1.34, UPPER_Y + 0.08, -12.58);
  addHallTrim(2.88, 0.16, 0.05, 6.36, UPPER_Y + 0.08, -12.58);
  addHallTrim(6.6, 0.16, 0.05, 4.5, UPPER_Y + 0.08, -10.22);
  addHallTrim(4.2, 0.16, 0.05, 1.18, UPPER_Y + 0.08, -8.1, Math.PI / 2);
  addHallTrim(2.4, 0.16, 0.05, 7.78, UPPER_Y + 0.08, -11.4, Math.PI / 2);
  addHallTrim(9.0, 0.11, 0.06, 3.3, H - 0.055, -12.57);
  addHallTrim(6.6, 0.11, 0.06, 4.5, H - 0.055, -10.23);

  // --- Door 1: Front Entrance Door (East end of Leg 2, X = 7.76, Z = -11.4, chained & locked) ---
  const frontHorrorDoor: HorrorDoorController = createHorrorDoor({
    openAngle: 0,
    swingSign: -1,
  });
  frontHorrorDoor.group.position.set(7.76, UPPER_Y, -11.4);
  frontHorrorDoor.group.rotation.y = -Math.PI / 2;
  const frontScaleX = 1.28 / 0.9;
  const frontScaleY = 2.42 / 2.05;
  frontHorrorDoor.group.scale.set(frontScaleX, frontScaleY, frontScaleX);

  // Iron security chains & heavy padlock across the front entrance door leaf
  for (let c = 0; c < 9; c++) {
    const link = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.009, 6, 12), ironMat);
    link.position.set(0.11 + c * 0.085, 0.9 + Math.sin(c * 0.7) * 0.02, 0.068);
    link.rotation.y = c % 2 === 0 ? 0.3 : 1.4;
    frontHorrorDoor.doorLeaf.add(link);
  }
  const frontPadlock = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.09, 0.03), brassMat);
  frontPadlock.position.set(0.45, 0.84, 0.082);
  frontHorrorDoor.doorLeaf.add(frontPadlock);

  const frontDoorProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.96, 2.08, 0.24),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  frontDoorProxy.position.set(0.45, 1.025, 0.03);
  registerPropTarget(frontDoorProxy, 'hall_front_door');
  frontDoorProxy.layers.disableAll();
  frontHorrorDoor.doorLeaf.add(frontDoorProxy);
  hallwayDoorProxies.push(frontDoorProxy);
  hallwayGroup.add(frontHorrorDoor.group);

  // --- Door 2: Study / Library Door (West wall of Leg 1, X = -1.2, Z = -9.0, UNLOCKED) ---
  const studyHorrorDoor: HorrorDoorController = createHorrorDoor({
    openAngle: 1.48,
    swingSign: 1,
  });
  studyHorrorDoor.group.position.set(-1.2, UPPER_Y, -9.0);
  studyHorrorDoor.group.rotation.y = Math.PI / 2;
  const stdDoorScaleX = 1.04 / 0.9;
  const stdDoorScaleY = 2.3 / 2.05;
  studyHorrorDoor.group.scale.set(stdDoorScaleX, stdDoorScaleY, stdDoorScaleX);

  const studyDoorProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.96, 2.08, 0.26),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  studyDoorProxy.position.set(0.45, 1.025, 0.02);
  registerPropTarget(studyDoorProxy, 'hall_study_door');
  studyDoorProxy.layers.disableAll();
  studyHorrorDoor.doorLeaf.add(studyDoorProxy);
  hallwayDoorProxies.push(studyDoorProxy);
  hallwayGroup.add(studyHorrorDoor.group);

  // --- Door 3: Old Kitchen Door (North wall of Leg 2, X = 4.4, Z = -12.6, unlocked by Rusty Kitchen Key) ---
  const kitchenHorrorDoor: HorrorDoorController = createHorrorDoor({
    openAngle: 1.48,
    swingSign: 1,
  });
  kitchenHorrorDoor.group.position.set(4.4, UPPER_Y, -12.6);
  kitchenHorrorDoor.group.scale.set(stdDoorScaleX, stdDoorScaleY, stdDoorScaleX);

  const kitchenDoorProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.96, 2.08, 0.26),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  kitchenDoorProxy.position.set(0.45, 1.025, 0.02);
  registerPropTarget(kitchenDoorProxy, 'hall_kitchen_door');
  kitchenDoorProxy.layers.disableAll();
  kitchenHorrorDoor.doorLeaf.add(kitchenDoorProxy);
  hallwayDoorProxies.push(kitchenDoorProxy);
  hallwayGroup.add(kitchenHorrorDoor.group);

  // --- Door 4: Stairwell Door (North wall of Leg 1, X = 0.0, Z = -12.6, Heavy Brass Padlock) ---
  const stairHorrorDoor: HorrorDoorController = createHorrorDoor({
    openAngle: 1.46,
    swingSign: 1,
  });
  stairHorrorDoor.group.position.set(0.0, UPPER_Y, -12.6);
  const stairScaleX = 1.08 / 0.9;
  const stairScaleY = 2.32 / 2.05;
  stairHorrorDoor.group.scale.set(stairScaleX, stairScaleY, stairScaleX);

  // Heavy iron hasp & oversized Brass Padlock attached on the Hallway (+Z) face of the leaf
  const stairHasp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.048, 0.022), ironMat);
  stairHasp.position.set(0.75, 0.95, 0.058);
  stairHorrorDoor.doorLeaf.add(stairHasp);
  const stairPadlockBody = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.098, 0.034), brassMat);
  stairPadlockBody.position.set(0.78, 0.87, 0.075);
  stairHorrorDoor.doorLeaf.add(stairPadlockBody);
  const stairPadlockShackle = new THREE.Mesh(
    new THREE.TorusGeometry(0.027, 0.008, 8, 14, Math.PI),
    ironMat,
  );
  stairPadlockShackle.position.set(0.78, 0.925, 0.075);
  stairHorrorDoor.doorLeaf.add(stairPadlockShackle);

  const stairDoorProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.96, 2.08, 0.26),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  stairDoorProxy.position.set(0.45, 1.025, 0.02);
  registerPropTarget(stairDoorProxy, 'hall_stairwell_door');
  stairDoorProxy.layers.disableAll();
  stairHorrorDoor.doorLeaf.add(stairDoorProxy);
  stairHorrorDoor.group.userData.horrorDoor = stairHorrorDoor;
  stairHorrorDoor.group.userData.padlockParts = [
    stairHasp,
    stairPadlockBody,
    stairPadlockShackle,
  ];
  hallwayDoorProxies.push(stairDoorProxy);
  hallwayGroup.add(stairHorrorDoor.group);

  // Hallway Console Table (East wall of Leg 1, X = 0.95, Z = -7.8) + Crooked Frame
  const hallConsole = new THREE.Group();
  hallConsole.position.set(0.96, UPPER_Y, -7.8);
  const hcTop = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 1.05), darkOakMat);
  hcTop.position.y = 0.78;
  hallConsole.add(hcTop);
  [
    [-0.17, -0.45],
    [0.17, -0.45],
    [-0.17, 0.45],
    [0.17, 0.45],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.76, 0.05), trimWoodMat);
    leg.position.set(lx, 0.38, lz);
    hallConsole.add(leg);
  });
  const hallCandlestick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.042, 0.18, 10),
    brassMat,
  );
  hallCandlestick.position.set(0, 0.89, 0.22);
  hallConsole.add(hallCandlestick);
  hallwayGroup.add(hallConsole);
  colliders.push({ minX: 0.72, maxX: 1.2, minZ: -8.35, maxZ: -7.25 });

  // Crooked painting in Leg 2 facing down the corridor
  const hallFrame = new THREE.Group();
  hallFrame.position.set(4.5, UPPER_Y + 1.85, -10.23);
  hallFrame.rotation.y = Math.PI;
  hallFrame.rotation.z = -0.04;
  hallFrame.add(new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.05, 0.04), trimWoodMat));
  const hallArt = new THREE.Mesh(
    new THREE.PlaneGeometry(0.7, 0.9),
    new THREE.MeshStandardMaterial({ map: textures.paintingOldMan, roughness: 0.82 }),
  );
  hallArt.position.z = 0.024;
  hallFrame.add(hallArt);
  hallwayGroup.add(hallFrame);

  // Two non-interactive decorative framed oil paintings in the Regular Hallway
  const regularAnisotropy = Math.max(1, textures.puzzleCanvasTextures[0]?.anisotropy ?? 4);
  let regularHallwayDisposed = false;
  const ownedRegularDecorGeoms: THREE.BufferGeometry[] = [];
  const ownedRegularDecorMats: THREE.Material[] = [];
  const ownedRegularDecorTexs: THREE.Texture[] = [];

  const regularPaintingConfigs = [
    {
      url: '/images/painting_family_portrait.webp',
      x: 1.176,
      y: UPPER_Y + 1.82,
      z: -7.8,
      ry: -Math.PI / 2,
      artWidth: 0.72,
      artHeight: 0.96,
    },
    {
      url: '/images/painting_decrepit_mansion.webp',
      x: 6.36,
      y: UPPER_Y + 1.82,
      z: -12.576,
      ry: 0,
      artWidth: 0.72,
      artHeight: 0.96,
    },
  ];
  regularPaintingConfigs.forEach((cfg) => {
    const painting = createDecorativeFramedPainting({
      url: cfg.url,
      artWidth: cfg.artWidth,
      artHeight: cfg.artHeight,
      anisotropy: regularAnisotropy,
      frameMaterial: trimWoodMat,
      isDisposedFn: () => regularHallwayDisposed,
      trackGeom: (g) => {
        ownedRegularDecorGeoms.push(g);
        return g;
      },
      trackMat: (m) => {
        ownedRegularDecorMats.push(m);
        return m;
      },
      trackTex: (t) => {
        ownedRegularDecorTexs.push(t);
        return t;
      },
    });
    painting.position.set(cfg.x, cfg.y, cfg.z);
    painting.rotation.y = cfg.ry;
    hallwayGroup.add(painting);
  });

  // Two dim shadowless hallway sconce lights (preserving mobile 60 FPS shadow budget!)
  const hallLightCorner = new THREE.PointLight(0xd99b52, 0.26, 6.2, 2.0);
  hallLightCorner.position.set(0.25, UPPER_Y + 2.4, -11.35);
  hallLightCorner.castShadow = false;
  hallwayGroup.add(hallLightCorner);

  const hallLightEast = new THREE.PointLight(0x7a96bd, 0.22, 5.8, 2.0);
  hallLightEast.position.set(6.4, UPPER_Y + 2.4, -11.4);
  hallLightEast.castShadow = false;
  hallwayGroup.add(hallLightEast);

  // Hallway Perimeter Colliders (West wall split around Study Door; North wall split around Kitchen Door X: 3.88..4.92)
  colliders.push(
    { minX: -1.32, maxX: -1.16, minZ: -8.48, maxZ: -6.0 },
    { minX: -1.32, maxX: -1.16, minZ: -12.8, maxZ: -9.52 },
    { minX: 1.2, maxX: 1.48, minZ: -10.2, maxZ: -6.0 },
    { minX: -1.48, maxX: 3.88, minZ: -12.88, maxZ: -12.6 },
    { minX: 4.92, maxX: 8.05, minZ: -12.88, maxZ: -12.6 },
    { minX: 1.2, maxX: 8.05, minZ: -10.2, maxZ: -9.94 },
    { minX: 7.8, maxX: 8.08, minZ: -12.88, maxZ: -9.94 },
  );
  const studyDoorBlocker: AABB2D = {
    minX: -1.32,
    maxX: -1.14,
    minZ: -9.55,
    maxZ: -8.45,
  };
  const kitchenDoorBlocker: AABB2D = {
    minX: 3.85,
    maxX: 4.95,
    minZ: -12.82,
    maxZ: -12.52,
  };

  const hallwayLights: THREE.Light[] = [hallLightCorner, hallLightEast];
  const hallwayInteractables: THREE.Object3D[] = [...hallwayDoorProxies];

  // Study & Kitchen Door Animation State
  let studyDoorOpen = false;
  let studyDoorSlamming = false;
  let studyPermanentlyLocked = false;
  let studySlamCompleteFired = false;
  let onStudyDoorSlamComplete: (() => void) | null = null;
  let kitchenDoorOpen = false;

  const setOnStudyDoorSlamComplete = (cb: () => void) => {
    onStudyDoorSlamComplete = cb;
  };

  const toggleStudyDoor = () => {
    if (studyPermanentlyLocked) return false;
    studyDoorSlamming = false;
    studyDoorOpen = !studyDoorOpen;
    if (studyDoorOpen) {
      studyHorrorDoor.open(0.55);
    } else {
      studyHorrorDoor.close(0.55);
    }
    return studyDoorOpen;
  };

  const closeStudyDoor = (fastSlam = true, permanentLock = false) => {
    if (permanentLock) {
      studyPermanentlyLocked = true;
    }
    if (!studyDoorOpen && Math.abs(studyHorrorDoor.doorLeaf.rotation.y) <= 0.02) {
      studyDoorOpen = false;
      studyHorrorDoor.close(0.01);
      studyDoorSlamming = false;
      if (permanentLock && !studySlamCompleteFired) {
        studySlamCompleteFired = true;
        onStudyDoorSlamComplete?.();
      }
      return false;
    }
    studyDoorOpen = false;
    studyDoorSlamming = fastSlam;
    studyHorrorDoor.close(fastSlam ? 0.18 : 0.55);
    return true;
  };

  const toggleKitchenDoor = () => {
    kitchenDoorOpen = !kitchenDoorOpen;
    if (kitchenDoorOpen) {
      kitchenHorrorDoor.open(0.55);
    } else {
      kitchenHorrorDoor.close(0.55);
    }
    return kitchenDoorOpen;
  };

  const isOnHallwayRugAt = (x: number, z: number) => {
    if (!hallwayGroup.visible) return false;
    const onHallLeg1Rug = x >= -0.56 && x <= 0.56 && z <= -6.4 && z >= -12.0;
    const onHallLeg2Rug = x >= 1.5 && x <= 7.1 && z <= -10.84 && z >= -11.96;
    return onHallLeg1Rug || onHallLeg2Rug;
  };

  const setHallwayVisible = (visible: boolean) => {
    hallwayGroup.visible = visible;
    hallwayDoorProxies.forEach((proxy) => {
      if (visible) {
        proxy.layers.enable(1);
      } else {
        proxy.layers.disableAll();
      }
    });
  };

  const updateHallwayDoors = (dt: number) => {
    frontHorrorDoor.update(dt);
    studyHorrorDoor.update(dt);
    kitchenHorrorDoor.update(dt);
    stairHorrorDoor.update(dt);

    if (
      studyDoorSlamming &&
      !studyHorrorDoor.isOpen() &&
      Math.abs(studyHorrorDoor.doorLeaf.rotation.y) <= 0.02
    ) {
      studyDoorSlamming = false;
      if (studyPermanentlyLocked && !studySlamCompleteFired) {
        studySlamCompleteFired = true;
        onStudyDoorSlamComplete?.();
      }
    }
  };

  const disposeHallwayDoors = () => {
    regularHallwayDisposed = true;
    frontHorrorDoor.dispose();
    studyHorrorDoor.dispose();
    kitchenHorrorDoor.dispose();
    stairHorrorDoor.dispose();
    for (let i = 0; i < ownedRegularDecorGeoms.length; i++) {
      ownedRegularDecorGeoms[i].dispose();
    }
    for (let i = 0; i < ownedRegularDecorTexs.length; i++) {
      ownedRegularDecorTexs[i].dispose();
    }
    for (let i = 0; i < ownedRegularDecorMats.length; i++) {
      ownedRegularDecorMats[i].dispose();
    }
    ownedRegularDecorGeoms.length = 0;
    ownedRegularDecorTexs.length = 0;
    ownedRegularDecorMats.length = 0;
  };

  const setHallwayGraphicsQuality = (quality: ResolvedGraphicsQuality) => {
    const profile = GRAPHICS_TIER_PROFILES[quality];
    hallLightCorner.visible = true;
    hallLightEast.visible = true;
    hallLightCorner.intensity = 0.26 * profile.secondaryLightsScale;
    hallLightEast.intensity = 0.22 * profile.secondaryLightsScale;
  };

  return {
    hallwayGroup,
    hallwayLights,
    hallwayInteractables,
    colliders,
    studyDoorBlocker,
    kitchenDoorBlocker,
    isOnHallwayRugAt,
    setHallwayVisible,
    setHallwayGraphicsQuality,
    toggleStudyDoor,
    closeStudyDoor,
    isStudyDoorOpen: () => studyDoorOpen,
    isStudyPermanentlyLocked: () => studyPermanentlyLocked,
    setOnStudyDoorSlamComplete,
    toggleKitchenDoor,
    isKitchenDoorOpen: () => kitchenDoorOpen,
    updateHallwayDoors,
    disposeHallwayDoors,
  };
}

export type PostBedroomHallwayInteractResult =
  | { type: 'none' }
  | { type: 'bedroom_door_locked'; speaker: string; text: string }
  | { type: 'bedroom_door_toggled'; open: boolean }
  | { type: 'front_door_locked'; speaker: string; text: string }
  | { type: 'front_door_opened' };

export interface PostBedroomHallwayResult {
  hallwayGroup: THREE.Group;
  lights: THREE.Light[];
  interactables: THREE.Object3D[];
  colliders: AABB2D[];
  setDoorUnlocked: (unlocked: boolean) => void;
  setFrontDoorUnlocked: (unlocked: boolean) => void;
  isFrontDoorUnlocked: () => boolean;
  isFrontDoorOpened: () => boolean;
  isDoorUnlocked: () => boolean;
  isBedroomDoorOpen: () => boolean;
  toggleBedroomDoor: () => boolean;
  setBedroomDoorOpen: (open: boolean, silent?: boolean) => void;
  stepCollapse: (currentEndX: number, eased: number) => void;
  collapseToShortHallway: () => {
    shiftX: number;
    doorWorldPos: THREE.Vector3;
    alreadyCollapsed: boolean;
  };
  isInsideHallway: (x: number, z: number) => boolean;
  isOnRugAt: (x: number, z: number) => boolean;
  groundHeightAt: () => number;
  updateHover: (camera: THREE.Camera, allowHover: boolean) => boolean;
  getHoveredId: () => 'bedroom_exit_door' | 'front_exit_door' | null;
  getHoveredPrompt: (language: Language) => HoveredPropInfo | null;
  interact: (language: Language) => PostBedroomHallwayInteractResult;
  setGraphicsQuality?: (quality: ResolvedGraphicsQuality) => void;
  update: (elapsed: number, dt: number) => void;
  dispose: () => void;
}

function createHallwayWoodCanvasTexture(
  baseHex: string,
  grainHex: string,
  repeatX: number,
  repeatY: number,
  plankRows: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);
    const rowH = 512 / plankRows;
    for (let r = 0; r < plankRows; r++) {
      const y = r * rowH;
      ctx.fillStyle = r % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.05)';
      ctx.fillRect(0, y, 512, rowH);
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.fillRect(0, y, 512, 2);
      ctx.fillStyle = grainHex;
      for (let g = 0; g < 18; g++) {
        const gy = y + 4 + ((g * 7 + r * 13) % Math.max(4, rowH - 6));
        ctx.globalAlpha = 0.08 + ((g % 4) * 0.03);
        ctx.fillRect(0, gy, 512, 1.5);
      }
      ctx.globalAlpha = 1;
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHallwayWallpaperTexture(repeatX: number, repeatY: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1b2025';
    ctx.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 32) {
      ctx.fillStyle = x % 64 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(x, 0, 14, 512);
    }
    ctx.fillStyle = 'rgba(8, 10, 12, 0.35)';
    ctx.fillRect(0, 0, 512, 54);
    ctx.fillRect(0, 442, 512, 70);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHallwayRunnerTexture(repeatX: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#3c1518';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#6f4b29';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 16, 492, 224);
    ctx.strokeStyle = '#240b0d';
    ctx.lineWidth = 4;
    ctx.strokeRect(26, 30, 460, 196);
    for (let x = 48; x < 480; x += 64) {
      ctx.fillStyle = 'rgba(130, 88, 46, 0.25)';
      ctx.beginPath();
      ctx.moveTo(x, 88);
      ctx.lineTo(x + 26, 128);
      ctx.lineTo(x, 168);
      ctx.lineTo(x - 26, 128);
      ctx.closePath();
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Self-contained Post-Bedroom Straight Long Hallway zone ('post_bedroom_hallway').
 * Connects directly to the Old Man's Bedroom east doorway (X = -1.05, Z = -20.35, Y = 3.85)
 * and stretches 20 meters straight East to the chained Front Entrance Door (X = 18.95).
 * Owns all of its geometries, materials, and procedural textures for zero-dependency disposal.
 */
export function buildPostBedroomStraightHallway(maxAnisotropy = 4): PostBedroomHallwayResult {
  const FLOOR_Y = 3.85;
  const HALL_H = 3.55;
  const CEIL_Y = FLOOR_Y + HALL_H;
  const START_X = -1.05;
  const LENGTH = 20.0;
  const END_X = START_X + LENGTH; // +18.95
  const MID_X = (START_X + END_X) * 0.5; // +8.95
  const CENTER_Z = -20.35;
  const WIDTH = 2.4;
  const NORTH_Z = CENTER_Z - WIDTH * 0.5; // -21.55
  const SOUTH_Z = CENTER_Z + WIDTH * 0.5; // -19.15

  const hallwayGroup = new THREE.Group();
  hallwayGroup.name = 'post_bedroom_straight_hallway';
  hallwayGroup.visible = false;

  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];
  const ownedTextures: THREE.Texture[] = [];

  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMaterials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    ownedTextures.push(t);
    return t;
  };

  // Self-contained procedural textures & materials
  const floorTex = trackTex(createHallwayWoodCanvasTexture('#2a1d14', '#160d08', 10, 2, 6));
  const wallTex = trackTex(createHallwayWallpaperTexture(10, 2));
  const runnerTex = trackTex(createHallwayRunnerTexture(10));
  const darkWoodTex = trackTex(createHallwayWoodCanvasTexture('#1c120c', '#0e0805', 2, 2, 4));
  floorTex.anisotropy = maxAnisotropy;
  wallTex.anisotropy = maxAnisotropy;
  runnerTex.anisotropy = maxAnisotropy;
  darkWoodTex.anisotropy = maxAnisotropy;

  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.78, metalness: 0.04 }),
  );
  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9, metalness: 0.02 }),
  );
  const ceilMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x121417, roughness: 0.94, metalness: 0.02 }),
  );
  const runnerMat = trackMat(
    new THREE.MeshStandardMaterial({ map: runnerTex, roughness: 0.92, metalness: 0.02 }),
  );
  const darkOakMat = trackMat(
    new THREE.MeshStandardMaterial({ map: darkWoodTex, roughness: 0.68, metalness: 0.06 }),
  );
  const trimWoodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x24170f, roughness: 0.72, metalness: 0.05 }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9b7a3c, roughness: 0.36, metalness: 0.82 }),
  );
  const ironMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.5, metalness: 0.78 }),
  );
  const sconceGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffd194,
      emissive: new THREE.Color(0xc97b32),
      emissiveIntensity: 1.4,
      roughness: 0.4,
    }),
  );
  const moonlightCrackMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x6c8bb8,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    }),
  );
  const hiddenProxyMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));

  // Corridor span group pivoted at START_X so scaling scale.x collapses the 20m corridor behind the player with zero lag
  const corridorSpanGroup = new THREE.Group();
  corridorSpanGroup.name = 'post_hallway_span';
  corridorSpanGroup.position.set(START_X, 0, 0);
  hallwayGroup.add(corridorSpanGroup);
  const localMidX = LENGTH * 0.5; // 10.0

  // Floor & Ceiling
  const floorMesh = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(LENGTH, WIDTH)), floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(localMidX, FLOOR_Y, CENTER_Z);
  floorMesh.receiveShadow = true;
  corridorSpanGroup.add(floorMesh);

  const ceilMesh = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(LENGTH, WIDTH)), ceilMat);
  ceilMesh.rotation.x = Math.PI / 2;
  ceilMesh.position.set(localMidX, CEIL_Y, CENTER_Z);
  corridorSpanGroup.add(ceilMesh);

  // Long Persian Runner Rug
  const rugMesh = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(18.6, 1.08)), runnerMat);
  rugMesh.rotation.x = -Math.PI / 2;
  rugMesh.position.set(localMidX, FLOOR_Y + 0.012, CENTER_Z);
  rugMesh.receiveShadow = true;
  corridorSpanGroup.add(rugMesh);

  // North & South Corridor Walls
  const northWall = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(LENGTH, HALL_H)), wallMat);
  northWall.position.set(localMidX, FLOOR_Y + HALL_H * 0.5, NORTH_Z);
  northWall.receiveShadow = true;
  corridorSpanGroup.add(northWall);

  const southWall = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(LENGTH, HALL_H)), wallMat);
  southWall.rotation.y = Math.PI;
  southWall.position.set(localMidX, FLOOR_Y + HALL_H * 0.5, SOUTH_Z);
  southWall.receiveShadow = true;
  corridorSpanGroup.add(southWall);

  // West Entry Wall at X = -1.045 split cleanly around the Bedroom Doorway (Z: -20.87 .. -19.83, Y: 3.85 .. 6.15)
  const westWallNorth = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(0.68, HALL_H)), wallMat);
  westWallNorth.rotation.y = Math.PI / 2;
  westWallNorth.position.set(START_X + 0.006, FLOOR_Y + HALL_H * 0.5, -21.21);
  hallwayGroup.add(westWallNorth);

  const westWallSouth = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(0.68, HALL_H)), wallMat);
  westWallSouth.rotation.y = Math.PI / 2;
  westWallSouth.position.set(START_X + 0.006, FLOOR_Y + HALL_H * 0.5, -19.49);
  hallwayGroup.add(westWallSouth);

  const doorH = 2.3;
  const transomH = HALL_H - doorH;
  const westWallTransom = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(1.04, transomH)),
    wallMat,
  );
  westWallTransom.rotation.y = Math.PI / 2;
  westWallTransom.position.set(START_X + 0.006, FLOOR_Y + doorH + transomH * 0.5, CENTER_Z);
  hallwayGroup.add(westWallTransom);

  // Baseboards & Crown Trim inside scalable corridorSpanGroup
  const baseboardGeo = trackGeom(new THREE.BoxGeometry(LENGTH, 0.16, 0.05));
  const crownGeo = trackGeom(new THREE.BoxGeometry(LENGTH, 0.11, 0.06));
  [NORTH_Z + 0.025, SOUTH_Z - 0.025].forEach((tz) => {
    const base = new THREE.Mesh(baseboardGeo, trimWoodMat);
    base.position.set(localMidX, FLOOR_Y + 0.08, tz);
    corridorSpanGroup.add(base);

    const crown = new THREE.Mesh(crownGeo, trimWoodMat);
    crown.position.set(localMidX, CEIL_Y - 0.055, tz);
    corridorSpanGroup.add(crown);
  });

  // Mid-corridor beams & crooked Victorian frames (hidden cleanly when corridor collapses; never holds Lights!)
  const midCorridorPropsGroup = new THREE.Group();
  midCorridorPropsGroup.name = 'post_hallway_mid_props';
  hallwayGroup.add(midCorridorPropsGroup);
  const midPropItems: Array<{ obj: THREE.Object3D; x: number }> = [];

  const beamGeo = trackGeom(new THREE.BoxGeometry(0.18, 0.14, WIDTH));
  for (let bx = START_X + 2.2; bx < END_X - 1.2; bx += 3.2) {
    const beam = new THREE.Mesh(beamGeo, trimWoodMat);
    beam.position.set(bx, CEIL_Y - 0.07, CENTER_Z);
    midCorridorPropsGroup.add(beam);
    midPropItems.push({ obj: beam, x: bx });
  }

  // Five non-interactive framed oil paintings spaced along the Long Hallway (4 portrait + 1 wide focal centerpiece)
  const postHallwayPaintings = [
    {
      url: '/images/painting_oldman_reflection.webp',
      x: 3.2,
      z: NORTH_Z + 0.024,
      ry: 0,
      artWidth: 0.72,
      artHeight: 0.96,
    },
    {
      url: '/images/painting_still_life_lanterns.webp',
      x: 5.6,
      z: SOUTH_Z - 0.024,
      ry: Math.PI,
      artWidth: 0.72,
      artHeight: 0.96,
    },
    {
      url: '/images/painting_twisted_roots.webp',
      x: 9.4,
      z: NORTH_Z + 0.024,
      ry: 0,
      artWidth: 1.28,
      artHeight: 0.96,
    },
    {
      url: '/images/painting_veranda_shadow.webp',
      x: 13.4,
      z: SOUTH_Z - 0.024,
      ry: Math.PI,
      artWidth: 0.72,
      artHeight: 0.96,
    },
    {
      url: '/images/painting_journey_forest.webp',
      x: 16.2,
      z: NORTH_Z + 0.024,
      ry: 0,
      artWidth: 0.72,
      artHeight: 0.96,
    },
  ];
  postHallwayPaintings.forEach((p) => {
    const paintingGroup = createDecorativeFramedPainting({
      url: p.url,
      artWidth: p.artWidth,
      artHeight: p.artHeight,
      anisotropy: maxAnisotropy,
      frameMaterial: trimWoodMat,
      isDisposedFn: () => isDisposed,
      trackGeom,
      trackMat,
      trackTex,
    });
    paintingGroup.position.set(p.x, FLOOR_Y + 1.8, p.z);
    paintingGroup.rotation.y = p.ry;
    midCorridorPropsGroup.add(paintingGroup);
    midPropItems.push({ obj: paintingGroup, x: p.x });
  });

  // --- Hinged Bedroom Exit Door at X = -1.01, Z = -20.35 (swings into hallway along North wall) ---
  const bedroomExitHorrorDoor: HorrorDoorController = createHorrorDoor({
    openAngle: 1.48,
    swingSign: 1,
  });
  bedroomExitHorrorDoor.group.position.set(START_X + 0.04, FLOOR_Y, CENTER_Z);
  bedroomExitHorrorDoor.group.rotation.y = -Math.PI / 2;
  const postBedScaleX = 1.04 / 0.9;
  const postBedScaleY = 2.3 / 2.05;
  bedroomExitHorrorDoor.group.scale.set(postBedScaleX, postBedScaleY, postBedScaleX);
  hallwayGroup.add(bedroomExitHorrorDoor.group);

  const bedroomDoorProxy = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.96, 2.08, 0.3)),
    hiddenProxyMat,
  );
  bedroomDoorProxy.position.set(0.45, 1.025, 0);
  bedroomDoorProxy.name = 'bedroom_exit_door';
  bedroomExitHorrorDoor.doorLeaf.add(bedroomDoorProxy);

  // --- East End Section (Split Doorway Wall + Unlocked Hinged Front Entrance Door + Night Exterior Porch) ---
  // Grouped separately so collapsing the long hallway behind the player translates this section smoothly in 1 frame.
  const eastSectionGroup = new THREE.Group();
  eastSectionGroup.name = 'post_hallway_east';
  hallwayGroup.add(eastSectionGroup);

  // Split East Wall around the 1.28m x 2.42m Front Entrance Door opening (Z: -20.99..-19.71, Y: 3.85..6.27)
  const eastDoorSideW = (WIDTH - 1.28) * 0.5; // 0.56
  const eastWallNorth = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(eastDoorSideW, HALL_H)),
    wallMat,
  );
  eastWallNorth.rotation.y = -Math.PI / 2;
  eastWallNorth.position.set(END_X, FLOOR_Y + HALL_H * 0.5, NORTH_Z + eastDoorSideW * 0.5);
  eastSectionGroup.add(eastWallNorth);

  const eastWallSouth = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(eastDoorSideW, HALL_H)),
    wallMat,
  );
  eastWallSouth.rotation.y = -Math.PI / 2;
  eastWallSouth.position.set(END_X, FLOOR_Y + HALL_H * 0.5, SOUTH_Z - eastDoorSideW * 0.5);
  eastSectionGroup.add(eastWallSouth);

  const frontDoorH = 2.42;
  const eastTransomH = HALL_H - frontDoorH;
  const eastWallTransom = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(1.28, eastTransomH)),
    wallMat,
  );
  eastWallTransom.rotation.y = -Math.PI / 2;
  eastWallTransom.position.set(
    END_X,
    FLOOR_Y + frontDoorH + eastTransomH * 0.5,
    CENTER_Z,
  );
  eastSectionGroup.add(eastWallTransom);

  // Dark stormy night exterior porch & backdrop outside the Front Entrance Door (X > END_X)
  const porchFloorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x16191e, roughness: 0.88, metalness: 0.05 }),
  );
  const nightBackdropMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x060a12,
      emissive: new THREE.Color(0x060b14),
      emissiveIntensity: 0.45,
      roughness: 0.96,
      side: THREE.DoubleSide,
    }),
  );
  const porchFloor = new THREE.Mesh(trackGeom(new THREE.PlaneGeometry(3.4, 3.8)), porchFloorMat);
  porchFloor.rotation.x = -Math.PI / 2;
  porchFloor.position.set(END_X + 1.65, FLOOR_Y - 0.004, CENTER_Z);
  eastSectionGroup.add(porchFloor);

  const exteriorBackWall = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(3.8, HALL_H + 0.6)),
    nightBackdropMat,
  );
  exteriorBackWall.rotation.y = -Math.PI / 2;
  exteriorBackWall.position.set(END_X + 3.25, FLOOR_Y + (HALL_H + 0.6) * 0.5, CENTER_Z);
  eastSectionGroup.add(exteriorBackWall);

  [CENTER_Z - 1.85, CENTER_Z + 1.85].forEach((sz, idx) => {
    const sideNight = new THREE.Mesh(
      trackGeom(new THREE.PlaneGeometry(3.4, HALL_H + 0.6)),
      nightBackdropMat,
    );
    sideNight.rotation.y = idx === 0 ? 0 : Math.PI;
    sideNight.position.set(END_X + 1.65, FLOOR_Y + (HALL_H + 0.6) * 0.5, sz);
    eastSectionGroup.add(sideNight);
  });

  const exteriorTop = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(3.4, 3.8)),
    nightBackdropMat,
  );
  exteriorTop.rotation.x = Math.PI / 2;
  exteriorTop.position.set(END_X + 1.65, CEIL_Y + 0.4, CENTER_Z);
  eastSectionGroup.add(exteriorTop);

  // --- Clean Hinged Front Entrance Door (NO chains, NO padlock) at Far East End (X = 18.93, Z = -20.35) ---
  const frontExitHorrorDoor: HorrorDoorController = createHorrorDoor({
    openAngle: 1.48,
    swingSign: -1,
  });
  frontExitHorrorDoor.group.position.set(END_X - 0.02, FLOOR_Y, CENTER_Z);
  frontExitHorrorDoor.group.rotation.y = -Math.PI / 2;
  const postFrontScaleX = 1.28 / 0.9;
  const postFrontScaleY = 2.42 / 2.05;
  frontExitHorrorDoor.group.scale.set(postFrontScaleX, postFrontScaleY, postFrontScaleX);
  frontExitHorrorDoor.group.userData.isLocked = false;
  frontExitHorrorDoor.doorLeaf.userData.isLocked = false;
  eastSectionGroup.add(frontExitHorrorDoor.group);

  // Subtle moonlight bleed under the front door threshold
  const thresholdGlow = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(1.26, 0.42)),
    moonlightCrackMat,
  );
  thresholdGlow.rotation.x = -Math.PI / 2;
  thresholdGlow.rotation.z = Math.PI / 2;
  thresholdGlow.position.set(END_X - 0.3, FLOOR_Y + 0.008, CENTER_Z);
  eastSectionGroup.add(thresholdGlow);

  const frontDoorProxy = new THREE.Mesh(
    trackGeom(new THREE.BoxGeometry(0.98, 2.1, 0.28)),
    hiddenProxyMat,
  );
  frontDoorProxy.position.set(0.45, 1.025, 0.05);
  frontDoorProxy.name = 'front_exit_door';
  frontDoorProxy.userData.isLocked = false;
  frontExitHorrorDoor.doorLeaf.add(frontDoorProxy);

  // Wall Sconces & Shadowless Point Lights along the 20m corridor
  const lights: THREE.Light[] = [];
  const sconceBackGeo = trackGeom(new THREE.BoxGeometry(0.08, 0.22, 0.04));
  const sconceBulbGeo = trackGeom(new THREE.SphereGeometry(0.048, 10, 8));
  const sconceConfigs = [
    { x: 2.0, z: NORTH_Z + 0.04, ry: 0, color: 0xd99b52, intensity: 0.34, section: 'mid' },
    { x: 7.0, z: SOUTH_Z - 0.04, ry: Math.PI, color: 0xd6964c, intensity: 0.32, section: 'mid' },
    { x: 12.2, z: NORTH_Z + 0.04, ry: 0, color: 0xcd8f48, intensity: 0.3, section: 'mid' },
    { x: 17.2, z: SOUTH_Z - 0.04, ry: Math.PI, color: 0x7b98c4, intensity: 0.38, section: 'east' },
  ];
  const baseIntensities: number[] = [];
  const midSectionLights: Array<{ light: THREE.Light; idx: number; x: number; dimmed: boolean }> = [];
  sconceConfigs.forEach((cfg) => {
    const sg = new THREE.Group();
    sg.position.set(cfg.x, FLOOR_Y + 2.15, cfg.z);
    sg.rotation.y = cfg.ry;
    const plate = new THREE.Mesh(sconceBackGeo, ironMat);
    sg.add(plate);
    const bulb = new THREE.Mesh(sconceBulbGeo, sconceGlowMat);
    bulb.position.set(0, 0.06, 0.09);
    sg.add(bulb);

    const pt = new THREE.PointLight(cfg.color, cfg.intensity, 6.8, 2.0);
    pt.position.set(cfg.x, FLOOR_Y + 2.22, CENTER_Z + (cfg.z < CENTER_Z ? -0.55 : 0.55));
    pt.castShadow = false;
    const lightIdx = lights.length;
    lights.push(pt);
    baseIntensities.push(cfg.intensity);

    if (cfg.section === 'east') {
      eastSectionGroup.add(sg);
      eastSectionGroup.add(pt);
    } else {
      midCorridorPropsGroup.add(sg);
      midPropItems.push({ obj: sg, x: cfg.x });
      // Attach mid-corridor lights directly to hallwayGroup (always visible=true) so hiding props
      // or collapsing midCorridorPropsGroup NEVER changes NUM_POINT_LIGHTS or recompiles shaders.
      hallwayGroup.add(pt);
      midSectionLights.push({ light: pt, idx: lightIdx, x: cfg.x, dimmed: false });
    }
  });

  // Cool porch moonlight illuminating the Mother & Officer outside when the front door opens
  const porchMoonLight = new THREE.PointLight(0x88aad9, 0.95, 7.5, 1.75);
  porchMoonLight.position.set(END_X + 1.0, FLOOR_Y + 2.45, CENTER_Z);
  porchMoonLight.castShadow = false;
  eastSectionGroup.add(porchMoonLight);
  lights.push(porchMoonLight);
  baseIntensities.push(0.95);

  // Corridor Colliders (mutated in-place upon hallway collapse)
  const northCollider: AABB2D = {
    minX: START_X - 0.1,
    maxX: END_X + 0.2,
    minZ: NORTH_Z - 0.25,
    maxZ: NORTH_Z + 0.05,
  };
  const southCollider: AABB2D = {
    minX: START_X - 0.1,
    maxX: END_X + 0.2,
    minZ: SOUTH_Z - 0.05,
    maxZ: SOUTH_Z + 0.25,
  };
  const eastEndCollider: AABB2D = {
    minX: END_X - 0.14,
    maxX: END_X + 0.25,
    minZ: NORTH_Z - 0.25,
    maxZ: SOUTH_Z + 0.25,
  };
  const colliders: AABB2D[] = [
    northCollider,
    southCollider,
    eastEndCollider,
    { minX: START_X - 0.08, maxX: START_X + 0.08, minZ: NORTH_Z - 0.2, maxZ: -20.87 },
    { minX: START_X - 0.08, maxX: START_X + 0.08, minZ: -19.83, maxZ: SOUTH_Z + 0.2 },
  ];

  const interactables: THREE.Object3D[] = [bedroomDoorProxy, frontDoorProxy];
  const raycastTargets: THREE.Object3D[] = [
    bedroomDoorProxy,
    frontDoorProxy,
    bedroomExitHorrorDoor.doorLeaf,
    frontExitHorrorDoor.doorLeaf,
  ];
  bedroomDoorProxy.layers.enable(0);
  bedroomDoorProxy.layers.enable(1);
  bedroomDoorProxy.userData.postHallwayDoorId = 'bedroom_exit_door';
  bedroomExitHorrorDoor.doorLeaf.traverse((obj) => {
    obj.layers.enable(0);
    obj.layers.enable(1);
    obj.userData.postHallwayDoorId = 'bedroom_exit_door';
  });

  frontDoorProxy.layers.enable(0);
  frontDoorProxy.layers.enable(1);
  frontDoorProxy.userData.postHallwayDoorId = 'front_exit_door';
  frontExitHorrorDoor.doorLeaf.traverse((obj) => {
    obj.layers.enable(0);
    obj.layers.enable(1);
    obj.userData.postHallwayDoorId = 'front_exit_door';
  });

  const raycaster = new THREE.Raycaster();
  raycaster.layers.enable(0);
  raycaster.layers.enable(1);
  raycaster.far = 2.85;
  const ndcCenter = new THREE.Vector2(0, 0);

  let doorUnlocked = false;
  let frontDoorUnlocked = false;
  let frontDoorOpened = false;
  let bedroomDoorOpen = false;
  let collapsed = false;
  let currentEndX = END_X;
  let hoveredId: 'bedroom_exit_door' | 'front_exit_door' | null = null;
  let isDisposed = false;

  const setFrontDoorUnlocked = (unlocked: boolean) => {
    frontDoorUnlocked = unlocked;
    const lockedFlag = !unlocked;
    frontExitHorrorDoor.group.userData.isLocked = lockedFlag;
    frontExitHorrorDoor.doorLeaf.userData.isLocked = lockedFlag;
    frontDoorProxy.userData.isLocked = lockedFlag;
  };

  const setDoorUnlocked = (unlocked: boolean) => {
    doorUnlocked = unlocked;
    if (unlocked) {
      setFrontDoorUnlocked(true);
    }
  };

  const toggleBedroomDoor = (): boolean => {
    if (!doorUnlocked) return false;
    bedroomDoorOpen = !bedroomDoorOpen;
    if (bedroomDoorOpen) {
      bedroomExitHorrorDoor.open(0.55);
    } else {
      bedroomExitHorrorDoor.close(0.55);
    }
    return bedroomDoorOpen;
  };

  const setBedroomDoorOpen = (open: boolean, silent = false) => {
    bedroomDoorOpen = open;
    const dur = silent ? 0.01 : 0.55;
    if (open) {
      bedroomExitHorrorDoor.open(dur);
    } else {
      bedroomExitHorrorDoor.close(dur);
    }
    if (silent) {
      bedroomExitHorrorDoor.update(1.0);
    }
  };

  const stepCollapse = (nextEndX: number, eased: number) => {
    currentEndX = nextEndX;
    const cullThresholdX = nextEndX - 1.15;
    const hideAllMid = eased >= 0.96;

    for (let i = 0; i < midPropItems.length; i++) {
      const item = midPropItems[i];
      if (!item.obj.visible) continue;
      if (hideAllMid || item.x >= cullThresholdX) {
        item.obj.visible = false;
      }
    }

    for (let i = 0; i < midSectionLights.length; i++) {
      const entry = midSectionLights[i];
      if (entry.dimmed) continue;
      if (hideAllMid || entry.x >= cullThresholdX) {
        entry.dimmed = true;
        baseIntensities[entry.idx] = 0;
        entry.light.intensity = 0;
      }
    }

    if (hideAllMid && midCorridorPropsGroup.visible) {
      midCorridorPropsGroup.visible = false;
    }
  };

  const collapseToShortHallway = () => {
    const COLLAPSED_LENGTH = 4.2;
    const COLLAPSED_END_X = START_X + COLLAPSED_LENGTH; // +3.15
    const shiftX = COLLAPSED_END_X - END_X; // -15.80

    if (!collapsed) {
      collapsed = true;
      currentEndX = COLLAPSED_END_X;
      corridorSpanGroup.scale.x = COLLAPSED_LENGTH / LENGTH;
      midCorridorPropsGroup.visible = false;
      for (let i = 0; i < midSectionLights.length; i++) {
        const entry = midSectionLights[i];
        entry.dimmed = true;
        baseIntensities[entry.idx] = 0;
        entry.light.intensity = 0;
      }
      eastSectionGroup.position.x = shiftX;
      eastSectionGroup.updateMatrixWorld(true);

      northCollider.maxX = COLLAPSED_END_X + 0.2;
      southCollider.maxX = COLLAPSED_END_X + 0.2;
      eastEndCollider.minX = COLLAPSED_END_X - 0.14;
      eastEndCollider.maxX = COLLAPSED_END_X + 0.25;

      // Ensure bedroom door is open so Mother & Officer can walk smoothly inside
      bedroomDoorOpen = true;
      bedroomExitHorrorDoor.open(0.01);
      bedroomExitHorrorDoor.update(1.0);

      return {
        shiftX,
        doorWorldPos: new THREE.Vector3(COLLAPSED_END_X - 0.02, FLOOR_Y, CENTER_Z),
        alreadyCollapsed: false,
      };
    }

    return {
      shiftX: 0,
      doorWorldPos: new THREE.Vector3(currentEndX - 0.02, FLOOR_Y, CENTER_Z),
      alreadyCollapsed: true,
    };
  };

  const isInsideHallway = (x: number, z: number): boolean => {
    return (
      x >= START_X - 0.05 &&
      x <= currentEndX + 0.1 &&
      z >= NORTH_Z - 0.1 &&
      z <= SOUTH_Z + 0.1
    );
  };

  const isOnRugAt = (x: number, z: number): boolean => {
    return (
      hallwayGroup.visible &&
      x >= START_X + 0.35 &&
      x <= currentEndX - 0.35 &&
      Math.abs(z - CENTER_Z) <= 0.54
    );
  };

  const resolveHitDoorId = (obj: THREE.Object3D | null): 'bedroom_exit_door' | 'front_exit_door' | null => {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (cur.name === 'bedroom_exit_door' || cur.userData?.postHallwayDoorId === 'bedroom_exit_door') {
        return 'bedroom_exit_door';
      }
      if (cur.name === 'front_exit_door' || cur.userData?.postHallwayDoorId === 'front_exit_door') {
        return 'front_exit_door';
      }
      cur = cur.parent;
    }
    return null;
  };

  const updateHover = (camera: THREE.Camera, allowHover: boolean): boolean => {
    const prev = hoveredId;
    if (isDisposed || !allowHover || !hallwayGroup.visible) {
      hoveredId = null;
      return prev !== hoveredId;
    }
    raycaster.setFromCamera(ndcCenter, camera);
    const hits = raycaster.intersectObjects(raycastTargets, true);
    if (hits.length > 0) {
      const doorId = resolveHitDoorId(hits[0].object);
      if (doorId === 'front_exit_door' && frontDoorOpened) {
        hoveredId = null;
      } else {
        hoveredId = doorId;
      }
    } else {
      hoveredId = null;
    }
    return prev !== hoveredId;
  };

  const getHoveredPrompt = (language: Language): HoveredPropInfo | null => {
    if (!hoveredId) return null;
    if (hoveredId === 'bedroom_exit_door') {
      return {
        id: 'hall_stairwell_door',
        label: language === 'fa' ? 'درِ اتاق خواب' : 'Bedroom Door',
        hint: doorUnlocked
          ? bedroomDoorOpen
            ? language === 'fa'
              ? '[E] بستن در'
              : '[E] Close Door'
            : language === 'fa'
              ? '[E] باز کردن در'
              : '[E] Open Door'
          : language === 'fa'
            ? '[E] قفل است'
            : '[E] Locked',
      };
    }
    if (frontDoorOpened) return null;
    const isUnlockedNow = frontDoorUnlocked || doorUnlocked;
    return {
      id: 'hall_front_door',
      label: language === 'fa' ? 'درِ ورودی خانه' : 'Front Entrance Door',
      hint: isUnlockedNow
        ? language === 'fa'
          ? '[E] باز کردن در ورودی'
          : '[E] Open Front Door'
        : language === 'fa'
          ? '[E] بررسی در'
          : '[E] Examine Door',
    };
  };

  const interact = (language: Language): PostBedroomHallwayInteractResult => {
    if (hoveredId === 'bedroom_exit_door') {
      if (!doorUnlocked) {
        return {
          type: 'bedroom_door_locked',
          speaker: language === 'fa' ? 'درِ اتاق خواب' : 'Bedroom Door',
          text:
            language === 'fa'
              ? 'در هنوز باز نمی‌شود... اول باید کار داخل اتاق را تمام کنی.'
              : 'The door still will not budge... something in this room remains unfinished.',
        };
      }
      const open = toggleBedroomDoor();
      return { type: 'bedroom_door_toggled', open };
    }
    if (hoveredId === 'front_exit_door') {
      if (frontDoorOpened) return { type: 'none' };
      const isUnlockedNow = frontDoorUnlocked || doorUnlocked;
      if (!isUnlockedNow) {
        return {
          type: 'front_door_locked',
          speaker: language === 'fa' ? 'درِ ورودی خانه' : 'Front Entrance Door',
          text:
            language === 'fa'
              ? 'درِ ورودی هنوز بسته است... تقه‌ای سنگین از پشت آن می‌لرزد.'
              : 'The front door has not opened yet... heavy knocks shudder from beyond.',
        };
      }
      frontDoorOpened = true;
      frontExitHorrorDoor.open(0.75);
      hoveredId = null;
      return { type: 'front_door_opened' };
    }
    return { type: 'none' };
  };

  let secondaryLightScale = 1.0;
  let porchLightScale = 1.0;

  const setGraphicsQuality = (quality: ResolvedGraphicsQuality) => {
    const profile = GRAPHICS_TIER_PROFILES[quality];
    secondaryLightScale = profile.secondaryLightsScale;
    porchLightScale = quality === 'potato' ? 0.68 : 1.0;
    for (let i = 0; i < lights.length; i++) {
      lights[i].visible = true;
      const scale = i === lights.length - 1 ? porchLightScale : secondaryLightScale;
      lights[i].intensity = baseIntensities[i] * scale;
    }
  };

  const update = (elapsed: number, dt: number) => {
    if (isDisposed) return;
    bedroomExitHorrorDoor.update(dt);
    frontExitHorrorDoor.update(dt);

    for (let i = 0; i < lights.length; i++) {
      const l = lights[i];
      const scale = i === lights.length - 1 ? porchLightScale : secondaryLightScale;
      if (!l.visible || baseIntensities[i] <= 0 || scale <= 0) {
        if (l.intensity !== 0) l.intensity = 0;
        continue;
      }
      l.intensity =
        baseIntensities[i] *
        scale *
        (0.92 + Math.sin(elapsed * (3.1 + i * 0.7) + i * 1.9) * 0.08);
    }
  };

  const dispose = () => {
    if (isDisposed) return;
    isDisposed = true;
    hoveredId = null;
    bedroomExitHorrorDoor.dispose();
    frontExitHorrorDoor.dispose();
    for (let i = 0; i < ownedGeometries.length; i++) {
      ownedGeometries[i].dispose();
    }
    for (let i = 0; i < ownedTextures.length; i++) {
      ownedTextures[i].dispose();
    }
    for (let i = 0; i < ownedMaterials.length; i++) {
      ownedMaterials[i].dispose();
    }
    ownedGeometries.length = 0;
    ownedTextures.length = 0;
    ownedMaterials.length = 0;
    hallwayGroup.removeFromParent();
    hallwayGroup.clear();
  };

  return {
    hallwayGroup,
    lights,
    interactables,
    colliders,
    setDoorUnlocked,
    setFrontDoorUnlocked,
    isFrontDoorUnlocked: () => frontDoorUnlocked || doorUnlocked,
    isFrontDoorOpened: () => frontDoorOpened,
    isDoorUnlocked: () => doorUnlocked,
    isBedroomDoorOpen: () => bedroomDoorOpen,
    toggleBedroomDoor,
    setBedroomDoorOpen,
    stepCollapse,
    collapseToShortHallway,
    isInsideHallway,
    isOnRugAt,
    groundHeightAt: () => FLOOR_Y,
    updateHover,
    getHoveredId: () => hoveredId,
    getHoveredPrompt,
    interact,
    setGraphicsQuality,
    update,
    dispose,
  };
}
