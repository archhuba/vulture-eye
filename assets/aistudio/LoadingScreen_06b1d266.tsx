import React, { useEffect, useRef, useState } from 'react';

export interface LoadingScreenProps {
  /** Loading completion percentage (0 to 100), controlled externally by App.tsx */
  progress: number;
  /** Dynamic Persian loading status message */
  statusText?: string;
  /** True when progress >= 100 and WebGL shaders/assets are ready */
  isReady: boolean;
  /** Triggered when user clicks "ورود به خانه" after loading completes (also unlocks AudioContext) */
  onEnter: () => void;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  progress,
  statusText = 'در حال آماده‌سازی سایه‌ها...',
  isReady,
  onEnter,
}) => {
  const [isFadingOut, setIsFadingOut] = useState<boolean>(false);
  const fadeTimerRef = useRef<number | null>(null);

  const clampedProgress = Math.max(0, Math.min(100, progress));
  const openFactor = clampedProgress / 100;

  // Interpolate eyelid curve from a narrow slit to a wide, piercing eye
  const upperCtrlY = 60 - (3 + openFactor * 48);
  const lowerCtrlY = 60 + (3 + openFactor * 48);
  const lidPath = `M 22 60 Q 120 ${upperCtrlY} 218 60 Q 120 ${lowerCtrlY} 22 60 Z`;

  // Pupil sharpens and constricts as progress nears 100%
  const pupilRadius = 13 - openFactor * 6.2;
  const blurDeviation = Math.max(0.2, (1 - openFactor) * 2.1);

  useEffect(() => {
    return () => {
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
      }
    };
  }, []);

  const handleEnterClick = () => {
    if (!isReady || isFadingOut) return;
    setIsFadingOut(true);

    // Fade out entire LoadingScreen over 0.6s, then hand off via onEnter
    fadeTimerRef.current = window.setTimeout(() => {
      onEnter();
    }, 600);
  };

  return (
    <div
      dir="rtl"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#050608] text-[#e6dfd3] select-none transition-opacity duration-[600ms] ease-out ${
        isFadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
      style={{
        fontFamily: "'Vazirmatn', 'IRANSans', 'Segoe UI', Tahoma, sans-serif",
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
      <div className="relative z-10 flex w-full max-w-sm flex-col items-center px-6">
        {/* Minimalist Vulture Eye SVG */}
        <div className="relative mb-9 flex items-center justify-center">
          <div
            className="loading-eye-aura pointer-events-none absolute h-28 w-44 rounded-full bg-[#9ec0df]/15 blur-2xl transition-opacity duration-500"
            style={{ opacity: 0.15 + openFactor * 0.75 }}
          />

          <svg
            viewBox="0 0 240 120"
            className="w-56 sm:w-64 drop-shadow-[0_0_24px_rgba(158,192,223,0.22)]"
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
        <h1 className="mb-7 text-xl font-semibold tracking-wide text-[#e8e1d5] sm:text-2xl">
          چشمِ کرکس
        </h1>

        {/* Smooth Transition Slot: Progress Bar -> "ورود به خانه" Button */}
        <div className="relative flex h-20 w-full items-center justify-center">
          {/* Progress Bar State */}
          <div
            className={`absolute inset-x-0 flex flex-col items-center transition-all duration-500 ${
              isReady
                ? 'pointer-events-none translate-y-1 opacity-0'
                : 'translate-y-0 opacity-100'
            }`}
          >
            {/* Thin Progress Track */}
            <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-gradient-to-l from-[#9ec0df] via-[#c7dff4] to-[#6e92b3] shadow-[0_0_10px_rgba(158,192,223,0.75)] transition-all duration-200 ease-out"
                style={{ width: `${clampedProgress}%` }}
              />
            </div>

            {/* Percentage & Dynamic Persian Status */}
            <div className="mt-3 flex w-full items-center justify-between text-xs text-[#8f8a80]">
              <span className="truncate pl-3">{statusText}</span>
              <span
                dir="ltr"
                className="font-mono tabular-nums text-[#9ec0df]"
              >
                {Math.round(clampedProgress)}%
              </span>
            </div>
          </div>

          {/* Ready State: Glowing "ورود به خانه" Button */}
          <button
            type="button"
            disabled={!isReady || isFadingOut}
            onClick={handleEnterClick}
            className={`group relative flex flex-col items-center justify-center border border-[#9ec0df]/35 bg-[#9ec0df]/[0.06] px-10 py-3 text-center transition-all duration-500 hover:border-[#9ec0df]/80 hover:bg-[#9ec0df]/15 hover:shadow-[0_0_32px_rgba(158,192,223,0.28)] ${
              isReady
                ? 'translate-y-0 opacity-100'
                : 'pointer-events-none translate-y-2 opacity-0'
            }`}
          >
            <span className="text-base font-medium text-[#f2ede4] drop-shadow-[0_0_10px_rgba(158,192,223,0.45)] sm:text-lg">
              ورود به خانه
            </span>
            <span
              dir="ltr"
              className="mt-0.5 text-[10px] tracking-[0.3em] text-[#9ec0df]/80 uppercase transition-colors group-hover:text-[#cde4f8]"
            >
              CLICK TO ENTER
            </span>
          </button>
        </div>
      </div>

      {/* Subtle Bottom Note */}
      <p
        dir="ltr"
        className="absolute bottom-6 z-10 text-[10px] tracking-[0.28em] text-[#5e5b55] uppercase"
      >
        Headphones Recommended
      </p>
    </div>
  );
};

export default LoadingScreen;