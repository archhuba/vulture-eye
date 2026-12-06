import * as THREE from 'three';
import type { Language } from '../types';
import { KITCHEN_STEP2_COPY } from './kitchenCopy';

export type ClockHandSelection = 'hour' | 'minute';

export interface GrandfatherClockState {
  hour: number; // 1..12 display hour
  minute: number; // 0..59 display minute
  hourCwRad: number; // 0..2PI clockwise from 12 o'clock
  minuteCwRad: number; // 0..2PI clockwise from 12 o'clock
  activeHand: ClockHandSelection;
  viewOpen: boolean;
  solved: boolean;
  compartmentOpen: boolean;
  pryingToolTaken: boolean;
}

export interface ClockAudioOptions {
  sfxVolume: number;
  muted: boolean;
}

export interface ClockViewCallbacks {
  onClose: () => void;
  onSolved: () => void;
  getAudioOptions: () => ClockAudioOptions;
}

export interface GrandfatherClockController {
  readonly state: GrandfatherClockState;
  setHands: (hour: number, minute: number) => boolean;
  stepHour: (delta?: number) => boolean;
  stepMinute: (delta?: number) => boolean;
  isAtMidnight: () => boolean;
  takePryingTool: () => boolean;
  setActiveHand: (hand: ClockHandSelection) => void;
  toggleActiveHand: () => void;
  openView: (container: HTMLElement, language: Language, callbacks: ClockViewCallbacks) => void;
  closeView: () => void;
  setClockSpatialPosition: (x: number, y: number, z: number) => void;
  setTickAudioEnvironment: (
    inKitchen: boolean,
    sfxVolume: number,
    muted: boolean,
    listenerPos?: THREE.Vector3,
    listenerYaw?: number,
  ) => void;
  handlePointerDown: (
    clientX: number,
    clientY: number,
    rect: DOMRect,
    camera: THREE.Camera,
    dialWorldPos: THREE.Vector3,
  ) => void;
  handlePointerMove: (
    clientX: number,
    clientY: number,
    rect: DOMRect,
    camera: THREE.Camera,
    dialWorldPos: THREE.Vector3,
  ) => void;
  handlePointerUp: () => void;
  nudgeActiveHand: (deltaCwRad: number) => void;
  updateKeyboardInput: (dt: number, keys: Record<string, boolean>) => void;
  update: (
    dt: number,
    hourHand?: THREE.Object3D,
    minuteHand?: THREE.Object3D,
    cabinetDoorPivot?: THREE.Object3D,
    pendulumPivot?: THREE.Object3D,
  ) => void;
  dispose: () => void;
}

const TWO_PI = Math.PI * 2;
const SNAP_TOLERANCE_RAD = THREE.MathUtils.degToRad(14);
const TICK_STEP_RAD = Math.PI / 12; // Mechanical click every 15 degrees
const CLOCK_AUDIO_URLS = [
  '/audio/clock_chime_12.mp3',
  '/assets/aistudio/Clock_sound_243d6d4c.mp3',
];

const _projDial = new THREE.Vector3();

function normalizeCw(rad: number): number {
  return ((rad % TWO_PI) + TWO_PI) % TWO_PI;
}

function shortestSignedAngle(from: number, to: number): number {
  let diff = (to - from) % TWO_PI;
  if (diff > Math.PI) diff -= TWO_PI;
  if (diff < -Math.PI) diff += TWO_PI;
  return diff;
}

function isNearTop(cwRad: number): boolean {
  return Math.abs(shortestSignedAngle(cwRad, 0)) <= SNAP_TOLERANCE_RAD;
}

/**
 * Isolated controller + Web Audio chime/2s-tail-loop + compact close-up UI
 * for the Act 2 Old Kitchen Grandfather Clock puzzle (Target: 12:00 -> Iron Crowbar).
 */
export function createGrandfatherClockController(
  initialHour = 3,
  initialMinute = 25,
): GrandfatherClockController {
  const initHourCw = normalizeCw(((initialHour % 12) + initialMinute / 60) * (Math.PI / 6));
  const initMinCw = normalizeCw((initialMinute / 60) * TWO_PI);

  const state: GrandfatherClockState = {
    hour: initialHour,
    minute: initialMinute,
    hourCwRad: initHourCw,
    minuteCwRad: initMinCw,
    activeHand: 'hour',
    viewOpen: false,
    solved: false,
    compartmentOpen: false,
    pryingToolTaken: false,
  };

  let displayedHourZ = -initHourCw;
  let displayedMinuteZ = -initMinCw;
  let cabinetDoorAngle = 0;
  let pendulumPhase = 0;
  let pendulumSwingAmp = 0;

  // Interactive drag & audio tick tracking
  let isDragging = false;
  let lastPointerAngle = 0;
  let tickAccum = 0;
  let hasInteracted = false;
  let solveCloseTimer = -1;
  let activeCallbacks: ClockViewCallbacks | null = null;
  let currentLang: Language = 'fa';
  let disposed = false;

  // Web Audio state for custom chime + seamless last-2-seconds tick-tock loop
  let audioCtx: AudioContext | null = null;
  let rawAudioPromise: Promise<ArrayBuffer | null> | null = null;
  let decodedClockBuffer: AudioBuffer | null = null;
  let decodingPromise: Promise<AudioBuffer | null> | null = null;
  let clockMasterGain: GainNode | null = null;
  let clockPanner: PannerNode | null = null;
  let chimeSource: AudioBufferSourceNode | null = null;
  let tickLoopSource: AudioBufferSourceNode | null = null;
  let tickLoopStarted = false;
  let proceduralTickInterval: number | null = null;
  let clockWorldPos = new THREE.Vector3(4.5, 2.1, -18.82);

  // Lightweight self-managed DOM overlay for hand selection & Back (ESC) control
  let overlayRoot: HTMLDivElement | null = null;
  let readoutEl: HTMLSpanElement | null = null;
  let hourBtnEl: HTMLButtonElement | null = null;
  let minuteBtnEl: HTMLButtonElement | null = null;

  const prefetchRawClockAudio = (): Promise<ArrayBuffer | null> => {
    if (rawAudioPromise) return rawAudioPromise;
    rawAudioPromise = (async () => {
      for (let i = 0; i < CLOCK_AUDIO_URLS.length; i++) {
        try {
          const res = await fetch(CLOCK_AUDIO_URLS[i]);
          if (res.ok) {
            return await res.arrayBuffer();
          }
        } catch {
          // Try next candidate URL
        }
      }
      return null;
    })();
    return rawAudioPromise;
  };

  const ensureAudioNodes = (): AudioContext | null => {
    if (typeof window === 'undefined' || disposed) return null;
    if (!audioCtx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      audioCtx = new AudioCtor();

      clockMasterGain = audioCtx.createGain();
      clockMasterGain.gain.value = 0.85;

      clockPanner = audioCtx.createPanner();
      clockPanner.panningModel = 'HRTF';
      clockPanner.distanceModel = 'inverse';
      clockPanner.refDistance = 1.6;
      clockPanner.maxDistance = 11.0;
      clockPanner.rolloffFactor = 1.35;
      if (clockPanner.positionX) {
        clockPanner.positionX.value = clockWorldPos.x;
        clockPanner.positionY.value = clockWorldPos.y;
        clockPanner.positionZ.value = clockWorldPos.z;
      }

      clockPanner.connect(clockMasterGain);
      clockMasterGain.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    return audioCtx;
  };

  const loadDecodedClockBuffer = async (): Promise<AudioBuffer | null> => {
    if (decodedClockBuffer) return decodedClockBuffer;
    if (decodingPromise) return decodingPromise;
    const ctx = ensureAudioNodes();
    if (!ctx) return null;

    decodingPromise = (async () => {
      const raw = await prefetchRawClockAudio();
      if (!raw || disposed || !audioCtx) return null;
      try {
        // Slice a copy in case decodeAudioData detaches the ArrayBuffer
        decodedClockBuffer = await audioCtx.decodeAudioData(raw.slice(0));
        return decodedClockBuffer;
      } catch {
        return null;
      }
    })();

    return decodingPromise;
  };

  const getEffectiveVolume = (): number => {
    const opts = activeCallbacks?.getAudioOptions();
    if (!opts) return 0.8;
    if (opts.muted) return 0;
    return THREE.MathUtils.clamp(opts.sfxVolume, 0, 1);
  };

  const playMechanicalTick = (isHourHand: boolean) => {
    const vol = getEffectiveVolume();
    if (vol <= 0.005) return;
    const ctx = ensureAudioNodes();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = isHourHand ? 1180 : 1840;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.36, now + 0.032);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.16 * vol, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.042);

    const noiseLen = Math.floor(ctx.sampleRate * 0.018);
    const buffer = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / noiseLen);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = isHourHand ? 920 : 1480;
    filter.Q.value = 3.2;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.11 * vol, now);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
  };

  const playProceduralBellFallback = (ctx: AudioContext, dest: AudioNode, vol: number) => {
    const triggerStrike = (startOffset: number, ampScale: number) => {
      const t0 = ctx.currentTime + startOffset;
      const partials: Array<[number, number, number]> = [
        [110.0, 0.42, 4.4],
        [111.1, 0.24, 4.1],
        [131.6, 0.22, 3.3],
        [165.4, 0.19, 2.8],
        [220.0, 0.28, 2.5],
        [329.8, 0.14, 1.8],
      ];
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.62 * vol * ampScale, t0);
      master.connect(dest);

      for (let i = 0; i < partials.length; i++) {
        const [freq, amp, decay] = partials[i];
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = i < 4 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(amp, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
        osc.connect(g);
        g.connect(master);
        osc.start(t0);
        osc.stop(t0 + decay + 0.05);
      }
    };

    triggerStrike(0, 1.0);
    triggerStrike(1.3, 0.55);

    // Fallback steady pendulum tick-tock if the MP3 couldn't be fetched
    if (proceduralTickInterval === null) {
      let tock = false;
      proceduralTickInterval = window.setInterval(() => {
        if (disposed || !audioCtx || !clockMasterGain) return;
        const t = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(tock ? 760 : 940, t);
        osc.frequency.exponentialRampToValueAtTime(280, t + 0.025);
        g.gain.setValueAtTime(0.09, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);
        osc.connect(g);
        g.connect(clockPanner ?? clockMasterGain);
        osc.start(t);
        osc.stop(t + 0.036);
        tock = !tock;
      }, 1000);
    }
  };

  /**
   * Plays /audio/clock_chime_12.mp3 from 0.0s on 12:00 solve, then sample-accurately
   * transitions into looping ONLY the final 2.0 seconds (duration - 2.0 .. duration)
   * as a spatial pendulum tick-tock loop coming from the Grandfather Clock.
   */
  const playCustomTwelveChimeAndLoop = () => {
    const ctx = ensureAudioNodes();
    if (!ctx || !clockPanner || !clockMasterGain) return;

    const vol = Math.max(0.1, getEffectiveVolume());
    clockMasterGain.gain.setValueAtTime(0.9 * vol, ctx.currentTime);

    const startFromBuffer = (buffer: AudioBuffer) => {
      if (disposed || !audioCtx || !clockPanner || tickLoopStarted) return;
      tickLoopStarted = true;

      const now = audioCtx.currentTime;
      const dur = buffer.duration;
      const tailDuration = Math.min(2.0, dur * 0.45);
      const tailStart = Math.max(0, dur - tailDuration);

      // 1. Play the full chime + initial ticks cleanly from 0.0s up to tailStart
      if (tailStart > 0.08) {
        chimeSource = audioCtx.createBufferSource();
        chimeSource.buffer = buffer;
        chimeSource.connect(clockPanner);
        chimeSource.start(now, 0, tailStart);
      }

      // 2. Seamlessly hand off at (now + tailStart) to an infinite loop of the last 2 seconds
      tickLoopSource = audioCtx.createBufferSource();
      tickLoopSource.buffer = buffer;
      tickLoopSource.loop = true;
      tickLoopSource.loopStart = tailStart;
      tickLoopSource.loopEnd = dur;
      tickLoopSource.connect(clockPanner);
      tickLoopSource.start(now + tailStart, tailStart);
    };

    if (decodedClockBuffer) {
      startFromBuffer(decodedClockBuffer);
      return;
    }

    void loadDecodedClockBuffer().then((buf) => {
      if (disposed || !audioCtx || !clockPanner) return;
      if (buf) {
        startFromBuffer(buf);
      } else {
        playProceduralBellFallback(audioCtx, clockPanner, vol);
      }
    });
  };

  const setClockSpatialPosition = (x: number, y: number, z: number) => {
    clockWorldPos.set(x, y, z);
    if (clockPanner && clockPanner.positionX) {
      clockPanner.positionX.value = x;
      clockPanner.positionY.value = y;
      clockPanner.positionZ.value = z;
    }
  };

  const setTickAudioEnvironment = (
    inKitchen: boolean,
    sfxVolume: number,
    muted: boolean,
    listenerPos?: THREE.Vector3,
    listenerYaw = 0,
  ) => {
    if (!audioCtx || !clockMasterGain || disposed) return;

    if (listenerPos && audioCtx.listener.positionX) {
      const l = audioCtx.listener;
      l.positionX.value = listenerPos.x;
      l.positionY.value = listenerPos.y;
      l.positionZ.value = listenerPos.z;
      l.forwardX.value = -Math.sin(listenerYaw);
      l.forwardY.value = 0;
      l.forwardZ.value = -Math.cos(listenerYaw);
      l.upX.value = 0;
      l.upY.value = 1;
      l.upZ.value = 0;
    }

    const targetGain =
      state.solved && inKitchen && !muted ? 0.9 * THREE.MathUtils.clamp(sfxVolume, 0, 1) : 0;
    clockMasterGain.gain.setTargetAtTime(targetGain, audioCtx.currentTime, 0.14);
  };

  const syncDigitalReadout = () => {
    if (state.solved) {
      state.hour = 12;
      state.minute = 0;
    } else {
      const mVal = Math.round((normalizeCw(state.minuteCwRad) / TWO_PI) * 60) % 60;
      const hVal = Math.round((normalizeCw(state.hourCwRad) / TWO_PI) * 12) % 12;
      state.hour = hVal === 0 ? 12 : hVal;
      state.minute = mVal;
    }
    if (readoutEl) {
      const hh = String(state.hour).padStart(2, '0');
      const mm = String(state.minute).padStart(2, '0');
      readoutEl.textContent = `${hh}:${mm}`;
    }
  };

  const syncOverlayButtons = () => {
    if (!hourBtnEl || !minuteBtnEl) return;
    const activeCls =
      'border-[#c9a35f]/80 bg-[#c9a35f]/20 text-[#f5ecd9] shadow-[0_0_16px_rgba(201,163,95,0.25)]';
    const idleCls =
      'border-white/15 bg-[#0a0c10]/80 text-[#9c9487] hover:border-white/35 hover:text-[#e6dfd2]';
    hourBtnEl.className = `px-3.5 py-1.5 text-xs font-medium border transition-colors ${
      state.activeHand === 'hour' ? activeCls : idleCls
    }`;
    minuteBtnEl.className = `px-3.5 py-1.5 text-xs font-medium border transition-colors ${
      state.activeHand === 'minute' ? activeCls : idleCls
    }`;
  };

  const destroyOverlay = () => {
    if (overlayRoot && overlayRoot.parentNode) {
      overlayRoot.parentNode.removeChild(overlayRoot);
    }
    overlayRoot = null;
    readoutEl = null;
    hourBtnEl = null;
    minuteBtnEl = null;
  };

  const mountOverlay = (container: HTMLElement, lang: Language) => {
    destroyOverlay();
    const copy = KITCHEN_STEP2_COPY[lang];
    const isRtl = lang === 'fa';

    const root = document.createElement('div');
    root.dir = isRtl ? 'rtl' : 'ltr';
    root.className =
      'pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-5 sm:p-7 select-none';
    root.style.fontFamily = "'Vazirmatn', 'IRANSans', 'Segoe UI', Tahoma, sans-serif";

    const topBar = document.createElement('div');
    topBar.className = 'flex items-start justify-between gap-4';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'border border-[#c9a35f]/25 bg-[#07090d]/85 px-4 py-2.5';

    const titleEl = document.createElement('div');
    titleEl.className = 'text-sm font-semibold tracking-wide text-[#efe6d5] sm:text-base';
    titleEl.textContent = copy.clockTitle;

    const readoutRow = document.createElement('div');
    readoutRow.className = 'mt-1 flex items-center gap-2 text-xs text-[#9c9487]';
    const readout = document.createElement('span');
    readout.dir = 'ltr';
    readout.className = 'font-mono text-sm font-semibold tabular-nums text-[#dfc185]';
    readoutEl = readout;
    readoutRow.appendChild(readout);

    titleWrap.appendChild(titleEl);
    titleWrap.appendChild(readoutRow);

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className =
      'pointer-events-auto border border-white/20 bg-[#080a0f]/88 px-4 py-2 text-xs font-medium text-[#e5ded0] transition hover:border-[#c9a35f]/70 hover:text-white';
    backBtn.textContent = copy.clockBackLabel;
    backBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    backBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      activeCallbacks?.onClose();
    });

    topBar.appendChild(titleWrap);
    topBar.appendChild(backBtn);

    const bottomWrap = document.createElement('div');
    bottomWrap.className = 'flex flex-col items-center gap-2.5';

    const dock = document.createElement('div');
    dock.className =
      'pointer-events-auto flex flex-wrap items-center justify-center gap-2 border border-white/12 bg-[#07090d]/88 px-4 py-2.5';
    dock.addEventListener('pointerdown', (e) => e.stopPropagation());

    const hourBtn = document.createElement('button');
    hourBtn.type = 'button';
    hourBtn.textContent = copy.clockHourHandLabel;
    hourBtn.addEventListener('click', () => setActiveHand('hour'));

    const minBtn = document.createElement('button');
    minBtn.type = 'button';
    minBtn.textContent = copy.clockMinuteHandLabel;
    minBtn.addEventListener('click', () => setActiveHand('minute'));

    hourBtnEl = hourBtn;
    minuteBtnEl = minBtn;

    dock.appendChild(hourBtn);
    dock.appendChild(minBtn);

    const hintEl = document.createElement('p');
    hintEl.className =
      'border border-white/10 bg-[#07090d]/80 px-3.5 py-1 text-[11px] text-[#b4ab9c] sm:text-xs';
    hintEl.textContent = copy.clockControlsHint;

    bottomWrap.appendChild(dock);
    bottomWrap.appendChild(hintEl);

    root.appendChild(topBar);
    root.appendChild(bottomWrap);
    container.appendChild(root);
    overlayRoot = root;

    syncDigitalReadout();
    syncOverlayButtons();
  };

  const isAtMidnight = () => isNearTop(state.hourCwRad) && isNearTop(state.minuteCwRad);

  const checkSolved = (): boolean => {
    if (state.solved || !hasInteracted) return false;
    if (isAtMidnight()) {
      // Snap both hands cleanly to exact 12:00 (both pointing straight up)
      state.hourCwRad = 0;
      state.minuteCwRad = 0;
      state.hour = 12;
      state.minute = 0;
      state.solved = true;
      state.compartmentOpen = true;
      pendulumSwingAmp = 0.14;
      isDragging = false;
      syncDigitalReadout();
      playCustomTwelveChimeAndLoop();
      activeCallbacks?.onSolved();
      solveCloseTimer = 1.45;
      return true;
    }
    return false;
  };

  const applyHandDelta = (hand: ClockHandSelection, deltaCwRad: number) => {
    if (state.solved || Math.abs(deltaCwRad) < 1e-6) return;
    hasInteracted = true;

    if (hand === 'hour') {
      state.hourCwRad = normalizeCw(state.hourCwRad + deltaCwRad);
    } else {
      state.minuteCwRad = normalizeCw(state.minuteCwRad + deltaCwRad);
    }

    tickAccum += Math.abs(deltaCwRad);
    if (tickAccum >= TICK_STEP_RAD) {
      tickAccum %= TICK_STEP_RAD;
      playMechanicalTick(hand === 'hour');
    }

    syncDigitalReadout();
    checkSolved();
  };

  const setHands = (hour: number, minute: number) => {
    hasInteracted = true;
    const normH = ((((hour - 1) % 12) + 12) % 12) + 1;
    const normM = ((minute % 60) + 60) % 60;
    state.hour = normH;
    state.minute = normM;
    state.hourCwRad = normalizeCw(((normH % 12) + normM / 60) * (Math.PI / 6));
    state.minuteCwRad = normalizeCw((normM / 60) * TWO_PI);
    syncDigitalReadout();
    return checkSolved();
  };

  const stepHour = (delta = 1) => setHands(state.hour + delta, state.minute);
  const stepMinute = (delta = 5) => setHands(state.hour, state.minute + delta);

  const takePryingTool = () => {
    if (!state.compartmentOpen || state.pryingToolTaken) return false;
    state.pryingToolTaken = true;
    return true;
  };

  const setActiveHand = (hand: ClockHandSelection) => {
    if (state.activeHand === hand) return;
    state.activeHand = hand;
    syncOverlayButtons();
  };

  const toggleActiveHand = () => {
    setActiveHand(state.activeHand === 'hour' ? 'minute' : 'hour');
  };

  const openView = (
    container: HTMLElement,
    language: Language,
    callbacks: ClockViewCallbacks,
  ) => {
    currentLang = language;
    activeCallbacks = callbacks;
    state.viewOpen = true;
    isDragging = false;
    solveCloseTimer = -1;
    // Preload custom 12-o'clock audio buffer immediately while player aligns the hands
    void loadDecodedClockBuffer();
    mountOverlay(container, currentLang);
  };

  const closeView = () => {
    state.viewOpen = false;
    isDragging = false;
    solveCloseTimer = -1;
    destroyOverlay();
  };

  const getPointerDialAngle = (
    clientX: number,
    clientY: number,
    rect: DOMRect,
    camera: THREE.Camera,
    dialWorldPos: THREE.Vector3,
  ): { angleCw: number; normRadius: number } => {
    _projDial.copy(dialWorldPos).project(camera);
    const cx = rect.left + (_projDial.x * 0.5 + 0.5) * rect.width;
    const cy = rect.top + (-_projDial.y * 0.5 + 0.5) * rect.height;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const angleCw = normalizeCw(Math.atan2(dx, -dy));
    const minDim = Math.max(1, Math.min(rect.width, rect.height));
    const normRadius = Math.hypot(dx, dy) / (minDim * 0.34);
    return { angleCw, normRadius };
  };

  const handlePointerDown = (
    clientX: number,
    clientY: number,
    rect: DOMRect,
    camera: THREE.Camera,
    dialWorldPos: THREE.Vector3,
  ) => {
    if (!state.viewOpen || state.solved) return;
    void loadDecodedClockBuffer();
    const { angleCw, normRadius } = getPointerDialAngle(
      clientX,
      clientY,
      rect,
      camera,
      dialWorldPos,
    );

    const dHour = Math.abs(shortestSignedAngle(state.hourCwRad, angleCw));
    const dMin = Math.abs(shortestSignedAngle(state.minuteCwRad, angleCw));
    if (dHour < 0.36 && dHour + 0.08 < dMin) {
      setActiveHand('hour');
    } else if (dMin < 0.36 && dMin + 0.08 < dHour) {
      setActiveHand('minute');
    } else if (normRadius < 0.45 && dHour < 0.7) {
      setActiveHand('hour');
    } else if (normRadius >= 0.65 && normRadius <= 1.25 && dMin < 0.7) {
      setActiveHand('minute');
    }

    isDragging = true;
    lastPointerAngle = angleCw;
  };

  const handlePointerMove = (
    clientX: number,
    clientY: number,
    rect: DOMRect,
    camera: THREE.Camera,
    dialWorldPos: THREE.Vector3,
  ) => {
    if (!state.viewOpen || !isDragging || state.solved) return;
    const { angleCw } = getPointerDialAngle(clientX, clientY, rect, camera, dialWorldPos);
    const delta = shortestSignedAngle(lastPointerAngle, angleCw);
    lastPointerAngle = angleCw;
    applyHandDelta(state.activeHand, delta);
  };

  const handlePointerUp = () => {
    if (!isDragging) return;
    isDragging = false;
    checkSolved();
  };

  const nudgeActiveHand = (deltaCwRad: number) => {
    if (!state.viewOpen || state.solved) return;
    applyHandDelta(state.activeHand, deltaCwRad);
  };

  const updateKeyboardInput = (dt: number, keys: Record<string, boolean>) => {
    if (!state.viewOpen || state.solved) return;
    const dir =
      (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    if (dir !== 0) {
      const speed = state.activeHand === 'hour' ? 1.55 : 2.15;
      applyHandDelta(state.activeHand, dir * speed * dt);
    }
  };

  const update = (
    dt: number,
    hourHand?: THREE.Object3D,
    minuteHand?: THREE.Object3D,
    cabinetDoorPivot?: THREE.Object3D,
    pendulumPivot?: THREE.Object3D,
  ) => {
    // Auto-exit close-up view shortly after 12:00 chime so the player watches the cabinet open
    if (solveCloseTimer > 0) {
      solveCloseTimer -= dt;
      if (solveCloseTimer <= 0 && state.viewOpen) {
        solveCloseTimer = -1;
        activeCallbacks?.onClose();
      }
    }

    const targetHourZ = -state.hourCwRad;
    const targetMinuteZ = -state.minuteCwRad;
    const blend = 1 - Math.exp(-16 * dt);
    displayedHourZ += shortestSignedAngle(displayedHourZ, targetHourZ) * blend;
    displayedMinuteZ += shortestSignedAngle(displayedMinuteZ, targetMinuteZ) * blend;

    if (hourHand) hourHand.rotation.z = displayedHourZ;
    if (minuteHand) minuteHand.rotation.z = displayedMinuteZ;

    if (cabinetDoorPivot) {
      const targetDoorAngle = state.compartmentOpen ? -1.62 : 0;
      cabinetDoorAngle = THREE.MathUtils.damp(cabinetDoorAngle, targetDoorAngle, 4.4, dt);
      cabinetDoorPivot.rotation.y = cabinetDoorAngle;
    }

    // Continuous pendulum tick-tock swing once the clock strikes 12:00
    if (pendulumPivot && state.solved) {
      pendulumPhase += dt * Math.PI;
      pendulumSwingAmp = THREE.MathUtils.damp(pendulumSwingAmp, 0.085, 2.5, dt);
      pendulumPivot.rotation.z = Math.sin(pendulumPhase) * pendulumSwingAmp;
    }
  };

  const dispose = () => {
    disposed = true;
    destroyOverlay();
    activeCallbacks = null;
    if (proceduralTickInterval !== null) {
      window.clearInterval(proceduralTickInterval);
      proceduralTickInterval = null;
    }
    try {
      chimeSource?.stop();
    } catch {
      // Ignore already stopped
    }
    try {
      tickLoopSource?.stop();
    } catch {
      // Ignore already stopped
    }
    chimeSource = null;
    tickLoopSource = null;
    if (audioCtx) {
      void audioCtx.close().catch(() => {});
      audioCtx = null;
    }
    clockMasterGain = null;
    clockPanner = null;
  };

  return {
    state,
    setHands,
    stepHour,
    stepMinute,
    isAtMidnight,
    takePryingTool,
    setActiveHand,
    toggleActiveHand,
    openView,
    closeView,
    setClockSpatialPosition,
    setTickAudioEnvironment,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    nudgeActiveHand,
    updateKeyboardInput,
    update,
    dispose,
  };
}
