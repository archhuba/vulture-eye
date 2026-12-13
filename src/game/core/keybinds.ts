import { useEffect, useState } from 'react';
import type { Language } from '../types';

export type KeybindAction =
  | 'moveForward'
  | 'moveBackward'
  | 'moveLeft'
  | 'moveRight'
  | 'interact'
  | 'inventory'
  | 'lantern'
  | 'crouch'
  | 'sprint'
  | 'focusZoom'
  | 'requestHint'
  | 'pause';

export type KeybindsMap = Record<KeybindAction, string>;

export const KEYBINDS_STORAGE_KEY = 'cheshm_keybinds_v1';
export const KEYBINDS_CHANGED_EVENT = 'cheshm:keybindsChanged';

export const DEFAULT_KEYBINDS: KeybindsMap = {
  moveForward: 'KeyW',
  moveBackward: 'KeyS',
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  interact: 'KeyE',
  inventory: 'Tab',
  lantern: 'KeyF',
  crouch: 'KeyC',
  sprint: 'ShiftLeft',
  focusZoom: 'KeyV',
  requestHint: 'KeyH',
  pause: 'Escape',
};

export interface KeybindMeta {
  action: KeybindAction;
  fa: string;
  en: string;
}

export const KEYBIND_ORDER: ReadonlyArray<KeybindMeta> = [
  { action: 'moveForward', fa: 'حرکت به جلو', en: 'Move Forward' },
  { action: 'moveBackward', fa: 'حرکت به عقب', en: 'Move Back' },
  { action: 'moveLeft', fa: 'حرکت به چپ', en: 'Move Left' },
  { action: 'moveRight', fa: 'حرکت به راست', en: 'Move Right' },
  { action: 'interact', fa: 'تعامل و بررسی', en: 'Interact' },
  { action: 'inventory', fa: 'کیف وسایل / دفترچه', en: 'Inventory / Notes' },
  { action: 'lantern', fa: 'فانوس / چراغ‌قوه', en: 'Lantern / Flashlight' },
  { action: 'crouch', fa: 'نشستن و خزیدن', en: 'Crouch' },
  { action: 'sprint', fa: 'دویدن', en: 'Sprint' },
  { action: 'focusZoom', fa: 'بزرگ‌نمایی دید (یا کلیک راست)', en: 'Focus Zoom (or Right-Click)' },
  { action: 'requestHint', fa: 'راهنمایی', en: 'Hint' },
  { action: 'pause', fa: 'توقف بازی', en: 'Pause' },
];

const ALL_ACTIONS: KeybindAction[] = KEYBIND_ORDER.map((m) => m.action);

export function loadKeybinds(): KeybindsMap {
  try {
    const raw = window.localStorage.getItem(KEYBINDS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_KEYBINDS };
    const parsed = JSON.parse(raw) as Partial<Record<KeybindAction, unknown>> | null;
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_KEYBINDS };

    const next: KeybindsMap = { ...DEFAULT_KEYBINDS };
    const usedCodes = new Set<string>();

    for (const action of ALL_ACTIONS) {
      const val = parsed[action];
      if (typeof val === 'string' && val.length > 0 && !usedCodes.has(val)) {
        next[action] = val;
        usedCodes.add(val);
      }
    }
    return next;
  } catch {
    return { ...DEFAULT_KEYBINDS };
  }
}

export function saveKeybinds(next: KeybindsMap): void {
  try {
    window.localStorage.setItem(KEYBINDS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota / private browsing errors
  }
  window.dispatchEvent(new CustomEvent<KeybindsMap>(KEYBINDS_CHANGED_EVENT, { detail: next }));
}

export function resetKeybinds(): KeybindsMap {
  const next = { ...DEFAULT_KEYBINDS };
  saveKeybinds(next);
  return next;
}

export function rebindKey(
  current: KeybindsMap,
  action: KeybindAction,
  newCode: string,
): { next: KeybindsMap; swappedWith: KeybindAction | null } {
  const prevCode = current[action];
  if (prevCode === newCode) {
    return { next: current, swappedWith: null };
  }

  const next: KeybindsMap = { ...current };
  let swappedWith: KeybindAction | null = null;

  for (const other of ALL_ACTIONS) {
    if (other !== action && next[other] === newCode) {
      next[other] = prevCode;
      swappedWith = other;
      break;
    }
  }

  next[action] = newCode;
  saveKeybinds(next);
  return { next, swappedWith };
}

function isCodeBoundToAnyAction(keybinds: KeybindsMap, code: string): boolean {
  for (const action of ALL_ACTIONS) {
    if (keybinds[action] === code) return true;
  }
  return false;
}

export function matchesActionCode(
  code: string,
  keybinds: KeybindsMap,
  action: KeybindAction,
): boolean {
  if (keybinds[action] === code) return true;

  // Non-conflicting default secondary keys so standard ergonomics work unless rebound away
  if (
    action === 'moveForward' &&
    keybinds.moveForward === DEFAULT_KEYBINDS.moveForward &&
    code === 'ArrowUp' &&
    !isCodeBoundToAnyAction(keybinds, 'ArrowUp')
  ) {
    return true;
  }
  if (
    action === 'moveBackward' &&
    keybinds.moveBackward === DEFAULT_KEYBINDS.moveBackward &&
    code === 'ArrowDown' &&
    !isCodeBoundToAnyAction(keybinds, 'ArrowDown')
  ) {
    return true;
  }
  if (
    action === 'moveLeft' &&
    keybinds.moveLeft === DEFAULT_KEYBINDS.moveLeft &&
    code === 'ArrowLeft' &&
    !isCodeBoundToAnyAction(keybinds, 'ArrowLeft')
  ) {
    return true;
  }
  if (
    action === 'moveRight' &&
    keybinds.moveRight === DEFAULT_KEYBINDS.moveRight &&
    code === 'ArrowRight' &&
    !isCodeBoundToAnyAction(keybinds, 'ArrowRight')
  ) {
    return true;
  }
  if (
    action === 'sprint' &&
    keybinds.sprint === DEFAULT_KEYBINDS.sprint &&
    code === 'ShiftRight' &&
    !isCodeBoundToAnyAction(keybinds, 'ShiftRight')
  ) {
    return true;
  }
  if (
    action === 'crouch' &&
    keybinds.crouch === DEFAULT_KEYBINDS.crouch &&
    (code === 'ControlLeft' || code === 'ControlRight') &&
    !isCodeBoundToAnyAction(keybinds, code)
  ) {
    return true;
  }
  if (
    action === 'inventory' &&
    keybinds.inventory === DEFAULT_KEYBINDS.inventory &&
    code === 'KeyI' &&
    !isCodeBoundToAnyAction(keybinds, 'KeyI')
  ) {
    return true;
  }
  if (
    action === 'focusZoom' &&
    keybinds.focusZoom === DEFAULT_KEYBINDS.focusZoom &&
    code === 'KeyZ' &&
    !isCodeBoundToAnyAction(keybinds, 'KeyZ')
  ) {
    return true;
  }

  return false;
}

export function isActionKeyPressed(
  keys: Record<string, boolean>,
  keybinds: KeybindsMap,
  action: KeybindAction,
): boolean {
  if (keys[keybinds[action]]) return true;

  if (
    action === 'moveForward' &&
    keybinds.moveForward === DEFAULT_KEYBINDS.moveForward &&
    keys.ArrowUp &&
    !isCodeBoundToAnyAction(keybinds, 'ArrowUp')
  ) {
    return true;
  }
  if (
    action === 'moveBackward' &&
    keybinds.moveBackward === DEFAULT_KEYBINDS.moveBackward &&
    keys.ArrowDown &&
    !isCodeBoundToAnyAction(keybinds, 'ArrowDown')
  ) {
    return true;
  }
  if (
    action === 'moveLeft' &&
    keybinds.moveLeft === DEFAULT_KEYBINDS.moveLeft &&
    keys.ArrowLeft &&
    !isCodeBoundToAnyAction(keybinds, 'ArrowLeft')
  ) {
    return true;
  }
  if (
    action === 'moveRight' &&
    keybinds.moveRight === DEFAULT_KEYBINDS.moveRight &&
    keys.ArrowRight &&
    !isCodeBoundToAnyAction(keybinds, 'ArrowRight')
  ) {
    return true;
  }
  if (
    action === 'sprint' &&
    keybinds.sprint === DEFAULT_KEYBINDS.sprint &&
    keys.ShiftRight &&
    !isCodeBoundToAnyAction(keybinds, 'ShiftRight')
  ) {
    return true;
  }
  if (
    action === 'crouch' &&
    keybinds.crouch === DEFAULT_KEYBINDS.crouch &&
    ((keys.ControlLeft && !isCodeBoundToAnyAction(keybinds, 'ControlLeft')) ||
      (keys.ControlRight && !isCodeBoundToAnyAction(keybinds, 'ControlRight')))
  ) {
    return true;
  }
  if (
    action === 'focusZoom' &&
    keybinds.focusZoom === DEFAULT_KEYBINDS.focusZoom &&
    keys.KeyZ &&
    !isCodeBoundToAnyAction(keybinds, 'KeyZ')
  ) {
    return true;
  }

  return false;
}

const GUARDED_MODIFIER_AND_TAB_CODES = new Set<string>([
  'ControlLeft',
  'ControlRight',
  'ShiftLeft',
  'ShiftRight',
  'AltLeft',
  'AltRight',
  'Tab',
]);

export function isGuardedModifierOrTabCode(code: string): boolean {
  return GUARDED_MODIFIER_AND_TAB_CODES.has(code);
}

export function isGameplayKeyCode(code: string, keybinds: KeybindsMap): boolean {
  if (GUARDED_MODIFIER_AND_TAB_CODES.has(code)) return true;
  if (
    code === 'ArrowUp' ||
    code === 'ArrowDown' ||
    code === 'ArrowLeft' ||
    code === 'ArrowRight' ||
    code === 'Space'
  ) {
    return true;
  }
  for (const action of ALL_ACTIONS) {
    if (action !== 'pause' && matchesActionCode(code, keybinds, action)) {
      return true;
    }
  }
  return false;
}

const SPECIAL_KEY_LABELS: Record<string, { fa: string; en: string }> = {
  Space: { fa: 'Space', en: 'Space' },
  Tab: { fa: 'Tab', en: 'Tab' },
  Escape: { fa: 'Esc', en: 'Esc' },
  Enter: { fa: 'Enter', en: 'Enter' },
  Backspace: { fa: 'Backspace', en: 'Backspace' },
  ShiftLeft: { fa: 'Shift', en: 'Shift' },
  ShiftRight: { fa: 'R-Shift', en: 'R-Shift' },
  ControlLeft: { fa: 'Ctrl', en: 'Ctrl' },
  ControlRight: { fa: 'R-Ctrl', en: 'R-Ctrl' },
  AltLeft: { fa: 'Alt', en: 'Alt' },
  AltRight: { fa: 'R-Alt', en: 'R-Alt' },
  CapsLock: { fa: 'CapsLock', en: 'CapsLock' },
  ArrowUp: { fa: '↑', en: '↑' },
  ArrowDown: { fa: '↓', en: '↓' },
  ArrowLeft: { fa: '←', en: '←' },
  ArrowRight: { fa: '→', en: '→' },
  Comma: { fa: ',', en: ',' },
  Period: { fa: '.', en: '.' },
  Slash: { fa: '/', en: '/' },
  Backslash: { fa: '\\', en: '\\' },
  Semicolon: { fa: ';', en: ';' },
  Quote: { fa: "'", en: "'" },
  BracketLeft: { fa: '[', en: '[' },
  BracketRight: { fa: ']', en: ']' },
  Minus: { fa: '-', en: '-' },
  Equal: { fa: '=', en: '=' },
  Backquote: { fa: '`', en: '`' },
};

export function formatKeyCodeLabel(code: string, lang: Language = 'en'): string {
  if (code.startsWith('Key') && code.length === 4) {
    return code.slice(3).toUpperCase();
  }
  if (code.startsWith('Digit') && code.length === 6) {
    return code.slice(5);
  }
  if (code.startsWith('Numpad')) {
    return `Num${code.slice(6)}`;
  }
  const special = SPECIAL_KEY_LABELS[code];
  if (special) return special[lang];
  return code;
}

export function formatKeyHint(
  text: string,
  keybinds: KeybindsMap,
  lang: Language = 'en',
): string {
  if (!text) return text;
  const interactKey = formatKeyCodeLabel(keybinds.interact, lang);
  const lanternKey = formatKeyCodeLabel(keybinds.lantern, lang);
  const inventoryKey = formatKeyCodeLabel(keybinds.inventory, lang);
  const hintKey = formatKeyCodeLabel(keybinds.requestHint, lang);
  const pauseKey = formatKeyCodeLabel(keybinds.pause, lang);

  return text
    .replace(/\[E \/ ESC\]/g, `[${interactKey} / ${pauseKey}]`)
    .replace(/\[E \/ کلیک\]/g, `[${interactKey} / کلیک]`)
    .replace(/\[E \/ Click\]/g, `[${interactKey} / Click]`)
    .replace(/\[Tab \/ Esc\]/gi, `[${inventoryKey} / ${pauseKey}]`)
    .replace(/\[E\]/g, `[${interactKey}]`)
    .replace(/\[F\]/g, `[${lanternKey}]`)
    .replace(/\[H\]/g, `[${hintKey}]`)
    .replace(/\[I\]/g, `[${inventoryKey}]`)
    .replace(/\[Tab\]/gi, `[${inventoryKey}]`)
    .replace(/\[ESC\]/gi, `[${pauseKey}]`);
}

export function useKeybinds(): KeybindsMap {
  const [keybinds, setKeybinds] = useState<KeybindsMap>(() => loadKeybinds());

  useEffect(() => {
    const sync = () => setKeybinds(loadKeybinds());
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<KeybindsMap>).detail;
      if (detail) {
        setKeybinds({ ...detail });
      } else {
        sync();
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEYBINDS_STORAGE_KEY) {
        sync();
      }
    };

    window.addEventListener(KEYBINDS_CHANGED_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(KEYBINDS_CHANGED_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return keybinds;
}
