import { COPY } from '../localization';
import type { ActiveHintStatus, HintPuzzleId, InventoryItem } from '../types';

export const HINT_ITEM_ID_PREFIX = 'hint_sketch_';

export const HINT_PUZZLE_MAX_LEVELS: Record<HintPuzzleId, number> = {
  living_room_box: 4,
  living_room_paintings: 5,
  study_library: 5,
  kitchen_radio_clock: 4,
  oldman_chess: 5,
  oldman_floorboard: 5,
};

export interface HintDetectionContext {
  // Active zone / room flags (from ZoneManager + CheshmEngine)
  livingRoomZoneActive: boolean;
  studyZoneActive: boolean;
  kitchenZoneActive: boolean;
  bedroomZoneActive: boolean;
  inStudy: boolean;
  inKitchen: boolean;
  inBedroom: boolean;
  previousZonesUnloaded: boolean;

  // Progression flags (from CheshmEngine)
  boxUnlocked: boolean;
  doorUnlocked?: boolean;
  paintingsPuzzleActive?: boolean;
  canvasPuzzleSolved: boolean;
  hollowBookCollected: boolean;
  hasKitchenKey: boolean;
  kitchenDoorUnlocked: boolean;
  kitchenClockSolved: boolean;
  kitchenStairwellKeyTaken: boolean;
  chessCheckmateTriggered: boolean;
  floorboardBuried: boolean;
}

export interface ParsedHintItem {
  puzzleId: HintPuzzleId;
  level: number;
}

export interface HintEntry {
  itemId: string;
  puzzleId: HintPuzzleId;
  level: number;
  maxLevel: number;
  inventoryItem: InventoryItem;
}

export interface HintRequestResult {
  status: 'granted' | 'max_reached' | 'no_active_puzzle';
  entry: HintEntry | null;
}

const VALID_PUZZLE_IDS: readonly HintPuzzleId[] = [
  'living_room_box',
  'living_room_paintings',
  'study_library',
  'kitchen_radio_clock',
  'oldman_chess',
  'oldman_floorboard',
];

export function makeHintItemId(puzzleId: HintPuzzleId, level: number): string {
  return `${HINT_ITEM_ID_PREFIX}${puzzleId}_l${level}`;
}

export function isHintItemId(id: string): boolean {
  return id.startsWith(HINT_ITEM_ID_PREFIX);
}

export function parseHintItemId(id: string): ParsedHintItem | null {
  if (!id.startsWith(HINT_ITEM_ID_PREFIX)) return null;
  const body = id.slice(HINT_ITEM_ID_PREFIX.length);
  const match = /^([a-z_]+)_l(\d+)$/.exec(body);
  if (!match) return null;
  const puzzleId = match[1] as HintPuzzleId;
  const level = Number(match[2]);
  if (!VALID_PUZZLE_IDS.includes(puzzleId)) return null;
  const maxLevel = HINT_PUZZLE_MAX_LEVELS[puzzleId];
  if (!Number.isInteger(level) || level < 1 || level > maxLevel) return null;
  return { puzzleId, level };
}

export function buildHintInventoryItem(puzzleId: HintPuzzleId, level: number): InventoryItem {
  const maxLevel = HINT_PUZZLE_MAX_LEVELS[puzzleId];
  const clamped = Math.max(1, Math.min(maxLevel, level));
  const faPuzzleTitle = COPY.fa.hints.puzzles[puzzleId].title;
  const enPuzzleTitle = COPY.en.hints.puzzles[puzzleId].title;
  const faDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  const toFaNum = (n: number) => String(n).replace(/\d/g, (d) => faDigits[Number(d)] ?? d);

  return {
    id: makeHintItemId(puzzleId, clamped),
    nameFa: `${faPuzzleTitle} (${toFaNum(clamped)}/${toFaNum(maxLevel)})`,
    nameEn: `${enPuzzleTitle} (${clamped}/${maxLevel})`,
    descFa: '',
    descEn: '',
    collected: true,
    isHintPaper: true,
  };
}

export class HintSystem {
  private levels: Record<HintPuzzleId, number> = {
    living_room_box: 0,
    living_room_paintings: 0,
    study_library: 0,
    kitchen_radio_clock: 0,
    oldman_chess: 0,
    oldman_floorboard: 0,
  };
  private totalHintsUsed = 0;
  private enabled = true;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public reset(): void {
    for (const id of VALID_PUZZLE_IDS) {
      this.levels[id] = 0;
    }
    this.totalHintsUsed = 0;
  }

  public getTotalHintsUsed(): number {
    return this.totalHintsUsed;
  }

  public setTotalHintsUsed(count: number): void {
    this.totalHintsUsed = Math.max(
      0,
      Math.floor(Number.isFinite(count) ? count : 0),
    );
  }

  public getLevel(puzzleId: HintPuzzleId): number {
    return this.levels[puzzleId] ?? 0;
  }

  public getMaxLevel(puzzleId: HintPuzzleId): number {
    return HINT_PUZZLE_MAX_LEVELS[puzzleId];
  }

  /**
   * Restores unlocked progressive hint levels from persisted inventory item IDs.
   */
  public restoreFromInventoryIds(
    ids: readonly string[],
    persistedTotalHintsUsed?: number,
  ): InventoryItem[] {
    this.reset();
    const restoredItems: InventoryItem[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < ids.length; i++) {
      const parsed = parseHintItemId(ids[i]);
      if (!parsed) continue;
      const key = makeHintItemId(parsed.puzzleId, parsed.level);
      if (seen.has(key)) continue;
      seen.add(key);
      if (parsed.level > this.levels[parsed.puzzleId]) {
        this.levels[parsed.puzzleId] = parsed.level;
      }
      restoredItems.push(buildHintInventoryItem(parsed.puzzleId, parsed.level));
    }
    const persisted =
      typeof persistedTotalHintsUsed === 'number' &&
      Number.isFinite(persistedTotalHintsUsed)
        ? Math.max(0, Math.floor(persistedTotalHintsUsed))
        : 0;
    this.totalHintsUsed = Math.max(restoredItems.length, persisted);
    return restoredItems;
  }

  /**
   * Detects the player's currently active unsolved puzzle based on active zone
   * and progression flags.
   */
  public detectActivePuzzle(ctx: HintDetectionContext): HintPuzzleId | null {
    // Act 3 / Upstairs Old Man's Bedroom
    if (ctx.inBedroom || ctx.previousZonesUnloaded || ctx.bedroomZoneActive) {
      if (!ctx.chessCheckmateTriggered) return 'oldman_chess';
      if (!ctx.floorboardBuried) return 'oldman_floorboard';
      return null;
    }

    // Act 2 — Old Kitchen
    if (ctx.inKitchen) {
      if (!ctx.kitchenStairwellKeyTaken) return 'kitchen_radio_clock';
      return null;
    }

    // Act 2 — Study / Library
    if (ctx.inStudy) {
      if (!ctx.hollowBookCollected) return 'study_library';
      if (!ctx.kitchenStairwellKeyTaken) return 'kitchen_radio_clock';
      return null;
    }

    // Living Room (Visit 1: Lockbox -> Lantern reveal; Visit 2: 4 Wall Paintings)
    if (ctx.livingRoomZoneActive && !ctx.boxUnlocked) {
      return 'living_room_box';
    }
    if (
      ctx.livingRoomZoneActive &&
      Boolean(ctx.paintingsPuzzleActive) &&
      !ctx.canvasPuzzleSolved
    ) {
      return 'living_room_paintings';
    }
    if (ctx.livingRoomZoneActive && !ctx.paintingsPuzzleActive && !ctx.doorUnlocked) {
      return null;
    }

    // Hallway / transitional areas: guide toward the next unsolved puzzle in story order
    if (!ctx.boxUnlocked) return 'living_room_box';
    if (Boolean(ctx.paintingsPuzzleActive) && !ctx.canvasPuzzleSolved) {
      return 'living_room_paintings';
    }
    if (!ctx.hollowBookCollected && !ctx.hasKitchenKey && !ctx.kitchenDoorUnlocked) {
      return 'study_library';
    }
    if (!ctx.kitchenStairwellKeyTaken) {
      return 'kitchen_radio_clock';
    }
    if (!ctx.chessCheckmateTriggered) {
      return 'oldman_chess';
    }
    if (!ctx.floorboardBuried) {
      return 'oldman_floorboard';
    }
    return null;
  }

  public getActiveStatus(ctx: HintDetectionContext): ActiveHintStatus {
    if (!this.enabled) {
      return {
        puzzleId: null,
        currentLevel: 0,
        maxLevel: 0,
        canAdvance: false,
      };
    }
    const puzzleId = this.detectActivePuzzle(ctx);
    if (!puzzleId) {
      return {
        puzzleId: null,
        currentLevel: 0,
        maxLevel: 0,
        canAdvance: false,
      };
    }
    const currentLevel = this.levels[puzzleId];
    const maxLevel = HINT_PUZZLE_MAX_LEVELS[puzzleId];
    return {
      puzzleId,
      currentLevel,
      maxLevel,
      canAdvance: currentLevel < maxLevel,
    };
  }

  /**
   * Advances the current puzzle's hint level by +1 (clamped at its max level)
   * and returns the corresponding child-sketch hint entry.
   */
  public requestNextHint(ctx: HintDetectionContext): HintRequestResult {
    if (!this.enabled) {
      return { status: 'no_active_puzzle', entry: null };
    }
    const puzzleId = this.detectActivePuzzle(ctx);
    if (!puzzleId) {
      return { status: 'no_active_puzzle', entry: null };
    }

    const maxLevel = HINT_PUZZLE_MAX_LEVELS[puzzleId];
    const current = this.levels[puzzleId];

    if (current >= maxLevel) {
      return {
        status: 'max_reached',
        entry: {
          itemId: makeHintItemId(puzzleId, maxLevel),
          puzzleId,
          level: maxLevel,
          maxLevel,
          inventoryItem: buildHintInventoryItem(puzzleId, maxLevel),
        },
      };
    }

    const nextLevel = Math.min(maxLevel, current + 1);
    this.levels[puzzleId] = nextLevel;
    this.totalHintsUsed += 1;

    return {
      status: 'granted',
      entry: {
        itemId: makeHintItemId(puzzleId, nextLevel),
        puzzleId,
        level: nextLevel,
        maxLevel,
        inventoryItem: buildHintInventoryItem(puzzleId, nextLevel),
      },
    };
  }
}
