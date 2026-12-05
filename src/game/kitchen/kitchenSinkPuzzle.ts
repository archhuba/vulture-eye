import { getCachedAssetBytes } from '../core/assetPreloader';
import type { Language } from '../types';
import { KITCHEN_STEP2_COPY } from './kitchenCopy';

export const KEY_PRY_DURATION_SEC = 4.0;

export interface SinkDrainState {
  gratePried: boolean;
  pryingActive: boolean;
  pryingElapsed: number;
  pryingDuration: number;
  stairwellKeyTaken: boolean;
  climaxSurgeActive: boolean;
  climaxSurgeElapsed: number;
}

export interface SinkDrainController {
  readonly state: SinkDrainState;
  getNoToolDialogue: (language: Language) => string;
  tryPryGrate: (hasPryingTool: boolean) => 'missing_tool' | 'pried' | 'already_open';
  startKeyRetrievalSequence: (
    hasPryingTool: boolean,
  ) => 'missing_tool' | 'started' | 'in_progress' | 'already_done';
  takeStairwellKey: (sfxVolume?: number, muted?: boolean) => boolean;
  playPryGrateAudio: (sfxVolume?: number, muted?: boolean) => void;
  playCabinetSlamHit: (
    sfxVolume?: number,
    muted?: boolean,
    playbackRate?: number,
    volumeScale?: number,
  ) => void;
  updatePrying: (dt: number) => boolean;
  updateSurge: (dt: number) => boolean;
  dispose: () => void;
}

/**
 * Isolated controller for the Act 2 Old Kitchen Rusted Sink Drain,
 * ~4.0s Crowbar Key-Retrieval Mini-Sequence (`/audio/key_pry_pipe.mp3`),
 * and Kitchen Climax Staggered Cabinet Slam Surge (`/audio/cabinet_slam.mp3`).
 * Zero retro synth or oscillator audio is used.
 */
export function createSinkDrainController(): SinkDrainController {
  const state: SinkDrainState = {
    gratePried: false,
    pryingActive: false,
    pryingElapsed: 0,
    pryingDuration: KEY_PRY_DURATION_SEC,
    stairwellKeyTaken: false,
    climaxSurgeActive: false,
    climaxSurgeElapsed: 0,
  };

  let audioCtx: AudioContext | null = null;
  let pryBufferPromise: Promise<AudioBuffer | null> | null = null;
  let decodedPryBuffer: AudioBuffer | null = null;
  let cabinetSlamPromise: Promise<AudioBuffer | null> | null = null;
  let decodedCabinetSlamBuffer: AudioBuffer | null = null;
  let activePrySource: AudioBufferSourceNode | null = null;

  const ensureAudio = (): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    if (!audioCtx || audioCtx.state === 'closed') {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      audioCtx = new AudioCtor();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  };

  const decodeAssetBuffer = async (url: string): Promise<AudioBuffer | null> => {
    const ctx = ensureAudio();
    if (!ctx) return null;
    try {
      let arr = getCachedAssetBytes(url);
      if (!arr) {
        const res = await fetch(url);
        if (!res.ok) return null;
        arr = await res.arrayBuffer();
      }
      if (!audioCtx || audioCtx.state === 'closed') return null;
      return await audioCtx.decodeAudioData(arr.slice(0));
    } catch {
      return null;
    }
  };

  const loadPryBuffer = async (): Promise<AudioBuffer | null> => {
    if (decodedPryBuffer) return decodedPryBuffer;
    if (pryBufferPromise) return pryBufferPromise;
    pryBufferPromise = decodeAssetBuffer('/audio/key_pry_pipe.mp3').then((buf) => {
      decodedPryBuffer = buf;
      return buf;
    });
    return pryBufferPromise;
  };

  const loadCabinetSlamBuffer = async (): Promise<AudioBuffer | null> => {
    if (decodedCabinetSlamBuffer) return decodedCabinetSlamBuffer;
    if (cabinetSlamPromise) return cabinetSlamPromise;
    cabinetSlamPromise = decodeAssetBuffer('/audio/cabinet_slam.mp3').then((buf) => {
      decodedCabinetSlamBuffer = buf;
      return buf;
    });
    return cabinetSlamPromise;
  };

  const playPryGrateAudio = (sfxVolume = 0.85, muted = false) => {
    if (muted || sfxVolume <= 0.005) return;
    const ctx = ensureAudio();
    if (!ctx) return;

    const vol = Math.min(1, Math.max(0, sfxVolume));

    const triggerPlayback = (buffer: AudioBuffer) => {
      if (!audioCtx || audioCtx.state === 'closed') return;
      if (activePrySource) {
        try {
          activePrySource.stop();
          activePrySource.disconnect();
        } catch {
          // Ignore already stopped
        }
        activePrySource = null;
      }
      const now = audioCtx.currentTime;
      const src = audioCtx.createBufferSource();
      src.buffer = buffer;
      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.88 * vol, now);
      src.connect(gain);
      gain.connect(audioCtx.destination);
      src.onended = () => {
        if (activePrySource === src) {
          activePrySource = null;
        }
        try {
          src.disconnect();
          gain.disconnect();
        } catch {
          // Ignore
        }
      };
      activePrySource = src;
      src.start(now);
    };

    if (decodedPryBuffer) {
      triggerPlayback(decodedPryBuffer);
      return;
    }

    void loadPryBuffer().then((buf) => {
      if (buf) {
        triggerPlayback(buf);
      }
    });
  };

  const playCabinetSlamHit = (
    sfxVolume = 0.85,
    muted = false,
    playbackRate = 1.0,
    volumeScale = 0.78,
  ) => {
    if (muted || sfxVolume <= 0.005) return;
    const ctx = ensureAudio();
    if (!ctx) return;

    const vol = Math.min(1, Math.max(0, sfxVolume));
    const rate = Math.min(1.15, Math.max(0.85, playbackRate));
    const peakGain = Math.min(1.2, Math.max(0.15, volumeScale * vol));

    const triggerSlam = (buffer: AudioBuffer) => {
      if (!audioCtx || audioCtx.state === 'closed') return;
      const now = audioCtx.currentTime;
      const src = audioCtx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.setValueAtTime(rate, now);
      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(peakGain, now);
      src.connect(gain);
      gain.connect(audioCtx.destination);
      src.onended = () => {
        try {
          src.disconnect();
          gain.disconnect();
        } catch {
          // Ignore
        }
      };
      src.start(now);
    };

    if (decodedCabinetSlamBuffer) {
      triggerSlam(decodedCabinetSlamBuffer);
      return;
    }

    void loadCabinetSlamBuffer().then((buf) => {
      if (buf) {
        triggerSlam(buf);
      }
    });
  };

  const tryPryGrate = (hasPryingTool: boolean) => {
    if (state.gratePried) return 'already_open';
    if (!hasPryingTool) return 'missing_tool';
    state.gratePried = true;
    void loadPryBuffer();
    void loadCabinetSlamBuffer();
    return 'pried';
  };

  const startKeyRetrievalSequence = (
    hasPryingTool: boolean,
  ): 'missing_tool' | 'started' | 'in_progress' | 'already_done' => {
    if (state.stairwellKeyTaken) return 'already_done';
    if (state.pryingActive) return 'in_progress';
    if (!hasPryingTool && !state.gratePried) return 'missing_tool';

    state.pryingActive = true;
    state.pryingElapsed = 0;
    state.pryingDuration = KEY_PRY_DURATION_SEC;
    void loadPryBuffer();
    void loadCabinetSlamBuffer();
    return 'started';
  };

  const takeStairwellKey = (_sfxVolume = 0.85, _muted = false) => {
    if (!state.gratePried || state.stairwellKeyTaken) return false;
    state.pryingActive = false;
    state.stairwellKeyTaken = true;
    state.climaxSurgeActive = true;
    state.climaxSurgeElapsed = 0;
    return true;
  };

  const updatePrying = (dt: number): boolean => {
    if (!state.pryingActive) return false;
    state.pryingElapsed += dt;
    if (state.pryingElapsed >= 1.35 && !state.gratePried) {
      state.gratePried = true;
    }
    if (state.pryingElapsed >= state.pryingDuration) {
      state.pryingElapsed = state.pryingDuration;
      state.pryingActive = false;
      state.gratePried = true;
      state.stairwellKeyTaken = true;
      state.climaxSurgeActive = true;
      state.climaxSurgeElapsed = 0;
      return true;
    }
    return false;
  };

  const updateSurge = (dt: number): boolean => {
    if (!state.climaxSurgeActive) return false;
    state.climaxSurgeElapsed += dt;
    if (state.climaxSurgeElapsed >= 2.5) {
      state.climaxSurgeElapsed = 2.5;
      state.climaxSurgeActive = false;
      return false;
    }
    return true;
  };

  const getNoToolDialogue = (language: Language): string =>
    KITCHEN_STEP2_COPY[language].sinkNoToolLine;

  const dispose = () => {
    if (activePrySource) {
      try {
        activePrySource.stop();
        activePrySource.disconnect();
      } catch {
        // Ignore
      }
      activePrySource = null;
    }
    if (audioCtx) {
      void audioCtx.close().catch(() => {});
      audioCtx = null;
    }
  };

  return {
    state,
    getNoToolDialogue,
    tryPryGrate,
    startKeyRetrievalSequence,
    takeStairwellKey,
    playPryGrateAudio,
    playCabinetSlamHit,
    updatePrying,
    updateSurge,
    dispose,
  };
}
