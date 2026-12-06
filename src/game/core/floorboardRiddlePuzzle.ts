import * as THREE from 'three';
import type {
  FloorboardPlankHandle,
  FloorboardTrapdoorController,
  PlankId,
  SymType,
} from '../rooms/floorboardTrapdoor';
import type { HoveredPropInfo, Language } from '../types';

export type FloorboardSymbolId = SymType | 'mask' | 'blade' | 'sun';

export type FloorboardPuzzleStage =
  | 'locked'
  | 'prying'
  | 'cavity_open'
  | 'items_placed'
  | 'completed';

export type NarrativeTimeState = '3:00 AM' | '4:00 AM';

export interface FloorboardRiddleCallbacks {
  hasCrowbar: () => boolean;
  hasCollectedBedRemains: () => boolean;
  getLanguage: () => Language;
  showSubtitle: (speaker: string, text: string, durationMs?: number) => void;
  onBoardPryStart: (worldPos: THREE.Vector3, symbol: FloorboardSymbolId) => void;
  onTrapOrWrongOrder: (
    worldPos: THREE.Vector3,
    symbol: FloorboardSymbolId,
    isTrap: boolean,
  ) => void;
  onPlaceRemainsInCavity: (worldPos: THREE.Vector3) => void;
  onCloseFloorboardsComplete: (
    worldPos: THREE.Vector3,
    chairPlacementSpot: THREE.Vector3,
  ) => void;
}

interface LegacyBoardEntry {
  symbol: FloorboardSymbolId;
  isTrap: boolean;
  group: THREE.Group;
  plankPivot: THREE.Group;
  cavityInterior: THREE.Group | null;
  hitbox: THREE.Mesh;
  openProgress: number;
  targetOpen: number;
  baseWorldPos: THREE.Vector3;
}

interface TrapdoorPlankTarget {
  id: PlankId;
  handle: FloorboardPlankHandle;
  isTrap: boolean;
}

interface CrowbarAnimState {
  active: boolean;
  targetPos: THREE.Vector3;
  targetYaw: number;
  plankId: PlankId | null;
  symbol: FloorboardSymbolId | null;
  isTrap: boolean;
  legacyBoard: LegacyBoardEntry | null;
  elapsed: number;
  duration: number;
}

interface PendingResetState {
  timer: number;
  worldPos: THREE.Vector3;
  symbol: FloorboardSymbolId;
  isTrap: boolean;
}

const REQUIRED_PLANK_IDS: readonly PlankId[] = ['plank_01', 'plank_03', 'plank_06'];
const REQUIRED_LEGACY_SEQUENCE: readonly FloorboardSymbolId[] = ['moon', 'clock', 'eye'];

const ALL_PLANK_IDS: readonly PlankId[] = [
  'plank_01',
  'plank_02',
  'plank_03',
  'plank_04',
  'plank_05',
  'plank_06',
  'plank_07',
  'plank_08',
  'plank_09',
  'plank_10',
  'plank_11',
  'plank_12',
  'plank_13',
  'plank_14',
  'plank_15',
  'plank_16',
];

const FLOOR_Y = 3.85;
const DEFAULT_ACT4_CHAIR_SPOT = new THREE.Vector3(-3.9, FLOOR_Y, -20.75);

const SYMBOL_LABELS: Record<FloorboardSymbolId, { fa: string; en: string }> = {
  moon: { fa: 'تخته‌ی حکاکی‌شده‌ی ماه', en: 'Carved Moon Floorboard' },
  clock: { fa: 'تخته‌ی حکاکی‌شده‌ی عقربه‌های ساعت', en: 'Carved Clock-Hands Floorboard' },
  eye: { fa: 'تخته‌ی حکاکی‌شده‌ی چشم', en: 'Carved Eye Floorboard' },
  mask1: { fa: 'تخته‌ی حکاکی‌شده‌ی نقاب', en: 'Carved Mask Floorboard' },
  mask2: { fa: 'تخته‌ی حکاکی‌شده‌ی نقاب دوگانه', en: 'Carved Mask Floorboard' },
  blade1: { fa: 'تخته‌ی حکاکی‌شده‌ی تیغ', en: 'Carved Blade Floorboard' },
  dbl1: { fa: 'تخته‌ی حکاکی‌شده‌ی خنجر جفت', en: 'Carved Twin-Blade Floorboard' },
  dbl2: { fa: 'تخته‌ی حکاکی‌شده‌ی تیغه‌ی متقاطع', en: 'Carved Crossed-Blade Floorboard' },
  sun1: { fa: 'تخته‌ی حکاکی‌شده‌ی خورشید', en: 'Carved Sun Floorboard' },
  sun2: { fa: 'تخته‌ی حکاکی‌شده‌ی خورشیدِ سوزان', en: 'Carved Blazing Sun Floorboard' },
  key: { fa: 'تخته‌ی حکاکی‌شده‌ی کلید', en: 'Carved Key Floorboard' },
  hourglass: { fa: 'تخته‌ی حکاکی‌شده‌ی ساعت شنی', en: 'Carved Hourglass Floorboard' },
  star: { fa: 'تخته‌ی حکاکی‌شده‌ی ستاره', en: 'Carved Star Floorboard' },
  scales: { fa: 'تخته‌ی حکاکی‌شده‌ی ترازو', en: 'Carved Scales Floorboard' },
  chains: { fa: 'تخته‌ی حکاکی‌شده‌ی زنجیر', en: 'Carved Chains Floorboard' },
  lock: { fa: 'تخته‌ی حکاکی‌شده‌ی قفل', en: 'Carved Lock Floorboard' },
  mask: { fa: 'تخته‌ی حکاکی‌شده‌ی نقاب', en: 'Carved Mask Floorboard' },
  blade: { fa: 'تخته‌ی حکاکی‌شده‌ی تیغ', en: 'Carved Blade Floorboard' },
  sun: { fa: 'تخته‌ی حکاکی‌شده‌ی خورشید', en: 'Carved Sun Floorboard' },
};

const _raycaster = new THREE.Raycaster();
const _ndcCenter = new THREE.Vector2(0, 0);
const _worldPos = new THREE.Vector3();
const _localPos = new THREE.Vector3();

function createSubFloorCavityTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#040302';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#120b06';
  ctx.fillRect(16, 42, w - 32, 34);
  ctx.fillRect(16, h - 76, w - 32, 34);

  for (let i = 0; i < 24; i++) {
    const y = 44 + (i % 12) * 3;
    ctx.fillStyle = 'rgba(28, 17, 10, 0.35)';
    ctx.fillRect(18, y, w - 36, 1.5);
    ctx.fillRect(18, h - 74 + (i % 12) * 3, w - 36, 1.5);
  }

  const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 22, w * 0.5, h * 0.5, w * 0.54);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.96)');
  grad.addColorStop(0.65, 'rgba(6, 4, 3, 0.84)');
  grad.addColorStop(1, 'rgba(18, 11, 7, 0.55)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createPocketWatchDialTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ddd0b2';
  ctx.beginPath();
  ctx.arc(64, 64, 60, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#3a2d1d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(64, 64, 54, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 42, 64 + Math.sin(a) * 42);
    ctx.lineTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50);
    ctx.stroke();
  }

  ctx.strokeStyle = '#18120c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(64, 24);
  ctx.stroke();

  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(94, 64);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class FloorboardRiddlePuzzle {
  private callbacks: FloorboardRiddleCallbacks;
  private bedroomGroup: THREE.Group | null = null;
  private trapdoorController: FloorboardTrapdoorController | null = null;
  private plankTargets: TrapdoorPlankTarget[] = [];

  private boards: LegacyBoardEntry[] = [];
  private hitboxes: THREE.Mesh[] = [];

  private stage: FloorboardPuzzleStage = 'locked';
  private narrativeTime: NarrativeTimeState = '3:00 AM';
  private openedPlankSequence: PlankId[] = [];
  private openedLegacySequence: LegacyBoardEntry[] = [];
  private pendingReset: PendingResetState | null = null;
  private remainsBuried = false;
  private trapCount = 0;
  private itemsPlacedAutoCloseTimer = -1;

  private hoveredPlank: TrapdoorPlankTarget | null = null;
  private hoveredBoard: LegacyBoardEntry | null = null;
  private hoveredCavity = false;

  private crowbarRig: THREE.Group | null = null;
  private buriedRemainsGroup: THREE.Group | null = null;
  private cavityInteractionBox: THREE.Mesh | null = null;
  private chairSpotMarker: THREE.Group | null = null;
  private readonly chairPlacementSpot = DEFAULT_ACT4_CHAIR_SPOT.clone();

  private crowbarAnim: CrowbarAnimState = {
    active: false,
    targetPos: new THREE.Vector3(),
    targetYaw: 0,
    plankId: null,
    symbol: null,
    isTrap: false,
    legacyBoard: null,
    elapsed: 0,
    duration: 0.42,
  };

  private ownedGeoms: THREE.BufferGeometry[] = [];
  private ownedMats: THREE.Material[] = [];
  private ownedTex: THREE.Texture[] = [];

  constructor(callbacks: FloorboardRiddleCallbacks) {
    this.callbacks = callbacks;
  }

  private trackGeom<T extends THREE.BufferGeometry>(g: T): T {
    this.ownedGeoms.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.ownedMats.push(m);
    return m;
  }

  private trackTex<T extends THREE.Texture>(t: T): T {
    this.ownedTex.push(t);
    return t;
  }

  public attachToBedroom(
    bedroomGroup: THREE.Group,
    carvedFloorboards: THREE.Group[],
    trapdoorController?: FloorboardTrapdoorController,
  ): void {
    this.bedroomGroup = bedroomGroup;
    this.trapdoorController = trapdoorController ?? null;
    this.plankTargets = [];
    this.boards = [];
    this.hitboxes = [];
    this.openedPlankSequence = [];
    this.openedLegacySequence = [];
    this.pendingReset = null;

    const hitboxMat = this.trackMat(new THREE.MeshBasicMaterial({ visible: false }));

    if (this.trapdoorController) {
      bedroomGroup.updateMatrixWorld(true);
      this.trapdoorController.floorGroup.updateMatrixWorld(true);

      for (const id of ALL_PLANK_IDS) {
        const handle = this.trapdoorController.planks[id];
        if (!handle) continue;
        const isTrap = !REQUIRED_PLANK_IDS.includes(id);
        const target: TrapdoorPlankTarget = {
          id,
          handle,
          isTrap,
        };
        handle.mesh.userData.trapdoorTarget = target;
        this.plankTargets.push(target);
      }

      // Anchor remains inside cavityAnchor right under the opened clock/moon/eye bay section
      this.trapdoorController.cavityAnchor.updateMatrixWorld(true);
      this.trapdoorController.cavityAnchor.getWorldPosition(_worldPos);
      this.chairPlacementSpot.set(_worldPos.x, FLOOR_Y, _worldPos.z);

      const clockPlank = this.trapdoorController.planks['plank_03'];
      _localPos.set(0, 0.025, -0.28);
      if (clockPlank) {
        clockPlank.mesh.getWorldPosition(_worldPos);
        this.trapdoorController.cavityAnchor.worldToLocal(_worldPos);
        _localPos.set(_worldPos.x, 0.026, _worldPos.z);
      }

      this.buriedRemainsGroup = this.buildBuriedRemainsGroup();
      this.buriedRemainsGroup.position.copy(_localPos);
      this.buriedRemainsGroup.scale.setScalar(1.32);
      this.buriedRemainsGroup.visible = false;
      this.trapdoorController.cavityAnchor.add(this.buriedRemainsGroup);

      // Cover the hollow cavity bay opening inside cavityAnchor for clean raycast targeting
      this.cavityInteractionBox = new THREE.Mesh(
        this.trackGeom(new THREE.BoxGeometry(1.94, 0.34, 1.4)),
        hitboxMat,
      );
      this.cavityInteractionBox.position.set(0, 0.14, 0);
      this.cavityInteractionBox.userData.isPrimaryCavity = true;
      this.trapdoorController.cavityAnchor.add(this.cavityInteractionBox);
    } else if (carvedFloorboards.length > 0) {
      const cavityTex = this.trackTex(createSubFloorCavityTexture());
      const cavityFloorMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          map: cavityTex,
          roughness: 0.96,
          metalness: 0.0,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        }),
      );
      const cavityTrimMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x1e130b,
          roughness: 0.92,
          metalness: 0.02,
        }),
      );
      const hitboxGeo = this.trackGeom(new THREE.BoxGeometry(0.54, 0.16, 0.36));
      const cavityPlaneGeo = this.trackGeom(new THREE.PlaneGeometry(0.49, 0.31));
      const trimLongGeo = this.trackGeom(new THREE.BoxGeometry(0.5, 0.011, 0.016));
      const trimShortGeo = this.trackGeom(new THREE.BoxGeometry(0.016, 0.011, 0.32));

      for (const boardGroup of carvedFloorboards) {
        const symbol = boardGroup.userData.floorboardSymbol as FloorboardSymbolId | undefined;
        if (!symbol) continue;
        const isTrap = Boolean(boardGroup.userData.isTrap);

        const plankPivot = new THREE.Group();
        plankPivot.name = `floorboard_pivot_${symbol}`;
        plankPivot.position.set(-0.25, 0.008, 0);

        const childrenToMove = boardGroup.children.slice(1);
        for (const child of childrenToMove) {
          child.position.x += 0.25;
          child.position.y -= 0.008;
          plankPivot.add(child);
        }
        boardGroup.add(plankPivot);

        let cavityInterior: THREE.Group | null = null;
        if (!isTrap) {
          cavityInterior = new THREE.Group();
          cavityInterior.name = `floorboard_cavity_${symbol}`;
          cavityInterior.visible = false;

          const voidFloor = new THREE.Mesh(cavityPlaneGeo, cavityFloorMat);
          voidFloor.rotation.x = -Math.PI / 2;
          voidFloor.position.set(0, 0.0052, 0);
          cavityInterior.add(voidFloor);

          const northRim = new THREE.Mesh(trimLongGeo, cavityTrimMat);
          northRim.position.set(0, 0.006, -0.155);
          cavityInterior.add(northRim);

          const southRim = new THREE.Mesh(trimLongGeo, cavityTrimMat);
          southRim.position.set(0, 0.006, 0.155);
          cavityInterior.add(southRim);

          const westRim = new THREE.Mesh(trimShortGeo, cavityTrimMat);
          westRim.position.set(-0.245, 0.006, 0);
          cavityInterior.add(westRim);

          const eastRim = new THREE.Mesh(trimShortGeo, cavityTrimMat);
          eastRim.position.set(0.245, 0.006, 0);
          cavityInterior.add(eastRim);

          boardGroup.add(cavityInterior);
        }

        const hitbox = new THREE.Mesh(hitboxGeo, hitboxMat);
        hitbox.position.set(0, 0.05, 0);
        hitbox.userData.floorboardSymbol = symbol;
        boardGroup.add(hitbox);

        boardGroup.updateMatrixWorld(true);
        const baseWorldPos = new THREE.Vector3();
        boardGroup.getWorldPosition(baseWorldPos);

        const entry: LegacyBoardEntry = {
          symbol,
          isTrap,
          group: boardGroup,
          plankPivot,
          cavityInterior,
          hitbox,
          openProgress: 0,
          targetOpen: 0,
          baseWorldPos,
        };
        hitbox.userData.boardEntry = entry;
        this.boards.push(entry);
        this.hitboxes.push(hitbox);
      }

      const moonBoard = this.boards.find((b) => b.symbol === 'moon') ?? this.boards[0];
      if (moonBoard) {
        this.buriedRemainsGroup = this.buildBuriedRemainsGroup();
        this.buriedRemainsGroup.position.set(0, 0.006, 0);
        this.buriedRemainsGroup.visible = false;
        moonBoard.group.add(this.buriedRemainsGroup);

        this.cavityInteractionBox = new THREE.Mesh(
          this.trackGeom(new THREE.BoxGeometry(0.54, 0.18, 0.36)),
          hitboxMat,
        );
        this.cavityInteractionBox.position.set(0, 0.05, 0);
        this.cavityInteractionBox.userData.isPrimaryCavity = true;
        moonBoard.group.add(this.cavityInteractionBox);
      }
    }

    this.crowbarRig = this.buildForgedCrowbarRig();
    this.crowbarRig.visible = false;
    bedroomGroup.add(this.crowbarRig);

    this.chairSpotMarker = new THREE.Group();
    this.chairSpotMarker.name = 'act4_chair_placement_spot';
    this.chairSpotMarker.position.copy(this.chairPlacementSpot);
    this.chairSpotMarker.userData.readyForAct4Chair = false;
    bedroomGroup.add(this.chairSpotMarker);
    bedroomGroup.userData.act4ChairSpot = this.chairPlacementSpot.clone();
    bedroomGroup.userData.floorboardsBuried = false;
  }

  private buildForgedCrowbarRig(): THREE.Group {
    const rig = new THREE.Group();
    rig.name = 'floorboard_pry_crowbar';

    const forgedSteelMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b4048,
        roughness: 0.42,
        metalness: 0.85,
      }),
    );
    const chiselMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x737982,
        roughness: 0.28,
        metalness: 0.92,
      }),
    );
    const gripMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3d2418,
        roughness: 0.88,
        metalness: 0.05,
      }),
    );

    const shaft = new THREE.Mesh(
      this.trackGeom(new THREE.CylinderGeometry(0.011, 0.012, 0.46, 6)),
      forgedSteelMat,
    );
    shaft.position.set(0, 0.23, 0);
    rig.add(shaft);

    const grip = new THREE.Mesh(
      this.trackGeom(new THREE.CylinderGeometry(0.0145, 0.014, 0.16, 10)),
      gripMat,
    );
    grip.position.set(0, 0.28, 0);
    rig.add(grip);

    const hookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.01, 0),
      new THREE.Vector3(0.016, -0.024, 0),
      new THREE.Vector3(0.058, -0.032, 0),
      new THREE.Vector3(0.088, -0.008, 0),
    ]);
    const hookTube = new THREE.Mesh(
      this.trackGeom(new THREE.TubeGeometry(hookCurve, 12, 0.01, 8, false)),
      forgedSteelMat,
    );
    rig.add(hookTube);

    const pryTip = new THREE.Mesh(
      this.trackGeom(new THREE.BoxGeometry(0.032, 0.006, 0.026)),
      chiselMat,
    );
    pryTip.position.set(0.092, -0.004, 0);
    pryTip.rotation.z = 0.24;
    rig.add(pryTip);

    const heel = new THREE.Mesh(
      this.trackGeom(new THREE.BoxGeometry(0.026, 0.055, 0.009)),
      chiselMat,
    );
    heel.position.set(-0.008, 0.475, 0);
    heel.rotation.z = 0.26;
    rig.add(heel);

    return rig;
  }

  private buildBuriedRemainsGroup(): THREE.Group {
    const remains = new THREE.Group();
    remains.name = 'cavity_buried_remains';

    const goldMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc59a3d,
        roughness: 0.28,
        metalness: 0.88,
      }),
    );
    const dialTex = this.trackTex(createPocketWatchDialTexture());
    const dialMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: dialTex,
        roughness: 0.52,
        metalness: 0.06,
      }),
    );
    const wireBrassMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8f7443,
        roughness: 0.38,
        metalness: 0.82,
      }),
    );
    const lensMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x9eb8c7,
        roughness: 0.14,
        metalness: 0.18,
        transparent: true,
        opacity: 0.42,
      }),
    );

    const watchGroup = new THREE.Group();
    watchGroup.position.set(-0.075, 0.006, 0.015);
    watchGroup.rotation.y = 0.34;

    const watchCase = new THREE.Mesh(
      this.trackGeom(new THREE.CylinderGeometry(0.036, 0.038, 0.009, 20)),
      goldMat,
    );
    watchGroup.add(watchCase);

    const watchBezel = new THREE.Mesh(
      this.trackGeom(new THREE.TorusGeometry(0.034, 0.0032, 8, 22)),
      goldMat,
    );
    watchBezel.rotation.x = Math.PI / 2;
    watchBezel.position.y = 0.0048;
    watchGroup.add(watchBezel);

    const watchDial = new THREE.Mesh(
      this.trackGeom(new THREE.CircleGeometry(0.031, 20)),
      dialMat,
    );
    watchDial.rotation.x = -Math.PI / 2;
    watchDial.position.y = 0.0052;
    watchGroup.add(watchDial);

    const crown = new THREE.Mesh(
      this.trackGeom(new THREE.CylinderGeometry(0.005, 0.005, 0.009, 10)),
      goldMat,
    );
    crown.rotation.z = Math.PI / 2;
    crown.position.set(0.041, 0.002, 0);
    watchGroup.add(crown);

    const bowRing = new THREE.Mesh(
      this.trackGeom(new THREE.TorusGeometry(0.0085, 0.002, 6, 14)),
      goldMat,
    );
    bowRing.rotation.x = Math.PI / 2;
    bowRing.position.set(0.051, 0.002, 0);
    watchGroup.add(bowRing);

    const chainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.056, 0.001, 0),
      new THREE.Vector3(0.088, 0.001, 0.035),
      new THREE.Vector3(0.055, 0.001, 0.068),
      new THREE.Vector3(0.005, 0.001, 0.062),
    ]);
    const chain = new THREE.Mesh(
      this.trackGeom(new THREE.TubeGeometry(chainCurve, 14, 0.0022, 6, false)),
      goldMat,
    );
    watchGroup.add(chain);
    remains.add(watchGroup);

    const glassesGroup = new THREE.Group();
    glassesGroup.position.set(0.085, 0.006, -0.01);
    glassesGroup.rotation.y = -0.28;

    const rimGeo = this.trackGeom(new THREE.TorusGeometry(0.026, 0.0022, 8, 20));
    const lensGeo = this.trackGeom(new THREE.CircleGeometry(0.024, 18));

    [-0.032, 0.032].forEach((rx) => {
      const rim = new THREE.Mesh(rimGeo, wireBrassMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(rx, 0.002, 0);
      glassesGroup.add(rim);

      const lens = new THREE.Mesh(lensGeo, lensMat);
      lens.rotation.x = -Math.PI / 2;
      lens.position.set(rx, 0.0018, 0);
      glassesGroup.add(lens);
    });

    const bridgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.007, 0.002, 0),
      new THREE.Vector3(0, 0.006, -0.006),
      new THREE.Vector3(0.007, 0.002, 0),
    ]);
    const bridge = new THREE.Mesh(
      this.trackGeom(new THREE.TubeGeometry(bridgeCurve, 8, 0.002, 6, false)),
      wireBrassMat,
    );
    glassesGroup.add(bridge);

    const armGeo = this.trackGeom(new THREE.CylinderGeometry(0.0016, 0.0014, 0.09, 6));
    [-0.056, 0.056].forEach((ax, idx) => {
      const arm = new THREE.Mesh(armGeo, wireBrassMat);
      arm.rotation.x = Math.PI / 2;
      arm.rotation.z = idx === 0 ? 0.25 : -0.28;
      arm.position.set(ax * 0.85, 0.003, 0.042);
      glassesGroup.add(arm);
    });

    remains.add(glassesGroup);
    return remains;
  }

  public setActivated(active: boolean): void {
    if (active && this.stage === 'locked') {
      this.stage = 'prying';
    }
  }

  public getStage(): FloorboardPuzzleStage {
    return this.stage;
  }

  public getNarrativeTime(): NarrativeTimeState {
    return this.narrativeTime;
  }

  public areRemainsBuried(): boolean {
    return this.remainsBuried;
  }

  public isCompleted(): boolean {
    return this.stage === 'completed';
  }

  public restoreCompletedState(): void {
    this.stage = 'completed';
    this.remainsBuried = true;
    this.narrativeTime = '4:00 AM';
    this.itemsPlacedAutoCloseTimer = -1;
    this.hoveredPlank = null;
    this.hoveredBoard = null;
    this.hoveredCavity = false;
    if (this.trapdoorController) {
      this.trapdoorController.setAllOpen(false);
    } else {
      for (const b of this.boards) {
        b.targetOpen = 0;
        b.openProgress = 0;
      }
    }
    if (this.buriedRemainsGroup) {
      this.buriedRemainsGroup.visible = false;
    }
    if (this.bedroomGroup) {
      this.bedroomGroup.userData.floorboardsBuried = true;
      this.bedroomGroup.userData.act4ChairSpot = this.chairPlacementSpot.clone();
    }
    if (this.chairSpotMarker) {
      this.chairSpotMarker.userData.readyForAct4Chair = true;
    }
  }

  public isAnimating(): boolean {
    if (this.crowbarAnim.active || this.pendingReset !== null || this.stage === 'items_placed') {
      return true;
    }
    if (this.trapdoorController) {
      for (const target of this.plankTargets) {
        const expectedRot = target.handle.isOpen ? -1.22 : 0;
        if (Math.abs(target.handle.pivot.rotation.x - expectedRot) > 0.015) {
          return true;
        }
      }
    }
    for (const b of this.boards) {
      if (Math.abs(b.openProgress - b.targetOpen) > 0.005) {
        return true;
      }
    }
    return false;
  }

  public getChairPlacementSpot(): THREE.Vector3 {
    return this.chairPlacementSpot.clone();
  }

  public isHovered(): boolean {
    return this.hoveredPlank !== null || this.hoveredBoard !== null || this.hoveredCavity;
  }

  private ensureActivationState(): boolean {
    if (this.stage === 'locked' && this.callbacks.hasCollectedBedRemains()) {
      this.stage = 'prying';
    }
    return this.stage !== 'locked';
  }

  public updateHover(camera: THREE.Camera, inBedroom: boolean, canHover: boolean): boolean {
    const prevPlank = this.hoveredPlank;
    const prevBoard = this.hoveredBoard;
    const prevCavity = this.hoveredCavity;

    this.hoveredPlank = null;
    this.hoveredBoard = null;
    this.hoveredCavity = false;

    if (
      !inBedroom ||
      !canHover ||
      this.stage === 'completed' ||
      this.crowbarAnim.active ||
      this.pendingReset !== null
    ) {
      return prevPlank !== null || prevBoard !== null || prevCavity;
    }

    if (!this.ensureActivationState()) {
      return prevPlank !== null || prevBoard !== null || prevCavity;
    }

    _raycaster.setFromCamera(_ndcCenter, camera);
    _raycaster.near = 0.05;
    _raycaster.far = 3.2;

    if (this.trapdoorController) {
      if (this.stage === 'prying') {
        const closedMeshes = this.plankTargets
          .filter((t) => !t.handle.isOpen)
          .map((t) => t.handle.mesh);
        const hits = _raycaster.intersectObjects(closedMeshes, false);
        if (hits.length > 0) {
          const target = hits[0].object.userData.trapdoorTarget as TrapdoorPlankTarget | undefined;
          if (target && !target.handle.isOpen) {
            this.hoveredPlank = target;
          }
        }
      } else if (this.stage === 'cavity_open' || this.stage === 'items_placed') {
        const targets: THREE.Object3D[] = [];
        if (this.cavityInteractionBox) {
          targets.push(this.cavityInteractionBox);
        }
        for (const t of this.plankTargets) {
          if (t.handle.isOpen) {
            targets.push(t.handle.mesh);
          }
        }
        const hits = _raycaster.intersectObjects(targets, false);
        if (hits.length > 0) {
          this.hoveredCavity = true;
        }
      }

      return (
        prevPlank !== this.hoveredPlank ||
        prevBoard !== this.hoveredBoard ||
        prevCavity !== this.hoveredCavity
      );
    }

    const targets: THREE.Object3D[] = [...this.hitboxes];
    if (
      (this.stage === 'cavity_open' || this.stage === 'items_placed') &&
      this.cavityInteractionBox
    ) {
      targets.push(this.cavityInteractionBox);
    }

    const hits = _raycaster.intersectObjects(targets, false);
    if (hits.length > 0) {
      const hitObj = hits[0].object;
      if (
        (this.stage === 'cavity_open' || this.stage === 'items_placed') &&
        (hitObj.userData.isPrimaryCavity ||
          (hitObj.userData.boardEntry && !(hitObj.userData.boardEntry as LegacyBoardEntry).isTrap))
      ) {
        this.hoveredCavity = true;
      } else if (this.stage === 'prying' && hitObj.userData.boardEntry) {
        const entry = hitObj.userData.boardEntry as LegacyBoardEntry;
        if (entry.targetOpen < 0.5) {
          this.hoveredBoard = entry;
        }
      }
    }

    return (
      prevPlank !== this.hoveredPlank ||
      prevBoard !== this.hoveredBoard ||
      prevCavity !== this.hoveredCavity
    );
  }

  public getHoveredPrompt(lang: Language): HoveredPropInfo | null {
    if (this.stage === 'completed' || !this.isHovered()) return null;

    if (this.hoveredCavity) {
      if (this.stage === 'cavity_open') {
        return {
          id: 'oldman_bedroom_door',
          label: lang === 'fa' ? 'حفره‌ی زیر تخته‌ها' : 'Hollow Sub-Floor Cavity',
          hint:
            lang === 'fa'
              ? 'پنهان کردن ساعت جیبی و عینک درون حفره [E / کلیک]'
              : 'Hide Pocket Watch & Eyeglasses inside [E / Click]',
        };
      }
      if (this.stage === 'items_placed') {
        return {
          id: 'oldman_bedroom_door',
          label: lang === 'fa' ? 'تخته‌های باز کف' : 'Open Floorboards',
          hint:
            lang === 'fa'
              ? 'بستن تخته‌های کف روی اشیا [E / کلیک]'
              : 'Close the floorboards over them [E / Click]',
        };
      }
    }

    const activeSymbol = this.hoveredPlank?.handle.symbol ?? this.hoveredBoard?.symbol;
    if (activeSymbol) {
      const hasBar = this.callbacks.hasCrowbar();
      const title = SYMBOL_LABELS[activeSymbol][lang];
      return {
        id: 'oldman_bedroom_door',
        label: title,
        hint: hasBar
          ? lang === 'fa'
            ? 'اهرم کردن تخته با دیلم [E / کلیک]'
            : 'Pry open with Crowbar [E / Click]'
          : lang === 'fa'
            ? 'نیازمند دیلم برای باز کردن'
            : 'Requires Crowbar to pry open',
      };
    }

    return null;
  }

  private completeBurial(): void {
    if (this.stage === 'completed') return;

    this.itemsPlacedAutoCloseTimer = -1;
    if (this.trapdoorController) {
      this.trapdoorController.setAllOpen(false, true);
    } else {
      for (const b of this.boards) {
        if (!b.isTrap) {
          b.targetOpen = 0;
        }
      }
    }

    this.stage = 'completed';
    this.narrativeTime = '4:00 AM';
    this.hoveredPlank = null;
    this.hoveredBoard = null;
    this.hoveredCavity = false;

    if (this.bedroomGroup) {
      this.bedroomGroup.userData.floorboardsBuried = true;
      this.bedroomGroup.userData.act4ChairSpot = this.chairPlacementSpot.clone();
    }
    if (this.chairSpotMarker) {
      this.chairSpotMarker.userData.readyForAct4Chair = true;
    }

    const completePos = this.chairPlacementSpot.clone();
    this.callbacks.onCloseFloorboardsComplete(completePos, this.chairPlacementSpot.clone());
  }

  public interact(): boolean {
    if (
      !this.ensureActivationState() ||
      this.stage === 'completed' ||
      this.crowbarAnim.active ||
      this.pendingReset !== null
    ) {
      return false;
    }

    const lang = this.callbacks.getLanguage();
    const narratorSpeaker = lang === 'fa' ? 'راوی' : 'Narrator';

    if (this.stage === 'cavity_open' && this.hoveredCavity) {
      this.stage = 'items_placed';
      this.remainsBuried = true;
      this.itemsPlacedAutoCloseTimer = 0.95;
      if (this.buriedRemainsGroup) {
        this.buriedRemainsGroup.visible = true;
      }
      const centerPos = this.chairPlacementSpot.clone();
      this.callbacks.onPlaceRemainsInCavity(centerPos);
      this.callbacks.showSubtitle(
        narratorSpeaker,
        lang === 'fa'
          ? 'ساعتِ متوقف‌شده و عینک پیرمرد را درون حفره‌ی تاریک پنهان کردید.'
          : 'You lay the stopped pocket watch and eyeglasses inside the dark hollow.',
        4200,
      );
      return true;
    }

    if (this.stage === 'items_placed' && this.hoveredCavity) {
      this.completeBurial();
      return true;
    }

    if (this.stage === 'prying' && this.hoveredPlank && this.trapdoorController) {
      if (!this.callbacks.hasCrowbar()) {
        this.callbacks.showSubtitle(
          narratorSpeaker,
          lang === 'fa'
            ? 'تخته‌ها محکم کوبیده شده‌اند؛ برای باز کردنشان به دیلم نیاز دارید.'
            : 'The floorboards are wedged tight. You need the Crowbar to pry them open.',
          4600,
        );
        return false;
      }

      const plank = this.hoveredPlank;
      if (
        plank.handle.isOpen ||
        this.openedPlankSequence.includes(plank.id) ||
        this.openedPlankSequence.length >= REQUIRED_PLANK_IDS.length
      ) {
        return false;
      }

      plank.handle.mesh.getWorldPosition(_worldPos);
      this.callbacks.onBoardPryStart(_worldPos.clone(), plank.handle.symbol);

      // Animate plank opening immediately (silent=true prevents broken relative MP3 call; WebAudio creak plays above)
      this.trapdoorController.setPlankOpen(plank.id, true, true);
      this.openedPlankSequence.push(plank.id);

      const pryTargetPos = _worldPos.clone();
      const targetYaw = plank.handle.row === 'top' ? Math.PI * 0.5 : -Math.PI * 0.5;

      this.crowbarAnim = {
        active: true,
        targetPos: pryTargetPos,
        targetYaw,
        plankId: plank.id,
        symbol: plank.handle.symbol,
        isTrap: plank.isTrap,
        legacyBoard: null,
        elapsed: 0,
        duration: 0.44,
      };

      if (this.crowbarRig) {
        this.crowbarRig.visible = true;
        this.crowbarRig.position.set(pryTargetPos.x, FLOOR_Y + 0.02, pryTargetPos.z);
        this.crowbarRig.rotation.set(0, targetYaw, 0.28);
      }

      if (this.openedPlankSequence.length >= REQUIRED_PLANK_IDS.length) {
        const isExactSequenceMatch = REQUIRED_PLANK_IDS.every(
          (requiredId, idx) => this.openedPlankSequence[idx] === requiredId,
        );

        if (isExactSequenceMatch) {
          this.stage = 'cavity_open';
          this.callbacks.showSubtitle(
            narratorSpeaker,
            lang === 'fa'
              ? 'تخته‌ی سوم کنار رفت؛ حفره‌ای تاریک زیر کف اتاق پدیدار شد.'
              : 'The third board gives way, revealing a dark hollow cavity beneath the floor.',
            5600,
          );
        } else {
          const hasAnyTrap = this.openedPlankSequence.some(
            (id) => !REQUIRED_PLANK_IDS.includes(id),
          );
          this.pendingReset = {
            timer: 0.6,
            worldPos: pryTargetPos.clone(),
            symbol: plank.handle.symbol,
            isTrap: hasAnyTrap,
          };
        }
      }

      return true;
    }

    if (this.stage === 'prying' && this.hoveredBoard) {
      if (!this.callbacks.hasCrowbar()) {
        this.callbacks.showSubtitle(
          narratorSpeaker,
          lang === 'fa'
            ? 'تخته‌ها محکم کوبیده شده‌اند؛ برای باز کردنشان به دیلم نیاز دارید.'
            : 'The floorboards are wedged tight. You need the Crowbar to pry them open.',
          4600,
        );
        return false;
      }

      const board = this.hoveredBoard;
      if (
        board.targetOpen > 0.5 ||
        this.openedLegacySequence.includes(board) ||
        this.openedLegacySequence.length >= REQUIRED_LEGACY_SEQUENCE.length
      ) {
        return false;
      }

      board.group.getWorldPosition(_worldPos);
      this.callbacks.onBoardPryStart(_worldPos.clone(), board.symbol);

      board.targetOpen = 1;
      this.openedLegacySequence.push(board);

      const pryTargetPos = new THREE.Vector3(
        board.baseWorldPos.x + 0.25,
        FLOOR_Y + 0.02,
        board.baseWorldPos.z,
      );

      this.crowbarAnim = {
        active: true,
        targetPos: pryTargetPos,
        targetYaw: board.group.rotation.y,
        plankId: null,
        symbol: board.symbol,
        isTrap: board.isTrap,
        legacyBoard: board,
        elapsed: 0,
        duration: 0.44,
      };

      if (this.crowbarRig) {
        this.crowbarRig.visible = true;
        this.crowbarRig.position.copy(pryTargetPos);
        this.crowbarRig.rotation.set(0, board.group.rotation.y, 0.28);
      }

      if (this.openedLegacySequence.length >= REQUIRED_LEGACY_SEQUENCE.length) {
        const isExactSequenceMatch = REQUIRED_LEGACY_SEQUENCE.every(
          (requiredSymbol, idx) =>
            !this.openedLegacySequence[idx].isTrap &&
            this.openedLegacySequence[idx].symbol === requiredSymbol,
        );

        if (isExactSequenceMatch) {
          this.stage = 'cavity_open';
          this.callbacks.showSubtitle(
            narratorSpeaker,
            lang === 'fa'
              ? 'تخته‌ی سوم کنار رفت؛ حفره‌ای تاریک زیر کف اتاق پدیدار شد.'
              : 'The third board gives way, revealing a dark hollow cavity beneath the floor.',
            5600,
          );
        } else {
          const hasAnyTrap = this.openedLegacySequence.some((b) => b.isTrap);
          this.pendingReset = {
            timer: 0.6,
            worldPos: pryTargetPos.clone(),
            symbol: board.symbol,
            isTrap: hasAnyTrap,
          };
        }
      }

      return true;
    }

    return false;
  }

  public update(dt: number, _elapsed: number): void {
    if (this.stage === 'items_placed' && this.itemsPlacedAutoCloseTimer >= 0) {
      this.itemsPlacedAutoCloseTimer -= dt;
      if (this.itemsPlacedAutoCloseTimer <= 0) {
        this.completeBurial();
      }
    }

    if (this.crowbarAnim.active) {
      this.crowbarAnim.elapsed += dt;
      const t = Math.min(1, this.crowbarAnim.elapsed / this.crowbarAnim.duration);

      if (this.crowbarRig) {
        const leverPull = Math.sin(Math.min(1, t * 1.25) * Math.PI);
        this.crowbarRig.position.set(
          this.crowbarAnim.targetPos.x + leverPull * 0.03,
          FLOOR_Y + 0.02 + leverPull * 0.035,
          this.crowbarAnim.targetPos.z,
        );
        this.crowbarRig.rotation.set(
          0,
          this.crowbarAnim.targetYaw,
          0.28 - leverPull * 0.56,
        );
      }

      if (t >= 1) {
        this.crowbarAnim.active = false;
        this.crowbarAnim.legacyBoard = null;
        this.crowbarAnim.plankId = null;
        if (this.crowbarRig) {
          this.crowbarRig.visible = false;
        }
      }
    }

    if (this.pendingReset && !this.crowbarAnim.active) {
      this.pendingReset.timer -= dt;
      if (this.pendingReset.timer <= 0) {
        const resetInfo = this.pendingReset;
        this.pendingReset = null;
        this.trapCount += 1;
        this.openedPlankSequence = [];
        this.openedLegacySequence = [];

        if (this.trapdoorController) {
          this.trapdoorController.setAllOpen(false, true);
        } else {
          for (const b of this.boards) {
            b.targetOpen = 0;
          }
        }

        this.callbacks.onTrapOrWrongOrder(
          resetInfo.worldPos,
          resetInfo.symbol,
          resetInfo.isTrap,
        );

        const lang = this.callbacks.getLanguage();
        const msg =
          lang === 'fa'
            ? this.trapCount > 1
              ? 'صدای شکستن چوب در اتاق پیچید و تخته‌ها قفل شدند؛ ضربان قلبتان کوبنده‌تر شد.'
              : 'تخته‌ها با صدایی خشک به جای خود برگشتند! ترتیب یا نشان‌ها اشتباه بود.'
            : this.trapCount > 1
              ? 'Wood snaps sharply as every board slams shut; your pulse pounds louder in your ears.'
              : 'All three boards snap violently shut! Wrong symbols or order.';
        this.callbacks.showSubtitle(lang === 'fa' ? 'راوی' : 'Narrator', msg, 5200);
      }
    }

    for (const b of this.boards) {
      const speed = b.targetOpen === 0 && this.trapCount > 0 ? 18.0 : 8.5;
      b.openProgress = THREE.MathUtils.damp(b.openProgress, b.targetOpen, speed, dt);
      if (Math.abs(b.openProgress - b.targetOpen) < 0.002) {
        b.openProgress = b.targetOpen;
      }

      b.plankPivot.rotation.z = b.openProgress * 1.18;
      b.plankPivot.position.y = 0.008 + b.openProgress * 0.008;

      if (b.cavityInterior) {
        b.cavityInterior.visible = b.openProgress > 0.06;
      }
    }

    if (this.stage === 'completed' && this.buriedRemainsGroup && this.buriedRemainsGroup.visible) {
      if (this.trapdoorController) {
        const moonPlank = this.trapdoorController.planks['plank_01'];
        if (!moonPlank || Math.abs(moonPlank.pivot.rotation.x) < 0.22) {
          this.buriedRemainsGroup.visible = false;
        }
      } else {
        const moon = this.boards.find((b) => b.symbol === 'moon');
        if (!moon || moon.openProgress < 0.22) {
          this.buriedRemainsGroup.visible = false;
        }
      }
    }
  }

  public dispose(): void {
    if (this.crowbarRig && this.crowbarRig.parent) {
      this.crowbarRig.parent.remove(this.crowbarRig);
    }
    if (this.buriedRemainsGroup && this.buriedRemainsGroup.parent) {
      this.buriedRemainsGroup.parent.remove(this.buriedRemainsGroup);
    }
    if (this.cavityInteractionBox && this.cavityInteractionBox.parent) {
      this.cavityInteractionBox.parent.remove(this.cavityInteractionBox);
    }
    if (this.chairSpotMarker && this.chairSpotMarker.parent) {
      this.chairSpotMarker.parent.remove(this.chairSpotMarker);
    }
    for (const b of this.boards) {
      if (b.cavityInterior && b.cavityInterior.parent) {
        b.cavityInterior.parent.remove(b.cavityInterior);
      }
      if (b.hitbox && b.hitbox.parent) {
        b.hitbox.parent.remove(b.hitbox);
      }
    }
    this.plankTargets = [];
    this.boards = [];
    this.hitboxes = [];
    this.openedPlankSequence = [];
    this.openedLegacySequence = [];
    this.pendingReset = null;
    this.trapdoorController = null;
    for (const g of this.ownedGeoms) g.dispose();
    for (const m of this.ownedMats) m.dispose();
    for (const t of this.ownedTex) t.dispose();
    this.ownedGeoms = [];
    this.ownedMats = [];
    this.ownedTex = [];
  }
}
