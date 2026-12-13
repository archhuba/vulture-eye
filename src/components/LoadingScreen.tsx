import React, { useEffect, useRef, useState } from 'react';
import {
  getAssetPreloadSnapshot,
  retryFailedAssetPreload,
  startFullAssetPreload,
  subscribeAssetPreload,
  type AssetPreloadSnapshot,
} from '../game/core/assetPreloader';
import { COPY } from '../game/localization';
import type { Language } from '../game/types';
import { enterFullscreen } from './OrientationBlockerOverlay';

export interface LoadingScreenProps {
  /** Loading completion percentage (0 to 100), controlled externally by App.tsx */
  progress: number;
  /** Dynamic loading status message */
  statusText?: string;
  /** Active UI language */
  language?: Language;
  /** True when progress >= 100 and WebGL shaders/assets are ready */
  isReady: boolean;
  /** Gates asset download start until portrait orientation lock clears on mobile */
  canStartPreload?: boolean;
  /** Fired synchronously on click to unlock AudioContext inside user gesture before fade-out completes */
  onEnterStart?: () => void;
  /** Triggered when user clicks Enter House after fade-out completes */
  onEnter: () => void;
}

const PERSIAN_SLOW_CONNECTION_WARNING =
  '«سرعت اینترنت شما پایین است؛ بارگذاری اولیه ممکن است کمی بیشتر طول بکشد، لطفاً شکیبا باشید.»';
const ENGLISH_SLOW_CONNECTION_WARNING =
  '"Your connection speed is slow; initial loading may take a little longer. Please wait."';

function formatMegabytes(bytes: number): string {
  const mb = Math.max(0, bytes) / (1024 * 1024);
  return mb.toFixed(1);
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  progress,
  statusText,
  language = 'fa',
  isReady,
  canStartPreload = true,
  onEnterStart,
  onEnter,
}) => {
  const isFa = language === 'fa';
  const loadingCopy = COPY[language].loading;
  const [isFadingOut, setIsFadingOut] = useState<boolean>(false);
  const [preloadSnap, setPreloadSnap] = useState<AssetPreloadSnapshot>(() =>
    getAssetPreloadSnapshot(),
  );
  const fadeTimerRef = useRef<number | null>(null);
  const enteredRef = useRef<boolean>(false);

  useEffect(() => {
    const unsubscribe = subscribeAssetPreload((snapshot) => {
      setPreloadSnap(snapshot);
    });
    if (canStartPreload) {
      void startFullAssetPreload();
    }
    return () => {
      unsubscribe();
    };
  }, [canStartPreload]);

  useEffect(() => {
    return () => {
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
      }
    };
  }, []);

  // Gate lobby entry until both engine readiness AND verified full-asset preload complete.
  // Phase 1 (0%..89%): asset manifest download.
  // Phase 2 (90%..94%): integrity verification & targeted retries.
  // Phase 3 (95%..99% -> 100%): frame-sliced 3D scene & shader init.
  const effectiveReady = Boolean(isReady && preloadSnap.done);
  const isVerificationOrRetry =
    !preloadSnap.done &&
    (preloadSnap.stage === 'verifying' ||
      preloadSnap.stage === 'retrying' ||
      preloadSnap.stage === 'failed');
  const isPreloadFailed = !preloadSnap.done && preloadSnap.stage === 'failed';

  const effectiveProgress = effectiveReady
    ? 100
    : !preloadSnap.done
      ? isVerificationOrRetry
        ? Math.min(94, 90 + preloadSnap.retryAttempt)
        : Math.max(0, Math.min(89, Math.floor(preloadSnap.percent * 0.89)))
      : Math.max(
          95,
          Math.min(
            99,
            95 + Math.round(((Math.max(85, Math.min(99, progress)) - 85) / 14) * 4),
          ),
        );
  const clampedProgress = Math.max(0, Math.min(100, effectiveProgress));
  const openFactor = clampedProgress / 100;

  const clampedDownloadedBytes = Math.min(preloadSnap.downloadedBytes, preloadSnap.totalBytes);
  const downloadedMB = formatMegabytes(clampedDownloadedBytes);
  const totalMB = formatMegabytes(preloadSnap.totalBytes);
  const resolvedStatus = effectiveReady
    ? loadingCopy.ready
    : !preloadSnap.done
      ? preloadSnap.stage === 'verifying'
        ? loadingCopy.verifying
        : preloadSnap.stage === 'retrying'
          ? `${loadingCopy.retrying} (${preloadSnap.retryAttempt}/${preloadSnap.maxRetries})`
          : preloadSnap.stage === 'failed'
            ? loadingCopy.failedTitle
            : loadingCopy.audio
      : statusText || loadingCopy.building;

  // Interpolate eyelid curve from a narrow slit to a wide, piercing eye
  const upperCtrlY = 60 - (3 + openFactor * 48);
  const lowerCtrlY = 60 + (3 + openFactor * 48);
  const lidPath = `M 22 60 Q 120 ${upperCtrlY} 218 60 Q 120 ${lowerCtrlY} 22 60 Z`;

  // Pupil sharpens and constricts as progress nears 100%
  const pupilRadius = 13 - openFactor * 6.2;
  const blurDeviation = Math.max(0.2, (1 - openFactor) * 2.1);

  const handleEnterClick = () => {
    if (!effectiveReady || isFadingOut || enteredRef.current) return;
    enteredRef.current = true;
    setIsFadingOut(true);

    // Request Fullscreen cleanly across desktop and mobile inside the user tap gesture
    enterFullscreen();

    // Unlock Web Audio synchronously inside the user gesture before fading out
    onEnterStart?.();

    // Fade out entire LoadingScreen over 0.6s, then hand off via onEnter
    fadeTimerRef.current = window.setTimeout(() => {
      onEnter();
    }, 600);
  };

  const handleRetryFailedClick = () => {
    if (!isPreloadFailed) return;
    void retryFailedAssetPreload();
  };

  return (
    <div
      dir={isFa ? 'rtl' : 'ltr'}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#050608] text-[#e6dfd3] select-none transition-opacity duration-[600ms] ease-out [@media(max-height:500px)]:pb-7 ${
        isFadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
      style={{
        fontFamily: isFa
          ? "'Vazirmatn', 'IRANSans', 'Segoe UI', Tahoma, sans-serif"
          : "'Inter', 'Segoe UI', sans-serif",
      }}
    >
      <style>{`
        @keyframes loadingGrainShift {
          0%, 100% { transform: translate(0, 0); }
          25% { transform: translate(-2%, 1.5%); }
          50% { transform: translate(1.5%, -2%); }
          75% { transform: translate(-1.5%, -1%); }
        }
        @keyframes auraBreath {
          0%, 100% { opacity: 0.45; transform: scale(1); }
          50% { opacity: 0.85; transform: scale(1.06); }
        }
        .loading-grain {
          background-image: radial-gradient(rgba(255, 255, 255, 0.06) 1px, transparent 0);
          background-size: 3px 3px;
          animation: loadingGrainShift 0.35s steps(2) infinite;
        }
        .loading-eye-aura {
          animation: auraBreath 4s ease-in-out infinite;
        }
      `}</style>

      {/* Atmospheric Dark Vignette & Subtle Film Grain */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at center, rgba(16, 22, 30, 0.24) 0%, rgba(5, 6, 8, 0.88) 58%, rgba(2, 2, 3, 0.99) 100%)',
        }}
      />
      <div className="loading-grain pointer-events-none absolute inset-0 opacity-35 mix-blend-overlay" />

      {/* Centerpiece Container */}
      <div className="relative z-10 flex w-full max-w-md flex-col items-center px-6 [@media(max-height:500px)]:px-4">
        {/* Minimalist Vulture Eye SVG */}
        <div className="relative mb-8 flex items-center justify-center [@media(max-height:500px)]:mb-2">
          <div
            className="loading-eye-aura pointer-events-none absolute h-28 w-44 rounded-full bg-[#9ec0df]/15 blur-2xl transition-opacity duration-500 [@media(max-height:500px)]:h-16 [@media(max-height:500px)]:w-28"
            style={{ opacity: 0.15 + openFactor * 0.75 }}
          />

          <svg
            viewBox="0 0 240 120"
            className="w-56 sm:w-64 drop-shadow-[0_0_24px_rgba(158,192,223,0.22)] [@media(max-height:500px)]:w-36"
            aria-hidden="true"
          >
            <defs>
              <clipPath id="vultureEyeClip">
                <path d={lidPath} />
              </clipPath>
              <radialGradient id="vultureEyeIris" cx="46%" cy="44%" r="54%">
                <stop offset="0%" stopColor="#e5f1fc" />
                <stop offset="48%" stopColor="#9ec0df" />
                <stop offset="85%" stopColor="#4c6b88" />
                <stop offset="100%" stopColor="#16202b" />
              </radialGradient>
              <filter id="vultureEyeFocus">
                <feGaussianBlur stdDeviation={blurDeviation} />
              </filter>
            </defs>

            {/* Outer eye silhouette */}
            <path
              d={lidPath}
              fill="#0b0e12"
              stroke="rgba(158, 192, 223, 0.35)"
              strokeWidth="1.2"
            />

            {/* Sclera, Iris & Pupil clipped inside opening eyelid */}
            <g clipPath="url(#vultureEyeClip)">
              <ellipse
                cx="120"
                cy="60"
                rx="88"
                ry="40"
                fill="rgba(210, 224, 236, 0.14)"
              />

              <g filter="url(#vultureEyeFocus)">
                <circle
                  cx="120"
                  cy="60"
                  r={24 + openFactor * 5}
                  fill="url(#vultureEyeIris)"
                />
                {/* Milky cataract film */}
                <ellipse
                  cx="116"
                  cy="56"
                  rx="18"
                  ry="13"
                  fill="rgba(232, 243, 252, 0.25)"
                />
                {/* Pupil */}
                <circle cx="120" cy="60" r={pupilRadius} fill="#050709" />
                {/* Cold pinpoint reflection */}
                <circle
                  cx="113"
                  cy="53"
                  r="2.2"
                  fill="rgba(255, 255, 255, 0.78)"
                  opacity={0.3 + openFactor * 0.7}
                />
              </g>
            </g>

            {/* Upper lid shadow */}
            <path
              d={`M 20 60 Q 120 ${upperCtrlY - 1} 220 60`}
              fill="none"
              stroke="#030406"
              strokeWidth="4.5"
              opacity="0.85"
            />
          </svg>
        </div>

        {/* Title Header */}
        <h1 className="mb-6 text-xl font-semibold tracking-wide text-[#e8e1d5] sm:text-2xl [@media(max-height:500px)]:mb-2.5 [@media(max-height:500px)]:text-lg">
          {COPY[language].mainMenu.title}
        </h1>

        {/* Smooth Transition Slot: Progress Bar -> Enter House Button */}
        <div className="relative flex min-h-[7rem] w-full flex-col items-center justify-center [@media(max-height:500px)]:min-h-[4.5rem]">
          {/* Progress Bar State */}
          <div
            className={`w-full flex flex-col items-center transition-all duration-500 ${
              effectiveReady
                ? 'pointer-events-none absolute inset-x-0 translate-y-1 opacity-0'
                : 'translate-y-0 opacity-100'
            }`}
          >
            {/* Thin Progress Track */}
            <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-gradient-to-l from-[#9ec0df] via-[#c7dff4] to-[#6e92b3] shadow-[0_0_10px_rgba(158,192,223,0.75)] transition-all duration-150 ease-out"
                style={{ width: `${clampedProgress}%` }}
              />
            </div>

            {/* Percentage, Downloaded MB / Total MB & Dynamic Loading Status */}
            <div className="mt-3 flex w-full items-center justify-between gap-2 text-xs text-[#8f8a80] [@media(max-height:500px)]:mt-2">
              <span className="truncate px-1">{resolvedStatus}</span>
              <div
                dir="ltr"
                className="flex shrink-0 items-center gap-2.5 font-mono tabular-nums"
              >
                <span className="text-[11px] text-[#a7b6c4]">
                  {preloadSnap.totalBytes > 0
                    ? `${downloadedMB} MB / ${totalMB} MB`
                    : `${downloadedMB} MB`}
                </span>
                <span className="font-semibold text-[#9ec0df]">
                  {Math.round(clampedProgress)}%
                </span>
              </div>
            </div>

            {/* Calm, Atmospheric Bilingual Slow-Connection Warning (< 500 KB/s) */}
            {preloadSnap.isSlowConnection && !effectiveReady && !isPreloadFailed && (
              <div
                role="status"
                aria-live="polite"
                className="mt-4 w-full rounded border border-[#c9a96e]/25 bg-[#12100d]/80 px-3.5 py-2.5 text-center shadow-[0_0_20px_rgba(0,0,0,0.6)] transition-opacity duration-500 [@media(max-height:500px)]:mt-2 [@media(max-height:500px)]:py-1.5"
              >
                <p
                  dir="rtl"
                  className="text-xs leading-relaxed text-[#dfd3be] [@media(max-height:500px)]:text-[11px]"
                >
                  {PERSIAN_SLOW_CONNECTION_WARNING}
                </p>
                <p
                  dir="ltr"
                  className="mt-1 text-[11px] leading-relaxed text-[#a89f91] [@media(max-height:500px)]:mt-0.5 [@media(max-height:500px)]:text-[10px]"
                >
                  {ENGLISH_SLOW_CONNECTION_WARNING}
                </p>
              </div>
            )}

            {/* Failure & Targeted Retry UI when required files fail after automatic retries */}
            {isPreloadFailed && (
              <div
                role="alert"
                className="mt-4 flex w-full flex-col items-center gap-2.5 rounded border border-[#d47b6a]/40 bg-[#140d0c]/90 px-4 py-3 text-center shadow-[0_0_24px_rgba(0,0,0,0.75)] [@media(max-height:500px)]:mt-2 [@media(max-height:500px)]:gap-1.5 [@media(max-height:500px)]:px-3 [@media(max-height:500px)]:py-2"
              >
                <p className="text-xs leading-relaxed text-[#ebd7d1] [@media(max-height:500px)]:text-[11px]">
                  {loadingCopy.failedDesc}
                </p>
                <p className="text-[11px] text-[#d49689] [@media(max-height:500px)]:text-[10px]">
                  {loadingCopy.failedCountLabel}{' '}
                  <span className="font-mono font-semibold text-[#f3b6aa]">
                    {preloadSnap.failedCount}
                  </span>
                </p>
                <button
                  type="button"
                  onPointerUp={(e) => {
                    if (e.pointerType !== 'mouse') {
                      handleRetryFailedClick();
                    }
                  }}
                  onClick={handleRetryFailedClick}
                  style={{ touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent' }}
                  className="mt-0.5 cursor-pointer touch-manipulation border border-[#9ec0df]/45 bg-[#9ec0df]/12 px-5 py-2 text-xs font-medium text-[#f2ede4] transition-colors hover:border-[#9ec0df]/85 hover:bg-[#9ec0df]/22 [@media(max-height:500px)]:px-4 [@media(max-height:500px)]:py-1.5 [@media(max-height:500px)]:text-[11px]"
                >
                  {loadingCopy.retryButton}
                </button>
              </div>
            )}
          </div>

          {/* Ready State: Glowing Enter Button */}
          <button
            type="button"
            disabled={!effectiveReady || isFadingOut}
            onPointerUp={(e) => {
              if (e.pointerType !== 'mouse') {
                handleEnterClick();
              }
            }}
            onClick={handleEnterClick}
            style={{ touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent' }}
            className={`group relative flex min-h-[3.5rem] cursor-pointer touch-manipulation flex-col items-center justify-center gap-1.5 border border-[#9ec0df]/35 bg-[#9ec0df]/[0.06] px-10 py-3.5 text-center transition-all duration-500 hover:border-[#9ec0df]/80 hover:bg-[#9ec0df]/15 hover:shadow-[0_0_32px_rgba(158,192,223,0.28)] [@media(max-height:500px)]:min-h-[2.75rem] [@media(max-height:500px)]:gap-1 [@media(max-height:500px)]:px-8 [@media(max-height:500px)]:py-2 ${
              effectiveReady
                ? 'translate-y-0 opacity-100'
                : 'pointer-events-none absolute translate-y-2 opacity-0'
            }`}
          >
            <span className="block text-base leading-snug font-medium text-[#f2ede4] drop-shadow-[0_0_10px_rgba(158,192,223,0.45)] sm:text-lg [@media(max-height:500px)]:text-sm">
              {loadingCopy.enterHouse}
            </span>
            <span
              dir="ltr"
              className="block text-[10px] leading-tight tracking-[0.28em] text-[#9ec0df]/85 uppercase transition-colors group-hover:text-[#cde4f8] [@media(max-height:500px)]:text-[9px]"
            >
              {loadingCopy.clickToEnter}
            </span>
          </button>
        </div>
      </div>

      {/* Subtle Bottom Note */}
      <p
        dir="ltr"
        className="pointer-events-none absolute bottom-5 z-10 text-[10px] tracking-[0.28em] text-[#5e5b55] uppercase [@media(max-height:500px)]:bottom-2 [@media(max-height:500px)]:text-[9px]"
      >
        {loadingCopy.headphones}
      </p>
    </div>
  );
};

export default LoadingScreen;
