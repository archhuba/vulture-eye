import { parseHintItemId } from './hintSystem';
import type { HintPuzzleId, InventoryItem, LanternMode } from '../types';

export type InventoryItemId = InventoryItem['id'];

function createInitialInventory(): InventoryItem[] {
  return [
    {
      id: 'brass_lantern',
      nameFa: 'فانوس برنجی',
      nameEn: 'Brass Lantern',
      descFa: 'فانوس نفتی شاتر‌دار',
      descEn: 'Shuttered oil lantern',
      collected: true,
    },
    {
      id: 'clue_photo',
      nameFa: 'قاب عکس کهنه',
      nameEn: 'Old Portrait Frame',
      descFa: 'پرتره با اعداد پشت قاب',
      descEn: 'Portrait with scratched digits',
      collected: false,
    },
    {
      id: 'clue_prescription',
      nameFa: 'نسخه پزشکی',
      nameEn: 'Medical Prescription',
      descFa: 'نسخه مچاله‌شده کشو',
      descEn: 'Crumpled clinical slip',
      collected: false,
    },
    {
      id: 'smoked_lens',
      nameFa: 'عدسی شیشه دودی',
      nameEn: 'Smoked Glass Lens',
      descFa: 'شیشه دودی مخصوص فانوس',
      descEn: 'Smoked lens for the brass lantern',
      collected: false,
    },
    {
      id: 'brass_oil_can',
      nameFa: 'روغن‌دان برنجی چراغ',
      nameEn: 'Brass Lamp Oil Can',
      descFa: 'ظرف برنجی پر از روغن چراغ',
      descEn: 'Brass can filled with lamp oil',
      collected: false,
    },
    {
      id: 'study_doctor_note',
      nameFa: 'برگه مچاله روی میز',
      nameEn: 'Crumpled Desk Slip',
      descFa: 'برگ پیگیری بیمارستان رازی',
      descEn: 'Razi Hospital follow-up slip',
      collected: false,
    },
    {
      id: 'archive_ledger',
      nameFa: 'دفترچه بایگانی',
      nameEn: 'Archive Ledger',
      descFa: 'دفترچه چرمی با نشان کرکس',
      descEn: 'Vulture-marked archive ledger',
      collected: false,
    },
    {
      id: 'rusty_kitchen_key',
      nameFa: 'کلید زنگ‌زده آشپزخانه',
      nameEn: 'Rusty Kitchen Key',
      descFa: 'کلید آهنی درِ آشپزخانه قدیمی',
      descEn: 'Corroded key for the Old Kitchen',
      collected: false,
    },
    {
      id: 'crimson_morse_book',
      nameFa: 'کتاب زرشکی میان‌تهی',
      nameEn: 'Hollowed Crimson Book',
      descFa: 'کتاب چرمی زرشکی با محفظه‌ی پنهان درون صفحات',
      descEn: 'Crimson leather book with a hollowed inner compartment',
      collected: false,
    },
    {
      id: 'morse_cassette_tape',
      nameFa: 'نوار کاست صوتی',
      nameEn: 'Audio Cassette Tape',
      descFa: 'نوار کاست صوتی قدیمی؛ برای پخش در رادیوی آشپزخانه',
      descEn: 'Old audio cassette tape for the kitchen table radio',
      collected: false,
    },
    {
      id: 'morse_code_guide',
      nameFa: 'برگه راهنمای کد مورس',
      nameEn: 'Morse Code Cipher Sheet',
      descFa: 'جدول ترجمه بوق‌های کوتاه (·) و بلند (—) کد مورس برای ارقام ۰ تا ۹',
      descEn: 'Reference sheet decoding short (·) and long (—) Morse beeps into digits 0–9',
      collected: false,
    },
    {
      id: 'iron_crowbar',
      nameFa: 'دیلم آهنی',
      nameEn: 'Iron Crowbar',
      descFa: 'دیلم آهنی سنگین برای کندن توری زنگ‌زده چاه ظرفشویی',
      descEn: 'Heavy forged iron crowbar for prying rusted grates',
      collected: false,
    },
    {
      id: 'brass_stairwell_key',
      nameFa: 'کلید برنجی راه‌پله',
      nameEn: 'Brass Stairwell Key',
      descFa: 'کلید برنجی سنگین برای باز کردن درِ راه‌پله زیرزمین در راهرو',
      descEn: 'Heavy brass key that unlocks the Basement Stairwell Door',
      collected: false,
    },
  ];
}

export class InventorySystem {
  private items: InventoryItem[] = createInitialInventory();
  private open = false;
  private _lanternMode: LanternMode = 2;
  private _lanternAssembled = false;
  private _kitchenDoorUnlocked = false;

  public get isOpen(): boolean {
    return this.open;
  }

  public setOpen(open: boolean): void {
    this.open = open;
  }

  public toggleOpen(): boolean {
    this.open = !this.open;
    return this.open;
  }

  public get lanternMode(): LanternMode {
    return this._lanternMode;
  }

  public get lanternAssembled(): boolean {
    return this._lanternAssembled;
  }

  public cycleLanternMode(): LanternMode {
    if (!this._lanternAssembled) {
      this._lanternMode = this._lanternMode === 0 ? 2 : 0;
    } else {
      this._lanternMode = ((this._lanternMode + 1) % 3) as LanternMode;
    }
    return this._lanternMode;
  }

  public setLanternMode(mode: LanternMode): 'changed' | 'unchanged' | 'locked' {
    if (mode === 1 && !this._lanternAssembled) {
      return 'locked';
    }
    if (this._lanternMode === mode) {
      return 'unchanged';
    }
    this._lanternMode = mode;
    return 'changed';
  }

  public hasItem(id: InventoryItemId): boolean {
    return Boolean(this.items.find((i) => i.id === id && i.collected));
  }

  public canCollectItem(id: string): boolean {
    const entry = this.items.find((i) => i.id === id);
    return Boolean(entry && !entry.collected);
  }

  public collectItem(id: string): boolean {
    const entry = this.items.find((i) => i.id === id);
    if (!entry || entry.collected) return false;
    entry.collected = true;
    return true;
  }

  public collectItems(ids: readonly InventoryItemId[]): void {
    for (let i = 0; i < this.items.length; i++) {
      if (ids.includes(this.items[i].id)) {
        this.items[i].collected = true;
      }
    }
  }

  public consumeItems(ids: readonly InventoryItemId[]): void {
    for (let i = 0; i < this.items.length; i++) {
      if (ids.includes(this.items[i].id)) {
        this.items[i].collected = false;
      }
    }
  }

  public addDynamicItem(item: InventoryItem): boolean {
    const existing = this.items.find((i) => i.id === item.id);
    if (existing) {
      if (existing.collected) return false;
      existing.collected = true;
      return true;
    }
    this.items.push({ ...item, collected: true });
    return true;
  }

  public removeDynamicHintItems(): void {
    this.items = this.items.filter((i) => !i.isHintPaper);
  }

  public removeHintItemsForPuzzle(puzzleId: HintPuzzleId): string[] {
    const removedIds: string[] = [];
    this.items = this.items.filter((item) => {
      if (!item.isHintPaper) return true;
      const parsed = parseHintItemId(item.id);
      if (parsed && parsed.puzzleId === puzzleId) {
        removedIds.push(item.id);
        return false;
      }
      return true;
    });
    return removedIds;
  }

  public canAssembleLantern(): boolean {
    return (
      !this._lanternAssembled &&
      this.hasItem('smoked_lens') &&
      this.hasItem('brass_oil_can')
    );
  }

  public tryAssembleLantern(): boolean {
    if (!this.canAssembleLantern()) return false;
    this._lanternAssembled = true;
    this._lanternMode = 1;
    // Consume smoked lens and lamp oil can into the assembled brass lantern
    this.consumeItems(['smoked_lens', 'brass_oil_can']);
    return true;
  }

  public hasStudyExitItems(): boolean {
    return this.hasItem('rusty_kitchen_key') && this.hasItem('crimson_morse_book');
  }

  public hasKitchenKey(): boolean {
    return this.hasItem('rusty_kitchen_key');
  }

  public hasCrowbar(): boolean {
    return this.hasItem('iron_crowbar');
  }

  public hasStairwellKey(): boolean {
    return this.hasItem('brass_stairwell_key');
  }

  public isKitchenDoorUnlocked(): boolean {
    return this._kitchenDoorUnlocked;
  }

  public tryUnlockKitchenDoor(): { allowed: boolean; justUnlocked: boolean } {
    if (!this._kitchenDoorUnlocked && !this.hasKitchenKey()) {
      return { allowed: false, justUnlocked: false };
    }
    const justUnlocked = !this._kitchenDoorUnlocked;
    this._kitchenDoorUnlocked = true;
    return { allowed: true, justUnlocked };
  }

  public getSnapshot(): InventoryItem[] {
    return this.items.map((i) => ({ ...i }));
  }
}
