import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Eye,
  Flame,
  Globe,
  Lock,
  Menu,
  RotateCcw,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { EndingOverlay } from './EndingOverlay';
import { InventoryNotebookOverlay } from './InventoryNotebookOverlay';
import {
  isFullscreenActive,
  isTouchOrMobileDevice,
  toggleFullscreen,
} from './OrientationBlockerOverlay';
import { SettingsMenu, type SettingsState } from './SettingsMenu';
import {
  formatKeyCodeLabel,
  formatKeyHint,
  type KeybindsMap,
  useKeybinds,
} from '../game/core/keybinds';
import { COPY } from '../game/localization';
import type {
  GameSettings,
  HudSnapshot,
  Inspect3DItemId,
  Language,
  LanternMode,
} from '../game/types';

function formatHudHintText(
  raw: string,
  keybinds: KeybindsMap,
  lang: Language,
  isTouch: boolean,
): string {
  if (isTouch) {
    return raw.replace(/\s*\[[^\]]+\]\s*/g, ' ').replace(/\s+/g, ' ').trim();
  }
  return formatKeyHint(raw, keybinds, lang);
}

interface GameHUDProps {
  hud: HudSnapshot;
  settings: GameSettings;
  onConfirmCalibration: () => void;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onToggleInventory: () => void;
  onOpenInventoryItem: (id: Inspect3DItemId) => void;
  onDropInventoryItem: (id: Inspect3DItemId) => void;
  onTakeInspected: () => void;
  onOpenCrimsonBook: () => void;
  onCloseInspection: () => void;
  onRotateInspection: (dx: number, dy: number) => void;
  onZoomInspection: (delta: number) => void;
  onCycleLantern: () => void;
  onSelectLanternMode: (mode: LanternMode) => void;
  onInspect: () => void;
  onUpdateSettings: (next: GameSettings) => void;
  onJoystickMove: (x: number, y: number) => void;
  onTouchLookDelta: (dx: number, dy: number) => void;
  onSubmitLockbox: (code: string) => boolean;
  onCloseLockbox: () => void;
  onDialClick: () => void;
  onRotateJigsawPiece: (deltaRad: number) => void;
  onCloseJigsaw: () => void;
  onToggleCrouch: () => void;
  onToggleFocusZoom: () => void;
  onSelectEndingChoice: (choice: 'awakening' | 'denial') => void;
  onRequestHint: () => void;
  onReturnToMainMenu: () => void;
  onRestartEternalLoop: () => void;
}

export interface BrightnessCalibrationOverlayProps {
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  onConfirm: () => void;
}

export const BrightnessCalibrationOverlay: React.FC<BrightnessCalibrationOverlayProps> = ({
  settings,
  onUpdateSettings,
  onConfirm,
}) => {
  const lang = settings.language;
  const copy = COPY[lang];
  const clampedBrightness = Math.min(2.4, Math.max(0.5, settings.brightnessCalibration));
  // Calibration eye opacity responds smoothly across the 0.50 .. 2.40 brightness range
  const eyeVisibility = Math.min(
    0.92,
    Math.max(0.015, (clampedBrightness - 0.44) * 0.34),
  );

  const toggleLanguage = () => {
    onUpdateSettings({
      ...settings,
      language: lang === 'fa' ? 'en' : 'fa',
    });
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex h-[100dvh] items-center justify-center bg-[#020305] p-6 [@media(max-height:520px)]:p-3">
      <div className="max-h-[90dvh] w-full max-w-[92vw] overflow-y-auto border border-[#E2D6C2]/15 bg-[#040609] p-7 text-center sm:max-w-lg [@media(max-height:520px)]:p-4">
        <div className="flex items-center justify-between border-b border-[#E2D6C2]/10 pb-3 [@media(max-height:520px)]:pb-2">
          <span className="text-xs font-medium text-[#B8B0A0]">
            {copy.calibrationTitle}
          </span>
          <button
            type="button"
            onClick={toggleLanguage}
            className="flex cursor-pointer items-center gap-1.5 border border-[#E2D6C2]/15 bg-[#0B0E14] px-2.5 py-1 text-xs text-[#D6CFC0] hover:border-[#E8A246]"
          >
            <Globe className="h-3.5 w-3.5 text-[#E8A246]" />
            <span>{lang === 'fa' ? 'English' : 'فارسی'}</span>
          </button>
        </div>

        {/* Pitch-dark box housing the barely-visible vulture eye emblem */}
        <div className="mt-6 flex h-36 items-center justify-center border border-[#141820] bg-[#010203] [@media(max-height:520px)]:mt-3 [@media(max-height:520px)]:h-24">
          <svg
            viewBox="0 0 180 96"
            className="h-20 w-40 transition-opacity duration-75 [@media(max-height:520px)]:h-14 [@media(max-height:520px)]:w-28"
            style={{ opacity: eyeVisibility }}
            aria-hidden="true"
          >
            <path
              d="M12 48 Q90 4 168 48 Q90 92 12 48 Z"
              fill="none"
              stroke="#D9E2F2"
              strokeWidth="2.5"
            />
            <circle
              cx="90"
              cy="48"
              r="22"
              fill="none"
              stroke="#D9E2F2"
              strokeWidth="2"
            />
            <circle cx="90" cy="48" r="8" fill="#D9E2F2" />
          </svg>
        </div>

        <p className="mt-5 text-sm leading-relaxed text-[#B9B2A4] [@media(max-height:520px)]:mt-2.5 [@media(max-height:520px)]:text-xs">
          {copy.calibrationInstruction}
        </p>

        <div className="mt-5 [@media(max-height:520px)]:mt-2.5">
          <input
            type="range"
            min={0.5}
            max={2.4}
            step={0.05}
            value={clampedBrightness}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                brightnessCalibration: Number(e.target.value),
              })
            }
            className="w-full cursor-pointer accent-[#E8A246]"
          />
          <div className="mt-1.5 flex justify-between text-[11px] font-mono-num text-[#7E8796]">
            <span>0.50</span>
            <span>{clampedBrightness.toFixed(2)}</span>
            <span>2.40</span>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between gap-3 [@media(max-height:520px)]:mt-3">
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ ...settings, brightnessCalibration: 1.0 })
            }
            className="cursor-pointer border border-[#E2D6C2]/15 bg-[#0C1016] px-4 py-2 text-xs text-[#C7C0B2] hover:border-[#E8A246] [@media(max-height:520px)]:py-1.5"
          >
            {copy.calibrationReset}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="cursor-pointer bg-[#E8A246] px-6 py-2.5 text-xs font-semibold text-[#090C11] hover:bg-[#F2B35E] [@media(max-height:520px)]:py-1.5"
          >
            {copy.calibrationConfirm}
          </button>
        </div>
      </div>
    </div>
  );
};

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  settings,
  onConfirmCalibration,
  onStart,
  onPause,
  onResume,
  onToggleInventory,
  onOpenInventoryItem,
  onDropInventoryItem,
  onTakeInspected,
  onOpenCrimsonBook,
  onCloseInspection,
  onRotateInspection,
  onZoomInspection,
  onCycleLantern,
  onSelectLanternMode,
  onInspect,
  onUpdateSettings,
  onJoystickMove,
  onTouchLookDelta,
  onSubmitLockbox,
  onCloseLockbox,
  onDialClick,
  onRotateJigsawPiece,
  onCloseJigsaw,
  onToggleCrouch,
  onToggleFocusZoom,
  onSelectEndingChoice,
  onRequestHint,
  onReturnToMainMenu,
  onRestartEternalLoop,
}) => {
  const lang = settings.language;
  const copy = COPY[lang];
  const isRtl = lang === 'fa';
  const keybinds = useKeybinds();
  const isTouch = hud.isTouchDevice || isTouchOrMobileDevice();
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => isFullscreenActive());

  useEffect(() => {
    const syncFullscreen = () => {
      setIsFullscreen(isFullscreenActive());
    };
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange', syncFullscreen);
    };
  }, []);

  const subtitlesOn =
    settings.subtitlesEnabled || settings.sdhSubtitles || settings.englishSubtitles;
  const subtitleIsEnglish = settings.englishSubtitles || lang === 'en';

  const [lockDigits, setLockDigits] = useState<[number, number, number]>([0, 0, 0]);
  const [lockError, setLockError] = useState(false);

  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const joyTouchId = useRef<number | null>(null);
  const joyOrigin = useRef({ x: 0, y: 0 });

  const lookTouchId = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });

  const inspectDragActive = useRef(false);
  const inspectDragLast = useRef({ x: 0, y: 0 });
  const inspectPinchDistRef = useRef<number | null>(null);

  const setLanguage = (nextLang: Language) => {
    document.documentElement.lang = nextLang;
    document.documentElement.dir = nextLang === 'fa' ? 'rtl' : 'ltr';
    onUpdateSettings({ ...settings, language: nextLang });
  };

  const toggleLanguage = () => {
    setLanguage(lang === 'fa' ? 'en' : 'fa');
  };

  const pauseSettingsValue: SettingsState = {
    language: settings.language,
    graphicsQuality: settings.graphicsQuality,
    shadows: settings.shadows,
    brightness: settings.brightnessCalibration,
    muteAll: settings.muted,
    masterVolume: Math.round(settings.masterVolume * 100),
    musicVolume: Math.round(settings.ambienceVolume * 100),
    sfxVolume: Math.round(settings.sfxVolume * 100),
    cameraSensitivity: settings.mouseSensitivity,
    reduceAnxietyShake: settings.reduceShake,
    headBobbing: settings.headBobEnabled,
    sdhSubtitles: settings.sdhSubtitles,
    englishSubtitles: settings.englishSubtitles,
  };

  const handlePauseSettingsChange = (next: SettingsState) => {
    document.documentElement.lang = next.language;
    document.documentElement.dir = next.language === 'fa' ? 'rtl' : 'ltr';
    onUpdateSettings({
      ...settings,
      language: next.language,
      graphicsQuality: next.graphicsQuality,
      shadows: next.shadows,
      brightnessCalibration: next.brightness,
      muted: next.muteAll,
      masterVolume: next.masterVolume / 100,
      ambienceVolume: next.musicVolume / 100,
      sfxVolume: next.sfxVolume / 100,
      mouseSensitivity: next.cameraSensitivity,
      reduceShake: next.reduceAnxietyShake,
      headBobEnabled: next.headBobbing,
      sdhSubtitles: next.sdhSubtitles,
      englishSubtitles: next.englishSubtitles,
      subtitlesEnabled: next.sdhSubtitles || next.englishSubtitles,
    });
  };

  const handleJoyStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (joyTouchId.current !== null) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    joyTouchId.current = touch.identifier;
    const rect = e.currentTarget.getBoundingClientRect();
    joyOrigin.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
  };

  const handleJoyMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (joyTouchId.current === null) return;
    const touch = Array.from(e.changedTouches).find(
      (t) => t.identifier === joyTouchId.current,
    );
    if (!touch) return;
    const maxR = 38;
    let dx = touch.clientX - joyOrigin.current.x;
    let dy = touch.clientY - joyOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setJoyKnob({ x: dx, y: dy });
    onJoystickMove(dx / maxR, dy / maxR);
  };

  const handleJoyEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const ended = Array.from(e.changedTouches).some(
      (t) => t.identifier === joyTouchId.current,
    );
    if (!ended) return;
    joyTouchId.current = null;
    setJoyKnob({ x: 0, y: 0 });
    onJoystickMove(0, 0);
  };

  const handleLookStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (lookTouchId.current !== null) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    lookTouchId.current = touch.identifier;
    lookLast.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleLookMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (lookTouchId.current === null) return;
    const touch = Array.from(e.changedTouches).find(
      (t) => t.identifier === lookTouchId.current,
    );
    if (!touch) return;
    const dx = touch.clientX - lookLast.current.x;
    const dy = touch.clientY - lookLast.current.y;
    lookLast.current = { x: touch.clientX, y: touch.clientY };
    onTouchLookDelta(dx, dy);
  };

  const handleLookEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const ended = Array.from(e.changedTouches).some(
      (t) => t.identifier === lookTouchId.current,
    );
    if (ended) lookTouchId.current = null;
  };

  const stressOpacity = Math.min(0.76, (hud.stressLevel / 100) * 0.65);

  if (hud.webglError) {
    return (
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className={`fixed inset-0 z-30 flex items-center justify-center bg-[#07090D] p-6 ${
          isRtl ? 'font-persian' : 'font-ui-en'
        }`}
      >
        <div className="max-w-md border border-[#E2D6C2]/20 bg-[#0E1218] p-6 text-center">
          <h2 className="text-lg font-semibold text-[#EAE4D7]">{copy.title}</h2>
          <p className="mt-2 text-sm text-[#B7B0A2]">{hud.webglError}</p>
        </div>
      </div>
    );
  }

  const stepLockDigit = (idx: 0 | 1 | 2, delta: number) => {
    onDialClick();
    setLockError(false);
    setLockDigits((prev) => {
      const next: [number, number, number] = [...prev];
      next[idx] = (next[idx] + delta + 10) % 10;
      return next;
    });
  };

  const handleAttemptUnlock = () => {
    const ok = onSubmitLockbox(lockDigits.join(''));
    if (!ok) {
      setLockError(true);
    } else {
      setLockError(false);
    }
  };

  const resolvedTier =
    hud.resolvedGraphicsQuality ??
    (settings.graphicsQuality === 'auto' ? 'medium' : settings.graphicsQuality);
  const showFilmGrain = resolvedTier !== 'potato' && resolvedTier !== 'low';

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className={`pointer-events-none fixed inset-0 z-10 ${
        isRtl ? 'font-persian' : 'font-ui-en'
      }`}
    >
      {/* Curved dark CRT / cinema screen vignette + dynamic stress tightening */}
      <div
        className="pointer-events-none fixed inset-0 transition-opacity duration-300"
        style={{
          opacity: hud.phase === 'playing' ? Math.max(0.72, 0.52 + stressOpacity * 0.65) : 0.68,
          background:
            'radial-gradient(ellipse 84% 78% at 50% 50%, rgba(4,5,8,0) 46%, rgba(4,5,8,0.48) 76%, rgba(2,3,5,0.94) 100%)',
          boxShadow: 'inset 0 0 90px rgba(0,0,0,0.88)',
        }}
      />

      {/* Subtle animated 35mm film grain overlay (disabled on Potato & Low tiers for performance) */}
      {showFilmGrain && (
        <div
          aria-hidden="true"
          className="horror-film-grain pointer-events-none fixed -inset-8 opacity-[0.042] mix-blend-screen"
          style={{
            backgroundImage:
              "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.88' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='140' height='140' filter='url(%23n)' opacity='0.85'/%3E%3C/svg%3E\")",
            backgroundRepeat: 'repeat',
            backgroundSize: '140px 140px',
          }}
        />
      )}

      {/* Mobile touch-look surface */}
      {hud.phase === 'playing' && hud.isTouchDevice && !hud.inventoryOpen && (
        <div
          className="pointer-events-auto fixed inset-y-14 right-0 left-1/3 z-10 [@media(max-height:500px)]:inset-y-9"
          onTouchStart={handleLookStart}
          onTouchMove={handleLookMove}
          onTouchEnd={handleLookEnd}
          onTouchCancel={handleLookEnd}
        />
      )}

      {/* Automatic Checkpoint Save Indicator (~2s) */}
      {hud.isSavingCheckpoint && (
        <div
          role="status"
          aria-live="polite"
          className={`pointer-events-none fixed top-14 z-30 flex items-center gap-2 border border-[#E8A246]/30 bg-[#080B10]/88 px-3 py-1.5 text-xs text-[#E8D8B8] shadow-md transition-opacity duration-300 [@media(max-height:500px)]:top-10 [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:py-1 [@media(max-height:500px)]:text-[11px] ${
            isRtl ? 'right-5 [@media(max-height:500px)]:right-3' : 'left-5 [@media(max-height:500px)]:left-3'
          }`}
        >
          <Eye className="h-3.5 w-3.5 animate-pulse text-[#E8A246]" />
          <span>{lang === 'fa' ? 'در حال ذخیره‌سازی...' : 'Saving...'}</span>
        </div>
      )}

      {/* Subtle Low-FPS Corner Toast (non-intrusive, shown at most once per session) */}
      {hud.lowFpsNotice && hud.phase === 'playing' && (
        <div
          role="status"
          aria-live="polite"
          className={`pointer-events-none fixed top-14 z-30 max-w-[300px] border border-[#E8A246]/28 bg-[#080B10]/90 px-3.5 py-2 text-[11px] leading-relaxed text-[#E2D9C8] shadow-lg transition-opacity duration-300 [@media(max-height:500px)]:top-10 [@media(max-height:500px)]:max-w-[240px] [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:py-1.5 [@media(max-height:500px)]:text-[10px] ${
            isRtl ? 'left-5 [@media(max-height:500px)]:left-3' : 'right-5 [@media(max-height:500px)]:right-3'
          }`}
        >
          {copy.graphics.lowFpsNotice}
        </div>
      )}

      {/* Top HUD Bar */}
      {hud.phase === 'playing' && (
        <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-4 px-5 py-4 [@media(max-height:500px)]:gap-2 [@media(max-height:500px)]:px-3 [@media(max-height:500px)]:py-1.5">
          <div className="flex items-center gap-3 text-xs tracking-wide text-[#C7C0B2] [@media(max-height:500px)]:gap-2 [@media(max-height:500px)]:text-[11px]">
            <span className="font-semibold text-[#EAE4D7]">
              {hud.inKitchen
                ? copy.kitchenBadge
                : hud.inStudy
                  ? copy.studyBadge
                  : hud.inHallway
                    ? copy.hallwayBadge
                    : copy.actBadge}
            </span>
            <span aria-hidden="true" className="text-[#6F7887]">
              ·
            </span>
            <span className="font-mono-num text-[#B7B0A2]">
              {copy.stressLabel}: {hud.stressLevel}%
            </span>
          </div>

          <div className="pointer-events-auto flex items-center gap-2 [@media(max-height:500px)]:gap-1.5">
            <button
              type="button"
              onClick={onToggleInventory}
              className={`flex h-9 items-center gap-1.5 whitespace-nowrap border px-3 text-xs font-medium transition-colors [@media(max-height:500px)]:h-7 [@media(max-height:500px)]:gap-1 [@media(max-height:500px)]:px-2 [@media(max-height:500px)]:text-[11px] ${
                hud.inventoryOpen
                  ? 'border-[#E8A246] bg-[#E8A246] text-[#090C11]'
                  : 'border-[#E2D6C2]/15 bg-[#0A0D12]/85 text-[#DED7C8] hover:border-[#E8A246]/50 hover:text-white'
              }`}
            >
              <Briefcase className="h-3.5 w-3.5 [@media(max-height:500px)]:h-3 [@media(max-height:500px)]:w-3" />
              <span className="[@media(max-height:500px)]:hidden">
                {formatHudHintText(copy.inventoryButton, keybinds, lang, isTouch)}
              </span>
              <span className="hidden [@media(max-height:500px)]:inline">
                {formatHudHintText(copy.inventoryButton, keybinds, lang, true)}
              </span>
            </button>
            {isTouch && (
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={
                  lang === 'fa'
                    ? isFullscreen
                      ? 'خروج از تمام‌صفحه'
                      : 'تمام‌صفحه'
                    : isFullscreen
                      ? 'Exit Fullscreen'
                      : 'Fullscreen'
                }
                title={
                  lang === 'fa'
                    ? isFullscreen
                      ? 'خروج از تمام‌صفحه'
                      : 'تمام‌صفحه'
                    : isFullscreen
                      ? 'Exit Fullscreen'
                      : 'Fullscreen'
                }
                className="flex h-9 w-9 items-center justify-center border border-[#E2D6C2]/15 bg-[#0A0D12]/85 text-sm font-medium text-[#E8A246] transition-colors hover:border-[#E8A246]/50 hover:text-white [@media(max-height:500px)]:h-7 [@media(max-height:500px)]:w-7 [@media(max-height:500px)]:text-xs"
              >
                <span aria-hidden="true">⛶</span>
              </button>
            )}
            <button
              type="button"
              onClick={toggleLanguage}
              className="flex h-9 items-center gap-1.5 whitespace-nowrap border border-[#E2D6C2]/15 bg-[#0A0D12]/85 px-3 text-xs font-medium text-[#DED7C8] transition-colors hover:border-[#E8A246]/50 hover:text-white [@media(max-height:500px)]:h-7 [@media(max-height:500px)]:gap-1 [@media(max-height:500px)]:px-2 [@media(max-height:500px)]:text-[11px]"
            >
              <Globe className="h-3.5 w-3.5 text-[#E8A246] [@media(max-height:500px)]:h-3 [@media(max-height:500px)]:w-3" />
              <span>{lang === 'fa' ? 'EN' : 'فارسی'}</span>
            </button>
            <button
              type="button"
              onClick={onPause}
              className="flex h-9 items-center gap-1.5 whitespace-nowrap border border-[#E2D6C2]/15 bg-[#0A0D12]/85 px-3 text-xs font-medium text-[#DED7C8] transition-colors hover:border-[#E8A246]/50 hover:text-white [@media(max-height:500px)]:h-7 [@media(max-height:500px)]:gap-1 [@media(max-height:500px)]:px-2 [@media(max-height:500px)]:text-[11px]"
            >
              <Menu className="h-3.5 w-3.5 text-[#E8A246] [@media(max-height:500px)]:h-3 [@media(max-height:500px)]:w-3" />
              <span>{copy.menuButton}</span>
            </button>
          </div>
        </header>
      )}

      {/* Center Reticle & Prop Inspection Prompt (Strictly within 2.0m) */}
      {hud.phase === 'playing' && !hud.inventoryOpen && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
          <div className="relative flex flex-col items-center">
            <div
              className={`rounded-full transition-all duration-150 ${
                hud.hoveredProp
                  ? 'h-3 w-3 border-2 border-[#E8A246] bg-[#E8A246]/25 [@media(max-height:500px)]:h-2.5 [@media(max-height:500px)]:w-2.5'
                  : 'h-1.5 w-1.5 bg-[#EAE4D7]/75'
              }`}
            />
            {hud.hoveredProp && (
              <div className="mt-4 max-w-[70vw] border border-[#E2D6C2]/20 bg-[#0A0D12]/90 px-3.5 py-2 text-center shadow-lg [@media(max-height:500px)]:mt-2 [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:py-1">
                <div className="text-xs font-semibold text-[#EAE4D7] [@media(max-height:500px)]:text-[11px]">
                  {hud.hoveredProp.label}
                </div>
                <div className="mt-0.5 text-[11px] text-[#E8A246] [@media(max-height:500px)]:mt-0 [@media(max-height:500px)]:text-[10px]">
                  <span className="[@media(max-height:500px)]:hidden">
                    {formatHudHintText(hud.hoveredProp.hint, keybinds, lang, isTouch)}
                  </span>
                  <span className="hidden [@media(max-height:500px)]:inline">
                    {formatHudHintText(hud.hoveredProp.hint, keybinds, lang, true)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Pointer Lock / Drag Hint */}
      {hud.phase === 'playing' &&
        !hud.isTouchDevice &&
        !hud.pointerLocked &&
        !hud.inventoryOpen && (
          <div className="pointer-events-none fixed inset-x-0 top-14 z-20 flex justify-center px-4 [@media(max-height:500px)]:top-10">
            <div className="border border-[#E2D6C2]/15 bg-[#0A0D12]/85 px-3.5 py-1.5 text-xs text-[#C7C0B2] [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:py-1 [@media(max-height:500px)]:text-[11px]">
              {copy.pointerPrompt}
            </div>
          </div>
        )}

      {/* Bottom Subtitle + 3-Mode Lantern Control Dock */}
      {hud.phase === 'playing' && !hud.inventoryOpen && (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-20 flex flex-col items-center gap-3 px-4 [@media(max-height:500px)]:bottom-1.5 [@media(max-height:500px)]:gap-1.5 [@media(max-height:500px)]:px-2">
          {(subtitlesOn || hud.subtitle?.forceSubtitle) && hud.subtitle && (
            <div
              dir={subtitleIsEnglish ? 'ltr' : 'rtl'}
              className={`max-w-2xl border border-[#E2D6C2]/20 bg-[#090C11]/92 px-5 py-3 text-center shadow-xl [@media(max-height:500px)]:max-w-lg [@media(max-height:500px)]:px-3 [@media(max-height:500px)]:py-1.5 ${
                subtitleIsEnglish ? 'font-ui-en' : 'font-persian'
              }`}
            >
              {hud.subtitle.isSdhOnly ? (
                <p className="text-xs font-medium tracking-wide text-[#E8A246] sm:text-sm [@media(max-height:500px)]:text-[11px]">
                  {hud.subtitle.text}
                </p>
              ) : (
                <>
                  {hud.subtitle.speaker && (
                    <div className="text-[11px] font-semibold text-[#E8A246] [@media(max-height:500px)]:text-[10px]">
                      {hud.subtitle.speaker}
                    </div>
                  )}
                  <p className="mt-1 text-sm leading-relaxed text-[#EFEAE0] [@media(max-height:500px)]:mt-0.5 [@media(max-height:500px)]:text-xs [@media(max-height:500px)]:leading-snug">
                    {hud.subtitle.text}
                  </p>
                  {hud.subtitle.sdhCue && (
                    <div className="mt-1.5 text-[11px] font-medium text-[#E8A246]/90 [@media(max-height:500px)]:mt-0.5 [@media(max-height:500px)]:text-[10px]">
                      {hud.subtitle.sdhCue}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1 border border-[#E2D6C2]/15 bg-[#0A0D12]/90 p-1 [@media(max-height:500px)]:gap-0.5 [@media(max-height:500px)]:p-0.5">
            {([0, 1, 2] as LanternMode[]).map((mode) => {
              const active = hud.lanternMode === mode;
              const locked = mode === 1 && !hud.lanternAssembled;
              const info = copy.lanternModes[mode];
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onSelectLanternMode(mode)}
                  title={locked ? copy.lanternModeLockedMsg : info.desc}
                  className={`flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 text-xs font-medium transition-colors [@media(max-height:500px)]:gap-1 [@media(max-height:500px)]:px-2 [@media(max-height:500px)]:py-0.5 [@media(max-height:500px)]:text-[10px] ${
                    active
                      ? 'bg-[#E8A246] text-[#090C11]'
                      : locked
                        ? 'text-[#6F7887] hover:bg-[#141922] hover:text-[#9EA7B3]'
                        : 'text-[#C2BBAE] hover:bg-[#171C24] hover:text-white'
                  }`}
                >
                  {locked ? (
                    <Lock className="h-3.5 w-3.5 [@media(max-height:500px)]:h-2.5 [@media(max-height:500px)]:w-2.5" />
                  ) : (
                    <Flame className="h-3.5 w-3.5 [@media(max-height:500px)]:h-2.5 [@media(max-height:500px)]:w-2.5" />
                  )}
                  <span>{info.short}</span>
                </button>
              );
            })}
            {!isTouch && (
              <span className="hidden px-2 text-[11px] text-[#8E96A4] sm:inline [@media(max-height:500px)]:!hidden">
                [{formatKeyCodeLabel(keybinds.lantern, lang)}]
              </span>
            )}
          </div>
        </div>
      )}

      {/* Aged Analog Notebook & Evidence File Inventory Overlay */}
      {hud.phase === 'playing' && hud.inventoryOpen && (
        <InventoryNotebookOverlay
          hud={hud}
          lang={lang}
          onClose={onToggleInventory}
          onUseItem={onOpenInventoryItem}
          onDropItem={onDropInventoryItem}
        />
      )}

      {/* Resident Evil-Style 360° 3D Object Inspection Overlay */}
      {hud.phase === 'inspect3d' && hud.activeInspection && (
        <div
          style={{
            paddingTop: 'max(0.35rem, env(safe-area-inset-top, 0px))',
            paddingBottom: 'max(0.35rem, env(safe-area-inset-bottom, 0px))',
            paddingLeft: 'max(0.75rem, env(safe-area-inset-left, 0px))',
            paddingRight: 'max(0.75rem, env(safe-area-inset-right, 0px))',
          }}
          className="pointer-events-auto fixed inset-0 z-30 flex h-[100dvh] flex-col justify-between bg-[#04060A]/68 p-5 [@media(max-height:520px)]:p-2 [@media(max-height:500px)]:py-1.5"
          onPointerDown={(e) => {
            if ((e.target as HTMLElement | null)?.closest('button')) return;
            if (e.pointerType === 'touch' && inspectPinchDistRef.current !== null) return;
            inspectDragActive.current = true;
            inspectDragLast.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerMove={(e) => {
            if (!inspectDragActive.current) return;
            if (e.pointerType === 'touch' && inspectPinchDistRef.current !== null) return;
            const dx = e.clientX - inspectDragLast.current.x;
            const dy = e.clientY - inspectDragLast.current.y;
            inspectDragLast.current = { x: e.clientX, y: e.clientY };
            onRotateInspection(dx, dy);
          }}
          onPointerUp={() => {
            inspectDragActive.current = false;
          }}
          onPointerCancel={() => {
            inspectDragActive.current = false;
          }}
          onWheel={(e) => {
            const target = e.target as HTMLElement | null;
            const scrollable = target?.closest('.overflow-y-auto') as HTMLElement | null;
            if (scrollable && scrollable.scrollHeight > scrollable.clientHeight + 2) {
              return;
            }
            onZoomInspection(e.deltaY < 0 ? 0.14 : -0.14);
          }}
          onTouchStart={(e) => {
            if (e.touches.length === 2) {
              inspectDragActive.current = false;
              const dx = e.touches[1].clientX - e.touches[0].clientX;
              const dy = e.touches[1].clientY - e.touches[0].clientY;
              inspectPinchDistRef.current = Math.hypot(dx, dy);
            }
          }}
          onTouchMove={(e) => {
            if (e.touches.length === 2 && inspectPinchDistRef.current !== null) {
              const dx = e.touches[1].clientX - e.touches[0].clientX;
              const dy = e.touches[1].clientY - e.touches[0].clientY;
              const dist = Math.hypot(dx, dy);
              const diff = dist - inspectPinchDistRef.current;
              inspectPinchDistRef.current = dist;
              if (Math.abs(diff) > 2) {
                onZoomInspection(diff * 0.0045);
              }
            }
          }}
          onTouchEnd={(e) => {
            if (e.touches.length < 2) {
              inspectPinchDistRef.current = null;
            }
          }}
          onTouchCancel={(e) => {
            if (e.touches.length < 2) {
              inspectPinchDistRef.current = null;
            }
          }}
        >
          <div className="mx-auto flex w-full max-w-[92vw] shrink-0 items-center justify-between gap-3 border border-[#E2D6C2]/20 bg-[#090C11]/90 px-5 py-3 sm:max-w-2xl [@media(max-height:520px)]:px-3 [@media(max-height:520px)]:py-1.5 [@media(max-height:500px)]:py-1">
            <div className="min-w-0 [@media(max-height:500px)]:flex [@media(max-height:500px)]:items-center [@media(max-height:500px)]:gap-3">
              <h2 className="truncate text-base font-semibold text-[#F3EEE4] [@media(max-height:520px)]:text-sm [@media(max-height:500px)]:text-xs">
                {hud.activeInspection.title}
              </h2>
              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#E8A246] [@media(max-height:520px)]:text-[10px] [@media(max-height:500px)]:mt-0">
                <RotateCw className="h-3.5 w-3.5 shrink-0 [@media(max-height:500px)]:h-3 [@media(max-height:500px)]:w-3" />
                <span className="truncate">{copy.inspectDragHint}</span>
              </div>
            </div>
            <div
              className="flex shrink-0 items-center gap-1"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => onZoomInspection(-0.18)}
                aria-label={copy.zoom.inspectZoomOut}
                title={copy.zoom.inspectZoomOut}
                className="cursor-pointer border border-[#E2D6C2]/20 bg-[#131822] p-1.5 text-[#C7C0B2] transition-colors hover:border-[#E8A246] hover:text-white [@media(max-height:520px)]:p-1"
              >
                <ZoomOut className="h-4 w-4 [@media(max-height:500px)]:h-3.5 [@media(max-height:500px)]:w-3.5" />
              </button>
              <span
                dir="ltr"
                className="min-w-[40px] text-center font-mono-num text-[11px] text-[#E8A246] [@media(max-height:500px)]:min-w-[34px] [@media(max-height:500px)]:text-[10px]"
              >
                {Math.round((hud.inspectZoom ?? 1) * 100)}%
              </span>
              <button
                type="button"
                onClick={() => onZoomInspection(0.18)}
                aria-label={copy.zoom.inspectZoomIn}
                title={copy.zoom.inspectZoomIn}
                className="cursor-pointer border border-[#E2D6C2]/20 bg-[#131822] p-1.5 text-[#C7C0B2] transition-colors hover:border-[#E8A246] hover:text-white [@media(max-height:520px)]:p-1"
              >
                <ZoomIn className="h-4 w-4 [@media(max-height:500px)]:h-3.5 [@media(max-height:500px)]:w-3.5" />
              </button>
              <button
                type="button"
                onClick={onCloseInspection}
                className="ms-1 cursor-pointer p-1.5 text-[#A9B1BD] hover:text-white [@media(max-height:520px)]:p-1 [@media(max-height:500px)]:p-0.5"
              >
                <X className="h-5 w-5 [@media(max-height:500px)]:h-4 [@media(max-height:500px)]:w-4" />
              </button>
            </div>
          </div>

          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="mx-auto flex max-h-[88dvh] w-full max-w-[92vw] flex-col border border-[#E2D6C2]/20 bg-[#090C11]/92 p-5 sm:max-w-xl [@media(max-height:520px)]:max-h-[34dvh] [@media(max-height:520px)]:flex-row [@media(max-height:520px)]:items-center [@media(max-height:520px)]:justify-between [@media(max-height:520px)]:gap-3 [@media(max-height:520px)]:px-3.5 [@media(max-height:520px)]:py-2 [@media(max-height:500px)]:max-h-[25dvh] [@media(max-height:500px)]:px-3 [@media(max-height:500px)]:py-1.5"
          >
            <div className="min-h-0 flex-1 overflow-y-auto">
              <p className="text-sm leading-relaxed text-[#E3DDD0] [@media(max-height:520px)]:text-xs [@media(max-height:520px)]:leading-snug [@media(max-height:500px)]:text-[11px]">
                {hud.activeInspection.note}
              </p>
            </div>
            <div className="mt-4 flex shrink-0 items-center justify-end gap-2.5 [@media(max-height:520px)]:mt-0 [@media(max-height:500px)]:gap-2">
              {hud.activeInspection.itemId === 'crimson_morse_book' &&
                !hud.activeInspection.bookOpen && (
                  <button
                    type="button"
                    onClick={onOpenCrimsonBook}
                    className="cursor-pointer whitespace-nowrap bg-[#E8A246] px-5 py-2 text-xs font-semibold text-[#090C11] hover:bg-[#F2B35E] [@media(max-height:520px)]:px-3 [@media(max-height:520px)]:py-1 [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:text-[11px]"
                  >
                    {lang === 'fa' ? 'باز کردن کتاب' : 'Open Book'}
                  </button>
                )}
              {hud.activeInspection.canCollect && (
                <button
                  type="button"
                  onClick={onTakeInspected}
                  className="cursor-pointer whitespace-nowrap bg-[#E8A246] px-5 py-2 text-xs font-semibold text-[#090C11] hover:bg-[#F2B35E] [@media(max-height:520px)]:px-3 [@media(max-height:520px)]:py-1 [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:text-[11px]"
                >
                  {copy.inspectTake}
                </button>
              )}
              <button
                type="button"
                onClick={onCloseInspection}
                className="cursor-pointer whitespace-nowrap border border-[#E2D6C2]/25 bg-[#131822] px-5 py-2 text-xs font-medium text-[#EAE4D7] hover:border-[#E8A246] [@media(max-height:520px)]:px-3 [@media(max-height:520px)]:py-1 [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:text-[11px]"
              >
                <span className="[@media(max-height:500px)]:hidden">
                  {formatHudHintText(copy.inspectClose, keybinds, lang, isTouch)}
                </span>
                <span className="hidden [@media(max-height:500px)]:inline">
                  {formatHudHintText(copy.inspectClose, keybinds, lang, true)}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3D Desk/Lectern 8-Piece Archive Page Jigsaw Overlay (center stays pointer-events-none for direct 3D drag/wheel/twist) */}
      {hud.phase === 'jigsaw' && (
        <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-4 sm:p-5 [@media(max-height:500px)]:p-2">
          {/* Minimalist Top Bar */}
          <div className="pointer-events-auto mx-auto flex w-full max-w-2xl items-center justify-between gap-4 border border-[#E2D6C2]/20 bg-[#090C11]/92 px-4 py-2.5 [@media(max-height:500px)]:px-3 [@media(max-height:500px)]:py-1.5">
            <div className="flex items-center gap-3 [@media(max-height:500px)]:gap-2">
              <BookOpen className="h-4 w-4 text-[#E8A246] [@media(max-height:500px)]:h-3.5 [@media(max-height:500px)]:w-3.5" />
              <h2 className="text-sm font-semibold text-[#F3EEE4] [@media(max-height:500px)]:text-xs">{copy.jigsawTitle}</h2>
              <span aria-hidden="true" className="text-[#5E6775]">
                ·
              </span>
              <span className="font-mono-num text-xs text-[#E8A246] [@media(max-height:500px)]:text-[11px]">
                {hud.jigsawSnappedCount} / 14
              </span>
            </div>
            <button
              type="button"
              onClick={onCloseJigsaw}
              className="flex cursor-pointer items-center gap-1.5 border border-[#E2D6C2]/20 bg-[#131822] px-3 py-1 text-xs font-medium text-[#EAE4D7] transition-colors hover:border-[#E8A246] hover:text-white [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:py-0.5 [@media(max-height:500px)]:text-[11px]"
            >
              <span>{formatHudHintText(copy.jigsawClose, keybinds, lang, isTouch)}</span>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Minimalist Bottom Control Dock (rotate buttons + single concise hint or restored banner) */}
          <div className="pointer-events-none mx-auto flex w-full max-w-2xl flex-col items-center gap-2 [@media(max-height:500px)]:gap-1">
            {(subtitlesOn || hud.subtitle?.forceSubtitle) && hud.subtitle && (
              <div
                dir={subtitleIsEnglish ? 'ltr' : 'rtl'}
                className={`max-w-xl border border-[#E2D6C2]/20 bg-[#090C11]/92 px-4 py-2 text-center shadow-lg [@media(max-height:500px)]:px-3 [@media(max-height:500px)]:py-1 ${
                  subtitleIsEnglish ? 'font-ui-en' : 'font-persian'
                }`}
              >
                {hud.subtitle.isSdhOnly ? (
                  <p className="text-xs font-medium text-[#E8A246] [@media(max-height:500px)]:text-[11px]">
                    {hud.subtitle.text}
                  </p>
                ) : (
                  <>
                    {hud.subtitle.speaker && (
                      <div className="text-[11px] font-semibold text-[#E8A246] [@media(max-height:500px)]:text-[10px]">
                        {hud.subtitle.speaker}
                      </div>
                    )}
                    <p className="mt-0.5 text-xs leading-relaxed text-[#EFEAE0] [@media(max-height:500px)]:text-[11px]">
                      {hud.subtitle.text}
                    </p>
                    {hud.subtitle.sdhCue && (
                      <div className="mt-1 text-[11px] font-medium text-[#E8A246]/90 [@media(max-height:500px)]:text-[10px]">
                        {hud.subtitle.sdhCue}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            <div className="pointer-events-auto flex w-full flex-wrap items-center justify-between gap-3 border border-[#E2D6C2]/20 bg-[#090C11]/92 px-4 py-2.5 [@media(max-height:500px)]:px-3 [@media(max-height:500px)]:py-1.5">
              {hud.jigsawSolved ? (
                <div className="flex w-full items-center justify-between gap-3">
                  <p className="text-xs font-medium text-[#E8A246] [@media(max-height:500px)]:text-[11px]">
                    {copy.jigsawSolvedBanner}
                  </p>
                  <button
                    type="button"
                    onClick={onCloseJigsaw}
                    className="cursor-pointer bg-[#E8A246] px-4 py-1.5 text-xs font-semibold text-[#090C11] hover:bg-[#F2B35E] [@media(max-height:500px)]:px-3 [@media(max-height:500px)]:py-1 [@media(max-height:500px)]:text-[11px]"
                  >
                    {formatHudHintText(copy.jigsawClose, keybinds, lang, isTouch)}
                  </button>
                </div>
              ) : (
                <>
                  <p className="text-[11px] text-[#C2BBAE] [@media(max-height:500px)]:text-[10px]">
                    {hud.jigsawAvailableCount < 14 &&
                    hud.jigsawSnappedCount >= hud.jigsawAvailableCount
                      ? copy.jigsawMissingNotice
                      : hud.isTouchDevice
                        ? copy.jigsawControlsMobile
                        : copy.jigsawControlsDesktop}
                  </p>
                  <div className="flex items-center gap-2 [@media(max-height:500px)]:gap-1.5">
                    <button
                      type="button"
                      onClick={() => onRotateJigsawPiece(Math.PI / 4)}
                      className="flex cursor-pointer items-center gap-1.5 border border-[#E2D6C2]/25 bg-[#131822] px-3 py-1.5 text-xs font-medium text-[#EAE4D7] transition-colors hover:border-[#E8A246] hover:text-white [@media(max-height:500px)]:px-2 [@media(max-height:500px)]:py-1 [@media(max-height:500px)]:text-[11px]"
                      title={copy.jigsawRotateLeft}
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-[#E8A246] [@media(max-height:500px)]:h-3 [@media(max-height:500px)]:w-3" />
                      <span className="font-mono-num">45°</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRotateJigsawPiece(-Math.PI / 4)}
                      className="flex cursor-pointer items-center gap-1.5 border border-[#E2D6C2]/25 bg-[#131822] px-3 py-1.5 text-xs font-medium text-[#EAE4D7] transition-colors hover:border-[#E8A246] hover:text-white [@media(max-height:500px)]:px-2 [@media(max-height:500px)]:py-1 [@media(max-height:500px)]:text-[11px]"
                      title={copy.jigsawRotateRight}
                    >
                      <RotateCw className="h-3.5 w-3.5 text-[#E8A246] [@media(max-height:500px)]:h-3 [@media(max-height:500px)]:w-3" />
                      <span className="font-mono-num">45°</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3-Digit Brass Combination Lock Overlay (812) */}
      {hud.phase === 'lockbox' && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex h-[100dvh] items-center justify-center bg-[#04060A]/82 p-5 [@media(max-height:520px)]:p-2.5">
          <div className="max-h-[88dvh] w-full max-w-[92vw] overflow-y-auto border border-[#E2D6C2]/22 bg-[#0A0D13]/96 p-6 text-center shadow-2xl sm:max-w-sm [@media(max-height:520px)]:p-4">
            <div className="flex items-center justify-between border-b border-[#E2D6C2]/12 pb-3 [@media(max-height:520px)]:pb-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F3EEE4]">
                <Lock className="h-4 w-4 text-[#E8A246]" />
                <span>{copy.lockboxTitle}</span>
              </div>
              <button
                type="button"
                onClick={onCloseLockbox}
                className="p-1 text-[#A9B1BD] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-xs text-[#B5AEA0] [@media(max-height:520px)]:mt-2">{copy.lockboxSubtitle}</p>

            {/* Three brass rotary dials always ordered left-to-right for numeric clarity */}
            <div dir="ltr" className="mt-5 flex items-center justify-center gap-4 [@media(max-height:520px)]:mt-3">
              {([0, 1, 2] as const).map((idx) => (
                <div
                  key={idx}
                  className="flex flex-col items-center border border-[#E8A246]/30 bg-[#12161E] px-3 py-2 [@media(max-height:520px)]:px-2.5 [@media(max-height:520px)]:py-1"
                >
                  <button
                    type="button"
                    onClick={() => stepLockDigit(idx, 1)}
                    className="p-1 text-[#B7B0A2] hover:text-[#E8A246]"
                    aria-label="Increase digit"
                  >
                    <ChevronUp className="h-5 w-5" />
                  </button>
                  <span className="font-mono-num my-1 text-3xl font-bold text-[#F3EEE4] [@media(max-height:520px)]:my-0.5 [@media(max-height:520px)]:text-2xl">
                    {lockDigits[idx]}
                  </span>
                  <button
                    type="button"
                    onClick={() => stepLockDigit(idx, -1)}
                    className="p-1 text-[#B7B0A2] hover:text-[#E8A246]"
                    aria-label="Decrease digit"
                  >
                    <ChevronDown className="h-5 w-5" />
                  </button>
                </div>
              ))}
            </div>

            {lockError && (
              <p className="mt-3 text-xs text-[#D97757] [@media(max-height:520px)]:mt-1.5">{copy.lockboxWrong}</p>
            )}

            <div className="mt-6 flex items-center justify-end gap-2.5 [@media(max-height:520px)]:mt-3.5">
              <button
                type="button"
                onClick={onCloseLockbox}
                className="cursor-pointer border border-[#E2D6C2]/20 bg-[#121720] px-4 py-2 text-xs font-medium text-[#D6CFC0] hover:border-[#E8A246] [@media(max-height:520px)]:py-1.5"
              >
                {formatHudHintText(copy.lockboxCloseBtn, keybinds, lang, isTouch)}
              </button>
              <button
                type="button"
                onClick={handleAttemptUnlock}
                className="cursor-pointer bg-[#E8A246] px-5 py-2 text-xs font-semibold text-[#090C11] hover:bg-[#F2B35E] [@media(max-height:520px)]:py-1.5"
              >
                {copy.lockboxUnlockBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Touch Controls */}
      {hud.phase === 'playing' && hud.isTouchDevice && !hud.inventoryOpen && (
        <>
          <div
            className="pointer-events-auto fixed bottom-20 left-5 z-30 flex h-28 w-28 items-center justify-center rounded-full border border-[#E2D6C2]/25 bg-[#0A0D12]/65 [@media(max-height:500px)]:bottom-10 [@media(max-height:500px)]:left-3 [@media(max-height:500px)]:h-20 [@media(max-height:500px)]:w-20"
            onTouchStart={handleJoyStart}
            onTouchMove={handleJoyMove}
            onTouchEnd={handleJoyEnd}
            onTouchCancel={handleJoyEnd}
          >
            <div
              className="h-11 w-11 rounded-full border border-[#E8A246]/70 bg-[#E8A246]/30 [@media(max-height:500px)]:h-8 [@media(max-height:500px)]:w-8"
              style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
            />
          </div>

          <div className="pointer-events-auto fixed right-5 bottom-22 z-30 flex flex-col gap-2 [@media(max-height:500px)]:right-3 [@media(max-height:500px)]:bottom-10 [@media(max-height:500px)]:gap-1">
            {hud.hoveredProp && (
              <button
                type="button"
                onClick={onInspect}
                className="flex h-11 min-w-[88px] items-center justify-center gap-1.5 border border-[#E8A246]/70 bg-[#E8A246] px-4 text-xs font-semibold text-[#090C11] [@media(max-height:500px)]:h-8 [@media(max-height:500px)]:min-w-[68px] [@media(max-height:500px)]:gap-1 [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:text-[11px]"
              >
                <Eye className="h-4 w-4 [@media(max-height:500px)]:h-3.5 [@media(max-height:500px)]:w-3.5" />
                <span>{copy.mobileInspect}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onToggleFocusZoom}
              className={`flex h-11 min-w-[88px] items-center justify-center gap-1.5 border px-4 text-xs font-medium transition-colors [@media(max-height:500px)]:h-8 [@media(max-height:500px)]:min-w-[68px] [@media(max-height:500px)]:gap-1 [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:text-[11px] ${
                hud.isFocusZoomed
                  ? 'border-[#E8A246] bg-[#E8A246] text-[#090C11]'
                  : 'border-[#E2D6C2]/25 bg-[#0A0D12]/90 text-[#EAE4D7]'
              }`}
            >
              <ZoomIn
                className={`h-4 w-4 [@media(max-height:500px)]:h-3.5 [@media(max-height:500px)]:w-3.5 ${
                  hud.isFocusZoomed ? 'text-[#090C11]' : 'text-[#E8A246]'
                }`}
              />
              <span>{copy.zoom.touchZoomLabel}</span>
            </button>
            <button
              type="button"
              onClick={onToggleCrouch}
              className={`flex h-11 min-w-[88px] items-center justify-center gap-1.5 border px-4 text-xs font-medium transition-colors [@media(max-height:500px)]:h-8 [@media(max-height:500px)]:min-w-[68px] [@media(max-height:500px)]:gap-1 [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:text-[11px] ${
                hud.isCrouching
                  ? 'border-[#E8A246] bg-[#E8A246] text-[#090C11]'
                  : 'border-[#E2D6C2]/25 bg-[#0A0D12]/90 text-[#EAE4D7]'
              }`}
            >
              <ChevronDown className="h-4 w-4 [@media(max-height:500px)]:h-3.5 [@media(max-height:500px)]:w-3.5" />
              <span>{copy.mobileCrouch}</span>
            </button>
            <button
              type="button"
              onClick={onCycleLantern}
              className="flex h-11 min-w-[88px] items-center justify-center gap-1.5 border border-[#E2D6C2]/25 bg-[#0A0D12]/90 px-4 text-xs font-medium text-[#EAE4D7] [@media(max-height:500px)]:h-8 [@media(max-height:500px)]:min-w-[68px] [@media(max-height:500px)]:gap-1 [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:text-[11px]"
            >
              <Flame className="h-4 w-4 text-[#E8A246] [@media(max-height:500px)]:h-3.5 [@media(max-height:500px)]:w-3.5" />
              <span>{copy.mobileLantern}</span>
            </button>
          </div>
        </>
      )}

      {/* First-Launch Brightness Calibration Screen */}
      {hud.phase === 'calibration' && (
        <BrightnessCalibrationOverlay
          settings={settings}
          onUpdateSettings={onUpdateSettings}
          onConfirm={onConfirmCalibration}
        />
      )}

      {/* Title Curtain Overlay */}
      {hud.phase === 'title' && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex h-[100dvh] items-center justify-center bg-[#05070B]/76 p-5 [@media(max-height:520px)]:p-3">
          <div className="max-h-[90dvh] w-full max-w-[92vw] overflow-y-auto border border-[#E2D6C2]/20 bg-[#0B0E14]/95 p-7 shadow-2xl sm:max-w-xl sm:p-9 [@media(max-height:520px)]:p-4">
            <div className="flex items-center justify-between gap-4 border-b border-[#E2D6C2]/12 pb-4 [@media(max-height:520px)]:pb-2.5">
              <span className="text-xs font-medium text-[#E8A246]">
                {copy.subtitleTag}
              </span>
              <button
                type="button"
                onClick={toggleLanguage}
                className="flex items-center gap-1.5 whitespace-nowrap border border-[#E2D6C2]/20 bg-[#121720] px-3 py-1.5 text-xs font-medium text-[#EAE4D7] transition-colors hover:border-[#E8A246]"
              >
                <Globe className="h-3.5 w-3.5 text-[#E8A246]" />
                <span>{lang === 'fa' ? 'English' : 'فارسی'}</span>
              </button>
            </div>

            <h1
              className={`mt-6 text-4xl font-bold tracking-tight text-[#F3EEE4] sm:text-5xl [@media(max-height:520px)]:mt-3 [@media(max-height:520px)]:text-2xl ${
                lang === 'en' ? 'font-display-en' : 'font-persian'
              }`}
            >
              {copy.title}
            </h1>

            <p className="mt-4 text-sm leading-7 text-[#C5BEB0] [@media(max-height:520px)]:mt-2 [@media(max-height:520px)]:text-xs [@media(max-height:520px)]:leading-relaxed">{copy.introBlurb}</p>

            <div className="mt-6 border-t border-[#E2D6C2]/12 pt-5 [@media(max-height:520px)]:mt-3 [@media(max-height:520px)]:pt-2.5">
              <div className="text-xs font-semibold text-[#EAE4D7]">
                {copy.controlsHeading}
              </div>
              <ul className="mt-2.5 space-y-1.5 text-xs text-[#A9B1BD] [@media(max-height:520px)]:mt-1.5 [@media(max-height:520px)]:space-y-1">
                {(hud.isTouchDevice ? copy.controlsMobile : copy.controlsDesktop).map(
                  (line) => (
                    <li key={line}>{formatKeyHint(line, keybinds, lang)}</li>
                  ),
                )}
              </ul>
            </div>

            <div className="mt-7 flex items-center justify-end [@media(max-height:520px)]:mt-3.5">
              <button
                type="button"
                onClick={onStart}
                className="w-full cursor-pointer bg-[#E8A246] px-6 py-3 text-sm font-semibold text-[#090C11] transition-colors hover:bg-[#F2B35E] sm:w-auto [@media(max-height:520px)]:py-2 [@media(max-height:520px)]:text-xs"
              >
                {copy.enterRoom}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-Game Pause Settings Overlay */}
      {hud.phase === 'paused' && (
        <div className="pointer-events-auto">
          <SettingsMenu
            mode="pause"
            value={pauseSettingsValue}
            onChange={handlePauseSettingsChange}
            onBack={onResume}
            onQuitToMainMenu={onReturnToMainMenu}
            activeHintStatus={hud.activeHintStatus}
            hintShortcutLabel={formatKeyCodeLabel(keybinds.requestHint, lang)}
            onRequestHint={hud.hintsEnabled !== false ? onRequestHint : undefined}
            currentObjective={
              hud.caseObjective ? copy.caseObjectives[hud.caseObjective] : undefined
            }
            resolvedGraphicsQuality={hud.resolvedGraphicsQuality}
            graphicsApplyProgress={hud.graphicsApplyProgress ?? null}
          />
        </div>
      )}

      {/* Two-Choice Overlay, Smooth Fade-to-Black Curtain & Ending Epilogues */}
      <EndingOverlay
        phase={hud.phase}
        language={lang}
        endingFade={hud.endingFade}
        choiceVisible={hud.endingChoiceVisible}
        endingVariant={hud.endingVariant}
        runStats={hud.endingStats}
        onSelectEndingChoice={onSelectEndingChoice}
        onReturnToMainMenu={onReturnToMainMenu}
        onRestartEternalLoop={onRestartEternalLoop}
      />
    </div>
  );
};
