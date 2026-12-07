import React, { useEffect, useMemo, useState } from 'react';
import { X, ZoomIn, ZoomOut } from 'lucide-react';
import { formatKeyHint, useKeybinds } from '../game/core/keybinds';
import { parseHintItemId } from '../game/core/hintSystem';
import { COPY } from '../game/localization';
import { ChildDrawingHintPaper, ChildDrawingThumbnail } from './ChildDrawingHintPaper';
import type {
  HintPuzzleId,
  HudSnapshot,
  Inspect3DItemId,
  InventoryItem,
  Language,
} from '../game/types';

interface InventoryNotebookOverlayProps {
  hud: HudSnapshot;
  lang: Language;
  onClose: () => void;
  onUseItem: (id: Inspect3DItemId) => void;
  onDropItem: (id: Inspect3DItemId) => void;
}

const CARD_TILTS = [-2.6, 2.1, -1.4, 2.7, -2.1, 1.5, -2.8, 2.3, -1.7, 1.9, -2.2, 2.4, -1.5];

const DOSSIER_LORE_FA: Record<string, string> = {
  brass_lantern:
    'فانوس برنجیِ قدیمی با شاتر فلزی؛ تنها نور مطمئن در راهروهای تاریک عمارت است، اما شعله‌ی تند آن سایه‌ها را بیدار می‌کند و ضربان قلب را بالا می‌برد.',
  clue_photo:
    'پرتره‌ای ترک‌خورده از ساکنان پیشین عمارت. در پشت قاب چوبی، چند رقمِ خراشیده با ناخن یا تیغ حک شده که به رمز جعبه قفل‌دار اشاره دارد.',
  clue_prescription:
    'نسخه‌ای مچاله‌شده با مهرِ بیمارستان و خطی لرزان؛ نشانه‌هایی از بی‌خوابیِ مزمن، توهم شنیداری و وسواس نسبت به صدای تپش قلب در آن ثبت شده است.',
  smoked_lens:
    'عدسی شیشه‌ایِ دودی و تراش‌خورده که نور تیز فانوس را ملایم و خفه می‌کند تا بدون برانگیختنِ سایه‌ها در تاریکی ببینید.',
  brass_oil_can:
    'روغن‌دان برنجیِ سنگین و پر از روغن چراغ. بوی تند پارافین و دوده‌ی کهنه می‌دهد و برای راه‌اندازی کامل فانوس لازم است.',
  study_doctor_note:
    'برگه‌ی پیگیری بالینیِ بیمارستان رازی که روی میز مطالعه رها شده بود. با برگرداندن و وارونه‌خوانیِ آن، جمله‌ی پنهان آشکار می‌شود.',
  archive_ledger:
    'دفترچه‌ی چرمی بایگانی با نشان کرکس؛ برگه‌های پاره‌شده‌ی آن در اتاق مطالعه پراکنده شده‌اند و چیدن کاملشان نقشه‌ی پرونده را فاش می‌کند.',
  rusty_kitchen_key:
    'کلید آهنیِ زنگ‌زده که از میان کتاب توخالی پیدا شد؛ دندانه‌های زنگارگرفته‌اش دقیقاً با قفل درِ آشپزخانه‌ی قدیمی جفت می‌شود.',
  crimson_morse_book:
    'جلد زرشکیِ ضخیم که صفحات داخلی‌اش به‌دقت خالی شده‌اند تا محفظه‌ای پنهان برای نگهداری اشیای مخفی بسازند. می‌توانید دوباره آن را باز و بررسی کنید.',
  morse_cassette_tape:
    'نوار کاست مغناطیسی قدیمی بدون برچسب که درون کتاب میان‌تهی پنهان شده بود؛ در رادیوی روی میز آشپزخانه قابل پخش است.',
  morse_code_guide:
    'برگه‌ی زردشده‌ای که درون کشوی پیشخوان آشپزخانه پیدا شد. جدول ترجمه بوق‌های کوتاه (·) و بوق‌های بلند (—) کد مورس به ارقام ۰ تا ۹ را نشان می‌دهد.',
  iron_crowbar:
    'دیلم آهنیِ سنگین و خمیده؛ لبه‌ی پهن آن می‌تواند توری‌های زنگ‌زده و تخته‌های میخ‌کوب‌شده‌ی کف اتاق را از جا بِکَند.',
  brass_stairwell_key:
    'کلید برنجیِ سنگین که زیر توری چاه ظرفشویی پنهان شده بود؛ راه پله‌های زیرزمین و طبقه‌ی بالا را باز می‌کند.',
  oldman_pocket_watch:
    'ساعت جیبیِ طلاییِ پیرمرد که عقربه‌هایش برای همیشه روی ۳:۰۰ بامداد ایستاده‌اند؛ شیشه‌اش ترک برداشته اما تیک‌تاک خیالی‌اش در سر می‌پیچد.',
  oldman_eyeglasses:
    'عینک سیمیِ قدیمی با شیشه‌های خش‌دار؛ آخرین یادگار پیرمرد که همراه ساعت باید زیر تخته‌های کف پنهان شود.',
};

const DOSSIER_LORE_EN: Record<string, string> = {
  brass_lantern:
    'A weathered shuttered brass oil lantern. Its dim glare keeps the dark at bay, though harsh light heightens dread and draws unseen attention.',
  clue_photo:
    'A cracked family portrait. Scratched into the wooden backing are faint digits pointing toward the brass lockbox.',
  clue_prescription:
    'A crumpled clinical prescription noting chronic insomnia, auditory fixation, and a recurring obsession with a beating heart beneath the boards.',
  smoked_lens:
    'Cut smoked glass designed to fit the brass lantern shutter, softening glare so you can search quietly without raising your pulse.',
  brass_oil_can:
    'A tarnished brass spouted oil can filled with lamp oil, smelling sharply of kerosene and old soot.',
  study_doctor_note:
    'A Razi Hospital clinical follow-up slip left on the study desk. Inspecting it closely from another angle reveals hidden handwriting.',
  archive_ledger:
    'A leather-bound archive dossier stamped with the vulture crest. Recovering its torn scraps lets you reassemble the full record.',
  rusty_kitchen_key:
    'A corroded iron key pulled from the hollow book in the study; its worn teeth fit the locked Old Kitchen door.',
  crimson_morse_book:
    'A thick crimson leather volume whose inner pages were carefully carved into a secret compartment. Re-inspect it anytime to check its hollow interior.',
  morse_cassette_tape:
    'An unlabeled vintage magnetic cassette tape hidden inside the hollowed crimson book; fits the tabletop radio deck in the old kitchen.',
  morse_code_guide:
    'A yellowed reference sheet recovered from a closed kitchen counter drawer. Maps short beeps (·) and long beeps (—) to digits 0–9.',
  iron_crowbar:
    'A forged iron crowbar with a curved pry claw, heavy enough to wrench loose rusted sink grates and nailed floorboards.',
  brass_stairwell_key:
    'A heavy ornate brass key retrieved from beneath the kitchen drain grate, unlocking the basement stairwell passage.',
  oldman_pocket_watch:
    'The Old Man’s golden pocket watch, frozen at 3:00 AM. Even stopped, its phantom ticking lingers in the silence.',
  oldman_eyeglasses:
    'Tarnished wire-framed spectacles belonging to the Old Man—evidence that must be concealed beneath the floorboards.',
};

function renderInkSketch(id: Inspect3DItemId): React.ReactNode {
  const ink = '#241A13';
  const rust = '#7C2E22';
  const wash = 'rgba(72, 52, 34, 0.16)';

  switch (id) {
    case 'brass_lantern':
      return (
        <svg viewBox="0 0 96 96" className="h-full w-full" aria-hidden="true">
          <circle cx="48" cy="18" r="7" fill="none" stroke={ink} strokeWidth="2.2" />
          <path d="M36 27 H60 L56 34 H40 Z" fill={wash} stroke={ink} strokeWidth="2" />
          <rect x="33" y="34" width="30" height="36" rx="2" fill={wash} stroke={ink} strokeWidth="2.2" />
          <line x1="40" y1="34" x2="40" y2="70" stroke={ink} strokeWidth="1.6" />
          <line x1="56" y1="34" x2="56" y2="70" stroke={ink} strokeWidth="1.6" />
          <path d="M48 44 C52 50 53 56 48 61 C43 56 44 50 48 44 Z" fill={rust} opacity="0.72" />
          <path d="M30 70 H66 L62 78 H34 Z" fill={wash} stroke={ink} strokeWidth="2.2" />
          <path d="M22 48 L28 48 M68 48 L74 48" stroke={ink} strokeWidth="1.3" strokeDasharray="2 2" />
        </svg>
      );
    case 'clue_photo':
      return (
        <svg viewBox="0 0 96 96" className="h-full w-full" aria-hidden="true">
          <rect x="22" y="16" width="52" height="64" fill={wash} stroke={ink} strokeWidth="2.4" />
          <rect x="28" y="22" width="40" height="52" fill="none" stroke={ink} strokeWidth="1.4" />
          <circle cx="48" cy="40" r="9" fill="none" stroke={ink} strokeWidth="1.8" />
          <path d="M34 67 C36 55 60 55 62 67" fill="none" stroke={ink} strokeWidth="1.8" />
          <path d="M32 28 L55 56 M44 45 L61 36" stroke={rust} strokeWidth="1.5" strokeLinecap="round" />
          <text x="48" y="71" textAnchor="middle" fontSize="8" fill={ink} fontFamily="monospace">8·1·2</text>
        </svg>
      );
    case 'clue_prescription':
    case 'study_doctor_note':
      return (
        <svg viewBox="0 0 96 96" className="h-full w-full" aria-hidden="true">
          <path d="M25 18 H63 L72 27 V78 H25 Z" fill={wash} stroke={ink} strokeWidth="2.1" />
          <path d="M63 18 V27 H72" fill="none" stroke={ink} strokeWidth="1.8" />
          <path d="M33 34 H56 M33 43 H63 M33 52 H58 M33 61 H49" stroke={ink} strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="58" cy="64" r="8" fill="none" stroke={rust} strokeWidth="1.6" strokeDasharray="3 1.5" />
          <path d="M33 70 C39 67 44 72 50 69" fill="none" stroke={ink} strokeWidth="1.4" />
        </svg>
      );
    case 'smoked_lens':
      return (
        <svg viewBox="0 0 96 96" className="h-full w-full" aria-hidden="true">
          <circle cx="48" cy="48" r="26" fill={wash} stroke={ink} strokeWidth="2.6" />
          <circle cx="48" cy="48" r="20" fill="rgba(26, 20, 16, 0.25)" stroke={ink} strokeWidth="1.5" />
          <path d="M36 37 L46 27 M34 49 L55 28" stroke="#F4ECD9" strokeWidth="1.6" opacity="0.6" />
          <circle cx="48" cy="21" r="2.2" fill={ink} />
          <circle cx="48" cy="75" r="2.2" fill={ink} />
        </svg>
      );
    case 'brass_oil_can':
      return (
        <svg viewBox="0 0 96 96" className="h-full w-full" aria-hidden="true">
          <path d="M32 42 L42 30 H54 L62 42 V72 H32 Z" fill={wash} stroke={ink} strokeWidth="2.2" />
          <path d="M43 30 V23 H53 V30" fill="none" stroke={ink} strokeWidth="2" />
          <path d="M62 46 L78 30 L81 33 L62 54" fill="none" stroke={ink} strokeWidth="2.1" strokeLinejoin="round" />
          <path d="M32 46 C20 46 20 66 32 66" fill="none" stroke={ink} strokeWidth="2.1" />
          <path d="M40 53 H54" stroke={rust} strokeWidth="1.5" />
        </svg>
      );
    case 'archive_ledger':
    case 'crimson_morse_book':
      return (
        <svg viewBox="0 0 96 96" className="h-full w-full" aria-hidden="true">
          <path d="M26 20 H66 V76 H26 C22 76 20 73 20 69 V27 C20 23 22 20 26 20 Z" fill={id === 'crimson_morse_book' ? 'rgba(124,46,34,0.22)' : wash} stroke={ink} strokeWidth="2.3" />
          <line x1="29" y1="20" x2="29" y2="76" stroke={ink} strokeWidth="1.7" />
          <rect x="66" y="42" width="7" height="12" fill={wash} stroke={ink} strokeWidth="1.7" />
          {id === 'crimson_morse_book' ? (
            <path d="M48 34 L58 48 L48 62 L38 48 Z" fill="none" stroke={rust} strokeWidth="1.8" />
          ) : (
            <>
              <path d="M36 44 Q48 34 60 44 Q48 54 36 44 Z" fill="none" stroke={ink} strokeWidth="1.8" />
              <circle cx="48" cy="44" r="3" fill={rust} />
            </>
          )}
        </svg>
      );
    case 'morse_cassette_tape':
      return (
        <svg viewBox="0 0 96 96" className="h-full w-full" aria-hidden="true">
          <rect x="16" y="26" width="64" height="44" rx="3" fill={wash} stroke={ink} strokeWidth="2.3" />
          <rect x="22" y="31" width="52" height="22" rx="1.5" fill="rgba(242,231,208,0.45)" stroke={ink} strokeWidth="1.5" />
          <circle cx="36" cy="42" r="5.5" fill="none" stroke={ink} strokeWidth="1.8" />
          <circle cx="36" cy="42" r="2" fill={rust} />
          <circle cx="60" cy="42" r="5.5" fill="none" stroke={ink} strokeWidth="1.8" />
          <circle cx="60" cy="42" r="2" fill={rust} />
          <line x1="41.5" y1="42" x2="54.5" y2="42" stroke={ink} strokeWidth="1.6" />
          <path d="M27 70 L31 61 H65 L69 70" fill="none" stroke={ink} strokeWidth="1.7" />
          <circle cx="38" cy="65.5" r="1.6" fill={ink} />
          <circle cx="58" cy="65.5" r="1.6" fill={ink} />
        </svg>
      );
    case 'morse_code_guide':
      return (
        <svg viewBox="0 0 96 96" className="h-full w-full" aria-hidden="true">
          <path d="M22 16 H64 L74 26 V80 H22 Z" fill={wash} stroke={ink} strokeWidth="2.1" />
          <path d="M64 16 V26 H74" fill="none" stroke={ink} strokeWidth="1.7" />
          <line x1="29" y1="32" x2="66" y2="32" stroke={ink} strokeWidth="1.6" />
          <circle cx="32" cy="44" r="2.2" fill={ink} />
          <line x1="38" y1="44" x2="49" y2="44" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />
          <line x1="53" y1="44" x2="64" y2="44" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="32" cy="56" r="2.2" fill={ink} />
          <circle cx="39" cy="56" r="2.2" fill={ink} />
          <line x1="45" y1="56" x2="56" y2="56" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />
          <line x1="30" y1="68" x2="41" y2="68" stroke={rust} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="47" cy="68" r="2.2" fill={rust} />
          <circle cx="54" cy="68" r="2.2" fill={rust} />
          <circle cx="61" cy="68" r="2.2" fill={rust} />
        </svg>
      );
    case 'rusty_kitchen_key':
    case 'brass_stairwell_key':
      return (
        <svg viewBox="0 0 96 96" className="h-full w-full" aria-hidden="true">
          <circle cx="30" cy="48" r="13" fill={wash} stroke={id === 'rusty_kitchen_key' ? rust : ink} strokeWidth="2.4" />
          <circle cx="30" cy="48" r="6" fill="none" stroke={ink} strokeWidth="1.5" />
          <line x1="43" y1="48" x2="77" y2="48" stroke={ink} strokeWidth="2.8" strokeLinecap="round" />
          <path d="M62 48 V61 M70 48 V58 M76 48 V62" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />
          {id === 'rusty_kitchen_key' && (
            <path d="M50 44 L54 52 M65 44 L67 51" stroke={rust} strokeWidth="1.4" />
          )}
        </svg>
      );
    case 'iron_crowbar':
      return (
        <svg viewBox="0 0 96 96" className="h-full w-full" aria-hidden="true">
          <path
            d="M22 72 L64 30 C70 24 77 25 78 32 C78 36 74 39 70 37"
            fill="none"
            stroke={ink}
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <path d="M18 76 L26 68 M16 72 L22 78" stroke={rust} strokeWidth="2.1" strokeLinecap="round" />
          <line x1="36" y1="58" x2="54" y2="40" stroke="#F4ECD9" strokeWidth="1" opacity="0.55" />
        </svg>
      );
    case 'oldman_pocket_watch':
      return (
        <svg viewBox="0 0 96 96" className="h-full w-full" aria-hidden="true">
          <circle cx="48" cy="20" r="5" fill="none" stroke={ink} strokeWidth="2" />
          <rect x="44" y="25" width="8" height="5" fill={wash} stroke={ink} strokeWidth="1.8" />
          <circle cx="48" cy="54" r="24" fill={wash} stroke={ink} strokeWidth="2.5" />
          <circle cx="48" cy="54" r="19" fill="none" stroke={ink} strokeWidth="1.2" strokeDasharray="1.5 3.5" />
          <line x1="48" y1="54" x2="48" y2="40" stroke={ink} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="48" y1="54" x2="38" y2="54" stroke={rust} strokeWidth="2" strokeLinecap="round" />
          <path d="M36 42 L51 58 L62 66" stroke={ink} strokeWidth="1.1" opacity="0.65" />
        </svg>
      );
    case 'oldman_eyeglasses':
      return (
        <svg viewBox="0 0 96 96" className="h-full w-full" aria-hidden="true">
          <circle cx="32" cy="54" r="13" fill={wash} stroke={ink} strokeWidth="2.2" />
          <circle cx="64" cy="54" r="13" fill={wash} stroke={ink} strokeWidth="2.2" />
          <path d="M45 52 Q48 47 51 52" fill="none" stroke={ink} strokeWidth="2.1" />
          <path d="M19 52 L28 31 M77 52 L68 31" stroke={ink} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M26 49 L35 58 M60 47 L69 57" stroke={rust} strokeWidth="1.2" opacity="0.7" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 96 96" className="h-full w-full" aria-hidden="true">
          <rect x="26" y="20" width="44" height="56" fill={wash} stroke={ink} strokeWidth="2" />
          <path d="M34 36 H62 M34 48 H58 M34 60 H50" stroke={ink} strokeWidth="1.8" />
        </svg>
      );
  }
}

export const InventoryNotebookOverlay: React.FC<InventoryNotebookOverlayProps> = ({
  hud,
  lang,
  onClose,
  onUseItem,
  onDropItem,
}) => {
  const isFa = lang === 'fa';
  const keybinds = useKeybinds();
  const collectedItems = useMemo(
    () => hud.inventory.filter((item) => item.collected),
    [hud.inventory],
  );

  const [selectedId, setSelectedId] = useState<Inspect3DItemId | null>(
    () => hud.autoSelectInventoryItemId ?? collectedItems[0]?.id ?? null,
  );
  const [zoomedHint, setZoomedHint] = useState<{
    puzzleId: HintPuzzleId;
    level: number;
  } | null>(null);
  const [zoomedDocItem, setZoomedDocItem] = useState<InventoryItem | null>(null);
  const [docTextLarge, setDocTextLarge] = useState<boolean>(false);

  // Keep a valid item selected whenever items are collected or dropped
  const selectedItem: InventoryItem | null = useMemo(() => {
    if (collectedItems.length === 0) return null;
    return collectedItems.find((item) => item.id === selectedId) ?? collectedItems[0];
  }, [collectedItems, selectedId]);

  const selectedHint = useMemo(
    () => (selectedItem ? parseHintItemId(selectedItem.id) : null),
    [selectedItem],
  );
  const isSelectedHintPaper = Boolean(selectedItem?.isHintPaper || selectedHint);

  useEffect(() => {
    if (!hud.inventoryOpen) {
      setZoomedHint(null);
      setZoomedDocItem(null);
      setDocTextLarge(false);
      return;
    }
    if (
      hud.autoSelectInventoryItemId &&
      collectedItems.some((item) => item.id === hud.autoSelectInventoryItemId)
    ) {
      setSelectedId(hud.autoSelectInventoryItemId);
      return;
    }
    if (!selectedId || !collectedItems.some((item) => item.id === selectedId)) {
      setSelectedId(collectedItems[0]?.id ?? null);
    }
  }, [hud.inventoryOpen, hud.autoSelectInventoryItemId, collectedItems, selectedId]);

  // Close zoomed hint or document modal on Escape before letting notebook close
  useEffect(() => {
    if (!zoomedHint && !zoomedDocItem) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setZoomedHint(null);
        setZoomedDocItem(null);
      }
    };
    window.addEventListener('keydown', handleEsc, true);
    return () => window.removeEventListener('keydown', handleEsc, true);
  }, [zoomedHint, zoomedDocItem]);

  // Press G to drop/dispose currently selected item onto the floor (disabled for hint sketches)
  useEffect(() => {
    if (!hud.inventoryOpen || !selectedItem || isSelectedHintPaper) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyG' && !e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        onDropItem(selectedItem.id);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hud.inventoryOpen, selectedItem, isSelectedHintPaper, onDropItem]);

  const getItemTitle = (item: InventoryItem) => (isFa ? item.nameFa : item.nameEn);

  const getItemDescription = (item: InventoryItem) => {
    const lore = isFa ? DOSSIER_LORE_FA[item.id] : DOSSIER_LORE_EN[item.id];
    if (lore) return lore;
    return isFa ? item.descFa : item.descEn;
  };

  return (
    <div
      style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top, 0px))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom, 0px))',
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left, 0px))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right, 0px))',
      }}
      className="pointer-events-auto fixed inset-0 z-30 flex h-[100dvh] items-center justify-center bg-[#060504]/80 p-3 sm:p-6 [@media(max-height:520px)]:p-2"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      {/* Aged Hardcover Leather Dossier & Open Two-Page Spread (Physical Left = Polaroids, Physical Right = Details) */}
      <div
        dir="ltr"
        className={`relative flex h-[min(88dvh,670px)] w-full max-w-[92vw] flex-col rounded-[6px] border border-[#3E2F23] bg-[#211812] p-2.5 shadow-[0_28px_70px_rgba(0,0,0,0.88)] sm:max-w-5xl sm:p-4 [@media(max-height:520px)]:h-[90dvh] [@media(max-height:520px)]:p-1.5 ${
          isFa ? 'font-persian' : 'font-ui-en'
        }`}
      >
        <style>{`
          .notebook-parchment-scroll {
            scrollbar-width: thin;
            scrollbar-color: rgba(114, 84, 54, 0.62) rgba(90, 67, 46, 0.12);
          }
          .notebook-parchment-scroll::-webkit-scrollbar {
            width: 7px;
            height: 7px;
          }
          .notebook-parchment-scroll::-webkit-scrollbar-track {
            background: rgba(90, 67, 46, 0.11);
            border: 1px solid rgba(90, 67, 46, 0.16);
            border-radius: 2px;
          }
          .notebook-parchment-scroll::-webkit-scrollbar-thumb {
            background: linear-gradient(180deg, rgba(132, 98, 63, 0.62) 0%, rgba(102, 74, 46, 0.72) 100%);
            border: 1px solid rgba(68, 48, 29, 0.4);
            border-radius: 2px;
          }
          .notebook-parchment-scroll::-webkit-scrollbar-thumb:hover {
            background: rgba(92, 65, 39, 0.85);
          }
        `}</style>
        {/* Brass Corner Clasps */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1.5 left-1.5 h-3.5 w-3.5 border-t-2 border-l-2 border-[#9B7B47]/65"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1.5 right-1.5 h-3.5 w-3.5 border-t-2 border-r-2 border-[#9B7B47]/65"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-1.5 left-1.5 h-3.5 w-3.5 border-b-2 border-l-2 border-[#9B7B47]/65"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-1.5 right-1.5 h-3.5 w-3.5 border-b-2 border-r-2 border-[#9B7B47]/65"
        />

        <div className="relative grid h-full min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] overflow-hidden rounded-[3px] border border-[#5B4532] shadow-inner md:grid-cols-2 md:grid-rows-[minmax(0,1fr)] [@media(max-height:520px)]:grid-cols-2 [@media(max-height:520px)]:grid-rows-[minmax(0,1fr)]">
          {/* Center Spine Shadow & Stitched Binding */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/2 z-20 hidden w-9 -translate-x-1/2 md:block [@media(max-height:520px)]:block"
            style={{
              background:
                'linear-gradient(90deg, rgba(46,30,16,0) 0%, rgba(30,19,9,0.34) 48%, rgba(18,11,5,0.48) 50%, rgba(30,19,9,0.28) 53%, rgba(46,30,16,0) 100%)',
            }}
          >
            <div className="mx-auto flex h-full w-px flex-col justify-evenly opacity-45">
              {Array.from({ length: 9 }).map((_, idx) => (
                <span key={idx} className="block h-3 w-full bg-[#24160B]" />
              ))}
            </div>
          </div>

          {/* ================= LEFT PAGE: TILTED POLAROID SKETCHES ================= */}
          <section
            dir={isFa ? 'rtl' : 'ltr'}
            aria-label={isFa ? 'اشیا و مدارک جمع‌آوری‌شده' : 'Collected Evidence & Items'}
            className="relative flex min-h-0 flex-col overflow-hidden border-b border-[#8C7354]/45 p-5 sm:p-6 md:border-r md:border-b-0 [@media(max-height:520px)]:border-r [@media(max-height:520px)]:border-b-0 [@media(max-height:520px)]:p-3"
            style={{
              background:
                'radial-gradient(circle at 18% 22%, rgba(128,89,48,0.16) 0%, transparent 42%), radial-gradient(circle at 82% 84%, rgba(92,62,34,0.14) 0%, transparent 38%), linear-gradient(135deg, #EADCC2 0%, #DFCEAE 52%, #D3BE99 100%)',
              boxShadow: 'inset -18px 0 32px rgba(42,27,14,0.16), inset 0 0 38px rgba(62,43,23,0.18)',
            }}
          >
            {/* Subtle Ink Smudge & Coffee Ring */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-5 left-6 h-24 w-24 rounded-full border-2 border-[#7E5933]/15 opacity-60"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-10 left-8 h-12 w-16 rotate-12 rounded-full bg-[#231912]/[0.06] blur-[4px]"
            />

            {/* Left Page Header */}
            <div className="relative z-10 flex shrink-0 items-baseline justify-between border-b border-[#5A432E]/25 pb-2.5 [@media(max-height:520px)]:pb-1.5">
              <h2 className="text-base font-bold tracking-tight text-[#251B13] [@media(max-height:520px)]:text-sm">
                {isFa ? 'مدارک و اشیای همراه‌' : 'Field Dossier & Items'}
              </h2>
              <span className="font-mono-num text-xs text-[#594432]">
                {isFa ? `${collectedItems.length} مورد` : `${collectedItems.length} items`}
              </span>
            </div>

            {/* Polaroid Grid */}
            <div className="notebook-parchment-scroll relative z-10 mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-3.5 pb-6 [@media(max-height:520px)]:mt-1.5 [@media(max-height:520px)]:px-1.5 [@media(max-height:520px)]:pt-2 [@media(max-height:520px)]:pb-4">
              {collectedItems.length === 0 ? (
                <div className="flex h-full min-h-[220px] items-center justify-center text-center text-sm text-[#5B4736] [@media(max-height:520px)]:min-h-[120px]">
                  {isFa
                    ? 'هیچ شیئی در پرونده نیست.'
                    : 'No items currently carried in your dossier.'}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 [@media(max-height:520px)]:grid-cols-3 [@media(max-height:520px)]:gap-2.5">
                  {collectedItems.map((item, idx) => {
                    const isSelected = selectedItem?.id === item.id;
                    const tilt = CARD_TILTS[idx % CARD_TILTS.length];
                    const showPaperclip = idx % 2 === 0;
                    const isLedger = item.id === 'archive_ledger';
                    const ledgerCount = isLedger ? `${11 + hud.studyScrapsCollected}/14` : null;
                    const parsedHint = parseHintItemId(item.id);

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedId(item.id)}
                        style={{
                          transform: `rotate(${isSelected ? tilt * 0.35 : tilt}deg) translateY(${
                            isSelected ? '-3px' : '0px'
                          })`,
                        }}
                        className={`group relative flex cursor-pointer flex-col bg-[#F5EDD9] p-2 pb-2.5 text-center transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B2117] [@media(max-height:520px)]:p-1.5 [@media(max-height:520px)]:pb-1.5 ${
                          isSelected
                            ? 'z-10 border border-[#5E2318] shadow-[0_10px_22px_rgba(34,18,8,0.36)] ring-2 ring-[#6D281C]/70'
                            : 'border border-[#B39E7D]/80 shadow-[0_4px_10px_rgba(32,19,9,0.22)] hover:border-[#6A5037]'
                        }`}
                      >
                        {/* Masking Tape Strip */}
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute -top-2 left-1/2 h-3.5 w-10 -translate-x-1/2 -rotate-3 border border-[#C8B282]/50 bg-[#E6D2A2]/75 shadow-[0_1px_2px_rgba(0,0,0,0.12)]"
                        />

                        {/* Metallic Paperclip on alternating cards */}
                        {showPaperclip && (
                          <svg
                            viewBox="0 0 24 44"
                            aria-hidden="true"
                            className="pointer-events-none absolute -top-3.5 right-2 h-7 w-4 text-[#696D73] drop-shadow-[0_1px_1px_rgba(0,0,0,0.3)]"
                          >
                            <path
                              d="M15 34 V11 C15 6 7 6 7 11 V32 C7 38 17 38 17 32 V14"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.1"
                              strokeLinecap="round"
                            />
                          </svg>
                        )}

                        {/* Polaroid Ink Sketch or Child-Drawn Crayon Thumbnail */}
                        <div
                          className={`relative flex aspect-square w-full items-center justify-center overflow-hidden border border-[#C5B293] ${
                            parsedHint
                              ? 'bg-[#F3E9D2] p-0'
                              : 'bg-[#E8DAC0] p-2 [@media(max-height:520px)]:p-1'
                          }`}
                        >
                          {!parsedHint && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0"
                              style={{
                                boxShadow: 'inset 0 0 16px rgba(42,28,14,0.2)',
                              }}
                            />
                          )}
                          {parsedHint ? (
                            <ChildDrawingThumbnail
                              puzzleId={parsedHint.puzzleId}
                              level={parsedHint.level}
                            />
                          ) : (
                            renderInkSketch(item.id)
                          )}
                        </div>

                        {/* Handwritten-style Label */}
                        <span className="mt-2 line-clamp-2 text-[11px] leading-snug font-semibold text-[#231911] [@media(max-height:520px)]:mt-1 [@media(max-height:520px)]:text-[10px]">
                          {getItemTitle(item)}
                        </span>
                        {ledgerCount && (
                          <span className="font-mono-num mt-0.5 text-[10px] text-[#6D281C]">
                            {ledgerCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* ================= RIGHT PAGE: ITEM DETAILS & ACTIONS ================= */}
          <section
            dir={isFa ? 'rtl' : 'ltr'}
            aria-label={isFa ? 'جزئیات مدرک انتخاب‌شده' : 'Selected Item Details'}
            className="relative flex min-h-0 flex-col justify-between overflow-hidden p-5 sm:p-7 [@media(max-height:520px)]:p-3"
            style={{
              backgroundColor: '#E5D6BA',
              backgroundImage:
                'radial-gradient(circle at 86% 14%, rgba(112,76,40,0.15) 0%, transparent 36%), radial-gradient(circle at 14% 88%, rgba(40,28,18,0.1) 0%, transparent 32%), repeating-linear-gradient(to bottom, transparent 0px, transparent 30px, rgba(94,72,50,0.13) 30px, rgba(94,72,50,0.13) 31px)',
              boxShadow: 'inset 18px 0 32px rgba(42,27,14,0.15), inset 0 0 38px rgba(62,43,23,0.16)',
            }}
          >
            {/* Subtle Ink Blotch on Right Page */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute right-9 bottom-24 h-10 w-14 -rotate-6 rounded-full bg-[#211710]/[0.06] blur-[3px]"
            />

            {/* Top Bar on Right Page (Case Label + Close Shortcut) */}
            <div className="relative z-10 flex shrink-0 items-center justify-between border-b border-[#5A432E]/25 pb-2.5 [@media(max-height:520px)]:pb-1.5">
              <span className="text-xs font-medium text-[#5A4432]">
                {isFa ? 'یادداشت بررسی صحنه · عمارت' : 'Case Examination Notes'}
              </span>
              <div className="flex items-center gap-2.5">
                <span className="font-mono-num text-[11px] text-[#6A523D] [@media(max-height:520px)]:hidden">
                  {formatKeyHint('[Tab / Esc]', keybinds, lang)}
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={isFa ? 'بستن دفترچه' : 'Close notebook'}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-sm border border-[#5A432E]/30 bg-[#EFE3CC]/75 text-[#3B2B1E] transition-colors hover:border-[#241A13] hover:bg-[#241A13] hover:text-[#F4ECD9] [@media(max-height:520px)]:h-7 [@media(max-height:520px)]:w-7"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Selected Item Details — on short landscape (max-height: 520px), switches to a compact 2-column horizontal card (Polaroid sketch on one side, title + description + actions on the other) */}
            {selectedItem && selectedHint ? (
              <div className="relative z-10 my-3 flex min-h-0 flex-1 flex-col justify-between gap-3 overflow-hidden [@media(max-height:520px)]:my-1.5 [@media(max-height:520px)]:gap-2">
                <div className="notebook-parchment-scroll flex min-h-0 flex-1 flex-col overflow-y-auto px-0.5 py-1">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setZoomedHint(selectedHint)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setZoomedHint(selectedHint);
                      }
                    }}
                    aria-label={COPY[lang].hints.zoomButtonLabel}
                    className="cursor-zoom-in transition-transform duration-150 hover:scale-[1.01] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6D281C]"
                  >
                    <ChildDrawingHintPaper
                      puzzleId={selectedHint.puzzleId}
                      level={selectedHint.level}
                      language={lang}
                      compact
                    />
                  </div>
                </div>

                {/* Bottom Action Bar for Child-Drawn Hint Paper (Zoom only, non-droppable) */}
                <div
                  dir={isFa ? 'rtl' : 'ltr'}
                  className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#5A432E]/25 pt-3 [@media(max-height:520px)]:pt-2"
                >
                  <button
                    type="button"
                    onClick={() => setZoomedHint(selectedHint)}
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 whitespace-nowrap rounded-sm border-2 border-[#231912] bg-[#231912] px-5 py-2 text-sm font-semibold text-[#F4ECD9] shadow-[2px_3px_0_rgba(35,25,18,0.22)] transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#36271C] active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#231912] [@media(max-height:520px)]:min-h-[30px] [@media(max-height:520px)]:px-3.5 [@media(max-height:520px)]:py-1 [@media(max-height:520px)]:text-xs"
                  >
                    <ZoomIn className="h-4 w-4 shrink-0" />
                    <span>{COPY[lang].hints.zoomButtonLabel}</span>
                  </button>
                  <span className="text-[11px] text-[#6A523D]">
                    {COPY[lang].hints.paperBadge}
                  </span>
                </div>
              </div>
            ) : selectedItem ? (
              <div className="relative z-10 my-4 flex min-h-0 flex-1 flex-col justify-between gap-5 overflow-hidden [@media(max-height:520px)]:my-2 [@media(max-height:520px)]:gap-2.5">
                <div className="notebook-parchment-scroll flex min-h-0 flex-1 flex-col overflow-y-auto [@media(max-height:520px)]:flex-row [@media(max-height:520px)]:items-start [@media(max-height:520px)]:gap-3.5 [@media(max-height:520px)]:overflow-hidden">
                  {/* Polaroid Specimen Preview + Desktop Title Row */}
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start [@media(max-height:520px)]:shrink-0">
                    <button
                      type="button"
                      onClick={() => setZoomedDocItem(selectedItem)}
                      aria-label={COPY[lang].zoom.docZoomOpen}
                      title={COPY[lang].zoom.docZoomOpen}
                      className="group relative w-28 shrink-0 -rotate-2 cursor-zoom-in border border-[#AD9675] bg-[#F5EDD9] p-2 text-start shadow-[0_5px_14px_rgba(32,19,9,0.22)] transition-transform duration-150 hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6D281C] [@media(max-height:520px)]:w-20 [@media(max-height:520px)]:p-1.5"
                    >
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -top-2 left-1/2 h-3 w-9 -translate-x-1/2 rotate-2 border border-[#C8B282]/50 bg-[#E6D2A2]/75"
                      />
                      <div className="aspect-square w-full border border-[#C5B293] bg-[#E8DAC0] p-1.5 [@media(max-height:520px)]:p-1">
                        {renderInkSketch(selectedItem.id)}
                      </div>
                      <span
                        aria-hidden="true"
                        className="absolute right-1.5 bottom-1.5 flex h-5 w-5 items-center justify-center border border-[#5A432E]/40 bg-[#F5EDD9]/90 text-[#3C2B1E] opacity-80 transition-opacity group-hover:opacity-100"
                      >
                        <ZoomIn className="h-3 w-3" />
                      </span>
                    </button>

                    <div className="flex-1 pt-1 [@media(max-height:520px)]:hidden">
                      <h3 className="text-xl leading-snug font-bold text-[#1E150F]">
                        {getItemTitle(selectedItem)}
                      </h3>
                      <div className="mt-1.5 h-px w-24 bg-[#6D281C]/45" />
                      {selectedItem.id === 'archive_ledger' && !hud.jigsawSolved && (
                        <p className="font-mono-num mt-2 text-xs text-[#6D281C]">
                          {isFa
                            ? `صفحات گردآوری‌شده: ${11 + hud.studyScrapsCollected} از ۱۴`
                            : `Recovered pages: ${11 + hud.studyScrapsCollected} / 14`}
                        </p>
                      )}
                      {selectedItem.id === 'brass_lantern' && (
                        <p className="mt-2 text-xs text-[#594432]">
                          {isFa
                            ? hud.lanternAssembled
                              ? 'وضعیت: مجهز به عدسی شیشه دودی و روغن چراغ'
                              : 'وضعیت: شاتر ساده (بدون عدسی دودی)'
                            : hud.lanternAssembled
                              ? 'Status: Fitted with smoked glass lens'
                              : 'Status: Bare shutter (no smoked lens fitted)'}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right column on short landscape (Title + Scrollable Description), normal stacked description on desktop */}
                  <div className="notebook-parchment-scroll min-h-0 flex-1 overflow-y-auto">
                    <div className="hidden [@media(max-height:520px)]:block">
                      <h3 className="text-base leading-snug font-bold text-[#1E150F]">
                        {getItemTitle(selectedItem)}
                      </h3>
                      <div className="mt-1 h-px w-20 bg-[#6D281C]/45" />
                      {selectedItem.id === 'archive_ledger' && !hud.jigsawSolved && (
                        <p className="font-mono-num mt-1 text-[11px] text-[#6D281C]">
                          {isFa
                            ? `صفحات گردآوری‌شده: ${11 + hud.studyScrapsCollected} از ۱۴`
                            : `Recovered pages: ${11 + hud.studyScrapsCollected} / 14`}
                        </p>
                      )}
                      {selectedItem.id === 'brass_lantern' && (
                        <p className="mt-1 text-[11px] text-[#594432]">
                          {isFa
                            ? hud.lanternAssembled
                              ? 'وضعیت: مجهز به عدسی شیشه دودی و روغن چراغ'
                              : 'وضعیت: شاتر ساده (بدون عدسی دودی)'
                            : hud.lanternAssembled
                              ? 'Status: Fitted with smoked glass lens'
                              : 'Status: Bare shutter (no smoked lens fitted)'}
                        </p>
                      )}
                    </div>

                    {/* Investigative Description */}
                    <p className="mt-5 text-[15px] leading-8 text-[#2B2017] [@media(max-height:520px)]:mt-1.5 [@media(max-height:520px)]:text-xs [@media(max-height:520px)]:leading-relaxed">
                      {getItemDescription(selectedItem)}
                    </p>

                    {/* Full Readable Audio Morse Code Reference Table (0-9) */}
                    {selectedItem.id === 'morse_code_guide' && (
                      <div className="mt-3 rounded-[2px] border border-[#5A432E]/40 bg-[#EFE3CC]/75 p-3 shadow-inner [@media(max-height:520px)]:mt-2 [@media(max-height:520px)]:p-2">
                        <div className="mb-2 border-b border-[#5A432E]/25 pb-1.5 text-center text-[11px] font-semibold text-[#3C2B1E] [@media(max-height:520px)]:mb-1 [@media(max-height:520px)]:text-[10px]">
                          {isFa
                            ? 'نقطه ( · ) = بوق کوتاه  ·  خط‌تیره ( — ) = بوق بلند'
                            : 'Dot ( · ) = Short Beep  ·  Dash ( — ) = Long Beep'}
                        </div>
                        <div
                          dir="ltr"
                          className="grid grid-cols-2 gap-x-4 gap-y-1.5 font-mono text-xs text-[#231911] [@media(max-height:520px)]:gap-y-1 [@media(max-height:520px)]:text-[11px]"
                        >
                          {[
                            ['0', '۰', '— — — — —'],
                            ['5', '۵', '· · · · ·'],
                            ['1', '۱', '· — — — —'],
                            ['6', '۶', '— · · · ·'],
                            ['2', '۲', '· · — — —'],
                            ['7', '۷', '— — · · ·'],
                            ['3', '۳', '· · · — —'],
                            ['8', '۸', '— — — · ·'],
                            ['4', '۴', '· · · · —'],
                            ['9', '۹', '— — — — ·'],
                          ].map(([enDigit, faDigit, pattern]) => (
                            <div
                              key={enDigit}
                              className="flex items-center justify-between border-b border-[#5A432E]/15 pb-0.5"
                            >
                              <span className="font-bold">
                                {enDigit}{' '}
                                <span className="font-persian font-normal text-[#5A432E]">
                                  ({faDigit})
                                </span>
                              </span>
                              <span className="tracking-wider font-bold text-[#1E150F]">
                                {pattern}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Bottom-Right Ink-Style Action Buttons */}
                <div
                  dir={isFa ? 'rtl' : 'ltr'}
                  className="flex shrink-0 flex-wrap items-center justify-start gap-3 border-t border-[#5A432E]/25 pt-4 [@media(max-height:520px)]:gap-2 [@media(max-height:520px)]:pt-2"
                >
                  <button
                    type="button"
                    onClick={() => onUseItem(selectedItem.id)}
                    className="min-h-[42px] cursor-pointer whitespace-nowrap rounded-sm border-2 border-[#231912] bg-[#231912] px-6 py-2 text-sm font-semibold text-[#F4ECD9] shadow-[2px_3px_0_rgba(35,25,18,0.22)] transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#36271C] active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#231912] [@media(max-height:520px)]:min-h-[32px] [@media(max-height:520px)]:px-4 [@media(max-height:520px)]:py-1 [@media(max-height:520px)]:text-xs"
                  >
                    {isFa ? 'استفاده' : 'Use / Inspect'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDropItem(selectedItem.id)}
                    className="min-h-[42px] cursor-pointer whitespace-nowrap rounded-sm border-2 border-[#6D281C]/75 bg-[#EFE3CC]/55 px-5 py-2 text-sm font-semibold text-[#5E2016] shadow-[2px_3px_0_rgba(109,40,28,0.14)] transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#6D281C]/12 active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6D281C] [@media(max-height:520px)]:min-h-[32px] [@media(max-height:520px)]:px-3.5 [@media(max-height:520px)]:py-1 [@media(max-height:520px)]:text-xs"
                  >
                    {isFa ? '[G] رها کردن روی زمین' : '[G] Drop on Ground'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoomedDocItem(selectedItem)}
                    aria-label={COPY[lang].zoom.docZoomOpen}
                    title={COPY[lang].zoom.docZoomOpen}
                    className="ms-auto inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-sm border border-[#5A432E]/55 bg-[#EFE3CC]/75 px-4 py-2 text-xs font-semibold text-[#231912] transition-colors hover:border-[#231912] hover:bg-[#E4D3B3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#231912] [@media(max-height:520px)]:min-h-[32px] [@media(max-height:520px)]:px-3 [@media(max-height:520px)]:py-1 [@media(max-height:520px)]:text-[11px]"
                  >
                    <ZoomIn className="h-4 w-4 shrink-0" />
                    <span>{COPY[lang].zoom.docZoomOpen}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="relative z-10 flex flex-1 items-center justify-center text-center text-sm text-[#594432]">
                {formatKeyHint(
                  isFa
                    ? 'تمام اشیا روی زمین رها شده‌اند؛ برای برداشتن دوباره به آن‌ها نزدیک شوید و [E] را بزنید.'
                    : 'All carried items have been dropped; approach any item on the floor and press [E] to retrieve it.',
                  keybinds,
                  lang,
                )}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Full-Size Child-Sketch Lightbox Modal */}
      {zoomedHint && (
        <div
          dir={isFa ? 'rtl' : 'ltr'}
          className={`fixed inset-0 z-50 flex items-center justify-center bg-[#060504]/88 p-4 sm:p-6 ${
            isFa ? 'font-persian' : 'font-ui-en'
          }`}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setZoomedHint(null);
            }
          }}
        >
          <div className="relative flex max-h-[92dvh] w-full max-w-2xl flex-col gap-3 overflow-y-auto">
            <ChildDrawingHintPaper
              puzzleId={zoomedHint.puzzleId}
              level={zoomedHint.level}
              language={lang}
            />
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setZoomedHint(null)}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-sm border border-[#B39E7D]/60 bg-[#1B140E] px-6 py-2 text-sm font-semibold text-[#F4ECD9] shadow-[0_8px_22px_rgba(0,0,0,0.65)] transition-colors hover:border-[#E5D3B3] hover:bg-[#2C2017] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5D3B3]"
              >
                <X className="h-4 w-4" />
                <span>{COPY[lang].hints.closeZoomLabel}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-Size Document & Evidence Lightbox Modal */}
      {zoomedDocItem && (
        <div
          dir={isFa ? 'rtl' : 'ltr'}
          className={`fixed inset-0 z-50 flex items-center justify-center bg-[#060504]/90 p-4 sm:p-6 ${
            isFa ? 'font-persian' : 'font-ui-en'
          }`}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setZoomedDocItem(null);
            }
          }}
        >
          <div className="relative flex max-h-[92dvh] w-full max-w-2xl flex-col gap-3">
            <div
              className="notebook-parchment-scroll flex max-h-[82dvh] flex-col overflow-y-auto rounded-[4px] border-2 border-[#5B4532] p-6 text-[#231911] shadow-[0_24px_64px_rgba(0,0,0,0.88)] sm:p-8 [@media(max-height:520px)]:p-4"
              style={{
                backgroundColor: '#E9DBC0',
                backgroundImage:
                  'radial-gradient(circle at 82% 18%, rgba(112,76,40,0.16) 0%, transparent 40%), radial-gradient(circle at 18% 82%, rgba(40,28,18,0.11) 0%, transparent 36%), repeating-linear-gradient(to bottom, transparent 0px, transparent 34px, rgba(94,72,50,0.13) 34px, rgba(94,72,50,0.13) 35px)',
                boxShadow: 'inset 0 0 44px rgba(62,43,23,0.2)',
              }}
            >
              {/* Lightbox Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#5A432E]/30 pb-3">
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-medium text-[#6A523D]">
                    {isFa ? 'پرونده بررسی مدرک · بزرگ‌نمایی' : 'Case Evidence · Enlarged View'}
                  </div>
                  <h3 className="mt-0.5 text-xl font-bold text-[#1E150F] sm:text-2xl">
                    {getItemTitle(zoomedDocItem)}
                  </h3>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDocTextLarge((prev) => !prev)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm border border-[#5A432E]/45 bg-[#EFE3CC] px-3 py-1.5 text-xs font-semibold text-[#2B2017] transition-colors hover:border-[#241A13] hover:bg-[#E2D0AF]"
                  >
                    {docTextLarge ? (
                      <ZoomOut className="h-3.5 w-3.5" />
                    ) : (
                      <ZoomIn className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {docTextLarge
                        ? COPY[lang].zoom.docTextNormal
                        : COPY[lang].zoom.docTextLarger}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoomedDocItem(null)}
                    aria-label={COPY[lang].zoom.docZoomClose}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-sm border border-[#5A432E]/45 bg-[#EFE3CC] text-[#2B2017] transition-colors hover:border-[#241A13] hover:bg-[#241A13] hover:text-[#F4ECD9]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Enlarged Sketch + Document Text */}
              <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-start">
                <div className="mx-auto w-36 shrink-0 -rotate-1 border border-[#AD9675] bg-[#F5EDD9] p-2.5 shadow-[0_6px_16px_rgba(32,19,9,0.22)] sm:mx-0 sm:w-44">
                  <div className="aspect-square w-full border border-[#C5B293] bg-[#E8DAC0] p-2">
                    {renderInkSketch(zoomedDocItem.id)}
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  {zoomedDocItem.id === 'archive_ledger' && !hud.jigsawSolved && (
                    <p className="font-mono-num mb-2 text-xs font-semibold text-[#6D281C]">
                      {isFa
                        ? `صفحات گردآوری‌شده: ${11 + hud.studyScrapsCollected} از ۱۴`
                        : `Recovered pages: ${11 + hud.studyScrapsCollected} / 14`}
                    </p>
                  )}
                  {zoomedDocItem.id === 'brass_lantern' && (
                    <p className="mb-2 text-xs font-medium text-[#594432]">
                      {isFa
                        ? hud.lanternAssembled
                          ? 'وضعیت: مجهز به عدسی شیشه دودی و روغن چراغ'
                          : 'وضعیت: شاتر ساده (بدون عدسی دودی)'
                        : hud.lanternAssembled
                          ? 'Status: Fitted with smoked glass lens'
                          : 'Status: Bare shutter (no smoked lens fitted)'}
                    </p>
                  )}
                  <p
                    className={`text-[#261B13] ${
                      docTextLarge
                        ? 'text-lg leading-9 sm:text-xl sm:leading-10'
                        : 'text-base leading-8 sm:text-[17px] sm:leading-9'
                    }`}
                  >
                    {getItemDescription(zoomedDocItem)}
                  </p>
                </div>
              </div>

              {/* Enlarged Morse Code Reference Table */}
              {zoomedDocItem.id === 'morse_code_guide' && (
                <div className="mt-5 rounded-[2px] border border-[#5A432E]/45 bg-[#EFE3CC]/85 p-4 shadow-inner">
                  <div className="mb-2.5 border-b border-[#5A432E]/25 pb-2 text-center text-xs font-semibold text-[#3C2B1E]">
                    {isFa
                      ? 'نقطه ( · ) = بوق کوتاه  ·  خط‌تیره ( — ) = بوق بلند'
                      : 'Dot ( · ) = Short Beep  ·  Dash ( — ) = Long Beep'}
                  </div>
                  <div
                    dir="ltr"
                    className={`grid grid-cols-2 gap-x-6 gap-y-2 font-mono text-[#231911] ${
                      docTextLarge ? 'text-base sm:text-lg' : 'text-sm sm:text-base'
                    }`}
                  >
                    {[
                      ['0', '۰', '— — — — —'],
                      ['5', '۵', '· · · · ·'],
                      ['1', '۱', '· — — — —'],
                      ['6', '۶', '— · · · ·'],
                      ['2', '۲', '· · — — —'],
                      ['7', '۷', '— — · · ·'],
                      ['3', '۳', '· · · — —'],
                      ['8', '۸', '— — — · ·'],
                      ['4', '۴', '· · · · —'],
                      ['9', '۹', '— — — — ·'],
                    ].map(([enDigit, faDigit, pattern]) => (
                      <div
                        key={enDigit}
                        className="flex items-center justify-between border-b border-[#5A432E]/18 pb-1"
                      >
                        <span className="font-bold">
                          {enDigit}{' '}
                          <span className="font-persian font-normal text-[#5A432E]">
                            ({faDigit})
                          </span>
                        </span>
                        <span className="font-bold tracking-wider text-[#1E150F]">
                          {pattern}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setZoomedDocItem(null)}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-sm border border-[#B39E7D]/60 bg-[#1B140E] px-6 py-2 text-sm font-semibold text-[#F4ECD9] shadow-[0_8px_22px_rgba(0,0,0,0.65)] transition-colors hover:border-[#E5D3B3] hover:bg-[#2C2017] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5D3B3]"
              >
                <X className="h-4 w-4" />
                <span>{COPY[lang].zoom.docZoomClose}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
