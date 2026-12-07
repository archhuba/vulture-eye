export const SAVE_STORAGE_KEY = 'cheshm_karkas_save_v1';
const LOOP_COUNT_STORAGE_KEY = 'cheshm_karkas_loop_count_v1';

export type SaveActNumber = 1 | 2 | 3 | 4;

export interface CheckpointSaveData {
  version: 1;
  act: SaveActNumber;
  checkpointId: string;
  checkpointLabel: {
    fa: string;
    en: string;
  };
  playerPosition: {
    x: number;
    y: number;
    z: number;
  };
  playerRotationY: number;
  inventory: string[];
  cluesRead: string[];
  puzzlesSolved: string[];
  lanternOn: boolean;
  loopCount: number;
  hasPlayedLivingroomNarrator?: boolean;
  kitchenOpenContainers?: string[];
  accumulatedPlayTimeSeconds: number;
  totalHintsUsed: number;
  hintsEnabled: boolean;
  heartConditionMode: boolean;
  studyArchiveComplete?: boolean;
  chessSolved?: boolean;
  updatedAt: string;
}

export interface SaveCheckpointInput {
  act: SaveActNumber;
  checkpointId: string;
  checkpointLabel: {
    fa: string;
    en: string;
  };
  playerPosition: {
    x: number;
    y: number;
    z: number;
  };
  playerRotationY: number;
  inventory: string[];
  cluesRead: string[];
  puzzlesSolved: string[];
  lanternOn: boolean;
  loopCount?: number;
  hasPlayedLivingroomNarrator?: boolean;
  kitchenOpenContainers?: string[];
  accumulatedPlayTimeSeconds?: number;
  totalHintsUsed?: number;
  hintsEnabled?: boolean;
  heartConditionMode?: boolean;
  studyArchiveComplete?: boolean;
  chessSolved?: boolean;
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((item) => typeof item === 'string');
}

function parseAndValidateSave(raw: string | null): CheckpointSaveData | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CheckpointSaveData>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.version !== 1) return null;
    if (parsed.act !== 1 && parsed.act !== 2 && parsed.act !== 3 && parsed.act !== 4) {
      return null;
    }
    if (typeof parsed.checkpointId !== 'string' || !parsed.checkpointId.trim()) {
      return null;
    }
    if (
      !parsed.checkpointLabel ||
      typeof parsed.checkpointLabel.fa !== 'string' ||
      typeof parsed.checkpointLabel.en !== 'string'
    ) {
      return null;
    }
    if (
      !parsed.playerPosition ||
      !isFiniteNum(parsed.playerPosition.x) ||
      !isFiniteNum(parsed.playerPosition.y) ||
      !isFiniteNum(parsed.playerPosition.z)
    ) {
      return null;
    }
    if (!isFiniteNum(parsed.playerRotationY)) {
      return null;
    }
    if (
      !isStringArray(parsed.inventory) ||
      !isStringArray(parsed.cluesRead) ||
      !isStringArray(parsed.puzzlesSolved)
    ) {
      return null;
    }

    const loopCount =
      isFiniteNum(parsed.loopCount) && parsed.loopCount >= 0
        ? Math.floor(parsed.loopCount)
        : 0;
    const accumulatedPlayTimeSeconds =
      isFiniteNum(parsed.accumulatedPlayTimeSeconds) &&
      parsed.accumulatedPlayTimeSeconds >= 0
        ? parsed.accumulatedPlayTimeSeconds
        : 0;
    const totalHintsUsed =
      isFiniteNum(parsed.totalHintsUsed) && parsed.totalHintsUsed >= 0
        ? Math.floor(parsed.totalHintsUsed)
        : 0;

    return {
      version: 1,
      act: parsed.act,
      checkpointId: parsed.checkpointId,
      checkpointLabel: {
        fa: parsed.checkpointLabel.fa,
        en: parsed.checkpointLabel.en,
      },
      playerPosition: {
        x: parsed.playerPosition.x,
        y: parsed.playerPosition.y,
        z: parsed.playerPosition.z,
      },
      playerRotationY: parsed.playerRotationY,
      inventory: [...parsed.inventory],
      cluesRead: [...parsed.cluesRead],
      puzzlesSolved: [...parsed.puzzlesSolved],
      lanternOn: Boolean(parsed.lanternOn),
      loopCount,
      hasPlayedLivingroomNarrator: Boolean(parsed.hasPlayedLivingroomNarrator),
      kitchenOpenContainers: isStringArray(parsed.kitchenOpenContainers)
        ? [...parsed.kitchenOpenContainers]
        : [],
      accumulatedPlayTimeSeconds,
      totalHintsUsed,
      hintsEnabled: typeof parsed.hintsEnabled === 'boolean' ? parsed.hintsEnabled : true,
      heartConditionMode:
        typeof parsed.heartConditionMode === 'boolean' ? parsed.heartConditionMode : false,
      studyArchiveComplete:
        typeof parsed.studyArchiveComplete === 'boolean'
          ? parsed.studyArchiveComplete
          : undefined,
      chessSolved:
        typeof parsed.chessSolved === 'boolean' ? parsed.chessSolved : undefined,
      updatedAt:
        typeof parsed.updatedAt === 'string' && parsed.updatedAt
          ? parsed.updatedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

class SaveManager {
  public getValidSave(): CheckpointSaveData | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
      return parseAndValidateSave(raw);
    } catch {
      return null;
    }
  }

  public hasValidSave(): boolean {
    return this.getValidSave() !== null;
  }

  public getLoopCount(): number {
    if (typeof window === 'undefined') return 0;
    const currentSave = this.getValidSave();
    if (currentSave && currentSave.loopCount > 0) {
      return currentSave.loopCount;
    }
    try {
      const storedLoop = window.localStorage.getItem(LOOP_COUNT_STORAGE_KEY);
      const parsed = storedLoop ? Number.parseInt(storedLoop, 10) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  }

  private setPersistedLoopCount(loopCount: number): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        LOOP_COUNT_STORAGE_KEY,
        String(Math.max(0, Math.floor(loopCount))),
      );
    } catch {
      // Ignore storage quota errors
    }
  }

  public saveCheckpoint(input: SaveCheckpointInput): CheckpointSaveData {
    const existingSave = this.getValidSave();
    const loopCount =
      typeof input.loopCount === 'number' && Number.isFinite(input.loopCount)
        ? Math.max(0, Math.floor(input.loopCount))
        : this.getLoopCount();
    const accumulatedPlayTimeSeconds =
      isFiniteNum(input.accumulatedPlayTimeSeconds) &&
      input.accumulatedPlayTimeSeconds >= 0
        ? Number(input.accumulatedPlayTimeSeconds.toFixed(2))
        : (existingSave?.accumulatedPlayTimeSeconds ?? 0);
    const totalHintsUsed =
      isFiniteNum(input.totalHintsUsed) && input.totalHintsUsed >= 0
        ? Math.floor(input.totalHintsUsed)
        : (existingSave?.totalHintsUsed ?? 0);
    const hintsEnabled =
      typeof input.hintsEnabled === 'boolean'
        ? input.hintsEnabled
        : (existingSave?.hintsEnabled ?? true);
    const heartConditionMode =
      typeof input.heartConditionMode === 'boolean'
        ? input.heartConditionMode
        : (existingSave?.heartConditionMode ?? false);
    const studyArchiveComplete =
      typeof input.studyArchiveComplete === 'boolean'
        ? input.studyArchiveComplete
        : existingSave?.studyArchiveComplete;
    const chessSolved =
      typeof input.chessSolved === 'boolean'
        ? input.chessSolved
        : existingSave?.chessSolved;

    const payload: CheckpointSaveData = {
      version: 1,
      act: input.act,
      checkpointId: input.checkpointId,
      checkpointLabel: {
        fa: input.checkpointLabel.fa,
        en: input.checkpointLabel.en,
      },
      playerPosition: {
        x: Number(input.playerPosition.x.toFixed(3)),
        y: Number(input.playerPosition.y.toFixed(3)),
        z: Number(input.playerPosition.z.toFixed(3)),
      },
      playerRotationY: Number(input.playerRotationY.toFixed(4)),
      inventory: Array.from(new Set(input.inventory)),
      cluesRead: Array.from(new Set(input.cluesRead)),
      puzzlesSolved: Array.from(new Set(input.puzzlesSolved)),
      lanternOn: Boolean(input.lanternOn),
      loopCount,
      hasPlayedLivingroomNarrator: Boolean(input.hasPlayedLivingroomNarrator),
      kitchenOpenContainers: Array.isArray(input.kitchenOpenContainers)
        ? Array.from(new Set(input.kitchenOpenContainers))
        : [],
      accumulatedPlayTimeSeconds,
      totalHintsUsed,
      hintsEnabled,
      heartConditionMode,
      studyArchiveComplete,
      chessSolved,
      updatedAt: new Date().toISOString(),
    };

    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
        this.setPersistedLoopCount(loopCount);
      } catch {
        // Ignore private-browsing / quota errors
      }
    }

    return payload;
  }

  public markLivingroomNarratorPlayed(): void {
    if (typeof window === 'undefined') return;
    const current = this.getValidSave();
    if (!current || current.hasPlayedLivingroomNarrator) return;
    const updated: CheckpointSaveData = {
      ...current,
      hasPlayedLivingroomNarrator: true,
      puzzlesSolved: current.puzzlesSolved.includes('act1_livingroom_narrator_played')
        ? current.puzzlesSolved
        : [...current.puzzlesSolved, 'act1_livingroom_narrator_played'],
      updatedAt: new Date().toISOString(),
    };
    try {
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore private-browsing / quota errors
    }
  }

  public updateKitchenOpenContainers(openIds: readonly string[]): void {
    if (typeof window === 'undefined') return;
    const current = this.getValidSave();
    if (!current) return;
    const updated: CheckpointSaveData = {
      ...current,
      kitchenOpenContainers: Array.from(new Set(openIds)),
      updatedAt: new Date().toISOString(),
    };
    try {
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore private-browsing / quota errors
    }
  }

  /**
   * Clears the active mid-game checkpoint (e.g. on Ending 1 Awakening or when confirming New Game).
   */
  public clearCheckpoint(resetLoopCount = false): void {
    if (typeof window === 'undefined') return;
    const currentLoopCount = this.getLoopCount();
    try {
      window.localStorage.removeItem(SAVE_STORAGE_KEY);
      if (resetLoopCount) {
        window.localStorage.removeItem(LOOP_COUNT_STORAGE_KEY);
      } else {
        this.setPersistedLoopCount(currentLoopCount);
      }
    } catch {
      // Ignore storage errors
    }
  }

  /**
   * Called when choosing "Continue" on Ending 2 (Denial / Eternal Loop):
   * Increments loopCount and resets the saved checkpoint to Act 1 — The Living Room.
   */
  public incrementLoopAndResetToAct1(options?: {
    hintsEnabled?: boolean;
    heartConditionMode?: boolean;
  }): CheckpointSaveData {
    const existing = this.getValidSave();
    const nextLoopCount = this.getLoopCount() + 1;
    this.setPersistedLoopCount(nextLoopCount);
    return this.saveCheckpoint({
      act: 1,
      checkpointId: 'act1_start',
      checkpointLabel: {
        fa: 'پرده ۱ — اتاق نشیمن',
        en: 'Act 1 — The Living Room',
      },
      playerPosition: { x: 0.25, y: 1.7, z: 0.75 },
      playerRotationY: 0.14,
      inventory: [],
      cluesRead: [],
      puzzlesSolved: [],
      lanternOn: false,
      loopCount: nextLoopCount,
      hasPlayedLivingroomNarrator: false,
      accumulatedPlayTimeSeconds: 0,
      totalHintsUsed: 0,
      hintsEnabled: options?.hintsEnabled ?? existing?.hintsEnabled ?? true,
      heartConditionMode:
        options?.heartConditionMode ?? existing?.heartConditionMode ?? false,
      studyArchiveComplete: false,
      chessSolved: false,
    });
  }
}

export const saveManager = new SaveManager();
