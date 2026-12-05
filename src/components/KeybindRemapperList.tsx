import React, { useEffect, useRef, useState } from 'react';
import {
  formatKeyCodeLabel,
  KEYBIND_ORDER,
  rebindKey,
  resetKeybinds,
  useKeybinds,
  type KeybindAction,
} from '../game/core/keybinds';
import type { Language } from '../game/types';

interface KeybindRemapperListProps {
  language: Language;
  variant?: 'amber' | 'slate';
  compact?: boolean;
}

const DISALLOWED_CODES = new Set([
  'Unidentified',
  'MetaLeft',
  'MetaRight',
  'OSLeft',
  'OSRight',
  'ContextMenu',
  'CapsLock',
  'NumLock',
  'ScrollLock',
]);

export const KeybindRemapperList: React.FC<KeybindRemapperListProps> = ({
  language,
  variant = 'amber',
  compact = false,
}) => {
  const keybinds = useKeybinds();
  const [listeningAction, setListeningAction] = useState<KeybindAction | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const isFa = language === 'fa';
  const t = (fa: string, en: string) => (isFa ? fa : en);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const showTemporaryNotice = (msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
      noticeTimerRef.current = null;
    }, 2600);
  };

  useEffect(() => {
    if (!listeningAction) return;

    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();

      if (e.code === 'Escape') {
        setListeningAction(null);
        return;
      }
      if (!e.code || DISALLOWED_CODES.has(e.code)) {
        showTemporaryNotice(
          t('این کلید قابل انتخاب نیست', 'That key cannot be bound'),
        );
        return;
      }

      const { swappedWith } = rebindKey(keybinds, listeningAction, e.code);
      setListeningAction(null);
      if (swappedWith) {
        const swappedMeta = KEYBIND_ORDER.find((m) => m.action === swappedWith);
        const swappedLabel = swappedMeta
          ? t(swappedMeta.fa, swappedMeta.en)
          : swappedWith;
        showTemporaryNotice(
          t(
            `کلید با «${swappedLabel}» جابه‌جا شد`,
            `Swapped key with "${swappedLabel}"`,
          ),
        );
      } else {
        setNotice(null);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [keybinds, listeningAction, isFa]);

  const handleReset = () => {
    setListeningAction(null);
    resetKeybinds();
    showTemporaryNotice(t('کلیدها به پیش‌فرض بازگشتند', 'Keybinds reset to defaults'));
  };

  const isAmber = variant === 'amber';

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className="w-full">
      <div className="mb-2.5 flex items-center justify-between gap-2 [@media(max-height:520px)]:mb-1.5">
        <p className="text-[11px] tracking-wide text-[#9f978b]">
          {t(
            'برای تغییر کلید، روی آن کلیک کنید',
            'Click any key badge to rebind',
          )}
        </p>
        <button
          type="button"
          onClick={handleReset}
          className={`cursor-pointer whitespace-nowrap border px-2.5 py-1 text-[11px] font-medium transition ${
            isAmber
              ? 'border-amber-400/30 bg-black/35 text-[#d7cbb8] hover:border-amber-400/75 hover:bg-amber-500/12 hover:text-[#f5deb5]'
              : 'border-[#8fa9c2]/30 bg-white/[0.03] text-[#c9d2dd] hover:border-[#9ec0df]/70 hover:bg-white/[0.08] hover:text-white'
          }`}
        >
          {t('بازنشانی به پیش‌فرض', 'Reset to Defaults')}
        </button>
      </div>

      {notice && (
        <div
          className={`mb-2 border px-2.5 py-1 text-[11px] ${
            isAmber
              ? 'border-amber-400/35 bg-amber-500/10 text-[#f3cf8d]'
              : 'border-[#8fa9c2]/40 bg-[#152130]/70 text-[#b9d4ee]'
          }`}
        >
          {notice}
        </div>
      )}

      <div
        className={
          compact
            ? 'grid grid-cols-1 gap-1.5 sm:grid-cols-2 [@media(max-height:520px)]:grid-cols-2'
            : 'divide-y divide-white/10 border border-white/10 bg-[#050608]/80'
        }
      >
        {KEYBIND_ORDER.map((meta) => {
          const isListening = listeningAction === meta.action;
          const label = t(meta.fa, meta.en);
          const sublabel = isFa ? meta.en : meta.fa;
          const keyText = isListening
            ? t('یک کلید فشار دهید...', 'Press any key...')
            : formatKeyCodeLabel(keybinds[meta.action], language);

          if (compact) {
            return (
              <div
                key={meta.action}
                className="flex items-center justify-between gap-2 border-b border-white/10 pb-1.5 [@media(max-height:520px)]:pb-1"
              >
                <span className="truncate text-xs text-[#d3cbc0]">{label}</span>
                <button
                  type="button"
                  onClick={() =>
                    setListeningAction(isListening ? null : meta.action)
                  }
                  dir={isListening ? (isFa ? 'rtl' : 'ltr') : 'ltr'}
                  className={`shrink-0 cursor-pointer whitespace-nowrap rounded border px-2 py-0.5 font-mono text-[11px] transition ${
                    isListening
                      ? 'animate-pulse border-amber-300 bg-amber-500/25 text-[#ffe3ad]'
                      : 'border-amber-400/35 bg-black/50 text-[#e3ae5c] hover:border-amber-300 hover:bg-amber-500/15'
                  }`}
                >
                  {keyText}
                </button>
              </div>
            );
          }

          return (
            <div
              key={meta.action}
              className="flex items-center justify-between gap-3 px-3.5 py-2 [@media(max-height:520px)]:px-3 [@media(max-height:520px)]:py-1.5"
            >
              <div className="min-w-0">
                <p className="truncate text-[13px] text-[#e5dfd3] [@media(max-height:520px)]:text-xs">
                  {label}
                </p>
                <p
                  dir={isFa ? 'ltr' : 'rtl'}
                  className={`truncate text-[11px] text-[#7c766b] [@media(max-height:520px)]:text-[10px] ${
                    isFa ? 'text-right' : 'text-left'
                  }`}
                >
                  {sublabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setListeningAction(isListening ? null : meta.action)
                }
                dir={isListening ? (isFa ? 'rtl' : 'ltr') : 'ltr'}
                className={`shrink-0 cursor-pointer whitespace-nowrap border px-2.5 py-1 font-mono text-[11px] transition ${
                  isListening
                    ? 'animate-pulse border-[#e3ae5c] bg-amber-500/20 text-[#ffe2ac]'
                    : isAmber
                      ? 'border-amber-400/35 bg-[#121318] text-[#e3ae5c] hover:border-amber-300 hover:bg-amber-500/15'
                      : 'border-[#8fa9c2]/35 bg-[#121318] text-[#9ec0df] hover:border-[#9ec0df]/80 hover:bg-[#1a2230] hover:text-white'
                }`}
              >
                {keyText}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
