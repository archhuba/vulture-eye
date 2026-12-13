import React, { useEffect, useState } from 'react';
import type { Language } from '../game/types';

export interface OrientationBlockerOverlayProps {
  language: Language;
  onBlockedChange?: (blocked: boolean) => void;
}

/**
 * Returns true on touch-capable mobile/tablet devices.
 */
export function isTouchOrMobileDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  return 'ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0;
}

/**
 * Returns true if the document is currently in fullscreen mode.
 */
export function isFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as Document & {
    webkitFullscreenElement?: Element | null;
  };
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

/**
 * Safely attempts to lock mobile screen orientation to landscape inside a user gesture.
 * Silently ignores browsers/devices (e.g. iOS Safari or desktop) that reject or disallow orientation lock.
 */
export function tryLockLandscapeOrientation(): void {
  if (typeof window === 'undefined') return;
  try {
    const scr = window.screen as Screen & {
      orientation?: ScreenOrientation & {
        lock?: (orientation: 'landscape' | 'landscape-primary' | 'landscape-secondary') => Promise<void>;
      };
    };
    const lockFn = scr?.orientation?.lock;
    if (typeof lockFn === 'function') {
      void lockFn.call(scr.orientation, 'landscape').catch(() => {
        // Ignore NotSupportedError / SecurityError when not in fullscreen
      });
    }
  } catch {
    // Ignore unsupported orientation lock APIs
  }
}

/**
 * Returns true if the browser exposes the Fullscreen API (desktop, Android, iPadOS).
 */
export function isFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as Document & {
    webkitFullscreenEnabled?: boolean;
  };
  const el = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
  };
  return Boolean(
    doc.fullscreenEnabled ||
      doc.webkitFullscreenEnabled ||
      typeof el.requestFullscreen === 'function' ||
      typeof el.webkitRequestFullscreen === 'function',
  );
}

/**
 * Safely enters fullscreen across Windows desktop, Android, and Safari (webkit fallback)
 * inside a user gesture, and attempts landscape orientation lock on mobile devices.
 * No-ops safely if already in fullscreen.
 */
export function enterFullscreen(): void {
  if (typeof document === 'undefined') return;
  const isMobile = isTouchOrMobileDevice();
  if (isFullscreenActive()) {
    if (isMobile) {
      tryLockLandscapeOrientation();
    }
    return;
  }
  try {
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    if (typeof el.requestFullscreen === 'function') {
      const result = el.requestFullscreen() as Promise<void> | undefined;
      if (result && typeof result.then === 'function') {
        void result
          .then(() => {
            if (isMobile) {
              tryLockLandscapeOrientation();
            }
          })
          .catch(() => {
            if (isMobile) {
              tryLockLandscapeOrientation();
            }
          });
      } else if (isMobile) {
        tryLockLandscapeOrientation();
      }
    } else if (typeof el.webkitRequestFullscreen === 'function') {
      el.webkitRequestFullscreen();
      if (isMobile) {
        tryLockLandscapeOrientation();
      }
    } else if (isMobile) {
      tryLockLandscapeOrientation();
    }
  } catch {
    if (isMobile) {
      tryLockLandscapeOrientation();
    }
  }
}

/**
 * Requests Fullscreen API on touch/mobile devices (with webkitRequestFullscreen fallback)
 * and attempts to lock landscape orientation once fullscreen resolves.
 */
export function requestMobileFullscreen(): void {
  if (typeof document === 'undefined' || !isTouchOrMobileDevice()) return;
  enterFullscreen();
}

/**
 * Manually toggles fullscreen mode on or off (with webkit fallback).
 */
export function toggleFullscreen(): void {
  if (typeof document === 'undefined') return;
  try {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      if (typeof doc.exitFullscreen === 'function') {
        void doc.exitFullscreen().catch(() => {});
      } else if (typeof doc.webkitExitFullscreen === 'function') {
        doc.webkitExitFullscreen();
      }
      return;
    }

    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    if (typeof el.requestFullscreen === 'function') {
      void el
        .requestFullscreen()
        .then(() => {
          tryLockLandscapeOrientation();
        })
        .catch(() => {});
    } else if (typeof el.webkitRequestFullscreen === 'function') {
      el.webkitRequestFullscreen();
      tryLockLandscapeOrientation();
    }
  } catch {
    // Ignore fullscreen errors
  }
}

/**
 * Detects whether the current device is a mobile or tablet touch device
 * (never triggering on desktop monitors even when a desktop browser window is resized narrow)
 * AND whether the viewport is currently in Portrait orientation.
 */
export function isMobilePortraitBlocked(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;

  const hasCoarsePointer =
    typeof window.matchMedia === 'function' &&
    (window.matchMedia('(pointer: coarse)').matches ||
      window.matchMedia('(any-pointer: coarse)').matches);
  const hasTouchPoints = (navigator.maxTouchPoints ?? 0) > 0;
  const mobileUa = /Android|iPhone|iPad|iPod|IEMobile|Opera Mini|Mobile|Tablet/i.test(
    navigator.userAgent,
  );
  const isSmallOrMediumScreen =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 1024px)').matches
      : window.innerWidth <= 1024;

  // Strictly require touch/coarse capability or mobile UA so narrow desktop windows are never blocked
  const isMobileOrTablet =
    mobileUa || (hasCoarsePointer && (hasTouchPoints || isSmallOrMediumScreen));

  if (!isMobileOrTablet) return false;

  const isPortraitDimensions = window.innerHeight > window.innerWidth;
  const isPortraitMedia =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(orientation: portrait)').matches;

  return isPortraitDimensions || isPortraitMedia;
}

export const OrientationBlockerOverlay: React.FC<OrientationBlockerOverlayProps> = ({
  language,
  onBlockedChange,
}) => {
  const [blocked, setBlocked] = useState<boolean>(() => isMobilePortraitBlocked());

  useEffect(() => {
    let unblockTimer: number | null = null;
    let unblockRaf = 0;

    const clearPendingUnblock = () => {
      if (unblockTimer !== null) {
        window.clearTimeout(unblockTimer);
        unblockTimer = null;
      }
      if (unblockRaf) {
        window.cancelAnimationFrame(unblockRaf);
        unblockRaf = 0;
      }
    };

    const evaluate = () => {
      const next = isMobilePortraitBlocked();
      if (next) {
        // Immediately lock/pause the moment the device enters portrait orientation
        clearPendingUnblock();
        setBlocked((prev) => (prev ? prev : true));
        return;
      }

      // Wait briefly for iOS Safari / Android Chrome viewport relayout to settle
      // after rotating from portrait to landscape before unblocking initialization/rendering.
      setBlocked((prev) => {
        if (!prev) return false;
        if (unblockTimer === null && !unblockRaf) {
          unblockTimer = window.setTimeout(() => {
            unblockTimer = null;
            unblockRaf = window.requestAnimationFrame(() => {
              unblockRaf = 0;
              if (!isMobilePortraitBlocked()) {
                setBlocked(false);
              }
            });
          }, 220);
        }
        return prev;
      });
    };

    evaluate();

    window.addEventListener('resize', evaluate);
    window.addEventListener('orientationchange', evaluate);
    const scrOrientation = window.screen?.orientation;
    scrOrientation?.addEventListener?.('change', evaluate);

    return () => {
      clearPendingUnblock();
      window.removeEventListener('resize', evaluate);
      window.removeEventListener('orientationchange', evaluate);
      scrOrientation?.removeEventListener?.('change', evaluate);
    };
  }, []);

  useEffect(() => {
    onBlockedChange?.(blocked);
  }, [blocked, onBlockedChange]);

  if (!blocked) return null;

  const isFaPrimary = language === 'fa';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Please rotate your device to landscape mode"
      style={{ zIndex: 99999 }}
      className="fixed inset-0 z-[99999] flex flex-col items-center justify-center bg-[#040507] px-6 text-center select-none"
      onPointerDown={(e) => {
        e.stopPropagation();
        tryLockLandscapeOrientation();
      }}
    >
      {/* Subtle atmospheric vignette and warm amber glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(217, 155, 67, 0.08) 0%, rgba(7, 9, 13, 0.94) 55%, #020305 100%)',
        }}
      />

      <style>{`
        @keyframes cheshmPhoneRotateToLandscape {
          0%, 15% {
            transform: rotate(0deg) scale(1);
          }
          55%, 80% {
            transform: rotate(-90deg) scale(1.04);
          }
          100% {
            transform: rotate(0deg) scale(1);
          }
        }
        @keyframes cheshmRotateArcPulse {
          0%, 100% {
            opacity: 0.35;
          }
          50% {
            opacity: 0.95;
          }
        }
      `}</style>

      <div className="relative z-10 flex max-w-md flex-col items-center">
        {/* Animated Rotating Phone Icon */}
        <div className="relative mb-8 flex h-28 w-28 items-center justify-center">
          {/* Outer subtle compass ring */}
          <div className="absolute inset-0 rounded-full border border-amber-500/20 bg-[#090B10]/80 shadow-[0_0_40px_rgba(0,0,0,0.9)]" />

          {/* Curved rotation guide arrows */}
          <svg
            viewBox="0 0 100 100"
            className="pointer-events-none absolute inset-0 h-full w-full text-amber-400/60"
            style={{ animation: 'cheshmRotateArcPulse 2.6s ease-in-out infinite' }}
          >
            <path
              d="M 22 36 A 34 34 0 0 1 64 18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeDasharray="3 3"
            />
            <polygon points="18,39 27,37 22,30" fill="currentColor" />
            <path
              d="M 78 64 A 34 34 0 0 1 36 82"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeDasharray="3 3"
            />
          </svg>

          {/* Phone outline rotating 0deg -> -90deg (Portrait to Landscape) */}
          <div
            className="relative flex items-center justify-center text-[#ede8df]"
            style={{
              animation: 'cheshmPhoneRotateToLandscape 2.6s cubic-bezier(0.45, 0, 0.2, 1) infinite',
            }}
          >
            <svg
              width="48"
              height="48"
              viewBox="0 0 48 48"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="drop-shadow-[0_0_12px_rgba(232,162,70,0.35)]"
            >
              <rect
                x="13"
                y="6"
                width="22"
                height="36"
                rx="3.5"
                stroke="#E8A246"
                strokeWidth="2"
                fill="#07090D"
              />
              <rect
                x="15.5"
                y="10"
                width="17"
                height="26.5"
                rx="1"
                stroke="#ede8df"
                strokeOpacity="0.35"
                strokeWidth="1"
              />
              <line
                x1="21"
                y1="8"
                x2="27"
                y2="8"
                stroke="#ede8df"
                strokeOpacity="0.55"
                strokeWidth="1.3"
                strokeLinecap="round"
              />
              <circle cx="24" cy="39.2" r="1.3" fill="#E8A246" />
            </svg>
          </div>
        </div>

        {/* Hairline amber divider */}
        <div className="mb-6 h-[1px] w-20 bg-amber-500/35" />

        {/* Bilingual prompt (always shows both Persian & English clearly) */}
        {isFaPrimary ? (
          <>
            <p
              dir="rtl"
              className="font-persian text-lg sm:text-xl font-semibold leading-relaxed text-[#ede8df] drop-shadow-[0_2px_14px_rgba(0,0,0,0.95)]"
            >
              «لطفاً گوشی خود را به حالت افقی بچرخانید»
            </p>
            <p
              dir="ltr"
              className="mt-3 font-ui-en text-xs sm:text-sm tracking-[0.16em] uppercase text-[#a39a8e]"
            >
              &ldquo;Please rotate your device to landscape mode&rdquo;
            </p>
          </>
        ) : (
          <>
            <p
              dir="ltr"
              className="font-ui-en text-base sm:text-lg font-medium tracking-[0.12em] uppercase text-[#ede8df] drop-shadow-[0_2px_14px_rgba(0,0,0,0.95)]"
            >
              &ldquo;Please rotate your device to landscape mode&rdquo;
            </p>
            <p
              dir="rtl"
              className="mt-3 font-persian text-base sm:text-lg font-medium leading-relaxed text-[#b7ae9f]"
            >
              «لطفاً گوشی خود را به حالت افقی بچرخانید»
            </p>
          </>
        )}
      </div>
    </div>
  );
};
