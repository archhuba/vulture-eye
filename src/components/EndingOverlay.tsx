import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CreditsScreen } from './CreditsScreen';
import { DeveloperNotesModal } from './DeveloperNotesModal';
import type { GamePhase, Language } from '../game/types';

export interface EndingOverlayProps {
  phase: GamePhase;
  language: Language;
  endingFade: number;
  choiceVisible: boolean;
  endingVariant: 'awakening' | 'denial' | null;
  onSelectEndingChoice: (choice: 'awakening' | 'denial') => void;
  onReturnToMainMenu: () => void;
  onRestartEternalLoop: () => void;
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

// Final text finishes fading in at ~14.8s (13400ms start + 1400ms transition),
// followed by a full 12-second reading pause before transitioning to Credits.
const AWAKENING_STAGE_DELAYS_MS = [350, 3400, 7200, 11000, 13400];
const DENIAL_STAGE_DELAYS_MS = [550, 3600, 7200, 11200, 13400];
const EPILOGUE_READING_PAUSE_MS = 12000;
const EPILOGUE_FINAL_FADE_MS = 1400;
const EPILOGUE_EXIT_FADE_MS = 900;

export const EndingOverlay: React.FC<EndingOverlayProps> = ({
  phase,
  language,
  endingFade,
  choiceVisible,
  endingVariant,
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
  const loopTriggeredRef = useRef<boolean>(false);

  const triggerEternalLoopOnce = useCallback(() => {
    if (loopTriggeredRef.current) return;
    loopTriggeredRef.current = true;
    onRestartEternalLoop();
  }, [onRestartEternalLoop]);

  useEffect(() => {
    if (phase !== 'ending') {
      setRevealedCount(0);
      setEpilogueFadingOut(false);
      setEndingStep('epilogue');
      setDeveloperNotesOpen(false);
      loopTriggeredRef.current = false;
      return;
    }

    setRevealedCount(0);
    setEpilogueFadingOut(false);
    setEndingStep('epilogue');
    setDeveloperNotesOpen(false);
    loopTriggeredRef.current = false;

    const delays = isDenial ? DENIAL_STAGE_DELAYS_MS : AWAKENING_STAGE_DELAYS_MS;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setRevealedCount(delays.length);
      const fadeOutTimer = window.setTimeout(() => {
        setEpilogueFadingOut(true);
      }, EPILOGUE_READING_PAUSE_MS);
      const creditsTimer = window.setTimeout(() => {
        setEndingStep('credits');
      }, EPILOGUE_READING_PAUSE_MS + EPILOGUE_EXIT_FADE_MS);

      return () => {
        window.clearTimeout(fadeOutTimer);
        window.clearTimeout(creditsTimer);
      };
    }

    const timers = delays.map((delayMs, idx) =>
      window.setTimeout(() => {
        setRevealedCount((prev) => Math.max(prev, idx + 1));
      }, delayMs),
    );

    const lastRevealStartMs = delays[delays.length - 1] ?? 13400;
    const readingHoldStartMs = lastRevealStartMs + EPILOGUE_FINAL_FADE_MS;
    const epilogueFadeStartMs = readingHoldStartMs + EPILOGUE_READING_PAUSE_MS;

    timers.push(
      window.setTimeout(() => {
        setEpilogueFadingOut(true);
      }, epilogueFadeStartMs),
    );
    timers.push(
      window.setTimeout(() => {
        setEndingStep('credits');
      }, epilogueFadeStartMs + EPILOGUE_EXIT_FADE_MS),
    );

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [phase, isDenial]);

  const awakeningParagraphs = isFa ? AWAKENING_PARAGRAPHS_FA : AWAKENING_PARAGRAPHS_EN;
  const denialParagraphs = isFa ? DENIAL_PARAGRAPHS_FA : DENIAL_PARAGRAPHS_EN;
  const denialFinalLine = isFa ? DENIAL_FINAL_LINE_FA : DENIAL_FINAL_LINE_EN;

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

      {/* Ending Epilogue Screen (holds for 12s after final line, then transitions to Credits) */}
      {phase === 'ending' && endingStep === 'epilogue' && (
        <div
          dir={isFa ? 'rtl' : 'ltr'}
          style={{
            paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))',
            paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))',
            paddingLeft: 'max(1rem, env(safe-area-inset-left, 0px))',
            paddingRight: 'max(1rem, env(safe-area-inset-right, 0px))',
          }}
          className={`pointer-events-auto fixed inset-0 z-50 h-[100dvh] overflow-y-auto bg-[#020305] transition-opacity duration-[900ms] ease-out ${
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
            <div className="relative mx-auto flex min-h-full w-full max-w-2xl flex-col items-center justify-center px-6 py-16 text-center sm:px-10 sm:py-24 [@media(max-height:520px)]:py-5">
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
                  {isFa ? 'پایان حلقه ابدی — انکار' : 'Eternal Loop Ending — Denial'}
                </h1>
              </div>
            </div>
          ) : (
            /* Awakening Ending Epilogue over soft piano melody */
            <div className="relative mx-auto flex min-h-full w-full max-w-2xl flex-col items-center justify-center px-6 py-16 text-center sm:px-10 sm:py-24 [@media(max-height:520px)]:py-5">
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
                  {isFa ? 'پایان بیداری — رهایی' : 'Awakening Ending — Release'}
                </h1>
              </div>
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
