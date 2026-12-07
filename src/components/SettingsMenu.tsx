import React, { useEffect, useState } from 'react';
import { Lightbulb } from 'lucide-react';
import { KeybindRemapperList } from './KeybindRemapperList';
import { formatKeyCodeLabel, resetKeybinds, useKeybinds } from '../game/core/keybinds';
import { COPY } from '../game/localization';
import type {
  ActiveHintStatus,
  GraphicsApplyProgress,
  GraphicsQuality,
  ResolvedGraphicsQuality,
  ShadowQuality,
} from '../game/types';

export type LanguageCode = 'fa' | 'en';
export type SettingsMode = 'lobby' | 'pause';
export type { GraphicsQuality, ShadowQuality };

export interface SettingsState {
  language: LanguageCode;
  graphicsQuality: GraphicsQuality;
  shadows: ShadowQuality;
  brightness: number; // 0.6 .. 1.6
  muteAll: boolean;
  masterVolume: number; // 0 .. 100
  musicVolume: number; // 0 .. 100
  sfxVolume: number; // 0 .. 100
  cameraSensitivity: number; // 0.2 .. 2.5
  reduceAnxietyShake: boolean;
  headBobbing: boolean;
  sdhSubtitles: boolean;
  englishSubtitles: boolean;
}

export interface SettingsMenuProps {
  mode: SettingsMode;
  value: SettingsState;
  onChange: (next: SettingsState) => void;
  onBack: () => void;
  onReset?: () => void;
  onQuitToMainMenu?: () => void;
  activeHintStatus?: ActiveHintStatus;
  hintShortcutLabel?: string;
  onRequestHint?: () => void;
  currentObjective?: string;
  resolvedGraphicsQuality?: ResolvedGraphicsQuality;
  graphicsApplyProgress?: GraphicsApplyProgress | null;
}

export const DEFAULT_SETTINGS_STATE: SettingsState = {
  language: 'fa',
  graphicsQuality: 'auto',
  shadows: 'soft',
  brightness: 1.0,
  muteAll: false,
  masterVolume: 85,
  musicVolume: 75,
  sfxVolume: 90,
  cameraSensitivity: 1.0,
  reduceAnxietyShake: false,
  headBobbing: true,
  sdhSubtitles: false,
  englishSubtitles: false,
};

type TabId = 'graphics' | 'audio' | 'controls' | 'accessibility';

const QUALITY_OPTS: GraphicsQuality[] = ['auto', 'potato', 'low', 'medium_low', 'medium', 'high'];
const SHADOW_OPTS: ShadowQuality[] = ['off', 'soft'];

export const SettingsMenu: React.FC<SettingsMenuProps> = ({
  mode,
  value,
  onChange,
  onBack,
  onReset,
  onQuitToMainMenu,
  activeHintStatus,
  hintShortcutLabel,
  onRequestHint,
  currentObjective,
  resolvedGraphicsQuality,
  graphicsApplyProgress,
}) => {
  const [activeTab, setActiveTab] = useState<TabId>('graphics');
  const keybinds = useKeybinds();

  // ESC shortcut for Back / Resume
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.repeat) {
        e.preventDefault();
        onBack();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);

  const isFa = value.language === 'fa';
  const t = (fa: string, en: string) => (isFa ? fa : en);
  const graphicsCopy = COPY[value.language].graphics;
  const hintsCopy = COPY[value.language].hints;
  const isApplyingGraphics = Boolean(graphicsApplyProgress?.active);
  const toDisplayDigits = (n: number) =>
    isFa ? String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)] ?? d) : String(n);
  const hasActivePuzzle = Boolean(activeHintStatus?.puzzleId);
  const resolvedHintShortcutLabel =
    hintShortcutLabel ?? formatKeyCodeLabel(keybinds.requestHint, value.language);
  const hintButtonLabel = !hasActivePuzzle
    ? hintsCopy.pauseButtonNoneLabel
    : activeHintStatus?.canAdvance
      ? `${hintsCopy.pauseButtonLabel} (${toDisplayDigits(activeHintStatus.currentLevel)}/${toDisplayDigits(activeHintStatus.maxLevel)})`
      : `${hintsCopy.pauseButtonMaxLabel} (${toDisplayDigits(activeHintStatus?.currentLevel ?? 0)}/${toDisplayDigits(activeHintStatus?.maxLevel ?? 0)})`;

  const patch = (partial: Partial<SettingsState>) =>
    onChange({ ...value, ...partial });

  const cycle = <T,>(list: T[], cur: T, dir: -1 | 1): T => {
    const idx = list.indexOf(cur);
    const safeIdx = idx >= 0 ? idx : 0;
    return list[(safeIdx + dir + list.length) % list.length];
  };

  const tabs: Array<{ id: TabId; label: string }> = [
    { id: 'graphics', label: t('گرافیک', 'Graphics') },
    { id: 'audio', label: t('صدا', 'Audio') },
    { id: 'controls', label: t('کنترل‌ها', 'Controls') },
    { id: 'accessibility', label: t('دسترسی‌پذیری', 'Accessibility') },
  ];

  const qualityLabel: Record<GraphicsQuality, string> = graphicsCopy.tiers;
  const qualityDisplay =
    value.graphicsQuality === 'auto' && resolvedGraphicsQuality
      ? `${qualityLabel.auto} (${graphicsCopy.resolvedTiers[resolvedGraphicsQuality]})`
      : qualityLabel[value.graphicsQuality] ?? qualityLabel.auto;
  const shadowLabel: Record<ShadowQuality, string> = {
    off: t('خاموش', 'Off'),
    soft: t('نرم', 'Soft'),
  };

  const handleReset = () => {
    resetKeybinds();
    onChange({ ...DEFAULT_SETTINGS_STATE, language: value.language });
    onReset?.();
  };

  return (
    <div
      dir={isFa ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-40 flex h-[100dvh] items-center justify-center overflow-y-auto p-6 sm:p-10 select-none text-[#dfd8cc] [@media(max-height:520px)]:p-2.5"
      style={{
        fontFamily: isFa
          ? "'Vazirmatn', 'IRANSans', 'Segoe UI', Tahoma, sans-serif"
          : "'Plus Jakarta Sans', 'Segoe UI', sans-serif",
        background:
          'radial-gradient(circle at 50% 45%, rgba(8,8,10,0.62) 0%, rgba(4,4,6,0.88) 72%, rgba(2,2,3,0.95) 100%)',
        paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))',
        paddingLeft: 'max(1rem, env(safe-area-inset-left, 0px))',
        paddingRight: 'max(1rem, env(safe-area-inset-right, 0px))',
      }}
    >
      <style>{`
        .horror-tick-range {
          -webkit-appearance: none;
          appearance: none;
          height: 2px;
          background: rgba(205, 194, 176, 0.35);
          outline: none;
        }
        .horror-tick-range::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 4px;
          height: 15px;
          background: #dfd8cc;
          border-radius: 1px;
          box-shadow: 0 0 8px rgba(226, 178, 102, 0.55);
          cursor: pointer;
          transition: background 0.15s ease, transform 0.15s ease;
        }
        .horror-tick-range::-webkit-slider-thumb:hover {
          background: #e5b363;
          transform: scaleY(1.15);
        }
        .horror-tick-range::-moz-range-thumb {
          width: 4px;
          height: 15px;
          border: none;
          border-radius: 1px;
          background: #dfd8cc;
          cursor: pointer;
        }
      `}</style>

      {/* Compact Centered Container — Zero Boxy Borders */}
      <div className="my-auto max-h-[90dvh] w-full max-w-[92vw] overflow-y-auto px-2 sm:max-w-3xl sm:px-6 [@media(max-height:520px)]:py-1">
        {mode === 'pause' && currentObjective && (
          <p className="mb-2.5 truncate text-center text-xs tracking-wide text-[#BDB4A6]/80 sm:text-[13px] [@media(max-height:520px)]:mb-1 [@media(max-height:520px)]:text-[11px]">
            {currentObjective}
          </p>
        )}
        {/* Softly Glowing Minimal Title */}
        <h1 className="mb-8 text-center text-2xl font-semibold tracking-wide text-[#efe9df] drop-shadow-[0_0_18px_rgba(235,220,200,0.45)] sm:text-3xl [@media(max-height:520px)]:mb-2.5 [@media(max-height:520px)]:text-xl">
          {t('تنظیمات', 'Settings')}
        </h1>

        {/* Main Two-Column Grid with Vertical Amber Divider */}
        <div className="grid grid-cols-[130px_1px_1fr] gap-x-6 sm:grid-cols-[155px_1px_1fr] sm:gap-x-8 [@media(max-height:520px)]:grid-cols-[120px_1px_1fr] [@media(max-height:520px)]:gap-x-4">
          {/* ROW 1 (ABOVE TABS): ALWAYS BILINGUAL LANGUAGE LABEL + INLINE SELECTOR */}
          <div className="flex items-center pb-5 text-xs font-medium text-[#d4ccc0] sm:text-sm [@media(max-height:520px)]:pb-2.5">
            زبان / Language
          </div>
          <div className="w-px bg-gradient-to-b from-amber-400/60 via-amber-500/45 to-amber-500/35" />
          <div className="flex items-center justify-end pb-5 [@media(max-height:520px)]:pb-2.5">
            <ArrowSelector
              value={isFa ? 'فارسی' : 'English'}
              highlight
              onPrev={() => patch({ language: isFa ? 'en' : 'fa' })}
              onNext={() => patch({ language: isFa ? 'en' : 'fa' })}
            />
          </div>

          {/* ROW 2: SIDE CATEGORY TABS | VERTICAL AMBER DIVIDER | ACTIVE SETTINGS PANEL */}
          <nav className="flex flex-col gap-3.5 pt-1 [@media(max-height:520px)]:gap-2">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`cursor-pointer text-start text-sm font-medium transition-all duration-200 sm:text-[15px] [@media(max-height:520px)]:text-[13px] ${
                    active
                      ? 'text-[#e3ae5c] drop-shadow-[0_0_12px_rgba(227,174,92,0.5)]'
                      : 'text-[#bfb7aa] hover:text-[#f0ebe2]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Subtle Vertical Gold / Amber Divider */}
          <div className="w-px bg-gradient-to-b from-amber-500/45 via-amber-400/55 to-amber-500/10" />

          {/* Active Settings Content */}
          <div className="min-h-[215px] space-y-4 pt-1 text-xs sm:text-[13px] [@media(max-height:520px)]:min-h-[145px] [@media(max-height:520px)]:space-y-2.5">
            {activeTab === 'graphics' && (
              <>
                <SettingRow label={t('کیفیت گرافیک', 'Graphics Quality')}>
                  <ArrowSelector
                    value={qualityDisplay}
                    highlight={value.graphicsQuality === 'auto'}
                    disabled={isApplyingGraphics}
                    onPrev={() =>
                      patch({ graphicsQuality: cycle(QUALITY_OPTS, value.graphicsQuality, -1) })
                    }
                    onNext={() =>
                      patch({ graphicsQuality: cycle(QUALITY_OPTS, value.graphicsQuality, 1) })
                    }
                  />
                </SettingRow>

                <SettingRow label={t('سایه‌ها', 'Shadows')}>
                  <ArrowSelector
                    value={shadowLabel[value.shadows]}
                    disabled={isApplyingGraphics}
                    onPrev={() => patch({ shadows: cycle(SHADOW_OPTS, value.shadows, -1) })}
                    onNext={() => patch({ shadows: cycle(SHADOW_OPTS, value.shadows, 1) })}
                  />
                </SettingRow>

                <SliderRow
                  label={t('روشنایی', 'Brightness')}
                  valueText={`${value.brightness.toFixed(2)}x`}
                  min={0.6}
                  max={1.6}
                  step={0.05}
                  value={value.brightness}
                  onChange={(v) => patch({ brightness: v })}
                />
              </>
            )}

            {activeTab === 'audio' && (
              <>
                <ToggleRow
                  label={t('قطع کامل صدا', 'Mute All Audio')}
                  checked={value.muteAll}
                  onChange={(checked) => patch({ muteAll: checked })}
                />

                <div className={`space-y-4 transition-opacity [@media(max-height:520px)]:space-y-2.5 ${value.muteAll ? 'opacity-40' : 'opacity-100'}`}>
                  <SliderRow
                    label={t('صدای اصلی', 'Master Volume')}
                    valueText={`${value.masterVolume}%`}
                    min={0}
                    max={100}
                    step={1}
                    value={value.masterVolume}
                    onChange={(v) => patch({ masterVolume: v })}
                  />
                  <SliderRow
                    label={t('صدای موسیقی', 'Music Volume')}
                    valueText={`${value.musicVolume}%`}
                    min={0}
                    max={100}
                    step={1}
                    value={value.musicVolume}
                    onChange={(v) => patch({ musicVolume: v })}
                  />
                  <SliderRow
                    label={t('صدای افکت‌ها و دیالوگ', 'SFX & Voice')}
                    valueText={`${value.sfxVolume}%`}
                    min={0}
                    max={100}
                    step={1}
                    value={value.sfxVolume}
                    onChange={(v) => patch({ sfxVolume: v })}
                  />
                </div>
              </>
            )}

            {activeTab === 'controls' && (
              <>
                <SliderRow
                  label={t('حساسیت دوربین', 'Camera Sensitivity')}
                  valueText={value.cameraSensitivity.toFixed(1)}
                  min={0.2}
                  max={2.5}
                  step={0.1}
                  value={value.cameraSensitivity}
                  onChange={(v) => patch({ cameraSensitivity: v })}
                />

                <div className="pt-2 [@media(max-height:520px)]:pt-1">
                  <KeybindRemapperList
                    language={value.language}
                    variant="amber"
                    compact
                  />
                </div>
              </>
            )}

            {activeTab === 'accessibility' && (
              <>
                <ToggleRow
                  label={t('کاهش لرزش دوربین هنگام اضطراب', 'Reduce Anxiety Camera Shake')}
                  checked={value.reduceAnxietyShake}
                  onChange={(checked) => patch({ reduceAnxietyShake: checked })}
                />
                <ToggleRow
                  label={t('تکان ملایم سر هنگام راه رفتن', 'Head Bobbing While Walking')}
                  checked={value.headBobbing}
                  onChange={(checked) => patch({ headBobbing: checked })}
                />
                <ToggleRow
                  label={t('زیرنویس ناشنوایان', 'SDH Subtitles')}
                  checked={value.sdhSubtitles}
                  onChange={(checked) => patch({ sdhSubtitles: checked })}
                />
                <ToggleRow
                  label={t('زیرنویس انگلیسی', 'English Subtitles')}
                  checked={value.englishSubtitles}
                  onChange={(checked) => patch({ englishSubtitles: checked })}
                />
              </>
            )}
          </div>
        </div>

        {/* Bottom Ghost Action Row */}
        <div className="mt-9 flex flex-wrap items-center justify-center gap-3 [@media(max-height:520px)]:mt-3.5">
          <button
            type="button"
            onClick={onBack}
            className="min-w-[116px] cursor-pointer whitespace-nowrap border border-[#c8bfae]/35 bg-black/25 px-5 py-1.5 text-xs font-medium text-[#e6dfd4] transition hover:border-[#e3ae5c]/80 hover:bg-amber-500/10 hover:text-[#f6e0b8] [@media(max-height:520px)]:py-1"
          >
            {mode === 'pause' ? t('ادامه بازی', 'Resume') : t('بازگشت', 'Back')}
          </button>
          {mode === 'pause' && onRequestHint && (
            <button
              type="button"
              disabled={!hasActivePuzzle}
              onClick={onRequestHint}
              className={`inline-flex min-w-[152px] items-center justify-center gap-2 whitespace-nowrap border px-5 py-1.5 text-xs font-semibold transition [@media(max-height:520px)]:py-1 ${
                hasActivePuzzle
                  ? 'cursor-pointer border-[#e3ae5c]/70 bg-amber-500/12 text-[#f4d398] hover:border-[#f0c57b] hover:bg-amber-500/22 hover:text-[#fff1d4]'
                  : 'cursor-not-allowed border-[#c8bfae]/15 bg-black/20 text-[#7d766b]'
              }`}
            >
              <Lightbulb className="h-3.5 w-3.5 shrink-0" />
              <span>{hintButtonLabel}</span>
              <span
                dir="ltr"
                className={`border px-1.5 py-0.5 font-mono text-[10px] leading-none ${
                  hasActivePuzzle
                    ? 'border-[#e3ae5c]/45 bg-black/45 text-[#e3ae5c]'
                    : 'border-[#c8bfae]/15 bg-black/30 text-[#7d766b]'
                }`}
              >
                [{resolvedHintShortcutLabel}]
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={handleReset}
            className="min-w-[116px] cursor-pointer whitespace-nowrap border border-[#c8bfae]/25 bg-black/20 px-5 py-1.5 text-xs font-medium text-[#bfb7aa] transition hover:border-[#c8bfae]/60 hover:bg-white/5 hover:text-[#f0ebe2] [@media(max-height:520px)]:py-1"
          >
            {t('بازنشانی', 'Reset Defaults')}
          </button>
          {mode === 'pause' && onQuitToMainMenu && (
            <button
              type="button"
              onClick={onQuitToMainMenu}
              className="min-w-[136px] cursor-pointer whitespace-nowrap border border-red-400/30 bg-black/25 px-5 py-1.5 text-xs font-medium text-[#d8b4b0] transition hover:border-red-400/75 hover:bg-red-950/40 hover:text-[#fae2df] [@media(max-height:520px)]:py-1"
            >
              {t('خروج به منوی اصلی', 'Quit to Main Menu')}
            </button>
          )}
        </div>
      </div>

      {/* Non-Blocking Async Graphics Apply Progress Overlay */}
      {graphicsApplyProgress?.active && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#030407]/82 px-6"
        >
          <div className="w-full max-w-sm border border-amber-400/30 bg-[#090B10]/95 px-6 py-5 shadow-[0_24px_64px_rgba(0,0,0,0.92)]">
            <div className="flex items-center justify-between gap-4 text-xs font-medium text-[#EFE9DF]">
              <span>{graphicsCopy.applyingTitle}</span>
              <span dir="ltr" className="font-mono text-xs tabular-nums text-[#E3AE5C]">
                {Math.round(graphicsApplyProgress.percent)}%
              </span>
            </div>

            <div className="mt-3 h-1.5 w-full overflow-hidden bg-white/10">
              <div
                className="h-full bg-[#E3AE5C] transition-[width] duration-150 ease-out"
                style={{
                  width: `${Math.min(100, Math.max(0, graphicsApplyProgress.percent))}%`,
                }}
              />
            </div>

            <p className="mt-2.5 text-[11px] text-[#B7AFA2]">
              {graphicsCopy.stages[graphicsApplyProgress.stage]}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

/* ==================== COMPACT MINIMALIST CONTROLS ==================== */

const SettingRow: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <div className="flex items-center justify-between gap-4 py-0.5">
    <span className="text-[#d6cfc4]">{label}</span>
    {children}
  </div>
);

const ArrowSelector: React.FC<{
  value: string;
  highlight?: boolean;
  disabled?: boolean;
  onPrev: () => void;
  onNext: () => void;
}> = ({ value, highlight, disabled, onPrev, onNext }) => (
  <div className="flex min-w-[148px] items-center justify-between gap-3">
    <button
      type="button"
      disabled={disabled}
      onClick={onPrev}
      aria-label="Previous"
      className="cursor-pointer px-1.5 text-sm text-[#9c9487] transition hover:text-[#e3ae5c] disabled:cursor-not-allowed disabled:opacity-40"
    >
      ‹
    </button>
    <span
      className={`text-center font-medium whitespace-nowrap ${
        highlight ? 'text-[#e3ae5c]' : 'text-[#eae4da]'
      }`}
    >
      {value}
    </span>
    <button
      type="button"
      disabled={disabled}
      onClick={onNext}
      aria-label="Next"
      className="cursor-pointer px-1.5 text-sm text-[#9c9487] transition hover:text-[#e3ae5c] disabled:cursor-not-allowed disabled:opacity-40"
    >
      ›
    </button>
  </div>
);

const SliderRow: React.FC<{
  label: string;
  valueText: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
}> = ({ label, valueText, min, max, step, value, onChange }) => (
  <div className="flex items-center justify-between gap-4 py-0.5">
    <span className="text-[#d6cfc4]">{label}</span>
    <div className="flex items-center gap-3">
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="horror-tick-range w-28 sm:w-36"
      />
      <span
        dir="ltr"
        className="w-10 text-right font-mono text-[11px] tabular-nums text-[#b8b0a3]"
      >
        {valueText}
      </span>
    </div>
  </div>
);

const ToggleRow: React.FC<{
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}> = ({ label, checked, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="flex w-full cursor-pointer items-center justify-between gap-4 py-0.5 text-start transition hover:text-[#f4efe7]"
  >
    <span className="text-[#d6cfc4]">{label}</span>
    <span
      className={`flex h-4 w-4 shrink-0 items-center justify-center border text-[11px] transition ${
        checked
          ? 'border-[#e3ae5c] bg-[#e3ae5c]/15 text-[#e3ae5c]'
          : 'border-[#c8bfae]/45 bg-black/30 text-transparent'
      }`}
    >
      ✓
    </span>
  </button>
);

/* ==================== INTERACTIVE PLAYGROUND PREVIEW ==================== */

export const SettingsMenuPreview: React.FC = () => {
  const [mode, setMode] = useState<SettingsMode>('lobby');
  const [settings, setSettings] = useState<SettingsState>(DEFAULT_SETTINGS_STATE);
  const [open, setOpen] = useState<boolean>(true);

  return (
    <div
      className="relative h-screen w-screen overflow-hidden bg-[#06070a]"
      style={{ filter: `brightness(${settings.brightness})` }}
    >
      {/* Subtle Atmospheric Room / Lantern Background Glow (stays visible around compact menu) */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 75% 78%, rgba(214, 128, 52, 0.28) 0%, transparent 38%), radial-gradient(circle at 22% 35%, rgba(44, 68, 112, 0.22) 0%, transparent 45%)',
        }}
      />

      {/* Playground Mode Switcher Pill (Top-Left) */}
      <div className="fixed top-4 left-4 z-50 flex items-center gap-2 rounded-full border border-white/15 bg-black/70 px-3 py-1.5 text-xs text-[#d8d0c4] backdrop-blur-md">
        <span className="text-[11px] text-[#8f877b]">Mode:</span>
        <button
          type="button"
          onClick={() => { setMode('lobby'); setOpen(true); }}
          className={`rounded-full px-2.5 py-0.5 transition ${
            mode === 'lobby' ? 'bg-amber-500/25 text-[#e3ae5c]' : 'hover:text-white'
          }`}
        >
          lobby
        </button>
        <button
          type="button"
          onClick={() => { setMode('pause'); setOpen(true); }}
          className={`rounded-full px-2.5 py-0.5 transition ${
            mode === 'pause' ? 'bg-amber-500/25 text-[#e3ae5c]' : 'hover:text-white'
          }`}
        >
          pause
        </button>
      </div>

      {open ? (
        <SettingsMenu
          mode={mode}
          value={settings}
          onChange={setSettings}
          onBack={() => setOpen(false)}
        />
      ) : (
        <div className="flex h-full items-center justify-center">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="border border-amber-400/40 bg-black/60 px-5 py-2 text-sm text-[#e3ae5c] hover:bg-amber-500/15"
          >
            {settings.language === 'fa' ? 'باز کردن تنظیمات' : 'Open Settings'}
          </button>
        </div>
      )}
    </div>
  );
};

export default SettingsMenuPreview;