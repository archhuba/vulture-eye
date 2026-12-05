/**
 * ARCHIVED LEGACY PROCEDURAL AUDIO SYNTHESIZERS (DISCONNECTED FROM ACTIVE GAMEPLAY)
 *
 * This standalone backup module preserves the original Web Audio procedural
 * sound generators (synthesized door creaks, floorboard creaks, footsteps,
 * heavy knocks, clock ticks, and procedural fire/pink-noise beds) strictly
 * for historical reference or offline prototyping.
 *
 * Do NOT import or invoke these generators during active gameplay — all live
 * doors, footsteps, and room sounds must use real decoded `.mp3` assets in
 * `public/audio/` routed through `soundManager` (`THREE.PositionalAudio` / HRTF).
 */

export type LegacyProceduralKind =
  | 'creaking_door'
  | 'floorboard_wood'
  | 'heavy_knock'
  | 'clock_ticking'
  | 'footstep';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Archived procedural buffer generator previously embedded inside `soundManager.ts`.
 */
export function buildLegacyProceduralFallbackBuffer(
  ctx: AudioContext,
  kind: LegacyProceduralKind,
): AudioBuffer {
  const sampleRate = ctx.sampleRate;

  if (kind === 'floorboard_wood') {
    const duration = 0.58;
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    let phaseA = 0;
    let phaseB = 0;
    let lpState = 0;
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const env = Math.min(1, t / 0.018) * Math.exp(-t * 5.2);
      const stickSlip = 0.5 + 0.5 * Math.sin(2 * Math.PI * (24 + 14 * Math.sin(t * 17)) * t);
      const freqA = 148 + 46 * Math.sin(t * 21) + 28 * stickSlip;
      const freqB = 340 + 115 * Math.exp(-t * 4.5);
      phaseA += (2 * Math.PI * freqA) / sampleRate;
      phaseB += (2 * Math.PI * freqB) / sampleRate;

      const woodTone = Math.sin(phaseA) * 0.42 + Math.sin(phaseB) * 0.24 * stickSlip;
      const snapEnv = Math.exp(-t * 42);
      const noise = (Math.random() * 2 - 1) * (0.28 * snapEnv + 0.08 * stickSlip);
      const raw = (woodTone + noise) * env;
      lpState += 0.22 * (raw - lpState);
      data[i] = clamp(lpState * 1.45, -0.95, 0.95);
    }
    return buffer;
  }

  if (kind === 'creaking_door') {
    const duration = 0.92;
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    let phase = 0;
    let phaseHarm = 0;
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const env = Math.sin(Math.min(1, t / duration) * Math.PI) * Math.exp(-t * 1.4);
      const grain = 0.55 + 0.45 * Math.sin(2 * Math.PI * (16 + 11 * t) * t);
      const baseF = 290 + 135 * Math.sin(t * 6.5) - 65 * t;
      phase += (2 * Math.PI * baseF) / sampleRate;
      phaseHarm += (2 * Math.PI * (baseF * 2.13)) / sampleRate;
      const hinge = (Math.sin(phase) * 0.45 + Math.sin(phaseHarm) * 0.26) * grain;
      const woodBody = Math.sin(2 * Math.PI * 105 * t) * Math.exp(-t * 8) * 0.25;
      data[i] = clamp((hinge + woodBody) * env * 0.85, -0.95, 0.95);
    }
    return buffer;
  }

  if (kind === 'heavy_knock') {
    const duration = 0.34;
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const thump = Math.sin(2 * Math.PI * (96 * Math.exp(-t * 9) + 48) * t) * Math.exp(-t * 16);
      const panel = Math.sin(2 * Math.PI * 215 * t) * Math.exp(-t * 28) * 0.42;
      const attack = (Math.random() * 2 - 1) * Math.exp(-t * 95) * 0.35;
      data[i] = clamp((thump * 0.82 + panel + attack) * 1.05, -0.95, 0.95);
    }
    return buffer;
  }

  if (kind === 'clock_ticking') {
    const duration = 0.08;
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const click = Math.sin(2 * Math.PI * 2650 * t) * Math.exp(-t * 115);
      const metal = Math.sin(2 * Math.PI * 4120 * t) * Math.exp(-t * 160) * 0.45;
      data[i] = clamp((click + metal) * 0.72, -0.9, 0.9);
    }
    return buffer;
  }

  // 'footstep' — archived damped wooden floorboard oscillator step
  const duration = 0.22;
  const length = Math.floor(sampleRate * duration);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  let lp = 0;
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const heel = Math.sin(2 * Math.PI * (84 * Math.exp(-t * 11) + 46) * t) * Math.exp(-t * 22);
    const scuff = (Math.random() * 2 - 1) * Math.exp(-t * 36) * 0.24;
    const raw = heel * 0.75 + scuff;
    lp += 0.28 * (raw - lp);
    data[i] = clamp(lp * 1.25, -0.95, 0.95);
  }
  return buffer;
}

/**
 * Archived long stick-slip oak door hinge synthesizer from legacy `AudioManager`.
 */
export function buildLegacyDoorCreakBuffer(ctx: AudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const duration = 1.85;
  const length = Math.floor(sampleRate * duration);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  let phase = 0;
  let subPhase = 0;
  let lpState = 0;
  let bpState = 0;
  let noiseSeed = 1337;

  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    let sample = 0;

    if (t >= 0.01 && t <= 0.065) {
      const lt = t - 0.01;
      const clickEnv = Math.exp(-lt * 85);
      sample += Math.sin(2 * Math.PI * (620 - lt * 3200) * lt) * clickEnv * 0.24;
    }

    if (t >= 0.1 && t <= 1.74) {
      const ct = t - 0.1;
      const norm = ct / 1.64;
      const env =
        Math.min(1, ct / 0.11) *
        Math.pow(Math.max(0, 1 - norm), 0.72) *
        (0.68 + 0.32 * Math.sin(ct * 9.5));

      const baseFreq =
        144 -
        38 * Math.sin(norm * Math.PI * 0.85) +
        16 * Math.sin(ct * 6.4);
      phase += (2 * Math.PI * baseFreq) / sampleRate;
      subPhase += (2 * Math.PI * (baseFreq * 0.5)) / sampleRate;

      const stickSlip = 0.55 + 0.45 * Math.sin(ct * 44 + Math.sin(ct * 11) * 2.2);
      const rawWood =
        (Math.sin(phase) * 0.48 +
          Math.sin(phase * 2.02) * 0.32 +
          Math.sin(phase * 3.05) * 0.22 +
          Math.sin(phase * 4.1) * 0.12 +
          Math.sin(subPhase) * 0.28) *
        stickSlip;

      noiseSeed = (noiseSeed * 1664525 + 1013904223) >>> 0;
      const white = (noiseSeed / 0xffffffff) * 2 - 1;
      lpState += 0.09 * (rawWood + white * 0.16 - lpState);
      bpState += 0.16 * (lpState - bpState);

      sample += (lpState * 0.65 + (lpState - bpState) * 0.55) * env * 0.52;
    }

    data[i] = clamp(sample, -0.92, 0.92);
  }

  return buffer;
}

/**
 * Archived oscillator-based footstep and step-creak synthesizer from legacy `AudioManager`.
 */
export function playLegacySynthesizedFootstep(
  ctx: AudioContext,
  destination: AudioNode,
  quietMode: boolean,
  surface: 'wood' | 'rug' = 'wood',
  onStepCreak = false,
): void {
  const now = ctx.currentTime;
  const baseVol = quietMode ? 0.14 : 0.25;
  const vol = surface === 'rug' ? baseVol * 0.72 : baseVol;

  if (surface === 'rug') {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    const pitch = 68 + Math.random() * 14;
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.08);
    filter.type = 'lowpass';
    filter.frequency.value = 210;
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(vol * 0.9, now + 0.014);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
    osc.connect(filter);
    filter.connect(oscGain);
    oscGain.connect(destination);
    osc.start(now);
    osc.stop(now + 0.11);
  } else {
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    const pitch = (84 + Math.random() * 22) * (0.92 + Math.random() * 0.16);
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.085);
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(vol, now + 0.008);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
    osc.connect(oscGain);
    oscGain.connect(destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  if (onStepCreak) {
    const creak = ctx.createOscillator();
    const cFilter = ctx.createBiquadFilter();
    const cGain = ctx.createGain();
    creak.type = 'sawtooth';
    creak.frequency.setValueAtTime(160, now);
    creak.frequency.linearRampToValueAtTime(128, now + 0.22);
    cFilter.type = 'bandpass';
    cFilter.frequency.value = 460;
    cFilter.Q.value = 3.5;
    cGain.gain.setValueAtTime(0.001, now);
    cGain.gain.linearRampToValueAtTime(0.11, now + 0.04);
    cGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    creak.connect(cFilter);
    cFilter.connect(cGain);
    cGain.connect(destination);
    creak.start(now);
    creak.stop(now + 0.25);
  }
}

/**
 * Archived procedural pink-noise & fireplace/ember crackle noise buffer generator.
 */
export function buildLegacyFireNoiseBuffer(ctx: AudioContext, seconds = 4): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
    b6 = white * 0.115926;
    const crackle = Math.random() < 0.0008 ? (Math.random() * 2 - 1) * 0.38 : 0;
    data[i] = clamp(pink + crackle, -0.95, 0.95);
  }

  return buffer;
}
