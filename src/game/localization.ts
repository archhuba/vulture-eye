import { KITCHEN_STEP2_COPY } from './kitchen/kitchenCopy';
import type {
  CaseObjectiveKey,
  GraphicsQuality,
  HintPuzzleId,
  Inspect3DItemId,
  Language,
  LanternMode,
  PropId,
  ResolvedGraphicsQuality,
} from './types';

export interface PropCopy {
  name: string;
  inspectHint: string;
  description: string;
}

export interface Inspect3DCopy {
  title: string;
  note: string;
}

export interface LocalizedStrings {
  title: string;
  subtitleTag: string;
  actBadge: string;
  hallwayBadge: string;
  studyBadge: string;
  kitchenBadge: string;
  calibrationTitle: string;
  calibrationInstruction: string;
  calibrationConfirm: string;
  calibrationReset: string;
  introBlurb: string;
  enterRoom: string;
  resume: string;
  pauseTitle: string;
  languageLabel: string;
  gameLanguageLabel: string;
  languageFaOption: string;
  languageEnOption: string;
  subtitlesLabel: string;
  subtitlesDesc: string;
  sdhSubtitlesLabel: string;
  sdhSubtitlesDesc: string;
  englishSubtitlesLabel: string;
  englishSubtitlesDesc: string;
  controlsHeading: string;
  controlsDesktop: string[];
  controlsMobile: string[];
  lanternModes: Record<LanternMode, { title: string; short: string; desc: string }>;
  lanternModeLockedMsg: string;
  stressLabel: string;
  pointerPrompt: string;
  settingsHeading: string;
  brightnessLabel: string;
  sensitivityLabel: string;
  headBobLabel: string;
  reduceShakeLabel: string;
  ambienceVolLabel: string;
  sfxVolLabel: string;
  muteLabel: string;
  localRunHeading: string;
  localRunSteps: string[];
  mobileInspect: string;
  mobileLantern: string;
  mobileInventory: string;
  mobileCrouch: string;
  mobileMenu: string;
  menuButton: string;
  inventoryTitle: string;
  inventoryButton: string;
  inventoryEmptySlot: string;
  inspectDragHint: string;
  inspectTake: string;
  inspectClose: string;
  lockboxTitle: string;
  lockboxSubtitle: string;
  lockboxWrong: string;
  lockboxUnlockBtn: string;
  lockboxCloseBtn: string;
  workbenchAssembleHint: string;
  workbenchMissingMsg: string;
  doorAjarHint: string;
  doorSlammedDesc: string;
  studyDoorOpenHint: string;
  studyDoorCloseHint: string;
  studyDoorLockedHint: string;
  studyDoorLockedDesc: string;
  kitchenDoorUnlockHint: string;
  kitchenDoorOpenHint: string;
  kitchenDoorCloseHint: string;
  studyDeskJigsawHint: string;
  jigsawTitle: string;
  jigsawControlsDesktop: string;
  jigsawControlsMobile: string;
  jigsawRotateLeft: string;
  jigsawRotateRight: string;
  jigsawSolvedBanner: string;
  jigsawMissingNotice: string;
  jigsawClose: string;
  archiveScrapsBadge: string;
  archiveReadyLabel: string;
  archiveSolvedLabel: string;
  narratorSpeaker: string;
  doorHiddenPoemLines: string[];
  voClips: Record<string, { speaker: string; text: string }>;
  smellReactions: Record<'samovar' | 'oil' | 'hearth', string>;
  props: Record<PropId, PropCopy>;
  inspect3D: Record<Inspect3DItemId, Inspect3DCopy>;
  mainMenu: {
    start: string;
    settings: string;
    controls: string;
    about: string;
    back: string;
    title: string;
    subtitle: string;
    audioActive: string;
    playAudio: string;
    brightnessTitle: string;
    brightnessHint: string;
    musicVol: string;
    sfxVol: string;
    sensitivity: string;
    controlsRows: Array<{ keys: string; label: string; sublabel: string }>;
    aboutParagraphs: string[];
    aboutFooter: string;
    clickToEnterTitle: string;
    clickToEnterSub: string;
    preGameSetup: {
      title: string;
      subtitle: string;
      modeLabel: string;
      withHintsTitle: string;
      withHintsDesc: string;
      withoutHintsTitle: string;
      withoutHintsDesc: string;
      heartConditionLabel: string;
      heartConditionDesc: string;
      overwriteWarning: string;
      confirm: string;
      cancel: string;
    };
  };
  loading: {
    preparing: string;
    building: string;
    shaders: string;
    audio: string;
    verifying: string;
    retrying: string;
    failedTitle: string;
    failedDesc: string;
    failedCountLabel: string;
    retryButton: string;
    ready: string;
    enterHouse: string;
    clickToEnter: string;
    headphones: string;
  };
  graphics: {
    tiers: Record<GraphicsQuality, string>;
    resolvedTiers: Record<ResolvedGraphicsQuality, string>;
    applyingTitle: string;
    stages: Record<'preparing' | 'resolution' | 'shadows' | 'textures' | 'shaders' | 'done', string>;
    lowFpsNotice: string;
  };
  hints: {
    pauseButtonLabel: string;
    pauseButtonMaxLabel: string;
    pauseButtonNoneLabel: string;
    addedSubtitleTitle: string;
    addedSubtitleBody: string;
    maxSubtitleBody: string;
    noActivePuzzleBody: string;
    zoomButtonLabel: string;
    closeZoomLabel: string;
    paperBadge: string;
    puzzles: Record<
      HintPuzzleId,
      {
        title: string;
        levelCount: number;
      }
    >;
  };
  caseObjectives: Record<CaseObjectiveKey, string>;
  zoom: {
    touchZoomLabel: string;
    inspectZoomIn: string;
    inspectZoomOut: string;
    inspectResetZoom: string;
    docZoomOpen: string;
    docZoomClose: string;
    docTextLarger: string;
    docTextNormal: string;
  };
  endingStamps: {
    sectionTitle: string;
    awardedCountLabel: string;
    stampedBadge: string;
    notEarnedBadge: string;
    stamps: Record<
      | 'unaided_sleuth'
      | 'swift_investigator'
      | 'thorough_archivist'
      | 'nerves_of_steel'
      | 'endgame_tactician',
      {
        title: string;
        desc: string;
      }
    >;
  };
}

export const COPY: Record<Language, LocalizedStrings> = {
  fa: {
    title: 'چشمِ کرکس',
    subtitleTag: 'فصل اول — اعتراف و فانوس',
    actBadge: 'فصل ۱ · تالار کهنه',
    hallwayBadge: 'فصل ۱ · راهروی اصلی',
    studyBadge: 'فصل ۲ · اتاق مطالعه و کتابخانه',
    kitchenBadge: 'فصل ۲ · آشپزخانه قدیمی',
    calibrationTitle: 'تنظیم تاریکی تصویر',
    calibrationInstruction:
      'نوار را آن‌قدر بکشید تا آیکون به‌سختی دیده شود',
    calibrationConfirm: 'تایید و ادامه',
    calibrationReset: 'حالت پیش‌فرض',
    introBlurb:
      'نیمه‌شب است و باران به شیشه‌های ترک‌خورده می‌کوبد. خانه در تاریکی و رطوبت سی‌ساله فرو رفته؛ تنها فانوسِ برنجی و کورسوی ماه راه را از سایه‌ها جدا می‌کنند.',
    enterRoom: 'ورود به خانه',
    resume: 'ادامه بازی',
    pauseTitle: 'توقف و تنظیمات',
    languageLabel: 'زبان / Language',
    gameLanguageLabel: 'زبان بازی',
    languageFaOption: 'فارسی',
    languageEnOption: 'English',
    subtitlesLabel: 'زیرنویس گفتگوها',
    subtitlesDesc: 'نمایش زیرنویس مکالمات و افکار راوی در طول بازی',
    sdhSubtitlesLabel: 'زیرنویس ناشنوایان',
    sdhSubtitlesDesc: 'نمایش زیرنویس گفتگوها همراه با توصیف صداهای محیطی در کروشه',
    englishSubtitlesLabel: 'زیرنویس انگلیسی',
    englishSubtitlesDesc: 'نمایش ترجمه انگلیسی تمام دیالوگ‌ها حتی در زبان فارسی',
    controlsHeading: 'کنترل‌ها',
    controlsDesktop: [
      'حرکت: W A S D یا کلیدهای جهت',
      'خم شدن / نگاه پایین: C یا Ctrl',
      'نگاه کردن: حرکت ماوس (یا کشیدن ماوس)',
      'تغییر حالت فانوس: F',
      'بررسی / باز کردن: E یا کلیک چپ',
      'کیف وسایل: I',
      'منو و تنظیمات: Tab یا ESC',
    ],
    controlsMobile: [
      'حرکت: جوی‌استیک سمت چپ',
      'نگاه کردن: کشیدن انگشت در نیمه راست',
      'بررسی، فانوس و وسایل: دکمه‌های پایین صفحه',
    ],
    lanternModes: {
      0: {
        title: 'بسته (تاریکی مطلق)',
        short: 'خاموش',
        desc: 'فانوس بسته است.',
      },
      1: {
        title: 'شکاف باریک',
        short: 'شکاف باریک',
        desc: 'پرتویی تیز به اندازه یک شکاف.',
      },
      2: {
        title: 'باز کامل',
        short: 'باز کامل',
        desc: 'روشنایی گسترده در اتاق.',
      },
    },
    lanternModeLockedMsg:
      'فانوس هنوز عدسیِ شیشه دودی و روغن چراغ ندارد؛ برای نصب به میز کار بروید.',
    stressLabel: 'تپش قلب',
    pointerPrompt: 'برای قفل شدن نشانگر روی صحنه کلیک کنید (یا ماوس را بکشید)',
    settingsHeading: 'تنظیمات و کالیبراسیون',
    brightnessLabel: 'تنظیم تاریکی / نوردهی',
    sensitivityLabel: 'حساسیت چرخش دید',
    headBobLabel: 'تکان ملایم سر هنگام راه رفتن',
    reduceShakeLabel: 'کاهش لرزش دوربین هنگام اضطراب',
    ambienceVolLabel: 'صدای باران و محیط',
    sfxVolLabel: 'صدای قدم‌ها، جیرجیر و قلب',
    muteLabel: 'قطع کامل صدا',
    localRunHeading: 'اجرای محلی (Local)',
    localRunSteps: [
      '۱. در پوشه پروژه دستور npm install را اجرا کنید.',
      '۲. با دستور npm run dev سرور توسعه روی پورت 3000 بالا می‌آید.',
      '۳. مرورگر را روی http://localhost:3000 باز کنید.',
    ],
    mobileInspect: 'بررسی',
    mobileLantern: 'فانوس',
    mobileInventory: 'وسایل',
    mobileCrouch: 'خم شدن',
    mobileMenu: 'منو',
    menuButton: 'منو',
    inventoryTitle: 'وسایل همراه',
    inventoryButton: 'وسایل [Tab]',
    inventoryEmptySlot: 'خالی',
    inspectDragHint: 'برای چرخش ۳۶۰ درجه، ماوس یا انگشت را روی شیء بکشید',
    inspectTake: 'برداشتن',
    inspectClose: 'بستن [E / ESC]',
    lockboxTitle: 'قفل سه‌رقمی برنجی',
    lockboxSubtitle: 'چرخ‌دنده‌ها را روی رمز درست بچرخانید',
    lockboxWrong: 'چرخ‌دنده‌ها تکان نمی‌خورند؛ رمز نادرست است.',
    lockboxUnlockBtn: 'باز کردن قفل',
    lockboxCloseBtn: 'بستن [ESC]',
    workbenchAssembleHint: 'ترکیب عدسی و روغن / روشن کردن فانوس [E]',
    workbenchMissingMsg:
      'شعله فانوس کم‌رمق است؛ برای روشن کردن حالت شکاف باریک به عدسی دودی و ظرف روغن چراغ نیاز دارید.',
    doorAjarHint: 'باز کردن درِ راهرو [E]',
    doorSlammedDesc: 'در محکم کوبیده و از پشت قفل شده است؛ دیگر راهی به اتاق قبلی نیست.',
    studyDoorOpenHint: 'باز کردن در [E]',
    studyDoorCloseHint: 'بستن در [E]',
    studyDoorLockedHint: 'بررسی [E]',
    studyDoorLockedDesc: 'قفل شده... دیگه راه برگشتی نیست.',
    kitchenDoorUnlockHint: 'باز کردن قفل با کلید زنگ‌زده [E]',
    kitchenDoorOpenHint: 'باز کردن در [E]',
    kitchenDoorCloseHint: 'بستن در [E]',
    studyDeskJigsawHint: 'چیدن تکه‌های صفحه بایگانی روی میز [E]',
    jigsawTitle: 'بازسازی صفحه پاره دفترچه بایگانی',
    jigsawControlsDesktop: 'کلیک چپ + کشیدن: جابه‌جایی · کلیک راست، چرخ ماوس یا کلید R: چرخش',
    jigsawControlsMobile: 'یک انگشت: جابه‌جایی · دو انگشت یا دکمه‌های زیر: چرخش',
    jigsawRotateLeft: 'چرخش چپ',
    jigsawRotateRight: 'چرخش راست',
    jigsawSolvedBanner: 'صفحه فهرست کامل شد — قفسه و شماره کتابِ پزشک را بخوانید',
    jigsawMissingNotice: 'هنوز تکه‌های گم‌شده‌ای در اتاق مطالعه باقی مانده؛ هر تکه را پیدا کنید به میز اضافه می‌شود.',
    jigsawClose: 'بستن [ESC]',
    archiveScrapsBadge: 'تکه‌های پاره',
    archiveReadyLabel: 'باز کردن',
    archiveSolvedLabel: 'کامل شد',
    narratorSpeaker: 'راوی',
    doorHiddenPoemLines: [
      'هفت شب است که پشت این در می‌ایستی...',
      'اما او هیچ‌وقت',
      'آن طرف در نبوده.',
    ],
    voClips: {
      act1_intro: {
        speaker: 'راوی',
        text: 'می‌گویند دیوانه‌ام... اما گوش‌هایم از همیشه تیزتر است. بوی نمِ دیوارها و چوبِ پوسیده همه‌جا را گرفته.',
      },
      door_secret: {
        speaker: 'راوی',
        text: '«هفت شب است که پشت این در می‌ایستی... اما او هیچ‌وقت آن طرف در نبوده.»',
      },
      box_unlocked: {
        speaker: 'راوی',
        text: 'قفل باز شد... درون جعبه یک عدسیِ شیشه دودی پنهان شده است.',
      },
      lens_assembled: {
        speaker: 'راوی',
        text: 'روغنِ تازه و عدسیِ شیشه دودی در جای خود نشستند... شعله فانوس با پرتویی تیز جان گرفت.',
      },
      door_ajar: {
        speaker: 'راوی',
        text: 'قفل درِ راهرو باز شده و لای آن کمی باز مانده است... تاریکی از آن سوی آستانه نفس می‌کشد.',
      },
      hallway_entered: {
        speaker: 'راوی',
        text: 'پا به راهروی اصلی می‌گذارم... بوی خاکِ سرد و چوبِ پوسیده از انتهای این دالانِ Lشکل می‌آید.',
      },
      study_entered: {
        speaker: 'راوی',
        text: 'پنجره‌ها را با تخته‌های ضخیم بسته‌اند... هیچ نوری از بیرون نمی‌تابد؛ جز دو حبابِ زرد و سوسوزن بالای میز و قفسه‌ها.',
      },
      doctor_name_found: {
        speaker: 'راوی',
        text: '«کابوسِ این منزل راهِ امنی ندارد؛ مرگ همه‌جا راهت را بسته است.»',
      },
      study_bulb_exploded: {
        speaker: 'راوی',
        text: 'حباب بالای قفسه‌ها ترکید! خُرده‌شیشه‌ها کف اتاق ریخت... حالا آن سمت کتابخانه در تاریکیِ مطلق فرو رفته.',
      },
      archive_ledger_picked: {
        speaker: 'راوی',
        text: 'دفترچه‌ی چرمیِ بایگانی با نشانِ کرکس... صفحه فهرستش به ۱۴ تکه پاره شده. ۱۱ تکه داخل کتاب است و می‌توانم همین حالا از کیف وسایل یا روی میز تحریر چیدنش را شروع کنم؛ اما ۳ تکه‌ی گم‌شده باید در تاریکیِ این اتاق پنهان باشد.',
      },
      all_scraps_ready: {
        speaker: 'راوی',
        text: 'هر ۳ تکه‌ی گم‌شده پیدا شد... حالا می‌توانم از کیف وسایل یا روی میز تحریر، هر ۱۴ تکه صفحه فهرست را کنار هم بچینم.',
      },
      jigsaw_solved: {
        speaker: 'راوی',
        text: 'صفحه بایگانی دوباره یکی شد... نام‌های زیادی شبیه به هم ثبت شده؛ باید دقیقاً سراغ کتاب همان پزشکی بروم که نامش را کشف کردم.',
      },
      mother_front_door: {
        speaker: 'مادر (پشت در)',
        text: '«پسرم... مامان اومده، چرا درو باز نمی‌کنی؟»',
      },
      hollow_book_collected: {
        speaker: 'راوی',
        text: 'صفحات این کتاب زرشکی میان‌تهی شده بود... باید درش را باز کنم و ببینم چه چیزهایی درونش پنهان شده است.',
      },
      kitchen_door_unlocked_ready: {
        speaker: 'راوی',
        text: 'کلید زنگ‌زده در قفلِ آشپزخانه قدیمی می‌چرخد و در با ناله‌ای نم‌کشیده باز می‌شود...',
      },
      kitchen_entered: {
        speaker: 'راوی',
        text: 'بوی رطوبتِ کهنه و زنگ‌آهن همه‌جا پیچیده... صدای چکهٔ شیر آب در تاریکیِ این آشپزخانه متروک می‌پیچد.',
      },
    },
    smellReactions: {
      samovar: 'بوی چایِ کهنه و فلزِ داغِ سماور در هوای سردِ پله‌ها پیچیده است...',
      oil: 'بوی تند و قدیمیِ روغن چراغ و خاک نم‌کشیده همه جا پیچیده...',
      hearth: 'بوی خاکسترِ خیس و چوبِ سوخته از اجاقِ سنگی بلند می‌شود...',
    },
    props: {
      hallway_door: {
        name: 'درِ راهرو',
        inspectHint: 'بررسی [E]',
        description: 'درِ چوبیِ پوسیده و قفل‌شده به سمت راهرو.',
      },
      covered_mirror: {
        name: 'آینه قدی پوشیده‌شده',
        inspectHint: 'بررسی [E]',
        description: 'پارچه‌ای رنگ‌ورورفته روی آینه کشیده شده است.',
      },
      workbench: {
        name: 'میز کار قدیمی',
        inspectHint: 'بررسی [E]',
        description: 'میز کار قدیمی با خط‌کش و ابزارهای برنجی.',
      },
      locked_box: {
        name: 'جعبه چوبی قفل‌دار',
        inspectHint: 'بررسی [E]',
        description: 'جعبه‌ای چوبی با قفل سه‌رقمی برنجی.',
      },
      drawer_upper: {
        name: 'کشوی بالایی میز',
        inspectHint: 'باز / بسته کردن [E]',
        description: 'کشو با صدای جیرجیر خشک باز شد.',
      },
      drawer_lower: {
        name: 'کشوی پایینی میز',
        inspectHint: 'باز / بسته کردن [E]',
        description: 'درون کشوی نم‌کشیده جز خاک و تکه‌ای کاغذ چیزی نیست.',
      },
      wardrobe_doors: {
        name: 'درِ کمد چوبی',
        inspectHint: 'باز / بسته کردن [E]',
        description: 'لولاهای زنگ‌زده کمد ناله می‌کنند؛ شیشه‌های دارو و ظرف برنجیِ روغن چراغ درونش دیده می‌شود.',
      },
      clue_photo: {
        name: 'قاب عکس قدیمی',
        inspectHint: 'بررسی سه‌بعدی [E]',
        description: 'پرتره‌ای تاریک با قابی ترک‌خورده.',
      },
      clue_prescription: {
        name: 'برگه نسخه مچاله‌شده',
        inspectHint: 'بررسی سه‌بعدی [E]',
        description: 'نسخه‌ای کهنه که نام خانوادگی‌اش مخدوش شده است.',
      },
      brass_oil_can: {
        name: 'روغن‌دان برنجی چراغ',
        inspectHint: 'بررسی سه‌بعدی [E]',
        description: 'ظرف برنجی قدیمی پر از روغن چراغ.',
      },
      smoked_lens_pickup: {
        name: 'عدسی شیشه دودی',
        inspectHint: 'بررسی سه‌بعدی [E]',
        description: 'عدسی دودی‌رنگ درون جعبه باز.',
      },
      hall_front_door: {
        name: 'درِ ورودی خانه',
        inspectHint: 'بررسی [E]',
        description: 'زنجیرهای آهنیِ سنگین و قفلِ زنگ‌زده درِ ورودی را محکم بسته‌اند. بیرون طوفان می‌کوبد.',
      },
      hall_study_door: {
        name: 'درِ اتاق مطالعه / کتابخانه',
        inspectHint: 'باز / بسته کردن [E]',
        description: 'درِ سنگین کتابخانه با ناله‌ای خشک باز شد؛ بوی کاغذِ کهنه و نورِ زردِ لامپ از درون می‌آید.',
      },
      hall_kitchen_door: {
        name: 'درِ آشپزخانه قدیمی',
        inspectHint: 'بررسی [E]',
        description: 'قفل است. سوراخِ قفل زنگ‌زده به یک کلیدِ زنگارگرفته نیاز دارد.',
      },
      hall_stairwell_door: {
        name: 'درِ راه‌پله',
        inspectHint: 'بررسی [E]',
        description: 'قفلِ برنجیِ سنگینی راهِ پله‌ها را بسته است.',
      },
      oldman_bedroom_door: {
        name: 'درِ اتاق خواب',
        inspectHint: 'باز / بسته کردن [E]',
        description: 'درِ چوبیِ بالایی که به اتاق انتهای راهرو باز می‌شود.',
      },
      bedroom_broken_mirror: {
        name: 'آینه شکسته',
        inspectHint: 'نگاه کردن به آینه [E / کلیک]',
        description: 'آینه‌ای شکسته در غبار اتاق خواب.',
      },
      study_doctor_note: {
        name: 'برگه مچاله روی میز',
        inspectHint: 'بررسی [E]',
        description: 'برگه‌ای مچاله‌شده روی میز تحریر.',
      },
      study_desk: {
        name: 'میز تحریر گردویی',
        inspectHint: 'بررسی [E]',
        description: 'میزِ سنگینِ چوبِ گردو با مرکبِ خشک‌شده و ردِ قلم روی چوب.',
      },
      study_bookshelf_1: {
        name: 'قفسه کتاب ۱',
        inspectHint: 'بررسی [E]',
        description: 'قفسه شماره ۱ — جلدهای چرمیِ کهنه در تاریخ، طبِ قدیم و ادبیات.',
      },
      study_bookshelf_2: {
        name: 'قفسه کتاب ۲',
        inspectHint: 'بررسی [E]',
        description: 'قفسه شماره ۲ — ردیفِ کتاب‌های قطورِ حقوقی و دفترهای یادداشتِ خاک‌گرفته.',
      },
      study_bookshelf_3: {
        name: 'قفسه کتاب ۳',
        inspectHint: 'بررسی [E]',
        description: 'قفسه شماره ۳ — کتاب‌های روان‌پزشکی، آناتومی و پرونده‌های زردشده.',
      },
      study_bookshelf_4: {
        name: 'قفسه کتاب ۴',
        inspectHint: 'بررسی [E]',
        description: 'قفسه شماره ۴ — دیوان‌های کهنه و جلدهای رنگ‌ورورفته با بوی نم.',
      },
      study_boarded_window: {
        name: 'پنجره تخته‌کوب‌شده',
        inspectHint: 'بررسی [E]',
        description: 'الوارهای ضخیم با میخ‌های زنگ‌زده پنجره را کاملاً مهروموم کرده‌اند؛ حتی باریکه‌ای از نور ماه عبور نمی‌کند.',
      },
      study_archive_ledger: {
        name: 'دفترچه بایگانی (نشان کرکس)',
        inspectHint: 'برداشتن [E]',
        description: 'دفترچه‌ای با جلد چرمیِ تیره و نشانِ حکاکی‌شده‌ی کرکس روی عطف.',
      },
      study_scrap_1: {
        name: 'تکه پاره فهرست بایگانی',
        inspectHint: 'برداشتن [E]',
        description: 'تکه‌ای پاره‌شده از صفحه فهرست دفترچه بایگانی.',
      },
      study_scrap_2: {
        name: 'تکه پاره فهرست بایگانی',
        inspectHint: 'برداشتن [E]',
        description: 'تکه‌ای پاره‌شده از صفحه فهرست دفترچه بایگانی.',
      },
      study_scrap_3: {
        name: 'تکه پاره فهرست بایگانی',
        inspectHint: 'برداشتن [E]',
        description: 'تکه‌ای پاره‌شده از صفحه فهرست دفترچه بایگانی.',
      },
      study_hollow_book: {
        name: 'قفسه ۳ · طبقه ۲ · کتاب ۷',
        inspectHint: 'بررسی کتاب [E]',
        description: 'میانِ ورق‌های این جلد را با تیغ خالی کرده‌اند!',
      },
      study_wrong_book: {
        name: 'کتاب جلدچرمی',
        inspectHint: 'بررسی کتاب [E]',
        description: 'کتابی کهنه و سنگین در ردیف قفسه.',
      },
      kitchen_counter_note: {
        name: 'برگه مچاله روی پیشخوان',
        inspectHint: 'بررسی [E]',
        description:
          '«پیرمردِ خرفت باز زد به سرش، شروع کرد به پرت کردن همه‌چی! ابله کلیدِ راه‌پله رو برداشت پرت کرد افتاد توی چاهِ ظرفشویی...»',
      },
      kitchen_morse_chart: {
        name: 'برگه راهنمای کد مورس',
        inspectHint: 'برداشتن برگه راهنمای کد مورس [E]',
        description: 'برگه‌ای کهنه با جدول ترجمه بوق‌های کوتاه و بلند کد مورس (۰ تا ۹).',
      },
      kitchen_drawer: {
        name: 'کشوی آشپزخانه',
        inspectHint: 'باز کردن کشو [E]',
        description: 'کشوی چوبیِ کهنه در آشپزخانه.',
      },
      kitchen_cabinet: {
        name: 'کابینت آشپزخانه',
        inspectHint: 'باز کردن درِ کابینت [E]',
        description: 'کابینت چوبیِ کهنه در آشپزخانه.',
      },
      kitchen_sink_drain: {
        name: 'چاهِ ظرفشویی زنگ‌زده',
        inspectHint: 'بررسی [E]',
        description:
          'در تاریکیِ زیر توریِ زنگ‌زدهٔ چاه، برقِ «کلید برنجی راه‌پله» دیده می‌شود... اما توری سفت گیر کرده و بدونِ یک ابزارِ اهرم‌مانند دستم به آن نمی‌رسد.',
      },
      kitchen_radio: {
        name: 'رادیوی قدیمی روی میز',
        inspectHint: 'بررسی [E]',
        description: 'رادیو نوار کاست ندارد؛ درگاه کاست خالی است.',
      },
      kitchen_grandfather_clock: {
        name: 'ساعت ایستاده قدیمی',
        inspectHint: 'بررسی [E]',
        description:
          'ساعتِ چوبیِ قدبلند و عتیقه؛ پاندولِ برنجی‌اش از حرکت ایستاده و عقربه‌ها در سکوت منجمد شده‌اند.',
      },
      canvas_puzzle_dial: {
        name: 'صفحه دایره‌ای تابلو',
        inspectHint: 'چرخاندن صفحه دایره‌ای (۹۰ درجه) [E / کلیک]',
        description: 'مدالیونِ چوبیِ مرکز تابلو قابلیت چرخش دارد.',
      },
    },
    inspect3D: {
      clue_photo: {
        title: 'قاب عکس رنگ‌ورورفته',
        note: 'روی شیشه گرد و غبار نشسته و یک چشمِ تصویر کدر به نظر می‌رسد. پشتِ چوبِ قاب، اعدادِ کمرنگی با تیغ خراشیده شده: «۱ - ۲».',
      },
      clue_prescription: {
        title: 'نسخه پزشکی قدیمی',
        note: 'کاغذ بوی رطوبت می‌دهد. دست‌خطِ لرزان پزشک داروهایی آرام‌بخش را تجویز کرده و تاریخِ گوشه برگه روی روزِ هشتم خط خورده است.',
      },
      brass_lantern: {
        title: 'فانوس برنجی شاتر‌دار',
        note: 'فانوس نفتی سنگین با شاتر کشوییِ برنجی؛ با عدسی دودی و روغن چراغ می‌تواند باریکه‌ای تیز از نور بسازد.',
      },
      smoked_lens: {
        title: 'عدسی شیشه دودی',
        note: 'عدسی شیشه‌ای تیره با قاب برنجی نازک؛ برای کانونی کردن پرتوِ شکاف باریک فانوس روی میز کار.',
      },
      brass_oil_can: {
        title: 'روغن‌دان برنجی چراغ',
        note: 'ظرفِ برنجیِ لوله‌دار که هنوز تا نیمه از روغنِ کهنه و تندِ چراغ پر است.',
      },
      study_doctor_note: {
        title: 'برگه مچاله روی میز',
        note: 'برگ پیگیری پرونده از بیمارستان روان‌پزشکی رازی؛ نام پزشک معالج زیر لکه‌ی جوهر سیاهِ غلیظی محو شده است.',
      },
      archive_ledger: {
        title: 'دفترچه بایگانی (نشان کرکس)',
        note: 'صفحه فهرستِ بایگانی به ۱۴ تکه پاره شده است. ۱۱ تکه درون دفترچه است و هنوز تکه‌های گم‌شده‌ای در اتاق مطالعه باقی مانده‌اند.',
      },
      rusty_kitchen_key: {
        title: 'کلید زنگ‌زده آشپزخانه',
        note: 'کلیدِ آهنیِ سنگین و زنگارگرفته‌ای که درون کتاب میان‌تهی پنهان شده بود؛ قفلِ درِ آشپزخانه قدیمی در راهرو را باز می‌کند.',
      },
      crimson_morse_book: {
        title: 'کتاب زرشکی میان‌تهی',
        note: 'کتاب چرمیِ زرشکی که سنگینیِ غیرعادی و لرزش اشیایی در درونش حس می‌شود. برای باز کردن جلد، روی کتاب کلیک کنید یا دکمه «باز کردن کتاب» را بزنید.',
      },
      morse_cassette_tape: {
        title: 'نوار کاست صوتی',
        note: 'نوار کاست مغناطیسی قدیمی بدون برچسب که درون کتاب میان‌تهی پنهان شده بود؛ شاید در رادیوضبط آشپزخانه قابل پخش باشد.',
      },
      kitchen_counter_note: {
        title: 'برگه مچاله روی پیشخوان',
        note: '«پیرمردِ خرفت باز زد به سرش، شروع کرد به پرت کردن همه‌چی! ابله کلیدِ راه‌پله رو برداشت پرت کرد افتاد توی چاهِ ظرفشویی...»',
      },
      kitchen_morse_chart: {
        title: 'برگه راهنمای کد مورس (۰ تا ۹)',
        note: 'نقطه ( · ) = بوق کوتاه  ·  خط‌تیره ( — ) = بوق بلند  |  ۰ = —————  |  ۱ = ·————  |  ۲ = ··———  |  ۳ = ···——  |  ۴ = ····—  |  ۵ = ·····  |  ۶ = —····  |  ۷ = ——···  |  ۸ = ———··  |  ۹ = ————·',
      },
      morse_code_guide: {
        title: 'برگه راهنمای کد مورس (۰ تا ۹)',
        note: 'نقطه ( · ) = بوق کوتاه  ·  خط‌تیره ( — ) = بوق بلند  |  ۰ = —————  |  ۱ = ·————  |  ۲ = ··———  |  ۳ = ···——  |  ۴ = ····—  |  ۵ = ·····  |  ۶ = —····  |  ۷ = ——···  |  ۸ = ———··  |  ۹ = ————·',
      },
    },
    mainMenu: {
      start: 'شروع بازی',
      settings: 'تنظیمات',
      controls: 'راهنمای کنترل',
      about: 'درباره داستان',
      back: 'بازگشت',
      title: 'چشمِ کرکس',
      subtitle: "THE VULTURE'S EYE",
      audioActive: 'صدا فعال',
      playAudio: 'پخش صدا',
      brightnessTitle: 'روشنایی (Brightness)',
      brightnessHint: 'اسلایدر را طوری تنظیم کنید که نماد چشم به سختی دیده شود',
      musicVol: 'صدای موسیقی (Music Volume)',
      sfxVol: 'صدای افکت‌ها و دیالوگ (SFX & Voice)',
      sensitivity: 'حساسیت دوربین (Sensitivity)',
      controlsRows: [
        { keys: 'W A S D', label: 'حرکت در محیط', sublabel: 'Move' },
        { keys: 'Shift', label: 'دویدن', sublabel: 'Sprint' },
        { keys: 'C / Ctrl', label: 'نشستن و خزیدن', sublabel: 'Crouch' },
        { keys: 'E / Click', label: 'تعامل و بررسی اشیا', sublabel: 'Interact / Inspect' },
        { keys: 'I', label: 'کیف وسایل', sublabel: 'Inventory' },
        {
          keys: 'F / 1-3',
          label: 'حالت فانوس: بسته / شکاف باریک / نور کامل',
          sublabel: 'Lantern: Closed / Slit / Wide',
        },
      ],
      aboutParagraphs: [
        'در خانه‌ای خاموش و باران‌زده، تیک‌تاکِ بی‌وقفه‌ی ساعتِ قدیمی آرامش را بلعیده است. تنها نگاهِ بی‌رمق و آبی‌رنگِ آن چشمِ کرکس بود که خواب را از این خانه ربود...',
        'درون راهروهای تاریک این عمارت، هر درِ قفل‌شده رازی از شبِ حادثه را پنهان کرده است؛ از اتاق مطالعه‌ی گردگرفته تا آشپزخانه‌ی نمور و راه‌پله‌ی طبقه بالا.',
      ],
      aboutFooter: 'الهام‌گرفته از داستان کوتاه «قلب رازگو» اثر ادگار آلن پو',
      clickToEnterTitle: 'برای ورود کلیک کنید',
      clickToEnterSub: 'Click to Enter',
      preGameSetup: {
        title: 'تنظیمات پیش از ورود',
        subtitle: 'حالت راهنما و ایمنی تجربه را برای این پرونده انتخاب کنید',
        modeLabel: 'انتخاب حالت بازی',
        withHintsTitle: 'حالت با راهنما',
        withHintsDesc:
          'نقاشی‌های راهنمای مرحله‌به‌مرحله از منوی توقف و با کلید میانبر در دسترس خواهند بود.',
        withoutHintsTitle: 'حالت بدون راهنما (چالش خالص)',
        withoutHintsDesc:
          'سامانه راهنمایی در طول این پرونده به‌طور کامل غیرفعال می‌شود.',
        heartConditionLabel: 'بیماری قلبی دارم (غیرفعال کردن جامپ‌اسکیرهای ناگهانی)',
        heartConditionDesc:
          'شوک‌های ناگهانی، فلش‌های کورکننده و لرزش‌های شدید دوربین حذف می‌شوند و داستان بدون وقفه ادامه می‌یابد.',
        overwriteWarning: 'پیشرفت ذخیره قبلی با شروع جدید پاک می‌شود.',
        confirm: 'ورود به پرونده',
        cancel: 'بازگشت',
      },
    },
    loading: {
      preparing: 'در حال آماده‌سازی عمارت...',
      building: 'در حال ساخت بافت‌ها و اتاق‌های عمارت...',
      shaders: 'در حال آماده‌سازی سایه‌ها...',
      audio: 'در حال همگام‌سازی صداهای محیطی...',
      verifying: 'در حال بررسی و تکمیل فایل‌ها...',
      retrying: 'تلاش مجدد برای دریافت فایل‌های ناقص...',
      failedTitle: 'برخی از فایل‌های بازی کامل دریافت نشدند',
      failedDesc: 'لطفاً اتصال اینترنت خود را بررسی کرده و برای دریافت فایل‌های باقی‌مانده دوباره تلاش کنید.',
      failedCountLabel: 'فایل ناقص یا دریافت‌نشده:',
      retryButton: 'تلاش مجدد',
      ready: 'عمارت آماده است...',
      enterHouse: 'ورود به خانه',
      clickToEnter: 'CLICK TO ENTER',
      headphones: 'Headphones Recommended',
    },
    hints: {
      pauseButtonLabel: 'راهنمایی',
      pauseButtonMaxLabel: 'راهنمایی',
      pauseButtonNoneLabel: 'معمای فعالی نیست',
      addedSubtitleTitle: 'نقاشی راهنما',
      addedSubtitleBody: 'یک برگه نقاشی جدید به دفترچه یادداشت اضافه شد.',
      maxSubtitleBody: 'تمام برگه‌های نقاشی این معما در دفترچه موجود است.',
      noActivePuzzleBody: 'در این بخش معمای حل‌نشده‌ای برای راهنمایی وجود ندارد.',
      zoomButtonLabel: 'بزرگ‌نمایی نقاشی',
      closeZoomLabel: 'بستن نمای بزرگ',
      paperBadge: 'نقاشی کودکانه',
      puzzles: {
        living_room_box: {
          title: 'نقاشیِ قفل جعبه',
          levelCount: 4,
        },
        living_room_paintings: {
          title: 'نقاشیِ چهار تابلو',
          levelCount: 5,
        },
        study_library: {
          title: 'نقاشیِ اتاق مطالعه',
          levelCount: 5,
        },
        kitchen_radio_clock: {
          title: 'نقاشیِ آشپزخانه',
          levelCount: 4,
        },
        oldman_chess: {
          title: 'نقاشیِ شطرنج',
          levelCount: 5,
        },
        oldman_floorboard: {
          title: 'نقاشیِ تخته‌های کف',
          levelCount: 5,
        },
      },
    },
    graphics: {
      tiers: {
        auto: 'خودکار',
        potato: 'ضعیف‌ترین',
        low: 'پایین',
        medium_low: 'متوسط به پایین',
        medium: 'متوسط',
        high: 'بالا',
      },
      resolvedTiers: {
        potato: 'ضعیف‌ترین',
        low: 'پایین',
        medium_low: 'متوسط به پایین',
        medium: 'متوسط',
        high: 'بالا',
      },
      applyingTitle: 'در حال اعمال تنظیمات گرافیکی...',
      stages: {
        preparing: 'آماده‌سازی سطح گرافیک...',
        resolution: 'تنظیم وضوح تصویر...',
        shadows: 'پیکربندی نورپردازی و سایه‌ها...',
        textures: 'به‌روزرسانی کیفیت بافت‌ها و ذرات...',
        shaders: 'کامپایل تدریجی سایه‌زن‌ها...',
        done: 'تنظیمات گرافیکی اعمال شد.',
      },
      lowFpsNotice: 'افت فریم تشخیص داده شد — می‌توانید گرافیک را از تنظیمات کاهش دهید',
    },
    caseObjectives: {
      living_room: 'اتاق نشیمن — راز صندوق قفل‌دار و فانوس',
      hallway: 'راهروی اصلی — درهای قفل‌شده عمارت',
      study: 'اتاق مطالعه — پرونده پزشک و اوراق بایگانی',
      kitchen: 'آشپزخانه — فرکانس رادیو و ساعت دیواری',
      stairwell: 'راه‌پله — صعود به طبقه بالا',
      attic: 'اتاق زیرشیروانی — آخرین رویارویی',
    },
    zoom: {
      touchZoomLabel: 'بزرگ‌نمایی',
      inspectZoomIn: 'بزرگ‌نمایی بیشتر',
      inspectZoomOut: 'کوچک‌نمایی',
      inspectResetZoom: 'بازنشانی بزرگ‌نمایی',
      docZoomOpen: 'بزرگ‌نمایی سند',
      docZoomClose: 'بستن بزرگ‌نمایی',
      docTextLarger: 'متن درشت‌تر',
      docTextNormal: 'اندازه عادی متن',
    },
    endingStamps: {
      sectionTitle: 'مهرهای پرونده',
      awardedCountLabel: 'مهر تأیید شده',
      stampedBadge: 'مهر خورده',
      notEarnedBadge: 'ثبت نشده',
      stamps: {
        unaided_sleuth: {
          title: 'کارآگاه مستقل',
          desc: 'تکمیل پرونده بدون استفاده از هیچ کاغذ راهنما',
        },
        swift_investigator: {
          title: 'سرعت عمل',
          desc: 'پایان دادن به پرونده در کمتر از ۲۵ دقیقه',
        },
        thorough_archivist: {
          title: 'بایگان دقیق',
          desc: 'گردآوری کامل مدارک، یادداشت پزشک و قطعات بایگانی کتابخانه',
        },
        nerves_of_steel: {
          title: 'اعصاب فولادین',
          desc: 'تجربه‌ی کامل بازی بدون غیرفعال‌سازی جامپ‌اسکیرها',
        },
        endgame_tactician: {
          title: 'استاد مات',
          desc: 'حل کامل معمای شطرنج در اتاق زیرشیروانی',
        },
      },
    },
  },
  en: {
    title: 'Cheshm-e Karkas',
    subtitleTag: 'Act I — The Confession & The Lantern',
    actBadge: 'Act I · Decaying Salon',
    hallwayBadge: 'Act I · Main Hallway',
    studyBadge: 'Act II · The Study & Library',
    kitchenBadge: 'Act II · The Old Kitchen',
    calibrationTitle: 'Brightness Calibration',
    calibrationInstruction:
      "Slide the bar till it's barely visible",
    calibrationConfirm: 'Confirm & Continue',
    calibrationReset: 'Reset Default',
    introBlurb:
      'Midnight rain batters the cracked panes. Thirty years of dampness and rot cling to the timber; only your brass lantern and cold moonlight carve shapes out of the dark.',
    enterRoom: 'Enter House',
    resume: 'Resume',
    pauseTitle: 'Paused & Settings',
    languageLabel: 'Language / زبان',
    gameLanguageLabel: 'Game Language',
    languageFaOption: 'فارسی',
    languageEnOption: 'English',
    subtitlesLabel: 'Dialogue Subtitles',
    subtitlesDesc: 'Display spoken dialogue and inner monologue subtitles',
    sdhSubtitlesLabel: 'SDH Subtitles',
    sdhSubtitlesDesc: 'Enable dialogue subtitles with bracketed sound & atmosphere cues',
    englishSubtitlesLabel: 'English Subtitles',
    englishSubtitlesDesc: 'Show English subtitles for all dialogue even when playing in Persian',
    controlsHeading: 'Controls',
    controlsDesktop: [
      'Move: W A S D or Arrow Keys',
      'Crouch / Search Low: C or Ctrl',
      'Look: Mouse (PointerLock or Click-Drag)',
      'Cycle Lantern Mode: F',
      'Interact / Open: E or Left Click',
      'Inventory: I',
      'Pause & Settings: Tab or ESC',
    ],
    controlsMobile: [
      'Move: Left Thumbstick',
      'Look: Drag anywhere on right side',
      'Inspect, Lantern & Bag: Bottom Controls',
    ],
    lanternModes: {
      0: {
        title: 'Closed (Pitch Black)',
        short: 'Closed',
        desc: 'The shutter is shut tight.',
      },
      1: {
        title: 'Narrow Slit',
        short: 'Narrow Slit',
        desc: 'A razor-thin shaft of amber light.',
      },
      2: {
        title: 'Full Open',
        short: 'Full Open',
        desc: 'Wide lantern illumination.',
      },
    },
    lanternModeLockedMsg:
      'The lantern still needs its smoked glass lens and lamp oil—assemble them at the workbench.',
    stressLabel: 'Pulse',
    pointerPrompt: 'Click viewport to lock cursor (or drag to look around)',
    settingsHeading: 'Settings & Calibration',
    brightnessLabel: 'Darkness / Exposure Calibration',
    sensitivityLabel: 'Look Sensitivity',
    headBobLabel: 'Subtle Walking Head-Bob',
    reduceShakeLabel: 'Reduce Camera Shake',
    ambienceVolLabel: 'Rain & Ambience Volume',
    sfxVolLabel: 'Footsteps, Creaks & Heartbeat',
    muteLabel: 'Mute All Audio',
    localRunHeading: 'Run Locally',
    localRunSteps: [
      '1. Run npm install in the project root.',
      '2. Run npm run dev to start Vite on port 3000.',
      '3. Open http://localhost:3000 in your browser.',
    ],
    mobileInspect: 'Interact',
    mobileLantern: 'Lantern',
    mobileInventory: 'Bag',
    mobileCrouch: 'Crouch',
    mobileMenu: 'Menu',
    menuButton: 'Menu',
    inventoryTitle: 'Inventory',
    inventoryButton: 'Bag [Tab]',
    inventoryEmptySlot: 'Empty',
    inspectDragHint: 'Drag across the object to rotate 360°',
    inspectTake: 'Take Item',
    inspectClose: 'Close [E / ESC]',
    lockboxTitle: 'Brass Combination Lock',
    lockboxSubtitle: 'Turn the three dials to the correct digits',
    lockboxWrong: 'The brass latch holds firm.',
    lockboxUnlockBtn: 'Unlock',
    lockboxCloseBtn: 'Close [ESC]',
    workbenchAssembleHint: 'Combine Lens & Oil to Ignite [E]',
    workbenchMissingMsg:
      'The wick barely flickers; you need both the smoked glass lens and lamp oil to ignite the full lantern.',
    doorAjarHint: 'Open Hallway Door [E]',
    doorSlammedDesc: 'The heavy door slammed shut and bolted itself—there is no going back.',
    studyDoorOpenHint: 'Open Door [E]',
    studyDoorCloseHint: 'Close Door [E]',
    studyDoorLockedHint: 'Inspect [E]',
    studyDoorLockedDesc: 'It’s locked... there is no going back.',
    kitchenDoorUnlockHint: 'Unlock with Rusty Key [E]',
    kitchenDoorOpenHint: 'Open Door [E]',
    kitchenDoorCloseHint: 'Close Door [E]',
    studyDeskJigsawHint: 'Assemble Torn Archive Page on Desk [E]',
    jigsawTitle: 'Restore Torn Archive Index Page',
    jigsawControlsDesktop: 'Left-Drag: Move · Right-Drag, Wheel or [R]: Rotate',
    jigsawControlsMobile: '1-Finger: Move · 2-Finger Twist or Buttons: Rotate',
    jigsawRotateLeft: 'Rotate Left',
    jigsawRotateRight: 'Rotate Right',
    jigsawSolvedBanner: 'Index page restored — locate the exact doctor and book on the shelves',
    jigsawMissingNotice: 'Missing scraps remain hidden in the Study—each piece you recover joins the desk.',
    jigsawClose: 'Close [ESC]',
    archiveScrapsBadge: 'Torn Scraps',
    archiveReadyLabel: 'Open Desk',
    archiveSolvedLabel: 'Restored',
    narratorSpeaker: 'Narrator',
    doorHiddenPoemLines: [
      'Seven nights you stood behind this door...',
      'Yet he was never',
      'on the other side.',
    ],
    voClips: {
      act1_intro: {
        speaker: 'Narrator',
        text: 'They call me mad... yet my hearing was never sharper. Damp rot and cold timber fill the parlor.',
      },
      door_secret: {
        speaker: 'Narrator',
        text: '"Seven nights you stood behind this door... yet he was never on the other side."',
      },
      box_unlocked: {
        speaker: 'Narrator',
        text: 'The brass latch yields... inside rests a smoked glass lens.',
      },
      lens_assembled: {
        speaker: 'Narrator',
        text: 'Fresh lamp oil and the smoked glass lens lock into place—the brass lantern flares to life with a razor beam.',
      },
      door_ajar: {
        speaker: 'Narrator',
        text: 'The hallway door stands unlocked and slightly ajar, breathing cold darkness from beyond.',
      },
      hallway_entered: {
        speaker: 'Narrator',
        text: 'I step across the threshold into the L-shaped main hallway... four doors wait in the damp dark.',
      },
      study_entered: {
        speaker: 'Narrator',
        text: 'Heavy planks seal every window—not a thread of moonlight enters here. Only two hanging filament bulbs cast dim amber over the desk and shelves.',
      },
      doctor_name_found: {
        speaker: 'Narrator',
        text: '"The nightmare of this house leaves no safe path; death bars your way everywhere."',
      },
      study_bulb_exploded: {
        speaker: 'Narrator',
        text: 'The bulb over the bookshelves shattered! Glass rained across the carpet—now the shelves lie buried in darkness.',
      },
      archive_ledger_picked: {
        speaker: 'Narrator',
        text: 'The leather Archive Ledger marked with the Vulture... its index page is torn into 14 pieces. Eleven scraps are inside—I can start assembling them anytime from my bag or desk, while 3 missing scraps lie hidden in the dark Study.',
      },
      all_scraps_ready: {
        speaker: 'Narrator',
        text: 'All 3 missing scraps found... I can now assemble all 14 torn pieces of the Archive Ledger from my bag or at the study desk.',
      },
      jigsaw_solved: {
        speaker: 'Narrator',
        text: 'The index page is whole again... several near-identical names are recorded. I must check only the exact shelf and book for the doctor I uncovered.',
      },
      mother_front_door: {
        speaker: 'Mother (Behind the Door)',
        text: '"My son... Mom is here, why won\'t you open the door?"',
      },
      hollow_book_collected: {
        speaker: 'Narrator',
        text: 'The pages of this crimson book have been hollowed out... I should open the cover and see what is hidden inside.',
      },
      kitchen_door_unlocked_ready: {
        speaker: 'Narrator',
        text: 'The rusty key turns in the corroded lock, and the damp kitchen door groans open...',
      },
      kitchen_entered: {
        speaker: 'Narrator',
        text: 'Cold dampness and rust hang heavy in here... only a slow faucet drip breaks the silence of the old kitchen.',
      },
    },
    smellReactions: {
      samovar: 'Stale tea and heated brass drift from the simmering samovar...',
      oil: 'The sharp, stale stench of lamp oil and damp earth hangs thick in the air...',
      hearth: 'Wet ash and charred timber sting the throat beside the stone hearth...',
    },
    props: {
      hallway_door: {
        name: 'Hallway Door',
        inspectHint: 'Inspect [E]',
        description: 'A warped oak door, bolted shut.',
      },
      covered_mirror: {
        name: 'Covered Mirror',
        inspectHint: 'Inspect [E]',
        description: 'Shrouded beneath stained, yellowed linen.',
      },
      workbench: {
        name: 'Old Workbench',
        inspectHint: 'Inspect [E]',
        description: 'A scarred workbench with brass tools and rulers.',
      },
      locked_box: {
        name: 'Locked Wooden Box',
        inspectHint: 'Inspect [E]',
        description: 'A cedar box sealed with three tarnished brass dials.',
      },
      drawer_upper: {
        name: 'Upper Cabinet Drawer',
        inspectHint: 'Open / Close [E]',
        description: 'The warped wooden drawer scrapes open.',
      },
      drawer_lower: {
        name: 'Lower Cabinet Drawer',
        inspectHint: 'Open / Close [E]',
        description: 'Damp dust clings to the bottom of the drawer.',
      },
      wardrobe_doors: {
        name: 'Wardrobe Doors',
        inspectHint: 'Open / Close [E]',
        description: 'Rusted hinges groan; unlabeled amber bottles and a brass lamp oil can sit inside.',
      },
      clue_photo: {
        name: 'Tarnished Portrait Frame',
        inspectHint: 'Examine 3D [E]',
        description: 'A dusty portrait frame.',
      },
      clue_prescription: {
        name: 'Crumpled Prescription',
        inspectHint: 'Examine 3D [E]',
        description: 'A damp medical slip tucked inside the drawer.',
      },
      brass_oil_can: {
        name: 'Brass Lamp Oil Can',
        inspectHint: 'Examine 3D [E]',
        description: 'A tarnished brass oil can heavy with kerosene.',
      },
      smoked_lens_pickup: {
        name: 'Smoked Glass Lens',
        inspectHint: 'Examine 3D [E]',
        description: 'The smoked lens resting inside the unlocked box.',
      },
      hall_front_door: {
        name: 'Front Entrance Door',
        inspectHint: 'Inspect [E]',
        description: 'Heavy iron chains and a rusted lock seal the front entrance. Rain lashes the transom outside.',
      },
      hall_study_door: {
        name: 'Study / Library Door',
        inspectHint: 'Open / Close [E]',
        description: 'The heavy study door swings open onto dusty shelves and warm flickering filament light.',
      },
      hall_kitchen_door: {
        name: 'Old Kitchen Door',
        inspectHint: 'Inspect [E]',
        description: 'Locked tight. The corroded keyhole calls for a Rusty Key from the Study.',
      },
      hall_stairwell_door: {
        name: 'Stairwell Door',
        inspectHint: 'Inspect [E]',
        description: 'Secured with a heavy brass padlock.',
      },
      oldman_bedroom_door: {
        name: 'Bedroom Door',
        inspectHint: 'Open / Close [E]',
        description: 'A heavy oak door at the top of the landing.',
      },
      bedroom_broken_mirror: {
        name: 'Broken Mirror',
        inspectHint: 'Look into the mirror [E / Click]',
        description: 'A cracked mirror hanging in the dusty bedroom.',
      },
      study_doctor_note: {
        name: 'Crumpled Slip on the Desk',
        inspectHint: 'Inspect [E]',
        description: 'A crumpled clinic slip resting on the walnut desk.',
      },
      study_desk: {
        name: 'Carved Walnut Desk',
        inspectHint: 'Inspect [E]',
        description: 'A heavy Persian walnut desk scarred with dried ink stains and deep scratches.',
      },
      study_bookshelf_1: {
        name: 'Bookshelf 1',
        inspectHint: 'Inspect [E]',
        description: 'Bookshelf 1 — Cracked leather bindings of history, antique medicine, and prose.',
      },
      study_bookshelf_2: {
        name: 'Bookshelf 2',
        inspectHint: 'Inspect [E]',
        description: 'Bookshelf 2 — Thick legal volumes and dust-choked ledgers.',
      },
      study_bookshelf_3: {
        name: 'Bookshelf 3',
        inspectHint: 'Inspect [E]',
        description: 'Bookshelf 3 — Psychiatry treatises, clinical notebooks, and yellowed dossiers.',
      },
      study_bookshelf_4: {
        name: 'Bookshelf 4',
        inspectHint: 'Inspect [E]',
        description: 'Bookshelf 4 — Faded poetry anthologies and damp-warped folios.',
      },
      study_boarded_window: {
        name: 'Boarded-Up Window',
        inspectHint: 'Inspect [E]',
        description: 'Rough timber planks nailed tight across the gothic panes—zero moonlight gets through.',
      },
      study_archive_ledger: {
        name: 'Archive Ledger (Vulture Emblem)',
        inspectHint: 'Take [E]',
        description: 'A heavy leather-bound archive ledger with an engraved Vulture emblem glinting on its spine.',
      },
      study_scrap_1: {
        name: 'Torn Archive Page Scrap',
        inspectHint: 'Take [E]',
        description: 'A jagged torn piece of the Archive Ledger index page.',
      },
      study_scrap_2: {
        name: 'Torn Archive Page Scrap',
        inspectHint: 'Take [E]',
        description: 'A jagged torn piece of the Archive Ledger index page.',
      },
      study_scrap_3: {
        name: 'Torn Archive Page Scrap',
        inspectHint: 'Take [E]',
        description: 'A jagged torn piece of the Archive Ledger index page.',
      },
      study_hollow_book: {
        name: 'Bookshelf 3 · Shelf 2 · Book 7',
        inspectHint: 'Inspect Volume [E]',
        description: 'The pages inside this volume were carved hollow with a razor!',
      },
      study_wrong_book: {
        name: 'Leather-Bound Volume',
        inspectHint: 'Inspect Volume [E]',
        description: 'A heavy dust-worn volume wedged tightly into the shelf.',
      },
      kitchen_counter_note: {
        name: 'Crumpled Countertop Note',
        inspectHint: 'Inspect [E]',
        description:
          '"پیرمردِ خرفت باز زد به سرش، شروع کرد به پرت کردن همه‌چی! ابله کلیدِ راه‌پله رو برداشت پرت کرد افتاد توی چاهِ ظرفشویی..." (The senile old man lost his mind again and threw everything—the fool tossed the stairwell key straight down the sink drain!)',
      },
      kitchen_morse_chart: {
        name: 'Morse Code Cipher Sheet',
        inspectHint: 'Take Morse Code Cipher Sheet [E]',
        description: 'A yellowed reference sheet decoding short and long Morse beeps into digits 0–9.',
      },
      kitchen_drawer: {
        name: 'Kitchen Drawer',
        inspectHint: 'Open Drawer [E]',
        description: 'An aged wooden kitchen drawer.',
      },
      kitchen_cabinet: {
        name: 'Kitchen Cabinet',
        inspectHint: 'Open Cabinet [E]',
        description: 'A creaking wooden kitchen cabinet.',
      },
      kitchen_sink_drain: {
        name: 'Rusted Sink Drain',
        inspectHint: 'Inspect [E]',
        description:
          'A faint brass glint catches the light beneath the rusted grate—the Brass Stairwell Key (کلید برنجی راه‌پله) is wedged deep inside, unreachable without a prying tool.',
      },
      kitchen_radio: {
        name: 'Antique Table Radio',
        inspectHint: 'Inspect [E]',
        description: 'The radio has no cassette tape inside.',
      },
      kitchen_grandfather_clock: {
        name: 'Antique Grandfather Clock',
        inspectHint: 'Inspect [E]',
        description:
          'A towering carved Persian walnut clock; its brass pendulum hangs motionless and its hands stand frozen.',
      },
      canvas_puzzle_dial: {
        name: 'Painting Medallion Dial',
        inspectHint: 'Rotate central medallion (90°) [E / Click]',
        description: 'The circular wooden medallion in the center of the painting turns smoothly.',
      },
    },
    inspect3D: {
      clue_photo: {
        title: 'Faded Portrait Frame',
        note: 'Dust cakes the glass over one pale eye. Scratched faintly into the rear wood backing are the digits "1 - 2".',
      },
      clue_prescription: {
        title: 'Torn Medical Prescription',
        note: 'Damp ink lists sedative dosages; the patient surname is smudged beyond reading, and the 8th day is underlined.',
      },
      brass_lantern: {
        title: 'Shuttered Brass Lantern',
        note: 'A heavy kerosene lantern fitted with a rotating slotted brass sleeve; requires a smoked lens and lamp oil to ignite its razor beam.',
      },
      smoked_lens: {
        title: 'Smoked Glass Lens',
        note: 'A darkened brass-rimmed glass lens ground to focus the lantern slit at the workbench.',
      },
      brass_oil_can: {
        title: 'Brass Lamp Oil Can',
        note: 'A long-spouted brass kerosene can, still half-full of pungent lamp oil.',
      },
      study_doctor_note: {
        title: 'Crumpled Slip on the Desk',
        note: 'A Razi Psychiatric Hospital follow-up form; the attending physician\'s name is blotted out beneath thick black ink.',
      },
      archive_ledger: {
        title: 'Archive Ledger (Vulture Emblem)',
        note: 'The archive index page is torn into 14 pieces. Eleven scraps rest inside; recover the remaining missing scraps hidden around the Study.',
      },
      rusty_kitchen_key: {
        title: 'Rusty Kitchen Key',
        note: 'A heavy corroded iron key hidden inside the hollowed-out volume; it unlocks the Old Kitchen Door in the hallway.',
      },
      crimson_morse_book: {
        title: 'Hollowed Crimson Book',
        note: 'A heavy crimson leather volume that rattles faintly when tilted. Click the cover or press "Open Book" to look inside its hollowed compartment.',
      },
      morse_cassette_tape: {
        title: 'Audio Cassette Tape',
        note: 'An unlabeled magnetic cassette tape hidden inside the hollowed book; it looks like it fits an old tabletop radio deck.',
      },
      kitchen_counter_note: {
        title: 'Crumpled Countertop Note',
        note: '"پیرمردِ خرفت باز زد به سرش، شروع کرد به پرت کردن همه‌چی! ابله کلیدِ راه‌پله رو برداشت پرت کرد افتاد توی چاهِ ظرفشویی..." — He threw the Brass Stairwell Key down the sink drain.',
      },
      kitchen_morse_chart: {
        title: 'Morse Code Cipher Sheet (0–9)',
        note: 'Dot ( · ) = Short beep  ·  Dash ( — ) = Long beep  |  0 = —————  |  1 = ·————  |  2 = ··———  |  3 = ···——  |  4 = ····—  |  5 = ·····  |  6 = —····  |  7 = ——···  |  8 = ———··  |  9 = ————·',
      },
      morse_code_guide: {
        title: 'Morse Code Cipher Sheet (0–9)',
        note: 'Dot ( · ) = Short beep  ·  Dash ( — ) = Long beep  |  0 = —————  |  1 = ·————  |  2 = ··———  |  3 = ···——  |  4 = ····—  |  5 = ·····  |  6 = —····  |  7 = ——···  |  8 = ———··  |  9 = ————·',
      },
    },
    mainMenu: {
      start: 'Start Game',
      settings: 'Settings',
      controls: 'Controls',
      about: 'About',
      back: 'Back',
      title: "The Vulture's Eye",
      subtitle: 'CHESHME KARKAS',
      audioActive: 'Audio On',
      playAudio: 'Enable Audio',
      brightnessTitle: 'Brightness',
      brightnessHint: 'Adjust the slider until the eye emblem is barely visible',
      musicVol: 'Music Volume',
      sfxVol: 'SFX & Voice Volume',
      sensitivity: 'Camera Sensitivity',
      controlsRows: [
        { keys: 'W A S D', label: 'Move', sublabel: 'حرکت در محیط' },
        { keys: 'Shift', label: 'Sprint', sublabel: 'دویدن' },
        { keys: 'C / Ctrl', label: 'Crouch', sublabel: 'نشستن و خزیدن' },
        { keys: 'E / Click', label: 'Interact / Inspect', sublabel: 'تعامل و بررسی اشیا' },
        { keys: 'I', label: 'Inventory', sublabel: 'کیف وسایل' },
        {
          keys: 'F / 1-3',
          label: 'Lantern: Closed / Slit / Wide',
          sublabel: 'حالت فانوس',
        },
      ],
      aboutParagraphs: [
        'Inside a silent, rain-lashed mansion, the relentless ticking of an old clock swallows the night. It was only that pale, watery blue Vulture Eye that stole sleep from this house...',
        'Behind every locked door down these dark corridors lies a buried secret of that night—from the dust-choked Study to the damp Kitchen and the stairwell above.',
      ],
      aboutFooter: 'Inspired by "The Tell-Tale Heart" by Edgar Allan Poe',
      clickToEnterTitle: 'Click to Enter',
      clickToEnterSub: 'برای ورود کلیک کنید',
      preGameSetup: {
        title: 'Investigation Setup',
        subtitle: 'Choose your hint mode and comfort options before entering the manor',
        modeLabel: 'Game Mode',
        withHintsTitle: 'With Hints',
        withHintsDesc:
          'Progressive child-sketch hint papers remain available in the Pause Menu and via shortcut.',
        withoutHintsTitle: 'Without Hints (Pure Challenge)',
        withoutHintsDesc:
          'Completely disables the hint system for this entire playthrough.',
        heartConditionLabel: 'I have a heart condition (Disable sudden jumpscares)',
        heartConditionDesc:
          'Suppresses sudden face lunges, blinding flashes, harsh thunderclaps, and violent shakes while keeping all story events and puzzles intact.',
        overwriteWarning: 'Your previous saved checkpoint will be erased.',
        confirm: 'Begin Investigation',
        cancel: 'Back',
      },
    },
    loading: {
      preparing: 'Preparing the manor...',
      building: 'Constructing rooms & aged textures...',
      shaders: 'Preparing shadows & lighting...',
      audio: 'Synchronizing ambient soundscapes...',
      verifying: 'Verifying & completing assets...',
      retrying: 'Retrying incomplete files...',
      failedTitle: 'Some game assets failed to download completely',
      failedDesc: 'Please check your internet connection and retry downloading only the remaining files.',
      failedCountLabel: 'Missing or incomplete files:',
      retryButton: 'Retry Failed Files',
      ready: 'The manor awaits...',
      enterHouse: 'Enter House',
      clickToEnter: 'CLICK TO ENTER',
      headphones: 'Headphones Recommended',
    },
    hints: {
      pauseButtonLabel: 'Hint',
      pauseButtonMaxLabel: 'Hint',
      pauseButtonNoneLabel: 'No Active Puzzle',
      addedSubtitleTitle: "Child's Sketch",
      addedSubtitleBody: 'A hand-drawn sketch has been tucked into your notebook.',
      maxSubtitleBody: 'All sketches for this puzzle are already in your notebook.',
      noActivePuzzleBody: 'There is no active unsolved puzzle here right now.',
      zoomButtonLabel: 'View Full Sketch',
      closeZoomLabel: 'Close Full View',
      paperBadge: "Child's Crayon Sketch",
      puzzles: {
        living_room_box: {
          title: 'Lockbox Sketch',
          levelCount: 4,
        },
        living_room_paintings: {
          title: 'Paintings Sketch',
          levelCount: 5,
        },
        study_library: {
          title: 'Study Sketch',
          levelCount: 5,
        },
        kitchen_radio_clock: {
          title: 'Kitchen Sketch',
          levelCount: 4,
        },
        oldman_chess: {
          title: 'Chess Sketch',
          levelCount: 5,
        },
        oldman_floorboard: {
          title: 'Floorboards Sketch',
          levelCount: 5,
        },
      },
    },
    graphics: {
      tiers: {
        auto: 'Auto',
        potato: 'Potato',
        low: 'Low',
        medium_low: 'Medium-Low',
        medium: 'Medium',
        high: 'High',
      },
      resolvedTiers: {
        potato: 'Potato',
        low: 'Low',
        medium_low: 'Medium-Low',
        medium: 'Medium',
        high: 'High',
      },
      applyingTitle: 'Applying graphics settings...',
      stages: {
        preparing: 'Preparing quality tier...',
        resolution: 'Updating render resolution...',
        shadows: 'Configuring shadows & lighting...',
        textures: 'Updating textures & particles...',
        shaders: 'Compiling shaders asynchronously...',
        done: 'Graphics settings applied.',
      },
      lowFpsNotice: 'Low FPS detected — consider lowering graphics in Settings',
    },
    caseObjectives: {
      living_room: 'Living Room — The Locked Box & Lantern',
      hallway: 'Main Hallway — The Locked Doors',
      study: "Study — The Doctor's File & Archive",
      kitchen: 'Kitchen — Radio Frequency & Wall Clock',
      stairwell: 'Stairwell — Ascent to the Attic',
      attic: 'Attic Room — Final Confrontation',
    },
    zoom: {
      touchZoomLabel: 'Focus Zoom',
      inspectZoomIn: 'Zoom In',
      inspectZoomOut: 'Zoom Out',
      inspectResetZoom: 'Reset Zoom',
      docZoomOpen: 'Zoom Document',
      docZoomClose: 'Close Zoom',
      docTextLarger: 'Larger Text',
      docTextNormal: 'Normal Text',
    },
    endingStamps: {
      sectionTitle: 'Case Commendations',
      awardedCountLabel: 'Stamps Earned',
      stampedBadge: 'Stamped',
      notEarnedBadge: 'Not Earned',
      stamps: {
        unaided_sleuth: {
          title: 'Unaided Sleuth',
          desc: 'Closed the case without using a single hint sketch',
        },
        swift_investigator: {
          title: 'Swift Investigator',
          desc: 'Completed the investigation in under 25 minutes',
        },
        thorough_archivist: {
          title: 'Thorough Archivist',
          desc: "Recovered the ledger, doctor's note, and all study archive scraps",
        },
        nerves_of_steel: {
          title: 'Nerves of Steel',
          desc: 'Endured the full horror experience with jumpscares enabled',
        },
        endgame_tactician: {
          title: 'Endgame Tactician',
          desc: 'Solved the attic endgame chess puzzle',
        },
      },
    },
  },
};

const SPEAKER_FA_TO_EN: Record<string, string> = {
  'راوی': 'Narrator',
  'مادر': 'Mother',
  'مادر (پشت در)': 'Mother (Behind the Door)',
  'مأمور': 'Officer',
  'مأمور پلیس': 'Police Officer',
  'پیرمرد': 'The Old Man',
  'درِ خروجی': 'Living Room Door',
  'درِ راهرو': 'Hallway Door',
  'درِ اتاق خواب': 'Bedroom Door',
  'درِ ورودی خانه': 'Front Entrance Door',
};

const SUBTITLE_FA_TO_EN: Record<string, string> = {};

function registerFaToEnPair(fa: string, en: string) {
  if (fa && en) {
    SUBTITLE_FA_TO_EN[fa] = en;
  }
}

// Auto-register all COPY.fa -> COPY.en pairs
(function initSubtitleTranslations() {
  const fa = COPY.fa;
  const en = COPY.en;

  registerFaToEnPair(fa.lanternModeLockedMsg, en.lanternModeLockedMsg);
  registerFaToEnPair(fa.workbenchMissingMsg, en.workbenchMissingMsg);
  registerFaToEnPair(fa.doorSlammedDesc, en.doorSlammedDesc);
  registerFaToEnPair(fa.studyDoorLockedDesc, en.studyDoorLockedDesc);

  for (const key of Object.keys(fa.voClips)) {
    const f = fa.voClips[key];
    const e = en.voClips[key];
    if (f && e) {
      registerFaToEnPair(f.speaker, e.speaker);
      registerFaToEnPair(f.text, e.text);
    }
  }

  for (const key of ['samovar', 'oil', 'hearth'] as const) {
    registerFaToEnPair(fa.smellReactions[key], en.smellReactions[key]);
  }

  for (const key of Object.keys(fa.props) as PropId[]) {
    const f = fa.props[key];
    const e = en.props[key];
    if (f && e) {
      registerFaToEnPair(f.name, e.name);
      registerFaToEnPair(f.description, e.description);
    }
  }

  const kFa = KITCHEN_STEP2_COPY.fa;
  const kEn = KITCHEN_STEP2_COPY.en;
  registerFaToEnPair(kFa.clockTitle, kEn.clockTitle);
  registerFaToEnPair(kFa.clockSolvedDesc, kEn.clockSolvedDesc);
  registerFaToEnPair(kFa.clockSolvedVo, kEn.clockSolvedVo);
  registerFaToEnPair(kFa.pryingToolName, kEn.pryingToolName);
  registerFaToEnPair(kFa.crowbarPickedVo, kEn.crowbarPickedVo);
  registerFaToEnPair(kFa.sinkNoToolLine, kEn.sinkNoToolLine);
  registerFaToEnPair(kFa.sinkPriedVo, kEn.sinkPriedVo);
  registerFaToEnPair(kFa.sinkEmptyDesc, kEn.sinkEmptyDesc);
  registerFaToEnPair(kFa.stairwellKeyName, kEn.stairwellKeyName);
  registerFaToEnPair(kFa.stairwellKeyPickedVo, kEn.stairwellKeyPickedVo);
  registerFaToEnPair(kFa.radioTitle, kEn.radioTitle);
  registerFaToEnPair(kFa.radioNoTapeMsg, kEn.radioNoTapeMsg);
  registerFaToEnPair(kFa.radioInsertedMsg, kEn.radioInsertedMsg);
  registerFaToEnPair(kFa.radioReplayMsg, kEn.radioReplayMsg);
  registerFaToEnPair('«کلید زنگ‌زده آشپزخانه» برداشته شد.', 'Collected "Rusty Kitchen Key".');
  registerFaToEnPair('«نوار کاست صوتی» برداشته شد.', 'Collected "Audio Cassette Tape".');

  // Explicit Act 3 / Act 4 / Chess / Floorboard / Non-Euclidean / Hallway spoken lines
  const explicitPairs: ReadonlyArray<readonly [string, string]> = [
    [
      'مادر و مأمور روی صندلی‌ها می‌نشینند؛ روی صندلیِ روبه‌رویشان—دقیقاً روی تخته‌های کف—بنشینید.',
      'Your mother and the officer take their seats; sit on the chair facing them—right over the floorboards.',
    ],
    [
      'ساعت ۴:۰۰ بامداد... سه ضربه‌ی سنگین بر درِ ورودیِ ته راهرو کوبیده شد!',
      '4:00 AM... Three heavy knocks echo from the front entrance door down the hallway!',
    ],
    [
      'عدسی دودی و روغن چراغ روی فانوس نصب شد.',
      'Smoked glass lens and oil fitted onto the brass lantern.',
    ],
    [
      'این صدا فریاد مال چیه؟',
      'Where did that scream come from?',
    ],
    [
      'صدای فریاد؟... اوه آره آره ببخشید صدای فریاد خود من توی خواب بود. می‌دونید کابوس دیده بودم.',
      'A scream?... Oh, yeah, yeah, sorry, that was my own scream in my sleep. You know, I was having a nightmare.',
    ],
    [
      'خب اون پیرمرده کوش؟',
      'Well, where is that old man?',
    ],
    [
      'پیرمرد؟ آها اون امروز صبح رفت ییلاق.',
      'The old man? Oh, he went up to the countryside cabin this morning.',
    ],
    [
      'بفرمایید داخل. همه جای خونه رو بگردید. باز در خدمتم.',
      "Please come inside. Search the entire house. I'm at your service.",
    ],
    [
      'خانم، این‌جا هیچ پیرمردی زندگی نمی‌کنه... تمام وسایل این اتاق سال‌هاست خاک خورده. آینه هم شکسته و دستش زخمی شده.',
      "Ma'am, no old man lives here... everything in this room has been gathering dust for years. The mirror is shattered too, and his hand is bleeding.",
    ],
    [
      'آقای مأمور، از وقتی پدرش فوت کرده حالش این‌طوری شده... قرص‌هاش رو نخورده. لطفاً آروم باهاش رفتار کنید که نترسه.',
      "Officer, he's been like this ever since his father passed away... he hasn't taken his pills. Please be gentle with him so he doesn't get frightened.",
    ],
    [
      'چرا نمی‌روند؟ چرا پچ‌پچ می‌کنند و لبخند می‌زنند؟ آن‌ها صدا را می‌شنوند! حتماً می‌شنوند و دارند مرا مسخره می‌کنند! خدایا، این صدای لعنتی قطع نمی‌شود... بلندتر... بلندتر... دیگر طاقت ندارم!',
      "Why won't they leave? Why are they whispering and smiling? They hear the sound! They must hear it and they're mocking me! God, this damned beating won't stop... louder... louder... I can't take it anymore!",
    ],
    [
      'پسرم، به آینه نگاه کن. عزیزم، تو فقط خودت اینجایی.',
      "My son, look in the mirror. Sweetheart, you're the only one here.",
    ],
    [
      'بس است! دیگر دروغ نمی‌گویم! هیچ پیرمردی نبود... همه‌اش در سر خودم بود! این‌جاست، زیر همین تخته‌ها!',
      "Enough! I won't lie anymore! There was never any old man... it was all in my own head! It's right here, beneath these floorboards!",
    ],
    [
      'تموم شد پسرم... کابوس تموم شد. من این‌جام، پیشت هستم.',
      "It's over, my son... the nightmare is over. I'm right here beside you.",
    ],
    [
      'نه! او واقعی است! آینه دروغ می‌گوید! من دیوانه نیستم... من دیوانه نیستم!',
      'No! He is real! The mirror is lying! I am not crazy... I am not crazy!',
    ],
    [
      'ساعتِ متوقف‌شده و عینک پیرمرد را درون حفره‌ی تاریک پنهان کردید.',
      'You lay the stopped pocket watch and eyeglasses inside the dark hollow.',
    ],
    [
      'تخته‌ها محکم کوبیده شده‌اند؛ برای باز کردنشان به دیلم نیاز دارید.',
      'The floorboards are wedged tight. You need the Crowbar to pry them open.',
    ],
    [
      'تخته‌ی سوم کنار رفت؛ حفره‌ای تاریک زیر کف اتاق پدیدار شد.',
      'The third board gives way, revealing a dark hollow cavity beneath the floor.',
    ],
    [
      'صدای شکستن چوب در اتاق پیچید و تخته‌ها قفل شدند؛ ضربان قلبتان کوبنده‌تر شد.',
      'Wood snaps sharply as every board slams shut; your pulse pounds louder in your ears.',
    ],
    [
      'تخته‌ها با صدایی خشک به جای خود برگشتند! ترتیب یا نشان‌ها اشتباه بود.',
      'All three boards snap violently shut! Wrong symbols or order.',
    ],
    [
      'درِ پشت سرم محکم قفل شده است.',
      'The door behind me is locked tight.',
    ],
    [
      'درِ راهرو به سمت سرسرا و راه‌پله باز است.',
      'The door stands open toward the main hallway and stairwell.',
    ],
    [
      'اینجا... باز هم اتاقِ نشیمن است؟',
      'Wait... this opens right back into the living room?',
    ],
    [
      'درِ راهرو به سمت سرسرا باز شد.',
      'The hallway door swung open toward the stairwell.',
    ],
    [
      'در هنوز باز نمی‌شود... اول باید کار داخل اتاق را تمام کنی.',
      'The door still will not budge... something in this room remains unfinished.',
    ],
    [
      'درِ ورودی هنوز بسته است... تقه‌ای سنگین از پشت آن می‌لرزد.',
      'The front door has not opened yet... heavy knocks shudder from beyond.',
    ],
    [
      'عجله داری... همیشه عجله داشتی. دوباره بچین.',
      'Always rushing... you were always in a rush. Set the board again.',
    ],
    [
      'این همه سال گذشته و هنوز همون اشتباهِ تکراری رو می‌کنی... از نو.',
      'All these years later, and you still make the exact same mistake... from the start.',
    ],
    [
      'با این بی‌فکری فقط خودت رو در بن‌بست می‌ندازی. یه فرصت دیگه بهت می‌دم.',
      'With this carelessness you only trap yourself. I will grant you one more chance.',
    ],
    [
      'مات... بالاخره یاد گرفتی چطور صبر کنی.',
      'Checkmate... You finally learned how to wait.',
    ],
    [
      'اما این بازی... از همون شبِ اول تموم شده بود...',
      'Yet this game... ended on that very first night...',
    ],
    [
      'صدای تیک‌تاکش هنوز تو سرته، مگه نه؟',
      "You can still hear it ticking inside your head, can't you?",
    ],
  ];

  for (const [faLine, enLine] of explicitPairs) {
    registerFaToEnPair(faLine, enLine);
  }
})();

export function translateSubtitleToEnglish(
  speaker: string,
  text: string,
): { speaker: string; text: string } {
  const translatedSpeaker =
    SPEAKER_FA_TO_EN[speaker] ?? SUBTITLE_FA_TO_EN[speaker] ?? speaker;

  let translatedText = SUBTITLE_FA_TO_EN[text];
  if (!translatedText) {
    const scrapMatch = text.match(/\((\d+)\s*از\s*۳\)/);
    if (scrapMatch && text.includes('فهرست بایگانی')) {
      translatedText = `Missing archive index scrap recovered (${scrapMatch[1]} / 3).`;
    } else {
      translatedText = text;
    }
  }

  return { speaker: translatedSpeaker, text: translatedText };
}

