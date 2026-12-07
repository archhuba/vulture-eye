export type Language = 'fa' | 'en';

export type LanternMode = 0 | 1 | 2;

export type GamePhase =
  | 'menu'
  | 'diving'
  | 'calibration'
  | 'title'
  | 'playing'
  | 'paused'
  | 'inspect3d'
  | 'lockbox'
  | 'jigsaw'
  | 'clock'
  | 'ending';

export type PropId =
  | 'hallway_door'
  | 'covered_mirror'
  | 'workbench'
  | 'locked_box'
  | 'drawer_upper'
  | 'drawer_lower'
  | 'wardrobe_doors'
  | 'clue_photo'
  | 'clue_prescription'
  | 'brass_oil_can'
  | 'smoked_lens_pickup'
  | 'hall_front_door'
  | 'hall_study_door'
  | 'hall_kitchen_door'
  | 'hall_stairwell_door'
  | 'oldman_bedroom_door'
  | 'bedroom_broken_mirror'
  | 'study_doctor_note'
  | 'study_desk'
  | 'study_bookshelf_1'
  | 'study_bookshelf_2'
  | 'study_bookshelf_3'
  | 'study_bookshelf_4'
  | 'study_boarded_window'
  | 'study_archive_ledger'
  | 'study_scrap_1'
  | 'study_scrap_2'
  | 'study_scrap_3'
  | 'study_hollow_book'
  | 'study_wrong_book'
  | 'kitchen_counter_note'
  | 'kitchen_morse_chart'
  | 'kitchen_drawer'
  | 'kitchen_cabinet'
  | 'kitchen_sink_drain'
  | 'kitchen_radio'
  | 'kitchen_grandfather_clock'
  | 'canvas_puzzle_dial';

export type Inspect3DItemId =
  | 'clue_photo'
  | 'clue_prescription'
  | 'brass_lantern'
  | 'smoked_lens'
  | 'brass_oil_can'
  | 'study_doctor_note'
  | 'archive_ledger'
  | 'rusty_kitchen_key'
  | 'crimson_morse_book'
  | 'morse_cassette_tape'
  | 'kitchen_counter_note'
  | 'kitchen_morse_chart'
  | 'morse_code_guide'
  | (string & {});

export type HintPuzzleId =
  | 'living_room_box'
  | 'living_room_paintings'
  | 'study_library'
  | 'kitchen_radio_clock'
  | 'oldman_chess'
  | 'oldman_floorboard';

export interface ActiveHintStatus {
  puzzleId: HintPuzzleId | null;
  currentLevel: number;
  maxLevel: number;
  canAdvance: boolean;
}

export interface InventoryItem {
  id: Inspect3DItemId;
  nameFa: string;
  nameEn: string;
  descFa: string;
  descEn: string;
  collected: boolean;
  isHintPaper?: boolean;
}

export type ResolvedGraphicsQuality = 'potato' | 'low' | 'medium_low' | 'medium' | 'high';
export type GraphicsQuality = 'auto' | ResolvedGraphicsQuality;
export type ShadowQuality = 'off' | 'soft';

export interface GraphicsApplyProgress {
  active: boolean;
  percent: number;
  stage: 'preparing' | 'resolution' | 'shadows' | 'textures' | 'shaders' | 'done';
}

export interface GameSettings {
  language: Language;
  graphicsQuality: GraphicsQuality;
  shadows: ShadowQuality;
  subtitlesEnabled: boolean;
  sdhSubtitles: boolean;
  englishSubtitles: boolean;
  brightnessCalibration: number; // 0.6 .. 1.6 (default 1.0)
  mouseSensitivity: number;
  headBobEnabled: boolean;
  reduceShake: boolean;
  masterVolume: number; // 0 .. 1
  ambienceVolume: number; // 0 .. 1
  sfxVolume: number; // 0 .. 1
  muted: boolean;
}

export interface SubtitleState {
  speaker: string;
  text: string;
  id: number;
  sdhCue?: string;
  isSdhOnly?: boolean;
  forceSubtitle?: boolean;
}

export interface HoveredPropInfo {
  id: PropId;
  label: string;
  hint: string;
}

export interface ActiveInspection3D {
  itemId: Inspect3DItemId;
  title: string;
  note: string;
  canCollect: boolean;
  fromInventory: boolean;
  bookOpen?: boolean;
}

export type CaseObjectiveKey =
  | 'living_room'
  | 'hallway'
  | 'study'
  | 'kitchen'
  | 'stairwell'
  | 'attic';

export interface EndingRunStats {
  playTimeSeconds: number;
  cluesCount: number;
  puzzlesSolvedCount: number;
  wrongAttempts: number;
  totalHintsUsed: number;
  hintsEnabled?: boolean;
  heartConditionMode?: boolean;
  studyAllDocumentsCollected?: boolean;
  chessSolved?: boolean;
}

export interface PreGameOptions {
  hintsEnabled: boolean;
  heartConditionMode: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  lanternMode: LanternMode;
  stressLevel: number;
  pointerLocked: boolean;
  audioUnlocked: boolean;
  showAudioGate: boolean;
  doorSecretDiscovered: boolean;
  doorUnlocked: boolean;
  doorWideOpen: boolean;
  inHallway: boolean;
  inStudy: boolean;
  inKitchen: boolean;
  doctorNameDiscovered: boolean;
  studyBulb2Exploded: boolean;
  archiveLedgerCollected: boolean;
  studyScrapsCollected: number;
  jigsawSolved: boolean;
  jigsawSnappedCount: number;
  jigsawAvailableCount: number;
  jigsawSelectedPiece: number | null;
  hollowBookCollected: boolean;
  isCrouching: boolean;
  isFocusZoomed?: boolean;
  inspectZoom?: number;
  caseObjective?: CaseObjectiveKey;
  boxUnlocked: boolean;
  lanternAssembled: boolean;
  hoveredProp: HoveredPropInfo | null;
  subtitle: SubtitleState | null;
  isTouchDevice: boolean;
  webglError: string | null;
  inventory: InventoryItem[];
  inventoryOpen: boolean;
  autoSelectInventoryItemId?: Inspect3DItemId | null;
  activeHintStatus?: ActiveHintStatus;
  hintsEnabled?: boolean;
  heartConditionMode?: boolean;
  activeInspection: ActiveInspection3D | null;
  endingFade: number;
  endingChoiceVisible: boolean;
  endingVariant: 'awakening' | 'denial' | null;
  endingStats?: EndingRunStats;
  isSavingCheckpoint?: boolean;
  resolvedGraphicsQuality?: ResolvedGraphicsQuality;
  graphicsApplyProgress?: GraphicsApplyProgress | null;
  lowFpsNotice?: boolean;
}
