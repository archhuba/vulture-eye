import * as THREE from 'three';
import type { AudioManager } from '../audio';
import type { KitchenRoomResult } from '../kitchenBuilder';
import { KITCHEN_STEP2_COPY } from '../kitchen/kitchenCopy';
import { COPY } from '../localization';
import type { Act1RoomResult } from '../roomBuilder';
import type { StudyRoomResult } from '../studyBuilder';
import type { ZoneManager } from '../zoneManager';
import type {
  GamePhase,
  HoveredPropInfo,
  Inspect3DItemId,
  Language,
  PropId,
} from '../types';
import type { InventorySystem } from './inventorySystem';

export interface HoverPromptContext {
  phase: GamePhase;
  isBlackout: boolean;
  language: Language;
  canAssembleLantern: boolean;
  doorUnlocked: boolean;
  doorWideOpen: boolean;
  hallwaySlamTriggered: boolean;
  archiveLedgerCollected: boolean;
  studyPermanentlyLocked: boolean;
  isStudyDoorOpen: boolean;
  isKitchenDoorUnlocked: boolean;
  hasKitchenKey: boolean;
  isKitchenDoorOpen: boolean;
  kitchenClockSolved: boolean;
  kitchenRadioHasTape?: boolean;
  hasCassetteTape?: boolean;
  kitchenCrowbarAvailable: boolean;
  hasCrowbar: boolean;
  kitchenSinkGratePried: boolean;
  kitchenSinkPryingActive?: boolean;
  kitchenStairwellKeyTaken: boolean;
  isStairwellDoorUnlocked: boolean;
  isStairwellDoorOpen: boolean;
  isBedroomDoorOpen: boolean;
  isKitchenContainerOpen?: (containerId: string) => boolean;
}

export interface InteractionDispatchContext {
  phase: GamePhase;
  language: Language;
  audio: AudioManager;
  room: Act1RoomResult;
  study: StudyRoomResult;
  kitchen: KitchenRoomResult;
  zoneManager: ZoneManager;
  inventorySystem: InventorySystem;
  boxUnlocked: boolean;
  canvasPuzzleSolved: boolean;
  tvTriggered: boolean;
  doorUnlocked: boolean;
  doorWideOpen: boolean;
  hallwaySlamTriggered: boolean;
  studyPermanentlyLocked: boolean;
  studyDisposed: boolean;
  studyEnteredVoPlayed: boolean;
  archiveLedgerCollected: boolean;
  studyScrapsCollected: number;
  jigsawSolved: boolean;
  jigsawCriticalConnected: boolean;
  hollowBookCollected: boolean;
  open3DInspection: (itemId: Inspect3DItemId, fromInventory?: boolean) => void;
  openLockbox: () => void;
  openJigsawPuzzle: () => void;
  openKitchenClock: () => void;
  onInteractKitchenRadio: () => void;
  onToggleKitchenContainer: (containerId: string) => void;
  onCollectMorseGuide: () => void;
  onCollectKitchenCrowbar: () => void;
  onPryKitchenSinkGrate: () => void;
  onCollectStairwellKey: () => void;
  triggerTVOn: () => void;
  onOpenHallwayDoorWide: () => void;
  onCollectArchiveLedger: () => void;
  onCollectStudyScrap: (propId: 'study_scrap_1' | 'study_scrap_2' | 'study_scrap_3') => void;
  onCollectHollowBook: () => void;
  onPullWrongBook: (wrongBookIndex: number) => void;
  onInteractStairwellDoor: () => void;
  onInteractBedroomDoor: () => void;
  pushHudSnapshot: () => void;
}

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
function toPersianDigits(n: number): string {
  return String(n).replace(/\d/g, (d) => FA_DIGITS[Number(d)] ?? d);
}

function formatShelfBookLabel(
  language: Language,
  shelfNum: number,
  tierNum: number,
  bookNum: number,
): string {
  if (language === 'fa') {
    return `قفسه ${toPersianDigits(shelfNum)} · طبقه ${toPersianDigits(tierNum)} · کتاب ${toPersianDigits(bookNum)}`;
  }
  return `Bookshelf ${shelfNum} · Shelf ${tierNum} · Book ${bookNum}`;
}

export class InteractionSystem {
  private raycaster = new THREE.Raycaster();
  private centerNDC = new THREE.Vector2(0, 0);
  private _hoveredProp: HoveredPropInfo | null = null;
  private _hoveredObject: THREE.Object3D | null = null;
  private lastRaycastTime = 0;

  constructor(maxRange = 2.0) {
    // Strict interaction distance limit on raycast layer 1
    this.raycaster.layers.set(1);
    this.raycaster.far = maxRange;
  }

  public get hoveredProp(): HoveredPropInfo | null {
    return this._hoveredProp;
  }

  public clearHover(): void {
    this._hoveredProp = null;
    this._hoveredObject = null;
  }

  public refreshHoveredPropLabel(language: Language): void {
    if (!this._hoveredProp) return;
    if (this._hoveredProp.id === 'study_wrong_book' && this._hoveredObject) {
      const { bookShelfNum, bookTierNum, bookNum } = this._hoveredObject.userData;
      if (
        typeof bookShelfNum === 'number' &&
        typeof bookTierNum === 'number' &&
        typeof bookNum === 'number'
      ) {
        this._hoveredProp = {
          id: 'study_wrong_book',
          label: formatShelfBookLabel(language, bookShelfNum, bookTierNum, bookNum),
          hint: COPY[language].props.study_hollow_book.inspectHint,
        };
        return;
      }
    }
    const copy = COPY[language].props[this._hoveredProp.id];
    if (copy) {
      this._hoveredProp = {
        id: this._hoveredProp.id,
        label: copy.name,
        hint: copy.inspectHint,
      };
    }
  }

  public updateRaycast(
    nowMs: number,
    camera: THREE.Camera,
    interactables: THREE.Object3D[],
    ctx: HoverPromptContext,
  ): boolean {
    if (ctx.phase !== 'playing') {
      this._hoveredObject = null;
      if (this._hoveredProp !== null) {
        this._hoveredProp = null;
        return true;
      }
      return false;
    }

    if (nowMs - this.lastRaycastTime < 60) return false;
    this.lastRaycastTime = nowMs;

    this.raycaster.setFromCamera(this.centerNDC, camera);
    const hits = this.raycaster.intersectObjects(interactables, false);

    let nextProp: HoveredPropInfo | null = null;
    let nextObj: THREE.Object3D | null = null;
    if (hits.length > 0 && !ctx.isBlackout) {
      const hitObj = hits[0].object;
      const propId = hitObj.userData.propId as PropId | undefined;
      if (propId) {
        const langCopy = COPY[ctx.language];
        const copy = langCopy.props[propId];
        if (copy) {
          let hint = copy.inspectHint;
          if (propId === 'workbench' && ctx.canAssembleLantern) {
            hint = langCopy.workbenchAssembleHint;
          } else if (
            propId === 'hallway_door' &&
            ctx.doorUnlocked &&
            !ctx.doorWideOpen &&
            !ctx.hallwaySlamTriggered
          ) {
            hint = langCopy.doorAjarHint;
          } else if (propId === 'study_desk' && ctx.archiveLedgerCollected) {
            hint = langCopy.studyDeskJigsawHint;
          } else if (propId === 'hall_study_door') {
            hint = ctx.studyPermanentlyLocked
              ? langCopy.studyDoorLockedHint
              : ctx.isStudyDoorOpen
                ? langCopy.studyDoorCloseHint
                : langCopy.studyDoorOpenHint;
          } else if (propId === 'hall_kitchen_door') {
            if (ctx.isKitchenDoorUnlocked) {
              hint = ctx.isKitchenDoorOpen
                ? langCopy.kitchenDoorCloseHint
                : langCopy.kitchenDoorOpenHint;
            } else if (ctx.hasKitchenKey) {
              hint = langCopy.kitchenDoorUnlockHint;
            }
          } else if (propId === 'hall_stairwell_door') {
            if (ctx.isStairwellDoorUnlocked) {
              hint = ctx.isStairwellDoorOpen
                ? langCopy.kitchenDoorCloseHint
                : langCopy.kitchenDoorOpenHint;
            }
          } else if (propId === 'oldman_bedroom_door') {
            hint = ctx.isBedroomDoorOpen
              ? langCopy.kitchenDoorCloseHint
              : langCopy.kitchenDoorOpenHint;
          } else if (propId === 'kitchen_sink_drain') {
            const kCopy = KITCHEN_STEP2_COPY[ctx.language];
            if (ctx.kitchenSinkPryingActive) {
              hint = kCopy.sinkPryingStatus;
            } else if (!ctx.kitchenSinkGratePried && ctx.hasCrowbar) {
              hint = kCopy.sinkPryHint;
            } else if (ctx.kitchenSinkGratePried && !ctx.kitchenStairwellKeyTaken) {
              hint = kCopy.sinkTakeKeyHint;
            }
          }

          let label = copy.name;
          if (propId === 'study_wrong_book') {
            const { bookShelfNum, bookTierNum, bookNum } = hitObj.userData;
            if (
              typeof bookShelfNum === 'number' &&
              typeof bookTierNum === 'number' &&
              typeof bookNum === 'number'
            ) {
              label = formatShelfBookLabel(ctx.language, bookShelfNum, bookTierNum, bookNum);
            }
            hint = langCopy.props.study_hollow_book.inspectHint;
          } else if (propId === 'kitchen_sink_drain') {
            if (ctx.kitchenSinkGratePried && !ctx.kitchenStairwellKeyTaken) {
              label = KITCHEN_STEP2_COPY[ctx.language].stairwellKeyName;
            }
          } else if (propId === 'kitchen_grandfather_clock') {
            const kCopy = KITCHEN_STEP2_COPY[ctx.language];
            const isCrowbarTarget = hitObj.userData.kitchenSubTarget === 'crowbar';
            if (isCrowbarTarget && ctx.kitchenCrowbarAvailable) {
              label = kCopy.pryingToolName;
              hint = kCopy.crowbarPickupHint;
            } else if (!ctx.kitchenClockSolved) {
              hint = kCopy.clockInteractHint;
            } else if (ctx.kitchenCrowbarAvailable) {
              label = kCopy.pryingToolName;
              hint = kCopy.crowbarPickupHint;
            }
          } else if (propId === 'kitchen_radio') {
            const kCopy = KITCHEN_STEP2_COPY[ctx.language];
            label = kCopy.radioTitle;
            hint = ctx.kitchenRadioHasTape
              ? kCopy.radioReplayHint
              : ctx.hasCassetteTape
                ? kCopy.radioInsertTapeHint
                : kCopy.radioNoTapeHint;
          } else if (propId === 'kitchen_drawer') {
            const kCopy = KITCHEN_STEP2_COPY[ctx.language];
            const containerId = hitObj.userData.kitchenContainerId as string | undefined;
            const isOpen = containerId ? Boolean(ctx.isKitchenContainerOpen?.(containerId)) : false;
            label = kCopy.drawerTitle;
            hint = isOpen ? kCopy.drawerCloseHint : kCopy.drawerOpenHint;
          } else if (propId === 'kitchen_cabinet') {
            const kCopy = KITCHEN_STEP2_COPY[ctx.language];
            const containerId = hitObj.userData.kitchenContainerId as string | undefined;
            const isOpen = containerId ? Boolean(ctx.isKitchenContainerOpen?.(containerId)) : false;
            label = kCopy.cabinetTitle;
            hint = isOpen ? kCopy.cabinetCloseHint : kCopy.cabinetOpenHint;
          } else if (propId === 'kitchen_morse_chart') {
            const kCopy = KITCHEN_STEP2_COPY[ctx.language];
            label = kCopy.morseNotebookTitle;
            hint = kCopy.morseGuidePickupHint;
          }

          nextProp = {
            id: propId,
            label,
            hint,
          };
          nextObj = hitObj;
        }
      }
    }

    this._hoveredObject = nextObj;
    if (
      nextProp?.id !== this._hoveredProp?.id ||
      nextProp?.label !== this._hoveredProp?.label ||
      nextProp?.hint !== this._hoveredProp?.hint
    ) {
      this._hoveredProp = nextProp;
      return true;
    }
    return false;
  }

  public interactWithHovered(ctx: InteractionDispatchContext): void {
    if (ctx.phase !== 'playing' || !this._hoveredProp) return;
    const propId = this._hoveredProp.id;
    const langCopy = COPY[ctx.language];

    if (propId === 'drawer_upper' || propId === 'drawer_lower') {
      ctx.room.toggleDrawer(propId);
      ctx.audio.playWoodSlide();
      const propCopy = langCopy.props[propId];
      ctx.audio.showSubtitle(propCopy.name, propCopy.description, 4200);
      return;
    }

    if (propId === 'wardrobe_doors') {
      ctx.room.toggleWardrobe();
      ctx.audio.playWoodSlide();
      const propCopy = langCopy.props[propId];
      ctx.audio.showSubtitle(propCopy.name, propCopy.description, 5200);
      return;
    }

    if (
      propId === 'clue_photo' ||
      propId === 'clue_prescription' ||
      propId === 'brass_oil_can' ||
      propId === 'study_doctor_note' ||
      propId === 'kitchen_counter_note'
    ) {
      ctx.open3DInspection(propId, false);
      return;
    }

    if (propId === 'kitchen_morse_chart') {
      ctx.onCollectMorseGuide();
      return;
    }

    if (propId === 'kitchen_drawer' || propId === 'kitchen_cabinet') {
      const containerId = this._hoveredObject?.userData.kitchenContainerId;
      if (typeof containerId === 'string') {
        ctx.onToggleKitchenContainer(containerId);
      }
      return;
    }

    if (propId === 'kitchen_sink_drain') {
      const sinkState = ctx.kitchen.sinkPuzzle.state;
      if (sinkState.pryingActive) {
        return;
      }
      if (!sinkState.gratePried) {
        if (ctx.inventorySystem.hasCrowbar()) {
          ctx.onPryKitchenSinkGrate();
          return;
        }
        ctx.kitchen.pulseDrainKeyGlint();
        const propCopy = langCopy.props[propId];
        ctx.audio.playInspectChime();
        ctx.audio.showSubtitle(propCopy.name, propCopy.description, 6400);
        return;
      }
      if (!sinkState.stairwellKeyTaken) {
        ctx.onCollectStairwellKey();
        return;
      }
      const propCopy = langCopy.props[propId];
      ctx.audio.showSubtitle(
        propCopy.name,
        KITCHEN_STEP2_COPY[ctx.language].sinkEmptyDesc,
        4500,
      );
      return;
    }

    if (propId === 'kitchen_grandfather_clock') {
      const clockState = ctx.kitchen.clockPuzzle.state;
      if (!clockState.solved) {
        ctx.openKitchenClock();
        return;
      }
      if (clockState.compartmentOpen && !clockState.pryingToolTaken) {
        ctx.onCollectKitchenCrowbar();
        return;
      }
      const kCopy = KITCHEN_STEP2_COPY[ctx.language];
      ctx.audio.playInspectChime();
      ctx.audio.showSubtitle(kCopy.clockTitle, kCopy.clockSolvedDesc, 4800);
      return;
    }

    if (propId === 'kitchen_radio') {
      ctx.onInteractKitchenRadio();
      return;
    }

    if (propId === 'smoked_lens_pickup') {
      ctx.open3DInspection('smoked_lens', false);
      return;
    }

    if (propId === 'locked_box') {
      if (!ctx.boxUnlocked) {
        ctx.openLockbox();
        return;
      }
      const propCopy = langCopy.props[propId];
      ctx.audio.playInspectChime();
      ctx.audio.showSubtitle(propCopy.name, propCopy.description, 4000);
      return;
    }

    if (propId === 'workbench') {
      if (!ctx.inventorySystem.lanternAssembled) {
        if (ctx.inventorySystem.tryAssembleLantern()) {
          ctx.audio.playLanternAssemble();
          ctx.audio.playVO('lens_assembled', ctx.language, 6800);
          // Last Resort TV Trigger: if player never walked near the TV, fire triggerTVOn() right now!
          if (!ctx.tvTriggered) {
            ctx.triggerTVOn();
          }
          ctx.pushHudSnapshot();
          return;
        }
        ctx.audio.playInspectChime();
        ctx.audio.showSubtitle(
          langCopy.props.workbench.name,
          langCopy.workbenchMissingMsg,
          5600,
        );
        return;
      }
    }

    if (propId === 'hallway_door') {
      if (!ctx.doorUnlocked) {
        ctx.audio.playInspectChime();
        const propCopy = langCopy.props[propId];
        const msg = !ctx.canvasPuzzleSolved
          ? ctx.language === 'fa'
            ? 'چهار مدالیونِ روی تابلوهای دیوار هنوز قفلِ رازِ این در را بسته نگه داشته‌اند — به ترتیب بچرخانیدشان.'
            : 'Four circular medallions on the surrounding paintings still seal this door — align them in order.'
          : propCopy.description;
        ctx.audio.showSubtitle(propCopy.name, msg, 5600);
        return;
      }
      if (ctx.hallwaySlamTriggered) {
        ctx.audio.playLockOpen();
        ctx.audio.showSubtitle(
          langCopy.props.hallway_door.name,
          langCopy.doorSlammedDesc,
          4800,
        );
        return;
      }
      if (!ctx.doorWideOpen) {
        ctx.onOpenHallwayDoorWide();
        return;
      }
      ctx.audio.playInspectChime();
      ctx.audio.playVO('door_ajar', ctx.language, 4800);
      return;
    }

    if (propId === 'hall_study_door') {
      if (ctx.studyPermanentlyLocked) {
        ctx.audio.playDialClick();
        ctx.audio.showSubtitle(
          langCopy.narratorSpeaker,
          langCopy.studyDoorLockedDesc,
          4600,
        );
        return;
      }
      const opened = ctx.room.toggleStudyDoor();
      if (opened && !ctx.studyDisposed) {
        ctx.zoneManager.setZoneActive('study', true);
      }
      ctx.audio.playDoorAjarCreak();
      if (opened && !ctx.studyEnteredVoPlayed) {
        const propCopy = langCopy.props[propId];
        ctx.audio.showSubtitle(propCopy.name, propCopy.description, 5200);
      }
      ctx.pushHudSnapshot();
      return;
    }

    if (propId === 'hall_kitchen_door') {
      const { allowed, justUnlocked } = ctx.inventorySystem.tryUnlockKitchenDoor();
      if (allowed) {
        const opened = ctx.room.toggleKitchenDoor();
        if (opened) {
          ctx.zoneManager.setZoneActive('kitchen', true);
          // Disable Study lights/loops while opening/entering the Kitchen to keep mobile FPS high
          if (!ctx.studyDisposed) {
            ctx.zoneManager.setZoneActive('study', false);
          }
        }
        if (justUnlocked) {
          ctx.audio.playVO('kitchen_door_unlocked_ready', ctx.language, 5800);
        }
        ctx.pushHudSnapshot();
        return;
      }
    }

    if (propId === 'hall_stairwell_door') {
      ctx.onInteractStairwellDoor();
      return;
    }

    if (propId === 'oldman_bedroom_door') {
      ctx.onInteractBedroomDoor();
      return;
    }

    if (propId === 'study_archive_ledger' && !ctx.archiveLedgerCollected) {
      ctx.onCollectArchiveLedger();
      return;
    }

    if (
      propId === 'study_scrap_1' ||
      propId === 'study_scrap_2' ||
      propId === 'study_scrap_3'
    ) {
      ctx.onCollectStudyScrap(propId);
      return;
    }

    if (propId === 'study_desk' && ctx.archiveLedgerCollected) {
      ctx.openJigsawPuzzle();
      return;
    }

    if (
      propId === 'study_hollow_book' &&
      (ctx.jigsawSolved || ctx.jigsawCriticalConnected) &&
      !ctx.hollowBookCollected
    ) {
      ctx.onCollectHollowBook();
      return;
    }

    if (
      propId === 'study_wrong_book' &&
      (ctx.jigsawSolved || ctx.jigsawCriticalConnected) &&
      !ctx.hollowBookCollected
    ) {
      const idx = this._hoveredObject?.userData.wrongBookIndex;
      if (typeof idx === 'number') {
        ctx.onPullWrongBook(idx);
      }
      return;
    }

    const propCopy = langCopy.props[propId];
    if (!propCopy) return;
    ctx.audio.playInspectChime();
    ctx.audio.showSubtitle(propCopy.name, propCopy.description, 5500);
  }
}
