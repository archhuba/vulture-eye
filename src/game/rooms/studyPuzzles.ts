import * as THREE from 'three';
import { GRAPHICS_TIER_PROFILES } from '../core/graphicsQuality';
import type { ProceduralTexturePack } from '../textures';
import type { ResolvedGraphicsQuality } from '../types';
import {
  registerStudyProp,
  type StudyRoomGeometryResult,
} from './studyRoomBuilder';

export interface StudyPuzzlesResult {
  isOnStudyRug: (x: number, z: number) => boolean;
  isInsideStudy: (x: number, z: number) => boolean;
  hideNoteMesh: () => void;
  explodeBulb2: (options?: { quiet?: boolean; immediate?: boolean }) => void;
  isBulb2Exploded: () => boolean;
  collectArchiveLedger: () => void;
  collectScrap: (scrapId: 'study_scrap_1' | 'study_scrap_2' | 'study_scrap_3') => void;
  unlockHollowBook: () => void;
  collectHollowBook: () => void;
  pullWrongBook: (wrongBookIndex: number) => 'slid_back' | 'knocked_down' | null;
  triggerBookCollapse: (
    onBookImpact?: (x: number, y: number, z: number, intensity: number) => void,
  ) => void;
  setGraphicsQuality?: (quality: ResolvedGraphicsQuality) => void;
  update: (
    elapsed: number,
    dt: number,
    lanternOrigin?: THREE.Vector3,
    lanternDir?: THREE.Vector3,
    lanternLit?: boolean,
  ) => { bulb2FlickerLevel: number };
  dispose: () => void;
}

type ScrapPropId = 'study_scrap_1' | 'study_scrap_2' | 'study_scrap_3';

interface ScrapRecord {
  group: THREE.Group;
  proxy: THREE.Mesh;
  stdMat?: THREE.MeshStandardMaterial;
  camoShaderMat?: THREE.ShaderMaterial;
  lanternOnlyReveal: boolean;
  revealBlend: number;
  collected: boolean;
}

/**
 * Mounts and manages all Study interactive puzzles (Desk Note, Archive Ledger, 3 Torn Scraps,
 * Hollowed Crimson Book trigger, 28-book physical collapse jumpscare, Bulb 2 flicker/explosion,
 * and post-exit full zone disposal/cleanup).
 */
export function createStudyPuzzles(
  textures: ProceduralTexturePack,
  room: StudyRoomGeometryResult,
): StudyPuzzlesResult {
  const {
    studyGroup,
    deskGroup,
    lights,
    colliders,
    interactables,
    brassMat,
    dims,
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
  } = room;
  const { FLOOR_Y, MIN_X, MAX_X, MIN_Z, MAX_Z, deskX, deskZ, shelfXs } = dims;

  // --- 1. Puzzle 1: Dual-Handwriting Parchment Note lying visibly on the desk blotter ---
  const noteGroup = new THREE.Group();
  noteGroup.position.set(0.04, 0.835, -0.02);
  noteGroup.rotation.y = 0.14;

  const notePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.35),
    new THREE.MeshStandardMaterial({
      map: textures.studyNoteColor,
      roughness: 0.85,
      emissive: new THREE.Color(0x2e2315),
      emissiveMap: textures.studyNoteColor,
      emissiveIntensity: 0.22,
    }),
  );
  notePlane.rotation.x = -Math.PI / 2;
  noteGroup.add(notePlane);

  const noteProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.16, 0.48),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  noteProxy.position.y = 0.06;
  registerStudyProp(noteProxy, 'study_doctor_note');
  noteGroup.add(noteProxy);
  interactables.push(noteProxy);
  deskGroup.add(noteGroup);

  // --- 2. Vulture-marked Archive Ledger (locked & unlit until Bulb 2 explodes; glints under lantern!) ---
  const archiveLedgerGroup = new THREE.Group();
  const archiveLeatherMat = new THREE.MeshStandardMaterial({
    color: 0x1b100c,
    roughness: 0.78,
    metalness: 0.08,
  });
  const archiveSpineMat = new THREE.MeshStandardMaterial({
    map: textures.archiveLedgerSpineColor,
    emissive: new THREE.Color(0xffd278),
    emissiveMap: textures.archiveLedgerSpineEmissive,
    emissiveIntensity: 0, // Completely unlit until Bulb 2 explodes & lantern shines on it
    roughness: 0.64,
    metalness: 0.22,
  });
  const archiveBody = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.34, 0.28), archiveLeatherMat);
  archiveLedgerGroup.add(archiveBody);
  const archiveSpineFace = new THREE.Mesh(new THREE.PlaneGeometry(0.086, 0.336), archiveSpineMat);
  archiveSpineFace.position.z = 0.1415;
  archiveLedgerGroup.add(archiveSpineFace);

  const archiveLedgerProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.38, 0.38),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  archiveLedgerProxy.position.z = 0.12;
  registerStudyProp(archiveLedgerProxy, 'study_archive_ledger', true);
  archiveLedgerGroup.add(archiveLedgerProxy);
  interactables.push(archiveLedgerProxy);
  archiveLedgerGroup.position.copy(archiveLedgerMount.position);
  archiveLedgerMount.parent.add(archiveLedgerGroup);

  // --- 3. Hollowed-out Crimson Book (Bookshelf 3, Shelf 2, Book 7) — locked until jigsaw solved! ---
  const hollowBookGroup = new THREE.Group();
  const hollowCrimsonMat = new THREE.MeshStandardMaterial({
    color: 0x5c1118,
    roughness: 0.68,
    metalness: 0.12,
  });
  const hollowBody = new THREE.Mesh(new THREE.BoxGeometry(0.084, 0.32, 0.27), hollowCrimsonMat);
  hollowBookGroup.add(hollowBody);
  // Subtle antique brass spine bands distinguishing the crimson volume
  [-0.095, -0.032, 0.032, 0.095].forEach((by) => {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.011, 0.012), brassMat);
    band.position.set(0, by, 0.136);
    hollowBookGroup.add(band);
  });
  const hollowBookProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.095, 0.34, 0.26),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hollowBookProxy.position.z = 0.08;
  registerStudyProp(hollowBookProxy, 'study_hollow_book', true);
  hollowBookGroup.add(hollowBookProxy);
  interactables.push(hollowBookProxy);
  hollowBookGroup.position.copy(hollowBookMount.position);
  hollowBookMount.parent.add(hollowBookGroup);

  // Per-book wrong-book reaction state (pre-allocated — zero per-frame GC)
  interface DecoyBookAnimState {
    mode: 'idle' | 'jolt_slam' | 'falling' | 'settled';
    timer: number;
    cooldown: number;
    bounces: number;
    vx: number;
    vy: number;
    vz: number;
    rx: number;
    ry: number;
    rz: number;
  }
  const decoyStates: DecoyBookAnimState[] = decoyBooks.map(() => ({
    mode: 'idle',
    timer: 0,
    cooldown: 0,
    bounces: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    rx: 0,
    ry: 0,
    rz: 0,
  }));
  let activeDecoyCount = 0;

  // --- 4. Three Cleverly Hidden Torn Ledger Scraps (zero prompt overlaps) ---
  //   - study_scrap_1 ("قفسه ۳"): Hidden in shadow between two leaning books on Bookshelf 1's lowest shelf
  //   - study_scrap_2 ("طبقه ۲"): Camouflaged in dark shadow on SE Side Table — ONLY visible & interactable when lit by lantern!
  //   - study_scrap_3 ("کتاب ۷"): Tucked deep beneath the walnut desk knee-well & curled rug corner (crouch/look low!)
  const scrapRecords = {} as Record<ScrapPropId, ScrapRecord>;

  const buildJaggedScrapGeometry = (): THREE.ShapeGeometry => {
    const scrapShape = new THREE.Shape();
    scrapShape.moveTo(-0.072, -0.062);
    scrapShape.lineTo(-0.014, -0.068);
    scrapShape.lineTo(0.03, -0.054);
    scrapShape.lineTo(0.078, -0.064);
    scrapShape.lineTo(0.07, 0.012);
    scrapShape.lineTo(0.082, 0.058);
    scrapShape.lineTo(0.014, 0.07);
    scrapShape.lineTo(-0.04, 0.056);
    scrapShape.lineTo(-0.078, 0.064);
    scrapShape.lineTo(-0.064, 0.004);
    scrapShape.closePath();

    const geo = new THREE.ShapeGeometry(scrapShape, 1);
    const posAttr = geo.attributes.position;
    const uvs = new Float32Array(posAttr.count * 2);
    for (let i = 0; i < posAttr.count; i++) {
      const px = posAttr.getX(i);
      const py = posAttr.getY(i);
      uvs[i * 2] = THREE.MathUtils.clamp((px + 0.085) / 0.17, 0, 1);
      uvs[i * 2 + 1] = THREE.MathUtils.clamp((py + 0.075) / 0.15, 0, 1);
      posAttr.setZ(i, Math.sin(px * 26) * 0.0038 + Math.cos(py * 28) * 0.0038);
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    return geo;
  };

  // Helper for Scrap 1 & Scrap 3 (standard physically shaded dark-shadow paper)
  const createShadowScrap = (
    propId: 'study_scrap_1' | 'study_scrap_3',
    x: number,
    y: number,
    z: number,
    rotX: number,
    rotY: number,
    rotZ: number,
    proxyOffset: [number, number, number],
    proxySize: [number, number, number],
  ) => {
    const sg = new THREE.Group();
    sg.position.set(x, y, z);

    const paperHolder = new THREE.Group();
    paperHolder.rotation.set(rotX, rotY, rotZ);

    const mat = new THREE.MeshStandardMaterial({
      map: textures.tornScrapColor,
      color: 0xb7a685,
      roughness: 0.92,
      metalness: 0.0,
      emissive: new THREE.Color(0x3a2c18),
      emissiveMap: textures.tornScrapColor,
      emissiveIntensity: 0.0, // Truly dark in shadow until lantern hits it!
      side: THREE.DoubleSide,
    });
    const paper = new THREE.Mesh(buildJaggedScrapGeometry(), mat);
    paperHolder.add(paper);
    sg.add(paperHolder);

    const proxy = new THREE.Mesh(
      new THREE.BoxGeometry(proxySize[0], proxySize[1], proxySize[2]),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    proxy.position.set(proxyOffset[0], proxyOffset[1], proxyOffset[2]);
    registerStudyProp(proxy, propId, true);
    sg.add(proxy);
    interactables.push(proxy);
    studyGroup.add(sg);

    scrapRecords[propId] = {
      group: sg,
      proxy,
      stdMat: mat,
      lanternOnlyReveal: false,
      revealBlend: 0,
      collected: false,
    };
  };

  // Scrap 1 ("قفسه ۳"): Tucked in deep shadow between two leaning books on Bookshelf 1, Shelf 1 (lowest dark shelf)
  createShadowScrap(
    'study_scrap_1',
    scrap1ShelfAnchor.x,
    scrap1ShelfAnchor.y,
    scrap1ShelfAnchor.z,
    0.16,
    -0.22,
    0.42,
    [0, 0, 0.11],
    [0.24, 0.24, 0.24],
  );

  // Scrap 2 ("طبقه ۲"): Plain sight on dark walnut SE Side Table, camouflaged into deep shadow via custom shader!
  {
    const sg = new THREE.Group();
    sg.position.set(-2.22, FLOOR_Y + 0.749, -7.1);

    const paperHolder = new THREE.Group();
    paperHolder.rotation.set(-Math.PI / 2, 0.36, 0);

    const camoMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uMap: { value: textures.tornScrapColor },
        uReveal: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform float uReveal;
        varying vec2 vUv;
        void main() {
          vec3 paperCol = texture2D(uMap, vUv).rgb;
          // Deep dark walnut shadow camouflage when uReveal == 0
          vec3 darkWoodShadow = vec3(0.032, 0.022, 0.015);
          // Warm amber-lit parchment reveal under direct lantern beam
          vec3 litPaper = paperCol * vec3(0.95, 0.84, 0.68);
          vec3 finalCol = mix(darkWoodShadow, litPaper, smoothstep(0.0, 1.0, uReveal));
          float alpha = mix(0.04, 0.98, smoothstep(0.05, 0.9, uReveal));
          gl_FragColor = vec4(finalCol, alpha);
        }
      `,
    });

    const paper = new THREE.Mesh(buildJaggedScrapGeometry(), camoMat);
    paperHolder.add(paper);
    sg.add(paperHolder);

    const proxy = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.18, 0.26),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    proxy.position.set(0, 0.05, 0);
    registerStudyProp(proxy, 'study_scrap_2', true);
    sg.add(proxy);
    interactables.push(proxy);
    studyGroup.add(sg);

    scrapRecords.study_scrap_2 = {
      group: sg,
      proxy,
      camoShaderMat: camoMat,
      lanternOnlyReveal: true,
      revealBlend: 0,
      collected: false,
    };
  }

  // Scrap 3 ("کتاب ۷"): Tucked deep beneath the dark knee-well of the walnut desk & curled corner of Persian rug
  createShadowScrap(
    'study_scrap_3',
    deskX + 0.24,
    FLOOR_Y + 0.026,
    deskZ - 0.22,
    -Math.PI / 2,
    0.72,
    0.06,
    [0, 0.06, -0.04],
    [0.28, 0.18, 0.28],
  );

  // --- 5. Collapse Dust Cloud Particles (pre-allocated for 28-book collapse jumpscare) ---
  const collapseDustCount = 120;
  const dustPos = new Float32Array(collapseDustCount * 3);
  const dustVelX = new Float32Array(collapseDustCount);
  const dustVelY = new Float32Array(collapseDustCount);
  const dustVelZ = new Float32Array(collapseDustCount);
  const collapseDustGeo = new THREE.BufferGeometry();
  collapseDustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const collapseDustMat = new THREE.PointsMaterial({
    map: textures.dustSpriteTexture,
    color: 0xcab89a,
    size: 0.48,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const collapseDustPoints = new THREE.Points(collapseDustGeo, collapseDustMat);
  collapseDustPoints.visible = false;
  collapseDustPoints.frustumCulled = false;
  studyGroup.add(collapseDustPoints);

  // --- Bulb 2 Faulty Flicker, Vulture Glint & Book Collapse State ---
  let bulb2Exploded = false;
  let explosionTimer = 0;
  let explosionActive = false;
  let quietFadeActive = false;
  let quietFadeTimer = 0;
  let quietStartLightIntensity = 3.2;
  let quietStartEmissiveIntensity = 1.1;
  let quietStartHaloOpacity = 0.42;
  let archiveLedgerCollected = false;
  let hollowBookCollected = false;
  let collapseTriggered = false;
  let collapseActive = false;
  let collapseTimer = 0;
  let collapseImpactCb:
    | ((x: number, y: number, z: number, intensity: number) => void)
    | undefined;
  let impactSoundsFired = 0;
  let studyDisposed = false;
  let volumetricEnabled = true;
  let collapseDustEnabled = true;
  let activeCollapseDustCount = collapseDustCount;
  let activeSparkCount = sparkCount;

  const setGraphicsQuality = (quality: ResolvedGraphicsQuality) => {
    if (studyDisposed) return;
    const profile = GRAPHICS_TIER_PROFILES[quality];
    volumetricEnabled = profile.volumetricEnabled;
    collapseDustEnabled = profile.dustEnabled;
    activeCollapseDustCount = profile.dustEnabled
      ? Math.max(1, Math.round(collapseDustCount * profile.dustDensity))
      : 0;
    collapseDustGeo.setDrawRange(0, activeCollapseDustCount);
    if (!collapseDustEnabled) {
      collapseDustPoints.visible = false;
    }

    activeSparkCount =
      quality === 'potato'
        ? 0
        : quality === 'low'
          ? Math.max(1, Math.round(sparkCount * 0.45))
          : quality === 'medium_low'
            ? Math.max(1, Math.round(sparkCount * 0.75))
            : sparkCount;
    sparkGeo.setDrawRange(0, activeSparkCount);
    if (activeSparkCount === 0) {
      sparkPoints.visible = false;
    }

    bulb1.halo.visible = volumetricEnabled;
    bulb2.halo.visible = volumetricEnabled && (!bulb2Exploded || (explosionActive && explosionTimer < 0.16));
  };

  const _archiveWorldPos = new THREE.Vector3();
  const _toArchive = new THREE.Vector3();
  const _tmpBookPos = new THREE.Vector3();
  const _tmpBookQuat = new THREE.Quaternion();

  const explodeBulb2 = (options?: { quiet?: boolean; immediate?: boolean }) => {
    if (bulb2Exploded) return;
    const quiet = Boolean(options?.quiet);
    const immediate = Boolean(options?.immediate);
    bulb2Exploded = true;
    explosionActive = !quiet;
    explosionTimer = 0;

    // Unlock Vulture-marked Archive Ledger & standard hidden scraps (Scrap 1 & Scrap 3) once Bulb 2 fails.
    // Note: Scrap 2 stays locked/camouflaged until the player shines the lantern beam directly onto it!
    if (!archiveLedgerCollected) {
      archiveLedgerProxy.userData.lockedByPuzzle = false;
      archiveLedgerProxy.layers.enable(1);
    }
    (['study_scrap_1', 'study_scrap_3'] as ScrapPropId[]).forEach((sid) => {
      const rec = scrapRecords[sid];
      if (!rec.collected) {
        rec.proxy.userData.lockedByPuzzle = false;
        rec.proxy.layers.enable(1);
      }
    });

    if (quiet) {
      sparkPoints.visible = false;
      if (immediate) {
        quietFadeActive = false;
        bulb2.glassBulb.visible = false;
        bulb2.filament.visible = false;
        brokenCollar.visible = true;
        floorShardsGroup.visible = true;
        bulb2.light.intensity = 0;
        bulb2.glassMat.emissiveIntensity = 0;
        bulb2.haloMat.opacity = 0;
        bulb2.halo.visible = false;
      } else {
        // Heart Condition Mode: gently dim and burn out Bulb 2 without shattering glass, sparks, or arc flash
        quietFadeActive = true;
        quietFadeTimer = 0;
        quietStartLightIntensity = Math.max(0.8, bulb2.light.intensity);
        quietStartEmissiveIntensity = Math.max(0.35, bulb2.glassMat.emissiveIntensity);
        quietStartHaloOpacity = Math.max(0.15, bulb2.haloMat.opacity);
      }
      return;
    }

    // Shatter the bulb envelope & reveal jagged collar stubs + floor glass scatter
    bulb2.glassBulb.visible = false;
    bulb2.filament.visible = false;
    brokenCollar.visible = true;
    floorShardsGroup.visible = true;

    // Initialize outward/downward spark & shard burst velocities
    if (activeSparkCount > 0) {
      const posAttr = sparkGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < activeSparkCount; i++) {
        const a = (i / activeSparkCount) * Math.PI * 2 + (i % 5) * 0.21;
        const horizSpeed = 0.75 + ((i * 29) % 100) * 0.022;
        sparkVelX[i] = Math.cos(a) * horizSpeed;
        sparkVelY[i] = 0.35 + ((i * 53) % 100) * 0.018 - 0.9;
        sparkVelZ[i] = Math.sin(a) * horizSpeed;
        posAttr.setXYZ(i, bulb2Pos.x, bulb2Pos.y, bulb2Pos.z);
      }
      posAttr.needsUpdate = true;
      sparkPoints.visible = true;
      sparkMat.opacity = 1.0;
    } else {
      sparkPoints.visible = false;
    }

    // Blinding brief white-amber electrical arc flash
    bulb2.light.color.setHex(0xfff1d6);
    bulb2.light.intensity = 22.0;
    bulb2.halo.visible = volumetricEnabled;
    if (volumetricEnabled) {
      bulb2.haloMat.color.setHex(0xffffff);
      bulb2.haloMat.opacity = 0.95;
      bulb2.halo.scale.set(1.85, 1.85, 1);
    }
  };

  const hideNoteMesh = () => {
    noteGroup.visible = false;
    noteProxy.userData.disabledByPickup = true;
    noteProxy.layers.disableAll();
  };

  const collectArchiveLedger = () => {
    if (archiveLedgerCollected) return;
    archiveLedgerCollected = true;
    archiveLedgerGroup.visible = false;
    archiveLedgerProxy.userData.disabledByPickup = true;
    archiveLedgerProxy.layers.disableAll();
    archiveSpineMat.emissiveIntensity = 0;
  };

  const collectScrap = (scrapId: ScrapPropId) => {
    const rec = scrapRecords[scrapId];
    if (!rec || rec.collected) return;
    rec.collected = true;
    rec.group.visible = false;
    rec.proxy.userData.disabledByPickup = true;
    rec.proxy.layers.disableAll();
  };

  const unlockHollowBook = () => {
    if (hollowBookCollected) return;
    hollowBookProxy.userData.lockedByPuzzle = false;
    hollowBookProxy.layers.enable(1);
    // Keep Book 7 flush with its neighbors so players genuinely rely on shelf/tier/book coordinates
    hollowBookGroup.position.z = 0.045;

    // Simultaneously unlock all interactive decoy shelf volumes across all 4 bookshelves
    for (let i = 0; i < decoyBooks.length; i++) {
      const decoy = decoyBooks[i];
      const st = decoyStates[i];
      if (!st || st.mode === 'falling' || st.mode === 'settled') continue;
      if (!decoy.proxy.userData.disabledByPickup) {
        decoy.proxy.userData.lockedByPuzzle = false;
        decoy.proxy.layers.enable(1);
      }
    }
  };

  const collectHollowBook = () => {
    if (hollowBookCollected) return;
    hollowBookCollected = true;
    hollowBookGroup.visible = false;
    hollowBookProxy.userData.disabledByPickup = true;
    hollowBookProxy.layers.disableAll();

    // Disable remaining decoy shelf volume prompts once the true hollowed book is taken
    for (let i = 0; i < decoyBooks.length; i++) {
      const proxy = decoyBooks[i].proxy;
      proxy.userData.disabledByPickup = true;
      proxy.layers.disableAll();
    }
  };

  const pullWrongBook = (wrongBookIndex: number): 'slid_back' | 'knocked_down' | null => {
    if (hollowBookCollected || studyDisposed) return null;
    const decoy = decoyBooks[wrongBookIndex];
    const st = decoyStates[wrongBookIndex];
    if (!decoy || !st) return null;
    if (st.mode !== 'idle' || st.cooldown > 0) return null;

    if (decoy.knockToFloor) {
      // Permanently disable shelf proxy and topple this volume onto the library floor
      decoy.proxy.userData.disabledByPickup = true;
      decoy.proxy.layers.disableAll();

      studyGroup.updateMatrixWorld(true);
      decoy.mesh.getWorldPosition(_tmpBookPos);
      decoy.mesh.getWorldQuaternion(_tmpBookQuat);
      decoy.parentGroup.remove(decoy.mesh);
      studyGroup.add(decoy.mesh);
      decoy.mesh.position.copy(_tmpBookPos);
      decoy.mesh.quaternion.copy(_tmpBookQuat);

      st.mode = 'falling';
      st.timer = 0;
      st.bounces = 0;
      st.vx = ((wrongBookIndex % 5) - 2) * 0.24;
      st.vy = 0.34 + (wrongBookIndex % 3) * 0.09;
      st.vz = 1.12 + (wrongBookIndex % 4) * 0.14;
      st.rx = 3.8 + (wrongBookIndex % 4) * 1.1;
      st.ry = (wrongBookIndex % 2 === 0 ? 1 : -1) * (2.1 + (wrongBookIndex % 3) * 0.8);
      st.rz = (wrongBookIndex % 3 === 0 ? -1 : 1) * (2.6 + (wrongBookIndex % 4) * 0.9);
      activeDecoyCount++;
      return 'knocked_down';
    }

    // Otherwise jolt outward off the shelf and slam firmly back into its slot
    st.mode = 'jolt_slam';
    st.timer = 0;
    st.cooldown = 0.82;
    decoy.proxy.userData.lockedByPuzzle = true;
    decoy.proxy.layers.disableAll();
    activeDecoyCount++;
    return 'slid_back';
  };

  const triggerBookCollapse = (
    onBookImpact?: (x: number, y: number, z: number, intensity: number) => void,
  ) => {
    if (collapseTriggered) return;
    collapseTriggered = true;
    collapseActive = true;
    collapseTimer = 0;
    impactSoundsFired = 0;
    collapseImpactCb = onBookImpact;

    studyGroup.updateMatrixWorld(true);

    // Reparent all 28 upper-shelf books directly into studyGroup and assign outward avalanche velocities
    for (let i = 0; i < tumblingBooks.length; i++) {
      const tb = tumblingBooks[i];
      tb.mesh.getWorldPosition(_tmpBookPos);
      tb.mesh.getWorldQuaternion(_tmpBookQuat);
      tb.parentGroup.remove(tb.mesh);
      studyGroup.add(tb.mesh);
      tb.mesh.position.copy(_tmpBookPos);
      tb.mesh.quaternion.copy(_tmpBookQuat);

      tb.delay = (i % 7) * 0.055 + Math.floor(i / 7) * 0.04;
      tb.launched = false;
      tb.settled = false;
      tb.bounces = 0;
      const spreadSeed = ((i * 73 + 19) % 100) / 100;
      tb.vx = (spreadSeed - 0.5) * 1.9;
      tb.vy = 0.25 + ((i * 41) % 100) * 0.011;
      tb.vz = 1.45 + ((i * 29) % 100) * 0.018;
      tb.rx = 3.2 + (i % 5) * 1.3;
      tb.ry = (i % 2 === 0 ? 1 : -1) * (1.8 + (i % 4) * 0.9);
      tb.rz = (i % 3 === 0 ? -1 : 1) * (2.4 + (i % 5) * 1.1);
    }

    // Spawn billowing shelf + floor-impact dust particle cloud across the bookshelf corridor
    if (collapseDustEnabled && activeCollapseDustCount > 0) {
      const dAttr = collapseDustGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < activeCollapseDustCount; i++) {
        const shelfIdx = i % 4;
        const baseX = shelfXs[shelfIdx] + (((i * 37) % 100) / 100 - 0.5) * 1.6;
        const fromTop = i < Math.round(activeCollapseDustCount * 0.6);
        const startY = fromTop
          ? FLOOR_Y + 2.35 + ((i * 23) % 100) * 0.006
          : FLOOR_Y + 0.14 + ((i * 19) % 100) * 0.004;
        const startZ = fromTop
          ? MIN_Z + 0.72 + ((i * 43) % 100) * 0.005
          : MIN_Z + 1.15 + ((i * 59) % 100) * 0.018;
        dAttr.setXYZ(i, baseX, startY, startZ);
        dustVelX[i] = (((i * 61) % 100) / 100 - 0.5) * 0.9;
        dustVelY[i] = fromTop ? -0.35 - ((i * 17) % 100) * 0.004 : 0.45 + ((i * 31) % 100) * 0.006;
        dustVelZ[i] = 0.65 + ((i * 47) % 100) * 0.011;
      }
      dAttr.needsUpdate = true;
      collapseDustPoints.visible = true;
      collapseDustMat.opacity = 0.42;
    } else {
      collapseDustPoints.visible = false;
    }
  };

  const isOnStudyRug = (x: number, z: number): boolean => {
    return !studyDisposed && studyGroup.visible && x >= -8.0 && x <= -2.5 && z >= -11.4 && z <= -7.2;
  };

  const isInsideStudy = (x: number, z: number): boolean => {
    return !studyDisposed && x < -1.25 && z <= -6.1 && z >= -12.9;
  };

  const update = (
    elapsed: number,
    dt: number,
    lanternOrigin?: THREE.Vector3,
    lanternDir?: THREE.Vector3,
    lanternLit = false,
  ): { bulb2FlickerLevel: number } => {
    if (studyDisposed) return { bulb2FlickerLevel: 0 };

    // Bulb 1 (Desk): Steady, warm dim tungsten glow with tiny realistic AC filament warmth
    const steadyPulse = 0.97 + Math.sin(elapsed * 3.1) * 0.03;
    bulb1.light.intensity = 4.2 * steadyPulse;
    bulb1.glassMat.emissiveIntensity = 1.25 * steadyPulse;
    if (volumetricEnabled) {
      bulb1.haloMat.opacity = 0.48 * steadyPulse;
    }

    // Lantern-reactive engraved Vulture emblem glint on Archive Ledger spine (ONLY after Bulb 2 explodes!)
    if (bulb2Exploded && !archiveLedgerCollected) {
      let targetGlint = 0;
      if (lanternLit && lanternOrigin && lanternDir) {
        archiveLedgerGroup.getWorldPosition(_archiveWorldPos);
        _toArchive.subVectors(_archiveWorldPos, lanternOrigin);
        const dist = _toArchive.length();
        if (dist < 5.4 && dist > 0.05) {
          const align = _toArchive.divideScalar(dist).dot(lanternDir);
          if (align > 0.72) {
            const coneFade = THREE.MathUtils.smoothstep(align, 0.72, 0.96);
            const distFade = 1 - THREE.MathUtils.smoothstep(dist, 1.8, 5.4);
            const shimmer = 0.88 + Math.sin(elapsed * 5.2) * 0.12;
            targetGlint = 0.85 * coneFade * distFade * shimmer;
          }
        }
      }
      archiveSpineMat.emissiveIntensity = THREE.MathUtils.damp(
        archiveSpineMat.emissiveIntensity,
        targetGlint,
        10,
        dt,
      );
    } else {
      archiveSpineMat.emissiveIntensity = 0;
    }

    // Dynamic lantern reveal & shadow glint for all 3 hidden torn scraps once Bulb 2 explodes
    if (bulb2Exploded) {
      (['study_scrap_1', 'study_scrap_2', 'study_scrap_3'] as ScrapPropId[]).forEach((sid) => {
        const rec = scrapRecords[sid];
        if (rec.collected) return;

        let beamHit = 0;
        if (lanternLit && lanternOrigin && lanternDir) {
          rec.group.getWorldPosition(_archiveWorldPos);
          _toArchive.subVectors(_archiveWorldPos, lanternOrigin);
          const dist = _toArchive.length();
          const maxDist = rec.lanternOnlyReveal ? 3.8 : 3.4;
          if (dist < maxDist && dist > 0.05) {
            const align = _toArchive.divideScalar(dist).dot(lanternDir);
            const minAlign = rec.lanternOnlyReveal ? 0.78 : 0.76;
            if (align > minAlign) {
              const cone = THREE.MathUtils.smoothstep(align, minAlign, 0.95);
              const distFade = 1 - THREE.MathUtils.smoothstep(dist, 1.6, maxDist);
              beamHit = cone * distFade;
            }
          }
        }

        if (rec.lanternOnlyReveal && rec.camoShaderMat) {
          // Scrap 2: Shadow-camouflaged on side table — ONLY materializes & becomes interactable under direct lantern beam!
          rec.revealBlend = THREE.MathUtils.damp(rec.revealBlend, beamHit, 10, dt);
          rec.camoShaderMat.uniforms.uReveal.value = rec.revealBlend;
          const shouldBeInteractable = rec.revealBlend > 0.34;
          const currentlyLocked = Boolean(rec.proxy.userData.lockedByPuzzle);
          if (shouldBeInteractable && currentlyLocked) {
            rec.proxy.userData.lockedByPuzzle = false;
            rec.proxy.layers.enable(1);
          } else if (!shouldBeInteractable && !currentlyLocked) {
            rec.proxy.userData.lockedByPuzzle = true;
            rec.proxy.layers.disableAll();
          }
        } else if (rec.stdMat) {
          // Scrap 1 (between leaning books) & Scrap 3 (under desk/rug corner): stays dark in shadow, glints softly under lantern
          const targetEmissive = beamHit * 0.42;
          rec.stdMat.emissiveIntensity = THREE.MathUtils.damp(
            rec.stdMat.emissiveIntensity,
            targetEmissive,
            10,
            dt,
          );
        }
      });
    }

    // Wrong-book shelf jolt/slam & floor-drop physics animation (zero per-frame allocations)
    if (activeDecoyCount > 0) {
      let remainingActive = 0;
      for (let i = 0; i < decoyStates.length; i++) {
        const st = decoyStates[i];
        const decoy = decoyBooks[i];
        if (!decoy) continue;

        if (st.cooldown > 0) {
          st.cooldown = Math.max(0, st.cooldown - dt);
          if (st.cooldown === 0 && st.mode === 'idle' && !hollowBookCollected) {
            if (!decoy.proxy.userData.disabledByPickup) {
              decoy.proxy.userData.lockedByPuzzle = false;
              decoy.proxy.layers.enable(1);
            }
          } else if (st.cooldown > 0) {
            remainingActive++;
          }
        }

        if (st.mode === 'jolt_slam') {
          remainingActive++;
          st.timer += dt;
          if (st.timer < 0.15) {
            // Fast outward jolt
            const t = st.timer / 0.15;
            const easeOut = 1 - (1 - t) * (1 - t);
            decoy.mesh.position.z = decoy.baseZ + easeOut * 0.125;
            decoy.mesh.rotation.y = Math.sin(t * Math.PI) * 0.065;
          } else if (st.timer < 0.23) {
            // Brief sinister shudder at peak pull
            decoy.mesh.position.z = decoy.baseZ + 0.125 + Math.sin(st.timer * 78) * 0.009;
            decoy.mesh.rotation.y = Math.cos(st.timer * 64) * 0.04;
          } else if (st.timer < 0.36) {
            // Forceful slam back into shelf recess
            const t = (st.timer - 0.23) / 0.13;
            const easeIn = t * t * t;
            decoy.mesh.position.z = decoy.baseZ + 0.125 * (1 - easeIn) - 0.012 * easeIn;
            decoy.mesh.rotation.y *= 0.7;
          } else if (st.timer < 0.46) {
            // Short damped settle back to rest
            const t = (st.timer - 0.36) / 0.1;
            decoy.mesh.position.z = decoy.baseZ - 0.012 * (1 - t);
            decoy.mesh.rotation.y = 0;
          } else {
            decoy.mesh.position.z = decoy.baseZ;
            decoy.mesh.rotation.y = 0;
            st.mode = 'idle';
          }
        } else if (st.mode === 'falling') {
          remainingActive++;
          st.vy -= 9.8 * dt;
          decoy.mesh.position.x += st.vx * dt;
          decoy.mesh.position.y += st.vy * dt;
          decoy.mesh.position.z += st.vz * dt;

          if (decoy.mesh.position.x < MIN_X + 0.25) {
            decoy.mesh.position.x = MIN_X + 0.25;
            st.vx = Math.abs(st.vx) * 0.4;
          } else if (decoy.mesh.position.x > MAX_X - 0.35) {
            decoy.mesh.position.x = MAX_X - 0.35;
            st.vx = -Math.abs(st.vx) * 0.4;
          }
          if (decoy.mesh.position.z > MAX_Z - 0.4) {
            decoy.mesh.position.z = MAX_Z - 0.4;
            st.vz = -Math.abs(st.vz) * 0.35;
          }

          decoy.mesh.rotation.x += st.rx * dt;
          decoy.mesh.rotation.y += st.ry * dt;
          decoy.mesh.rotation.z += st.rz * dt;

          const floorLimit = FLOOR_Y + decoy.halfThick + 0.008;
          if (decoy.mesh.position.y <= floorLimit) {
            const impactSpeed = Math.abs(st.vy);
            decoy.mesh.position.y = floorLimit;
            st.bounces++;
            if (st.bounces >= 2 || impactSpeed < 0.75) {
              st.mode = 'settled';
              decoy.mesh.rotation.x = Math.PI * 0.5;
              decoy.mesh.rotation.z = (i * 1.37) % (Math.PI * 2);
              st.vx = 0;
              st.vy = 0;
              st.vz = 0;
            } else {
              st.vy = impactSpeed * 0.26;
              st.vx *= 0.5;
              st.vz *= 0.5;
              st.rx *= 0.42;
              st.ry *= 0.42;
              st.rz *= 0.42;
            }
          }
        }
      }
      activeDecoyCount = remainingActive;
    }

    // Physical 28-Book Collapse Rigid-Body Tumble & Dust Cloud Simulation
    if (collapseActive) {
      collapseTimer += dt;
      let anyMoving = false;
      for (let i = 0; i < tumblingBooks.length; i++) {
        const tb = tumblingBooks[i];
        if (tb.settled) continue;
        anyMoving = true;
        if (collapseTimer < tb.delay) continue;
        tb.launched = true;

        tb.vy -= 9.8 * dt;
        tb.mesh.position.x += tb.vx * dt;
        tb.mesh.position.y += tb.vy * dt;
        tb.mesh.position.z += tb.vz * dt;

        // Keep fallen books safely inside Study room bounds
        if (tb.mesh.position.x < MIN_X + 0.25) {
          tb.mesh.position.x = MIN_X + 0.25;
          tb.vx = Math.abs(tb.vx) * 0.4;
        } else if (tb.mesh.position.x > MAX_X - 0.35) {
          tb.mesh.position.x = MAX_X - 0.35;
          tb.vx = -Math.abs(tb.vx) * 0.4;
        }
        if (tb.mesh.position.z > MAX_Z - 0.4) {
          tb.mesh.position.z = MAX_Z - 0.4;
          tb.vz = -Math.abs(tb.vz) * 0.35;
        }

        tb.mesh.rotation.x += tb.rx * dt;
        tb.mesh.rotation.y += tb.ry * dt;
        tb.mesh.rotation.z += tb.rz * dt;

        const floorLimit = FLOOR_Y + tb.halfThick + 0.008;
        if (tb.mesh.position.y <= floorLimit) {
          const impactSpeed = Math.abs(tb.vy);
          tb.mesh.position.y = floorLimit;
          if (impactSpeed > 1.25 && impactSoundsFired < 18) {
            impactSoundsFired++;
            collapseImpactCb?.(
              tb.mesh.position.x,
              FLOOR_Y + 0.05,
              tb.mesh.position.z,
              Math.min(1, impactSpeed / 5.5),
            );
          }

          tb.bounces++;
          if (tb.bounces >= 3 || impactSpeed < 0.7) {
            // Settle flat on floor with realistic scattered yaw
            tb.settled = true;
            tb.mesh.rotation.x = Math.PI * 0.5;
            tb.mesh.rotation.z = (i * 1.13) % (Math.PI * 2);
            tb.vx = 0;
            tb.vy = 0;
            tb.vz = 0;
          } else {
            tb.vy = impactSpeed * 0.24;
            tb.vx *= 0.52;
            tb.vz *= 0.52;
            tb.rx *= 0.42;
            tb.ry *= 0.42;
            tb.rz *= 0.42;
          }
        }
      }

      // Animate billowing dust cloud rising and gently drifting
      if (collapseDustPoints.visible && activeCollapseDustCount > 0) {
        const dAttr = collapseDustGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < activeCollapseDustCount; i++) {
          dustVelX[i] *= 1 - Math.min(0.9, dt * 1.15);
          dustVelZ[i] *= 1 - Math.min(0.9, dt * 1.15);
          dustVelY[i] = THREE.MathUtils.damp(dustVelY[i], 0.06, 2.2, dt);

          const nx = dAttr.getX(i) + dustVelX[i] * dt;
          const ny = Math.max(FLOOR_Y + 0.06, dAttr.getY(i) + dustVelY[i] * dt);
          const nz = dAttr.getZ(i) + dustVelZ[i] * dt;
          dAttr.setXYZ(i, nx, ny, nz);
        }
        dAttr.needsUpdate = true;

        const fadeIn = Math.min(1, collapseTimer / 0.35);
        const fadeOut = Math.max(0, 1 - Math.max(0, collapseTimer - 1.2) / 4.4);
        collapseDustMat.opacity = 0.44 * fadeIn * fadeOut;
        if (collapseTimer >= 5.65) {
          collapseDustPoints.visible = false;
        }
      }

      if (!anyMoving && !collapseDustPoints.visible) {
        collapseActive = false;
      }
    }

    // Bulb 2 (Bookshelves): Either exploding/dead OR faulty flickering
    if (!bulb2Exploded) {
      // Layered irregular voltage sputter pattern with brief ominous dropouts
      const slowCycle = Math.sin(elapsed * 1.35) * Math.sin(elapsed * 2.9);
      const fastJitter = Math.sin(elapsed * 31.7) * Math.cos(elapsed * 47.3);
      let level = 0.84 + fastJitter * 0.16;

      if (slowCycle > 0.62) {
        // Periodic sputtering voltage drop
        level = fastJitter > 0.25 ? 1.12 : 0.06;
      } else if (slowCycle < -0.78) {
        // Brief half-second near-blackout sputter
        level = fastJitter > 0.55 ? 0.55 : 0.03;
      }

      bulb2.light.intensity = 3.8 * level;
      bulb2.glassMat.emissiveIntensity = 1.3 * level;
      if (volumetricEnabled) {
        bulb2.haloMat.opacity = 0.5 * level;
      }
      bulb2.filamentMat.color.setRGB(
        Math.min(1, 0.35 + level * 0.65),
        Math.min(1, 0.2 + level * 0.62),
        Math.min(1, 0.08 + level * 0.4),
      );
      return { bulb2FlickerLevel: level };
    }

    // Explosion arc flash decay + gravity-driven spark/shard shower -> permanent darkness
    if (explosionActive) {
      explosionTimer += dt;

      if (explosionTimer < 0.16) {
        // Intense white-amber arc flash
        const flashT = 1 - explosionTimer / 0.16;
        bulb2.light.intensity = 22.0 * flashT * flashT;
        if (volumetricEnabled) {
          bulb2.haloMat.opacity = 0.95 * flashT;
          bulb2.halo.scale.setScalar(1.85 * (0.6 + 0.4 * flashT));
        }
      } else {
        bulb2.light.intensity = 0;
        bulb2.halo.visible = false;
      }

      // Animate falling sparks & glass glints with gravity and floor bounce
      if (sparkPoints.visible && activeSparkCount > 0) {
        const posAttr = sparkGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < activeSparkCount; i++) {
          sparkVelY[i] -= 7.8 * dt;
          const px = posAttr.getX(i) + sparkVelX[i] * dt;
          let py = posAttr.getY(i) + sparkVelY[i] * dt;
          const pz = posAttr.getZ(i) + sparkVelZ[i] * dt;
          if (py < FLOOR_Y + 0.03) {
            py = FLOOR_Y + 0.03;
            sparkVelY[i] = Math.abs(sparkVelY[i]) * 0.28;
            sparkVelX[i] *= 0.62;
            sparkVelZ[i] *= 0.62;
          }
          posAttr.setXYZ(i, px, py, pz);
        }
        posAttr.needsUpdate = true;
        sparkMat.opacity = Math.max(0, 1 - explosionTimer / 1.55);
      }

      if (explosionTimer >= 1.65) {
        explosionActive = false;
        sparkPoints.visible = false;
      }
    }

    if (quietFadeActive) {
      quietFadeTimer += dt;
      const t = Math.min(1, quietFadeTimer / 0.9);
      const remain = Math.pow(1 - t, 1.6);
      bulb2.light.intensity = quietStartLightIntensity * remain;
      bulb2.glassMat.emissiveIntensity = quietStartEmissiveIntensity * remain;
      bulb2.filamentMat.color.setRGB(
        0.08 + 0.6 * remain,
        0.05 + 0.42 * remain,
        0.03 + 0.2 * remain,
      );
      if (volumetricEnabled) {
        bulb2.haloMat.opacity = quietStartHaloOpacity * remain;
      }
      if (t >= 1) {
        quietFadeActive = false;
        bulb2.light.intensity = 0;
        bulb2.glassMat.emissiveIntensity = 0;
        bulb2.haloMat.opacity = 0;
        bulb2.halo.visible = false;
      }
    }

    return { bulb2FlickerLevel: 0 };
  };

  // Full post-exit Study zone cleanup & GPU disposal
  const dispose = () => {
    if (studyDisposed) return;
    studyDisposed = true;
    collapseActive = false;
    explosionActive = false;
    quietFadeActive = false;
    collapseImpactCb = undefined;
    tumblingBooks.length = 0;
    decoyBooks.length = 0;
    decoyStates.length = 0;
    activeDecoyCount = 0;

    for (let i = 0; i < lights.length; i++) {
      lights[i].intensity = 0;
      lights[i].visible = false;
    }
    lights.length = 0;

    for (let i = 0; i < interactables.length; i++) {
      interactables[i].layers.disableAll();
    }
    interactables.length = 0;
    colliders.length = 0;

    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    studyGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
        if (obj.geometry && !disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (let i = 0; i < mats.length; i++) {
          const m = mats[i];
          if (m && !disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      }
    });

    studyGroup.visible = false;
    studyGroup.parent?.remove(studyGroup);
    studyGroup.clear();
  };

  return {
    isOnStudyRug,
    isInsideStudy,
    hideNoteMesh,
    explodeBulb2,
    isBulb2Exploded: () => bulb2Exploded,
    collectArchiveLedger,
    collectScrap,
    unlockHollowBook,
    collectHollowBook,
    pullWrongBook,
    triggerBookCollapse,
    setGraphicsQuality,
    update,
    dispose,
  };
}
