import type { Language } from '../types';

export interface KitchenStep2Copy {
  clockTitle: string;
  clockInteractHint: string;
  clockSolvedDesc: string;
  clockSolvedVo: string;
  clockHourHandLabel: string;
  clockMinuteHandLabel: string;
  clockControlsHint: string;
  clockBackLabel: string;
  pryingToolName: string;
  pryingToolDesc: string;
  crowbarPickupHint: string;
  crowbarPickedVo: string;
  sinkNoToolLine: string;
  sinkPryHint: string;
  sinkPryingStatus: string;
  sinkPriedVo: string;
  sinkTakeKeyHint: string;
  sinkEmptyDesc: string;
  stairwellKeyName: string;
  stairwellKeyDesc: string;
  stairwellKeyPickedVo: string;
  counterNoteTitle: string;
  counterNoteText: string;
  morseNotebookTitle: string;
  morseNotebookDesc: string;
  radioTitle: string;
  radioNoTapeHint: string;
  radioInsertTapeHint: string;
  radioReplayHint: string;
  radioNoTapeMsg: string;
  radioInsertedMsg: string;
  radioReplayMsg: string;
  drawerTitle: string;
  drawerOpenHint: string;
  drawerCloseHint: string;
  cabinetTitle: string;
  cabinetOpenHint: string;
  cabinetCloseHint: string;
  morseGuidePickupHint: string;
  morseGuidePickedMsg: string;
}

/**
 * Isolated copy dictionary for Act 2 Kitchen Step 2 (Grandfather Clock, Table Radio, Sink Drain & Climax)
 * kept subtle and free of explicit puzzle hand-holding.
 */
export const KITCHEN_STEP2_COPY: Record<Language, KitchenStep2Copy> = {
  fa: {
    clockTitle: 'ساعت ایستاده قدیمی',
    clockInteractHint: 'تنظیم عقربه‌های ساعت [E]',
    clockSolvedDesc: 'عقربه‌ها روی ۰۹:۳۰ قفل شده‌اند و تیک‌تاکِ بی‌وقفه‌اش در آشپزخانه می‌پیچد.',
    clockSolvedVo: 'عقربه‌ها روی نه و نیم قفل شدند... درِ چوبیِ زیر پاندول باز شد.',
    clockHourHandLabel: 'عقربه ساعت‌شمار',
    clockMinuteHandLabel: 'عقربه دقیقه‌شمار',
    clockControlsHint: 'با کشیدن روی صفحه یا کلیدهای A / D و ← → عقربه را بچرخانید',
    clockBackLabel: 'بازگشت (ESC)',
    pryingToolName: 'دیلم آهنی',
    pryingToolDesc: 'دیلم آهنیِ سنگین و زنگ‌زده.',
    crowbarPickupHint: 'برداشتن دیلم آهنی [E]',
    crowbarPickedVo: '«دیلم آهنی» را برداشتم.',
    sinkNoToolLine: 'دستم نمی‌رسه.',
    sinkPryHint: 'کندن توری زنگ‌زده [E]',
    sinkPryingStatus: 'در حال بیرون کشیدن کلید از لوله...',
    sinkPriedVo: 'توریِ زنگ‌زده از جا کنده شد.',
    sinkTakeKeyHint: 'برداشتن کلید برنجی [E]',
    sinkEmptyDesc: 'توری شکسته کنار افتاده و چاهِ تاریک ظرفشویی خالی است.',
    stairwellKeyName: 'کلید برنجی راه‌پله',
    stairwellKeyDesc: 'کلید برنجی قدیمی و سنگین.',
    stairwellKeyPickedVo: '«کلید برنجی» را بیرون کشیدم— لعنتی! تمام کابینت‌های آشپزخانه به لرزه افتادند!',
    counterNoteTitle: 'برگه یادداشت',
    counterNoteText:
      'باز هم آبِ ظرفشویی پایین نمیره... توریِ کفش انقدر زنگ زده و سفت گیر کرده که با دست تکون نمی‌خوره.',
    morseNotebookTitle: 'برگه راهنمای کد مورس',
    morseNotebookDesc:
      'جدول ترجمه بوق‌های کوتاه (·) و بوق‌های بلند (—) به ارقام ۰ تا ۹.',
    radioTitle: 'رادیوی قدیمی روی میز',
    radioNoTapeHint: 'بررسی رادیو [E]',
    radioInsertTapeHint: 'قرار دادن نوار کاست در رادیو [E]',
    radioReplayHint: 'پخش مجدد نوار کاست [E]',
    radioNoTapeMsg: 'رادیو نوار کاست ندارد؛ درگاه کاست خالی است.',
    radioInsertedMsg: 'نوار کاست جا افتاد... بوق‌های کوتاه و بلند از بلندگوی رادیو پخش می‌شود.',
    radioReplayMsg: 'نوار کاست دوباره از ابتدا در رادیو پخش می‌شود...',
    drawerTitle: 'کشوی آشپزخانه',
    drawerOpenHint: 'باز کردن کشو [E]',
    drawerCloseHint: 'بستن کشو [E]',
    cabinetTitle: 'کابینت آشپزخانه',
    cabinetOpenHint: 'باز کردن درِ کابینت [E]',
    cabinetCloseHint: 'بستن درِ کابینت [E]',
    morseGuidePickupHint: 'برداشتن برگه راهنمای کد مورس [E]',
    morseGuidePickedMsg: '«برگه راهنمای کد مورس» برداشته شد — هر زمان خواستید از دفترچه مدارک [Tab] بخوانیدش.',
  },
  en: {
    clockTitle: 'Antique Grandfather Clock',
    clockInteractHint: 'Adjust Clock Hands [E]',
    clockSolvedDesc: 'The hands are locked at 09:30, ticking steadily through the damp air.',
    clockSolvedVo: 'The hands lock at nine-thirty... the lower wooden door swings open.',
    clockHourHandLabel: 'Hour Hand',
    clockMinuteHandLabel: 'Minute Hand',
    clockControlsHint: 'Drag around dial or use A / D and ← → to rotate the active hand',
    clockBackLabel: 'Back (ESC)',
    pryingToolName: 'Iron Crowbar',
    pryingToolDesc: 'A heavy, rusted iron crowbar.',
    crowbarPickupHint: 'Take Iron Crowbar [E]',
    crowbarPickedVo: 'Took the Iron Crowbar.',
    sinkNoToolLine: "I can't reach it.",
    sinkPryHint: 'Pry Open Rusted Grate [E]',
    sinkPryingStatus: 'Prying key from the drain pipe...',
    sinkPriedVo: 'The rusted grate wrenched loose.',
    sinkTakeKeyHint: 'Take Brass Key [E]',
    sinkEmptyDesc: 'The pried grate lies aside; the dark sink drain is empty now.',
    stairwellKeyName: 'Brass Stairwell Key',
    stairwellKeyDesc: 'An old, heavy brass key.',
    stairwellKeyPickedVo: 'Pulled out the Brass Key—god, the whole kitchen just erupted!',
    counterNoteTitle: 'Scrap Note',
    counterNoteText:
      'The sink water still won’t drain... The grate at the bottom is rusted and stuck so tightly it won’t budge by hand.',
    morseNotebookTitle: 'Morse Code Cipher Sheet',
    morseNotebookDesc:
      'Audio cipher reference mapping short beeps (·) and long beeps (—) to digits 0–9.',
    radioTitle: 'Antique Table Radio',
    radioNoTapeHint: 'Inspect Radio [E]',
    radioInsertTapeHint: 'Insert Cassette Tape [E]',
    radioReplayHint: 'Replay Cassette Tape [E]',
    radioNoTapeMsg: 'The radio has no cassette tape inside.',
    radioInsertedMsg: 'The cassette clicks into the deck... short and long Morse tones play from the speaker.',
    radioReplayMsg: 'Replaying the audio cassette tape from the beginning...',
    drawerTitle: 'Kitchen Drawer',
    drawerOpenHint: 'Open Drawer [E]',
    drawerCloseHint: 'Close Drawer [E]',
    cabinetTitle: 'Kitchen Cabinet',
    cabinetOpenHint: 'Open Cabinet [E]',
    cabinetCloseHint: 'Close Cabinet [E]',
    morseGuidePickupHint: 'Take Morse Code Cipher Sheet [E]',
    morseGuidePickedMsg: 'Collected "Morse Code Cipher Sheet" — open your Notebook [Tab] anytime to read it.',
  },
};
