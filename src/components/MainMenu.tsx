import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { DeveloperNotesModal } from './DeveloperNotesModal';
import { KeybindRemapperList } from './KeybindRemapperList';
import {
  enterFullscreen,
  isFullscreenActive,
  isFullscreenSupported,
  toggleFullscreen,
} from './OrientationBlockerOverlay';
import {
  DEFAULT_SETTINGS_STATE,
  SettingsMenu,
  type SettingsState,
} from './SettingsMenu';
import type { MenuCameraView } from '../game/CheshmEngine';
import {
  saveManager,
  type CheckpointSaveData,
} from '../game/core/saveManager';
import { COPY } from '../game/localization';
import type {
  GraphicsApplyProgress,
  PreGameOptions,
  ResolvedGraphicsQuality,
} from '../game/types';

export type GameSettings = SettingsState;
export const DEFAULT_SETTINGS: SettingsState = DEFAULT_SETTINGS_STATE;

export interface MainMenuProps {
  /** Triggered immediately on clicking Start Game / New Game to start the 3D Camera Dive */
  onStartDive: (settings: SettingsState, preGameOptions: PreGameOptions) => void;
  /** Triggered on clicking Continue to restore the saved checkpoint */
  onContinueGame?: (settings: SettingsState, save: CheckpointSaveData) => void;
  /** Live settings sync for graphics, language, subtitles, brightness & audio volumes */
  onSettingsChange: (settings: SettingsState) => void;
  /** Notifies 3D engine to glide camera to the corresponding viewpoint */
  onMenuViewChange?: (view: MenuCameraView) => void;
  /** True while the 0.5s glitch/motion-blur exit is playing */
  isExiting: boolean;
  /** Notifies 3D scene when hovering Start Game so the mirror eye reacts */
  onHoverStartChange?: (hovering: boolean) => void;
  audioUnlocked: boolean;
  showAudioGate: boolean;
  onUnlockAudio: () => void;
  initialSettings?: Partial<SettingsState>;
  resolvedGraphicsQuality?: ResolvedGraphicsQuality;
  graphicsApplyProgress?: GraphicsApplyProgress | null;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  onStartDive,
  onContinueGame,
  onSettingsChange,
  onMenuViewChange,
  isExiting,
  onHoverStartChange,
  audioUnlocked,
  showAudioGate,
  onUnlockAudio,
  initialSettings,
  resolvedGraphicsQuality,
  graphicsApplyProgress,
}) => {
  const [settings, setSettings] = useState<SettingsState>({
    ...DEFAULT_SETTINGS_STATE,
    ...initialSettings,
  });
  const settingsRef = useRef<SettingsState>(settings);
  const [activeView, setActiveView] = useState<MenuCameraView>('main');
  const [savedCheckpoint, setSavedCheckpoint] = useState<CheckpointSaveData | null>(() =>
    saveManager.getValidSave(),
  );
  const [preGameSetupOpen, setPreGameSetupOpen] = useState<boolean>(false);
  const [hintsEnabled, setHintsEnabled] = useState<boolean>(true);
  const [heartConditionMode, setHeartConditionMode] = useState<boolean>(false);
  const [hoveredItem, setHoveredItem] = useState<string>(() =>
    saveManager.hasValidSave() ? 'continue' : 'start',
  );
  const [developerNotesOpen, setDeveloperNotesOpen] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => isFullscreenActive());
  const fullscreenSupported = isFullscreenSupported();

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

  useEffect(() => {
    const syncSave = () => {
      const valid = saveManager.getValidSave();
      setSavedCheckpoint(valid);
    };
    syncSave();
    window.addEventListener('storage', syncSave);
    return () => window.removeEventListener('storage', syncSave);
  }, []);

  useEffect(() => {
    if (!initialSettings) return;
    const merged: SettingsState = {
      ...DEFAULT_SETTINGS_STATE,
      ...initialSettings,
    };
    settingsRef.current = merged;
    setSettings(merged);
  }, [
    initialSettings?.language,
    initialSettings?.graphicsQuality,
    initialSettings?.shadows,
    initialSettings?.brightness,
    initialSettings?.muteAll,
    initialSettings?.masterVolume,
    initialSettings?.musicVolume,
    initialSettings?.sfxVolume,
    initialSettings?.cameraSensitivity,
    initialSettings?.reduceAnxietyShake,
    initialSettings?.headBobbing,
    initialSettings?.sdhSubtitles,
    initialSettings?.englishSubtitles,
  ]);

  const changeView = (next: MenuCameraView) => {
    if (isExiting) return;
    setActiveView(next);
    if (next !== 'main') {
      onHoverStartChange?.(false);
    }
    onMenuViewChange?.(next);
  };

  const handleSettingsChange = (next: SettingsState) => {
    settingsRef.current = next;
    setSettings(next);
    onSettingsChange(next);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isExiting) return;
      if (e.key === 'Escape' && preGameSetupOpen) {
        setPreGameSetupOpen(false);
        return;
      }
      if (e.key === 'Escape' && developerNotesOpen) {
        setDeveloperNotesOpen(false);
        return;
      }
      if (e.key === 'Escape' && activeView !== 'main' && activeView !== 'settings') {
        setActiveView('main');
        onMenuViewChange?.('main');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeView, preGameSetupOpen, developerNotesOpen, isExiting, onMenuViewChange]);

  const handleContinue = () => {
    if (isExiting || !savedCheckpoint) return;
    enterFullscreen();
    setActiveView('main');
    if (onContinueGame) {
      onContinueGame(settingsRef.current, savedCheckpoint);
    } else {
      onStartDive(settingsRef.current, {
        hintsEnabled: savedCheckpoint.hintsEnabled,
        heartConditionMode: savedCheckpoint.heartConditionMode,
      });
    }
  };

  const handleStart = () => {
    if (isExiting) return;
    enterFullscreen();
    setHintsEnabled(true);
    setHeartConditionMode(false);
    setPreGameSetupOpen(true);
  };

  const handleConfirmNewGame = () => {
    if (isExiting) return;
    enterFullscreen();
    saveManager.clearCheckpoint();
    setSavedCheckpoint(null);
    setPreGameSetupOpen(false);
    setActiveView('main');
    onStartDive(settingsRef.current, {
      hintsEnabled,
      heartConditionMode,
    });
  };

  const isFa = settings.language === 'fa';
  const langCopy = COPY[settings.language];
  const menuCopy = langCopy.mainMenu;

  const hasValidSave = savedCheckpoint !== null;
  const savedLabelText = savedCheckpoint
    ? isFa
      ? savedCheckpoint.checkpointLabel.fa
      : savedCheckpoint.checkpointLabel.en
    : null;

  const menuItems: Array<{
    id: string;
    label: string;
    subtitle?: string | null;
    onClick: () => void;
  }> = [
    ...(hasValidSave
      ? [
          {
            id: 'continue',
            label: isFa ? 'ادامه بازی' : 'Continue',
            subtitle: savedLabelText,
            onClick: handleContinue,
          },
        ]
      : []),
    {
      id: 'start',
      label: hasValidSave
        ? isFa
          ? 'شروع بازی جدید'
          : 'New Game'
        : menuCopy.start,
      onClick: handleStart,
    },
    { id: 'settings', label: menuCopy.settings, onClick: () => changeView('settings') },
    { id: 'controls', label: menuCopy.controls, onClick: () => changeView('controls') },
    { id: 'about', label: menuCopy.about, onClick: () => changeView('about') },
    {
      id: 'developer_note',
      label: isFa ? 'یادداشت سازنده' : "Developer's Note",
      onClick: () => setDeveloperNotesOpen(true),
    },
  ];

  const isSubView = activeView !== 'main';

  return (
    <div
      dir="rtl"
      className={`fixed inset-0 z-20 h-[100dvh] select-none ${
        isExiting ? 'pointer-events-none' : ''
      }`}
      style={{
        fontFamily: isFa
          ? "'Vazirmatn', 'IRANSans', 'Segoe UI', Tahoma, sans-serif"
          : "'Plus Jakarta Sans', 'Segoe UI', sans-serif",
      }}
    >
      <style>{`
        @keyframes uiGlitchExit {
          0% {
            opacity: 1;
            filter: blur(0px) contrast(1);
            transform: translate3d(0, 0, 0) scale(1);
          }
          28% {
            opacity: 0.85;
            filter: blur(2px) contrast(1.4);
            transform: translate3d(-12px, 1px, 0) skewX(-5deg) scale(1.03);
          }
          58% {
            opacity: 0.42;
            filter: blur(8px) contrast(1.55);
            transform: translate3d(16px, -2px, 0) skewX(3deg) scale(1.09);
          }
          100% {
            opacity: 0;
            filter: blur(20px) contrast(1);
            transform: translate3d(-6px, 0, 0) scale(1.18);
          }
        }
        .menu-glitch-exit {
          animation: uiGlitchExit 0.5s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        @media (max-height: 520px) and (orientation: landscape) {
          .lobby-main-title {
            font-size: clamp(2rem, 8vh, 4.5rem) !important;
            line-height: 1.12 !important;
            padding-bottom: 0 !important;
          }
        }
      `}</style>

      {/* Right-side atmospheric gradient scrim leaving the left 3D focal viewport completely unobstructed */}
      <div
        className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
          isExiting || activeView === 'settings' ? 'opacity-0' : 'opacity-100'
        }`}
        style={{
          background: isSubView
            ? 'linear-gradient(to left, rgba(4,6,10,0.9) 0%, rgba(4,6,10,0.56) 36%, transparent 60%)'
            : 'linear-gradient(to left, rgba(4,5,7,0.88) 0%, rgba(4,5,7,0.54) 30%, rgba(4,5,7,0.16) 48%, transparent 66%)',
        }}
      />

      {/* Top-Left Audio Toggle + Touch Fullscreen Button */}
      <div
        dir={isFa ? 'rtl' : 'ltr'}
        style={{
          top: 'max(0.75rem, env(safe-area-inset-top, 0px))',
          left: 'max(1.25rem, env(safe-area-inset-left, 0px))',
        }}
        className={`absolute top-6 left-7 z-30 flex items-center gap-1.5 ${
          isExiting ? 'menu-glitch-exit' : ''
        }`}
      >
        <button
          type="button"
          onClick={onUnlockAudio}
          className="flex cursor-pointer items-center gap-2 border border-white/12 bg-[#07090d]/75 px-3 py-1.5 text-[11px] text-[#9b9386] transition hover:border-amber-500/45 hover:text-[#ede8df] [@media(max-height:520px)]:px-2.5 [@media(max-height:520px)]:py-1"
        >
          <span>{audioUnlocked ? menuCopy.audioActive : menuCopy.playAudio}</span>
        </button>
        {fullscreenSupported && (
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={
              isFa
                ? isFullscreen
                  ? 'خروج از تمام‌صفحه'
                  : 'ورود به تمام‌صفحه'
                : isFullscreen
                  ? 'Exit Fullscreen'
                  : 'Enter Fullscreen'
            }
            title={
              isFa
                ? isFullscreen
                  ? 'خروج از تمام‌صفحه'
                  : 'تمام‌صفحه'
                : isFullscreen
                  ? 'Exit Fullscreen'
                  : 'Fullscreen'
            }
            className="flex cursor-pointer items-center justify-center border border-white/12 bg-[#07090d]/75 p-1.5 text-[#b4aca0] transition hover:border-amber-500/45 hover:text-amber-300 [@media(max-height:520px)]:p-1"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {/* Default Main Menu Stack (Balanced right-third editorial framing leaving 3D window/moonlight on Left unobstructed) */}
      <main
        dir="ltr"
        style={{
          paddingTop: 'max(0.5rem, env(safe-area-inset-top, 0px))',
          paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom, 0px))',
          paddingLeft: 'max(1.5rem, env(safe-area-inset-left, 0px))',
          paddingRight: 'max(2rem, env(safe-area-inset-right, 0px))',
        }}
        className={`relative z-20 flex h-[100dvh] w-full items-center justify-end overflow-y-auto pl-8 pr-12 transition-all duration-300 md:pr-20 lg:pr-28 [@media(max-height:520px)]:py-2 [@media(max-height:520px)]:pr-8 ${
          isExiting
            ? 'menu-glitch-exit'
            : isSubView
              ? 'pointer-events-none translate-x-6 opacity-0'
              : 'translate-x-0 opacity-100'
        }`}
      >
        <div
          className={`my-auto flex w-full max-w-[300px] flex-col sm:max-w-[350px] ${
            isFa ? 'items-end text-right' : 'items-start text-left'
          }`}
        >
          {/* Cinematic Title Lockup */}
          <header
            className={`flex flex-col gap-3 [@media(max-height:520px)]:gap-1 ${
              isFa ? 'items-end text-right' : 'items-start text-left'
            }`}
          >
            <h1
              dir={isFa ? 'rtl' : 'ltr'}
              className={`lobby-main-title text-balance pb-1 leading-[1.35] text-[#ede8df] [@media(max-height:520px)]:pb-0 [@media(max-height:520px)]:text-[clamp(2rem,8vh,4.5rem)] [@media(max-height:520px)]:leading-[1.15] ${
                isFa
                  ? 'text-5xl font-normal tracking-[0.015em] sm:text-6xl md:text-[64px]'
                  : 'text-4xl font-semibold tracking-[0.02em] sm:text-5xl md:text-[54px]'
              }`}
              style={{
                fontFamily: isFa
                  ? "'Lalezar', 'Vazirmatn', serif"
                  : "'Cormorant Garamond', Georgia, serif",
                textShadow:
                  '0 6px 32px rgba(0, 0, 0, 0.96), 0 2px 10px rgba(0, 0, 0, 0.85), 0 0 26px rgba(217, 170, 102, 0.14)',
              }}
            >
              {menuCopy.title}
            </h1>
            <p
              dir="ltr"
              className={`mt-0.5 text-[11px] font-medium uppercase tracking-[0.38em] text-[#9e9589] sm:text-xs [@media(max-height:520px)]:mt-0 [@media(max-height:520px)]:text-[10px] ${
                isFa ? '-mr-[0.38em]' : ''
              }`}
              style={{
                fontVariantCaps: 'small-caps',
                textShadow: '0 2px 14px rgba(0, 0, 0, 0.9)',
              }}
            >
              {menuCopy.subtitle}
            </p>
          </header>

          {/* Subtle Amber Hairline Divider */}
          <div
            aria-hidden="true"
            className="my-7 h-[1px] w-24 bg-amber-500/35 shadow-[0_0_12px_rgba(245,158,11,0.2)] sm:my-8 [@media(max-height:520px)]:my-2"
          />

          {/* Refined Navigation Stack */}
          <nav
            aria-label={isFa ? 'منوی اصلی' : 'Main Menu'}
            className={`flex w-full flex-col gap-3.5 [@media(max-height:520px)]:gap-1 ${
              isFa ? 'items-end' : 'items-start'
            }`}
          >
            {menuItems.map((item) => {
              const isFocused = hoveredItem === item.id;
              const isPrimary =
                item.id === 'continue' || (!hasValidSave && item.id === 'start');
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={
                    isExiting || isSubView || developerNotesOpen || preGameSetupOpen
                  }
                  onClick={item.onClick}
                  onMouseEnter={() => {
                    setHoveredItem(item.id);
                    if (item.id === 'continue' || item.id === 'start') {
                      onHoverStartChange?.(true);
                    }
                  }}
                  onMouseLeave={() => {
                    if (item.id === 'continue' || item.id === 'start') {
                      onHoverStartChange?.(false);
                    }
                  }}
                  onFocus={() => {
                    setHoveredItem(item.id);
                    if (item.id === 'continue' || item.id === 'start') {
                      onHoverStartChange?.(true);
                    }
                  }}
                  onBlur={() => {
                    if (item.id === 'continue' || item.id === 'start') {
                      onHoverStartChange?.(false);
                    }
                  }}
                  dir={isFa ? 'rtl' : 'ltr'}
                  className={`group relative flex min-h-[40px] cursor-pointer flex-col justify-center py-1 transition-colors duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-400/60 [@media(max-height:520px)]:min-h-[26px] [@media(max-height:520px)]:py-0.5 ${
                    isFa ? 'items-end text-right' : 'items-start text-left'
                  }`}
                >
                  {/* Subtle warm-amber indicator bar at the alignment edge */}
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute top-1/2 h-[1px] w-4 -translate-y-1/2 bg-amber-400/80 shadow-[0_0_10px_rgba(245,158,11,0.65)] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                      isFa ? 'right-0 origin-right' : 'left-0 origin-left'
                    } ${isFocused ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'}`}
                  />
                  <span
                    className={`flex flex-col transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                      isFocused
                        ? `${isFa ? '-translate-x-6' : 'translate-x-6'}`
                        : 'translate-x-0'
                    }`}
                  >
                    <span
                      className={`whitespace-nowrap transition-colors duration-200 ${
                        isPrimary
                          ? 'text-[19px] font-semibold sm:text-[21px] [@media(max-height:520px)]:text-[16px]'
                          : 'text-[17px] font-normal sm:text-[19px] [@media(max-height:520px)]:text-[14px]'
                      } ${
                        isFocused
                          ? 'text-[#f4ead9] drop-shadow-[0_0_16px_rgba(245,178,86,0.34)]'
                          : 'text-[#b4aca0] group-hover:text-[#ede8df]'
                      }`}
                    >
                      {item.label}
                    </span>
                    {item.subtitle && (
                      <span className="mt-0.5 whitespace-nowrap text-[11px] font-normal tracking-wide text-[#8c8478] transition-colors duration-200 group-hover:text-[#a89f91] [@media(max-height:520px)]:mt-0 [@media(max-height:520px)]:text-[10px]">
                        {item.subtitle}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>
      </main>

      {/* Pre-Game Mode & Accessibility Setup Modal */}
      {preGameSetupOpen && !isExiting && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pregame-setup-title"
          onClick={() => setPreGameSetupOpen(false)}
          className="fixed inset-0 z-40 flex h-[100dvh] items-center justify-center bg-black/82 px-4 py-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            dir={isFa ? 'rtl' : 'ltr'}
            className="max-h-[92dvh] w-full max-w-[490px] overflow-y-auto border border-[#8fa9c2]/28 bg-[#090b10]/98 p-6 shadow-[0_24px_60px_rgba(0,0,0,0.95)] sm:p-7 [@media(max-height:520px)]:p-4"
          >
            <div className="border-b border-white/10 pb-3.5 [@media(max-height:520px)]:pb-2">
              <h2
                id="pregame-setup-title"
                className="text-lg font-bold tracking-tight text-[#f0eae0] sm:text-xl [@media(max-height:520px)]:text-base"
              >
                {menuCopy.preGameSetup.title}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#9e9589]">
                {menuCopy.preGameSetup.subtitle}
              </p>
            </div>

            <div className="mt-4 [@media(max-height:520px)]:mt-3">
              <div className="mb-2 text-xs font-medium text-[#cfc7ba]">
                {menuCopy.preGameSetup.modeLabel}
              </div>
              <div
                role="radiogroup"
                aria-label={menuCopy.preGameSetup.modeLabel}
                className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={hintsEnabled}
                  onClick={() => setHintsEnabled(true)}
                  className={`flex min-h-[44px] cursor-pointer flex-col justify-between border p-3.5 text-start transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400/70 ${
                    hintsEnabled
                      ? 'border-amber-500/65 bg-amber-500/12 text-[#f6ede0]'
                      : 'border-white/12 bg-white/[0.02] text-[#bdb5a8] hover:border-white/25 hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">
                      {menuCopy.preGameSetup.withHintsTitle}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`h-3.5 w-3.5 shrink-0 border ${
                        hintsEnabled
                          ? 'border-amber-400 bg-amber-400 shadow-[inset_0_0_0_2px_#090b10]'
                          : 'border-white/30 bg-transparent'
                      }`}
                    />
                  </div>
                  <p className="mt-2 text-xs leading-5 text-[#9e9589]">
                    {menuCopy.preGameSetup.withHintsDesc}
                  </p>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={!hintsEnabled}
                  onClick={() => setHintsEnabled(false)}
                  className={`flex min-h-[44px] cursor-pointer flex-col justify-between border p-3.5 text-start transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400/70 ${
                    !hintsEnabled
                      ? 'border-amber-500/65 bg-amber-500/12 text-[#f6ede0]'
                      : 'border-white/12 bg-white/[0.02] text-[#bdb5a8] hover:border-white/25 hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">
                      {menuCopy.preGameSetup.withoutHintsTitle}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`h-3.5 w-3.5 shrink-0 border ${
                        !hintsEnabled
                          ? 'border-amber-400 bg-amber-400 shadow-[inset_0_0_0_2px_#090b10]'
                          : 'border-white/30 bg-transparent'
                      }`}
                    />
                  </div>
                  <p className="mt-2 text-xs leading-5 text-[#9e9589]">
                    {menuCopy.preGameSetup.withoutHintsDesc}
                  </p>
                </button>
              </div>
            </div>

            <div className="mt-4 border-t border-white/10 pt-4 [@media(max-height:520px)]:mt-3 [@media(max-height:520px)]:pt-3">
              <label className="flex min-h-[44px] cursor-pointer items-start gap-3 border border-white/12 bg-white/[0.02] p-3.5 transition-colors hover:border-white/25 hover:bg-white/[0.04]">
                <input
                  type="checkbox"
                  checked={heartConditionMode}
                  onChange={(e) => setHeartConditionMode(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-amber-500"
                />
                <span className="flex flex-col">
                  <span className="text-xs font-semibold leading-5 text-[#ede7dc] sm:text-[13px]">
                    {menuCopy.preGameSetup.heartConditionLabel}
                  </span>
                  <span className="mt-1 text-[11px] leading-5 text-[#968e82]">
                    {menuCopy.preGameSetup.heartConditionDesc}
                  </span>
                </span>
              </label>
            </div>

            {savedCheckpoint && (
              <div className="mt-3.5 border border-amber-500/35 bg-amber-500/8 px-3.5 py-2.5 text-xs leading-5 text-[#e6c894]">
                <p>{menuCopy.preGameSetup.overwriteWarning}</p>
                {savedLabelText && (
                  <p className="mt-0.5 text-[11px] text-[#b49d74]">{savedLabelText}</p>
                )}
              </div>
            )}

            <div className="mt-5 flex items-center justify-end gap-3 [@media(max-height:520px)]:mt-3.5">
              <button
                type="button"
                onClick={() => setPreGameSetupOpen(false)}
                className="min-h-[40px] cursor-pointer whitespace-nowrap border border-white/15 bg-white/[0.03] px-4 py-2 text-xs font-medium text-[#bdb5a8] transition hover:border-white/30 hover:bg-white/[0.07] hover:text-[#f2ece2]"
              >
                {menuCopy.preGameSetup.cancel}
              </button>
              <button
                type="button"
                onClick={handleConfirmNewGame}
                className="min-h-[40px] cursor-pointer whitespace-nowrap border border-amber-500/60 bg-amber-500/20 px-5 py-2 text-xs font-semibold text-[#f7ebd4] transition hover:border-amber-400/85 hover:bg-amber-500/30"
              >
                {menuCopy.preGameSetup.confirm}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Minimal Centered Lobby Settings Overlay (framing the fireplace behind) */}
      {activeView === 'settings' && !isExiting && (
        <SettingsMenu
          mode="lobby"
          value={settings}
          onChange={handleSettingsChange}
          onBack={() => changeView('main')}
          resolvedGraphicsQuality={resolvedGraphicsQuality}
          graphicsApplyProgress={graphicsApplyProgress}
        />
      )}

      {/* Non-Occluding Side-Docked Sub-View Overlays (Controls & About) */}
      {(activeView === 'controls' || activeView === 'about') && !isExiting && (
        <aside
          style={{
            paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))',
            paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))',
            paddingLeft: 'max(1.25rem, env(safe-area-inset-left, 0px))',
            paddingRight: 'max(1.25rem, env(safe-area-inset-right, 0px))',
          }}
          className="pointer-events-none fixed inset-0 z-30 flex h-[100dvh] items-center justify-start px-5 py-6 sm:px-10 md:px-14 [@media(max-height:520px)]:py-2.5"
        >
          <div
            dir={isFa ? 'rtl' : 'ltr'}
            className="pointer-events-auto relative flex max-h-[90dvh] w-full max-w-[92vw] flex-col overflow-hidden border border-[#8fa9c2]/22 bg-[#080a0f]/92 p-6 shadow-[0_24px_60px_rgba(0,0,0,0.88)] sm:max-w-[420px] sm:p-7 [@media(max-height:520px)]:max-w-[460px] [@media(max-height:520px)]:p-4"
          >
            <div className="mb-5 flex shrink-0 items-center justify-between border-b border-white/10 pb-3.5 [@media(max-height:520px)]:mb-2.5 [@media(max-height:520px)]:pb-2">
              <h2 className="text-xl font-bold tracking-tight text-[#f0eae0] sm:text-2xl [@media(max-height:520px)]:text-lg">
                {activeView === 'controls' && menuCopy.controls}
                {activeView === 'about' && menuCopy.about}
              </h2>
              <button
                type="button"
                onClick={() => changeView('main')}
                className="flex cursor-pointer items-center gap-1.5 border border-[#8fa9c2]/30 bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-[#d4cdc0] transition hover:border-[#9ec0df]/65 hover:bg-white/[0.07] hover:text-[#f8f5ef] [@media(max-height:520px)]:px-2.5 [@media(max-height:520px)]:py-1"
              >
                <span>{menuCopy.back}</span>
                <span aria-hidden="true" className="text-sm leading-none">
                  {isFa ? '←' : '→'}
                </span>
              </button>
            </div>

            <div className="noir-scrollbar min-h-0 flex-1 overflow-y-auto">
              {activeView === 'controls' && (
                <KeybindRemapperList
                  language={settings.language}
                  variant="slate"
                />
              )}

              {activeView === 'about' && (
                <div className="space-y-4 text-sm leading-8 text-[#d4cdc0] [@media(max-height:520px)]:space-y-2.5 [@media(max-height:520px)]:text-[13px] [@media(max-height:520px)]:leading-6">
                  <p>{menuCopy.aboutParagraphs[0]}</p>
                  <p className="text-[13px] leading-7 text-[#a8a093] [@media(max-height:520px)]:text-xs [@media(max-height:520px)]:leading-6">
                    {menuCopy.aboutParagraphs[1]}
                  </p>
                  <p className="border-t border-white/10 pt-3 text-xs text-[#8d8578] [@media(max-height:520px)]:pt-2">
                    {menuCopy.aboutFooter}
                  </p>
                </div>
              )}
            </div>
          </div>
        </aside>
      )}

      {/* Autoplay Gate */}
      {showAudioGate && !audioUnlocked && !isExiting && (
        <button
          type="button"
          aria-label={menuCopy.clickToEnterTitle}
          onPointerUp={(e) => {
            if (e.pointerType !== 'mouse') {
              onUnlockAudio();
            }
          }}
          onClick={onUnlockAudio}
          style={{ touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent' }}
          className="fixed inset-0 z-40 flex h-[100dvh] w-full cursor-pointer touch-manipulation items-center justify-center border-0 bg-black/80 p-0 text-inherit"
        >
          <div
            dir={isFa ? 'rtl' : 'ltr'}
            className="mx-4 flex max-h-[88dvh] max-w-[92vw] flex-col items-center justify-center gap-2 overflow-y-auto border border-[#8fa9c2]/30 bg-[#090b0f]/95 px-8 py-7 text-center shadow-[0_0_50px_rgba(0,0,0,0.95)] sm:max-w-md [@media(max-height:520px)]:gap-1.5 [@media(max-height:520px)]:px-6 [@media(max-height:520px)]:py-4"
          >
            <div className="mx-auto mb-1 flex h-10 w-10 items-center justify-center rounded-full border border-[#8fa9c2]/35 text-[#9ec0df] [@media(max-height:520px)]:mb-0.5 [@media(max-height:520px)]:h-8 [@media(max-height:520px)]:w-8">
              <EyeSymbol className="h-5 w-5" />
            </div>
            <p className="text-base leading-normal font-medium text-[#eae4d8] [@media(max-height:500px)]:text-sm">
              {menuCopy.clickToEnterTitle}
            </p>
            <p dir="ltr" className="text-xs leading-relaxed tracking-[0.22em] text-[#8d8578] uppercase [@media(max-height:500px)]:text-[10px]">
              {menuCopy.clickToEnterSub}
            </p>
          </div>
        </button>
      )}

      <DeveloperNotesModal
        isOpen={developerNotesOpen && !isExiting}
        language={settings.language}
        onClose={() => setDeveloperNotesOpen(false)}
      />
    </div>
  );
};


const EyeSymbol: React.FC<{ className?: string; style?: React.CSSProperties }> = ({
  className,
  style,
}) => (
  <svg
    viewBox="0 0 64 36"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    className={className}
    style={style}
  >
    <path d="M3 18C12 6 22 2 32 2C42 2 52 6 61 18C52 30 42 34 32 34C22 34 12 30 3 18Z" />
    <circle cx="32" cy="18" r="7.5" />
    <circle cx="32" cy="18" r="2.5" fill="currentColor" />
  </svg>
);

export default MainMenu;