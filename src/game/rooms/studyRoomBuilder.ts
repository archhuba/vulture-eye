import * as THREE from 'three';
import type { AABB2D } from '../roomBuilder';
import type { ProceduralTexturePack } from '../textures';
import type { PropId } from '../types';

export interface EdisonFixture {
  group: THREE.Group;
  glassBulb: THREE.Mesh;
  glassMat: THREE.MeshStandardMaterial;
  filament: THREE.Mesh;
  filamentMat: THREE.MeshBasicMaterial;
  halo: THREE.Sprite;
  haloMat: THREE.SpriteMaterial;
  light: THREE.PointLight;
}

export interface TumblingBookBody {
  mesh: THREE.Mesh;
  parentGroup: THREE.Group;
  halfThick: number;
  delay: number;
  launched: boolean;
  settled: boolean;
  bounces: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
}

export interface BookMountAnchor {
  parent: THREE.Group;
  position: THREE.Vector3;
}

export interface InteractiveDecoyBook {
  mesh: THREE.Mesh;
  parentGroup: THREE.Group;
  proxy: THREE.Mesh;
  shelfNum: number;
  tierNum: number;
  bookNum: number;
  baseZ: number;
  halfThick: number;
  knockToFloor: boolean;
}

export interface StudyRoomGeometryResult {
  studyGroup: THREE.Group;
  deskGroup: THREE.Group;
  bookshelfAudioAnchor: THREE.Object3D;
  lights: THREE.Light[];
  colliders: AABB2D[];
  interactables: THREE.Object3D[];
  brassMat: THREE.MeshStandardMaterial;
  dims: {
    FLOOR_Y: number;
    CEIL_Y: number;
    MIN_X: number;
    MAX_X: number;
    MIN_Z: number;
    MAX_Z: number;
    deskX: number;
    deskZ: number;
    shelfXs: number[];
  };
  archiveLedgerMount: BookMountAnchor;
  hollowBookMount: BookMountAnchor;
  scrap1ShelfAnchor: THREE.Vector3;
  tumblingBooks: TumblingBookBody[];
  decoyBooks: InteractiveDecoyBook[];
  bulb1: EdisonFixture;
  bulb2: EdisonFixture;
  bulb2WorldPos: THREE.Vector3;
  brokenCollar: THREE.Group;
  floorShardsGroup: THREE.Group;
  sparkCount: number;
  sparkGeo: THREE.BufferGeometry;
  sparkMat: THREE.PointsMaterial;
  sparkPoints: THREE.Points;
  sparkVelX: Float32Array;
  sparkVelY: Float32Array;
  sparkVelZ: Float32Array;
}

export function registerStudyProp(mesh: THREE.Object3D, propId: PropId, locked = false) {
  mesh.userData.propId = propId;
  if (locked) {
    mesh.userData.lockedByPuzzle = true;
    mesh.layers.disableAll();
  } else {
    mesh.layers.enable(1);
  }
}

/**
 * Builds Act 2 Part 1: The Persian-Gothic Study / Library architecture, furniture, and Edison lighting.
 * Connects directly to Hallway Leg 1 West Wall at X = -1.2, Z = -9.0 (opening Z: -9.52 .. -8.48).
 * Footprint: X: -9.4 .. -1.2 (8.2m), Z: -12.8 .. -6.2 (6.6m), Floor Y = 0.35, Ceiling Y = 4.35.
 */
export function buildStudyRoomGeometry(textures: ProceduralTexturePack): StudyRoomGeometryResult {
  const studyGroup = new THREE.Group();
  const lights: THREE.Light[] = [];
  const colliders: AABB2D[] = [];
  const interactables: THREE.Object3D[] = [];

  const FLOOR_Y = 0.35;
  const CEIL_Y = 4.35;
  const WALL_H = CEIL_Y - FLOOR_Y; // 4.0m tall library walls
  const MIN_X = -9.4;
  const MAX_X = -1.2;
  const MIN_Z = -12.8;
  const MAX_Z = -6.2;
  const ROOM_W = MAX_X - MIN_X; // 8.2
  const ROOM_D = MAX_Z - MIN_Z; // 6.6
  const CENTER_X = (MIN_X + MAX_X) * 0.5; // -5.3
  const CENTER_Z = (MIN_Z + MAX_Z) * 0.5; // -9.5

  // --- Shared Study Materials ---
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.woodFloorColor,
    bumpMap: textures.woodFloorBump,
    bumpScale: 0.026,
    roughnessMap: textures.woodFloorRoughness,
    color: 0xc2ab92,
    roughness: 0.88,
    metalness: 0.03,
  });

  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.wallpaperColor,
    bumpMap: textures.wallpaperBump,
    bumpScale: 0.024,
    roughnessMap: textures.wallpaperRoughness,
    color: 0x8f948e,
    roughness: 0.94,
    metalness: 0.01,
  });

  const walnutMat = new THREE.MeshStandardMaterial({
    map: textures.darkOakColor,
    bumpMap: textures.darkOakBump,
    bumpScale: 0.024,
    roughnessMap: textures.darkOakRoughness,
    color: 0x4b3120,
    roughness: 0.74,
    metalness: 0.06,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    map: textures.darkOakColor,
    bumpMap: textures.darkOakBump,
    bumpScale: 0.02,
    color: 0x2a1b12,
    roughness: 0.82,
    metalness: 0.04,
  });

  const plankMat = new THREE.MeshStandardMaterial({
    map: textures.darkOakColor,
    bumpMap: textures.darkOakBump,
    bumpScale: 0.035,
    color: 0x5c422c,
    roughness: 0.93,
    metalness: 0.02,
  });

  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0x100d0b,
    roughness: 0.96,
    metalness: 0.02,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0x9b793b,
    roughness: 0.36,
    metalness: 0.86,
  });

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x2a2d32,
    roughness: 0.62,
    metalness: 0.78,
  });

  const rugMat = new THREE.MeshStandardMaterial({
    map: textures.persianRugColor,
    bumpMap: textures.persianRugBump,
    bumpScale: 0.025,
    color: 0xbda89a,
    roughness: 0.95,
    metalness: 0.01,
  });

  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x2c1412,
    roughness: 0.64,
    metalness: 0.06,
  });

  // --- 1. Floor, Ceiling & Exposed Coffered Library Beams ---
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_D), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(CENTER_X, FLOOR_Y, CENTER_Z);
  floor.receiveShadow = true;
  studyGroup.add(floor);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_D), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(CENTER_X, CEIL_Y, CENTER_Z);
  studyGroup.add(ceiling);

  // Coffered Walnut Ceiling Beams
  for (let i = 0; i < 4; i++) {
    const bx = MIN_X + 1.05 + i * 2.02;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, ROOM_D), darkTrimMat);
    beam.position.set(bx, CEIL_Y - 0.14, CENTER_Z);
    studyGroup.add(beam);
  }
  [-11.0, -8.0].forEach((bz) => {
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.24, 0.2), darkTrimMat);
    crossBeam.position.set(CENTER_X, CEIL_Y - 0.12, bz);
    studyGroup.add(crossBeam);
  });

  // --- 2. Perimeter Walls (with exact East-wall doorway cutout to Hallway) ---
  // North Wall (Z = MIN_Z = -12.8, facing +Z)
  const northWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, WALL_H), wallMat);
  northWall.position.set(CENTER_X, FLOOR_Y + WALL_H * 0.5, MIN_Z);
  northWall.receiveShadow = true;
  studyGroup.add(northWall);

  // South Wall (Z = MAX_Z = -6.2, facing -Z)
  const southWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, WALL_H), wallMat);
  southWall.rotation.y = Math.PI;
  southWall.position.set(CENTER_X, FLOOR_Y + WALL_H * 0.5, MAX_Z);
  southWall.receiveShadow = true;
  studyGroup.add(southWall);

  // West Wall (X = MIN_X = -9.4, facing +X)
  const westWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_D, WALL_H), wallMat);
  westWall.rotation.y = Math.PI / 2;
  westWall.position.set(MIN_X, FLOOR_Y + WALL_H * 0.5, CENTER_Z);
  westWall.receiveShadow = true;
  studyGroup.add(westWall);

  // East Wall (X = MAX_X = -1.22, facing -X) split around doorway Z: -9.52 .. -8.48, height 2.3m
  const doorHalfW = 0.52;
  const doorCenterZ = -9.0;
  const doorH = 2.3;
  const southSegLen = MAX_Z - (doorCenterZ + doorHalfW); // -6.2 - (-8.48) = 2.28
  const northSegLen = doorCenterZ - doorHalfW - MIN_Z; // -9.52 - (-12.8) = 3.28
  const transomH = WALL_H - doorH; // 1.7

  const eastSouth = new THREE.Mesh(new THREE.PlaneGeometry(southSegLen, WALL_H), wallMat);
  eastSouth.rotation.y = -Math.PI / 2;
  eastSouth.position.set(MAX_X - 0.02, FLOOR_Y + WALL_H * 0.5, doorCenterZ + doorHalfW + southSegLen * 0.5);
  studyGroup.add(eastSouth);

  const eastNorth = new THREE.Mesh(new THREE.PlaneGeometry(northSegLen, WALL_H), wallMat);
  eastNorth.rotation.y = -Math.PI / 2;
  eastNorth.position.set(MAX_X - 0.02, FLOOR_Y + WALL_H * 0.5, MIN_Z + northSegLen * 0.5);
  studyGroup.add(eastNorth);

  const eastTransom = new THREE.Mesh(new THREE.PlaneGeometry(doorHalfW * 2, transomH), wallMat);
  eastTransom.rotation.y = -Math.PI / 2;
  eastTransom.position.set(MAX_X - 0.02, FLOOR_Y + doorH + transomH * 0.5, doorCenterZ);
  studyGroup.add(eastTransom);

  // Study-side doorway wood casing
  const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.12, doorH + 0.1, 0.12), darkTrimMat);
  jambL.position.set(MAX_X - 0.06, FLOOR_Y + (doorH + 0.1) * 0.5, doorCenterZ - doorHalfW - 0.05);
  studyGroup.add(jambL);
  const jambR = new THREE.Mesh(new THREE.BoxGeometry(0.12, doorH + 0.1, 0.12), darkTrimMat);
  jambR.position.set(MAX_X - 0.06, FLOOR_Y + (doorH + 0.1) * 0.5, doorCenterZ + doorHalfW + 0.05);
  studyGroup.add(jambR);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 1.32), darkTrimMat);
  lintel.position.set(MAX_X - 0.06, FLOOR_Y + doorH + 0.07, doorCenterZ);
  studyGroup.add(lintel);

  // Wainscoting Wood Paneling & Baseboards around Study walls
  const addWainscot = (w: number, x: number, z: number, rotY = 0) => {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(w, 1.02, 0.05), darkTrimMat);
    panel.position.set(x, FLOOR_Y + 0.51, z);
    panel.rotation.y = rotY;
    studyGroup.add(panel);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, 0.08), walnutMat);
    rail.position.set(x, FLOOR_Y + 1.03, z);
    rail.rotation.y = rotY;
    studyGroup.add(rail);
  };
  addWainscot(ROOM_W, CENTER_X, MIN_Z + 0.03, 0);
  addWainscot(ROOM_W, CENTER_X, MAX_Z - 0.03, 0);
  addWainscot(ROOM_D, MIN_X + 0.03, CENTER_Z, Math.PI / 2);
  addWainscot(southSegLen, MAX_X - 0.04, doorCenterZ + doorHalfW + southSegLen * 0.5, Math.PI / 2);
  addWainscot(northSegLen, MAX_X - 0.04, MIN_Z + northSegLen * 0.5, Math.PI / 2);

  // Crown Molding
  const addCrown = (w: number, x: number, z: number, rotY = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, 0.12), darkTrimMat);
    m.position.set(x, CEIL_Y - 0.08, z);
    m.rotation.y = rotY;
    studyGroup.add(m);
  };
  addCrown(ROOM_W, CENTER_X, MIN_Z + 0.05);
  addCrown(ROOM_W, CENTER_X, MAX_Z - 0.05);
  addCrown(ROOM_D, MIN_X + 0.05, CENTER_Z, Math.PI / 2);
  addCrown(ROOM_D, MAX_X - 0.05, CENTER_Z, Math.PI / 2);

  // Study Perimeter Colliders (East wall collider is handled in roomBuilder.ts around Study Door)
  colliders.push(
    { minX: MIN_X - 0.35, maxX: MIN_X + 0.06, minZ: MIN_Z - 0.2, maxZ: MAX_Z + 0.2 }, // West wall
    { minX: MIN_X - 0.2, maxX: MAX_X + 0.1, minZ: MIN_Z - 0.35, maxZ: MIN_Z + 0.06 }, // North wall
    { minX: MIN_X - 0.2, maxX: MAX_X + 0.1, minZ: MAX_Z - 0.06, maxZ: MAX_Z + 0.35 }, // South wall
  );

  // --- 3. Large Worn Persian Rug ---
  const studyRug = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 4.2), rugMat);
  studyRug.rotation.x = -Math.PI / 2;
  studyRug.position.set(-5.25, FLOOR_Y + 0.012, -9.3);
  studyRug.receiveShadow = true;
  studyGroup.add(studyRug);

  // --- 4. Boarded-Up Persian-Gothic Windows (ZERO moonlight!) ---
  const sealedGlassMat = new THREE.MeshStandardMaterial({
    color: 0x050608,
    roughness: 0.45,
    metalness: 0.2,
  });

  const buildBoardedWindow = (x: number, z: number, rotY: number) => {
    const wg = new THREE.Group();
    wg.position.set(x, FLOOR_Y + 2.08, z);
    wg.rotation.y = rotY;

    // Dark recessed blackout frame + dead black pane (NO light penetrates)
    const backPane = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 2.38), sealedGlassMat);
    backPane.position.z = 0.025;
    wg.add(backPane);

    // Tall outer Gothic wood frame + mullions
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.52, 0.14), darkTrimMat);
    frameL.position.set(-0.7, 0, 0.06);
    wg.add(frameL);
    const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.52, 0.14), darkTrimMat);
    frameR.position.set(0.7, 0, 0.06);
    wg.add(frameR);
    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.16, 0.16), darkTrimMat);
    frameTop.position.set(0, 1.28, 0.07);
    wg.add(frameTop);
    const frameSill = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.1, 0.22), walnutMat);
    frameSill.position.set(0, -1.24, 0.1);
    wg.add(frameSill);

    // Pointed Persian arch crown accent
    const archL = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.1, 0.12), darkTrimMat);
    archL.position.set(-0.34, 1.48, 0.06);
    archL.rotation.z = 0.46;
    wg.add(archL);
    const archR = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.1, 0.12), darkTrimMat);
    archR.position.set(0.34, 1.48, 0.06);
    archR.rotation.z = -0.46;
    wg.add(archR);

    // 7 heavy rough timber planks nailed crookedly across the window
    const plankConfigs: [number, number, number][] = [
      [-0.86, 0.04, 1.66],
      [-0.52, -0.05, 1.62],
      [-0.18, 0.03, 1.68],
      [0.18, -0.04, 1.64],
      [0.54, 0.06, 1.66],
      [0.9, -0.03, 1.6],
      [0.05, 0.42, 1.82], // Diagonal reinforcement brace
    ];
    plankConfigs.forEach(([py, rz, pw], idx) => {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.19, 0.045), plankMat);
      plank.position.set(0, py, 0.12 + (idx === 6 ? 0.045 : (idx % 2) * 0.01));
      plank.rotation.z = rz;
      wg.add(plank);

      // Rusty iron nail heads at both ends
      [-pw * 0.41, pw * 0.41].forEach((nx) => {
        const nail = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 6), ironMat);
        nail.rotation.x = Math.PI / 2;
        nail.position.set(nx, py + Math.sin(rz) * nx, plank.position.z + 0.028);
        wg.add(nail);
      });
    });

    // Interaction proxy
    const proxy = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 2.5, 0.35),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    proxy.position.set(0, 0, 0.16);
    registerStudyProp(proxy, 'study_boarded_window');
    wg.add(proxy);
    interactables.push(proxy);

    studyGroup.add(wg);
  };

  buildBoardedWindow(MIN_X + 0.02, -7.85, Math.PI / 2);
  buildBoardedWindow(MIN_X + 0.02, -10.85, Math.PI / 2);
  buildBoardedWindow(-7.25, MAX_Z - 0.02, Math.PI);

  // --- 5. Four Tall Numbered Bookshelves (Bookshelf 1 to 4) along North Wall ---
  const bookPalette = [
    0x4a1919, // Oxblood leather
    0x1b2e24, // Deep emerald
    0x192338, // Midnight indigo
    0x4a361d, // Aged saddle brown
    0x33202e, // Plum velvet
    0x6e593d, // Weathered parchment
    0x241a14, // Charcoal leather
  ];
  const bookMaterials = bookPalette.map(
    (hex) =>
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.82,
        metalness: 0.06,
      }),
  );

  const shelfXs = [-8.25, -6.35, -4.45, -2.55];
  const shelfPropIds: PropId[] = [
    'study_bookshelf_1',
    'study_bookshelf_2',
    'study_bookshelf_3',
    'study_bookshelf_4',
  ];

  const tumblingBooks: TumblingBookBody[] = [];
  const decoyBooks: InteractiveDecoyBook[] = [];
  const sharedBookProxyGeo = new THREE.BoxGeometry(1, 1, 1);
  const sharedBookProxyMat = new THREE.MeshBasicMaterial({ visible: false });
  const sharedBrassBandGeo = new THREE.BoxGeometry(1, 0.01, 0.011);

  // Guaranteed interactive coordinates for the 4 decoy psychiatrist entries on the Archive Index Page:
  //   - Dr. Babak Kamrani:    Bookshelf 1 (0), Shelf 4 (3), Book 2
  //   - Dr. Kamran Azizi:     Bookshelf 2 (1), Shelf 1 (0), Book 9
  //   - Dr. Mehran Mehri:     Bookshelf 2 (1), Shelf 3 (2), Book 4
  //   - Dr. Mehrara Kamrani:  Bookshelf 4 (3), Shelf 3 (2), Book 11
  const isArchiveDecoyPsychiatrist = (sIdx: number, rowIdx: number, bookNum: number): boolean =>
    (sIdx === 0 && rowIdx === 3 && bookNum === 2) ||
    (sIdx === 1 && rowIdx === 0 && bookNum === 9) ||
    (sIdx === 1 && rowIdx === 2 && bookNum === 4) ||
    (sIdx === 3 && rowIdx === 2 && bookNum === 11);

  const attachDecoyBookProxy = (
    sg: THREE.Group,
    bookMesh: THREE.Mesh,
    sIdx: number,
    rowIdx: number,
    bookNum: number,
    bw: number,
    bh: number,
    bd: number,
    baseZ: number,
  ) => {
    const wrongBookIndex = decoyBooks.length;
    const proxy = new THREE.Mesh(sharedBookProxyGeo, sharedBookProxyMat);
    proxy.scale.set(Math.max(0.068, bw * 0.96), bh + 0.02, 0.24);
    // Front face at local z = +0.22 (strictly ahead of shelfProxy's +0.16, flush inside shelf depth)
    proxy.position.set(bookMesh.position.x, bookMesh.position.y, 0.1);
    registerStudyProp(proxy, 'study_wrong_book', true);
    proxy.userData.bookShelfNum = sIdx + 1;
    proxy.userData.bookTierNum = rowIdx + 1;
    proxy.userData.bookNum = bookNum;
    proxy.userData.wrongBookIndex = wrongBookIndex;
    sg.add(proxy);
    interactables.push(proxy);

    decoyBooks.push({
      mesh: bookMesh,
      parentGroup: sg,
      proxy,
      shelfNum: sIdx + 1,
      tierNum: rowIdx + 1,
      bookNum,
      baseZ,
      halfThick: Math.min(bw, bh, bd) * 0.5,
      // ~33% of wrong books topple off the shelf onto the floor; ~67% violently jolt out and slam back in
      knockToFloor: wrongBookIndex % 3 === 1,
    });
  };

  const addSubtleBrassBands = (bookMesh: THREE.Mesh, bw: number, bh: number, bd: number) => {
    const bandOffset = bh * 0.28;
    [-bandOffset, bandOffset].forEach((by) => {
      const band = new THREE.Mesh(sharedBrassBandGeo, brassMat);
      band.scale.x = bw * 1.02;
      band.position.set(0, by, bd * 0.5 + 0.002);
      bookMesh.add(band);
    });
  };

  // Spatial audio anchor centered along the 4 bookshelves for the loud 3D HRTF book-avalanche clip
  const bookshelfAudioAnchor = new THREE.Object3D();
  bookshelfAudioAnchor.name = 'study_bookshelf_audio_anchor';
  bookshelfAudioAnchor.position.set(-5.4, FLOOR_Y + 1.85, MIN_Z + 0.52);
  studyGroup.add(bookshelfAudioAnchor);

  const scrap1ShelfAnchor = new THREE.Vector3(-8.12, FLOOR_Y + 0.34, MIN_Z + 0.465);
  let archiveLedgerMount: BookMountAnchor = {
    parent: studyGroup,
    position: new THREE.Vector3(),
  };
  let hollowBookMount: BookMountAnchor = {
    parent: studyGroup,
    position: new THREE.Vector3(),
  };

  shelfXs.forEach((sx, sIdx) => {
    const sg = new THREE.Group();
    sg.position.set(sx, FLOOR_Y, MIN_Z + 0.34);

    const sw = 1.72;
    const sh = 3.38;
    const sd = 0.54;

    // Backboard
    const back = new THREE.Mesh(new THREE.BoxGeometry(sw - 0.06, sh - 0.1, 0.04), darkTrimMat);
    back.position.set(0, sh * 0.5, -sd * 0.5 + 0.02);
    sg.add(back);

    // Side stiles
    [-sw * 0.5 + 0.04, sw * 0.5 - 0.04].forEach((sideX) => {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.08, sh, sd), walnutMat);
      side.position.set(sideX, sh * 0.5, 0);
      sg.add(side);
    });

    // Plinth base & carved Gothic crown cornice
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(sw + 0.06, 0.18, sd + 0.06), darkTrimMat);
    plinth.position.set(0, 0.09, 0.02);
    sg.add(plinth);

    const crown = new THREE.Mesh(new THREE.BoxGeometry(sw + 0.14, 0.24, sd + 0.12), darkTrimMat);
    crown.position.set(0, sh - 0.12, 0.05);
    sg.add(crown);

    // Engraved antique brass number plaque ("۱ · 1" to "۴ · 4") centered on cornice
    const plaquePlate = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.19, 0.025), brassMat);
    plaquePlate.position.set(0, sh - 0.12, sd * 0.5 + 0.11);
    sg.add(plaquePlate);

    const plaqueFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.35, 0.17),
      new THREE.MeshStandardMaterial({
        map: textures.bookshelfPlaques[sIdx],
        roughness: 0.38,
        metalness: 0.72,
      }),
    );
    plaqueFace.position.set(0, sh - 0.12, sd * 0.5 + 0.124);
    sg.add(plaqueFace);

    // 6 Horizontal shelves populated with dense leather-bound volumes
    const shelfLevels = [0.22, 0.72, 1.22, 1.72, 2.22, 2.72];
    shelfLevels.forEach((ly, rowIdx) => {
      const board = new THREE.Mesh(new THREE.BoxGeometry(sw - 0.12, 0.04, sd - 0.04), walnutMat);
      board.position.set(0, ly, 0.01);
      sg.add(board);

      // Bookshelf 3 (sIdx === 2), Shelf 2 (rowIdx === 1): Exact deterministic row of 13 books
      // Book 7 (index 6 — 7th from BOTH left and right!) is the hollowed-out crimson book!
      if (sIdx === 2 && rowIdx === 1) {
        const totalBooks = 13;
        const slotSpan = 1.42;
        const stepX = slotSpan / totalBooks;
        const startX = -slotSpan * 0.5 + stepX * 0.5;
        for (let i = 0; i < totalBooks; i++) {
          const bx = startX + i * stepX;
          if (i === 6) {
            hollowBookMount = {
              parent: sg,
              position: new THREE.Vector3(bx, ly + 0.02 + 0.16, 0.045),
            };
            continue;
          }
          const seed = sIdx * 97 + rowIdx * 31 + i * 19;
          const bw = stepX * (0.72 + (seed % 3) * 0.08);
          const bh = 0.25 + (seed % 5) * 0.024;
          const bd = 0.23 + (seed % 3) * 0.022;
          const baseZ = 0.01 + (seed % 3) * 0.016;
          const book = new THREE.Mesh(
            new THREE.BoxGeometry(bw, bh, bd),
            bookMaterials[seed % bookMaterials.length],
          );
          book.position.set(bx, ly + 0.02 + bh * 0.5, baseZ);
          if (i === 2 || i === 9) {
            addSubtleBrassBands(book, bw, bh, bd);
          }
          sg.add(book);

          // Make every 2nd neighbor interactive (Books 2, 4, 6, 8, 10, 12 — flanking Book 7!)
          if (i % 2 === 1) {
            attachDecoyBookProxy(sg, book, sIdx, rowIdx, i + 1, bw, bh, bd, baseZ);
          }
        }
        return;
      }

      // Populate books deterministically with realistic height/depth/lean variation
      let cursorX = -sw * 0.5 + 0.12;
      let bIdx = 0;
      let rowBookNum = 0;
      let archivePlacedOnRow = false;
      let scrap1GapPlaced = false;
      while (cursorX < sw * 0.5 - 0.16) {
        const seed = sIdx * 97 + rowIdx * 31 + bIdx * 17;

        // Place Vulture-marked Archive Ledger prominently at eye height on Bookshelf 2, Shelf 3
        if (sIdx === 1 && rowIdx === 2 && !archivePlacedOnRow && cursorX > -0.14) {
          archivePlacedOnRow = true;
          const lw = 0.092;
          const lh = 0.34;
          archiveLedgerMount = {
            parent: sg,
            position: new THREE.Vector3(cursorX + lw * 0.5, ly + 0.02 + lh * 0.5, 0.065),
          };
          cursorX += lw + 0.022;
          bIdx++;
          rowBookNum++;
          continue;
        }

        // Bookshelf 1 (sIdx === 0), Lowest Dark Shelf (rowIdx === 0):
        // Create two opposing leaning books flanking a shadowed gap where Scrap 1 is tucked!
        if (sIdx === 0 && rowIdx === 0 && !scrap1GapPlaced && cursorX > -0.05) {
          scrap1GapPlaced = true;
          const leftLeanBook = new THREE.Mesh(
            new THREE.BoxGeometry(0.064, 0.3, 0.25),
            bookMaterials[6], // Charcoal leather
          );
          leftLeanBook.position.set(cursorX + 0.02, ly + 0.02 + 0.145, 0.01);
          leftLeanBook.rotation.z = 0.21;
          sg.add(leftLeanBook);

          const rightLeanBook = new THREE.Mesh(
            new THREE.BoxGeometry(0.068, 0.29, 0.25),
            bookMaterials[0], // Dark oxblood leather
          );
          rightLeanBook.position.set(cursorX + 0.25, ly + 0.02 + 0.14, 0.015);
          rightLeanBook.rotation.z = -0.22;
          sg.add(rightLeanBook);

          // Record anchor world coords for Scrap 1 tucked inside the shadowed gap
          scrap1ShelfAnchor.set(sx + cursorX + 0.135, FLOOR_Y + ly + 0.115, MIN_Z + 0.34 + 0.125);

          cursorX += 0.33;
          bIdx += 2;
          rowBookNum += 2;
          continue;
        }

        // Occasional small gap on shelf for organic realism
        if (seed % 11 === 0) {
          cursorX += 0.09;
          bIdx++;
          continue;
        }
        const bw = 0.048 + (seed % 5) * 0.014;
        const bh = 0.25 + (seed % 7) * 0.028;
        const bd = 0.22 + (seed % 4) * 0.026;
        if (cursorX + bw > sw * 0.5 - 0.11) break;

        rowBookNum++;
        const baseZ = -0.02 + (seed % 3) * 0.025;
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(bw, bh, bd),
          bookMaterials[seed % bookMaterials.length],
        );
        const lean = seed % 13 === 0 ? 0.12 : 0;
        book.position.set(cursorX + bw * 0.5, ly + 0.02 + bh * 0.5, baseZ);
        book.rotation.z = lean;
        if (seed % 8 === 0) {
          addSubtleBrassBands(book, bw, bh, bd);
        }
        sg.add(book);

        // Collect 28 real heavy upper-shelf books (rows 4 & 5 across Bookshelves 1-4) for physical collapse jumpscare
        const isTumblingBook =
          (rowIdx === 4 || rowIdx === 5) && bIdx % 2 === 0 && tumblingBooks.length < 28;
        if (isTumblingBook) {
          tumblingBooks.push({
            mesh: book,
            parentGroup: sg,
            halfThick: Math.min(bw, bh, bd) * 0.5,
            delay: 0,
            launched: false,
            settled: false,
            bounces: 0,
            vx: 0,
            vy: 0,
            vz: 0,
            rx: 0,
            ry: 0,
            rz: 0,
          });
        } else if (rowIdx <= 4) {
          // Make ~40% of reachable shelf books (every 2nd/3rd book + all 4 decoy psychiatrists) interactive
          const guaranteedDecoy = isArchiveDecoyPsychiatrist(sIdx, rowIdx, rowBookNum);
          const cadencePick =
            (rowBookNum + sIdx + rowIdx) % 3 === 0 ||
            (rowIdx <= 3 && (rowBookNum + sIdx * 2) % 5 === 0);
          if (guaranteedDecoy || cadencePick) {
            attachDecoyBookProxy(sg, book, sIdx, rowIdx, rowBookNum, bw, bh, bd, baseZ);
          }
        }

        cursorX += bw + (lean > 0 ? 0.032 : 0.008);
        bIdx++;
      }
    });

    // Interaction Proxy for Bookshelf 1..4 (recessed slightly so special book proxies in front win raycast)
    const shelfProxy = new THREE.Mesh(
      new THREE.BoxGeometry(sw, sh, sd - 0.12),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    shelfProxy.position.set(0, sh * 0.5, -0.05);
    registerStudyProp(shelfProxy, shelfPropIds[sIdx]);
    sg.add(shelfProxy);
    interactables.push(shelfProxy);

    studyGroup.add(sg);
    colliders.push({
      minX: sx - sw * 0.5 - 0.04,
      maxX: sx + sw * 0.5 + 0.04,
      minZ: MIN_Z,
      maxZ: MIN_Z + sd + 0.16,
    });
  });

  // Brass library ladder rail along the bookshelves + leaning walnut ladder
  const ladderRail = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 7.6, 10),
    brassMat,
  );
  ladderRail.rotation.z = Math.PI / 2;
  ladderRail.position.set(-5.4, FLOOR_Y + 3.04, MIN_Z + 0.68);
  studyGroup.add(ladderRail);

  const ladderGroup = new THREE.Group();
  ladderGroup.position.set(-3.55, FLOOR_Y, MIN_Z + 0.94);
  ladderGroup.rotation.x = -0.17;
  [-0.2, 0.2].forEach((lx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.045, 3.12, 0.06), walnutMat);
    rail.position.set(lx, 1.56, 0);
    ladderGroup.add(rail);
  });
  for (let r = 0; r < 9; r++) {
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.032, 0.055), darkTrimMat);
    rung.position.set(0, 0.3 + r * 0.31, 0);
    ladderGroup.add(rung);
  }
  studyGroup.add(ladderGroup);

  // --- 6. Heavy Carved Walnut Writing Desk, Chair & Side Table ---
  const deskX = -6.5;
  const deskZ = -7.75;
  const deskGroup = new THREE.Group();
  deskGroup.position.set(deskX, FLOOR_Y, deskZ);

  // Thick carved tabletop
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.08, 0.96), walnutMat);
  deskTop.position.set(0, 0.78, 0);
  deskTop.receiveShadow = true;
  deskGroup.add(deskTop);

  // Inlaid dark leather writing blotter
  const blotter = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.012, 0.56), leatherMat);
  blotter.position.set(0.05, 0.824, 0.02);
  deskGroup.add(blotter);

  // Twin drawer pedestals with brass handles
  [-0.72, 0.72].forEach((px) => {
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.74, 0.86), darkTrimMat);
    ped.position.set(px, 0.37, 0);
    deskGroup.add(ped);

    [0.2, 0.42, 0.62].forEach((dy) => {
      const pull = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.024, 0.026), brassMat);
      pull.position.set(px, dy, -0.44);
      deskGroup.add(pull);
    });
  });

  // Back modesty panel facing the bookshelves
  const modesty = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.62, 0.05), darkTrimMat);
  modesty.position.set(0, 0.42, 0.38);
  deskGroup.add(modesty);

  // Desk props: brass inkwell, quill feather, stacked dossiers
  const inkwell = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.055, 12), brassMat);
  inkwell.position.set(0.58, 0.848, -0.18);
  deskGroup.add(inkwell);

  const quill = new THREE.Mesh(
    new THREE.ConeGeometry(0.014, 0.22, 6),
    new THREE.MeshStandardMaterial({ color: 0xcfc4ac, roughness: 0.85 }),
  );
  quill.position.set(0.61, 0.95, -0.16);
  quill.rotation.z = -0.34;
  deskGroup.add(quill);

  // Stack of old clinical books on left corner of desk
  [
    [0.04, 0x3f1b1a, 0.08],
    [0.082, 0x1b2b22, -0.04],
    [0.122, 0x3b2c1a, 0.14],
  ].forEach(([oy, hex, ry]) => {
    const b = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.04, 0.21),
      new THREE.MeshStandardMaterial({ color: hex as number, roughness: 0.82 }),
    );
    b.position.set(-0.62, 0.82 + (oy as number), 0.14);
    b.rotation.y = ry as number;
    deskGroup.add(b);
  });

  // Desk interaction proxy covers ONLY the upper tabletop so the dark knee-well cavity underneath
  // remains completely clear for inspecting Scrap 3 tucked under the desk & curled rug corner!
  const deskProxy = new THREE.Mesh(
    new THREE.BoxGeometry(1.94, 0.24, 0.98),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  deskProxy.position.set(0, 0.74, 0);
  registerStudyProp(deskProxy, 'study_desk');
  deskGroup.add(deskProxy);
  interactables.push(deskProxy);

  // Subtle curled-up corner flap of the worn Persian rug tucked near the desk's dark knee-well
  const curledRugFlap = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.34, 4, 4), rugMat);
  const flapPos = curledRugFlap.geometry.attributes.position;
  for (let i = 0; i < flapPos.count; i++) {
    const fx = flapPos.getX(i);
    const fy = flapPos.getY(i);
    // Gently curl the front corner slightly upward so a sharp eye crouched with a lantern spots the paper beneath
    const lift = Math.max(0, (fx + 0.21) * 0.5 + (0.17 - fy) * 0.45);
    flapPos.setZ(i, lift * lift * 0.38);
  }
  curledRugFlap.geometry.computeVertexNormals();
  curledRugFlap.rotation.x = -Math.PI / 2;
  curledRugFlap.rotation.z = 0.26;
  curledRugFlap.position.set(0.28, 0.018, -0.22);
  deskGroup.add(curledRugFlap);

  studyGroup.add(deskGroup);
  colliders.push({
    minX: deskX - 1.0,
    maxX: deskX + 1.0,
    minZ: deskZ - 0.52,
    maxZ: deskZ + 0.52,
  });

  // Carved Walnut Desk Chair tucked slightly angled behind desk
  const chairGroup = new THREE.Group();
  chairGroup.position.set(deskX - 0.12, FLOOR_Y, deskZ + 0.82);
  chairGroup.rotation.y = Math.PI + 0.28;
  const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.06, 0.5), leatherMat);
  chairSeat.position.y = 0.47;
  chairGroup.add(chairSeat);
  const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.62, 0.06), walnutMat);
  chairBack.position.set(0, 0.8, -0.22);
  chairGroup.add(chairBack);
  [
    [-0.22, -0.21],
    [0.22, -0.21],
    [-0.22, 0.21],
    [0.22, 0.21],
  ].forEach(([cx, cz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.46, 0.05), darkTrimMat);
    leg.position.set(cx, 0.23, cz);
    chairGroup.add(leg);
  });
  studyGroup.add(chairGroup);
  colliders.push({
    minX: deskX - 0.48,
    maxX: deskX + 0.24,
    minZ: deskZ + 0.52,
    maxZ: deskZ + 1.12,
  });

  // Vintage Library Side Table & Antique Globe in South-East corner
  const sideTable = new THREE.Group();
  sideTable.position.set(-2.35, FLOOR_Y, -6.95);
  const stTop = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 18), walnutMat);
  stTop.position.y = 0.72;
  sideTable.add(stTop);
  const stStem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.09, 0.7, 12), darkTrimMat);
  stStem.position.y = 0.36;
  sideTable.add(stStem);
  const stBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.06, 16), darkTrimMat);
  stBase.position.y = 0.03;
  sideTable.add(stBase);
  const globeStand = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.01, 6, 20, Math.PI * 1.15), brassMat);
  globeStand.position.y = 0.94;
  globeStand.rotation.z = -0.35;
  sideTable.add(globeStand);
  const globeSphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0x6f5a3a, roughness: 0.65, metalness: 0.1 }),
  );
  globeSphere.position.y = 0.94;
  sideTable.add(globeSphere);
  studyGroup.add(sideTable);
  colliders.push({ minX: -2.78, maxX: -1.92, minZ: -7.38, maxZ: -6.52 });

  // --- 7. Dual Hanging Vintage Edison Filament Bulbs ---
  const createEdisonFixture = (
    x: number,
    bulbY: number,
    z: number,
    lightColor: number,
    baseIntensity: number,
    lightDistance: number,
  ): EdisonFixture => {
    const fg = new THREE.Group();
    const cordLen = CEIL_Y - bulbY - 0.14;

    // Ceiling brass rosette canopy
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.06, 14), brassMat);
    canopy.position.set(x, CEIL_Y - 0.03, z);
    fg.add(canopy);

    // Braided cloth power cord
    const cord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, cordLen, 8),
      new THREE.MeshStandardMaterial({ color: 0x191512, roughness: 0.95 }),
    );
    cord.position.set(x, CEIL_Y - 0.06 - cordLen * 0.5, z);
    fg.add(cord);

    // Vintage brass lamp socket + cone shade collar
    const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.095, 14), brassMat);
    socket.position.set(x, bulbY + 0.09, z);
    fg.add(socket);

    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.075, 18, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0x22201b,
        roughness: 0.55,
        metalness: 0.65,
        side: THREE.DoubleSide,
      }),
    );
    shade.position.set(x, bulbY + 0.11, z);
    fg.add(shade);

    // Clear amber-tinted Edison teardrop glass envelope
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xffe4b2,
      emissive: new THREE.Color(0xff9d38),
      emissiveIntensity: 1.3,
      roughness: 0.14,
      metalness: 0.05,
      transparent: true,
      opacity: 0.55,
    });
    const glassBulb = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 12), glassMat);
    glassBulb.scale.set(0.86, 1.38, 0.86);
    glassBulb.position.set(x, bulbY, z);
    fg.add(glassBulb);

    // Glowing vertical squirrel-cage tungsten filament core
    const filamentMat = new THREE.MeshBasicMaterial({ color: 0xffd27d });
    const filament = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.009, 0.075, 8),
      filamentMat,
    );
    filament.position.set(x, bulbY + 0.005, z);
    fg.add(filament);

    // Warm volumetric bulb halo sprite
    const haloMat = new THREE.SpriteMaterial({
      map: textures.dustSpriteTexture,
      color: new THREE.Color(0xffb85c),
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.scale.set(0.75, 0.75, 1);
    halo.position.set(x, bulbY, z);
    fg.add(halo);

    // Shadowless PointLight (preserves mobile 60 FPS shadow budget!)
    const light = new THREE.PointLight(lightColor, baseIntensity, lightDistance, 1.75);
    light.position.set(x, bulbY - 0.04, z);
    light.castShadow = false;
    fg.add(light);
    lights.push(light);

    studyGroup.add(fg);
    return { group: fg, glassBulb, glassMat, filament, filamentMat, halo, haloMat, light };
  };

  // Bulb 1 (Over the Writing Desk): Steady, warm dim tungsten glow
  const bulb1 = createEdisonFixture(deskX + 0.08, FLOOR_Y + 2.38, deskZ - 0.05, 0xffae52, 4.2, 7.6);

  // Bulb 2 (Over the Numbered Bookshelves): Faulty/flickering, destined to explode in Jumpscare 1
  const bulb2Pos = new THREE.Vector3(-5.35, FLOOR_Y + 2.55, -10.85);
  const bulb2 = createEdisonFixture(bulb2Pos.x, bulb2Pos.y, bulb2Pos.z, 0xffbd68, 3.8, 7.8);

  // Jagged broken glass collar stubs (hidden until Bulb 2 explodes)
  const brokenCollar = new THREE.Group();
  brokenCollar.position.set(bulb2Pos.x, bulb2Pos.y + 0.042, bulb2Pos.z);
  brokenCollar.visible = false;
  const shardStubMat = new THREE.MeshStandardMaterial({
    color: 0xdce4ee,
    roughness: 0.15,
    metalness: 0.25,
    transparent: true,
    opacity: 0.65,
  });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const stub = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.032, 4), shardStubMat);
    stub.position.set(Math.cos(a) * 0.022, -0.01, Math.sin(a) * 0.022);
    stub.rotation.x = Math.PI + (i % 2 === 0 ? 0.25 : -0.2);
    brokenCollar.add(stub);
  }
  studyGroup.add(brokenCollar);

  // Shattered glass & falling spark explosion burst (pre-allocated — zero per-frame GC)
  const sparkCount = 44;
  const sparkPositions = new Float32Array(sparkCount * 3);
  const sparkVelX = new Float32Array(sparkCount);
  const sparkVelY = new Float32Array(sparkCount);
  const sparkVelZ = new Float32Array(sparkCount);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
  const sparkMat = new THREE.PointsMaterial({
    map: textures.dustSpriteTexture,
    color: 0xffd58a,
    size: 0.14,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  sparkPoints.visible = false;
  studyGroup.add(sparkPoints);

  // Permanent floor scatter of broken glass shards under Bulb 2 (revealed after explosion)
  const floorShardsGroup = new THREE.Group();
  floorShardsGroup.position.set(bulb2Pos.x, FLOOR_Y + 0.016, bulb2Pos.z);
  floorShardsGroup.visible = false;
  for (let i = 0; i < 24; i++) {
    const angle = i * 2.399;
    const rad = 0.18 + ((i * 37) % 100) * 0.013;
    const shard = new THREE.Mesh(
      new THREE.TetrahedronGeometry(0.014 + (i % 4) * 0.005, 0),
      shardStubMat,
    );
    shard.scale.set(1.4, 0.25, 0.9);
    shard.position.set(Math.cos(angle) * rad, 0.004, Math.sin(angle) * rad);
    shard.rotation.y = angle;
    floorShardsGroup.add(shard);
  }
  studyGroup.add(floorShardsGroup);

  return {
    studyGroup,
    deskGroup,
    bookshelfAudioAnchor,
    lights,
    colliders,
    interactables,
    brassMat,
    dims: {
      FLOOR_Y,
      CEIL_Y,
      MIN_X,
      MAX_X,
      MIN_Z,
      MAX_Z,
      deskX,
      deskZ,
      shelfXs,
    },
    archiveLedgerMount,
    hollowBookMount,
    scrap1ShelfAnchor,
    tumblingBooks,
    decoyBooks,
    bulb1,
    bulb2,
    bulb2WorldPos: bulb2Pos,
    brokenCollar,
    floorShardsGroup,
    sparkCount,
    sparkGeo,
    sparkMat,
    sparkPoints,
    sparkVelX,
    sparkVelY,
    sparkVelZ,
  };
}
