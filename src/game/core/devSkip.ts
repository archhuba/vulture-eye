import type { CheshmEngine } from '../CheshmEngine';
import type { CollectedScrapsMask } from '../jigsawStage';
import type { GamePhase } from '../types';
import type { ZoneManager } from '../zoneManager';
import type { InventorySystem } from './inventorySystem';

interface DevSkipEngineTarget {
  phase: GamePhase;
  container: HTMLElement;
  audio: {
    playLockOpen: () => void;
    showSubtitle: (speaker: string, text: string, durationMs?: number) => void;
  };
  lantern: {
    setBlackout: (blackout: boolean) => void;
  };
  oldManRig: {
    setActive: (active: boolean) => void;
  };
  zoneManager: ZoneManager;
  inventorySystem: InventorySystem;
  room: {
    openLockedBox: () => void;
    setMirrorSpotIntensity: (v: number) => void;
    setMirrorVultureOpacity: (v: number) => void;
    setRoomBlackout: (b: boolean) => void;
    setCurtainsClosed: (b: boolean) => void;
    setDoorAjar: (b: boolean) => void;
    setDoorWideOpen: (b: boolean) => void;
    setHallwayVisible: (b: boolean) => void;
    isStudyDoorOpen: () => boolean;
    toggleStudyDoor: () => boolean;
    isKitchenDoorOpen: () => boolean;
    toggleKitchenDoor: () => boolean;
  };
  study: {
    collectArchiveLedger: () => void;
    collectScrap: (id: 'study_scrap_1' | 'study_scrap_2' | 'study_scrap_3') => void;
    unlockHollowBook: () => void;
    collectHollowBook: () => void;
    hideNoteMesh: () => void;
    explodeBulb2: () => void;
  };
  boxUnlocked: boolean;
  canvasPuzzle?: { forceSolve: () => void };
  tvArmed: boolean;
  tvTriggered: boolean;
  climaxState: 'idle' | 'pre_beat' | 'blackout' | 'done';
  doorSecretDiscovered: boolean;
  doorUnlocked: boolean;
  doorWideOpen: boolean;
  doctorNameDiscovered: boolean;
  studyBulb2Exploded: boolean;
  pendingBulbExplosion: boolean;
  archiveLedgerCollected: boolean;
  collectedScraps: CollectedScrapsMask;
  studyScrapsCollected: number;
  jigsawSolved: boolean;
  jigsawCriticalConnected: boolean;
  jigsawKeyRowConnected: boolean;
  jigsawSolvedVoPlayed: boolean;
  hollowBookCollected: boolean;
  studyPermanentlyLocked: boolean;
  studyDisposed: boolean;
  jigsawAvailableCount: number;
  jigsawSnappedCount: number;
  pushHudSnapshot: (force?: boolean) => void;
}

function showDevToast(container: HTMLElement, message: string): void {
  const existing = container.querySelector('[data-dev-skip-toast="1"]');
  if (existing && existing.parentNode) {
    existing.parentNode.removeChild(existing);
  }

  const toast = document.createElement('div');
  toast.setAttribute('data-dev-skip-toast', '1');
  toast.dir = 'ltr';
  toast.textContent = message;
  toast.className =
    'pointer-events-none fixed top-4 left-4 z-50 border border-amber-400/50 bg-black/85 px-3 py-1.5 font-mono text-xs font-medium tracking-wide text-amber-200 shadow-lg transition-opacity duration-300';
  container.appendChild(toast);

  window.setTimeout(() => {
    toast.style.opacity = '0';
    window.setTimeout(() => {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 320);
  }, 2200);
}

/**
 * Self-contained developer debug helper (F9 in DEV) to unlock all early items,
 * complete Act 1 & Act 2 progression flags, and open Hallway doors for testing.
 */
export function triggerDevActSkip(engine: CheshmEngine): void {
  const e = engine as unknown as DevSkipEngineTarget;
  if (e.phase !== 'playing' && e.phase !== 'paused') {
    console.info('[DEV] Enter gameplay before pressing F9 to skip Act 1 & 2.');
    return;
  }

  // 1. Grant all required early items, assemble Smoked Lantern, and grant all keys
  e.inventorySystem.collectItems(['smoked_lens', 'brass_oil_can']);
  e.inventorySystem.tryAssembleLantern();
  e.inventorySystem.collectItems([
    'clue_photo',
    'clue_prescription',
    'study_doctor_note',
    'archive_ledger',
    'rusty_kitchen_key',
    'crimson_morse_book',
    'iron_crowbar',
    'brass_stairwell_key',
  ]);
  e.inventorySystem.tryUnlockKitchenDoor();

  // Keep Study walkable during dev testing instead of triggering auto-slam-lock on exit
  e.inventorySystem.hasStudyExitItems = () => false;

  // 2. Mark Act 1 Living Room puzzles completed & clear climax/blackout if active
  e.canvasPuzzle?.forceSolve();
  e.boxUnlocked = true;
  e.room.openLockedBox();
  e.tvTriggered = true;
  e.tvArmed = false;
  e.climaxState = 'done';
  e.oldManRig.setActive(false);
  e.room.setMirrorSpotIntensity(0);
  e.room.setMirrorVultureOpacity(0);
  e.room.setRoomBlackout(false);
  e.room.setCurtainsClosed(false);
  e.lantern.setBlackout(false);

  e.doorSecretDiscovered = true;
  e.doorUnlocked = true;
  e.doorWideOpen = true;
  e.room.setDoorAjar(true);
  e.room.setDoorWideOpen(true);
  e.room.setHallwayVisible(true);

  // 3. Mark Act 2 Study puzzles completed while leaving Study accessible
  e.doctorNameDiscovered = true;
  e.studyBulb2Exploded = true;
  e.pendingBulbExplosion = false;
  e.archiveLedgerCollected = true;
  e.collectedScraps = { scrap1: true, scrap2: true, scrap3: true };
  e.studyScrapsCollected = 3;
  e.jigsawSolved = true;
  e.jigsawCriticalConnected = true;
  e.jigsawKeyRowConnected = true;
  e.jigsawSolvedVoPlayed = true;
  e.hollowBookCollected = true;
  e.studyPermanentlyLocked = false;
  e.jigsawAvailableCount = Math.max(e.jigsawAvailableCount, 9);
  e.jigsawSnappedCount = Math.max(e.jigsawSnappedCount, 9);

  if (!e.studyDisposed) {
    e.zoneManager.setZoneActive('study', true);
    e.study.hideNoteMesh();
    e.study.explodeBulb2();
    e.study.collectArchiveLedger();
    e.study.collectScrap('study_scrap_1');
    e.study.collectScrap('study_scrap_2');
    e.study.collectScrap('study_scrap_3');
    e.study.unlockHollowBook();
    e.study.collectHollowBook();
    if (!e.room.isStudyDoorOpen()) {
      e.room.toggleStudyDoor();
    }
  }

  // 4. Activate Hallway & Kitchen zones and open Hallway -> Kitchen door
  e.zoneManager.setZoneActive('hallway', true);
  e.zoneManager.setZoneActive('kitchen', true);
  if (!e.room.isKitchenDoorOpen()) {
    e.room.toggleKitchenDoor();
  }

  e.audio.playLockOpen();
  e.pushHudSnapshot(true);

  console.info('[DEV] Act 1 & 2 Skipped');
  showDevToast(e.container, '[DEV] Act 1 & 2 Skipped');
}
