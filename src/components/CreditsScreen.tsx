import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundManager } from '../game/core/soundManager';
import type { Language } from '../game/types';
import { DeveloperNotesModal } from './DeveloperNotesModal';

export interface CreditsScreenProps {
  language: Language;
  variant: 'awakening' | 'denial';
  onReturnToMainMenu?: () => void;
  onOpenDeveloperNotes?: () => void;
  onCreditsComplete?: () => void;
}

interface CreditsCopy {
  gameTitle: string;
  gameSubtitle: string;
  designRole: string;
  designName: string;
  musicRole: string;
  musicName: string;
  voiceGroupTitle: string;
  protagonistRole: string;
  protagonistName: string;
  motherRole: string;
  motherName: string;
  oldManOfficerRole: string;
  oldManOfficerName: string;
  techRole: string;
  techStack: string;
  mainMenuBtn: string;
  developerNoteBtn: string;
  continueBtn: string;
  creatorNoteBtn: string;
}

const CREDITS_COPY: Record<Language, CreditsCopy> = {
  fa: {
    gameTitle: 'چشمِ کرکس',
    gameSubtitle: "THE VULTURE'S EYE",
    designRole: 'طراحی، برنامه‌نویسی و کارگردانی',
    designName: 'آرش گودرزوند چگینی',
    musicRole: 'کمک کارگردان، آهنگسازی و طراحی صدا',
    musicName: 'امیررضا دلاوری',
    voiceGroupTitle: 'صداپیشگان',
    protagonistRole: 'شخصیت اصلی (راوی)',
    protagonistName: 'دانیال ویسی',
    motherRole: 'مادر',
    motherName: 'شقایق مسافر',
    oldManOfficerRole: 'صداپیشه پیرمرد و مأمور پلیس',
    oldManOfficerName: 'ماهان مؤیدی',
    techRole: 'موتور و فناوری',
    techStack: 'Three.js • React • TypeScript • Web Audio HRTF',
    mainMenuBtn: 'بازگشت به منوی اصلی',
    developerNoteBtn: 'یادداشت سازنده',
    continueBtn: 'ادامه دادن',
    creatorNoteBtn: 'یادداشت سازنده',
  },
  en: {
    gameTitle: "The Vulture's Eye",
    gameSubtitle: 'CHESHME KARKAS',
    designRole: 'Game Design, Programming & Direction',
    designName: 'Arash Goodarzvand Chegini',
    musicRole: 'Assistant Director, Music & Sound Design',
    musicName: 'AmirReza Delavari',
    voiceGroupTitle: 'Voice Acting',
    protagonistRole: 'Protagonist',
    protagonistName: 'Danial Vaisi',
    motherRole: 'Mother',
    motherName: 'Shaghayegh Mosafer',
    oldManOfficerRole: 'Old Man & Police Officer Voice',
    oldManOfficerName: 'Mahan Moayedi',
    techRole: 'Engine & Tech',
    techStack: 'Three.js • React • TypeScript • Web Audio HRTF',
    mainMenuBtn: 'Main Menu',
    developerNoteBtn: "Developer's Note",
    continueBtn: 'Continue',
    creatorNoteBtn: "Creator's Note",
  },
};

// Staggered reveal schedule (ms): Title -> Design -> Music -> Voice -> Tech -> Actions
const CREDITS_STAGE_DELAYS_MS = [250, 1800, 3600, 5500, 7700, 9900];

export const CreditsScreen: React.FC<CreditsScreenProps> = ({
  language,
  variant,
  onReturnToMainMenu,
  onOpenDeveloperNotes,
  onCreditsComplete,
}) => {
  const isFa = language === 'fa';
  const isDenial = variant === 'denial';
  const copy = CREDITS_COPY[language];

  const [revealedCount, setRevealedCount] = useState<number>(0);
  const [fadingOut, setFadingOut] = useState<boolean>(false);
  const [denialNotesOpen, setDenialNotesOpen] = useState<boolean>(false);
  const completedRef = useRef<boolean>(false);
  const continueTimerRef = useRef<number | null>(null);

  const handleDenialContinue = useCallback(() => {
    if (completedRef.current || continueTimerRef.current !== null) return;
    setDenialNotesOpen(false);
    setFadingOut(true);
    soundManager.stopMusic(0.85);
    continueTimerRef.current = window.setTimeout(() => {
      continueTimerRef.current = null;
      if (completedRef.current) return;
      completedRef.current = true;
      onCreditsComplete?.();
    }, 850);
  }, [onCreditsComplete]);

  const handleOpenCreatorNotes = useCallback(() => {
    if (onOpenDeveloperNotes) {
      onOpenDeveloperNotes();
    } else {
      setDenialNotesOpen(true);
    }
  }, [onOpenDeveloperNotes]);

  useEffect(() => {
    completedRef.current = false;
    setFadingOut(false);
    setDenialNotesOpen(false);
    setRevealedCount(0);

    soundManager.fadeInMusic('credits_theme', {
      targetVolume: 0.68,
      fadeDurationSec: 1.8,
      fadeOutPrevSec: 1.4,
      loop: true,
    });

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setRevealedCount(CREDITS_STAGE_DELAYS_MS.length);
      return () => {
        if (continueTimerRef.current !== null) {
          window.clearTimeout(continueTimerRef.current);
          continueTimerRef.current = null;
        }
        soundManager.stopMusic(0.45);
      };
    }

    const timers = CREDITS_STAGE_DELAYS_MS.map((delayMs, idx) =>
      window.setTimeout(() => {
        setRevealedCount((prev) => Math.max(prev, idx + 1));
      }, delayMs),
    );

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      if (continueTimerRef.current !== null) {
        window.clearTimeout(continueTimerRef.current);
        continueTimerRef.current = null;
      }
      soundManager.stopMusic(0.45);
    };
  }, [isDenial]);

  const roleAccentClass = isDenial ? 'text-[#C88888]' : 'text-[#D8B47E]';
  const dividerGradientClass = isDenial
    ? 'from-transparent via-[#B85858]/45 to-transparent'
    : 'from-transparent via-[#E5B878]/45 to-transparent';

  return (
    <div
      dir={isFa ? 'rtl' : 'ltr'}
      style={{
        paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))',
        paddingLeft: 'max(1rem, env(safe-area-inset-left, 0px))',
        paddingRight: 'max(1rem, env(safe-area-inset-right, 0px))',
      }}
      className={`pointer-events-auto fixed inset-0 z-50 h-[100dvh] overflow-y-auto bg-[#020305] transition-opacity duration-[900ms] ease-out ${
        isFa ? 'font-persian' : 'font-ui-en'
      } ${fadingOut ? 'opacity-0' : 'opacity-100'}`}
    >
      {/* Subtle atmospheric glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background: isDenial
            ? 'radial-gradient(circle at 50% 42%, rgba(160, 68, 68, 0.065) 0%, rgba(2, 3, 5, 0) 64%)'
            : 'radial-gradient(circle at 50% 42%, rgba(229, 184, 120, 0.065) 0%, rgba(2, 3, 5, 0) 64%)',
        }}
      />

      {/* Edge scrims for clean cinematic framing */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-20 bg-gradient-to-b from-[#020305] to-transparent [@media(max-height:520px)]:h-8"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#020305] to-transparent [@media(max-height:520px)]:h-8"
      />

      <div className="relative mx-auto flex min-h-full w-full max-w-2xl flex-col items-center justify-center px-6 py-16 text-center sm:px-10 sm:py-20 [@media(max-height:520px)]:py-4">
        {/* Title Lockup */}
        <div
          className={`transition-all duration-[1300ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
            revealedCount >= 1
              ? 'translate-y-0 opacity-100'
              : 'translate-y-6 opacity-0'
          }`}
        >
          <h1
            className={`text-balance text-3xl font-bold tracking-tight text-[#F5EFE4] sm:text-4xl [@media(max-height:520px)]:text-2xl ${
              isFa ? 'font-persian' : 'font-display-en'
            }`}
          >
            {copy.gameTitle}
          </h1>
          <p
            dir="ltr"
            className="mt-2 text-xs font-medium tracking-[0.28em] text-[#9EA7B3] uppercase [@media(max-height:520px)]:mt-1 [@media(max-height:520px)]:text-[10px]"
          >
            {copy.gameSubtitle}
          </p>
          <div
            className={`mx-auto mt-7 h-px w-32 bg-gradient-to-r ${dividerGradientClass} [@media(max-height:520px)]:mt-2.5`}
          />
        </div>

        {/* Credits Stack */}
        <div className="mt-10 w-full space-y-9 sm:mt-12 sm:space-y-10 [@media(max-height:520px)]:mt-3.5 [@media(max-height:520px)]:space-y-3">
          {/* Game Design, Programming & Direction */}
          <div
            className={`transition-all duration-[1300ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
              revealedCount >= 2
                ? 'translate-y-0 opacity-100'
                : 'translate-y-6 opacity-0'
            }`}
          >
            <div className={`text-xs font-medium sm:text-[13px] ${roleAccentClass}`}>
              {copy.designRole}
            </div>
            <div className="mt-2 text-lg font-semibold text-[#F4ECE0] sm:text-xl [@media(max-height:520px)]:mt-0.5 [@media(max-height:520px)]:text-sm">
              {copy.designName}
            </div>
          </div>

          {/* Music & Sound Design */}
          <div
            className={`transition-all duration-[1300ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
              revealedCount >= 3
                ? 'translate-y-0 opacity-100'
                : 'translate-y-6 opacity-0'
            }`}
          >
            <div className={`text-xs font-medium sm:text-[13px] ${roleAccentClass}`}>
              {copy.musicRole}
            </div>
            <div className="mt-2 text-lg font-semibold text-[#F4ECE0] sm:text-xl [@media(max-height:520px)]:mt-0.5 [@media(max-height:520px)]:text-sm">
              {copy.musicName}
            </div>
          </div>

          {/* Voice Acting */}
          <div
            className={`transition-all duration-[1300ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
              revealedCount >= 4
                ? 'translate-y-0 opacity-100'
                : 'translate-y-6 opacity-0'
            }`}
          >
            <div className={`text-xs font-medium sm:text-[13px] ${roleAccentClass}`}>
              {copy.voiceGroupTitle}
            </div>
            <div className="mt-3.5 space-y-2.5 text-base sm:text-lg [@media(max-height:520px)]:mt-1.5 [@media(max-height:520px)]:space-y-1 [@media(max-height:520px)]:text-xs">
              <div className="flex flex-wrap items-baseline justify-center gap-x-2.5 gap-y-0.5">
                <span className="text-sm text-[#A9A296] [@media(max-height:520px)]:text-xs">{copy.protagonistRole}</span>
                <span aria-hidden="true" className="text-[#5E6572]">
                  —
                </span>
                <span className="font-semibold text-[#F4ECE0]">{copy.protagonistName}</span>
              </div>
              <div className="flex flex-wrap items-baseline justify-center gap-x-2.5 gap-y-0.5">
                <span className="text-sm text-[#A9A296] [@media(max-height:520px)]:text-xs">{copy.motherRole}</span>
                <span aria-hidden="true" className="text-[#5E6572]">
                  —
                </span>
                <span className="font-semibold text-[#F4ECE0]">{copy.motherName}</span>
              </div>
              <div className="flex flex-wrap items-baseline justify-center gap-x-2.5 gap-y-0.5">
                <span className="text-sm text-[#A9A296] [@media(max-height:520px)]:text-xs">{copy.oldManOfficerRole}:</span>
                <span className="font-semibold text-[#F4ECE0]">{copy.oldManOfficerName}</span>
              </div>
            </div>
          </div>

          {/* Engine & Tech */}
          <div
            className={`transition-all duration-[1300ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
              revealedCount >= 5
                ? 'translate-y-0 opacity-100'
                : 'translate-y-6 opacity-0'
            }`}
          >
            <div className={`text-xs font-medium sm:text-[13px] ${roleAccentClass}`}>
              {copy.techRole}
            </div>
            <div
              dir="ltr"
              className="mt-2 font-mono text-xs tracking-wide text-[#B7B0A4] sm:text-sm [@media(max-height:520px)]:mt-0.5 [@media(max-height:520px)]:text-[11px]"
            >
              {copy.techStack}
            </div>
          </div>
        </div>

        {/* Post-Credits Actions (Awakening Ending) */}
        {!isDenial && (
          <div
            className={`mt-12 w-full transition-all duration-[1200ms] ease-[cubic-bezier(0.16,1,0.3,1)] sm:mt-14 [@media(max-height:520px)]:mt-4 ${
              revealedCount >= 6
                ? 'translate-y-0 opacity-100'
                : 'pointer-events-none translate-y-4 opacity-0'
            }`}
          >
            <div
              className={`mx-auto mb-8 h-px w-28 bg-gradient-to-r ${dividerGradientClass} [@media(max-height:520px)]:mb-3`}
            />
            <div className="flex flex-wrap items-center justify-center gap-4">
              {onReturnToMainMenu && (
                <button
                  type="button"
                  onClick={onReturnToMainMenu}
                  className="min-h-[44px] cursor-pointer whitespace-nowrap border border-[#E5B878]/50 bg-[#0E1118] px-7 py-2.5 text-sm font-semibold text-[#F4ECE0] transition-colors duration-200 hover:border-[#F3CA8E] hover:bg-[#E5B878] hover:text-[#080A0F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3CA8E] [@media(max-height:520px)]:min-h-[34px] [@media(max-height:520px)]:px-5 [@media(max-height:520px)]:py-1.5 [@media(max-height:520px)]:text-xs"
                >
                  {copy.mainMenuBtn}
                </button>
              )}
              {onOpenDeveloperNotes && (
                <button
                  type="button"
                  onClick={onOpenDeveloperNotes}
                  className="min-h-[44px] cursor-pointer whitespace-nowrap border border-[#8fa9c2]/35 bg-[#090B11] px-6 py-2.5 text-sm font-medium text-[#D6CFC2] transition-colors duration-200 hover:border-[#9ec0df]/70 hover:bg-[#121722] hover:text-[#F8F5EF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9ec0df] [@media(max-height:520px)]:min-h-[34px] [@media(max-height:520px)]:px-5 [@media(max-height:520px)]:py-1.5 [@media(max-height:520px)]:text-xs"
                >
                  {copy.developerNoteBtn}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Post-Credits Actions (Ending 2 — Denial / Eternal Loop) */}
        {isDenial && (
          <div
            className={`mt-12 w-full transition-all duration-[1200ms] ease-[cubic-bezier(0.16,1,0.3,1)] sm:mt-14 [@media(max-height:520px)]:mt-4 ${
              revealedCount >= 6
                ? 'translate-y-0 opacity-100'
                : 'pointer-events-none translate-y-4 opacity-0'
            }`}
          >
            <div
              className={`mx-auto mb-8 h-px w-28 bg-gradient-to-r ${dividerGradientClass} [@media(max-height:520px)]:mb-3`}
            />
            <div className="flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={handleDenialContinue}
                className="min-h-[44px] cursor-pointer whitespace-nowrap border border-[#C86464]/55 bg-[#120B0E] px-7 py-2.5 text-sm font-semibold text-[#F4ECE0] transition-colors duration-200 hover:border-[#E28484] hover:bg-[#8E2A2A] hover:text-[#FFF8F6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E28484] [@media(max-height:520px)]:min-h-[34px] [@media(max-height:520px)]:px-5 [@media(max-height:520px)]:py-1.5 [@media(max-height:520px)]:text-xs"
              >
                {copy.continueBtn}
              </button>
              <button
                type="button"
                onClick={handleOpenCreatorNotes}
                className="min-h-[44px] cursor-pointer whitespace-nowrap border border-[#8fa9c2]/35 bg-[#090B11] px-6 py-2.5 text-sm font-medium text-[#D6CFC2] transition-colors duration-200 hover:border-[#9ec0df]/70 hover:bg-[#121722] hover:text-[#F8F5EF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9ec0df] [@media(max-height:520px)]:min-h-[34px] [@media(max-height:520px)]:px-5 [@media(max-height:520px)]:py-1.5 [@media(max-height:520px)]:text-xs"
              >
                {copy.creatorNoteBtn}
              </button>
            </div>
          </div>
        )}
      </div>

      {isDenial && (
        <DeveloperNotesModal
          isOpen={denialNotesOpen}
          language={language}
          onClose={() => setDenialNotesOpen(false)}
        />
      )}
    </div>
  );
};

export default CreditsScreen;
