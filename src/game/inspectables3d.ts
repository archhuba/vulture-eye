import * as THREE from 'three';
import { buildGoldenPocketWatchMesh, buildOldEyeglassesMesh } from './core/oldManClimax';
import { createOilCan, type OilCanController } from './rooms/oilCan';
import { createPuzzleBox812, type PuzzleBoxController } from './rooms/puzzleBox812';
import type { ProceduralTexturePack } from './textures';
import type { Inspect3DItemId } from './types';

export interface PuzzleBoxInspectCallbacks {
  onDialClick?: (dialIndex: 0 | 1 | 2, newDigit: number) => void;
  onUnlock?: () => void;
  onLensCollect?: () => void;
}

export interface InspectStage {
  root: THREE.Group;
  light: THREE.SpotLight;
  prebuildItem: (itemId: Inspect3DItemId) => THREE.Group | null;
  getItemGroup: (itemId: Inspect3DItemId) => THREE.Group | null;
  setActiveItem: (itemId: Inspect3DItemId | null) => void;
  setPuzzleBoxCallbacks: (callbacks: PuzzleBoxInspectCallbacks) => void;
  handlePointerClick: (raycaster: THREE.Raycaster) => boolean;
  syncPuzzleBoxState: (unlocked: boolean, lensCollected: boolean) => void;
  update: (dt: number) => void;
  rotateBy: (dx: number, dy: number) => void;
  isStudyNoteUpsideDown: () => boolean;
  dispose: () => void;
}

export function createInspectionStage(
  camera: THREE.PerspectiveCamera,
  textures: ProceduralTexturePack,
): InspectStage {
  const root = new THREE.Group();
  root.position.set(0, 0, -0.52);
  root.visible = false;

  // Focused studio inspection light mounted to camera
  const light = new THREE.SpotLight(0xffe2b8, 0, 2.2, Math.PI / 4, 0.55, 1.4);
  light.position.set(0.24, 0.28, 0.45);
  const target = new THREE.Object3D();
  target.position.set(0, 0, -0.52);
  camera.add(target);
  light.target = target;
  camera.add(light);

  const itemContainer = new THREE.Group();
  root.add(itemContainer);

  const localTextures: THREE.CanvasTexture[] = [];
  let puzzleBoxCallbacks: PuzzleBoxInspectCallbacks = {};
  let puzzleBoxCtrl: PuzzleBoxController | null = null;
  let lensBoxCtrl: PuzzleBoxController | null = null;
  let oilCanCtrl: OilCanController | null = null;

  const builders: Partial<Record<Inspect3DItemId, () => THREE.Group>> = {
    clue_photo: () => buildPhotoInspectMesh(textures),
    clue_prescription: () => buildPrescriptionInspectMesh(textures),
    brass_lantern: () => buildLanternInspectMesh(),
    locked_box: () => {
      if (!puzzleBoxCtrl) {
        puzzleBoxCtrl = createPuzzleBox812({
          initialDigits: [0, 0, 0],
          onDialClick: (dialIndex, newDigit) =>
            puzzleBoxCallbacks.onDialClick?.(dialIndex, newDigit),
          onUnlock: () => puzzleBoxCallbacks.onUnlock?.(),
          onLensCollect: () => puzzleBoxCallbacks.onLensCollect?.(),
        });
      }
      const wrapper = new THREE.Group();
      puzzleBoxCtrl.boxGroup.position.set(0, -0.04, 0);
      wrapper.scale.setScalar(1.22);
      wrapper.add(puzzleBoxCtrl.boxGroup);
      return wrapper;
    },
    smoked_lens: () => {
      if (!lensBoxCtrl) {
        lensBoxCtrl = createPuzzleBox812({ initialDigits: [8, 1, 2] });
      }
      for (const child of lensBoxCtrl.boxGroup.children) {
        if (child !== lensBoxCtrl.lensMesh) {
          child.visible = false;
        }
      }
      lensBoxCtrl.lensMesh.visible = true;
      lensBoxCtrl.lensMesh.position.set(0, 0, 0);
      lensBoxCtrl.lensMesh.rotation.set(Math.PI * 0.42, 0, 0);
      lensBoxCtrl.lensMesh.scale.setScalar(1.55);
      return lensBoxCtrl.boxGroup;
    },
    brass_oil_can: () => {
      if (!oilCanCtrl) {
        oilCanCtrl = createOilCan({ scale: 1.12 });
      }
      const wrapper = new THREE.Group();
      oilCanCtrl.group.position.set(-0.02, -0.078, 0);
      wrapper.add(oilCanCtrl.group);
      return wrapper;
    },
    study_doctor_note: () => buildStudyDoctorNoteInspectMesh(textures),
    archive_ledger: () => buildArchiveLedgerInspectMesh(textures),
    rusty_kitchen_key: () => buildRustyKitchenKeyInspectMesh(),
    crimson_morse_book: () => buildCrimsonMorseBookInspectMesh(textures),
    kitchen_counter_note: () => buildKitchenCounterNoteInspectMesh(localTextures),
    kitchen_morse_chart: () => buildMorseChartInspectMesh(localTextures),
    iron_crowbar: () => buildIronCrowbarInspectMesh(),
    brass_stairwell_key: () => buildBrassStairwellKeyInspectMesh(),
    golden_pocket_watch: () => buildWatchInspectWrapper(localTextures),
    old_eyeglasses: () => buildEyeglassesInspectWrapper(),
  };

  const models: Partial<Record<Inspect3DItemId, THREE.Group>> = {};

  const prebuildItem = (itemId: Inspect3DItemId): THREE.Group | null => {
    const existing = models[itemId];
    if (existing) return existing;
    const factory = builders[itemId];
    if (!factory) return null;
    const built = factory();
    built.visible = false;
    models[itemId] = built;
    itemContainer.add(built);
    return built;
  };

  // Prebuild 100% of all 360° inspectable 3D models & procedural CanvasTextures upfront at startup
  (Object.keys(builders) as Inspect3DItemId[]).forEach((id) => {
    prebuildItem(id);
  });

  const getItemGroup = (itemId: Inspect3DItemId): THREE.Group | null => {
    return models[itemId] ?? null;
  };

  camera.add(root);

  let activeId: Inspect3DItemId | null = null;
  let noteRollZ = 0;

  const setActiveItem = (itemId: Inspect3DItemId | null) => {
    activeId = itemId;
    if (itemId) {
      prebuildItem(itemId);
    }
    Object.entries(models).forEach(([id, group]) => {
      if (group) group.visible = id === itemId;
    });

    puzzleBoxCtrl?.setInspectMode(false);
    lensBoxCtrl?.setInspectMode(itemId === 'smoked_lens');
    oilCanCtrl?.setInspectMode(itemId === 'brass_oil_can');

    if (itemId === 'locked_box' && puzzleBoxCtrl) {
      puzzleBoxCtrl.boxGroup.rotation.set(0, 0, 0);
    } else if (itemId === 'smoked_lens' && lensBoxCtrl) {
      lensBoxCtrl.boxGroup.rotation.set(0, 0, 0);
    } else if (itemId === 'brass_oil_can' && oilCanCtrl) {
      oilCanCtrl.group.rotation.set(0, 0, 0);
    }

    if (itemId) {
      root.visible = true;
      light.intensity =
        itemId === 'study_doctor_note' ||
        itemId === 'crimson_morse_book' ||
        itemId === 'kitchen_counter_note' ||
        itemId === 'kitchen_morse_chart'
          ? 7.6
          : 6.4;
      noteRollZ = 0;
      if (
        itemId === 'study_doctor_note' ||
        itemId === 'kitchen_counter_note' ||
        itemId === 'kitchen_morse_chart'
      ) {
        // Present flat and crystal-clear directly toward the player
        itemContainer.rotation.set(0.03, 0, 0);
      } else if (itemId === 'crimson_morse_book') {
        // Present the carved Morse cover directly toward the player with subtle 3D depth angle
        itemContainer.rotation.set(0.06, -0.1, 0);
      } else if (itemId === 'locked_box') {
        // Face directly forward (rotation.y = 0) with a slight downward tilt so all 3 front combination dials are clearly clickable
        itemContainer.rotation.set(0.32, 0, 0);
      } else {
        itemContainer.rotation.set(0.08, -0.18, 0);
      }
    } else {
      root.visible = false;
      light.intensity = 0;
    }
  };

  const setPuzzleBoxCallbacks = (callbacks: PuzzleBoxInspectCallbacks) => {
    puzzleBoxCallbacks = { ...callbacks };
  };

  const handlePointerClick = (raycaster: THREE.Raycaster): boolean => {
    if (activeId !== 'locked_box' || !puzzleBoxCtrl) return false;
    root.updateMatrixWorld(true);
    return puzzleBoxCtrl.onPointerClick(raycaster);
  };

  const syncPuzzleBoxState = (unlocked: boolean, lensCollected: boolean) => {
    if (!puzzleBoxCtrl) return;
    if (unlocked && !puzzleBoxCtrl.isUnlocked()) {
      puzzleBoxCtrl.setDigits(8, 1, 2);
    }
    if (lensCollected) {
      puzzleBoxCtrl.lensMesh.visible = false;
    }
  };

  const update = (dt: number) => {
    puzzleBoxCtrl?.update(dt);
    lensBoxCtrl?.update(dt);
    oilCanCtrl?.update(dt);
  };

  const rotateBy = (dx: number, dy: number) => {
    if (!activeId) return;
    if (activeId === 'study_doctor_note') {
      // Physical 360° in-plane spin on drag so the player turns the letter upside-down naturally
      // (Horizontal drag spins Z directly; subtle 3D parallax tilt on Y/X for tactile paper depth)
      noteRollZ += dx * 0.014;
      const nextPitch = itemContainer.rotation.x + dy * 0.006;
      if (nextPitch > 0.34 || nextPitch < -0.34) {
        // If user drags vertically strongly, also assist Z rotation so any drag direction can flip it 180°
        noteRollZ += dy * 0.008;
      }
      itemContainer.rotation.z = noteRollZ;
      itemContainer.rotation.x = THREE.MathUtils.clamp(nextPitch, -0.34, 0.34);
      itemContainer.rotation.y = THREE.MathUtils.clamp(
        itemContainer.rotation.y + dx * 0.0018,
        -0.28,
        0.28,
      );
      return;
    }
    itemContainer.rotation.y += dx * 0.011;
    itemContainer.rotation.x = THREE.MathUtils.clamp(
      itemContainer.rotation.x + dy * 0.011,
      -Math.PI * 0.48,
      Math.PI * 0.48,
    );
  };

  const isStudyNoteUpsideDown = (): boolean => {
    if (activeId !== 'study_doctor_note') return false;
    // Normalize Z rotation into [-PI, PI]
    let norm = ((noteRollZ + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    norm = Math.abs(norm);
    // True once rotated within ~50° of 180° upside-down
    return norm >= Math.PI * 0.72;
  };

  const dispose = () => {
    for (let i = 0; i < localTextures.length; i++) {
      localTextures[i].dispose();
    }
    localTextures.length = 0;
    puzzleBoxCtrl?.dispose();
    puzzleBoxCtrl = null;
    lensBoxCtrl?.dispose();
    lensBoxCtrl = null;
    oilCanCtrl?.dispose();
    oilCanCtrl = null;
    Object.entries(models).forEach(([id, g]) => {
      if (!g || id === 'locked_box' || id === 'smoked_lens' || id === 'brass_oil_can') return;
      g.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => m?.dispose());
        }
      });
    });
  };

  return {
    root,
    light,
    prebuildItem,
    getItemGroup,
    setActiveItem,
    setPuzzleBoxCallbacks,
    handlePointerClick,
    syncPuzzleBoxState,
    update,
    rotateBy,
    isStudyNoteUpsideDown,
    dispose,
  };
}

function buildPhotoInspectMesh(textures: ProceduralTexturePack): THREE.Group {
  const g = new THREE.Group();
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0x8f6f39,
    roughness: 0.42,
    metalness: 0.85,
  });

  // Outer frame bars
  const frameBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.022), brassMat);
  g.add(frameBox);

  // Front portrait glass & photo
  const frontPic = new THREE.Mesh(
    new THREE.PlaneGeometry(0.18, 0.24),
    new THREE.MeshStandardMaterial({
      map: textures.portraitColor,
      roughness: 0.45,
    }),
  );
  frontPic.position.z = 0.012;
  g.add(frontPic);

  // Rear wooden backing with scratched numerals "1 - 2"
  const backWood = new THREE.Mesh(
    new THREE.PlaneGeometry(0.18, 0.24),
    new THREE.MeshStandardMaterial({
      map: textures.portraitBackColor,
      roughness: 0.85,
    }),
  );
  backWood.rotation.y = Math.PI;
  backWood.position.z = -0.012;
  g.add(backWood);

  return g;
}

function buildPrescriptionInspectMesh(textures: ProceduralTexturePack): THREE.Group {
  const g = new THREE.Group();
  const paperMat = new THREE.MeshStandardMaterial({
    map: textures.prescriptionColor,
    roughness: 0.9,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.28, 8, 10), paperMat);
  // Subtle crumpled fold deformation
  const pos = sheet.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    pos.setZ(i, Math.sin(x * 26) * 0.004 + Math.cos(y * 18) * 0.004);
  }
  sheet.geometry.computeVertexNormals();
  g.add(sheet);
  return g;
}

function buildLanternInspectMesh(): THREE.Group {
  const g = new THREE.Group();
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0x9b793d,
    roughness: 0.35,
    metalness: 0.88,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x2a2013,
    roughness: 0.55,
    metalness: 0.78,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xd5c9b0,
    roughness: 0.2,
    transparent: true,
    opacity: 0.45,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.072, 0.052, 20), brassMat);
  base.position.y = -0.09;
  g.add(base);

  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.11, 20), glassMat);
  glass.position.y = -0.01;
  g.add(glass);

  const shield = new THREE.Mesh(
    new THREE.CylinderGeometry(0.053, 0.053, 0.105, 24, 1, true, 0.3, Math.PI * 1.45),
    darkMat,
  );
  shield.position.y = -0.01;
  g.add(shield);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.044, 20), brassMat);
  cap.position.y = 0.068;
  g.add(cap);

  const bail = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.0035, 8, 20), brassMat);
  bail.position.y = 0.105;
  g.add(bail);

  return g;
}

function buildStudyDoctorNoteInspectMesh(textures: ProceduralTexturePack): THREE.Group {
  const g = new THREE.Group();

  const applyPaperCurl = (geo: THREE.PlaneGeometry, zOffset: number) => {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const curl = Math.sin(x * 16) * 0.0025 + Math.cos(y * 12) * 0.0025;
      pos.setZ(i, curl + zOffset);
    }
    geo.computeVertexNormals();
  };

  // Front parchment sheet with upright + upside-down dual handwriting
  const frontGeo = new THREE.PlaneGeometry(0.26, 0.325, 10, 12);
  applyPaperCurl(frontGeo, 0.0008);
  const frontMat = new THREE.MeshStandardMaterial({
    map: textures.studyNoteColor,
    roughness: 0.88,
    metalness: 0.0,
    emissive: new THREE.Color(0x2d2418),
    emissiveMap: textures.studyNoteColor,
    emissiveIntensity: 0.28,
  });
  const frontSheet = new THREE.Mesh(frontGeo, frontMat);
  g.add(frontSheet);

  // Back aged paper face
  const backGeo = new THREE.PlaneGeometry(0.26, 0.325, 10, 12);
  applyPaperCurl(backGeo, -0.0008);
  const backMat = new THREE.MeshStandardMaterial({
    map: textures.studyNoteBackColor,
    roughness: 0.92,
    metalness: 0.0,
    side: THREE.BackSide,
  });
  const backSheet = new THREE.Mesh(backGeo, backMat);
  g.add(backSheet);

  return g;
}

function buildArchiveLedgerInspectMesh(textures: ProceduralTexturePack): THREE.Group {
  const g = new THREE.Group();
  const darkLeatherMat = new THREE.MeshStandardMaterial({
    color: 0x1e130e,
    roughness: 0.78,
    metalness: 0.08,
  });
  const frontCoverMat = new THREE.MeshStandardMaterial({
    map: textures.archiveLedgerCoverColor,
    roughness: 0.74,
    metalness: 0.14,
  });
  const spineMat = new THREE.MeshStandardMaterial({
    map: textures.archiveLedgerSpineColor,
    roughness: 0.72,
    metalness: 0.16,
  });
  const pagesMat = new THREE.MeshStandardMaterial({
    color: 0xbda882,
    roughness: 0.94,
    metalness: 0.0,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0x9b7a3d,
    roughness: 0.36,
    metalness: 0.86,
  });

  // Main book page block
  const pages = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.275, 0.042), pagesMat);
  pages.position.x = 0.004;
  g.add(pages);

  // Front & back leather boards
  const frontBoard = new THREE.Mesh(new THREE.BoxGeometry(0.208, 0.292, 0.006), darkLeatherMat);
  frontBoard.position.z = 0.024;
  g.add(frontBoard);

  const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(0.204, 0.288), frontCoverMat);
  frontFace.position.z = 0.0276;
  g.add(frontFace);

  const backBoard = new THREE.Mesh(new THREE.BoxGeometry(0.208, 0.292, 0.006), darkLeatherMat);
  backBoard.position.z = -0.024;
  g.add(backBoard);

  // Rounded Vulture-engraved spine on left side
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.292, 0.054), spineMat);
  spine.position.x = -0.102;
  g.add(spine);

  // Brass corner protectors
  [
    [0.092, 0.134],
    [0.092, -0.134],
  ].forEach(([cx, cy]) => {
    const corner = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.026, 0.056), brassMat);
    corner.position.set(cx, cy, 0);
    g.add(corner);
  });

  // Protruding tattered torn scraps sticking out from the right edge of the ledger
  const scrapMat = new THREE.MeshStandardMaterial({
    map: textures.tornScrapColor,
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  [-0.06, 0.02, 0.08].forEach((sy, idx) => {
    const scrap = new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.055), scrapMat);
    scrap.position.set(0.112, sy, -0.01 + idx * 0.01);
    scrap.rotation.z = (idx - 1) * 0.18;
    g.add(scrap);
  });

  return g;
}

function buildRustyKitchenKeyInspectMesh(): THREE.Group {
  const g = new THREE.Group();
  const rustIronMat = new THREE.MeshStandardMaterial({
    color: 0x5c3624,
    roughness: 0.84,
    metalness: 0.62,
  });
  const darkIronMat = new THREE.MeshStandardMaterial({
    color: 0x2d2420,
    roughness: 0.72,
    metalness: 0.76,
  });

  // Ornate bow ring (trefoil vintage skeleton key head)
  const bowOuter = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.0085, 10, 26), rustIronMat);
  bowOuter.position.x = -0.082;
  g.add(bowOuter);

  const bowInnerL = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.0055, 8, 18), darkIronMat);
  bowInnerL.position.set(-0.094, 0.014, 0);
  g.add(bowInnerL);

  const bowInnerR = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.0055, 8, 18), darkIronMat);
  bowInnerR.position.set(-0.094, -0.014, 0);
  g.add(bowInnerR);

  // Decorative ribbed collar neck
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.016, 14), darkIronMat);
  collar.rotation.z = Math.PI / 2;
  collar.position.x = -0.032;
  g.add(collar);

  // Cylindrical iron shank / barrel
  const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.0072, 0.0078, 0.16, 14), rustIronMat);
  shank.rotation.z = Math.PI / 2;
  shank.position.x = 0.042;
  g.add(shank);

  // Rounded tip finial
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 10, 10), darkIronMat);
  tip.position.x = 0.123;
  g.add(tip);

  // Corroded notched bit teeth
  const bitStem = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.034, 0.008), rustIronMat);
  bitStem.position.set(0.092, -0.021, 0);
  g.add(bitStem);

  const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.016, 0.008), darkIronMat);
  tooth1.position.set(0.078, -0.042, 0);
  g.add(tooth1);

  const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.02, 0.008), rustIronMat);
  tooth2.position.set(0.106, -0.044, 0);
  g.add(tooth2);

  return g;
}

function buildCrimsonMorseBookInspectMesh(textures: ProceduralTexturePack): THREE.Group {
  const g = new THREE.Group();
  const crimsonLeatherMat = new THREE.MeshStandardMaterial({
    color: 0x4b0f15,
    roughness: 0.72,
    metalness: 0.08,
  });
  const coverFaceMat = new THREE.MeshStandardMaterial({
    map: textures.crimsonMorseCoverColor,
    bumpMap: textures.crimsonMorseCoverBump,
    bumpScale: 0.018,
    roughness: 0.68,
    metalness: 0.08,
    emissive: new THREE.Color(0x280d0e),
    emissiveMap: textures.crimsonMorseCoverColor,
    emissiveIntensity: 0.22,
  });
  const pagesMat = new THREE.MeshStandardMaterial({
    color: 0xc2b08d,
    roughness: 0.94,
    metalness: 0.0,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0x9b7a3d,
    roughness: 0.38,
    metalness: 0.85,
  });

  // Aged paper block (hollowed-out interior visible slightly along side seam)
  const pages = new THREE.Mesh(new THREE.BoxGeometry(0.186, 0.256, 0.038), pagesMat);
  pages.position.x = 0.004;
  g.add(pages);

  // Heavy crimson leather cover boards
  const frontBoard = new THREE.Mesh(new THREE.BoxGeometry(0.198, 0.272, 0.006), crimsonLeatherMat);
  frontBoard.position.z = 0.022;
  g.add(frontBoard);

  // Scratched Morse code cover plane (· — — — —   · · — — —)
  const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(0.194, 0.268), coverFaceMat);
  frontFace.position.z = 0.0256;
  g.add(frontFace);

  const backBoard = new THREE.Mesh(new THREE.BoxGeometry(0.198, 0.272, 0.006), crimsonLeatherMat);
  backBoard.position.z = -0.022;
  g.add(backBoard);

  // Spine with 4 raised binding ribs
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.272, 0.05), crimsonLeatherMat);
  spine.position.x = -0.097;
  g.add(spine);
  [-0.085, -0.028, 0.028, 0.085].forEach((ry) => {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.009, 0.053), crimsonLeatherMat);
    rib.position.set(-0.098, ry, 0);
    g.add(rib);
  });

  // Brass corner clasps
  [
    [0.088, 0.125],
    [0.088, -0.125],
  ].forEach(([cx, cy]) => {
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.052), brassMat);
    clasp.position.set(cx, cy, 0);
    g.add(clasp);
  });

  return g;
}

function createKitchenNoteTexture(localTextures: THREE.CanvasTexture[]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 960;
  const ctx = canvas.getContext('2d')!;

  // Aged, slightly damp kitchen paper base
  const grad = ctx.createLinearGradient(0, 0, 768, 960);
  grad.addColorStop(0, '#cfc2a6');
  grad.addColorStop(0.55, '#c1b294');
  grad.addColorStop(1, '#ab9b7b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 768, 960);

  // Subtle damp tea/water ring & edge grime
  const ringGrad = ctx.createRadialGradient(170, 760, 20, 170, 760, 130);
  ringGrad.addColorStop(0, 'rgba(95, 72, 46, 0.05)');
  ringGrad.addColorStop(0.75, 'rgba(84, 62, 38, 0.14)');
  ringGrad.addColorStop(1, 'rgba(84, 62, 38, 0)');
  ctx.fillStyle = ringGrad;
  ctx.fillRect(0, 580, 360, 380);

  // Faint ruled paper lines
  ctx.strokeStyle = 'rgba(72, 60, 48, 0.16)';
  ctx.lineWidth = 2;
  for (let y = 170; y <= 840; y += 72) {
    ctx.beginPath();
    ctx.moveTo(56, y);
    ctx.lineTo(712, y);
    ctx.stroke();
  }

  // Crease shadow
  ctx.strokeStyle = 'rgba(42, 32, 22, 0.12)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 475);
  ctx.lineTo(768, 495);
  ctx.stroke();

  // Exact subtle handwritten Persian note (no title, no key mention, uniform faded dark ink)
  const lines = [
    'باز هم آبِ ظرفشویی پایین نمیره...',
    'توریِ کفش انقدر زنگ زده و سفت',
    'گیر کرده که با دست تکون نمی‌خوره.',
  ];

  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(34, 27, 21, 0.86)';
  ctx.font = "600 36px 'Vazirmatn', 'IRANSans', 'Tahoma', sans-serif";

  let lineY = 310;
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], 688, lineY);
    lineY += 92;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  localTextures.push(tex);
  return tex;
}

function createScrambledRomanNotebookTexture(
  localTextures: THREE.CanvasTexture[],
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 896;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // Weathered old notebook parchment
  const paperGrad = ctx.createLinearGradient(0, 0, 896, 1024);
  paperGrad.addColorStop(0, '#c8ba9b');
  paperGrad.addColorStop(0.5, '#bba987');
  paperGrad.addColorStop(1, '#a28f6c');
  ctx.fillStyle = paperGrad;
  ctx.fillRect(0, 0, 896, 1024);

  // Subtle grime vignette at corners
  const vig = ctx.createRadialGradient(448, 512, 220, 448, 512, 660);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(32, 22, 14, 0.24)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, 896, 1024);

  // Faint ruled horizontal notebook lines & single faded ink divider
  ctx.strokeStyle = 'rgba(42, 34, 26, 0.18)';
  ctx.lineWidth = 2;
  for (let y = 110; y <= 920; y += 64) {
    ctx.beginPath();
    ctx.moveTo(52, y);
    ctx.lineTo(844, y);
    ctx.stroke();
  }

  // Vertical spine margin / column divider in uniform faded dark ink
  ctx.strokeStyle = 'rgba(36, 29, 22, 0.34)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(448, 86);
  ctx.lineTo(448, 944);
  ctx.stroke();

  // Outer hand-drawn ink border (no red highlights, no "Morse Code" header)
  ctx.strokeStyle = 'rgba(36, 29, 22, 0.42)';
  ctx.lineWidth = 3;
  ctx.strokeRect(44, 78, 808, 872);

  // Scrambled Roman numerals I through XII mapped to dot-dash symbols
  // Encodes digits 1..9 and two-digit clock numerals 10, 11, 12 (matching Crimson Book's ·———— ··———)
  const entries: Array<{ roman: string; groups: string[] }> = [
    // Left column (scrambled)
    { roman: 'VII', groups: ['--...'] },
    { roman: 'III', groups: ['...--'] },
    { roman: 'XI', groups: ['.----', '.----'] },
    { roman: 'I', groups: ['.----'] },
    { roman: 'IX', groups: ['----.'] },
    { roman: 'V', groups: ['.....'] },
    // Right column (scrambled)
    { roman: 'IV', groups: ['....-'] },
    { roman: 'XII', groups: ['.----', '..---'] },
    { roman: 'II', groups: ['..---'] },
    { roman: 'VIII', groups: ['---..'] },
    { roman: 'VI', groups: ['-....'] },
    { roman: 'X', groups: ['.----', '-----'] },
  ];

  // Uniform faded dark ink across every entry (zero red highlights or color-coding)
  const inkColor = 'rgba(34, 27, 21, 0.84)';
  const faintInk = 'rgba(34, 27, 21, 0.45)';
  ctx.fillStyle = inkColor;
  ctx.strokeStyle = faintInk;
  ctx.direction = 'ltr';
  ctx.textBaseline = 'middle';

  const rowHeight = 132;
  const startY = 166;

  for (let i = 0; i < entries.length; i++) {
    const col = i < 6 ? 0 : 1;
    const row = i % 6;
    const baseX = col === 0 ? 74 : 478;
    const cy = startY + row * rowHeight;
    const item = entries[i];

    // Row separator tick
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(baseX - 8, cy + 56);
    ctx.lineTo(baseX + 344, cy + 56);
    ctx.stroke();

    // Roman numeral in aged serif font
    ctx.font = "700 32px 'Georgia', 'Times New Roman', serif";
    ctx.textAlign = 'left';
    ctx.fillStyle = inkColor;
    ctx.fillText(item.roman, baseX, cy);

    // Subtle equals/dash mark
    ctx.fillStyle = faintInk;
    ctx.fillRect(baseX + 76, cy - 1.5, 16, 3);

    // Crisp dot & dash symbols rendered purely in uniform faded dark ink
    ctx.fillStyle = inkColor;
    let cursorX = baseX + 108;
    const drawOnTwoRows = item.groups.length > 1;

    for (let gIdx = 0; gIdx < item.groups.length; gIdx++) {
      const code = item.groups[gIdx];
      const drawY = drawOnTwoRows ? (gIdx === 0 ? cy - 16 : cy + 16) : cy;
      let gx = drawOnTwoRows ? baseX + 114 : cursorX;

      for (let c = 0; c < code.length; c++) {
        if (code[c] === '.') {
          ctx.beginPath();
          ctx.arc(gx + 5, drawY, 5.2, 0, Math.PI * 2);
          ctx.fill();
          gx += 19;
        } else {
          ctx.fillRect(gx, drawY - 3.2, 24, 6.4);
          gx += 32;
        }
      }
      cursorX = gx + 12;
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  localTextures.push(tex);
  return tex;
}

function buildKitchenCounterNoteInspectMesh(
  localTextures: THREE.CanvasTexture[],
): THREE.Group {
  const g = new THREE.Group();
  const noteTex = createKitchenNoteTexture(localTextures);
  const geo = new THREE.PlaneGeometry(0.25, 0.31, 10, 12);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    pos.setZ(i, Math.sin(x * 24) * 0.0045 + Math.cos(y * 19) * 0.0038);
  }
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    map: noteTex,
    roughness: 0.9,
    metalness: 0.0,
    emissive: new THREE.Color(0x2a2115),
    emissiveMap: noteTex,
    emissiveIntensity: 0.28,
    side: THREE.DoubleSide,
  });
  g.add(new THREE.Mesh(geo, mat));
  return g;
}

function buildMorseChartInspectMesh(
  localTextures: THREE.CanvasTexture[],
): THREE.Group {
  const g = new THREE.Group();
  const notebookTex = createScrambledRomanNotebookTexture(localTextures);

  // Worn dark-leather pocket notebook backing + bound spine so it clearly reads as an old notebook
  const coverMat = new THREE.MeshStandardMaterial({
    color: 0x2a1d14,
    roughness: 0.84,
    metalness: 0.06,
  });
  const backing = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.355, 0.014), coverMat);
  backing.position.z = -0.009;
  g.add(backing);

  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.357, 0.018), coverMat);
  spine.position.set(-0.142, 0, -0.006);
  g.add(spine);

  const geo = new THREE.PlaneGeometry(0.272, 0.335, 8, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    pos.setZ(i, Math.sin(x * 13) * 0.0018 + Math.cos(y * 11) * 0.0018);
  }
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    map: notebookTex,
    roughness: 0.88,
    metalness: 0.0,
    emissive: new THREE.Color(0x282117),
    emissiveMap: notebookTex,
    emissiveIntensity: 0.26,
    side: THREE.DoubleSide,
  });
  g.add(new THREE.Mesh(geo, mat));
  return g;
}

function buildIronCrowbarInspectMesh(): THREE.Group {
  const g = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x3b3532,
    roughness: 0.45,
    metalness: 0.88,
  });
  const tipMat = new THREE.MeshStandardMaterial({
    color: 0x7c7268,
    roughness: 0.32,
    metalness: 0.94,
  });

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.0085, 0.34, 8), ironMat);
  g.add(shaft);

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.165, 0),
    new THREE.Vector3(0.012, 0.215, 0),
    new THREE.Vector3(0.048, 0.225, 0),
    new THREE.Vector3(0.068, 0.19, 0),
  ]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.0075, 8, false), ironMat));

  [-0.005, 0.005].forEach((cz) => {
    const prong = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.0055, 0.0055), tipMat);
    prong.position.set(0.072, 0.184, cz);
    prong.rotation.z = -0.82;
    g.add(prong);
  });

  const heel = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.048, 0.016), tipMat);
  heel.position.set(-0.004, -0.178, 0);
  heel.rotation.z = 0.24;
  g.add(heel);

  g.rotation.z = -0.45;
  return g;
}

function buildBrassStairwellKeyInspectMesh(): THREE.Group {
  const g = new THREE.Group();
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb88e3f,
    roughness: 0.28,
    metalness: 0.9,
  });
  const agedBrassMat = new THREE.MeshStandardMaterial({
    color: 0x6e5120,
    roughness: 0.48,
    metalness: 0.82,
  });

  // Ornate brass bow ring with inner crossbars
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.0085, 10, 28), brassMat);
  bow.position.x = -0.078;
  g.add(bow);

  const bowInner = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0045, 8, 20), agedBrassMat);
  bowInner.position.x = -0.078;
  g.add(bowInner);

  // Decorative stepped collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.012, 0.018, 16), agedBrassMat);
  collar.rotation.z = Math.PI / 2;
  collar.position.x = -0.028;
  g.add(collar);

  // Cylindrical brass shank
  const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.0072, 0.0075, 0.155, 14), brassMat);
  shank.rotation.z = Math.PI / 2;
  shank.position.x = 0.045;
  g.add(shank);

  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 10, 10), brassMat);
  tip.position.x = 0.124;
  g.add(tip);

  // Stepped wardrobe/stairwell bit teeth
  const bitBridge = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.028, 0.0075), brassMat);
  bitBridge.position.set(0.092, -0.018, 0);
  g.add(bitBridge);

  const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.018, 0.0075), agedBrassMat);
  tooth1.position.set(0.075, -0.038, 0);
  g.add(tooth1);

  const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.024, 0.0075), brassMat);
  tooth2.position.set(0.093, -0.04, 0);
  g.add(tooth2);

  const tooth3 = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.015, 0.0075), agedBrassMat);
  tooth3.position.set(0.11, -0.036, 0);
  g.add(tooth3);

  return g;
}

function buildWatchInspectWrapper(localTextures: THREE.CanvasTexture[]): THREE.Group {
  const wrapper = new THREE.Group();
  const watch = buildGoldenPocketWatchMesh(undefined, undefined, localTextures);
  watch.scale.setScalar(2.45);
  watch.rotation.set(0.68, 0.08, 0);
  wrapper.add(watch);
  return wrapper;
}

function buildEyeglassesInspectWrapper(): THREE.Group {
  const wrapper = new THREE.Group();
  const glasses = buildOldEyeglassesMesh();
  glasses.scale.setScalar(2.15);
  // Undo resting table tilt and present slightly angled toward camera
  glasses.rotation.set(0.28, -0.22, 0);
  wrapper.add(glasses);
  return wrapper;
}
