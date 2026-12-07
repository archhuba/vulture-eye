import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Crown, Eye, FolderCheck, Shield, Timer } from 'lucide-react';
import { CreditsScreen } from './CreditsScreen';
import { DeveloperNotesModal } from './DeveloperNotesModal';
import { COPY } from '../game/localization';
import type { EndingRunStats, GamePhase, Language } from '../game/types';

export interface EndingOverlayProps {
  phase: GamePhase;
  language: Language;
  endingFade: number;
  choiceVisible: boolean;
  endingVariant: 'awakening' | 'denial' | null;
  runStats?: EndingRunStats;
  onSelectEndingChoice: (choice: 'awakening' | 'denial') => void;
  onReturnToMainMenu: () => void;
  onRestartEternalLoop: () => void;
}

interface CaseEvaluationReport {
  profileTitle: string;
  paragraphs: string[];
  closingNote: string;
}

const AWAKENING_PARAGRAPHS_FA: readonly string[] = [
  'بعضی کابوس‌ها با باز کردن چشم تمام نمی‌شوند؛ با پذیرفتنِ چیزی که از دیدنش می‌ترسیم به پایان می‌رسند.',
  'پس از مرگ پدر، ذهنِ خسته‌اش برای فرار از تنهایی و عذاب وجدان، «پیرمرد» را ساخته بود؛ و آن شب، صدای تپش قلبی که از زیر تخته‌های کف می‌آمد، صدای قلبِ خودش بود که برای بیدار شدن فریاد می‌زد.',
  'پس از آن شب، مادرش هرگز تنهایش نگذاشت. ساعتِ جیبیِ متوقف‌شده دوباره به کار افتاد، زخم‌های دستش به‌تدریج التیام یافت، و پنجره‌های بسته این خانه سرانجام به روی نور صبح باز شدند.',
  'او فهمید که تاریکیِ واقعی، نه در گوشه‌های این اتاق، بلکه در انکارِ حقیقت پنهان شده بود... جایی که دیگر هیچ چشمی از پشتِ شیشه نگاهش نمی‌کرد، و او این بار برای بیدار ماندن آماده بود.',
];

const AWAKENING_PARAGRAPHS_EN: readonly string[] = [
  'Some nightmares do not end when we open our eyes; they end when we accept what we are most afraid to see.',
  'After his father passed away, his weary mind had invented the "Old Man" to flee from loneliness and guilt; and that night, the heartbeat pounding from beneath the floorboards was the beating of his own heart crying out to wake up.',
  'After that night, his mother never left him alone again. The stopped pocket watch began to tick once more, the wounds on his hand slowly healed, and the shut windows of the house finally opened to the morning light.',
  'He realized that true darkness had never hidden in the corners of that room, but within the denial of truth... where no eye watched him from behind the glass anymore, and this time, he was ready to stay awake.',
];

const DENIAL_PARAGRAPHS_FA: readonly string[] = [
  'بعضی زندان‌ها دیوار ندارند؛ با دروغی که برای زنده ماندن به خودمان می‌گوییم ساخته می‌شوند.',
  'با خاموش شدن فانوس، صدای مادرش برای همیشه در تاریکی گم شد و جای خود را دوباره به صدای قدم‌های پیرمرد در راهرو داد.',
  'اما تاریکی چیزی را پنهان نکرد؛ فقط همه‌چیز را به نقطه اول برگرداند... جایی که ساعت دوباره متوقف می‌شود و کابوس، از نو آغاز می‌گردد.',
];

const DENIAL_FINAL_LINE_FA =
  'کسی که از بیدار شدن بترسد، محکوم است که یک شب را هزار بار زندگی کند.';

const DENIAL_PARAGRAPHS_EN: readonly string[] = [
  'Some prisons have no walls; they are built from the lie we tell ourselves to survive.',
  "When the lantern went out, his mother's voice was lost to the dark forever, giving way once more to the old man's footsteps down the hallway.",
  'Yet the darkness hid nothing; it only returned everything to the very beginning... where the clock stops once more, and the nightmare begins anew.',
];

const DENIAL_FINAL_LINE_EN =
  'He who fears waking up is condemned to live a single night a thousand times.';

// Final text & AI case dossier finish fading in at ~14.8s (13400ms start + 1400ms transition).
// Credits are triggered strictly when the player clicks "Continue to Credits".
const AWAKENING_STAGE_DELAYS_MS = [350, 3400, 7200, 11000, 13400];
const DENIAL_STAGE_DELAYS_MS = [550, 3600, 7200, 11200, 13400];
const EPILOGUE_EXIT_FADE_MS = 900;
const CASE_ANALYSIS_TIMEOUT_MS = 8000;

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

function localizeDigits(value: string | number, language: Language): string {
  const str = String(value);
  if (language !== 'fa') return str;
  return str.replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

function formatDuration(seconds: number, language: Language): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return localizeDigits(formatted, language);
}

function buildFallbackCaseEvaluation(
  isDenial: boolean,
  language: Language,
  stats: EndingRunStats,
): CaseEvaluationReport {
  const thorough = stats.cluesCount >= 8;
  const methodical = stats.wrongAttempts <= 2;
  const deliberate = stats.playTimeSeconds >= 600;
  const unaided = stats.totalHintsUsed === 0;
  const lightHints = stats.totalHintsUsed > 0 && stats.totalHintsUsed <= 3;
  const durationText = formatDuration(stats.playTimeSeconds, language);
  const hintsText = localizeDigits(stats.totalHintsUsed, language);

  if (language === 'fa') {
    const hintClause = unaided
      ? 'تمامِ معماهای خانه را کاملاً بدون کمک و بدون استفاده از حتی یک برگه راهنمای کودکانه به تنهایی گشود'
      : lightHints
        ? `با اتکای محدود به ${hintsText} برگه نقاشیِ راهنما در گره‌های کلیدی مسیر خود را پیدا کرد`
        : `در طول مسیر بارها به ${hintsText} برگه نقاشیِ راهنمای کودکانه تکیه کرد تا از بن‌بست‌ها عبور کند`;

    if (isDenial) {
      const profileTitle = thorough
        ? unaided
          ? 'الگوی رفتاری: ذهنِ تیزبینِ گرفتار در انکار'
          : 'الگوی رفتاری: بازجویِ گرفتار در حافظه'
        : 'الگوی رفتاری: گریزِ تدافعی از مواجهه';
      const firstPara = thorough
        ? `با وجود گردآوریِ ${localizeDigits(stats.cluesCount, 'fa')} سرنخ و سند در مدت ${durationText}، سوژه در لحظه نهاییِ آینه ترجیح داد حقیقتِ عریان را پشتِ دیوارِ انکار پنهان کند. ذهنِ او نشانه‌ها را دقیق کنار هم چید، اما پذیرشِ رنجِ نهفته در آن‌ها را به شبی دیگر موکول کرد.`
        : `سوژه پس از ${durationText} جست‌وجو و ثبتِ ${localizeDigits(stats.cluesCount, 'fa')} سند پراکنده، پیش از آنکه تمامِ لایه‌های حافظه را بگشاید در برابر آینه‌ی شکسته عقب نشست. خاموش شدنِ فانوس نشان می‌دهد مکانیزمِ دفاعیِ ذهن هنوز «پیرمرد» را به عنوان سپری در برابرِ سوگواری حفظ کرده است.`;
      const secondPara = methodical
        ? `سوژه ${hintClause} و با کمترین خطا قفل‌ها را پشت سر گذاشت؛ با این حال، همین نیاز به کنترل در لحظه‌ی اعتراف به قفلی تازه تبدیل شد و چرخه‌ی شبانه را دوباره به حرکت درآورد.`
        : `سوژه ${hintClause}، اما شتاب‌زدگی و آزمون‌وخطاهای مکرر در مسیر جست‌وجو، اضطرابِ پنهانی را آشکار می‌کند که سرانجام در اتاقِ طبقه بالا بر اراده‌ی بیدار شدن غلبه کرد.`;
      return {
        profileTitle,
        paragraphs: [firstPara, secondPara],
        closingNote: 'وضعیت پرونده: باز — سوژه در حلقه تکرارِ شبانه باقی ماند.',
      };
    }

    const profileTitle = unaided && thorough
      ? 'الگوی رفتاری: کارآگاهِ خودکفا و بیدار'
      : thorough
        ? 'الگوی رفتاری: کارآگاهِ حقیقت‌جو و بیدار'
        : 'الگوی رفتاری: عبورِ شجاعانه از مهِ انکار';
    const firstPara = thorough
      ? `بررسیِ ${localizeDigits(stats.cluesCount, 'fa')} مدرک و یادداشت در طول ${durationText} کاوش نشان می‌دهد سوژه بدونِ چشم‌پوشی از جزئیاتِ تلخ، لایه‌به‌لایه به هسته‌ی اصلیِ توهم نفوذ کرد. در مواجهه با آینه‌ی شکسته، پیوندِ منطقیِ شواهد بر ترسِ دیرینه پیروز شد.`
      : `هرچند بخشی از اسنادِ پراکنده در سایه‌های خانه باقی ماند، اما ${localizeDigits(stats.cluesCount, 'fa')} سرنخِ کلیدی در ${durationText} کاوش برای شکستنِ طلسمِ انکار کافی بود. سوژه در لحظه‌ی سرنوشت‌ساز، به‌جای فرار به تاریکی، به تپشِ واقعیِ قلبِ خود گوش سپرد.`;
    const secondPara = deliberate
      ? `سوژه ${hintClause} و با ریتمی صبورانه و تأمل‌برانگیز پیش رفت؛ همین مکثِ آگاهانه زمینه‌ی رهایی از تصویرِ پیرمرد و بازگشت به نورِ صبح را فراهم ساخت.`
      : methodical
        ? `سوژه ${hintClause} و با تصمیم‌گیریِ قاطع و کم‌خطا در حل معماهای خانه، تمرکزِ ذهنیِ استواری را ثبت کرد که سرانجام توانست صدای مادر را از میانِ اضطراب بازشناسد.`
        : `سوژه ${hintClause} و با وجودِ لغزش‌ها و تردیدهای میانی در قفل‌ها و قفسه‌ها، تا پایانِ بازجویی ایستاد تا اراده‌ی مواجهه با حقیقت بر وزنِ عذاب وجدان پیروز شود.`;
    return {
      profileTitle,
      paragraphs: [firstPara, secondPara],
      closingNote: 'وضعیت پرونده: مختومه — پذیرشِ حقیقت ثبت و تأیید شد.',
    };
  }

  const hintClauseEn = unaided
    ? 'solved the house’s puzzles completely unaided without consulting a single child-drawn hint paper'
    : lightHints
      ? `consulted ${hintsText} child-drawn hint ${stats.totalHintsUsed === 1 ? 'sketch' : 'sketches'} sparingly at key bottlenecks`
      : `leaned repeatedly on ${hintsText} child-drawn hint sketches to navigate the house’s traps`;

  if (isDenial) {
    const profileTitle = thorough
      ? unaided
        ? 'Psychological Profile: Self-Reliant Mind Trapped in Denial'
        : 'Psychological Profile: The Reluctant Investigator'
      : 'Psychological Profile: Defensive Evasion';
    const firstPara = thorough
      ? `Despite assembling ${stats.cluesCount} clues and case documents across ${durationText} of exploration, the subject chose to seal the truth behind the cracked mirror at the final threshold. Analytical perception was sharp enough to uncover the evidence, yet emotional defense overrode acceptance.`
      : `After ${durationText} in the dark and ${stats.cluesCount} recovered fragments, the subject stepped back from the cracked glass before every corner of memory was illuminated. Extinguishing the lantern confirms the mind still clings to the figure of the Old Man as armor against grief.`;
    const secondPara = methodical
      ? `The subject ${hintClauseEn} and maintained low error rates across the house locks, yet that same need for control turned inward at the moment of confession—resetting the midnight cycle once again.`
      : `Although the subject ${hintClauseEn}, repeated false leads along the investigation mirror an underlying restlessness that ultimately tipped the balance toward denial in the upstairs bedroom.`;
    return {
      profileTitle,
      paragraphs: [firstPara, secondPara],
      closingNote: 'Case Status: Unresolved — Subject remains bound to the nocturnal loop.',
    };
  }

  const profileTitle = unaided && thorough
    ? 'Psychological Profile: Unaided Lucidity'
    : thorough
      ? 'Psychological Profile: Lucidity Through Evidence'
      : 'Psychological Profile: Instinctive Awakening';
  const firstPara = thorough
    ? `By cataloguing ${stats.cluesCount} distinct documents and clues over ${durationText}, the subject dismantled the hallucination piece by piece without turning away from painful details. At the cracked mirror, forensic clarity triumphed over years of buried guilt.`
    : `Even with shadows left unexplored, ${stats.cluesCount} decisive clues uncovered across ${durationText} proved enough to fracture the illusion. When the final choice arrived, the subject listened to the heartbeat beneath the floorboards instead of retreating into darkness.`;
  const secondPara = deliberate
    ? `Having ${hintClauseEn}, a measured and deliberate investigative pace points to a mind willing to sit with discomfort until every pattern aligned—opening the way back to morning light.`
    : methodical
      ? `Having ${hintClauseEn}, decisive problem-solving with minimal false leads reflects steady composure under mounting dread, allowing the subject to recognize his mother’s voice through the storm.`
      : `Having ${hintClauseEn}, persistence through moments of hesitation and false leads among the locks and shelves carried the investigation past self-deception and into release.`;
  return {
    profileTitle,
    paragraphs: [firstPara, secondPara],
    closingNote: 'Case Status: Closed — Truth acknowledged and archived.',
  };
}

function parseRemoteAnalysisResponse(
  payload: unknown,
  isDenial: boolean,
  language: Language,
  stats: EndingRunStats,
): CaseEvaluationReport | null {
  if (!payload || typeof payload !== 'object') return null;
  const record = payload as Record<string, unknown>;
  const fallback = buildFallbackCaseEvaluation(isDenial, language, stats);

  const rawProfile =
    (typeof record.profileTitle === 'string' && record.profileTitle.trim()) ||
    (typeof record.archetype === 'string' && record.archetype.trim()) ||
    (typeof record.title === 'string' && record.title.trim()) ||
    fallback.profileTitle;

  const rawClosing =
    (typeof record.closingNote === 'string' && record.closingNote.trim()) ||
    (typeof record.verdict === 'string' && record.verdict.trim()) ||
    fallback.closingNote;

  let paragraphs: string[] = [];
  if (Array.isArray(record.paragraphs)) {
    paragraphs = record.paragraphs
      .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
      .map((p) => p.trim());
  } else {
    const rawBody =
      (typeof record.analysis === 'string' && record.analysis.trim()) ||
      (typeof record.evaluation === 'string' && record.evaluation.trim()) ||
      (typeof record.report === 'string' && record.report.trim()) ||
      (typeof record.summary === 'string' && record.summary.trim()) ||
      (typeof record.text === 'string' && record.text.trim()) ||
      (typeof record.message === 'string' && record.message.trim()) ||
      '';
    if (rawBody) {
      paragraphs = rawBody
        .split(/\n{2,}|\r\n\r\n/)
        .map((chunk) => chunk.trim())
        .filter(Boolean);
    }
  }

  if (paragraphs.length === 0) return null;

  return {
    profileTitle: rawProfile,
    paragraphs: paragraphs.slice(0, 4),
    closingNote: rawClosing,
  };
}

export const EndingOverlay: React.FC<EndingOverlayProps> = ({
  phase,
  language,
  endingFade,
  choiceVisible,
  endingVariant,
  runStats,
  onSelectEndingChoice,
  onReturnToMainMenu,
  onRestartEternalLoop,
}) => {
  const isFa = language === 'fa';
  const isDenial = endingVariant === 'denial';
  const [revealedCount, setRevealedCount] = useState<number>(0);
  const [epilogueFadingOut, setEpilogueFadingOut] = useState<boolean>(false);
  const [endingStep, setEndingStep] = useState<'epilogue' | 'credits'>('epilogue');
  const [developerNotesOpen, setDeveloperNotesOpen] = useState<boolean>(false);
  const [analysisLoading, setAnalysisLoading] = useState<boolean>(false);
  const [analysisReport, setAnalysisReport] = useState<CaseEvaluationReport | null>(null);
  const loopTriggeredRef = useRef<boolean>(false);
  const creditsTransitionStartedRef = useRef<boolean>(false);
  const creditsFadeTimerRef = useRef<number | null>(null);

  const normalizedStats = useMemo<EndingRunStats>(
    () => ({
      playTimeSeconds: Math.max(1, Math.round(runStats?.playTimeSeconds ?? 0)),
      cluesCount: Math.max(0, Math.round(runStats?.cluesCount ?? 0)),
      puzzlesSolvedCount: Math.max(0, Math.round(runStats?.puzzlesSolvedCount ?? 0)),
      wrongAttempts: Math.max(0, Math.round(runStats?.wrongAttempts ?? 0)),
      totalHintsUsed: Math.max(0, Math.round(runStats?.totalHintsUsed ?? 0)),
      hintsEnabled: runStats?.hintsEnabled ?? true,
      heartConditionMode: runStats?.heartConditionMode ?? false,
      studyAllDocumentsCollected: runStats?.studyAllDocumentsCollected ?? false,
      chessSolved: runStats?.chessSolved ?? false,
    }),
    [
      runStats?.playTimeSeconds,
      runStats?.cluesCount,
      runStats?.puzzlesSolvedCount,
      runStats?.wrongAttempts,
      runStats?.totalHintsUsed,
      runStats?.hintsEnabled,
      runStats?.heartConditionMode,
      runStats?.studyAllDocumentsCollected,
      runStats?.chessSolved,
    ],
  );

  const achievementStamps = useMemo(() => {
    const stampsCopy = COPY[language].endingStamps.stamps;
    return [
      {
        id: 'unaided_sleuth' as const,
        earned: !normalizedStats.hintsEnabled || normalizedStats.totalHintsUsed === 0,
        icon: Eye,
        tilt: '-1.3deg',
        title: stampsCopy.unaided_sleuth.title,
        desc: stampsCopy.unaided_sleuth.desc,
      },
      {
        id: 'swift_investigator' as const,
        earned: normalizedStats.playTimeSeconds > 0 && normalizedStats.playTimeSeconds < 1500,
        icon: Timer,
        tilt: '1.1deg',
        title: stampsCopy.swift_investigator.title,
        desc: stampsCopy.swift_investigator.desc,
      },
      {
        id: 'thorough_archivist' as const,
        earned: Boolean(normalizedStats.studyAllDocumentsCollected),
        icon: FolderCheck,
        tilt: '-0.9deg',
        title: stampsCopy.thorough_archivist.title,
        desc: stampsCopy.thorough_archivist.desc,
      },
      {
        id: 'nerves_of_steel' as const,
        earned: !normalizedStats.heartConditionMode,
        icon: Shield,
        tilt: '1.2deg',
        title: stampsCopy.nerves_of_steel.title,
        desc: stampsCopy.nerves_of_steel.desc,
      },
      {
        id: 'endgame_tactician' as const,
        earned: Boolean(normalizedStats.chessSolved),
        icon: Crown,
        tilt: '-1.1deg',
        title: stampsCopy.endgame_tactician.title,
        desc: stampsCopy.endgame_tactician.desc,
      },
    ];
  }, [language, normalizedStats]);

  const earnedStampsCount = useMemo(
    () => achievementStamps.filter((s) => s.earned).length,
    [achievementStamps],
  );

  const endingTitle = useMemo(() => {
    if (isDenial) {
      return isFa ? 'پایان حلقه ابدی — انکار' : 'Eternal Loop Ending — Denial';
    }
    return isFa ? 'پایان بیداری — رهایی' : 'Awakening Ending — Release';
  }, [isDenial, isFa]);

  const triggerEternalLoopOnce = useCallback(() => {
    if (loopTriggeredRef.current) return;
    loopTriggeredRef.current = true;
    onRestartEternalLoop();
  }, [onRestartEternalLoop]);

  const transitionToCredits = useCallback(() => {
    if (creditsTransitionStartedRef.current) return;
    creditsTransitionStartedRef.current = true;
    setEpilogueFadingOut(true);
    creditsFadeTimerRef.current = window.setTimeout(() => {
      creditsFadeTimerRef.current = null;
      setEndingStep('credits');
    }, EPILOGUE_EXIT_FADE_MS);
  }, []);

  // Fetch AI Case Psychological & Detective Evaluation when ending starts
  useEffect(() => {
    if (phase !== 'ending') {
      setAnalysisLoading(false);
      setAnalysisReport(null);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), CASE_ANALYSIS_TIMEOUT_MS);

    setAnalysisLoading(true);
    setAnalysisReport(null);

    const hintProfileSummary =
      language === 'fa'
        ? normalizedStats.totalHintsUsed === 0
          ? 'حل پرونده کاملاً بدون کمک و بدون استفاده از برگه‌های راهنما (۰ راهنمایی)'
          : `استفاده از ${localizeDigits(normalizedStats.totalHintsUsed, 'fa')} برگه راهنمای کودکانه در طول پرونده`
        : normalizedStats.totalHintsUsed === 0
          ? 'Solved the case completely unaided (0 hints used)'
          : `Used ${normalizedStats.totalHintsUsed} child-sketch hint(s) during the investigation`;

    const requestBody = {
      endingTitle,
      playTimeSeconds: normalizedStats.playTimeSeconds,
      cluesCount: normalizedStats.cluesCount,
      wrongAttempts: normalizedStats.wrongAttempts,
      puzzlesSolvedCount: normalizedStats.puzzlesSolvedCount,
      totalHintsUsed: normalizedStats.totalHintsUsed,
      endingVariant: isDenial ? 'denial' : 'awakening',
      language,
      promptContext:
        language === 'fa'
          ? `مدت زمان واقعی کل کاوش: ${formatDuration(normalizedStats.playTimeSeconds, 'fa')} (${normalizedStats.playTimeSeconds} ثانیه) | سرنخ‌ها: ${normalizedStats.cluesCount} | تلاش‌های نادرست: ${normalizedStats.wrongAttempts} | ${hintProfileSummary}. لطفاً در تحلیل خود به استفاده یا عدم استفاده از راهنمایی‌ها و مدت زمان کل بازی اشاره کن.`
          : `Total cumulative playtime: ${formatDuration(normalizedStats.playTimeSeconds, 'en')} (${normalizedStats.playTimeSeconds}s) | Clues collected: ${normalizedStats.cluesCount} | Wrong attempts: ${normalizedStats.wrongAttempts} | ${hintProfileSummary}. Please comment on hint usage and total playtime in the evaluation.`,
    };

    void (async () => {
      try {
        const response = await fetch('/api/case-analysis', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody),
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const data: unknown = await response.json();
        const parsed = parseRemoteAnalysisResponse(data, isDenial, language, normalizedStats);
        if (!cancelled) {
          setAnalysisReport(
            parsed ?? buildFallbackCaseEvaluation(isDenial, language, normalizedStats),
          );
          setAnalysisLoading(false);
        }
      } catch {
        // Silent graceful fallback for offline / local preview without Edge backend
        if (!cancelled) {
          setAnalysisReport(buildFallbackCaseEvaluation(isDenial, language, normalizedStats));
          setAnalysisLoading(false);
        }
      } finally {
        window.clearTimeout(timeoutId);
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [phase, isDenial, language, endingTitle, normalizedStats]);

  // Epilogue staged reveal (remains open until player clicks Continue to Credits)
  useEffect(() => {
    if (creditsFadeTimerRef.current !== null) {
      window.clearTimeout(creditsFadeTimerRef.current);
      creditsFadeTimerRef.current = null;
    }

    if (phase !== 'ending') {
      setRevealedCount(0);
      setEpilogueFadingOut(false);
      setEndingStep('epilogue');
      setDeveloperNotesOpen(false);
      loopTriggeredRef.current = false;
      creditsTransitionStartedRef.current = false;
      return;
    }

    setRevealedCount(0);
    setEpilogueFadingOut(false);
    setEndingStep('epilogue');
    setDeveloperNotesOpen(false);
    loopTriggeredRef.current = false;
    creditsTransitionStartedRef.current = false;

    const delays = isDenial ? DENIAL_STAGE_DELAYS_MS : AWAKENING_STAGE_DELAYS_MS;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setRevealedCount(delays.length);
      return () => {
        if (creditsFadeTimerRef.current !== null) {
          window.clearTimeout(creditsFadeTimerRef.current);
          creditsFadeTimerRef.current = null;
        }
      };
    }

    const timers = delays.map((delayMs, idx) =>
      window.setTimeout(() => {
        setRevealedCount((prev) => Math.max(prev, idx + 1));
      }, delayMs),
    );

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      if (creditsFadeTimerRef.current !== null) {
        window.clearTimeout(creditsFadeTimerRef.current);
        creditsFadeTimerRef.current = null;
      }
    };
  }, [phase, isDenial]);

  const awakeningParagraphs = isFa ? AWAKENING_PARAGRAPHS_FA : AWAKENING_PARAGRAPHS_EN;
  const denialParagraphs = isFa ? DENIAL_PARAGRAPHS_FA : DENIAL_PARAGRAPHS_EN;
  const denialFinalLine = isFa ? DENIAL_FINAL_LINE_FA : DENIAL_FINAL_LINE_EN;

  const formattedDuration = formatDuration(normalizedStats.playTimeSeconds, language);
  const formattedClues = localizeDigits(normalizedStats.cluesCount, language);
  const formattedWrong = localizeDigits(normalizedStats.wrongAttempts, language);
  const formattedHints = localizeDigits(normalizedStats.totalHintsUsed, language);

  const dossierBorderClass = isDenial ? 'border-[#B85858]/28' : 'border-[#E5B878]/25';
  const dossierAccentClass = isDenial ? 'text-[#D48A8A]' : 'text-[#DFB97E]';
  const dossierDividerClass = isDenial ? 'bg-[#B85858]/20' : 'bg-[#E5B878]/20';
  const dossierProgressClass = isDenial ? 'bg-[#C86B6B]/65' : 'bg-[#E5B878]/65';
  const continueBtnClass = isDenial
    ? 'border-[#B85858]/45 bg-[#0F090B] text-[#EFE7E4] hover:border-[#D97272] hover:bg-[#8E2A2A] hover:text-[#FFF8F6] focus-visible:outline-[#D97272]'
    : 'border-[#E5B878]/45 bg-[#0C0F16] text-[#F4ECE0] hover:border-[#F3CA8E] hover:bg-[#E5B878] hover:text-[#080A0F] focus-visible:outline-[#F3CA8E]';

  const renderCaseEvaluationCard = () => (
    <section
      aria-label={isFa ? 'گزارش تحلیل هوشمند پرونده' : 'AI Case Analysis Report'}
      className={`mt-10 w-full border ${dossierBorderClass} bg-[#07090E]/92 p-6 text-start transition-all duration-[1400ms] ease-out sm:mt-12 sm:p-7 [@media(max-height:520px)]:mt-4 [@media(max-height:520px)]:p-4 ${
        revealedCount >= 5 ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-4 opacity-0'
      }`}
    >
      {/* Dossier Header & AI Case Analysis Label */}
      <div className="flex flex-col gap-1.5">
        <div className={`text-xs font-medium tracking-wide ${dossierAccentClass}`}>
          {isFa
            ? 'گزارش تحلیل هوشمند پرونده · ارزیابی روانشناختی و کارآگاهی'
            : 'AI Case Analysis Report · Psychological & Detective Evaluation'}
        </div>
        <h2
          className={`text-base font-semibold text-[#F4ECE0] sm:text-lg ${
            isFa ? 'font-persian' : 'font-display-en'
          }`}
        >
          {isFa ? 'پرونده‌ی ارزیابی بازپرس' : 'Case Psychological Dossier'}
        </h2>
      </div>

      {/* Unboxed Tabular Run Metrics Strip */}
      <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#A8A092]">
        <span className="tabular-nums">
          {isFa ? 'مدت زمان کل کاوش:' : 'Total Playtime:'}{' '}
          <span className="font-mono font-medium text-[#E5DDD0]">{formattedDuration}</span>
        </span>
        <span aria-hidden="true" className="text-[#565D6A]">
          ·
        </span>
        <span className="tabular-nums">
          {isFa ? 'سرنخ‌ها و اسناد:' : 'Clues & Documents:'}{' '}
          <span className="font-mono font-medium text-[#E5DDD0]">{formattedClues}</span>
        </span>
        <span aria-hidden="true" className="text-[#565D6A]">
          ·
        </span>
        <span className="tabular-nums">
          {isFa ? 'تلاش‌های نادرست:' : 'False Leads:'}{' '}
          <span className="font-mono font-medium text-[#E5DDD0]">{formattedWrong}</span>
        </span>
        <span aria-hidden="true" className="text-[#565D6A]">
          ·
        </span>
        <span className="tabular-nums">
          {isFa ? 'راهنمایی‌های استفاده‌شده:' : 'Hints Used:'}{' '}
          <span className="font-mono font-medium text-[#E5DDD0]">{formattedHints}</span>
        </span>
      </div>

      <div className={`my-5 h-px w-full ${dossierDividerClass} [@media(max-height:520px)]:my-3`} />

      {/* Evaluation Body / Subtle Loading State */}
      {analysisLoading || !analysisReport ? (
        <div role="status" aria-live="polite" className="py-3">
          <p
            className={`text-sm text-[#CFC7B9] ${
              isFa ? 'font-persian' : 'font-serif'
            }`}
          >
            {isFa ? 'در حال تنظیم گزارش پرونده...' : 'Compiling case evaluation...'}
          </p>
          <div className="mt-3.5 h-px w-full overflow-hidden bg-white/10">
            <div className={`h-full w-1/3 animate-pulse ${dossierProgressClass}`} />
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div
            className={`text-sm font-semibold ${dossierAccentClass} ${
              isFa ? 'font-persian' : 'font-serif'
            }`}
          >
            {analysisReport.profileTitle}
          </div>

          <div className="space-y-3">
            {analysisReport.paragraphs.map((paragraph, idx) => (
              <p
                key={idx}
                className={`text-sm leading-[2.05] text-[#DDD5C7] sm:text-[15px] [@media(max-height:520px)]:text-xs [@media(max-height:520px)]:leading-relaxed ${
                  isFa ? 'font-persian tracking-[0.01em]' : 'font-serif'
                }`}
              >
                {paragraph}
              </p>
            ))}
          </div>

          <div className="pt-2 text-xs text-[#9C9486]">
            {analysisReport.closingNote}
          </div>
        </div>
      )}

      {/* Case Commendations / Vintage Ink Achievement Stamps */}
      <div className={`mt-6 border-t pt-5 ${isDenial ? 'border-[#B85858]/22' : 'border-[#E5B878]/20'} [@media(max-height:520px)]:mt-3.5 [@media(max-height:520px)]:pt-3`}>
        <div className="mb-3.5 flex items-center justify-between gap-3">
          <div className={`text-xs font-semibold tracking-wide ${dossierAccentClass}`}>
            {COPY[language].endingStamps.sectionTitle}
          </div>
          <div className="font-mono text-[11px] tabular-nums text-[#A8A092]">
            {localizeDigits(earnedStampsCount, language)} / {localizeDigits(achievementStamps.length, language)}{' '}
            <span className="text-[#857E72]">
              {COPY[language].endingStamps.awardedCountLabel}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 [@media(max-height:520px)]:grid-cols-2 [@media(max-height:520px)]:gap-2">
          {achievementStamps.map((stamp) => {
            const Icon = stamp.icon;
            const earnedBorder = isDenial
              ? 'border-[#C86B6B]/60 bg-[#140B0D]/80 ring-1 ring-inset ring-[#C86B6B]/25'
              : 'border-[#E5B878]/55 bg-[#12100B]/80 ring-1 ring-inset ring-[#E5B878]/25';
            const earnedBadge = isDenial
              ? 'border-[#C86B6B]/65 text-[#E8A4A4]'
              : 'border-[#E5B878]/65 text-[#F1C986]';

            return (
              <div
                key={stamp.id}
                style={stamp.earned ? { transform: `rotate(${stamp.tilt})` } : undefined}
                className={`relative flex items-start gap-3 border p-3 transition-opacity [@media(max-height:520px)]:p-2 ${
                  stamp.earned
                    ? earnedBorder
                    : 'border-[#E2D6C2]/10 bg-[#05070B]/60 opacity-45'
                }`}
              >
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center border ${
                    stamp.earned
                      ? isDenial
                        ? 'border-[#C86B6B]/55 bg-[#2A1316]/65 text-[#E59E9E]'
                        : 'border-[#E5B878]/55 bg-[#251D11]/65 text-[#E8BC75]'
                      : 'border-[#E2D6C2]/15 bg-black/40 text-[#767D88]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span
                      className={`text-xs font-semibold ${
                        stamp.earned ? 'text-[#F3ECE0]' : 'text-[#969188]'
                      }`}
                    >
                      {stamp.title}
                    </span>
                    <span
                      className={`border px-1.5 py-0.5 text-[10px] font-medium tracking-wide uppercase ${
                        stamp.earned
                          ? earnedBadge
                          : 'border-[#E2D6C2]/15 text-[#757982]'
                      }`}
                    >
                      {stamp.earned
                        ? COPY[language].endingStamps.stampedBadge
                        : COPY[language].endingStamps.notEarnedBadge}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#AFA799]">
                    {stamp.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );

  const renderContinueToCreditsButton = () => (
    <div
      className={`mt-8 transition-all duration-[1400ms] ease-out [@media(max-height:520px)]:mt-4 ${
        revealedCount >= 5 ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-3 opacity-0'
      }`}
    >
      <button
        type="button"
        onClick={transitionToCredits}
        className={`min-h-[44px] cursor-pointer whitespace-nowrap border px-6 py-2.5 text-sm font-medium transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 [@media(max-height:520px)]:min-h-[36px] [@media(max-height:520px)]:px-5 [@media(max-height:520px)]:py-1.5 [@media(max-height:520px)]:text-xs ${continueBtnClass}`}
      >
        {isFa ? 'ادامه به تیتراژ پایانی' : 'Continue to Credits'}
      </button>
    </div>
  );

  return (
    <>
      {/* Two-Choice Overlay shown after the cracked mirror monocle reflection */}
      {choiceVisible && phase === 'playing' && (
        <div
          dir={isFa ? 'rtl' : 'ltr'}
          style={{
            paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom, 0px))',
            paddingLeft: 'max(1rem, env(safe-area-inset-left, 0px))',
            paddingRight: 'max(1rem, env(safe-area-inset-right, 0px))',
          }}
          className="pointer-events-auto fixed inset-x-0 bottom-0 z-40 bg-gradient-to-t from-[#020306]/96 via-[#04060B]/82 to-transparent px-6 pt-24 pb-10 sm:pb-14 [@media(max-height:520px)]:pt-10 [@media(max-height:520px)]:pb-4"
        >
          <div className="mx-auto w-full max-w-2xl text-center">
            <p className="mb-6 text-xs tracking-wide text-[#C9BFA9]/80 sm:text-sm [@media(max-height:520px)]:mb-2.5">
              {isFa
                ? 'تصویرِ پشتِ شیشه‌ی شکسته چشم به تو دوخته است...'
                : 'The reflection behind the cracked glass stares back at you...'}
            </p>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 [@media(max-height:520px)]:grid-cols-2 [@media(max-height:520px)]:gap-3">
              {/* Choice 1 — Awakening Ending */}
              <button
                type="button"
                onClick={() => onSelectEndingChoice('awakening')}
                className="group flex min-h-[76px] cursor-pointer flex-col items-center justify-center border border-[#E5B878]/50 bg-[#0D1017]/90 px-6 py-4 text-center transition-colors duration-200 hover:border-[#F3CA8E] hover:bg-[#E5B878] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3CA8E] [@media(max-height:520px)]:min-h-[54px] [@media(max-height:520px)]:px-4 [@media(max-height:520px)]:py-2"
              >
                <span className="text-base font-semibold text-[#F4ECE0] transition-colors duration-200 group-hover:text-[#090B10] sm:text-lg [@media(max-height:520px)]:text-sm">
                  {isFa ? 'پذیرش حقیقت' : 'Accept the Truth'}
                </span>
                <span className="mt-1 text-xs text-[#D4B382] transition-colors duration-200 group-hover:text-[#1D170E] [@media(max-height:520px)]:mt-0.5 [@media(max-height:520px)]:text-[11px]">
                  {isFa ? 'پایان بیداری' : 'Awakening Ending'}
                </span>
              </button>

              {/* Choice 2 — Eternal Loop Ending (Denial) */}
              <button
                type="button"
                onClick={() => onSelectEndingChoice('denial')}
                className="group flex min-h-[76px] cursor-pointer flex-col items-center justify-center border border-[#B85858]/45 bg-[#0D0A0D]/90 px-6 py-4 text-center transition-colors duration-200 hover:border-[#D97272] hover:bg-[#8E2A2A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D97272] [@media(max-height:520px)]:min-h-[54px] [@media(max-height:520px)]:px-4 [@media(max-height:520px)]:py-2"
              >
                <span className="text-base font-semibold text-[#EFE7E4] transition-colors duration-200 group-hover:text-[#FFF8F6] sm:text-lg [@media(max-height:520px)]:text-sm">
                  {isFa ? 'انکار حقیقت' : 'Deny the Truth'}
                </span>
                <span className="mt-1 text-xs text-[#C48C8C] transition-colors duration-200 group-hover:text-[#F8D8D8] [@media(max-height:520px)]:mt-0.5 [@media(max-height:520px)]:text-[11px]">
                  {isFa ? 'پایان حلقه ابدی' : 'Eternal Loop Ending'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Smooth / Rapid Fade-to-Black Curtain */}
      {endingFade > 0.001 && phase !== 'ending' && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-40 bg-[#020305] transition-opacity duration-150 ease-linear"
          style={{ opacity: Math.min(1, Math.max(0, endingFade)) }}
        />
      )}

      {/* Ending Epilogue Screen + AI Case Psychological & Detective Evaluation */}
      {phase === 'ending' && endingStep === 'epilogue' && (
        <div
          dir={isFa ? 'rtl' : 'ltr'}
          style={{
            paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))',
            paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))',
            paddingLeft: 'max(1rem, env(safe-area-inset-left, 0px))',
            paddingRight: 'max(1rem, env(safe-area-inset-right, 0px))',
          }}
          className={`noir-scrollbar pointer-events-auto fixed inset-0 z-50 h-[100dvh] overflow-y-auto bg-[#020305] transition-opacity duration-[900ms] ease-out ${
            epilogueFadingOut ? 'opacity-0' : 'opacity-100'
          }`}
        >
          {!isDenial && (
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(235,194,132,0.065)_0%,rgba(2,3,5,0)_62%)]"
            />
          )}

          {isDenial ? (
            /* Eternal Loop (Denial) Epilogue */
            <div className="relative mx-auto flex min-h-full w-full max-w-2xl flex-col items-center justify-center px-6 py-16 text-center sm:px-10 sm:py-20 [@media(max-height:520px)]:py-5">
              <div className="space-y-8 sm:space-y-9 [@media(max-height:520px)]:space-y-3">
                {denialParagraphs.map((text, idx) => {
                  const visible = revealedCount >= idx + 1;
                  return (
                    <p
                      key={idx}
                      className={`text-base font-normal leading-[2.15] text-[#DCD5CA] transition-all duration-[1300ms] ease-out sm:text-lg sm:leading-[2.25] [@media(max-height:520px)]:text-sm [@media(max-height:520px)]:leading-relaxed ${
                        isFa ? 'font-persian tracking-[0.01em]' : 'font-serif'
                      } ${visible ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'}`}
                    >
                      {text}
                    </p>
                  );
                })}
              </div>

              {/* Two blank lines of vertical spacing before the final poetic line */}
              <p
                className={`mt-16 text-base font-semibold leading-[2.2] text-[#F5EFE4] transition-all duration-[1400ms] ease-out sm:mt-20 sm:text-xl sm:leading-[2.25] [@media(max-height:520px)]:mt-4 [@media(max-height:520px)]:text-sm [@media(max-height:520px)]:leading-relaxed ${
                  isFa ? 'font-persian tracking-[0.01em]' : 'font-serif'
                } ${revealedCount >= 4 ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'}`}
              >
                {denialFinalLine}
              </p>

              {/* Eternal Loop Ending Title */}
              <div
                className={`mt-14 w-full transition-all duration-[1400ms] ease-out sm:mt-16 [@media(max-height:520px)]:mt-4 ${
                  revealedCount >= 5 ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
                }`}
              >
                <div className="mx-auto mb-8 h-px w-28 bg-gradient-to-r from-transparent via-[#B85858]/45 to-transparent [@media(max-height:520px)]:mb-3" />
                <h1
                  className={`text-balance text-2xl font-bold tracking-tight text-[#E8D5D0] sm:text-3xl [@media(max-height:520px)]:text-xl ${
                    isFa ? 'font-persian' : 'font-display-en'
                  }`}
                >
                  {endingTitle}
                </h1>
              </div>

              {renderCaseEvaluationCard()}
              {renderContinueToCreditsButton()}
            </div>
          ) : (
            /* Awakening Ending Epilogue over soft piano melody */
            <div className="relative mx-auto flex min-h-full w-full max-w-2xl flex-col items-center justify-center px-6 py-16 text-center sm:px-10 sm:py-20 [@media(max-height:520px)]:py-5">
              <div className="space-y-8 sm:space-y-9 [@media(max-height:520px)]:space-y-3">
                {awakeningParagraphs.map((text, idx) => {
                  const visible = revealedCount >= idx + 1;
                  return (
                    <p
                      key={idx}
                      className={`text-base leading-[2.15] text-[#ECE4D6] transition-all duration-[1400ms] ease-out sm:text-lg sm:leading-[2.25] [@media(max-height:520px)]:text-sm [@media(max-height:520px)]:leading-relaxed ${
                        isFa ? 'font-persian tracking-[0.01em]' : 'font-serif'
                      } ${visible ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'}`}
                    >
                      {text}
                    </p>
                  );
                })}
              </div>

              {/* Ending Title */}
              <div
                className={`mt-14 w-full transition-all duration-[1400ms] ease-out sm:mt-16 [@media(max-height:520px)]:mt-4 ${
                  revealedCount >= 5 ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
                }`}
              >
                <div className="mx-auto mb-8 h-px w-28 bg-gradient-to-r from-transparent via-[#E5B878]/45 to-transparent [@media(max-height:520px)]:mb-3" />
                <h1
                  className={`text-balance text-2xl font-bold tracking-tight text-[#F3DFBE] sm:text-3xl [@media(max-height:520px)]:text-xl ${
                    isFa ? 'font-persian' : 'font-display-en'
                  }`}
                >
                  {endingTitle}
                </h1>
              </div>

              {renderCaseEvaluationCard()}
              {renderContinueToCreditsButton()}
            </div>
          )}
        </div>
      )}

      {/* Post-Epilogue Credits Screen */}
      {phase === 'ending' && endingStep === 'credits' && (
        <CreditsScreen
          language={language}
          variant={isDenial ? 'denial' : 'awakening'}
          onReturnToMainMenu={!isDenial ? onReturnToMainMenu : undefined}
          onOpenDeveloperNotes={
            !isDenial ? () => setDeveloperNotesOpen(true) : undefined
          }
          onCreditsComplete={isDenial ? triggerEternalLoopOnce : undefined}
        />
      )}

      {/* Developer's Note Modal opened from Awakening Credits */}
      {phase === 'ending' && (
        <DeveloperNotesModal
          isOpen={developerNotesOpen}
          language={language}
          onClose={() => setDeveloperNotesOpen(false)}
        />
      )}
    </>
  );
};
