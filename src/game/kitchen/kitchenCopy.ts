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
}

/**
 * Isolated copy dictionary for Act 2 Kitchen Step 2 (Grandfather Clock, Sink Drain & Climax)
 * kept subtle and free of explicit puzzle hand-holding.
 */
export const KITCHEN_STEP2_COPY: Record<Language, KitchenStep2Copy> = {
  fa: {
    clockTitle: 'ساعت ایستاده قدیمی',
    clockInteractHint: 'تنظیم عقربه‌های ساعت [E]',
    clockSolvedDesc: 'عقربه‌ها روی ۱۲:۰۰ قفل شده‌اند و تیک‌تاکِ بی‌وقفه‌اش در آشپزخانه می‌پیچد.',
    clockSolvedVo: 'ساعت دوازده ضربه نواخت... درِ چوبیِ زیر پاندول باز شد.',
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
    morseNotebookTitle: 'دفترچه یادداشت کهنه',
    morseNotebookDesc: '',
  },
  en: {
    clockTitle: 'Antique Grandfather Clock',
    clockInteractHint: 'Adjust Clock Hands [E]',
    clockSolvedDesc: 'The hands are locked at 12:00, ticking steadily through the damp air.',
    clockSolvedVo: 'The clock strikes twelve... the lower wooden door swings open.',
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
    morseNotebookTitle: 'Old Notebook',
    morseNotebookDesc: '',
  },
};
