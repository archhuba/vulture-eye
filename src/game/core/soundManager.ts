import * as THREE from 'three';
import {
  getCachedAssetBlobUrl,
  getCachedAssetBytes,
  getCachedAssetSize,
  isAssetKnownMissing,
  registerPreloadCompletionTask,
  SHORT_AUDIO_BYTE_LIMIT,
} from './assetPreloader';

/**
 * Semantic acoustic profiles calibrated for Cheshm's psychological-horror spaces.
 *
 * Future Asset Binding Rule:
 * Whenever a new `/audio/*.mp3` file is added for a world object (door, plank, clock,
 * furniture, NPC voice, distant knock), register it via `soundManager.registerSound(...)`
 * with the closest `AcousticProfileName` and trigger it with `soundManager.playOnObject(key, mesh)`
 * (or `attachLoopToObject` for continuous emitters). Never use flat `new Audio()` for
 * in-world sounds — use `playNonPositional` strictly for `inner_monologue` narration.
 */
export type AcousticProfileName =
  | 'creaking_door'
  | 'cctv_door_open'
  | 'floorboard_wood'
  | 'heavy_knock'
  | 'clock_ticking'
  | 'npc_voice'
  | 'footstep'
  | 'ambient_drone'
  | 'fireplace_crackle'
  | 'water_drip'
  | 'kitchen_clock'
  | 'kitchen_radio'
  | 'fridge_hum'
  | 'oldman_window_rain'
  | 'library_books_fall'
  | 'inner_monologue';

export interface AcousticProfile {
  /** Base linear gain before master/SFX volume scaling (0.0 – 1.0). */
  baseVolume: number;
  /** Distance in meters where sound plays at full reference volume. */
  refDistance: number;
  /** Distance in meters beyond which attenuation & air-absorption clamp. */
  maxDistance: number;
  /** Inverse-distance rolloff steepness. */
  rolloffFactor: number;
  /** Random pitch humanization in cents (±N cents). */
  pitchJitterCents: number;
  /** Lowpass cutoff frequency (Hz) when right beside the source. */
  nearLowpassHz: number;
  /** Lowpass cutoff frequency (Hz) at maxDistance (air absorption). */
  farLowpassHz: number;
  /** Lowpass cutoff frequency (Hz) when occluded behind walls/doors/floors. */
  occludedLowpassHz: number;
  /** True for 3D HRTF PositionalAudio; false for head-locked inner monologue. */
  spatial: boolean;
}

export const ACOUSTIC_PROFILES: Record<AcousticProfileName, AcousticProfile> = {
  creaking_door: {
    baseVolume: 0.21,
    refDistance: 1.0,
    maxDistance: 7.0,
    rolloffFactor: 1.85,
    pitchJitterCents: 38,
    nearLowpassHz: 12500,
    farLowpassHz: 1050,
    occludedLowpassHz: 600,
    spatial: true,
  },
  cctv_door_open: {
    baseVolume: 0.84,
    refDistance: 4.5,
    maxDistance: 24.0,
    rolloffFactor: 0.65,
    pitchJitterCents: 18,
    nearLowpassHz: 15000,
    farLowpassHz: 4800,
    occludedLowpassHz: 1800,
    spatial: true,
  },
  floorboard_wood: {
    baseVolume: 0.42,
    refDistance: 1.0,
    maxDistance: 12,
    rolloffFactor: 1.75,
    pitchJitterCents: 45,
    nearLowpassHz: 11500,
    farLowpassHz: 850,
    occludedLowpassHz: 500,
    spatial: true,
  },
  heavy_knock: {
    baseVolume: 0.92,
    refDistance: 2.2,
    maxDistance: 28,
    rolloffFactor: 1.15,
    pitchJitterCents: 35,
    nearLowpassHz: 9200,
    farLowpassHz: 580,
    occludedLowpassHz: 390,
    spatial: true,
  },
  clock_ticking: {
    baseVolume: 0.34,
    refDistance: 0.65,
    maxDistance: 8.5,
    rolloffFactor: 2.15,
    pitchJitterCents: 18,
    nearLowpassHz: 16500,
    farLowpassHz: 1700,
    occludedLowpassHz: 850,
    spatial: true,
  },
  npc_voice: {
    baseVolume: 0.88,
    refDistance: 1.8,
    maxDistance: 20,
    rolloffFactor: 1.35,
    pitchJitterCents: 12,
    nearLowpassHz: 15500,
    farLowpassHz: 1350,
    occludedLowpassHz: 720,
    spatial: true,
  },
  footstep: {
    baseVolume: 0.24,
    refDistance: 1.0,
    maxDistance: 12,
    rolloffFactor: 1.85,
    pitchJitterCents: 45,
    nearLowpassHz: 9400,
    farLowpassHz: 860,
    occludedLowpassHz: 440,
    spatial: true,
  },
  ambient_drone: {
    baseVolume: 0.48,
    refDistance: 2.5,
    maxDistance: 24,
    rolloffFactor: 1.1,
    pitchJitterCents: 0,
    nearLowpassHz: 6800,
    farLowpassHz: 460,
    occludedLowpassHz: 310,
    spatial: true,
  },
  fireplace_crackle: {
    baseVolume: 0.15,
    refDistance: 0.8,
    maxDistance: 5.5,
    rolloffFactor: 2.15,
    pitchJitterCents: 0,
    nearLowpassHz: 7800,
    farLowpassHz: 480,
    occludedLowpassHz: 320,
    spatial: true,
  },
  water_drip: {
    baseVolume: 0.24,
    refDistance: 0.9,
    maxDistance: 6.5,
    rolloffFactor: 1.9,
    pitchJitterCents: 22,
    nearLowpassHz: 11800,
    farLowpassHz: 920,
    occludedLowpassHz: 480,
    spatial: true,
  },
  kitchen_clock: {
    baseVolume: 0.28,
    refDistance: 1.0,
    maxDistance: 7.0,
    rolloffFactor: 1.75,
    pitchJitterCents: 0,
    nearLowpassHz: 14500,
    farLowpassHz: 1200,
    occludedLowpassHz: 650,
    spatial: true,
  },
  kitchen_radio: {
    baseVolume: 0.86,
    refDistance: 1.4,
    maxDistance: 13.0,
    rolloffFactor: 1.15,
    pitchJitterCents: 0,
    nearLowpassHz: 14500,
    farLowpassHz: 1800,
    occludedLowpassHz: 680,
    spatial: true,
  },
  fridge_hum: {
    baseVolume: 0.22,
    refDistance: 0.9,
    maxDistance: 6.0,
    rolloffFactor: 1.85,
    pitchJitterCents: 0,
    nearLowpassHz: 6200,
    farLowpassHz: 420,
    occludedLowpassHz: 260,
    spatial: true,
  },
  oldman_window_rain: {
    baseVolume: 0.24,
    refDistance: 2.5,
    maxDistance: 16.0,
    rolloffFactor: 0.95,
    pitchJitterCents: 0,
    nearLowpassHz: 1150,
    farLowpassHz: 640,
    occludedLowpassHz: 420,
    spatial: true,
  },
  library_books_fall: {
    baseVolume: 0.9,
    refDistance: 2.8,
    maxDistance: 24.0,
    rolloffFactor: 0.95,
    pitchJitterCents: 0,
    nearLowpassHz: 15500,
    farLowpassHz: 1100,
    occludedLowpassHz: 520,
    spatial: true,
  },
  inner_monologue: {
    baseVolume: 0.84,
    refDistance: 1,
    maxDistance: 100,
    rolloffFactor: 0,
    pitchJitterCents: 0,
    nearLowpassHz: 18500,
    farLowpassHz: 18500,
    occludedLowpassHz: 18500,
    spatial: false,
  },
};

/**
 * @deprecated Procedural fallbacks have been archived in `legacySynthAudio.ts` and
 * disconnected from active gameplay. Retained as an inert type for backwards compatibility.
 */
export type ProceduralFallbackKind =
  | 'creaking_door'
  | 'floorboard_wood'
  | 'heavy_knock'
  | 'clock_ticking'
  | 'footstep';

export interface FootstepTransientSlice {
  startTime: number;
  duration: number;
  peakRms: number;
}

export interface PlayerFootstepOptions {
  /** Use `/audio/footstep_wood_heavy.mp3` when true; otherwise `/audio/footstep_wood_normal.mp3`. */
  heavy?: boolean;
  /** Floor surface material ('wood' or 'rug') for natural tonal damping. */
  surface?: 'wood' | 'rug';
  /** Quiet / crouched / lantern-off careful walking step. */
  quiet?: boolean;
}

export interface SoundDefinition {
  url?: string;
  profile: AcousticProfileName;
  /** @deprecated Ignored in active gameplay (all live audio uses real decoded `.mp3` buffers). */
  fallback?: ProceduralFallbackKind;
  loop?: boolean;
  volumeScale?: number;
  /** When true, automatically analyzes waveform peaks/onsets into individual one-shot slices. */
  sliceTransients?: boolean;
}

export interface PlaySpatialOptions {
  /** Override audio URL for ad-hoc or newly added `/audio/*.mp3` files. */
  url?: string;
  /** Override semantic acoustic profile. */
  profile?: AcousticProfileName;
  /** Additional gain multiplier on top of profile baseVolume (default 1.0). */
  volumeScale?: number;
  /** Additional pitch shift in cents applied before random jitter (default 0). */
  detuneOffsetCents?: number;
  /** Override pitch jitter in cents (defaults to profile.pitchJitterCents). */
  pitchJitterCents?: number;
  /** Loop playback continuously until stopped. */
  loop?: boolean;
  /** Mark emitter as acoustically occluded (e.g. behind closed door / subfloor). */
  occluded?: boolean;
  /** @deprecated Ignored in active gameplay. */
  fallback?: ProceduralFallbackKind;
}

export interface PlayNonPositionalOptions {
  url?: string;
  profile?: AcousticProfileName;
  volumeScale?: number;
  loop?: boolean;
  detuneOffsetCents?: number;
}

export const DOOR_OPEN_URLS = ['/audio/door_open_1.mp3', '/audio/door_open_2.mp3'] as const;
export const DOOR_CLOSE_URL = '/audio/door_close.mp3';
export const FOOTSTEP_NORMAL_URL = '/audio/footstep_wood_normal.mp3';
export const FOOTSTEP_HEAVY_URL = '/audio/footstep_wood_heavy.mp3';

/**
 * Default registry mapping semantic sound keys to standardized `/audio/*.mp3` files
 * and calibrated 3D HRTF acoustic profiles.
 */
export const SOUND_REGISTRY: Record<string, SoundDefinition> = {
  door_open_1: {
    url: DOOR_OPEN_URLS[0],
    profile: 'creaking_door',
    volumeScale: 1.0,
  },
  door_open_2: {
    url: DOOR_OPEN_URLS[1],
    profile: 'creaking_door',
    volumeScale: 1.0,
  },
  door_close: {
    url: DOOR_CLOSE_URL,
    profile: 'creaking_door',
    volumeScale: 0.22 / ACOUSTIC_PROFILES.creaking_door.baseVolume,
  },
  door_creak: {
    url: DOOR_OPEN_URLS[0],
    profile: 'creaking_door',
    volumeScale: 1.0,
  },
  door_slam: {
    url: '/audio/door_slam_lock.mp3',
    profile: 'heavy_knock',
    volumeScale: 0.72,
  },
  floorboard_plank: {
    url: DOOR_OPEN_URLS[1],
    profile: 'floorboard_wood',
    volumeScale: 0.55,
  },
  stone_dial_grind: {
    url: '/audio/stone_dial_grind.mp3',
    profile: 'floorboard_wood',
    loop: true,
    volumeScale: 1.0,
  },
  puzzle_solved: {
    url: '/audio/puzzle_solved.mp3',
    profile: 'heavy_knock',
    loop: false,
    volumeScale: 0.95,
  },
  footstep_wood_normal: {
    url: FOOTSTEP_NORMAL_URL,
    profile: 'footstep',
    volumeScale: 1.0,
    sliceTransients: true,
  },
  footstep_wood_heavy: {
    url: FOOTSTEP_HEAVY_URL,
    profile: 'footstep',
    volumeScale: 1.0,
    sliceTransients: true,
  },
  npc_footstep: {
    url: FOOTSTEP_NORMAL_URL,
    profile: 'footstep',
    volumeScale: 0.95,
    sliceTransients: true,
  },
  bulb_shatter: {
    url: '/audio/bulb_shatter.mp3',
    profile: 'creaking_door',
    volumeScale: 2.2,
  },
  mirror_jumpscare: {
    url: '/audio/mirror_jumpscare.mp3',
    profile: 'heavy_knock',
  },
  jumpscare_impact: {
    url: '/audio/jumpscare_impact.mp3',
    profile: 'inner_monologue',
    volumeScale: 0.88 / ACOUSTIC_PROFILES.inner_monologue.baseVolume,
  },
  library_books_fall: {
    url: '/audio/library_books_fall.mp3',
    profile: 'library_books_fall',
    loop: false,
    volumeScale: 1.0,
  },
  fireplace_crackle: {
    url: '/audio/fireplace_crackle.mp3',
    profile: 'fireplace_crackle',
    loop: true,
    volumeScale: 1.0,
  },
  water_drip: {
    url: '/audio/water_drip.mp3',
    profile: 'water_drip',
    loop: false,
    volumeScale: 1.0,
  },
  kitchen_clock: {
    url: '/audio/kitchen_clock.mp3',
    profile: 'kitchen_clock',
    loop: false,
    volumeScale: 1.0,
  },
  morse_0930: {
    url: '/audio/morse_0930.mp3',
    profile: 'kitchen_radio',
    loop: false,
    volumeScale: 1.0,
  },
  key_pry_pipe: {
    url: '/audio/key_pry_pipe.mp3',
    profile: 'floorboard_wood',
    loop: false,
    volumeScale: 1.9,
  },
  cabinet_slam: {
    url: '/audio/cabinet_slam.mp3',
    profile: 'heavy_knock',
    loop: false,
    volumeScale: 0.85,
  },
  fridge_hum: {
    url: '/audio/fridge_hum.mp3',
    profile: 'fridge_hum',
    loop: true,
    volumeScale: 1.0,
  },
  oldman_window_rain: {
    url: '/audio/oldman_window_rain.mp3',
    profile: 'oldman_window_rain',
    loop: true,
    volumeScale: 1.0,
  },
  tv_static: {
    url: '/audio/tv_static.mp3',
    profile: 'ambient_drone',
    loop: true,
  },
  ending_theme: {
    url: '/audio/ending_theme.mp3',
    profile: 'inner_monologue',
    loop: false,
    volumeScale: 0.62,
  },
  after_old_man_death: {
    url: '/audio/after_old_man_death.mp3',
    profile: 'inner_monologue',
    loop: true,
    volumeScale: 0.55,
  },
  credits_theme: {
    url: '/audio/credits_theme.mp3',
    profile: 'inner_monologue',
    loop: true,
    volumeScale: 0.68,
  },
  ending2_theme: {
    url: '/audio/ending2_theme.mp3',
    profile: 'inner_monologue',
    loop: false,
    volumeScale: 0.68,
  },
  mental_attack: {
    url: '/audio/mental_attack.mp3',
    profile: 'inner_monologue',
    loop: false,
    volumeScale: 0.85 / ACOUSTIC_PROFILES.inner_monologue.baseVolume,
  },
  mom_mirror_look: {
    url: '/audio/voice/mom/mom_mirror_look.mp3',
    profile: 'npc_voice',
    loop: false,
    volumeScale: 1.0,
  },
};

interface TrackedSpatialEmitter {
  key: string;
  target: THREE.Object3D;
  audio: THREE.PositionalAudio;
  lowpass: BiquadFilterNode;
  profile: AcousticProfile;
  volumeScale: number;
  occluded: boolean;
  lastCutoffHz: number;
  disposed: boolean;
  buffer: AudioBuffer | null;
  loop: boolean;
  startedAtCtxTime: number;
  startOffsetSec: number;
  playbackRate: number;
  sliceDurationSec: number | null;
  pausedByGame: boolean;
  pausedOffsetSec: number;
}

// Pre-allocated scratch vectors for zero-GC per-frame distance & filtering updates
const _listenerWorldPos = new THREE.Vector3();
const _emitterWorldPos = new THREE.Vector3();

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  return trimmed;
}

/**
 * Automatic waveform transient / beat onset analyzer for multi-step footstep recordings.
 *
 * Scans the decoded `AudioBuffer` RMS envelope & positive onset flux (NOT fixed-interval
 * slicing) to extract exact `[startTime, duration]` windows for each individual footstep hit,
 * backtracking cleanly to the heel attack edge and stopping before the next step's onset.
 */
export function analyzeFootstepTransients(buffer: AudioBuffer): FootstepTransientSlice[] {
  const sampleRate = buffer.sampleRate;
  const totalSamples = buffer.length;
  const numChannels = Math.max(1, buffer.numberOfChannels);
  if (totalSamples < Math.floor(sampleRate * 0.04)) {
    return [{ startTime: 0, duration: Math.max(0.05, buffer.duration), peakRms: 1 }];
  }

  const hopSamples = Math.max(1, Math.floor(sampleRate * 0.005)); // 5ms frame hop
  const winSamples = Math.max(hopSamples, Math.floor(sampleRate * 0.012)); // 12ms RMS window
  const frameCount = Math.max(1, Math.floor((totalSamples - winSamples) / hopSamples) + 1);
  const rms = new Float32Array(frameCount);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  let maxRms = 0;
  for (let f = 0; f < frameCount; f++) {
    const startIdx = f * hopSamples;
    const endIdx = Math.min(totalSamples, startIdx + winSamples);
    const count = Math.max(1, endIdx - startIdx);
    let sumSq = 0;
    for (let i = startIdx; i < endIdx; i++) {
      let mono = 0;
      for (let ch = 0; ch < numChannels; ch++) {
        mono += channels[ch][i];
      }
      mono /= numChannels;
      sumSq += mono * mono;
    }
    const val = Math.sqrt(sumSq / count);
    rms[f] = val;
    if (val > maxRms) maxRms = val;
  }

  if (maxRms < 1e-5) {
    return [{ startTime: 0, duration: Math.min(0.32, buffer.duration), peakRms: 0 }];
  }

  // Estimate quiet room-tone noise floor via 20th percentile of frame RMS
  const sorted = Array.from(rms).sort((a, b) => a - b);
  const noiseFloor = Math.max(0.0015, sorted[Math.floor(sorted.length * 0.2)]);
  const dynamicRange = Math.max(1e-4, maxRms - noiseFloor);

  // Adaptive onset threshold & energy-rise flux threshold
  const onsetThreshold = Math.max(
    noiseFloor + dynamicRange * 0.16,
    noiseFloor * 2.5,
    maxRms * 0.13,
  );
  const fluxThreshold = dynamicRange * 0.11;
  const hopSec = hopSamples / sampleRate;
  const minStepGapFrames = Math.max(1, Math.round(0.24 / hopSec)); // 240ms heel+toe lockout
  const maxBacktrackFrames = Math.max(1, Math.round(0.032 / hopSec)); // up to 32ms attack pre-roll

  const onsetFrames: number[] = [];
  let lastTriggerFrame = -minStepGapFrames * 2;

  for (let f = 1; f < frameCount; f++) {
    if (f - lastTriggerFrame < minStepGapFrames) continue;

    const prev = rms[f - 1];
    const prev2 = f >= 2 ? rms[f - 2] : prev;
    const curr = rms[f];
    const flux = curr - Math.min(prev, prev2);

    const crossedUp = curr >= onsetThreshold && prev < onsetThreshold;
    const sharpRise = curr >= onsetThreshold * 0.85 && flux >= fluxThreshold;

    if (crossedUp || sharpRise) {
      // Backtrack cleanly to the exact start of the heel impact transient
      const attackFloor = Math.max(noiseFloor * 1.35, onsetThreshold * 0.22);
      let startF = f;
      const minF = Math.max(0, f - maxBacktrackFrames);
      while (startF > minF && rms[startF - 1] > attackFloor) {
        startF--;
      }
      // Small 5ms cushion before attack rise so the leading edge is never clipped
      startF = Math.max(0, startF - 1);
      onsetFrames.push(startF);
      lastTriggerFrame = f;
    }
  }

  // Build exact [startTime, duration] slices bounded by natural decay tail & next onset
  const slices: FootstepTransientSlice[] = [];
  const minSliceSec = 0.14;
  const maxSliceSec = 0.56;
  const quietHoldFrames = Math.max(2, Math.round(0.035 / hopSec)); // 35ms below tail floor

  for (let k = 0; k < onsetFrames.length; k++) {
    const startF = onsetFrames[k];
    const startTime = clamp(startF * hopSec, 0, Math.max(0, buffer.duration - 0.05));
    const nextStartTime =
      k + 1 < onsetFrames.length
        ? Math.max(startTime + 0.08, onsetFrames[k + 1] * hopSec - 0.012)
        : buffer.duration;

    // Locate the local peak RMS of this specific footstep within the first 160ms
    const peakSearchEndF = Math.min(
      frameCount - 1,
      startF + Math.round(0.16 / hopSec),
      k + 1 < onsetFrames.length ? Math.max(startF + 1, onsetFrames[k + 1] - 2) : frameCount - 1,
    );
    let stepPeakF = startF;
    let stepPeakRms = rms[startF];
    for (let f = startF; f <= peakSearchEndF; f++) {
      if (rms[f] > stepPeakRms) {
        stepPeakRms = rms[f];
        stepPeakF = f;
      }
    }

    // Discard faint handling bumps / non-step noise spikes
    if (stepPeakRms < maxRms * 0.18) {
      continue;
    }

    const tailThreshold = Math.max(noiseFloor * 1.45, stepPeakRms * 0.065);
    const hardEndTime = Math.min(nextStartTime, startTime + maxSliceSec);
    const hardEndF = Math.min(frameCount - 1, Math.floor(hardEndTime / hopSec));
    const tailScanStartF = Math.min(
      hardEndF,
      Math.max(stepPeakF + 2, startF + Math.round(0.095 / hopSec)),
    );

    let endTime = hardEndTime;
    let consecutiveQuiet = 0;
    for (let f = tailScanStartF; f <= hardEndF; f++) {
      if (rms[f] <= tailThreshold) {
        consecutiveQuiet++;
        if (consecutiveQuiet >= quietHoldFrames) {
          // Include a tiny 18ms natural wood resonance margin
          endTime = Math.min(hardEndTime, f * hopSec + 0.018);
          break;
        }
      } else {
        consecutiveQuiet = 0;
      }
    }

    const availableDuration = Math.max(0.06, nextStartTime - startTime);
    const duration = clamp(
      endTime - startTime,
      Math.min(minSliceSec, availableDuration),
      Math.min(maxSliceSec, availableDuration),
    );

    if (duration >= 0.08) {
      slices.push({ startTime, duration, peakRms: stepPeakRms });
    }
  }

  // Graceful fallback if recording is a single continuous hit without silent margins
  if (slices.length === 0) {
    let loudestF = 0;
    for (let f = 1; f < frameCount; f++) {
      if (rms[f] > rms[loudestF]) loudestF = f;
    }
    const startTime = clamp(loudestF * hopSec - 0.035, 0, Math.max(0, buffer.duration - 0.12));
    const duration = clamp(buffer.duration - startTime, 0.12, Math.min(0.45, buffer.duration));
    slices.push({ startTime, duration, peakRms: maxRms });
  }

  return slices;
}

const TRANSIENT_SLICED_URLS = new Set<string>([FOOTSTEP_NORMAL_URL, FOOTSTEP_HEAVY_URL]);

/**
 * True 3D HRTF Spatial Audio Manager built on Three.js `AudioListener` & `PositionalAudio`.
 */
export class SpatialSoundManager {
  private camera: THREE.Camera | null = null;
  private listener: THREE.AudioListener | null = null;
  private masterVolume = 0.85;
  private musicVolume = 0.72;
  private muted = false;

  private readonly registry = new Map<string, SoundDefinition>();
  private readonly bufferCache = new Map<string, AudioBuffer>();
  private readonly largeOnDemandUrls = new Set<string>();
  private readonly pendingLoads = new Map<string, Promise<AudioBuffer | null>>();
  private readonly failedUrls = new Set<string>();
  private readonly transientSlicesByUrl = new Map<string, FootstepTransientSlice[]>();
  private readonly lastSliceIndexByUrl = new Map<string, number>();
  private footstepLeftSide = false;

  private readonly emittersByObject = new Map<THREE.Object3D, Map<string, TrackedSpatialEmitter>>();
  private readonly activeEmitters: TrackedSpatialEmitter[] = [];
  private readonly nonPositionalAudios = new Map<string, THREE.Audio>();
  private readonly nonPositionalUrls = new Map<string, string>();
  private readonly nonPositionalTokens = new Map<string, number>();
  private activeMusicAudio: THREE.Audio | null = null;
  private activeMusicElement: HTMLAudioElement | null = null;
  private musicFadeTimerId: number | null = null;
  private activeMusicKey: string | null = null;
  private activeEndingVariant: 'awakening' | 'denial' | null = null;
  private activeMusicBaseGain = 0.52;
  private endingOutFadeTriggered = false;
  private musicRequestToken = 0;
  private gamePaused = false;
  private sdhCueCallback: ((faCue: string, enCue: string, durationMs?: number) => void) | null = null;
  private lastDoorSdhAt = 0;
  private iosUnlockDone = false;
  private htmlAudioUnlockAttempted = false;
  private gestureListenersInstalled = false;
  private gestureUnlockHandler: (() => void) | null = null;
  private readonly deferredPreloadKeys = new Set<string>();
  private preloadDeferredAll = false;
  private readonly preloadUrlQueue: Array<{ url: string; sliceTransients: boolean }> = [];
  private readonly preloadQueuedUrls = new Set<string>();
  private activePreloadWorkers = 0;
  private readonly audioRunningListeners = new Set<() => void>();
  private audioRunningNotified = false;

  public setSdhCueCallback(
    cb: ((faCue: string, enCue: string, durationMs?: number) => void) | null,
  ): void {
    this.sdhCueCallback = cb;
  }

  private emitSdhCue(faCue: string, enCue: string, durationMs = 2400): void {
    this.sdhCueCallback?.(faCue, enCue, durationMs);
  }

  constructor() {
    for (const [key, def] of Object.entries(SOUND_REGISTRY)) {
      this.registry.set(key, { ...def });
    }
    this.installGestureUnlock();
  }

  /**
   * Attaches a `THREE.AudioListener` directly to the active player camera.
   * Safe to call again after scene reloads; cleanly detaches from any previous camera.
   */
  public init(camera: THREE.Camera): void {
    if (
      this.camera === camera &&
      this.listener &&
      this.listener.parent === camera &&
      this.listener.context.state !== 'closed'
    ) {
      this.applyMasterGain();
      return;
    }

    if (this.listener && this.listener.parent) {
      this.listener.parent.remove(this.listener);
    }

    // Ensure Three.js shared AudioContext is live and open before creating AudioListener
    this.ensureOpenSharedAudioContext();

    this.camera = camera;
    this.listener = new THREE.AudioListener();
    this.applyMasterGain();
    camera.add(this.listener);
  }

  public getListener(): THREE.AudioListener | null {
    return this.listener;
  }

  public isInitialized(): boolean {
    return (
      this.listener !== null &&
      this.camera !== null &&
      this.listener.context.state !== 'closed'
    );
  }

  /**
   * Installs passive capture-phase gesture listeners for iOS Safari / mobile WebKit
   * so the very first touch or click unlocks Web Audio hardware playback.
   */
  public installGestureUnlock(): void {
    if (typeof window === 'undefined' || this.gestureListenersInstalled) return;
    this.gestureListenersInstalled = true;

    const handler = () => {
      this.unlock();
    };
    this.gestureUnlockHandler = handler;

    const opts: AddEventListenerOptions = { capture: true, passive: true };
    window.addEventListener('touchstart', handler, opts);
    window.addEventListener('touchend', handler, opts);
    window.addEventListener('pointerdown', handler, opts);
    window.addEventListener('click', handler, opts);
  }

  private removeGestureUnlockListeners(): void {
    if (typeof window === 'undefined' || !this.gestureListenersInstalled || !this.gestureUnlockHandler) {
      return;
    }
    const handler = this.gestureUnlockHandler;
    window.removeEventListener('touchstart', handler, true);
    window.removeEventListener('touchend', handler, true);
    window.removeEventListener('pointerdown', handler, true);
    window.removeEventListener('click', handler, true);
    this.gestureListenersInstalled = false;
    this.gestureUnlockHandler = null;
  }

  private configureIosAudioSession(): void {
    if (typeof navigator === 'undefined') return;
    try {
      const nav = navigator as Navigator & {
        audioSession?: { type?: string };
      };
      if (nav.audioSession && nav.audioSession.type !== 'playback') {
        nav.audioSession.type = 'playback';
      }
    } catch {
      // Ignore browsers without Navigator.audioSession
    }
  }

  private primeHtmlAudioElement(): void {
    if (this.htmlAudioUnlockAttempted || typeof Audio === 'undefined') return;
    this.htmlAudioUnlockAttempted = true;
    try {
      // 1-sample silent PCM WAV data URI to prime HTML5 <audio> playback on iOS WebKit
      const silentEl = new Audio(
        'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA',
      );
      const htmlEl = silentEl as HTMLAudioElement & { playsInline?: boolean };
      htmlEl.playsInline = true;
      silentEl.setAttribute('playsinline', '');
      silentEl.setAttribute('webkit-playsinline', '');
      silentEl.preload = 'auto';
      silentEl.volume = 0.01;
      const playPromise = silentEl.play();
      if (playPromise && typeof playPromise.then === 'function') {
        void playPromise
          .then(() => {
            try {
              silentEl.pause();
              silentEl.removeAttribute('src');
            } catch {
              // Ignore cleanup errors
            }
          })
          .catch(() => {
            this.htmlAudioUnlockAttempted = false;
          });
      }
    } catch {
      this.htmlAudioUnlockAttempted = false;
    }
  }

  public onAudioRunning(listener: () => void): () => void {
    this.audioRunningListeners.add(listener);
    if (this.audioRunningNotified && this.getExistingRunningContext()) {
      try {
        listener();
      } catch {
        // Ignore callback errors
      }
    }
    return () => {
      this.audioRunningListeners.delete(listener);
    };
  }

  private getExistingRunningContext(): AudioContext | null {
    if (this.listener && this.listener.context.state === 'running') {
      return this.listener.context;
    }
    try {
      const existing = THREE.AudioContext.getContext() as unknown as AudioContext;
      if (existing && existing.state === 'running') {
        return existing;
      }
    } catch {
      // Ignore if AudioContext not yet created
    }
    return null;
  }

  private notifyAudioRunningIfReady(ctx: AudioContext | null): void {
    if (!ctx || ctx.state !== 'running') return;
    if (!this.audioRunningNotified) {
      this.audioRunningNotified = true;
      for (const listener of Array.from(this.audioRunningListeners)) {
        try {
          listener();
        } catch {
          // Ignore callback errors
        }
      }
    }
    this.flushDeferredPreloads();
  }

  private flushDeferredPreloads(): void {
    if (!this.preloadDeferredAll && this.deferredPreloadKeys.size === 0) return;
    const keys = this.preloadDeferredAll
      ? undefined
      : Array.from(this.deferredPreloadKeys);
    this.preloadDeferredAll = false;
    this.deferredPreloadKeys.clear();
    this.preload(keys);
  }

  /**
   * Resumes the Web Audio context and plays a 1-sample silent PCM buffer inside
   * a user gesture so iOS Safari unlocks hardware audio playback (even with Silent switch).
   */
  public unlock(): void {
    this.configureIosAudioSession();
    const ctx = this.getAudioContext();

    if (ctx && ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          this.applyMasterGain();
          if (ctx.state === 'running') {
            this.notifyAudioRunningIfReady(ctx);
            if (this.iosUnlockDone) {
              this.removeGestureUnlockListeners();
            }
          }
        })
        .catch(() => {});
    }

    if (ctx && ctx.state !== 'closed' && !this.iosUnlockDone) {
      try {
        const sampleRate = Math.max(8000, Math.min(48000, ctx.sampleRate || 22050));
        const silentBuffer = ctx.createBuffer(1, 1, sampleRate);
        const source = ctx.createBufferSource();
        source.buffer = silentBuffer;
        source.connect(ctx.destination);
        source.onended = () => {
          try {
            source.disconnect();
          } catch {
            // Ignore cleanup errors
          }
          if (ctx.state === 'running') {
            this.iosUnlockDone = true;
            this.removeGestureUnlockListeners();
            this.notifyAudioRunningIfReady(ctx);
          }
        };
        source.start(0);
        if (ctx.state === 'running') {
          this.iosUnlockDone = true;
          this.removeGestureUnlockListeners();
          this.notifyAudioRunningIfReady(ctx);
        }
      } catch {
        // Will retry on next user gesture
      }
    } else if (ctx && ctx.state === 'running') {
      if (this.iosUnlockDone) {
        this.removeGestureUnlockListeners();
      }
      this.notifyAudioRunningIfReady(ctx);
    }

    this.primeHtmlAudioElement();

    if (this.activeMusicElement && this.activeMusicElement.paused && this.activeMusicKey) {
      const musicEl = this.activeMusicElement as HTMLAudioElement & { playsInline?: boolean };
      musicEl.playsInline = true;
      musicEl.setAttribute('playsinline', '');
      musicEl.setAttribute('webkit-playsinline', '');
      musicEl.preload = 'auto';
      void musicEl.play().catch(() => {
        // Ignore if gesture isn't active yet
      });
    }

    this.applyMasterGain();
  }

  public setMasterVolume(volume: number): void {
    this.masterVolume = clamp(volume, 0, 1);
    this.applyMasterGain();
    this.syncActiveMusicElementVolume();
  }

  public setMusicVolume(volume: number): void {
    this.musicVolume = clamp(volume, 0, 1);
    if (this.activeMusicAudio && this.listener) {
      const ctx = this.listener.context;
      const gain = this.activeMusicAudio.gain.gain;
      const target = this.muted ? 0 : this.computeMusicGain(this.activeMusicBaseGain);
      gain.setTargetAtTime(target, ctx.currentTime, 0.12);
    }
    this.syncActiveMusicElementVolume();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMasterGain();
    this.syncActiveMusicElementVolume();
  }

  private computeMusicGain(baseGain: number): number {
    // Compensate for listener masterVolume so music level tracks musicVolume cleanly
    const masterSafe = Math.max(0.15, this.masterVolume);
    return clamp((baseGain * this.musicVolume) / masterSafe, 0, 1.5);
  }

  private computeHtmlMusicVolume(baseGain: number): number {
    if (this.muted) return 0;
    return clamp(baseGain * this.musicVolume * Math.max(0.2, this.masterVolume), 0, 1);
  }

  private syncActiveMusicElementVolume(): void {
    if (!this.activeMusicElement) return;
    if (this.musicFadeTimerId !== null || this.endingOutFadeTriggered) return;
    try {
      this.activeMusicElement.muted = this.muted;
      this.activeMusicElement.volume = this.computeHtmlMusicVolume(this.activeMusicBaseGain);
    } catch {
      // Ignore HTMLAudioElement volume errors
    }
  }

  private applyMasterGain(): void {
    if (this.listener) {
      const ctx = this.listener.context;
      const now = ctx.currentTime;
      const gainParam = this.listener.gain.gain;
      gainParam.cancelScheduledValues(now);
      gainParam.setTargetAtTime(this.muted ? 0 : this.masterVolume, now, 0.03);
    }
  }

  /**
   * Registers or overrides a sound definition in the spatial registry.
   */
  public registerSound(key: string, definition: SoundDefinition): void {
    this.registry.set(key, { ...definition });
  }

  /**
   * Mobile-safe upfront SFX pre-decoder:
   * Decodes only short SFX (< 400KB, plus transient-sliced footstep clips) into `AudioBuffer` cache
   * up front for zero-latency trigger, capped to 2 concurrent decode workers and deferred if
   * AudioContext is still suspended pre-gesture.
   */
  public preload(keys?: string[]): void {
    const runningCtx = this.getExistingRunningContext();
    if (!runningCtx) {
      if (!keys) {
        this.preloadDeferredAll = true;
      } else {
        for (let i = 0; i < keys.length; i++) {
          this.deferredPreloadKeys.add(keys[i]);
        }
      }
      return;
    }

    const targetKeys = keys ?? Array.from(this.registry.keys());
    for (const key of targetKeys) {
      const def = this.registry.get(key);
      const url = normalizeUrl(def?.url);
      if (!url || isAssetKnownMissing(url) || this.bufferCache.has(url)) continue;

      const byteSize = getCachedAssetSize(url);
      const sliceTransients = Boolean(def?.sliceTransients);
      const isShortSfx =
        (byteSize > 0 && byteSize < SHORT_AUDIO_BYTE_LIMIT) ||
        TRANSIENT_SLICED_URLS.has(url) ||
        sliceTransients;

      if (isShortSfx) {
        if (!this.preloadQueuedUrls.has(url)) {
          this.preloadQueuedUrls.add(url);
          this.preloadUrlQueue.push({ url, sliceTransients });
        }
      } else if (byteSize >= SHORT_AUDIO_BYTE_LIMIT) {
        this.largeOnDemandUrls.add(url);
      }
    }

    this.pumpPreloadQueue();
  }

  private pumpPreloadQueue(): void {
    const MAX_WORKERS = 2;
    while (this.activePreloadWorkers < MAX_WORKERS && this.preloadUrlQueue.length > 0) {
      this.activePreloadWorkers += 1;
      void (async () => {
        try {
          while (this.preloadUrlQueue.length > 0) {
            const next = this.preloadUrlQueue.shift();
            if (!next) break;
            this.preloadQueuedUrls.delete(next.url);
            await this.loadAudioBuffer(next.url, next.sliceTransients);
          }
        } finally {
          this.activePreloadWorkers = Math.max(0, this.activePreloadWorkers - 1);
          if (this.preloadUrlQueue.length > 0 && this.activePreloadWorkers < MAX_WORKERS) {
            this.pumpPreloadQueue();
          }
        }
      })();
    }
  }

  /**
   * Returns the decoded AudioBuffer duration in seconds if already cached, else null.
   */
  public getBufferDuration(soundKeyOrUrl: string): number | null {
    const def = this.registry.get(soundKeyOrUrl);
    const url = normalizeUrl(def?.url ?? soundKeyOrUrl);
    if (!url) return null;
    return this.bufferCache.get(url)?.duration ?? null;
  }

  /**
   * Pre-allocates a spatial PositionalAudio emitter + BiquadFilterNode on `targetObject`
   * and triggers buffer decoding/transient slicing upfront so the first playback has zero setup cost.
   */
  public warmSpatialEmitter(
    soundKey: string,
    targetObject: THREE.Object3D,
    profileOverride?: AcousticProfileName,
  ): void {
    if (!this.listener) return;
    const def = this.registry.get(soundKey);
    const profileName: AcousticProfileName = profileOverride ?? def?.profile ?? 'footstep';
    const profile = ACOUSTIC_PROFILES[profileName];
    if (!profile.spatial) return;

    const emitter = this.getOrCreateSpatialEmitter(soundKey, targetObject, profile);
    this.configureSpatialEmitter(emitter, Boolean(def?.loop));

    const url = normalizeUrl(def?.url);
    if (url) {
      const shouldSlice = Boolean(def?.sliceTransients || TRANSIENT_SLICED_URLS.has(url));
      void this.loadAudioBuffer(url, shouldSlice);
    }
  }

  /**
   * Plays a true 3D HRTF spatial sound bound directly to a Three.js `Object3D` mesh/group.
   * Automatically applies distance attenuation, distance-based lowpass air absorption,
   * occlusion muffling, and subtle pitch humanization (±50 cents by default).
   */
  public playOnObject(
    soundKey: string,
    targetObject: THREE.Object3D,
    options?: PlaySpatialOptions,
  ): void {
    if (!this.listener || !this.camera) return;

    const def = this.registry.get(soundKey);
    const profileName: AcousticProfileName = options?.profile ?? def?.profile ?? 'creaking_door';
    const profile = ACOUSTIC_PROFILES[profileName];

    if (!profile.spatial) {
      this.playNonPositional(soundKey, {
        url: options?.url ?? def?.url,
        profile: profileName,
        volumeScale: options?.volumeScale ?? def?.volumeScale,
        loop: options?.loop ?? def?.loop,
        detuneOffsetCents: options?.detuneOffsetCents,
      });
      return;
    }

    this.unlock();

    const url = normalizeUrl(options?.url ?? def?.url);
    if (!url) return;

    const volumeScale = options?.volumeScale ?? def?.volumeScale ?? 1.0;
    const loop = options?.loop ?? def?.loop ?? false;
    const occluded = options?.occluded ?? false;
    const pitchJitterCents = options?.pitchJitterCents ?? profile.pitchJitterCents;
    const detuneOffsetCents = options?.detuneOffsetCents ?? 0;
    const shouldSlice = Boolean(def?.sliceTransients || TRANSIENT_SLICED_URLS.has(url));

    const emitter = this.getOrCreateSpatialEmitter(soundKey, targetObject, profile);
    emitter.profile = profile;
    emitter.volumeScale = volumeScale;
    emitter.occluded = occluded;
    this.configureSpatialEmitter(emitter, loop);

    void this.loadAudioBuffer(url, shouldSlice).then((buffer) => {
      if (!buffer || emitter.disposed || !this.listener) return;
      const slice = !loop && shouldSlice ? this.pickNextTransientSlice(url, buffer) : null;
      this.startEmitterPlayback(
        emitter,
        buffer,
        loop,
        pitchJitterCents,
        detuneOffsetCents,
        slice,
      );
    });
  }

  /**
   * Plays a subtle 3D HRTF door-opening creak directly on a door's `doorLeaf`,
   * randomly picking between `/audio/door_open_1.mp3` and `/audio/door_open_2.mp3`
   * at a realistic quiet volume (~0.18–0.24, refDistance 1.0m, maxDistance 7.0m).
   */
  public playDoorOpen(doorLeaf: THREE.Object3D): void {
    const nowMs = performance.now();
    if (nowMs - this.lastDoorSdhAt > 1200) {
      this.lastDoorSdhAt = nowMs;
      this.emitSdhCue('[صدای جیرجیر لولا]', '[Hinge creaks]', 2200);
    }
    const chosenUrl = DOOR_OPEN_URLS[Math.random() < 0.5 ? 0 : 1];
    const targetVolume = 0.18 + Math.random() * 0.06; // 0.18 – 0.24 subtle creak
    const baseVol = ACOUSTIC_PROFILES.creaking_door.baseVolume;
    this.playOnObject('door_leaf_sfx', doorLeaf, {
      url: chosenUrl,
      profile: 'creaking_door',
      volumeScale: targetVolume / baseVol,
      pitchJitterCents: 36,
    });
  }

  /**
   * Plays a clear, spatialized 3D HRTF door-opening sound anchored at the Living Room
   * exit door during the Act 2 CCTV video (~6.5s), tuned so it reaches the player
   * audibly from behind/side even while facing the TV across the room.
   */
  public playCctvDoorOpen(doorAnchor: THREE.Object3D): void {
    this.lastDoorSdhAt = performance.now();
    this.emitSdhCue('[صدای باز شدن درِ پشت سر]', '[Door creaks open behind you]', 2600);
    const chosenUrl = DOOR_OPEN_URLS[Math.random() < 0.5 ? 0 : 1];
    this.playOnObject('cctv_room_door_open', doorAnchor, {
      url: chosenUrl,
      profile: 'cctv_door_open',
      volumeScale: 1.0,
      pitchJitterCents: 18,
      occluded: false,
    });
  }

  /**
   * Plays `/audio/door_close.mp3` (~0.22 volume) via 3D HRTF `PositionalAudio`
   * attached directly to the door's `doorLeaf` when the door closes/latches.
   */
  public playDoorClose(doorLeaf: THREE.Object3D): void {
    const nowMs = performance.now();
    if (nowMs - this.lastDoorSdhAt > 1200) {
      this.lastDoorSdhAt = nowMs;
      this.emitSdhCue('[صدای بسته شدن در]', '[Door shuts]', 2200);
    }
    const baseVol = ACOUSTIC_PROFILES.creaking_door.baseVolume;
    this.playOnObject('door_leaf_sfx', doorLeaf, {
      url: DOOR_CLOSE_URL,
      profile: 'creaking_door',
      volumeScale: 0.22 / baseVol,
      pitchJitterCents: 28,
    });
  }

  /**
   * Plays a single waveform-transient-extracted wood footstep slice for the player's
   * walking cadence using `/audio/footstep_wood_normal.mp3` or `/audio/footstep_wood_heavy.mp3`
   * at a subtle realistic volume (~0.20–0.26 on hardwood, softly damped on rugs/crouch).
   */
  public playPlayerFootstep(options?: PlayerFootstepOptions): void {
    if (!this.listener || this.muted) return;
    this.unlock();

    const heavy = Boolean(options?.heavy);
    const surface = options?.surface ?? 'wood';
    const quiet = Boolean(options?.quiet);
    const url = heavy ? FOOTSTEP_HEAVY_URL : FOOTSTEP_NORMAL_URL;

    const triggerSlice = (buffer: AudioBuffer) => {
      if (!this.listener || this.muted) return;
      const ctx = this.listener.context;
      const slice = this.pickNextTransientSlice(url, buffer);
      if (!slice) return;

      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      // Subtle organic pitch humanization (±45 cents)
      const jitterCents = (Math.random() * 2 - 1) * 45 + (heavy ? -25 : 10);
      const rate = clamp(Math.pow(2, jitterCents / 1200), 0.88, 1.12);
      src.playbackRate.setValueAtTime(rate, now);

      // Surface tonal shaping: crisp wood vs softly damped Persian rug
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 0.65;
      filter.frequency.setValueAtTime(
        surface === 'rug' ? 1450 : quiet ? 4200 : 8600,
        now,
      );

      // Calibrated subtle realistic footstep volume (0.20–0.26 on wood)
      const baseVol = heavy
        ? 0.23 + Math.random() * 0.03
        : 0.20 + Math.random() * 0.04;
      const surfaceMult = surface === 'rug' ? 0.74 : 1.0;
      const quietMult = quiet ? 0.72 : 1.0;
      const peakGain = clamp(baseVol * surfaceMult * quietMult, 0.11, 0.26);

      const playbackDuration = Math.max(0.06, slice.duration / rate);
      const attackSec = Math.min(0.005, playbackDuration * 0.12);
      const releaseSec = Math.min(0.028, playbackDuration * 0.25);

      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(0.0001, now);
      gainNode.gain.linearRampToValueAtTime(peakGain, now + attackSec);
      gainNode.gain.setValueAtTime(
        peakGain,
        Math.max(now + attackSec, now + playbackDuration - releaseSec),
      );
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + playbackDuration);

      // Subtle alternating left/right stride stereo placement
      this.footstepLeftSide = !this.footstepLeftSide;
      const destInput = this.listener.getInput();

      src.connect(filter);
      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(this.footstepLeftSide ? -0.07 : 0.07, now);
        filter.connect(panner);
        panner.connect(gainNode);
        src.onended = () => {
          try {
            src.disconnect();
            filter.disconnect();
            panner.disconnect();
            gainNode.disconnect();
          } catch {
            // Ignore cleanup errors
          }
        };
      } else {
        filter.connect(gainNode);
        src.onended = () => {
          try {
            src.disconnect();
            filter.disconnect();
            gainNode.disconnect();
          } catch {
            // Ignore cleanup errors
          }
        };
      }

      gainNode.connect(destInput);
      try {
        src.start(now, slice.startTime, slice.duration);
      } catch {
        // Ignore playback races when AudioContext is transitioning
      }
    };

    const cached = this.bufferCache.get(url);
    if (cached) {
      triggerSlice(cached);
      return;
    }

    // Begin async decode & transient analysis (won't block or synthesize fallback)
    void this.loadAudioBuffer(url, true).then((decoded) => {
      if (decoded) {
        triggerSlice(decoded);
      }
    });
  }

  /**
   * Plays a one-shot (or configured) 3D HRTF `PositionalAudio` source anchored to a world `Object3D`.
   */
  public playPositionalSound(
    soundKey: string,
    targetObject: THREE.Object3D,
    options?: PlaySpatialOptions,
  ): void {
    this.playOnObject(soundKey, targetObject, options);
  }

  /**
   * Attaches and starts a looping 3D HRTF PositionalAudio source on a world `Object3D`.
   * Idempotent: if the exact loop is already playing on `targetObject`, does not restart it.
   */
  public attachLoopToObject(
    soundKey: string,
    targetObject: THREE.Object3D,
    options?: Omit<PlaySpatialOptions, 'loop'>,
  ): void {
    const existing = this.emittersByObject.get(targetObject)?.get(soundKey);
    if (existing && !existing.disposed && existing.audio.isPlaying) {
      return;
    }
    this.playOnObject(soundKey, targetObject, { ...options, loop: true });
  }

  /**
   * Plays `/audio/kitchen_clock.mp3` once as a 3D HRTF `PositionalAudio` source on the
   * kitchen clock when solved to `09:30`. Skips any silent lead-in so the heavy initial
   * chime/gong (`دنگ`) hits immediately at startling volume (~0.92), then smoothly
   * attenuates into the subtle, realistic ticking tail (~0.27) for the remainder.
   */
  public playKitchenClockSolved(targetObject: THREE.Object3D): void {
    this.emitSdhCue('[زنگ ساعت به صدا درمی‌آید]', '[Grandfather clock chimes]', 3200);
    if (!this.listener || !this.camera) return;
    this.unlock();

    const def = this.registry.get('kitchen_clock');
    const url = normalizeUrl(def?.url ?? '/audio/kitchen_clock.mp3');
    if (!url) return;

    const profile = ACOUSTIC_PROFILES.kitchen_clock;
    const emitter = this.getOrCreateSpatialEmitter('kitchen_clock', targetObject, profile);
    emitter.profile = profile;
    emitter.volumeScale = 1.0;
    emitter.occluded = false;
    this.configureSpatialEmitter(emitter, false);

    void this.loadAudioBuffer(url, false).then((buffer) => {
      if (!buffer || emitter.disposed || !this.listener) return;

      const onsetOffset = this.findGongOnsetSeconds(buffer);
      const remainingDuration = Math.max(0.5, buffer.duration - onsetOffset);
      this.startEmitterPlayback(
        emitter,
        buffer,
        false,
        0,
        0,
        { startTime: onsetOffset, duration: remainingDuration, peakRms: 1 },
      );

      const ctx = this.listener.context;
      const now = ctx.currentTime;
      const gainParam = emitter.audio.gain.gain;
      const gongVolume = 0.92;
      const tickTailVolume = 0.27;
      const gongHoldSec = Math.min(2.6, remainingDuration * 0.25);
      const settleEndSec = Math.min(6.4, remainingDuration * 0.55);

      gainParam.cancelScheduledValues(now);
      gainParam.setValueAtTime(gongVolume, now);
      gainParam.setValueAtTime(gongVolume, now + gongHoldSec);
      gainParam.exponentialRampToValueAtTime(tickTailVolume, now + settleEndSec);
      gainParam.setValueAtTime(tickTailVolume, now + settleEndSec + 0.02);
    });
  }

  /**
   * Plays `/audio/key_pry_pipe.mp3` (~4.0s realistic metallic prying/fishing sound)
   * via 3D HRTF `PositionalAudio` anchored at the kitchen sink drain pipe.
   */
  public playKeyPryPipe(targetObject: THREE.Object3D, volume = 0.86): void {
    this.emitSdhCue(
      '[صدای اهرم کردن دیلم و بیرون کشیدن کلید از لوله]',
      '[Metallic prying and fishing key from drain pipe]',
      4000,
    );
    if (!this.listener || !this.camera) return;
    this.unlock();

    const baseVol = ACOUSTIC_PROFILES.floorboard_wood.baseVolume;
    this.playOnObject('key_pry_pipe', targetObject, {
      url: '/audio/key_pry_pipe.mp3',
      profile: 'floorboard_wood',
      volumeScale: clamp(volume, 0.1, 1.2) / Math.max(0.01, baseVol),
      pitchJitterCents: 0,
      loop: false,
    });
  }

  /**
   * Plays `/audio/cabinet_slam.mp3` on an individual kitchen cabinet door or drawer
   * with explicit pitch variation (`playbackRate` between `0.85` and `1.15`) and volume variation.
   */
  public playCabinetSlam(
    targetObject: THREE.Object3D,
    options?: { playbackRate?: number; volume?: number },
  ): void {
    if (!this.listener || !this.camera) return;
    this.unlock();

    const def = this.registry.get('cabinet_slam');
    const url = normalizeUrl(def?.url ?? '/audio/cabinet_slam.mp3');
    if (!url) return;

    const rate = clamp(options?.playbackRate ?? 0.85 + Math.random() * 0.3, 0.85, 1.15);
    const targetVol = clamp(options?.volume ?? 0.62 + Math.random() * 0.32, 0.2, 1.25);
    const profile = ACOUSTIC_PROFILES.heavy_knock;

    const emitter = this.getOrCreateSpatialEmitter('cabinet_slam', targetObject, profile);
    emitter.profile = profile;
    emitter.volumeScale = targetVol / Math.max(0.01, profile.baseVolume);
    emitter.occluded = false;
    this.configureSpatialEmitter(emitter, false);

    void this.loadAudioBuffer(url, false).then((buffer) => {
      if (!buffer || emitter.disposed || !this.listener) return;
      const detuneCents = 1200 * Math.log2(rate);
      this.startEmitterPlayback(emitter, buffer, false, 0, detuneCents, null);
    });
  }

  /**
   * Plays realistic 3D wooden cabinet door hinge creak on open or soft wood latch thud on close.
   */
  public playKitchenCabinetToggle(targetObject: THREE.Object3D, opening: boolean): void {
    if (!this.listener || !this.camera) return;
    this.unlock();
    if (opening) {
      const chosenUrl = DOOR_OPEN_URLS[Math.random() < 0.5 ? 0 : 1];
      const baseVol = ACOUSTIC_PROFILES.creaking_door.baseVolume;
      this.playOnObject('kitchen_cab_sfx', targetObject, {
        url: chosenUrl,
        profile: 'creaking_door',
        volumeScale: (0.19 + Math.random() * 0.05) / baseVol,
        pitchJitterCents: 45,
        detuneOffsetCents: 185,
      });
    } else {
      const baseVol = ACOUSTIC_PROFILES.creaking_door.baseVolume;
      this.playOnObject('kitchen_cab_sfx', targetObject, {
        url: DOOR_CLOSE_URL,
        profile: 'creaking_door',
        volumeScale: (0.24 + Math.random() * 0.05) / baseVol,
        pitchJitterCents: 36,
        detuneOffsetCents: 165,
      });
    }
  }

  /**
   * Plays realistic 3D wooden drawer slide foley on open and soft wooden stop thud on close.
   */
  public playKitchenDrawerSlide(targetObject: THREE.Object3D, opening: boolean): void {
    if (!this.listener || !this.camera) return;
    this.unlock();
    if (opening) {
      const baseVol = ACOUSTIC_PROFILES.floorboard_wood.baseVolume;
      this.playOnObject('kitchen_drawer_sfx', targetObject, {
        url: '/audio/floorboard_open.mp3',
        profile: 'floorboard_wood',
        volumeScale: (0.22 + Math.random() * 0.05) / baseVol,
        pitchJitterCents: 40,
        detuneOffsetCents: 210,
      });
    } else {
      const baseVol = ACOUSTIC_PROFILES.heavy_knock.baseVolume;
      this.playOnObject('kitchen_drawer_sfx', targetObject, {
        url: '/audio/cabinet_slam.mp3',
        profile: 'heavy_knock',
        volumeScale: (0.26 + Math.random() * 0.06) / baseVol,
        pitchJitterCents: 35,
        detuneOffsetCents: 220,
      });
    }
  }

  private rainAmbienceDucked = false;
  private voiceDialogueRainDuckActive = false;
  private rainDuckMultiplier = 1.0;
  private voiceDialogueRainDuckMultiplier = 1.0;

  private getEffectiveRainMultiplier(): number {
    return this.rainDuckMultiplier * this.voiceDialogueRainDuckMultiplier;
  }

  private refreshActiveRainEmitters(rampDurationSec = 0): void {
    const rainMult = this.getEffectiveRainMultiplier();
    const ctx = this.listener?.context ?? null;
    const now = ctx ? ctx.currentTime : 0;

    for (let i = 0; i < this.activeEmitters.length; i++) {
      const emitter = this.activeEmitters[i];
      if (!emitter.disposed && emitter.key === 'oldman_window_rain') {
        const effectiveScale = clamp(emitter.volumeScale * rainMult, 0, 2.0);
        const targetGain = clamp(emitter.profile.baseVolume * effectiveScale, 0, 1.5);
        if (ctx && rampDurationSec > 0.01) {
          try {
            const gainParam = emitter.audio.gain.gain;
            const currentGain = Math.max(0, gainParam.value);
            gainParam.cancelScheduledValues(now);
            gainParam.setValueAtTime(currentGain, now);
            gainParam.linearRampToValueAtTime(targetGain, now + rampDurationSec);
          } catch {
            emitter.audio.setVolume(targetGain);
          }
        } else {
          emitter.audio.setVolume(targetGain);
        }
      }
    }
  }

  /**
   * Ducks or restores the bedroom window rain loop (`oldman_window_rain`) during
   * quiet Act 4 visitor whispers without altering `after_old_man_death.mp3` music volume.
   */
  public setRainAmbienceDucked(ducked: boolean): void {
    if (this.rainAmbienceDucked === ducked) return;
    this.rainAmbienceDucked = ducked;
    this.rainDuckMultiplier = ducked ? 0.5 : 1.0;
    this.refreshActiveRainEmitters(ducked ? 0.25 : 0.4);
  }

  /**
   * Smoothly ducks bedroom window rain (`oldman_window_rain`) down by an additional 50%
   * over ~250ms whenever any voice line (Old Man, Narrator, Mother, or Officer) is speaking,
   * and smoothly restores it over ~400ms once the voice cue ends.
   */
  public setVoiceDialogueRainDucked(active: boolean): void {
    if (this.voiceDialogueRainDuckActive === active) return;
    this.voiceDialogueRainDuckActive = active;
    this.voiceDialogueRainDuckMultiplier = active ? 0.5 : 1.0;
    this.refreshActiveRainEmitters(active ? 0.25 : 0.4);
  }

  /**
   * Smoothly scales the volume of an already-attached spatial loop on `targetObject`.
   */
  public setLoopVolumeOnObject(
    targetObject: THREE.Object3D,
    soundKey: string,
    volumeScale: number,
  ): void {
    const emitter = this.emittersByObject.get(targetObject)?.get(soundKey);
    if (!emitter || emitter.disposed) return;
    const clampedScale = clamp(volumeScale, 0, 2.0);
    if (
      soundKey === 'oldman_window_rain' &&
      Math.abs(clampedScale - emitter.volumeScale) < 0.001
    ) {
      return;
    }
    const effectiveScale =
      soundKey === 'oldman_window_rain'
        ? clampedScale * this.getEffectiveRainMultiplier()
        : clampedScale;
    emitter.volumeScale = clampedScale;
    emitter.audio.setVolume(clamp(emitter.profile.baseVolume * effectiveScale, 0, 1.5));
  }

  /**
   * Triggers the dramatic post-chess Old Man jumpscare impact (`/audio/jumpscare_impact.mp3`)
   * exclusively at high impact volume (~0.88). Never used for ambient weather/thunder.
   */
  public playJumpscareImpact(volume = 0.88): void {
    this.emitSdhCue('[رعد شدید و ضربه ناگهانی]', '[Thunder crash and sudden impact]', 3200);
    const base = ACOUSTIC_PROFILES.inner_monologue.baseVolume;
    this.playNonPositional('jumpscare_impact', {
      url: '/audio/jumpscare_impact.mp3',
      profile: 'inner_monologue',
      volumeScale: clamp(volume, 0.05, 1.0) / base,
      loop: false,
    });
  }

  /**
   * Plays `/audio/jumpscare_impact.mp3` at a very subtle, low-volume distant thunder/rumble
   * level (~0.14–0.18) as a psychological penalty when pulling the wrong library book.
   */
  public playWrongBookPenaltyRumble(volume = 0.16): void {
    this.emitSdhCue('[غرش خفیف رعد در دوردست]', '[Faint distant thunder rumble]', 2200);
    const base = ACOUSTIC_PROFILES.inner_monologue.baseVolume;
    const clampedVol = clamp(volume, 0.12, 0.2);
    this.playNonPositional('wrong_book_rumble', {
      url: '/audio/jumpscare_impact.mp3',
      profile: 'inner_monologue',
      volumeScale: clampedVol / base,
      detuneOffsetCents: -60 + (Math.random() * 2 - 1) * 24,
      loop: false,
    });
  }

  /**
   * Plays `/audio/library_books_fall.mp3` loud and startling via 3D HRTF `PositionalAudio`
   * anchored to the Study bookshelves (~0.85–0.92 peak volume), applying a smooth organic
   * gain fade-out over the final ~1.2–1.8s so it decays naturally into room ambience.
   */
  public playLibraryBooksCollapse(
    targetObject: THREE.Object3D,
    options?: { peakVolume?: number; fadeOutSec?: number },
  ): void {
    this.emitSdhCue('[ریزش سنگین کتاب‌ها از قفسه‌ها]', '[Heavy avalanche of falling books]', 3800);
    if (!this.listener || !this.camera) return;
    this.unlock();

    const def = this.registry.get('library_books_fall');
    const url = normalizeUrl(def?.url ?? '/audio/library_books_fall.mp3');
    if (!url) return;

    const profile = ACOUSTIC_PROFILES.library_books_fall;
    const peakVolume = clamp(options?.peakVolume ?? 0.9, 0.7, 0.96);
    const emitter = this.getOrCreateSpatialEmitter('library_books_fall', targetObject, profile);
    emitter.profile = profile;
    emitter.volumeScale = peakVolume / Math.max(0.01, profile.baseVolume);
    emitter.occluded = false;
    this.configureSpatialEmitter(emitter, false);

    void this.loadAudioBuffer(url, false).then((buffer) => {
      if (!buffer || emitter.disposed || !this.listener) return;

      this.startEmitterPlayback(emitter, buffer, false, 0, 0, null);

      const ctx = this.listener.context;
      const now = ctx.currentTime;
      const duration = Math.max(0.4, buffer.duration);
      const fadeSec = clamp(
        options?.fadeOutSec ?? 1.5,
        Math.min(1.2, duration * 0.35),
        Math.min(1.8, duration * 0.48),
      );
      const fadeStart = now + Math.max(0.08, duration - fadeSec);
      const expEnd = now + Math.max(0.12, duration - 0.04);

      const gainParam = emitter.audio.gain.gain;
      gainParam.cancelScheduledValues(now);
      gainParam.setValueAtTime(peakVolume, now);
      gainParam.setValueAtTime(peakVolume, fadeStart);
      gainParam.exponentialRampToValueAtTime(0.0008, expEnd);
      gainParam.linearRampToValueAtTime(0, now + duration);
    });
  }

  /**
   * Stops a specific (or all) spatial emitters attached to a target `Object3D`
   * and releases any on-demand large (>= 400KB) AudioBuffer if no longer in use.
   */
  public stopLoopOnObject(targetObject: THREE.Object3D, soundKey?: string): void {
    const map = this.emittersByObject.get(targetObject);
    if (!map) return;

    if (soundKey) {
      const emitter = map.get(soundKey);
      if (emitter) {
        emitter.pausedByGame = false;
        emitter.pausedOffsetSec = 0;
        if (emitter.audio.isPlaying) {
          emitter.audio.stop();
        }
      }
      const url = normalizeUrl(this.registry.get(soundKey)?.url);
      if (url) this.releaseLargeBufferIfUnused(url);
      return;
    }

    for (const emitter of map.values()) {
      emitter.pausedByGame = false;
      emitter.pausedOffsetSec = 0;
      if (emitter.audio.isPlaying) {
        emitter.audio.stop();
      }
      const url = normalizeUrl(this.registry.get(emitter.key)?.url);
      if (url) this.releaseLargeBufferIfUnused(url);
    }
  }

  /**
   * Returns true if a specific 3D spatial sound is actively playing (or game-paused mid-clip) on `targetObject`.
   */
  public isSoundPlayingOnObject(soundKey: string, targetObject: THREE.Object3D): boolean {
    const emitter = this.emittersByObject.get(targetObject)?.get(soundKey);
    if (!emitter || emitter.disposed) return false;
    return emitter.audio.isPlaying || emitter.pausedByGame;
  }

  /**
   * Synchronizes all active 3D spatial `PositionalAudio` emitters with the game's pause/resume state
   * by capturing exact playback offset on pause and resuming seamlessly from that timestamp on resume.
   */
  public setPaused(paused: boolean): void {
    if (this.gamePaused === paused) return;
    this.gamePaused = paused;
    const ctx = this.listener?.context ?? null;
    if (!ctx) return;

    const now = ctx.currentTime;
    if (paused) {
      for (let i = 0; i < this.activeEmitters.length; i++) {
        const emitter = this.activeEmitters[i];
        if (emitter.disposed || !emitter.audio.isPlaying || !emitter.buffer) continue;

        const elapsed = Math.max(0, (now - emitter.startedAtCtxTime) * emitter.playbackRate);
        const totalDuration = emitter.sliceDurationSec ?? emitter.buffer.duration;
        let nextOffset = emitter.startOffsetSec + elapsed;
        if (emitter.loop && emitter.buffer.duration > 0) {
          nextOffset = nextOffset % emitter.buffer.duration;
        } else if (nextOffset >= emitter.startOffsetSec + totalDuration - 0.02) {
          // Already finished naturally; no need to resume
          try {
            emitter.audio.stop();
          } catch {
            // Ignore
          }
          continue;
        }

        emitter.pausedByGame = true;
        emitter.pausedOffsetSec = Math.max(0, nextOffset);
        try {
          emitter.audio.stop();
        } catch {
          // Ignore
        }
      }
    } else {
      for (let i = 0; i < this.activeEmitters.length; i++) {
        const emitter = this.activeEmitters[i];
        if (emitter.disposed || !emitter.pausedByGame || !emitter.buffer) continue;

        emitter.pausedByGame = false;
        const resumeOffset = clamp(emitter.pausedOffsetSec, 0, Math.max(0, emitter.buffer.duration - 0.02));
        emitter.audio.setBuffer(emitter.buffer);
        emitter.audio.setLoop(emitter.loop);
        emitter.audio.offset = resumeOffset;
        if (!emitter.loop && emitter.sliceDurationSec !== null) {
          const remaining = emitter.startOffsetSec + emitter.sliceDurationSec - resumeOffset;
          if (remaining <= 0.02) continue;
          emitter.audio.duration = remaining;
          emitter.sliceDurationSec = remaining;
        } else {
          emitter.audio.duration = undefined;
        }
        emitter.audio.setPlaybackRate(emitter.playbackRate);
        emitter.startOffsetSec = resumeOffset;
        emitter.startedAtCtxTime = now;

        try {
          emitter.audio.play();
        } catch {
          // Ignore autoplay resume race
        }
      }
    }
  }

  /**
   * Dynamically updates whether an object's attached spatial sounds are muffled/occluded
   * (e.g., behind a shut door or sealed beneath floorboards).
   */
  public setObjectOccluded(targetObject: THREE.Object3D, occluded: boolean): void {
    const map = this.emittersByObject.get(targetObject);
    if (!map) return;
    for (const emitter of map.values()) {
      emitter.occluded = occluded;
    }
  }

  /**
   * Plays a head-locked non-positional sound (reserved exclusively for `inner_monologue`
   * psychological thoughts/narration).
   */
  public playNonPositional(soundKey: string, options?: PlayNonPositionalOptions): void {
    if (!this.listener) return;
    this.unlock();

    const def = this.registry.get(soundKey);
    const profileName: AcousticProfileName = options?.profile ?? def?.profile ?? 'inner_monologue';
    const profile = ACOUSTIC_PROFILES[profileName];
    const url = normalizeUrl(options?.url ?? def?.url);
    const volumeScale = options?.volumeScale ?? def?.volumeScale ?? 1.0;
    const loop = options?.loop ?? def?.loop ?? false;

    if (!url) return;

    let audio = this.nonPositionalAudios.get(soundKey);
    if (!audio) {
      audio = new THREE.Audio(this.listener);
      this.nonPositionalAudios.set(soundKey, audio);
    }
    this.nonPositionalUrls.set(soundKey, url);

    const token = (this.nonPositionalTokens.get(soundKey) ?? 0) + 1;
    this.nonPositionalTokens.set(soundKey, token);

    const targetAudio = audio;
    void this.loadAudioBuffer(url).then((buffer) => {
      if (!buffer || !this.listener) return;
      if (this.nonPositionalTokens.get(soundKey) !== token) return;
      if (targetAudio.isPlaying) {
        targetAudio.stop();
      }
      targetAudio.setBuffer(buffer);
      targetAudio.setLoop(loop);
      targetAudio.setVolume(clamp(profile.baseVolume * volumeScale, 0, 1.5));
      if (options?.detuneOffsetCents) {
        targetAudio.setPlaybackRate(Math.pow(2, options.detuneOffsetCents / 1200));
      } else {
        targetAudio.setPlaybackRate(1);
      }
      try {
        targetAudio.play();
      } catch {
        // Ignore autoplay race until user gesture unlocks context
      }
    });
  }

  /**
   * Stops a head-locked non-positional sound immediately or with a short fade-out,
   * cancelling any pending in-flight decode request for `soundKey`.
   */
  public stopNonPositional(soundKey: string, fadeOutSec = 0): void {
    const nextToken = (this.nonPositionalTokens.get(soundKey) ?? 0) + 1;
    this.nonPositionalTokens.set(soundKey, nextToken);

    const audio = this.nonPositionalAudios.get(soundKey);
    if (!audio) return;
    const trackedUrl = this.nonPositionalUrls.get(soundKey);

    try {
      if (fadeOutSec > 0.04 && this.listener && audio.isPlaying) {
        const ctx = this.listener.context;
        const now = ctx.currentTime;
        const gainParam = audio.gain.gain;
        gainParam.cancelScheduledValues(now);
        gainParam.setValueAtTime(gainParam.value, now);
        gainParam.linearRampToValueAtTime(0, now + fadeOutSec);
        window.setTimeout(() => {
          if (this.nonPositionalTokens.get(soundKey) !== nextToken) return;
          try {
            if (audio.isPlaying) audio.stop();
          } catch {
            // Ignore cleanup errors
          }
          if (trackedUrl) this.releaseLargeBufferIfUnused(trackedUrl);
        }, Math.ceil(fadeOutSec * 1000) + 40);
        return;
      }
      if (audio.isPlaying) {
        audio.stop();
      }
      if (trackedUrl) this.releaseLargeBufferIfUnused(trackedUrl);
    } catch {
      // Ignore cleanup errors
    }
  }

  /**
   * Tracks the active ending branch ('awakening' vs 'denial') so Ending 1 uses
   * `credits_theme.mp3` exclusively and Ending 2 uses `ending2_theme.mp3` exclusively.
   */
  public setEndingMusicVariant(variant: 'awakening' | 'denial' | null): void {
    this.activeEndingVariant = variant;
  }

  private clearMusicFadeTimer(): void {
    if (this.musicFadeTimerId !== null) {
      window.clearInterval(this.musicFadeTimerId);
      this.musicFadeTimerId = null;
    }
  }

  private rampMusicElementVolume(
    el: HTMLAudioElement,
    targetVol: number,
    fadeDurationSec: number,
    onDone?: () => void,
  ): void {
    this.clearMusicFadeTimer();
    const clampedTarget = clamp(targetVol, 0, 1);
    const startVol = clamp(el.volume, 0, 1);
    const durationMs = Math.max(50, fadeDurationSec * 1000);
    const startMs = performance.now();

    this.musicFadeTimerId = window.setInterval(() => {
      const t = clamp((performance.now() - startMs) / durationMs, 0, 1);
      try {
        el.muted = this.muted;
        el.volume = clamp(startVol + (clampedTarget - startVol) * t, 0, 1);
      } catch {
        // Ignore volume assignment error
      }
      if (t >= 1) {
        this.clearMusicFadeTimer();
        onDone?.();
      }
    }, 40);
  }

  /**
   * Smoothly fades in a non-positional music track (e.g. `/audio/ending_theme.mp3`,
   * `/audio/credits_theme.mp3`, `/audio/ending2_theme.mp3`, `/audio/after_old_man_death.mp3`)
   * using a cached `Blob` URL (`URL.createObjectURL`) via `HTMLAudioElement` so decoded PCM RAM
   * never spikes on mobile Safari/Android devices.
   */
  public fadeInMusic(
    soundKeyOrUrl: string,
    options?: {
      targetVolume?: number;
      fadeDurationSec?: number;
      fadeOutPrevSec?: number;
      loop?: boolean;
      fallbackUrl?: string;
    },
  ): void {
    this.unlock();
    this.applyMasterGain();

    const effectiveKey = soundKeyOrUrl;

    const def = this.registry.get(effectiveKey);
    const primaryUrl = normalizeUrl(def?.url ?? effectiveKey);
    const fallbackUrl = normalizeUrl(options?.fallbackUrl);
    const targetVolume = clamp(options?.targetVolume ?? 0.52, 0, 1);
    const fadeDurationSec = Math.max(0.1, options?.fadeDurationSec ?? 3.0);
    const fadeOutPrevSec = Math.max(0, options?.fadeOutPrevSec ?? 0);
    const isEndingTheme = effectiveKey === 'ending_theme' || effectiveKey === 'ending2_theme';
    const loop = isEndingTheme ? false : (options?.loop ?? def?.loop ?? true);

    if (!primaryUrl && !fallbackUrl) return;

    // If the exact requested track is already playing, smoothly adjust volume without restarting.
    if (
      this.activeMusicKey === effectiveKey &&
      this.activeMusicElement &&
      !this.activeMusicElement.paused
    ) {
      this.setMusicTargetVolume(targetVolume, fadeDurationSec);
      return;
    }

    this.stopMusic(fadeOutPrevSec);
    const token = ++this.musicRequestToken;
    this.activeMusicKey = effectiveKey;
    this.activeMusicBaseGain = targetVolume;
    this.endingOutFadeTriggered = false;

    const chosenUrl =
      (primaryUrl && !isAssetKnownMissing(primaryUrl) ? primaryUrl : null) ??
      (fallbackUrl && !isAssetKnownMissing(fallbackUrl) ? fallbackUrl : null) ??
      primaryUrl ??
      fallbackUrl;

    if (!chosenUrl || token !== this.musicRequestToken) return;

    const blobSrc = getCachedAssetBlobUrl(chosenUrl) ?? chosenUrl;
    const el = new Audio(blobSrc);
    const htmlEl = el as HTMLAudioElement & { playsInline?: boolean };
    htmlEl.playsInline = true;
    el.setAttribute('playsinline', '');
    el.setAttribute('webkit-playsinline', '');
    el.preload = 'auto';
    el.loop = loop;
    el.muted = this.muted;
    el.volume = 0;

    if (isEndingTheme) {
      el.addEventListener('timeupdate', () => {
        if (this.activeMusicElement !== el || this.endingOutFadeTriggered) return;
        if (!Number.isFinite(el.duration) || el.duration <= Math.max(6, fadeDurationSec + 2.5)) {
          return;
        }
        const remaining = el.duration - el.currentTime;
        if (remaining > 0.08 && remaining <= 2.2) {
          this.endingOutFadeTriggered = true;
          this.rampMusicElementVolume(el, 0, Math.max(0.5, remaining - 0.05));
        }
      });
      el.addEventListener('ended', () => {
        if (this.activeMusicElement !== el) return;
        this.clearMusicFadeTimer();
        this.activeMusicElement = null;
        this.activeMusicKey = null;
        this.endingOutFadeTriggered = false;
      });
    }

    if (fallbackUrl && chosenUrl !== fallbackUrl) {
      el.onerror = () => {
        if (this.activeMusicElement !== el) return;
        const fallbackBlobSrc = getCachedAssetBlobUrl(fallbackUrl) ?? fallbackUrl;
        el.onerror = null;
        el.src = fallbackBlobSrc;
        void el.play().catch(() => {});
      };
    }

    this.activeMusicElement = el;
    const destVol = this.computeHtmlMusicVolume(this.activeMusicBaseGain);
    this.rampMusicElementVolume(el, destVol, fadeDurationSec);
    void el.play().catch(() => {
      // Ignore autoplay error if context is locked
    });
  }

  /**
   * Smoothly ducks or raises the active background music track's target volume
   * without interrupting continuous playback.
   */
  public setMusicTargetVolume(targetVolume: number, fadeDurationSec = 1.6): void {
    const clamped = clamp(targetVolume, 0, 1);
    this.activeMusicBaseGain = clamped;
    const dur = Math.max(0.05, fadeDurationSec);

    if (this.activeMusicElement) {
      const destVol = this.computeHtmlMusicVolume(clamped);
      this.rampMusicElementVolume(this.activeMusicElement, destVol, dur);
    }

    if (!this.activeMusicAudio || !this.listener) return;

    const ctx = this.listener.context;
    const now = ctx.currentTime;
    const destGain = this.muted ? 0 : this.computeMusicGain(clamped);
    const gainParam = this.activeMusicAudio.gain.gain;
    try {
      gainParam.cancelScheduledValues(now);
      gainParam.setValueAtTime(gainParam.value, now);
      gainParam.linearRampToValueAtTime(destGain, now + dur);
    } catch {
      // Ignore scheduling error if node was disconnected
    }
  }

  /**
   * Stops the active music track immediately or with a smooth fade-out.
   */
  public stopMusic(fadeOutSec = 0): void {
    this.musicRequestToken += 1;
    this.activeMusicKey = null;
    this.endingOutFadeTriggered = false;
    this.clearMusicFadeTimer();

    const currentEl = this.activeMusicElement;
    this.activeMusicElement = null;
    if (currentEl) {
      if (fadeOutSec > 0.05 && !currentEl.paused) {
        const startVol = clamp(currentEl.volume, 0, 1);
        const durationMs = Math.max(50, fadeOutSec * 1000);
        const startMs = performance.now();
        const fadeOutTimer = window.setInterval(() => {
          const t = clamp((performance.now() - startMs) / durationMs, 0, 1);
          try {
            currentEl.volume = clamp(startVol * (1 - t), 0, 1);
          } catch {
            // Ignore
          }
          if (t >= 1) {
            window.clearInterval(fadeOutTimer);
            try {
              currentEl.pause();
              currentEl.removeAttribute('src');
              currentEl.load();
            } catch {
              // Ignore cleanup error
            }
          }
        }, 40);
      } else {
        try {
          currentEl.pause();
          currentEl.removeAttribute('src');
          currentEl.load();
        } catch {
          // Ignore cleanup error
        }
      }
    }

    const current = this.activeMusicAudio;
    this.activeMusicAudio = null;
    if (!current) return;

    try {
      if (fadeOutSec > 0.05 && this.listener && current.isPlaying) {
        const ctx = this.listener.context;
        const now = ctx.currentTime;
        const gainParam = current.gain.gain;
        gainParam.cancelScheduledValues(now);
        gainParam.setValueAtTime(gainParam.value, now);
        gainParam.linearRampToValueAtTime(0, now + fadeOutSec);
        window.setTimeout(() => {
          try {
            if (current.isPlaying) current.stop();
            current.disconnect();
          } catch {
            // Ignore cleanup errors
          }
        }, Math.ceil(fadeOutSec * 1000) + 60);
        return;
      }
      if (current.isPlaying) current.stop();
      current.disconnect();
    } catch {
      // Ignore cleanup errors
    }
  }

  /**
   * Performs a rapid exponential fade-out (~0.5s–0.7s) of all active soundManager
   * audio paired with a brief dark acoustic reverb/echo decay tail into dead silence,
   * avoiding any harsh 0/1 cutoff click (used for the Eternal Loop lantern extinguish).
   */
  public fadeOutAllWithReverbTail(fadeSec = 0.62, tailSec = 1.85): void {
    if (!this.listener) return;
    const ctx = this.listener.context;
    const now = ctx.currentTime;
    const safeFade = clamp(fadeSec, 0.35, 1.2);
    const safeTail = clamp(tailSec, 0.8, 3.2);

    // 1. Exponentially ramp down the active listener bus & music without harsh step cuts
    this.stopMusic(safeFade);
    const listenerGain = this.listener.gain.gain;
    const currentGain = Math.max(0.0002, listenerGain.value || this.masterVolume);
    listenerGain.cancelScheduledValues(now);
    listenerGain.setValueAtTime(currentGain, now);
    listenerGain.exponentialRampToValueAtTime(0.0001, now + safeFade);
    listenerGain.setValueAtTime(0, now + safeFade + 0.02);

    // 2. Synthesize a brief dark cavernous reverb tail & muffled lantern-snuff echo
    if (!this.muted && this.masterVolume > 0.01) {
      try {
        const sr = ctx.sampleRate;
        const irLen = Math.floor(sr * safeTail);
        const irBuf = ctx.createBuffer(2, irLen, sr);
        for (let ch = 0; ch < 2; ch++) {
          const out = irBuf.getChannelData(ch);
          let lp = 0;
          for (let i = 0; i < irLen; i++) {
            const t = i / irLen;
            const decay = Math.pow(1 - t, 3.4);
            const white = Math.random() * 2 - 1;
            // Progressive high-frequency air damping inside dark room tail
            const coeff = 0.32 * (1 - t * 0.72) + 0.04;
            lp += coeff * (white - lp);
            out[i] = lp * decay;
          }
        }

        const convolver = ctx.createConvolver();
        convolver.buffer = irBuf;

        // Short muffled lantern-snuff + room-tone transient feeding the dark reverb
        const excLen = Math.floor(sr * 0.24);
        const excBuf = ctx.createBuffer(1, excLen, sr);
        const excData = excBuf.getChannelData(0);
        for (let i = 0; i < excLen; i++) {
          const t = i / sr;
          const click = Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t * 36) * 0.42;
          const snuff = (Math.random() * 2 - 1) * Math.exp(-t * 16) * 0.35;
          const lowRoom = Math.sin(2 * Math.PI * 64 * t) * Math.exp(-t * 8.5) * 0.38;
          excData[i] = clamp(click + snuff + lowRoom, -0.95, 0.95);
        }

        const excSource = ctx.createBufferSource();
        excSource.buffer = excBuf;

        const darkFilter = ctx.createBiquadFilter();
        darkFilter.type = 'lowpass';
        darkFilter.Q.value = 0.8;
        darkFilter.frequency.setValueAtTime(1650, now);
        darkFilter.frequency.exponentialRampToValueAtTime(220, now + safeTail * 0.85);

        const wetGain = ctx.createGain();
        const peak = clamp(this.masterVolume * 0.42, 0.04, 0.45);
        wetGain.gain.setValueAtTime(peak, now);
        wetGain.gain.exponentialRampToValueAtTime(0.0001, now + safeTail);
        wetGain.gain.setValueAtTime(0, now + safeTail + 0.02);

        excSource.connect(convolver);
        convolver.connect(darkFilter);
        darkFilter.connect(wetGain);
        wetGain.connect(ctx.destination);

        excSource.start(now);
        excSource.stop(now + 0.25);

        window.setTimeout(() => {
          try {
            excSource.disconnect();
            convolver.disconnect();
            darkFilter.disconnect();
            wetGain.disconnect();
          } catch {
            // Ignore cleanup errors
          }
        }, Math.ceil((safeTail + 0.15) * 1000));
      } catch {
        // Ignore if audio context is unavailable
      }
    }

    // 3. Stop active spatial emitters cleanly once the exponential fade reaches silence
    window.setTimeout(() => {
      for (let i = 0; i < this.activeEmitters.length; i++) {
        const emitter = this.activeEmitters[i];
        if (!emitter.disposed && emitter.audio.isPlaying) {
          try {
            emitter.audio.stop();
          } catch {
            // Ignore stop error
          }
        }
      }
      for (const audio of this.nonPositionalAudios.values()) {
        if (audio.isPlaying) {
          try {
            audio.stop();
          } catch {
            // Ignore stop error
          }
        }
      }
    }, Math.ceil(safeFade * 1000) + 40);
  }

  /**
   * Per-frame acoustic update (zero allocations).
   * Modulates each active 3D emitter's lowpass cutoff frequency smoothly based on
   * real-time distance to the player's camera and occlusion state (air absorption).
   */
  public update(_dt: number): void {
    if (!this.camera || !this.listener || this.activeEmitters.length === 0) return;

    const ctx = this.listener.context;
    const now = ctx.currentTime;
    this.camera.getWorldPosition(_listenerWorldPos);

    for (let i = 0; i < this.activeEmitters.length; i++) {
      const emitter = this.activeEmitters[i];
      if (emitter.disposed || !emitter.audio.isPlaying) continue;

      emitter.audio.getWorldPosition(_emitterWorldPos);
      const distance = _listenerWorldPos.distanceTo(_emitterWorldPos);
      const targetCutoffHz = this.computeCutoffFrequency(emitter.profile, distance, emitter.occluded);

      if (Math.abs(targetCutoffHz - emitter.lastCutoffHz) > 8) {
        emitter.lowpass.frequency.setTargetAtTime(targetCutoffHz, now, 0.055);
        emitter.lastCutoffHz = targetCutoffHz;
      }
    }
  }

  /**
   * Cleanly detaches and disposes all spatial audio nodes mounted anywhere under `root`
   * (including child meshes like planks, door leaves, or NPC groups).
   */
  public detachFromObject(root: THREE.Object3D): void {
    root.traverse((obj) => {
      const map = this.emittersByObject.get(obj);
      if (!map) return;

      for (const emitter of map.values()) {
        this.disposeEmitter(emitter);
      }
      map.clear();
      this.emittersByObject.delete(obj);
    });
  }

  /**
   * Stops all active spatial & non-positional sounds and detaches the AudioListener from the camera.
   * Preserves the shared AudioContext and preloaded AudioBuffer cache across lobby exits.
   */
  public dispose(): void {
    for (let i = this.activeEmitters.length - 1; i >= 0; i--) {
      this.disposeEmitter(this.activeEmitters[i]);
    }
    this.activeEmitters.length = 0;
    this.emittersByObject.clear();

    this.stopMusic(0);
    for (const audio of this.nonPositionalAudios.values()) {
      try {
        if (audio.isPlaying) audio.stop();
        audio.disconnect();
      } catch {
        // Ignore teardown errors when context is already closed
      }
    }
    this.nonPositionalAudios.clear();
    this.nonPositionalUrls.clear();

    this.rainAmbienceDucked = false;
    this.rainDuckMultiplier = 1.0;
    this.voiceDialogueRainDuckActive = false;
    this.voiceDialogueRainDuckMultiplier = 1.0;
    this.activeEndingVariant = null;
    this.activeMusicKey = null;
    this.musicRequestToken += 1;

    if (this.listener && this.listener.parent) {
      this.listener.parent.remove(this.listener);
    }
    this.listener = null;
    this.camera = null;
  }

  private ensureOpenSharedAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      const existing = THREE.AudioContext.getContext() as unknown as AudioContext;
      if (existing && existing.state !== 'closed') {
        return existing;
      }
    } catch {
      // Fall through to creating a fresh context
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      const freshCtx = new AudioCtx();
      THREE.AudioContext.setContext(freshCtx);
      return freshCtx;
    } catch {
      return null;
    }
  }

  private getAudioContext(): AudioContext | null {
    if (this.listener && this.listener.context.state !== 'closed') {
      return this.listener.context;
    }
    return this.ensureOpenSharedAudioContext();
  }

  private getOrCreateSpatialEmitter(
    soundKey: string,
    target: THREE.Object3D,
    profile: AcousticProfile,
  ): TrackedSpatialEmitter {
    let map = this.emittersByObject.get(target);
    if (!map) {
      map = new Map<string, TrackedSpatialEmitter>();
      this.emittersByObject.set(target, map);
    }

    const existing = map.get(soundKey);
    if (existing && !existing.disposed) {
      return existing;
    }

    const listener = this.listener!;
    const positional = new THREE.PositionalAudio(listener);
    positional.name = `spatial_audio_${soundKey}`;

    // True 3D HRTF binaural panning + inverse distance attenuation
    positional.panner.panningModel = 'HRTF';
    positional.setDistanceModel('inverse');
    positional.setRefDistance(profile.refDistance);
    positional.setMaxDistance(profile.maxDistance);
    positional.setRolloffFactor(profile.rolloffFactor);

    // Distance-modulated acoustic lowpass filter (air absorption / room muffling)
    const lowpass = listener.context.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.Q.value = 0.72;
    lowpass.frequency.value = profile.nearLowpassHz;
    positional.setFilter(lowpass);

    target.add(positional);

    const emitter: TrackedSpatialEmitter = {
      key: soundKey,
      target,
      audio: positional,
      lowpass,
      profile,
      volumeScale: 1,
      occluded: false,
      lastCutoffHz: profile.nearLowpassHz,
      disposed: false,
      buffer: null,
      loop: false,
      startedAtCtxTime: 0,
      startOffsetSec: 0,
      playbackRate: 1,
      sliceDurationSec: null,
      pausedByGame: false,
      pausedOffsetSec: 0,
    };

    map.set(soundKey, emitter);
    this.activeEmitters.push(emitter);
    return emitter;
  }

  private configureSpatialEmitter(emitter: TrackedSpatialEmitter, loop: boolean): void {
    const { audio, profile, volumeScale, key } = emitter;
    audio.panner.panningModel = 'HRTF';
    audio.setDistanceModel('inverse');
    audio.setRefDistance(profile.refDistance);
    audio.setMaxDistance(profile.maxDistance);
    audio.setRolloffFactor(profile.rolloffFactor);
    audio.setLoop(loop);
    const effectiveScale =
      key === 'oldman_window_rain'
        ? volumeScale * this.getEffectiveRainMultiplier()
        : volumeScale;
    audio.setVolume(clamp(profile.baseVolume * effectiveScale, 0, 1.5));
  }

  private startEmitterPlayback(
    emitter: TrackedSpatialEmitter,
    buffer: AudioBuffer,
    loop: boolean,
    pitchJitterCents: number,
    detuneOffsetCents: number,
    slice?: FootstepTransientSlice | null,
  ): void {
    const { audio, lowpass, profile } = emitter;
    if (audio.isPlaying) {
      audio.stop();
    }

    audio.setBuffer(buffer);
    audio.setLoop(loop);
    let startOffset = 0;
    let sliceDuration: number | null = null;
    if (slice && !loop) {
      startOffset = slice.startTime;
      sliceDuration = slice.duration;
      audio.offset = startOffset;
      audio.duration = sliceDuration;
    } else {
      audio.offset = 0;
      audio.duration = undefined;
    }

    // Subtle organic pitch humanization using playbackRate for universal browser support
    const jitter = pitchJitterCents > 0 ? (Math.random() * 2 - 1) * pitchJitterCents : 0;
    const totalCents = detuneOffsetCents + jitter;
    const playbackRate = clamp(Math.pow(2, totalCents / 1200), 0.5, 2.0);
    audio.setPlaybackRate(playbackRate);

    emitter.buffer = buffer;
    emitter.loop = loop;
    emitter.startOffsetSec = startOffset;
    emitter.sliceDurationSec = sliceDuration;
    emitter.playbackRate = playbackRate;
    emitter.pausedByGame = false;
    emitter.pausedOffsetSec = startOffset;

    // Initialize lowpass immediately to accurate distance cutoff before starting playback
    if (this.camera && this.listener) {
      this.camera.getWorldPosition(_listenerWorldPos);
      audio.getWorldPosition(_emitterWorldPos);
      const distance = _listenerWorldPos.distanceTo(_emitterWorldPos);
      const initialHz = this.computeCutoffFrequency(profile, distance, emitter.occluded);
      lowpass.frequency.setValueAtTime(initialHz, this.listener.context.currentTime);
      emitter.lastCutoffHz = initialHz;
      emitter.startedAtCtxTime = this.listener.context.currentTime;
    }

    if (this.gamePaused) {
      emitter.pausedByGame = true;
      return;
    }

    try {
      audio.play();
    } catch {
      // Ignore autoplay errors until user gesture unlocks context
    }
  }

  private pickNextTransientSlice(
    url: string,
    buffer: AudioBuffer,
  ): FootstepTransientSlice | null {
    let slices = this.transientSlicesByUrl.get(url);
    if (!slices) {
      slices = analyzeFootstepTransients(buffer);
      this.transientSlicesByUrl.set(url, slices);
    }
    if (slices.length === 0) return null;
    if (slices.length === 1) return slices[0];

    const lastIdx = this.lastSliceIndexByUrl.get(url) ?? -1;
    let idx = Math.floor(Math.random() * slices.length);
    if (idx === lastIdx) {
      idx = (idx + 1 + Math.floor(Math.random() * (slices.length - 1))) % slices.length;
    }
    this.lastSliceIndexByUrl.set(url, idx);
    return slices[idx];
  }

  private findGongOnsetSeconds(buffer: AudioBuffer): number {
    const channel = buffer.getChannelData(0);
    const sampleRate = Math.max(1, buffer.sampleRate);
    const scanSamples = Math.min(channel.length, Math.floor(sampleRate * 5.0));
    let maxPeak = 0;
    for (let i = 0; i < scanSamples; i += 4) {
      const a = Math.abs(channel[i]);
      if (a > maxPeak) maxPeak = a;
    }
    if (maxPeak < 0.005) return 0;

    const threshold = maxPeak * 0.26;
    for (let i = 0; i < scanSamples; i += 4) {
      if (Math.abs(channel[i]) >= threshold) {
        const onsetSec = i / sampleRate;
        return onsetSec > 0.2 ? Math.max(0, onsetSec - 0.025) : 0;
      }
    }
    return 0;
  }

  private computeCutoffFrequency(
    profile: AcousticProfile,
    distance: number,
    occluded: boolean,
  ): number {
    const span = Math.max(0.01, profile.maxDistance - profile.refDistance);
    const t = clamp((distance - profile.refDistance) / span, 0, 1);
    // Exponential perceptual frequency interpolation from nearLowpassHz to farLowpassHz
    const nearLog = Math.log(Math.max(120, profile.nearLowpassHz));
    const farLog = Math.log(Math.max(120, profile.farLowpassHz));
    let cutoffHz = Math.exp(nearLog + (farLog - nearLog) * Math.pow(t, 0.78));

    if (occluded) {
      cutoffHz = Math.min(cutoffHz, profile.occludedLowpassHz * (1 - 0.32 * t));
    }

    if (
      profile === ACOUSTIC_PROFILES.oldman_window_rain &&
      this.getEffectiveRainMultiplier() < 0.99
    ) {
      cutoffHz *= 0.78;
    }

    return clamp(cutoffHz, 220, 20000);
  }

  private async loadAudioBuffer(
    url: string,
    analyzeTransients = false,
  ): Promise<AudioBuffer | null> {
    const shouldAnalyze = analyzeTransients || TRANSIENT_SLICED_URLS.has(url);
    const cached = this.bufferCache.get(url);
    if (cached) {
      if (shouldAnalyze && !this.transientSlicesByUrl.has(url)) {
        this.transientSlicesByUrl.set(url, analyzeFootstepTransients(cached));
      }
      return cached;
    }
    if (this.failedUrls.has(url) || isAssetKnownMissing(url)) {
      this.failedUrls.add(url);
      return null;
    }

    const existingPromise = this.pendingLoads.get(url);
    if (existingPromise) return existingPromise;

    const ctx = this.getAudioContext();
    if (!ctx || ctx.state === 'closed') return null;

    const loadPromise = (async (): Promise<AudioBuffer | null> => {
      try {
        let arrayBuffer = getCachedAssetBytes(url);
        if (!arrayBuffer) {
          const response = await fetch(url);
          if (!response.ok) {
            this.failedUrls.add(url);
            return null;
          }
          const contentType = response.headers.get('content-type') ?? '';
          if (contentType.includes('text/html')) {
            this.failedUrls.add(url);
            return null;
          }
          arrayBuffer = await response.arrayBuffer();
        }
        if (arrayBuffer.byteLength >= SHORT_AUDIO_BYTE_LIMIT && !shouldAnalyze) {
          this.largeOnDemandUrls.add(url);
        }
        const activeCtx = this.getAudioContext() ?? ctx;
        const decoded = await activeCtx.decodeAudioData(arrayBuffer.slice(0));
        this.bufferCache.set(url, decoded);
        if (shouldAnalyze) {
          this.transientSlicesByUrl.set(url, analyzeFootstepTransients(decoded));
        }
        return decoded;
      } catch {
        // Only blacklist decode failures when AudioContext is actively running so
        // suspended iOS WebKit pre-gesture decode rejections don't poison SFX URLs.
        const currentCtx = this.getAudioContext() ?? ctx;
        if (currentCtx.state === 'running') {
          this.failedUrls.add(url);
        }
        return null;
      } finally {
        this.pendingLoads.delete(url);
      }
    })();

    this.pendingLoads.set(url, loadPromise);
    return loadPromise;
  }

  /**
   * Evicts an on-demand decoded large AudioBuffer (>= 400KB) from `bufferCache`
   * once no active emitter or non-positional player is using it, keeping mobile PCM RAM low.
   */
  private releaseLargeBufferIfUnused(url: string): void {
    if (!this.largeOnDemandUrls.has(url) || !this.bufferCache.has(url)) return;

    for (let i = 0; i < this.activeEmitters.length; i++) {
      const em = this.activeEmitters[i];
      if (!em.disposed && em.audio.isPlaying) {
        const emUrl = normalizeUrl(this.registry.get(em.key)?.url);
        if (emUrl === url) return;
      }
    }

    for (const [key, audio] of this.nonPositionalAudios.entries()) {
      if (audio.isPlaying && this.nonPositionalUrls.get(key) === url) {
        return;
      }
    }

    this.bufferCache.delete(url);
  }

  private disposeEmitter(emitter: TrackedSpatialEmitter): void {
    if (emitter.disposed) return;
    emitter.disposed = true;

    try {
      if (emitter.audio.isPlaying) {
        emitter.audio.stop();
      }
      emitter.audio.disconnect();
      emitter.lowpass.disconnect();
    } catch {
      // Ignore already-disconnected nodes
    }

    if (emitter.audio.parent) {
      emitter.audio.parent.remove(emitter.audio);
    }

    const idx = this.activeEmitters.indexOf(emitter);
    if (idx !== -1) {
      this.activeEmitters.splice(idx, 1);
    }

    const url = normalizeUrl(this.registry.get(emitter.key)?.url);
    if (url) {
      this.releaseLargeBufferIfUnused(url);
    }
  }
}

export const soundManager = new SpatialSoundManager();

registerPreloadCompletionTask(() => {
  soundManager.preload();
});
