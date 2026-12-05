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
  | 'kitchen_sink_drain'
  | 'kitchen_radio'
  | 'kitchen_grandfather_clock';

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
  | 'kitchen_counter_note'
  | 'kitchen_morse_chart'
  | (string & {});

export interface InventoryItem {
  id: Inspect3DItemId;
  nameFa: string;
  nameEn: string;
  descFa: string;
  descEn: string;
  collected: boolean;
}

export type GraphicsQuality = 'low' | 'medium' | 'high';
export type ShadowQuality = 'off' | 'soft';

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
  boxUnlocked: boolean;
  lanternAssembled: boolean;
  hoveredProp: HoveredPropInfo | null;
  subtitle: SubtitleState | null;
  isTouchDevice: boolean;
  webglError: string | null;
  inventory: InventoryItem[];
  inventoryOpen: boolean;
  activeInspection: ActiveInspection3D | null;
  endingFade: number;
  endingChoiceVisible: boolean;
  endingVariant: 'awakening' | 'denial' | null;
  isSavingCheckpoint?: boolean;
}
