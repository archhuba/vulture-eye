import * as THREE from 'three';
import { getCachedAssetBlobUrl, getCachedAssetBytes } from './core/assetPreloader';
import type { SubtitlePayload, VoiceSpeaker } from './core/voiceDialogueManager';
import { COPY, translateSubtitleToEnglish } from './localization';
import type { GameSettings, Language, LanternMode, SubtitleState } from './types';

const sharedDecodedBuffers = new Map<string, AudioBuffer>();
const sharedPendingBuffers = new Map<string, Promise<AudioBuffer | null>>();
let sharedNoiseBuffer: AudioBuffer | null = null;
let sharedAudioContextRef: AudioContext | null = null;

function getOrInitSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;

  try {
    const existing = THREE.AudioContext.getContext() as unknown as AudioContext;
    if (existing && existing.state !== 'closed') {
      if (sharedAudioContextRef !== existing) {
        sharedAudioContextRef = existing;
      }
      return existing;
    }
  } catch {
    // Fall through to creating a fresh context
  }

  if (sharedAudioContextRef && sharedAudioContextRef.state !== 'closed') {
    try {
      THREE.AudioContext.setContext(sharedAudioContextRef);
    } catch {
      // Ignore setter error
    }
    return sharedAudioContextRef;
  }

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    const freshCtx = new AudioCtx();
    sharedAudioContextRef = freshCtx;
    sharedDecodedBuffers.clear();
    sharedPendingBuffers.clear();
    sharedNoiseBuffer = null;
    THREE.AudioContext.setContext(freshCtx);
    return freshCtx;
  } catch {
    return null;
  }
}

function formatVoiceSpeakerLabel(speaker: VoiceSpeaker, lang: Language): string {
  switch (speaker) {
    case 'mom':
      return lang === 'fa' ? 'مادر' : 'Mother';
    case 'officer':
      return lang === 'fa' ? 'مأمور پلیس' : 'Police Officer';
    case 'old_man':
      return lang === 'fa' ? 'پیرمرد' : 'The Old Man';
    default:
      return lang === 'fa' ? 'راوی' : 'Narrator';
  }
}

function extractSdhBracketPrefix(sdhText: string): string | undefined {
  const match = sdhText.match(/^\s*(\[[^\]]+\])/);
  return match ? match[1] : undefined;
}

type MusicMode = 'none' | 'lobby' | 'act1';
export type AmbientZone =
  | 'living_room'
  | 'hallway'
  | 'stairwell'
  | 'study'
  | 'kitchen'
  | 'bedroom';

export interface DoorPositionalTarget {
  mesh: THREE.Object3D;
  positional: THREE.PositionalAudio | null;
  refDistance: number;
  rolloffFactor: number;
  maxDistance: number;
}

export interface StoneDialPositionalTarget {
  dialIndex: number;
  mesh: THREE.Object3D;
  positional: THREE.PositionalAudio | null;
  wantActive: boolean;
  rate: number;
  loading: boolean;
  initialOffsetApplied: boolean;
}

export class AudioManager {
  private ctx: AudioContext | null = null;
  private threeListener: THREE.AudioListener | null = null;
  private listenerCamera: THREE.Camera | null = null;
  private doorAudioTargets: DoorPositionalTarget[] = [];
  private defaultDoorAudioTarget: DoorPositionalTarget | null = null;
  private doorCreakBuffer: AudioBuffer | null = null;
  private doorCreakBufferPromise: Promise<AudioBuffer | null> | null = null;
  private cctvDoorCreakSuppressUntil = 0;
  private masterGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private musicDuckGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private lobbyGain: GainNode | null = null;
  private lobbySource: AudioBufferSourceNode | null = null;

  private act1Gain: GainNode | null = null;
  private act1Source: AudioBufferSourceNode | null = null;

  private hallwayGain: GainNode | null = null;
  private hallwaySource: AudioBufferSourceNode | null = null;
  private hallwayFadeTimer: number | null = null;

  private studyGain: GainNode | null = null;
  private studySource: AudioBufferSourceNode | null = null;
  private studyFadeTimer: number | null = null;
  private studyPermanentlyStopped = false;

  private livingIllusionGain: GainNode | null = null;
  private livingIllusionSource: AudioBufferSourceNode | null = null;
  private livingIllusionEl: HTMLAudioElement | null = null;
  private livingIllusionMediaNode: MediaElementAudioSourceNode | null = null;
  private livingIllusionFadeTimer: number | null = null;
  private livingIllusionActive = false;
  private livingIllusionDucked = false;
  private livingIllusionUnlockedByEntry = false;
  private nonEuclideanLivingRoomActive = false;
  private prewarmedUrls = new Set<string>();
  private prewarmPromise: Promise<void> = Promise.resolve();

  private crtCctvGain: GainNode | null = null;
  private crtCctvPanner: PannerNode | null = null;
  private crtCctvSource: AudioBufferSourceNode | null = null;
  private crtCctvOsc: OscillatorNode | null = null;

  private currentAmbientZone: AmbientZone = 'living_room';

  private tvPanner: PannerNode | null = null;
  private tvGain: GainNode | null = null;
  private tvSource: AudioBufferSourceNode | null = null;
  private tvFadeTimer: number | null = null;
  private tvActive = false;
  private tvCoords = new THREE.Vector3(-4.1, 0.9, 4.65);

  private bufferCache = sharedPendingBuffers;
  private decodedBuffers = sharedDecodedBuffers;
  private lastWoodStep = 0;
  private lastRugStep = 0;
  private noiseBuffer: AudioBuffer | null = null;

  // Spatial ambient prop nodes (Samovar simmer, Rocking chair creak)
  private samovarSrc: AudioBufferSourceNode | null = null;
  private samovarPanner: PannerNode | null = null;
  private samovarGain: GainNode | null = null;
  private chairPanner: PannerNode | null = null;
  private chairCreakCooldown = 0;
  private livingRoomAudioStopped = false;

  // Living Room 4-canvas stone dial 3D positional scraping instances (one attached per dial mesh)
  private stoneDialTargets: StoneDialPositionalTarget[] = [];
  private stoneGrindLastSdhAt = 0;

  // Act 2 Study: Faulty Edison Bulb 2 spatial electrical buzz
  private bulbBuzzOsc1: OscillatorNode | null = null;
  private bulbBuzzOsc2: OscillatorNode | null = null;
  private bulbBuzzGain: GainNode | null = null;
  private bulbBuzzPanner: PannerNode | null = null;
  private bulbBuzzActive = false;

  private initialized = false;
  private disposed = false;
  private musicMode: MusicMode = 'none';
  private isPaused = false;
  private voDuckingActive = false;

  private heartbeatAccum = 0;
  private heartbeatPenaltyBoost = 0;
  private heartbeatSilenced = false;
  private endingAmbientGain: GainNode | null = null;
  private endingAmbientStoppers: Array<() => void> = [];
  private subtitleIdCounter = 0;
  private onSubtitle: ((sub: SubtitleState | null) => void) | null = null;
  private subtitleTimer: number | null = null;
  private sdhTimer: number | null = null;
  private activeDialogue: { speaker: string; text: string; forceSubtitle?: boolean } | null = null;
  private activeVoicePayload: SubtitlePayload | null = null;
  private activeSdhCue: string | null = null;
  private lastHeartbeatSdhAt = 0;
  private lastZoneSdhAt = 0;

  private settings: GameSettings;

  constructor(initialSettings: GameSettings) {
    this.settings = { ...initialSettings };
    this.initContextGraphSync();
  }

  public setSubtitleCallback(cb: (sub: SubtitleState | null) => void) {
    this.onSubtitle = cb;
  }

  private isSubtitlesActive(): boolean {
    return (
      this.settings.subtitlesEnabled ||
      this.settings.sdhSubtitles ||
      this.settings.englishSubtitles
    );
  }

  private isForcedSubtitleActive(): boolean {
    return Boolean(
      this.activeVoicePayload?.forceSubtitle ||
        this.activeVoicePayload?.cueId === 'mom_act4_look_mirror' ||
        this.activeDialogue?.forceSubtitle,
    );
  }

  private getSubtitleLanguage(): Language {
    return this.settings.englishSubtitles ? 'en' : this.settings.language;
  }

  private clearSubtitleState() {
    if (this.subtitleTimer !== null) {
      window.clearTimeout(this.subtitleTimer);
      this.subtitleTimer = null;
    }
    if (this.sdhTimer !== null) {
      window.clearTimeout(this.sdhTimer);
      this.sdhTimer = null;
    }
    this.activeDialogue = null;
    this.activeVoicePayload = null;
    this.activeSdhCue = null;
    this.voDuckingActive = false;
    this.updateDuckGain();
    this.onSubtitle?.(null);
  }

  private emitCombinedSubtitle() {
    const forceActive = this.isForcedSubtitleActive();
    if (!this.isSubtitlesActive() && !forceActive) {
      this.onSubtitle?.(null);
      return;
    }

    if (this.activeVoicePayload) {
      const targetLang = this.getSubtitleLanguage();
      const speakerLabel = formatVoiceSpeakerLabel(this.activeVoicePayload.speaker, targetLang);
      const dialogueText =
        targetLang === 'en' ? this.activeVoicePayload.en : this.activeVoicePayload.fa;
      const payloadSdhBracket = extractSdhBracketPrefix(this.activeVoicePayload.sdh);
      const sdhCue = this.settings.sdhSubtitles
        ? (payloadSdhBracket ?? this.activeSdhCue ?? undefined)
        : undefined;
      const forceSubtitle = Boolean(
        this.activeVoicePayload.forceSubtitle ||
          this.activeVoicePayload.cueId === 'mom_act4_look_mirror',
      );

      this.subtitleIdCounter += 1;
      this.onSubtitle?.({
        speaker: speakerLabel,
        text: dialogueText,
        id: this.subtitleIdCounter,
        sdhCue,
        isSdhOnly: false,
        forceSubtitle,
      });
      return;
    }

    if (this.activeDialogue) {
      const display =
        this.getSubtitleLanguage() === 'en'
          ? translateSubtitleToEnglish(this.activeDialogue.speaker, this.activeDialogue.text)
          : this.activeDialogue;
      this.subtitleIdCounter += 1;
      this.onSubtitle?.({
        speaker: display.speaker,
        text: display.text,
        id: this.subtitleIdCounter,
        sdhCue: this.settings.sdhSubtitles ? this.activeSdhCue ?? undefined : undefined,
        isSdhOnly: false,
        forceSubtitle: Boolean(this.activeDialogue.forceSubtitle),
      });
      return;
    }

    if (this.settings.sdhSubtitles && this.activeSdhCue) {
      this.subtitleIdCounter += 1;
      this.onSubtitle?.({
        speaker: '',
        text: this.activeSdhCue,
        id: this.subtitleIdCounter,
        sdhCue: this.activeSdhCue,
        isSdhOnly: true,
      });
      return;
    }

    this.onSubtitle?.(null);
  }

  public updateSettings(next: GameSettings) {
    const prev = this.settings;
    this.settings = { ...next };
    this.applyVolumes();

    if (!this.isSubtitlesActive() && !this.isForcedSubtitleActive()) {
      this.clearSubtitleState();
      return;
    }
    if (!next.sdhSubtitles && this.activeSdhCue) {
      if (this.sdhTimer !== null) {
        window.clearTimeout(this.sdhTimer);
        this.sdhTimer = null;
      }
      this.activeSdhCue = null;
      this.emitCombinedSubtitle();
    } else if (
      (next.englishSubtitles !== prev.englishSubtitles ||
        next.language !== prev.language ||
        next.sdhSubtitles !== prev.sdhSubtitles) &&
      (this.activeDialogue || this.activeVoicePayload)
    ) {
      this.emitCombinedSubtitle();
    }
  }

  private initContextGraphSync(): boolean {
    if (this.disposed) return false;
    if (!this.ctx || this.ctx.state === 'closed') {
      const sharedCtx = getOrInitSharedAudioContext();
      if (!sharedCtx) return false;

      this.ctx = sharedCtx;
      THREE.AudioContext.setContext(this.ctx);
      this.masterGain = this.ctx.createGain();
      this.ambienceGain = this.ctx.createGain();
      this.musicDuckGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.lobbyGain = this.ctx.createGain();
      this.lobbyGain.gain.value = 0;

      this.act1Gain = this.ctx.createGain();
      this.act1Gain.gain.value = 0;

      this.hallwayGain = this.ctx.createGain();
      this.hallwayGain.gain.value = 0;

      this.studyGain = this.ctx.createGain();
      this.studyGain.gain.value = 0;

      this.livingIllusionGain = this.ctx.createGain();
      this.livingIllusionGain.gain.value = 0;

      this.lobbyGain.connect(this.ambienceGain);
      this.act1Gain.connect(this.musicDuckGain);
      this.hallwayGain.connect(this.musicDuckGain);
      this.studyGain.connect(this.musicDuckGain);
      this.livingIllusionGain.connect(this.musicDuckGain);
      this.musicDuckGain.connect(this.ambienceGain);

      this.ambienceGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.buildNoiseBuffer();
      this.startPropSpatialBeds();
      this.initThreePositionalAudio();
      this.applyVolumes();
      this.initialized = true;
    }
    return true;
  }

  private async ensureContext(allowHangingResume = true): Promise<boolean> {
    if (this.disposed) return false;
    if (!this.initContextGraphSync() || !this.ctx) return false;

    if (this.ctx.state === 'suspended') {
      try {
        if (allowHangingResume) {
          await this.ctx.resume();
        } else {
          await Promise.race([
            this.ctx.resume(),
            new Promise<void>((resolve) => window.setTimeout(resolve, 120)),
          ]);
        }
      } catch {
        return false;
      }
    }
    return this.ctx.state === 'running';
  }

  public isContextRunning(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  public async unlockAndStart(): Promise<void> {
    await this.ensureContext(true);
  }

  public async tryStartLobbyTheme(): Promise<boolean> {
    if (this.musicMode === 'act1' || this.disposed) return this.isContextRunning();
    const ready = await this.ensureContext(false);
    if (!ready || this.disposed) return false;
    await this.startLobbyTheme();
    return true;
  }

  public async unlockLobbyAudio(): Promise<boolean> {
    if (this.disposed) return false;
    const ready = await this.ensureContext(true);
    if (!ready || this.disposed) return false;
    if (this.musicMode !== 'act1') {
      void this.startLobbyTheme();
    }
    return true;
  }

  public async startLobbyTheme(): Promise<void> {
    if (this.musicMode === 'act1' || this.disposed) return;
    if (this.musicMode === 'lobby' && this.lobbySource) return;
    this.musicMode = 'lobby';
    const ready = await this.ensureContext(true);
    if (!ready || this.disposed || this.musicMode !== 'lobby') return;

    if (!this.lobbySource) {
      const buffer = await this.loadAudioBuffer('/audio/lobby_theme.mp3');
      if (!buffer || this.disposed || this.musicMode !== 'lobby' || !this.ctx || !this.lobbyGain) {
        return;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.connect(this.lobbyGain);
      src.start(0);
      this.lobbySource = src;
    }

    if (this.ctx && this.lobbyGain) {
      const t = this.ctx.currentTime;
      this.lobbyGain.gain.cancelScheduledValues(t);
      this.lobbyGain.gain.setValueAtTime(this.lobbyGain.gain.value, t);
      this.lobbyGain.gain.linearRampToValueAtTime(0.85, t + 1.1);
    }
  }

  public async prepareDiveCrossfade(): Promise<void> {
    if (this.disposed) return;
    const ready = await this.ensureContext(true);
    if (!ready || this.disposed) return;
    void this.loadAudioBuffer('/audio/act1_ambient.mp3');
    if (this.ctx && this.lobbyGain && this.lobbySource) {
      const t = this.ctx.currentTime;
      this.lobbyGain.gain.cancelScheduledValues(t);
      this.lobbyGain.gain.setValueAtTime(this.lobbyGain.gain.value, t);
      this.lobbyGain.gain.linearRampToValueAtTime(
        Math.min(this.lobbyGain.gain.value, 0.55),
        t + 0.85,
      );
    }
  }

  public async transitionToAct1(fadeDurationSec = 1.05): Promise<void> {
    if (this.disposed) return;
    this.musicMode = 'act1';
    const ready = await this.ensureContext(true);
    if (!ready || this.disposed || this.musicMode !== 'act1' || !this.ctx) return;

    const now = this.ctx.currentTime;

    // Smoothly fade out lobby_theme.mp3 and release its source
    if (this.lobbyGain) {
      this.lobbyGain.gain.cancelScheduledValues(now);
      this.lobbyGain.gain.setValueAtTime(this.lobbyGain.gain.value, now);
      this.lobbyGain.gain.linearRampToValueAtTime(0, now + fadeDurationSec);
    }
    const oldLobby = this.lobbySource;
    if (oldLobby) {
      this.lobbySource = null;
      window.setTimeout(() => {
        try {
          oldLobby.stop();
          oldLobby.disconnect();
        } catch {
          // Ignore already stopped
        }
      }, Math.round(fadeDurationSec * 1000) + 120);
    }

    // Start & fade in act1_ambient.mp3
    if (!this.act1Source) {
      const buffer = await this.loadAudioBuffer('/audio/act1_ambient.mp3');
      if (!buffer || this.disposed || this.musicMode !== 'act1' || !this.ctx || !this.act1Gain) {
        return;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.connect(this.act1Gain);
      src.start(0);
      this.act1Source = src;
    }

    if (this.act1Gain) {
      const t = this.ctx.currentTime;
      const targetAct1 =
        this.currentAmbientZone === 'living_room' && !this.nonEuclideanLivingRoomActive
          ? 0.88
          : 0;
      this.act1Gain.gain.cancelScheduledValues(t);
      this.act1Gain.gain.setValueAtTime(this.act1Gain.gain.value, t);
      this.act1Gain.gain.linearRampToValueAtTime(targetAct1, t + fadeDurationSec * 1.15);
    }
    // Ensure non-living-room ambient loops (hallway / stairwell / study) also start when continuing from a checkpoint
    this.setAmbientZone(this.currentAmbientZone, fadeDurationSec);
    this.updateDuckGain();
  }

  private rampGainSmooth(gainNode: GainNode | null, target: number, fadeDurationSec: number) {
    if (!this.ctx || !gainNode) return;
    const now = this.ctx.currentTime;
    gainNode.gain.cancelScheduledValues(now);
    gainNode.gain.setValueAtTime(gainNode.gain.value, now);
    gainNode.gain.linearRampToValueAtTime(target, now + Math.max(0.05, fadeDurationSec));
  }

  private async fadeInZoneLoop(
    zoneGroup: 'hallway' | 'study',
    url: string,
    targetGain: number,
    fadeDurationSec: number,
  ): Promise<boolean> {
    if (!this.ctx || !this.initialized || this.disposed) return false;
    if (zoneGroup === 'study' && this.studyPermanentlyStopped) return false;

    if (zoneGroup === 'hallway' && this.hallwayFadeTimer !== null) {
      window.clearTimeout(this.hallwayFadeTimer);
      this.hallwayFadeTimer = null;
    }
    if (zoneGroup === 'study' && this.studyFadeTimer !== null) {
      window.clearTimeout(this.studyFadeTimer);
      this.studyFadeTimer = null;
    }

    const gainNode = zoneGroup === 'hallway' ? this.hallwayGain : this.studyGain;
    let src = zoneGroup === 'hallway' ? this.hallwaySource : this.studySource;

    if (!src) {
      const buffer = await this.loadAudioBuffer(url);
      if (!buffer || this.disposed || !this.ctx || !gainNode) return false;

      // Abort if the player left this zone while the buffer was still decoding
      const stillInZone =
        zoneGroup === 'hallway'
          ? this.currentAmbientZone === 'hallway' || this.currentAmbientZone === 'stairwell'
          : this.currentAmbientZone === 'study' && !this.studyPermanentlyStopped;
      if (!stillInZone) return false;

      // Re-check source in case another call created it while awaiting
      src = zoneGroup === 'hallway' ? this.hallwaySource : this.studySource;
      if (!src) {
        src = this.ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;
        src.connect(gainNode);
        src.start(0);
        if (zoneGroup === 'hallway') {
          this.hallwaySource = src;
        } else {
          this.studySource = src;
        }
      }
    }

    this.rampGainSmooth(gainNode, targetGain, fadeDurationSec);
    return true;
  }

  private fadeOutZoneLoop(
    zoneGroup: 'hallway' | 'study',
    fadeDurationSec: number,
  ) {
    if (!this.ctx || this.disposed) return;
    const gainNode = zoneGroup === 'hallway' ? this.hallwayGain : this.studyGain;
    const src = zoneGroup === 'hallway' ? this.hallwaySource : this.studySource;

    if (gainNode) {
      this.rampGainSmooth(gainNode, 0, fadeDurationSec);
    }

    if (!src) return;

    const existingTimer = zoneGroup === 'hallway' ? this.hallwayFadeTimer : this.studyFadeTimer;
    if (existingTimer !== null) {
      window.clearTimeout(existingTimer);
    }

    const timerId = window.setTimeout(() => {
      if (zoneGroup === 'hallway') {
        this.hallwayFadeTimer = null;
        if (
          this.currentAmbientZone !== 'hallway' &&
          this.currentAmbientZone !== 'stairwell' &&
          this.hallwaySource
        ) {
          try {
            this.hallwaySource.stop();
            this.hallwaySource.disconnect();
          } catch {
            // Ignore already stopped
          }
          this.hallwaySource = null;
        }
      } else {
        this.studyFadeTimer = null;
        if (
          (this.currentAmbientZone !== 'study' || this.studyPermanentlyStopped) &&
          this.studySource
        ) {
          try {
            this.studySource.stop();
            this.studySource.disconnect();
          } catch {
            // Ignore already stopped
          }
          this.studySource = null;
        }
      }
    }, Math.round(fadeDurationSec * 1000) + 90);

    if (zoneGroup === 'hallway') {
      this.hallwayFadeTimer = timerId;
    } else {
      this.studyFadeTimer = timerId;
    }
  }

  /**
   * Smoothly crossfades room/zone ambient tracks over ~1.2 seconds as the player
   * moves between Living Room (act1), Hallway / Stairwell, Study, and Kitchen.
   */
  public setAmbientZone(zone: AmbientZone, fadeDurationSec = 1.2) {
    const prevZone = this.currentAmbientZone;
    this.currentAmbientZone = zone;
    if (zone !== prevZone && this.settings.sdhSubtitles) {
      const nowMs = performance.now();
      if (nowMs - this.lastZoneSdhAt > 3500) {
        this.lastZoneSdhAt = nowMs;
        if (zone === 'bedroom') {
          this.showSdhCue(
            '[باران شدید به شیشه می‌کوبد]',
            '[Heavy rain lashes against the window]',
            3000,
          );
        } else if (zone === 'kitchen') {
          this.showSdhCue(
            '[صدای چکهٔ آب و وزوز یخچال]',
            '[Slow water drip and refrigerator hum]',
            2800,
          );
        } else if (zone === 'hallway') {
          this.showSdhCue('[باران شدید و وزش باد در بیرون]', '[Heavy rain and wind outside]', 2800);
        }
      }
    }
    if (!this.ctx || !this.initialized || this.disposed || this.musicMode !== 'act1') {
      return;
    }

    const wantHallway = zone === 'hallway' || zone === 'stairwell';
    const wantStudy = zone === 'study' && !this.studyPermanentlyStopped;

    if (wantHallway) {
      void this.fadeInZoneLoop(
        'hallway',
        '/audio/hallway_ambient.mp3',
        0.86,
        fadeDurationSec,
      ).then((started) => {
        if (
          started &&
          (this.currentAmbientZone === 'hallway' || this.currentAmbientZone === 'stairwell')
        ) {
          this.rampGainSmooth(this.act1Gain, 0, fadeDurationSec);
        }
      });
    } else {
      this.fadeOutZoneLoop('hallway', fadeDurationSec);
    }

    if (wantStudy) {
      void this.fadeInZoneLoop(
        'study',
        '/audio/study_ambient.mp3',
        0.86,
        fadeDurationSec,
      ).then((started) => {
        if (started && this.currentAmbientZone === 'study' && !this.studyPermanentlyStopped) {
          this.rampGainSmooth(this.act1Gain, 0, fadeDurationSec);
        }
      });
    } else {
      this.fadeOutZoneLoop('study', fadeDurationSec);
    }

    if (zone === 'living_room') {
      if (this.nonEuclideanLivingRoomActive) {
        this.rampGainSmooth(this.act1Gain, 0, fadeDurationSec);
        if (this.livingIllusionUnlockedByEntry) {
          void this.startLivingIllusionTheme(fadeDurationSec);
        }
      } else {
        this.rampGainSmooth(this.act1Gain, 0.88, fadeDurationSec);
        if (
          this.livingIllusionActive ||
          this.livingIllusionSource ||
          (this.livingIllusionEl && !this.livingIllusionEl.paused)
        ) {
          void this.fadeOutLivingIllusionTheme(fadeDurationSec);
        }
      }
    } else {
      if (
        this.livingIllusionActive ||
        this.livingIllusionSource ||
        (this.livingIllusionEl && !this.livingIllusionEl.paused)
      ) {
        void this.fadeOutLivingIllusionTheme(fadeDurationSec);
      }
      if (zone === 'kitchen' || zone === 'bedroom') {
        this.rampGainSmooth(this.act1Gain, 0, fadeDurationSec);
      }
    }
  }

  /**
   * Controls whether the Living Room is in the post-Kitchen Non-Euclidean illusion state
   * (suppresses act1_ambient.mp3 so only /audio/living_illusion_theme.mp3 plays).
   */
  public setNonEuclideanLivingRoomActive(active: boolean) {
    this.nonEuclideanLivingRoomActive = active;
    if (!active) {
      this.livingIllusionUnlockedByEntry = false;
    }
    if (!this.ctx || !this.initialized || this.disposed) return;
    if (active) {
      this.rampGainSmooth(this.act1Gain, 0, 0.45);
      this.fadeOutZoneLoop('hallway', 0.45);
      this.fadeOutZoneLoop('study', 0.45);
    } else if (
      this.livingIllusionActive ||
      this.livingIllusionSource ||
      (this.livingIllusionEl && !this.livingIllusionEl.paused)
    ) {
      void this.fadeOutLivingIllusionTheme(0.45);
    }
  }

  public async startLivingIllusionTheme(fadeInSec = 1.0): Promise<void> {
    if (
      this.disposed ||
      !this.nonEuclideanLivingRoomActive ||
      this.currentAmbientZone !== 'living_room'
    ) {
      return;
    }
    this.livingIllusionUnlockedByEntry = true;
    this.livingIllusionActive = true;
    if (this.livingIllusionFadeTimer !== null) {
      window.clearTimeout(this.livingIllusionFadeTimer);
      this.livingIllusionFadeTimer = null;
    }

    const ready = await this.ensureContext(true);
    if (
      !ready ||
      this.disposed ||
      !this.livingIllusionActive ||
      !this.nonEuclideanLivingRoomActive ||
      this.currentAmbientZone !== 'living_room' ||
      !this.ctx ||
      !this.livingIllusionGain
    ) {
      return;
    }

    let streamingStarted = false;
    if (typeof Audio !== 'undefined' && !this.livingIllusionSource) {
      try {
        if (!this.livingIllusionEl) {
          const url =
            getCachedAssetBlobUrl('/audio/living_illusion_theme.mp3') ??
            '/audio/living_illusion_theme.mp3';
          const el = new Audio(url);
          el.crossOrigin = 'anonymous';
          el.loop = true;
          el.preload = 'auto';
          const mediaNode = this.ctx.createMediaElementSource(el);
          mediaNode.connect(this.livingIllusionGain);
          this.livingIllusionEl = el;
          this.livingIllusionMediaNode = mediaNode;
        }
        if (this.livingIllusionEl.paused) {
          try {
            if (this.livingIllusionEl.currentTime > 0 && this.livingIllusionGain.gain.value <= 0.01) {
              this.livingIllusionEl.currentTime = 0;
            }
          } catch {
            // Ignore seek before metadata loaded
          }
          if (!this.isPaused) {
            void this.livingIllusionEl.play().catch(() => {});
          }
        }
        streamingStarted = true;
      } catch {
        // Fallback to WebAudio decoded buffer below
        streamingStarted = false;
      }
    }

    if (!streamingStarted && !this.livingIllusionSource) {
      const buffer = await this.loadAudioBuffer('/audio/living_illusion_theme.mp3');
      if (
        !buffer ||
        this.disposed ||
        !this.livingIllusionActive ||
        !this.nonEuclideanLivingRoomActive ||
        this.currentAmbientZone !== 'living_room' ||
        !this.ctx ||
        !this.livingIllusionGain
      ) {
        return;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.connect(this.livingIllusionGain);
      src.start(0);
      this.livingIllusionSource = src;
    }

    const now = this.ctx.currentTime;
    const targetGain = this.livingIllusionDucked ? 0.54 : 0.86;
    this.livingIllusionGain.gain.cancelScheduledValues(now);
    this.livingIllusionGain.gain.setValueAtTime(this.livingIllusionGain.gain.value, now);
    this.livingIllusionGain.gain.linearRampToValueAtTime(
      targetGain,
      now + Math.max(0.05, fadeInSec),
    );
  }

  public setLivingIllusionThemeDucked(ducked: boolean, fadeDurationSec = 0.55): void {
    this.livingIllusionDucked = ducked;
    if (!this.ctx || this.disposed || !this.livingIllusionGain || !this.livingIllusionActive) {
      return;
    }
    const now = this.ctx.currentTime;
    const targetGain = ducked ? 0.54 : 0.86;
    this.livingIllusionGain.gain.cancelScheduledValues(now);
    this.livingIllusionGain.gain.setValueAtTime(this.livingIllusionGain.gain.value, now);
    this.livingIllusionGain.gain.linearRampToValueAtTime(
      targetGain,
      now + Math.max(0.05, fadeDurationSec),
    );
  }

  public fadeOutLivingIllusionTheme(fadeDurationSec = 1.0): Promise<void> {
    this.livingIllusionActive = false;
    this.livingIllusionDucked = false;
    if (this.livingIllusionFadeTimer !== null) {
      window.clearTimeout(this.livingIllusionFadeTimer);
      this.livingIllusionFadeTimer = null;
    }

    if (!this.ctx || this.disposed) {
      return Promise.resolve();
    }

    if (this.livingIllusionGain) {
      const now = this.ctx.currentTime;
      this.livingIllusionGain.gain.cancelScheduledValues(now);
      this.livingIllusionGain.gain.setValueAtTime(this.livingIllusionGain.gain.value, now);
      this.livingIllusionGain.gain.linearRampToValueAtTime(
        0,
        now + Math.max(0.05, fadeDurationSec),
      );
    }

    return new Promise<void>((resolve) => {
      const waitMs = Math.max(60, Math.round(fadeDurationSec * 1000));
      this.livingIllusionFadeTimer = window.setTimeout(() => {
        this.livingIllusionFadeTimer = null;
        if (!this.livingIllusionActive) {
          if (this.livingIllusionEl) {
            try {
              this.livingIllusionEl.pause();
              this.livingIllusionEl.currentTime = 0;
            } catch {
              // Ignore pause/seek errors
            }
          }
          if (this.livingIllusionSource) {
            try {
              this.livingIllusionSource.stop();
              this.livingIllusionSource.disconnect();
            } catch {
              // Ignore already stopped
            }
            this.livingIllusionSource = null;
          }
        }
        resolve();
      }, waitMs);
    });
  }

  public startCrtCctvHum(x: number, y: number, z: number) {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.disposed) return;
    this.stopCrtCctvHum();

    const now = this.ctx.currentTime;
    const panner = this.createSpatialPanner(x, y, z);
    panner.refDistance = 1.6;
    panner.maxDistance = 12;
    panner.rolloffFactor = 1.3;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.28);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1150;
    filter.Q.value = 1.1;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;

    const humOsc = this.ctx.createOscillator();
    const humGain = this.ctx.createGain();
    humOsc.type = 'sawtooth';
    humOsc.frequency.value = 100;
    humGain.gain.value = 0.08;

    noise.connect(filter);
    filter.connect(gain);
    humOsc.connect(humGain);
    humGain.connect(gain);
    gain.connect(panner);
    panner.connect(this.sfxGain);

    noise.start(now);
    humOsc.start(now);

    this.crtCctvSource = noise;
    this.crtCctvOsc = humOsc;
    this.crtCctvGain = gain;
    this.crtCctvPanner = panner;
  }

  public stopCrtCctvHum() {
    if (this.crtCctvSource) {
      try {
        this.crtCctvSource.stop();
        this.crtCctvSource.disconnect();
      } catch {
        // Ignore
      }
      this.crtCctvSource = null;
    }
    if (this.crtCctvOsc) {
      try {
        this.crtCctvOsc.stop();
        this.crtCctvOsc.disconnect();
      } catch {
        // Ignore
      }
      this.crtCctvOsc = null;
    }
    if (this.crtCctvGain) {
      this.crtCctvGain.disconnect();
      this.crtCctvGain = null;
    }
    if (this.crtCctvPanner) {
      this.crtCctvPanner.disconnect();
      this.crtCctvPanner = null;
    }
  }

  public playCrtStaticGlitch(x?: number, y?: number, z?: number) {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.disposed) return;
    const now = this.ctx.currentTime;
    const dest: AudioNode =
      x !== undefined && y !== undefined && z !== undefined
        ? this.createSpatialPanner(x, y, z)
        : this.sfxGain;
    if (dest !== this.sfxGain) {
      dest.connect(this.sfxGain);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200, now);
    bp.frequency.linearRampToValueAtTime(950, now + 0.3);
    bp.Q.value = 0.9;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(dest);
    src.start(now, Math.random() * 1.8, 0.36);
  }

  public playCrtClick(x?: number, y?: number, z?: number) {
    if (!this.ctx || !this.sfxGain || this.disposed) return;
    const now = this.ctx.currentTime;
    const dest: AudioNode =
      x !== undefined && y !== undefined && z !== undefined
        ? this.createSpatialPanner(x, y, z)
        : this.sfxGain;
    if (dest !== this.sfxGain) {
      dest.connect(this.sfxGain);
    }

    // 1. Crisp heavy mechanical CRT power button snap
    const snap = this.ctx.createOscillator();
    const snapGain = this.ctx.createGain();
    snap.type = 'square';
    snap.frequency.setValueAtTime(1280, now);
    snap.frequency.exponentialRampToValueAtTime(140, now + 0.036);
    snapGain.gain.setValueAtTime(0.001, now);
    snapGain.gain.linearRampToValueAtTime(0.45, now + 0.003);
    snapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    snap.connect(snapGain);
    snapGain.connect(dest);
    snap.start(now);
    snap.stop(now + 0.05);

    // 2. Classic CRT flyback transformer capacitor discharge drop
    const whine = this.ctx.createOscillator();
    const whineGain = this.ctx.createGain();
    whine.type = 'sine';
    whine.frequency.setValueAtTime(4200, now + 0.015);
    whine.frequency.exponentialRampToValueAtTime(220, now + 0.24);
    whineGain.gain.setValueAtTime(0.001, now + 0.015);
    whineGain.gain.linearRampToValueAtTime(0.14, now + 0.028);
    whineGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    whine.connect(whineGain);
    whineGain.connect(dest);
    whine.start(now + 0.015);
    whine.stop(now + 0.28);

    // 3. Subtle tube vacuum thump
    const thump = this.ctx.createOscillator();
    const thumpGain = this.ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(115, now);
    thump.frequency.exponentialRampToValueAtTime(34, now + 0.11);
    thumpGain.gain.setValueAtTime(0.001, now);
    thumpGain.gain.linearRampToValueAtTime(0.32, now + 0.008);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    thump.connect(thumpGain);
    thumpGain.connect(dest);
    thump.start(now);
    thump.stop(now + 0.15);
  }

  /**
   * Fades out and permanently stops the Study ambient loop once the Study door locks.
   */
  public stopStudyAmbient(permanent = true, fadeDurationSec = 1.2) {
    if (permanent) {
      this.studyPermanentlyStopped = true;
    }
    this.fadeOutZoneLoop('study', fadeDurationSec);
  }

  public async startTvStaticLoop(x: number, y: number, z: number): Promise<void> {
    this.tvCoords.set(x, y, z);
    if (this.tvFadeTimer !== null) {
      window.clearTimeout(this.tvFadeTimer);
      this.tvFadeTimer = null;
    }
    if (this.tvActive || this.disposed) return;
    this.tvActive = true;

    const ready = await this.ensureContext();
    if (!ready || !this.tvActive || this.disposed || !this.ctx || !this.ambienceGain) return;

    const buffer = await this.loadAudioBuffer('/audio/tv_static.mp3');
    if (!buffer || !this.tvActive || this.disposed || !this.ctx || !this.ambienceGain) return;

    this.tvPanner = this.createSpatialPanner(
      this.tvCoords.x,
      this.tvCoords.y,
      this.tvCoords.z,
    );
    this.tvGain = this.ctx.createGain();
    this.tvGain.gain.setValueAtTime(0.001, this.ctx.currentTime);
    this.tvGain.gain.linearRampToValueAtTime(0.32, this.ctx.currentTime + 0.18);

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    src.connect(this.tvGain);
    this.tvGain.connect(this.tvPanner);
    this.tvPanner.connect(this.ambienceGain);
    src.start(0);
    this.tvSource = src;
  }

  public fadeOutAndStopTvStatic(fadeSec = 0.35) {
    this.tvActive = false;
    if (this.tvFadeTimer !== null) {
      window.clearTimeout(this.tvFadeTimer);
      this.tvFadeTimer = null;
    }
    if (!this.ctx || !this.tvGain || !this.tvSource) {
      this.stopTvStaticLoop();
      return;
    }

    const src = this.tvSource;
    const gain = this.tvGain;
    const panner = this.tvPanner;
    this.tvSource = null;
    this.tvGain = null;
    this.tvPanner = null;

    const now = this.ctx.currentTime;
    try {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
      gain.gain.linearRampToValueAtTime(0.0001, now + Math.max(0.04, fadeSec));
    } catch {
      // Ignore
    }

    this.tvFadeTimer = window.setTimeout(() => {
      this.tvFadeTimer = null;
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Ignore
      }
      try {
        gain.disconnect();
      } catch {
        // Ignore
      }
      if (panner) {
        try {
          panner.disconnect();
        } catch {
          // Ignore
        }
      }
    }, Math.ceil(fadeSec * 1000) + 60);
  }

  public stopTvStaticLoop() {
    this.tvActive = false;
    if (this.tvFadeTimer !== null) {
      window.clearTimeout(this.tvFadeTimer);
      this.tvFadeTimer = null;
    }
    if (this.tvSource) {
      try {
        this.tvSource.stop();
        this.tvSource.disconnect();
      } catch {
        // Ignore
      }
      this.tvSource = null;
    }
    if (this.tvGain) {
      this.tvGain.disconnect();
      this.tvGain = null;
    }
    if (this.tvPanner) {
      this.tvPanner.disconnect();
      this.tvPanner = null;
    }
  }

  public setPaused(paused: boolean) {
    this.isPaused = paused;
    if (paused) {
      this.stopAllStoneDialGrinds(false);
      if (this.livingIllusionEl && !this.livingIllusionEl.paused) {
        try {
          this.livingIllusionEl.pause();
        } catch {
          // Ignore pause error
        }
      }
    } else if (
      this.livingIllusionActive &&
      this.livingIllusionEl &&
      this.livingIllusionEl.paused &&
      !this.disposed
    ) {
      void this.livingIllusionEl.play().catch(() => {});
    }
    this.updateDuckGain();
  }

  private updateDuckGain() {
    if (!this.ctx || !this.musicDuckGain) return;
    const t = this.ctx.currentTime;
    const target = this.voDuckingActive ? 0.42 : this.isPaused ? 0.55 : 1.0;
    this.musicDuckGain.gain.setTargetAtTime(target, t, this.voDuckingActive ? 0.18 : 0.45);
  }

  public prewarmAudioBuffers(urls: readonly string[]): void {
    if (this.disposed || urls.length === 0) return;
    const pendingList = urls.filter(
      (u) => !this.prewarmedUrls.has(u) && !this.decodedBuffers.has(u),
    );
    if (pendingList.length === 0) return;
    for (const u of pendingList) {
      this.prewarmedUrls.add(u);
    }
    this.prewarmPromise = this.prewarmPromise.then(async () => {
      for (const url of pendingList) {
        if (this.disposed) return;
        await this.loadAudioBuffer(url);
        if (this.disposed) return;
        await new Promise<void>((r) => window.setTimeout(r, 40));
      }
    });
  }

  private async loadAudioBuffer(url: string): Promise<AudioBuffer | null> {
    const existingDecoded = this.decodedBuffers.get(url);
    if (existingDecoded) return existingDecoded;

    const activeCtx = this.ctx && this.ctx.state !== 'closed' ? this.ctx : getOrInitSharedAudioContext();
    if (!activeCtx) return null;

    let pending = this.bufferCache.get(url);
    if (!pending) {
      pending = (async () => {
        try {
          let arrayBuf = getCachedAssetBytes(url);
          if (!arrayBuf) {
            const response = await fetch(url);
            if (!response.ok) return null;
            const contentType = response.headers.get('content-type') || '';
            if (contentType.includes('text/html')) return null;
            arrayBuf = await response.arrayBuffer();
          }
          const decodeCtx =
            this.ctx && this.ctx.state !== 'closed' ? this.ctx : getOrInitSharedAudioContext();
          if (!decodeCtx) return null;
          const decoded = await decodeCtx.decodeAudioData(arrayBuf.slice(0));
          this.decodedBuffers.set(url, decoded);
          return decoded;
        } catch {
          return null;
        } finally {
          if (!this.decodedBuffers.has(url)) {
            this.bufferCache.delete(url);
          }
        }
      })();
      this.bufferCache.set(url, pending);
    }
    return pending;
  }

  private applyVolumes() {
    if (!this.ctx || !this.masterGain || !this.ambienceGain || !this.sfxGain) {
      return;
    }
    const t = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.settings.muted ? 0 : 1, t, 0.04);
    this.ambienceGain.gain.setTargetAtTime(
      this.settings.ambienceVolume * 0.65,
      t,
      0.05,
    );
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume * 0.85, t, 0.05);
    if (this.threeListener) {
      this.threeListener.setMasterVolume(
        this.settings.muted ? 0 : this.settings.sfxVolume * 0.85,
      );
    }
  }

  private buildNoiseBuffer() {
    if (!this.ctx) return;
    if (sharedNoiseBuffer && sharedNoiseBuffer.sampleRate === this.ctx.sampleRate) {
      this.noiseBuffer = sharedNoiseBuffer;
      return;
    }
    const length = this.ctx.sampleRate * 4;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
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
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }
    sharedNoiseBuffer = buffer;
    this.noiseBuffer = buffer;
  }

  private createSpatialPanner(x: number, y: number, z: number): PannerNode {
    const panner = this.ctx!.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 1.2;
    panner.maxDistance = 11;
    panner.rolloffFactor = 1.6;
    panner.positionX.value = x;
    panner.positionY.value = y;
    panner.positionZ.value = z;
    return panner;
  }

  private startPropSpatialBeds() {
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain) return;

    // 1. Subtle gently simmering brass samovar (at x=4.15, y=1.35, z=-2.4)
    const samovarSrc = this.ctx.createBufferSource();
    samovarSrc.buffer = this.noiseBuffer;
    samovarSrc.loop = true;
    const samovarFilter = this.ctx.createBiquadFilter();
    samovarFilter.type = 'bandpass';
    samovarFilter.frequency.value = 2600;
    samovarFilter.Q.value = 1.8;
    this.samovarGain = this.ctx.createGain();
    this.samovarGain.gain.value = 0.08;
    this.samovarPanner = this.createSpatialPanner(4.15, 1.35, -2.4);

    samovarSrc.connect(samovarFilter);
    samovarFilter.connect(this.samovarGain);
    this.samovarGain.connect(this.samovarPanner);
    this.samovarPanner.connect(this.sfxGain);
    samovarSrc.start();
    this.samovarSrc = samovarSrc;

    // 2. Rocking chair spatial panner (at x=-3.3, y=0.65, z=-3.6)
    this.chairPanner = this.createSpatialPanner(-3.3, 0.65, -3.6);
    this.chairPanner.connect(this.sfxGain);
  }

  /**
   * Completely stops and releases all Act 1 Living Room spatial audio loops
   * (TV static, samovar simmer, rocking chair creaks) when ZoneManager disables Act 1.
   */
  public stopLivingRoomAudio() {
    this.livingRoomAudioStopped = true;
    this.stopTvStaticLoop();
    this.stopAllStoneDialGrinds(true);
    if (this.livingIllusionActive || this.livingIllusionSource) {
      void this.fadeOutLivingIllusionTheme(0.4);
    }
    if (this.samovarSrc) {
      try {
        this.samovarSrc.stop();
        this.samovarSrc.disconnect();
      } catch {
        // Ignore
      }
      this.samovarSrc = null;
    }
    if (this.samovarGain) {
      this.samovarGain.disconnect();
      this.samovarGain = null;
    }
    if (this.samovarPanner) {
      this.samovarPanner.disconnect();
      this.samovarPanner = null;
    }
    if (this.chairPanner) {
      this.chairPanner.disconnect();
      this.chairPanner = null;
    }
  }

  public startBulbBuzz(x: number, y: number, z: number) {
    if (this.disposed || this.bulbBuzzActive || !this.ctx || !this.sfxGain) return;
    this.bulbBuzzActive = true;

    const now = this.ctx.currentTime;
    const panner = this.createSpatialPanner(x, y, z);
    panner.refDistance = 1.4;
    panner.maxDistance = 9.5;
    panner.rolloffFactor = 1.7;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 2.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.35);

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 100; // 50Hz mains 2nd harmonic filament hum

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 200.8; // Subtle beating buzz

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(panner);
    panner.connect(this.sfxGain);

    osc1.start(now);
    osc2.start(now);

    this.bulbBuzzOsc1 = osc1;
    this.bulbBuzzOsc2 = osc2;
    this.bulbBuzzGain = gain;
    this.bulbBuzzPanner = panner;
  }

  public setBulbBuzzFlicker(level: number) {
    if (!this.bulbBuzzActive || !this.ctx || !this.bulbBuzzGain) return;
    const clamped = Math.max(0, Math.min(1.5, level));
    // Audible subtle buzz rises slightly when filament flickers/arcs
    const target = clamped < 0.12 ? 0.008 : 0.032 + clamped * 0.048;
    this.bulbBuzzGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.025);
  }

  public stopBulbBuzz() {
    this.bulbBuzzActive = false;
    [this.bulbBuzzOsc1, this.bulbBuzzOsc2].forEach((osc) => {
      if (!osc) return;
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Ignore
      }
    });
    this.bulbBuzzOsc1 = null;
    this.bulbBuzzOsc2 = null;
    if (this.bulbBuzzGain) {
      this.bulbBuzzGain.disconnect();
      this.bulbBuzzGain = null;
    }
    if (this.bulbBuzzPanner) {
      this.bulbBuzzPanner.disconnect();
      this.bulbBuzzPanner = null;
    }
  }

  /**
   * Jumpscare 1: Violent spatial Edison bulb explosion — plays /audio/bulb_shatter.mp3
   * at full spatial punch, with procedural shatter/arc fallback if the file is unavailable.
   */
  public playBulbExplosion(x: number, y: number, z: number) {
    this.stopBulbBuzz();
    this.showSdhCue('[صدای ترکیدن و شکستن حباب چراغ]', '[Light bulb shatters]', 2800);
    if (!this.ctx || !this.sfxGain) return;

    const triggerWithBuffer = (buffer: AudioBuffer) => {
      if (!this.ctx || !this.sfxGain || this.disposed) return;
      const now = this.ctx.currentTime;
      const panner = this.createSpatialPanner(x, y, z);
      panner.refDistance = 2.6;
      panner.maxDistance = 18;
      panner.rolloffFactor = 0.9;

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(1.0, now);

      src.connect(gain);
      gain.connect(panner);
      panner.connect(this.sfxGain);
      src.start(now);
    };

    const cached = this.decodedBuffers.get('/audio/bulb_shatter.mp3');
    if (cached) {
      triggerWithBuffer(cached);
      return;
    }

    void this.loadAudioBuffer('/audio/bulb_shatter.mp3').then((loaded) => {
      if (loaded) {
        triggerWithBuffer(loaded);
      } else {
        this.playProceduralBulbExplosionFallback(x, y, z);
      }
    });
  }

  private playProceduralBulbExplosionFallback(x: number, y: number, z: number) {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;

    const now = this.ctx.currentTime;
    const panner = this.createSpatialPanner(x, y, z);
    panner.refDistance = 2.2;
    panner.maxDistance = 16;
    panner.rolloffFactor = 1.05;
    panner.connect(this.sfxGain);

    // 1. Sharp pressurized bulb POP + sub punch
    const popOsc = this.ctx.createOscillator();
    const popGain = this.ctx.createGain();
    popOsc.type = 'triangle';
    popOsc.frequency.setValueAtTime(240, now);
    popOsc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    popGain.gain.setValueAtTime(0.001, now);
    popGain.gain.linearRampToValueAtTime(0.95, now + 0.004);
    popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
    popOsc.connect(popGain);
    popGain.connect(panner);
    popOsc.start(now);
    popOsc.stop(now + 0.21);

    // 2. Electrical short-circuit crackle/zap
    const arcOsc = this.ctx.createOscillator();
    const arcFilter = this.ctx.createBiquadFilter();
    const arcGain = this.ctx.createGain();
    arcOsc.type = 'sawtooth';
    arcOsc.frequency.setValueAtTime(920, now);
    arcOsc.frequency.exponentialRampToValueAtTime(140, now + 0.22);
    arcFilter.type = 'bandpass';
    arcFilter.frequency.value = 2400;
    arcFilter.Q.value = 1.8;
    arcGain.gain.setValueAtTime(0.001, now);
    arcGain.gain.linearRampToValueAtTime(0.75, now + 0.005);
    arcGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    arcOsc.connect(arcFilter);
    arcFilter.connect(arcGain);
    arcGain.connect(panner);
    arcOsc.start(now);
    arcOsc.stop(now + 0.26);

    // 3. Initial glass shatter noise transient
    const shatter = this.ctx.createBufferSource();
    shatter.buffer = this.noiseBuffer;
    const shatterFilter = this.ctx.createBiquadFilter();
    shatterFilter.type = 'highpass';
    shatterFilter.frequency.value = 2600;
    const shatterGain = this.ctx.createGain();
    shatterGain.gain.setValueAtTime(0.001, now);
    shatterGain.gain.linearRampToValueAtTime(0.88, now + 0.008);
    shatterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    shatter.connect(shatterFilter);
    shatterFilter.connect(shatterGain);
    shatterGain.connect(panner);
    shatter.start(now, 0.15, 0.45);
  }

  public attachListener(camera: THREE.Camera) {
    this.listenerCamera = camera;
    if (this.ctx) {
      this.initThreePositionalAudio();
    }
  }

  private initThreePositionalAudio() {
    if (!this.ctx || this.disposed) return;
    THREE.AudioContext.setContext(this.ctx);
    if (!this.threeListener) {
      this.threeListener = new THREE.AudioListener();
    }
    if (this.listenerCamera && this.threeListener.parent !== this.listenerCamera) {
      this.listenerCamera.add(this.threeListener);
    }
    this.threeListener.setMasterVolume(
      this.settings.muted ? 0 : this.settings.sfxVolume * 0.85,
    );
    for (const target of this.doorAudioTargets) {
      this.bindPositionalToDoorTarget(target);
    }
    for (const dialTarget of this.stoneDialTargets) {
      this.bindPositionalToStoneDialTarget(dialTarget);
    }
  }

  private bindPositionalToDoorTarget(target: DoorPositionalTarget) {
    if (!this.threeListener || target.positional || this.disposed) return;
    const positional = new THREE.PositionalAudio(this.threeListener);
    positional.setDistanceModel('inverse');
    positional.setRefDistance(target.refDistance);
    positional.setRolloffFactor(target.rolloffFactor);
    positional.setMaxDistance(target.maxDistance);
    positional.setVolume(0.75);
    if (positional.panner) {
      positional.panner.panningModel = 'HRTF';
    }
    target.mesh.add(positional);
    target.positional = positional;
  }

  public registerPositionalDoorMesh(
    doorMesh: THREE.Object3D,
    opts?: {
      refDistance?: number;
      rolloffFactor?: number;
      maxDistance?: number;
      setAsDefault?: boolean;
    },
  ): DoorPositionalTarget {
    const existing = this.doorAudioTargets.find((t) => t.mesh === doorMesh);
    if (existing) {
      if (opts?.setAsDefault !== false) {
        this.defaultDoorAudioTarget = existing;
      }
      return existing;
    }

    const target: DoorPositionalTarget = {
      mesh: doorMesh,
      positional: null,
      refDistance: opts?.refDistance ?? 1.2,
      rolloffFactor: opts?.rolloffFactor ?? 1.6,
      maxDistance: opts?.maxDistance ?? 11,
    };
    this.doorAudioTargets.push(target);
    if (opts?.setAsDefault !== false || !this.defaultDoorAudioTarget) {
      this.defaultDoorAudioTarget = target;
    }
    if (this.threeListener) {
      this.bindPositionalToDoorTarget(target);
    }
    return target;
  }

  public detachPositionalDoorTargets() {
    for (const target of this.doorAudioTargets) {
      if (target.positional) {
        try {
          if (target.positional.isPlaying) {
            target.positional.stop();
          }
          target.positional.disconnect();
        } catch {
          // Ignore
        }
        target.positional.removeFromParent();
        target.positional = null;
      }
    }
    this.doorAudioTargets.length = 0;
    this.defaultDoorAudioTarget = null;
  }

  private buildProceduralDoorCreakBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (this.doorCreakBuffer) return this.doorCreakBuffer;

    const sampleRate = this.ctx.sampleRate;
    const duration = 1.85;
    const length = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    let phase = 0;
    let subPhase = 0;
    let lpState = 0;
    let bpState = 0;
    let noiseSeed = 1337;

    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      let sample = 0;

      // Subtle mechanical brass latch slip (0.01s .. 0.065s)
      if (t >= 0.01 && t <= 0.065) {
        const lt = t - 0.01;
        const clickEnv = Math.exp(-lt * 85);
        sample += Math.sin(2 * Math.PI * (620 - lt * 3200) * lt) * clickEnv * 0.24;
      }

      // Aged heavy oak door hinge stick-slip creak (0.10s .. 1.72s)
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

        // Stick-slip impulse modulation at micro-grooves
        const stickSlip = 0.55 + 0.45 * Math.sin(ct * 44 + Math.sin(ct * 11) * 2.2);
        const rawWood =
          (Math.sin(phase) * 0.48 +
            Math.sin(phase * 2.02) * 0.32 +
            Math.sin(phase * 3.05) * 0.22 +
            Math.sin(phase * 4.1) * 0.12 +
            Math.sin(subPhase) * 0.28) *
          stickSlip;

        // Simple deterministic wood friction micro-grain
        noiseSeed = (noiseSeed * 1664525 + 1013904223) >>> 0;
        const white = (noiseSeed / 0xffffffff) * 2 - 1;
        lpState += 0.09 * (rawWood + white * 0.16 - lpState);
        bpState += 0.16 * (lpState - bpState);

        sample += (lpState * 0.65 + (lpState - bpState) * 0.55) * env * 0.52;
      }

      data[i] = Math.max(-0.92, Math.min(0.92, sample));
    }

    this.doorCreakBuffer = buffer;
    return buffer;
  }

  private async getDoorCreakBuffer(): Promise<AudioBuffer | null> {
    if (!this.ctx || this.disposed) return null;
    if (this.doorCreakBuffer) return this.doorCreakBuffer;
    if (!this.doorCreakBufferPromise) {
      this.doorCreakBufferPromise = (async () => {
        const primary = await this.loadAudioBuffer('/audio/door_open_1.mp3');
        if (primary) {
          this.doorCreakBuffer = primary;
          return primary;
        }
        const secondary = await this.loadAudioBuffer('/audio/door_open_2.mp3');
        if (secondary) {
          this.doorCreakBuffer = secondary;
          return secondary;
        }
        return this.buildProceduralDoorCreakBuffer();
      })();
    }
    return this.doorCreakBufferPromise;
  }

  public markCctvDoorCreakPlayed() {
    this.cctvDoorCreakSuppressUntil = performance.now() + 6500;
  }

  public async playDoorPositionalCreak(target?: DoorPositionalTarget | null): Promise<void> {
    if (this.disposed) return;
    const ready = await this.ensureContext(false);
    if (!ready || this.disposed) return;
    this.initThreePositionalAudio();

    const resolved = target ?? this.defaultDoorAudioTarget;
    if (!resolved) return;
    if (!resolved.positional) {
      this.bindPositionalToDoorTarget(resolved);
    }
    const positional = resolved.positional;
    if (!positional) return;

    const buffer = await this.getDoorCreakBuffer();
    if (!buffer || this.disposed) return;

    this.listenerCamera?.updateMatrixWorld(true);
    this.threeListener?.updateMatrixWorld(true);
    resolved.mesh.updateMatrixWorld(true);

    try {
      if (positional.isPlaying) {
        positional.stop();
      }
      positional.setBuffer(buffer);
      positional.setLoop(false);
      positional.setVolume(0.75);
      positional.play();
      this.showSdhCue('[صدای جیرجیر لولا]', '[Hinge creaks]', 2400);
    } catch {
      // Ignore Web Audio play races
    }
  }

  public syncListener(pos: THREE.Vector3, yaw: number) {
    if (!this.ctx || !this.initialized) return;
    const l = this.ctx.listener;
    if (l.positionX) {
      l.positionX.value = pos.x;
      l.positionY.value = pos.y;
      l.positionZ.value = pos.z;
      l.forwardX.value = -Math.sin(yaw);
      l.forwardY.value = 0;
      l.forwardZ.value = -Math.cos(yaw);
      l.upX.value = 0;
      l.upY.value = 1;
      l.upZ.value = 0;
    }
    if (this.threeListener && this.listenerCamera) {
      this.listenerCamera.updateMatrixWorld(true);
      this.threeListener.updateMatrixWorld(true);
    }
  }

  public update(
    dt: number,
    stressLevel: number,
    _lanternMode: LanternMode,
    isPaused: boolean,
    chairRockVelocity = 0,
  ) {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
    if (isPaused) return;

    // Trigger soft positional rocking-chair wood creak at peak swing (skipped once Act 1 Living Room is disabled)
    if (!this.livingRoomAudioStopped) {
      this.chairCreakCooldown = Math.max(0, this.chairCreakCooldown - dt);
      if (Math.abs(chairRockVelocity) > 0.08 && this.chairCreakCooldown <= 0) {
        this.chairCreakCooldown = 2.4;
        this.playRockingCreak();
      }
    }

    if (this.heartbeatSilenced) {
      this.heartbeatAccum = 0;
      return;
    }

    // Realistic Anxiety-Threshold Heartbeat System
    // - < 40: completely silent / disabled
    // - 40..65: faint, muffled low-pass filtered heartbeat (volume <= 0.15)
    // - > 65: clearly audible and accelerating
    // Floorboard trap / wrong-order penalties elevate effective stress and tempo.
    const effectiveStress =
      this.heartbeatPenaltyBoost > 0.01
        ? Math.min(100, Math.max(stressLevel, 58 + this.heartbeatPenaltyBoost * 42))
        : stressLevel;

    if (effectiveStress < 40) {
      this.heartbeatAccum = 0;
      return;
    }

    let bpm: number;
    let volume: number;
    let cutoffHz: number;

    if (effectiveStress <= 65) {
      const t = (effectiveStress - 40) / 25;
      bpm = 58 + t * 14;
      volume = 0.055 + t * 0.085;
      cutoffHz = 85 + t * 25;
    } else {
      const t = Math.min(1, (effectiveStress - 65) / 35);
      bpm = 82 + t * 56;
      volume = 0.28 + t * 0.58;
      cutoffHz = 135 + t * 95;
    }

    if (this.heartbeatPenaltyBoost > 0.01) {
      bpm = Math.min(168, bpm + this.heartbeatPenaltyBoost * 28);
      volume = Math.min(0.94, volume + this.heartbeatPenaltyBoost * 0.2);
      cutoffHz = Math.min(260, cutoffHz + this.heartbeatPenaltyBoost * 55);
    }

    const beatInterval = 60 / bpm;
    this.heartbeatAccum += dt;

    if (this.heartbeatAccum >= beatInterval) {
      this.heartbeatAccum -= beatInterval;
      this.triggerHeartbeat(volume, cutoffHz);
    }
  }

  public boostHeartbeatPenalty(step = 0.36) {
    if (this.heartbeatSilenced) return;
    this.heartbeatPenaltyBoost = Math.min(1, this.heartbeatPenaltyBoost + step);
    if (this.ctx && this.sfxGain && this.ctx.state === 'running') {
      const vol = Math.min(0.92, 0.42 + this.heartbeatPenaltyBoost * 0.45);
      this.triggerHeartbeat(vol, 175 + this.heartbeatPenaltyBoost * 65);
    }
  }

  public resetHeartbeatPenalty() {
    this.heartbeatPenaltyBoost = 0;
  }

  /**
   * Abruptly cuts the under-floor heartbeat and room drones to dead silence (0.0 volume)
   * when the player looks into the broken mirror in Act 4.
   */
  public stopHeartbeatImmediate() {
    this.heartbeatSilenced = true;
    this.heartbeatPenaltyBoost = 0;
    this.heartbeatAccum = 0;
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const gains = [
      this.act1Gain,
      this.hallwayGain,
      this.studyGain,
      this.livingIllusionGain,
      this.lobbyGain,
      this.samovarGain,
    ];
    for (const g of gains) {
      if (!g) continue;
      try {
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(g.gain.value, now);
        g.gain.linearRampToValueAtTime(0, now + 0.025);
      } catch {
        // Ignore
      }
    }
  }

  /**
   * Plays a sharp psychological ringing / tinnitus tail into dead silence on mirror reveal.
   */
  public playMirrorTinnitusCut() {
    this.showSdhCue('[سکوت ناگهانی و سوت گوش]', '[Sudden ringing silence]', 3000);
    if (!this.ctx || !this.sfxGain || this.disposed) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    const now = this.ctx.currentTime;

    // 1. Abrupt vacuum cut thump at instant of silence
    const cutOsc = this.ctx.createOscillator();
    const cutGain = this.ctx.createGain();
    cutOsc.type = 'sine';
    cutOsc.frequency.setValueAtTime(76, now);
    cutOsc.frequency.exponentialRampToValueAtTime(24, now + 0.065);
    cutGain.gain.setValueAtTime(0.0001, now);
    cutGain.gain.linearRampToValueAtTime(0.24, now + 0.005);
    cutGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    cutOsc.connect(cutGain);
    cutGain.connect(this.sfxGain);
    cutOsc.start(now);
    cutOsc.stop(now + 0.09);

    // 2. Dual detuned high-frequency tinnitus tones (~3440Hz) with 2.4s tail
    const freqs = [3440, 3445.5, 5160];
    const peaks = [0.11, 0.09, 0.035];
    const tails = [2.45, 2.45, 1.55];
    freqs.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * 0.992, now + tails[idx]);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peaks[idx], now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + tails[idx]);

      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now);
      osc.stop(now + tails[idx] + 0.04);
    });
  }

  /**
   * Sparse, melancholic ambient tone for the final confession & slow fade to black.
   */
  public startEndingMelancholyAmbient() {
    if (!this.ctx || !this.ambienceGain || this.disposed) return;
    if (this.endingAmbientGain) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    const now = this.ctx.currentTime;
    const masterPadGain = this.ctx.createGain();
    masterPadGain.gain.setValueAtTime(0.0001, now);
    masterPadGain.gain.linearRampToValueAtTime(0.36, now + 2.8);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 390;
    lp.Q.value = 0.7;

    masterPadGain.connect(lp);
    lp.connect(this.ambienceGain);
    this.endingAmbientGain = masterPadGain;

    // Sparse D minor / A minor warm drone voices (D2, A2, F3, A3)
    const padVoices = [
      { freq: 73.42, type: 'sine' as OscillatorType, level: 0.42 },
      { freq: 110.0, type: 'triangle' as OscillatorType, level: 0.2 },
      { freq: 174.61, type: 'sine' as OscillatorType, level: 0.14 },
      { freq: 220.0, type: 'sine' as OscillatorType, level: 0.11 },
    ];

    for (const v of padVoices) {
      const osc = this.ctx.createOscillator();
      const vGain = this.ctx.createGain();
      osc.type = v.type;
      osc.frequency.setValueAtTime(v.freq, now);
      vGain.gain.value = v.level;
      osc.connect(vGain);
      vGain.connect(masterPadGain);
      osc.start(now);

      this.endingAmbientStoppers.push(() => {
        try {
          osc.stop();
          osc.disconnect();
          vGain.disconnect();
        } catch {
          // Ignore
        }
      });
    }

    // Subtle slow breathing LFO on pad warmth
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 85;
    lfo.connect(lfoGain);
    lfoGain.connect(lp.frequency);
    lfo.start(now);

    this.endingAmbientStoppers.push(() => {
      try {
        lfo.stop();
        lfo.disconnect();
        lfoGain.disconnect();
        lp.disconnect();
      } catch {
        // Ignore
      }
    });
  }

  public stopEndingAmbient() {
    for (const stop of this.endingAmbientStoppers) {
      stop();
    }
    this.endingAmbientStoppers.length = 0;
    if (this.endingAmbientGain) {
      try {
        this.endingAmbientGain.disconnect();
      } catch {
        // Ignore
      }
      this.endingAmbientGain = null;
    }
  }

  private playRockingCreak() {
    if (!this.ctx || !this.chairPanner) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.linearRampToValueAtTime(92, now + 0.24);
    osc.frequency.linearRampToValueAtTime(106, now + 0.42);

    filter.type = 'bandpass';
    filter.frequency.value = 380;
    filter.Q.value = 4.5;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.09);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.chairPanner);
    osc.start(now);
    osc.stop(now + 0.5);
  }

  private triggerHeartbeat(volume: number, cutoffHz: number) {
    if (!this.ctx || !this.sfxGain) return;
    if (this.settings.sdhSubtitles && volume >= 0.25) {
      const nowMs = performance.now();
      if (nowMs - this.lastHeartbeatSdhAt >= 4500) {
        this.lastHeartbeatSdhAt = nowMs;
        this.showSdhCue('[تپش سریع قلب]', '[Rapid heartbeat]', 2400);
      }
    }
    const now = this.ctx.currentTime;
    this.playThump(now, 60, 32, 0.14, volume, cutoffHz);
    this.playThump(now + 0.17, 50, 26, 0.16, volume * 0.72, cutoffHz);
  }

  private playThump(
    startTime: number,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number,
    cutoffHz: number,
  ) {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + duration);

    filter.type = 'lowpass';
    filter.frequency.value = cutoffHz;

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  public playFootstep(
    quietMode: boolean,
    surface: 'wood' | 'rug' = 'wood',
    onStepCreak = false,
  ) {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const baseVol = quietMode ? 0.14 : 0.25;
    const vol = surface === 'rug' ? baseVol * 0.72 : baseVol;

    // Pick a non-repeating randomized variant index 1..4
    const lastIdx = surface === 'rug' ? this.lastRugStep : this.lastWoodStep;
    let idx = 1 + Math.floor(Math.random() * 4);
    if (idx === lastIdx) {
      idx = (idx % 4) + 1;
    }
    if (surface === 'rug') this.lastRugStep = idx;
    else this.lastWoodStep = idx;

    // Check preferred variant or any decoded variant for this surface
    const preferredUrl = `/audio/step_${surface}_${idx}.mp3`;
    let buffer = this.decodedBuffers.get(preferredUrl);
    if (!buffer) {
      for (let i = 1; i <= 4; i++) {
        const candidate = this.decodedBuffers.get(`/audio/step_${surface}_${i}.mp3`);
        if (candidate) {
          buffer = candidate;
          break;
        }
      }
    }

    if (buffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = 0.92 + Math.random() * 0.16; // 0.92 - 1.08 pitch variation
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol * 1.45, now);
      src.connect(gain);
      gain.connect(this.sfxGain);
      src.start(now);
    } else if (surface === 'rug') {
      // Soft muffled rug step procedural fallback
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const oscGain = this.ctx.createGain();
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
      oscGain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.11);
    } else {
      // Crisp hardwood floorboard step procedural fallback
      const osc = this.ctx.createOscillator();
      const oscGain = this.ctx.createGain();
      osc.type = 'triangle';
      const pitch = (84 + Math.random() * 22) * (0.92 + Math.random() * 0.16);
      osc.frequency.setValueAtTime(pitch, now);
      osc.frequency.exponentialRampToValueAtTime(40, now + 0.085);

      oscGain.gain.setValueAtTime(0.001, now);
      oscGain.gain.linearRampToValueAtTime(vol, now + 0.008);
      oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);

      osc.connect(oscGain);
      oscGain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.11);
    }

    if (onStepCreak) {
      const creak = this.ctx.createOscillator();
      const cFilter = this.ctx.createBiquadFilter();
      const cGain = this.ctx.createGain();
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
      cGain.connect(this.sfxGain);
      creak.start(now);
      creak.stop(now + 0.25);
    }
  }

  public playLandingFootsteps() {
    this.playFootstep(false, 'rug', false);
    window.setTimeout(() => {
      if (!this.disposed) {
        this.playFootstep(false, 'rug', false);
      }
    }, 175);
  }

  public playWoodSlide() {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.linearRampToValueAtTime(680, now + 0.28);
    filter.Q.value = 2.0;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    noise.start(now, Math.random() * 1.5, 0.36);
  }

  public playLanternClick(mode: LanternMode) {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    const base = mode === 0 ? 520 : mode === 1 ? 820 : 680;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.045);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 2.0;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playInspectChime() {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 2200;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    noise.start(now, Math.random() * 2, 0.1);
  }

  public playDialClick() {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1120, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.028);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  public playLockOpen() {
    this.showSdhCue('[صدای باز شدن قفل]', '[Lock clicks open]', 2200);
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [540, 810].forEach((freq, idx) => {
      const t = now + idx * 0.075;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.65, t + 0.09);
      const filter = this.ctx!.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1600;
      filter.Q.value = 2.4;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.24, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  public playCanvasWoodTurn(pos?: THREE.Vector3) {
    this.showSdhCue('[صدای چرخش چوب تابلو]', '[Wooden painting dial creaks]', 1600);
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const target: AudioNode = pos
      ? this.createSpatialPanner(pos.x, pos.y, pos.z)
      : this.sfxGain;
    if (target !== this.sfxGain) {
      target.connect(this.sfxGain);
    }

    // 0.48s stick-slip aged wooden bearing friction creak
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(340, now);
    bp.frequency.linearRampToValueAtTime(620, now + 0.18);
    bp.frequency.linearRampToValueAtTime(290, now + 0.46);
    bp.Q.value = 3.6;

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.linearRampToValueAtTime(0.32, now + 0.04);
    nGain.gain.linearRampToValueAtTime(0.22, now + 0.25);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.49);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(target);
    noise.start(now, Math.random() * 1.4, 0.5);

    // Subtle low wood resonance creak
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.linearRampToValueAtTime(192, now + 0.16);
    osc.frequency.linearRampToValueAtTime(128, now + 0.44);

    const oFilter = this.ctx.createBiquadFilter();
    oFilter.type = 'bandpass';
    oFilter.frequency.value = 460;
    oFilter.Q.value = 4.5;

    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(0.0001, now);
    oGain.gain.linearRampToValueAtTime(0.11, now + 0.05);
    oGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);

    osc.connect(oFilter);
    oFilter.connect(oGain);
    oGain.connect(target);
    osc.start(now);
    osc.stop(now + 0.48);

    if (target !== this.sfxGain) {
      window.setTimeout(() => {
        try {
          target.disconnect();
        } catch {
          // Ignore
        }
      }, 600);
    }
  }

  private bindPositionalToStoneDialTarget(target: StoneDialPositionalTarget): void {
    if (!this.threeListener || target.positional || this.disposed) return;
    const positional = new THREE.PositionalAudio(this.threeListener);
    positional.name = `stone_dial_grind_${target.dialIndex}`;
    positional.setDistanceModel('inverse');
    positional.setRefDistance(1.6);
    positional.setRolloffFactor(1.3);
    positional.setMaxDistance(15);
    positional.setVolume(0.76);
    positional.setLoop(true);
    if (positional.panner) {
      positional.panner.panningModel = 'HRTF';
    }
    target.mesh.add(positional);
    target.positional = positional;
  }

  /**
   * Registers a painting center dial mesh with its own dedicated 3D `THREE.PositionalAudio`
   * instance for `/audio/stone_dial_grind.mp3`.
   */
  public registerStoneDialPositionalTarget(dialIndex: number, dialMesh: THREE.Object3D): void {
    const existingIdx = this.stoneDialTargets.findIndex((t) => t.dialIndex === dialIndex);
    if (existingIdx !== -1) {
      const prev = this.stoneDialTargets[existingIdx];
      this.stopStoneDialTarget(prev);
      if (prev.positional) {
        try {
          prev.positional.disconnect();
        } catch {
          // Ignore
        }
        prev.positional.removeFromParent();
      }
      this.stoneDialTargets.splice(existingIdx, 1);
    }

    const target: StoneDialPositionalTarget = {
      dialIndex,
      mesh: dialMesh,
      positional: null,
      wantActive: false,
      rate: 1.0,
      loading: false,
      initialOffsetApplied: false,
    };
    this.stoneDialTargets.push(target);
    if (this.threeListener) {
      this.bindPositionalToStoneDialTarget(target);
    }
    void this.loadAudioBuffer('/audio/stone_dial_grind.mp3');
  }

  private startStoneDialPositionalSource(
    target: StoneDialPositionalTarget,
    buffer: AudioBuffer,
  ): void {
    if (!target.wantActive || this.disposed || this.isPaused || !this.ctx) {
      return;
    }
    if (!target.positional) {
      this.initThreePositionalAudio();
      this.bindPositionalToStoneDialTarget(target);
    }
    const positional = target.positional;
    if (!positional || positional.isPlaying) return;

    this.listenerCamera?.updateMatrixWorld(true);
    this.threeListener?.updateMatrixWorld(true);
    target.mesh.updateMatrixWorld(true);

    if (positional.buffer !== buffer) {
      positional.setBuffer(buffer);
    }
    positional.setLoop(true);
    positional.setVolume(0.76);

    // Distinct phase offset per painting so all 4 reset scrapes layer cleanly without phase cancellation
    if (!target.initialOffsetApplied) {
      const dur = Math.max(0.1, buffer.duration);
      positional.offset = (target.dialIndex * 0.37) % dur;
      target.initialOffsetApplied = true;
    }

    positional.setPlaybackRate(target.rate);
    try {
      positional.play();
    } catch {
      return;
    }

    const nowMs = performance.now();
    if (nowMs - this.stoneGrindLastSdhAt > 1600) {
      this.stoneGrindLastSdhAt = nowMs;
      this.showSdhCue('[صدای سایش سنگ قاب تابلو]', '[Stone medallion grinds]', 1400);
    }
  }

  private stopStoneDialTarget(target: StoneDialPositionalTarget): void {
    target.wantActive = false;
    const positional = target.positional;
    if (positional && positional.isPlaying) {
      try {
        positional.pause();
      } catch {
        try {
          positional.stop();
        } catch {
          // Ignore
        }
      }
    }
  }

  /**
   * Drives a specific painting center dial's attached 3D positional `/audio/stone_dial_grind.mp3`
   * instance based on whether that dial is actively rotating. Stops immediately when halted.
   */
  public updateStoneDialGrindForDial(
    dialIndex: number,
    active: boolean,
    playbackRate = 1.0,
  ): void {
    const target = this.stoneDialTargets.find((t) => t.dialIndex === dialIndex);
    if (!target) return;

    if (!active || this.disposed || this.isPaused) {
      this.stopStoneDialTarget(target);
      return;
    }

    target.wantActive = true;
    const clampedRate = Math.max(0.85, Math.min(1.15, playbackRate));
    target.rate = clampedRate;

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    if (!target.positional) {
      this.initThreePositionalAudio();
      this.bindPositionalToStoneDialTarget(target);
    }
    const positional = target.positional;
    if (!positional) return;

    const buffer = this.decodedBuffers.get('/audio/stone_dial_grind.mp3');
    if (!buffer) {
      if (!target.loading) {
        target.loading = true;
        void this.loadAudioBuffer('/audio/stone_dial_grind.mp3').then((loaded) => {
          target.loading = false;
          if (
            loaded &&
            target.wantActive &&
            !this.disposed &&
            !this.isPaused &&
            target.positional &&
            !target.positional.isPlaying
          ) {
            this.startStoneDialPositionalSource(target, loaded);
          }
        });
      }
      return;
    }

    if (positional.isPlaying) {
      positional.setPlaybackRate(clampedRate);
      return;
    }

    this.startStoneDialPositionalSource(target, buffer);
  }

  /**
   * Immediately pauses/stops (and optionally detaches) all 4 painting dial stone-scrape instances.
   */
  public stopAllStoneDialGrinds(detach = false): void {
    for (let i = 0; i < this.stoneDialTargets.length; i++) {
      const target = this.stoneDialTargets[i];
      this.stopStoneDialTarget(target);
      if (detach && target.positional) {
        try {
          if (target.positional.isPlaying) {
            target.positional.stop();
          }
          target.positional.disconnect();
        } catch {
          // Ignore
        }
        target.positional.removeFromParent();
        target.positional = null;
      }
    }
    if (detach) {
      this.stoneDialTargets.length = 0;
    }
  }

  public playCanvasLockClack(pos?: THREE.Vector3) {
    this.showSdhCue('[صدای قفل شدن قاب دایره‌ای]', '[Dull wooden clack locks dial]', 1800);
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const target: AudioNode = pos
      ? this.createSpatialPanner(pos.x, pos.y, pos.z)
      : this.sfxGain;
    if (target !== this.sfxGain) {
      target.connect(this.sfxGain);
    }

    // Dull heavy wooden latch clack (2 rapid transients: wood pin + detent settle)
    [
      { delay: 0, startFreq: 260, endFreq: 95, dur: 0.075, vol: 0.46 },
      { delay: 0.055, startFreq: 195, endFreq: 78, dur: 0.09, vol: 0.34 },
    ].forEach((hit) => {
      const t = now + hit.delay;
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hit.startFreq, t);
      osc.frequency.exponentialRampToValueAtTime(hit.endFreq, t + hit.dur);

      const lp = this.ctx!.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 720;

      const gain = this.ctx!.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(hit.vol, t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + hit.dur);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(target);
      osc.start(t);
      osc.stop(t + hit.dur + 0.02);
    });

    if (target !== this.sfxGain) {
      window.setTimeout(() => {
        try {
          target.disconnect();
        } catch {
          // Ignore
        }
      }, 320);
    }
  }

  public playCanvasPuzzleFail(pos?: THREE.Vector3) {
    this.showSdhCue('[غژغژ سنگین و بازگشت تابلوها]', '[Low groan — medallions snap back]', 2600);
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const target: AudioNode = pos
      ? this.createSpatialPanner(pos.x, pos.y, pos.z)
      : this.sfxGain;
    if (target !== this.sfxGain) {
      target.connect(this.sfxGain);
    }

    // Deep low groaned mechanism reset
    [98, 104.5].forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      osc.type = idx === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.72);

      const lp = this.ctx!.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, now);
      lp.frequency.exponentialRampToValueAtTime(140, now + 0.74);

      const gain = this.ctx!.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(idx === 0 ? 0.34 : 0.28, now + 0.045);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.76);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(target);
      osc.start(now);
      osc.stop(now + 0.78);
    });

    if (this.noiseBuffer) {
      const rattle = this.ctx.createBufferSource();
      rattle.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(520, now + 0.08);
      bp.frequency.exponentialRampToValueAtTime(220, now + 0.45);
      bp.Q.value = 2.4;
      const rGain = this.ctx.createGain();
      rGain.gain.setValueAtTime(0.0001, now + 0.06);
      rGain.gain.linearRampToValueAtTime(0.24, now + 0.1);
      rGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
      rattle.connect(bp);
      bp.connect(rGain);
      rGain.connect(target);
      rattle.start(now + 0.06, Math.random() * 1.5, 0.45);
    }

    if (target !== this.sfxGain) {
      window.setTimeout(() => {
        try {
          target.disconnect();
        } catch {
          // Ignore
        }
      }, 900);
    }
  }

  public playCanvasPuzzleComplete(pos?: THREE.Vector3) {
    this.showSdhCue('[باز شدن قفل رازِ تابلوها و درِ راهرو]', '[Stone lock clicks — the door seal releases]', 3200);
    if (!this.ctx || !this.sfxGain || this.disposed) return;

    const triggerWithBuffer = (buffer: AudioBuffer) => {
      if (!this.ctx || !this.sfxGain || this.disposed) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.95, now);

      if (pos) {
        const panner = this.createSpatialPanner(pos.x, pos.y, pos.z);
        panner.refDistance = 3.2;
        panner.maxDistance = 20;
        panner.rolloffFactor = 0.85;
        src.connect(gain);
        gain.connect(panner);
        panner.connect(this.sfxGain);
        src.onended = () => {
          try {
            src.disconnect();
            gain.disconnect();
            panner.disconnect();
          } catch {
            // Ignore cleanup errors
          }
        };
      } else {
        src.connect(gain);
        gain.connect(this.sfxGain);
        src.onended = () => {
          try {
            src.disconnect();
            gain.disconnect();
          } catch {
            // Ignore cleanup errors
          }
        };
      }

      src.start(now);
    };

    const cached = this.decodedBuffers.get('/audio/puzzle_solved.mp3');
    if (cached) {
      triggerWithBuffer(cached);
      return;
    }

    void this.loadAudioBuffer('/audio/puzzle_solved.mp3').then((loaded) => {
      if (loaded) {
        triggerWithBuffer(loaded);
      }
    });
  }

  public playLanternAssemble() {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    // Brass snap
    this.playLockOpen();
    // Soft kerosene flame whoosh
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(320, now + 0.1);
    filter.frequency.exponentialRampToValueAtTime(1100, now + 0.34);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.62);
    filter.Q.value = 1.4;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now + 0.08);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.24);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.68);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now + 0.08, 0.2, 0.65);
  }

  public playBlackoutSnap() {
    this.showSdhCue('[قطع ناگهانی برق و افتادن پرده]', '[Power snaps off in darkness]', 2800);
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    // Deep sub-bass vacuum drop
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.42);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.62, now + 0.015);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);
    sub.connect(subGain);
    subGain.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.48);

    // Sharp curtain cloth snap
    const snap = this.ctx.createBufferSource();
    snap.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.18);
    const snapGain = this.ctx.createGain();
    snapGain.gain.setValueAtTime(0.001, now);
    snapGain.gain.linearRampToValueAtTime(0.45, now + 0.01);
    snapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    snap.connect(filter);
    filter.connect(snapGain);
    snapGain.connect(this.sfxGain);
    snap.start(now, 0.1, 0.24);
  }

  public playMirrorJumpscare() {
    this.showSdhCue('[جیغ و ضربه ناگهانی]', '[Sudden piercing screech]', 3000);
    if (!this.ctx || !this.sfxGain) return;
    const buffer = this.decodedBuffers.get('/audio/mirror_jumpscare.mp3');
    if (buffer) {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.95, now);
      src.connect(gain);
      gain.connect(this.sfxGain);
      src.start(now);
      return;
    }

    // Async decode fallback if not yet cached, or immediate procedural sting
    void this.loadAudioBuffer('/audio/mirror_jumpscare.mp3').then((loaded) => {
      if (loaded && this.ctx && this.sfxGain && !this.disposed) {
        const src = this.ctx.createBufferSource();
        src.buffer = loaded;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.95, this.ctx.currentTime);
        src.connect(gain);
        gain.connect(this.sfxGain);
        src.start(this.ctx.currentTime);
      } else {
        this.playHorrorSting();
      }
    });
  }

  public playTvJumpscare() {
    this.showSdhCue('[جیغ و ضربه ناگهانی]', '[Sudden piercing screech]', 3000);
    if (!this.ctx || !this.sfxGain) return;
    const buffer = this.decodedBuffers.get('/audio/tv_jumpscare.mp3');
    if (buffer) {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.96, now);
      src.connect(gain);
      gain.connect(this.sfxGain);
      src.start(now);
      return;
    }

    void this.loadAudioBuffer('/audio/tv_jumpscare.mp3').then((loaded) => {
      if (loaded && this.ctx && this.sfxGain && !this.disposed) {
        const src = this.ctx.createBufferSource();
        src.buffer = loaded;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.96, this.ctx.currentTime);
        src.connect(gain);
        gain.connect(this.sfxGain);
        src.start(this.ctx.currentTime);
      } else {
        this.playHorrorSting();
      }
    });
  }

  public playHorrorSting() {
    this.showSdhCue('[نوای وحشت و ضربه ناگهانی]', '[Sharp horror sting]', 2800);
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    // Dissonant minor-second / tritone bowed-string psychological horror sting
    const freqs = [293.66, 311.13, 415.3, 830.6];
    freqs.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const filter = this.ctx!.createBiquadFilter();
      const gain = this.ctx!.createGain();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.linearRampToValueAtTime(f * (idx === 3 ? 1.03 : 0.985), now + 1.45);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1900, now);
      filter.frequency.exponentialRampToValueAtTime(750, now + 1.5);
      filter.Q.value = 3.2;

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(idx === 3 ? 0.16 : 0.22, now + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.65);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now);
      osc.stop(now + 1.7);
    });
  }

  public playDoorAjarCreak(x?: number, y?: number, z?: number) {
    if (performance.now() < this.cctvDoorCreakSuppressUntil) {
      this.cctvDoorCreakSuppressUntil = 0;
      return;
    }
    if (!this.ctx || !this.sfxGain || this.disposed) return;

    if (x === undefined || y === undefined || z === undefined) {
      if (this.defaultDoorAudioTarget) {
        void this.playDoorPositionalCreak(this.defaultDoorAudioTarget);
        return;
      }
    }

    const px = x ?? 0;
    const py = y ?? 1.6;
    const pz = z ?? -6.0;

    void this.getDoorCreakBuffer().then((buffer) => {
      if (!buffer || !this.ctx || !this.sfxGain || this.disposed) return;
      const now = this.ctx.currentTime;
      const panner = this.createSpatialPanner(px, py, pz);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.62, now);

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(gain);
      gain.connect(panner);
      panner.connect(this.sfxGain);
      src.onended = () => {
        try {
          src.disconnect();
          gain.disconnect();
          panner.disconnect();
        } catch {
          // Ignore
        }
      };
      src.start(now);
      this.showSdhCue('[صدای جیرجیر لولا]', '[Hinge creaks]', 2400);
    });
  }

  public playDoorSlamLock(x = 0, y = 1.6, z = -6.0) {
    this.showSdhCue('[صدای کوبیده شدن در]', '[Door slams shut]', 2800);
    if (!this.ctx || !this.sfxGain) return;

    const triggerWithBuffer = (buffer: AudioBuffer) => {
      if (!this.ctx || !this.sfxGain || this.disposed) return;
      const now = this.ctx.currentTime;
      const panner = this.createSpatialPanner(x, y, z);
      panner.refDistance = 2.0;
      panner.maxDistance = 15;
      panner.rolloffFactor = 1.1;

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(1.0, now);

      src.connect(gain);
      gain.connect(panner);
      panner.connect(this.sfxGain);
      src.start(now);
    };

    const cached = this.decodedBuffers.get('/audio/door_slam_lock.mp3');
    if (cached) {
      triggerWithBuffer(cached);
      return;
    }

    void this.loadAudioBuffer('/audio/door_slam_lock.mp3').then((loaded) => {
      if (loaded) {
        triggerWithBuffer(loaded);
      } else {
        // Procedural slam fallback if file unavailable
        this.playBlackoutSnap();
        this.playLockOpen();
      }
    });
  }

  public playPaperRustle() {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1750 + Math.random() * 550, now);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now, Math.random() * 2.5, 0.13);
  }

  public playPaperSnap() {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Crisp dry parchment snap
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2600;
    bp.Q.value = 1.9;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now);
    ng.gain.linearRampToValueAtTime(0.28, now + 0.008);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.sfxGain);
    src.start(now, Math.random() * 2, 0.1);

    // Subtle warm harmonic confirmation chime
    [523.25, 783.99].forEach((freq, idx) => {
      const t = now + idx * 0.045;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  /**
   * Heavy muffled knocking + eerie distant vocal-formant resonance originating
   * from the chained Front Entrance Door in the hallway.
   */
  public playFrontDoorKnocking(x: number, y: number, z: number) {
    this.showSdhCue('[کوبیده شدن سنگین بر در]', '[Heavy knocking at the door]', 2800);
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const panner = this.createSpatialPanner(x, y, z);
    panner.refDistance = 3.2;
    panner.maxDistance = 28;
    panner.rolloffFactor = 0.65;
    panner.connect(this.sfxGain);

    // 4 heavy muffled oak knocks (urgent, slightly uneven spacing)
    const knockTimes = [0.0, 0.29, 0.56, 0.92];
    knockTimes.forEach((offset, idx) => {
      const t = now + offset;
      const strength = idx === 3 ? 1.0 : 0.82 + (idx % 2) * 0.14;

      // Deep hollow wood resonance
      const osc = this.ctx!.createOscillator();
      const lp = this.ctx!.createBiquadFilter();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(118 - idx * 4, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.13);

      lp.type = 'lowpass';
      lp.frequency.value = 260;

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.92 * strength, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(panner);
      osc.start(t);
      osc.stop(t + 0.22);

      // Muffled wood impact transient + iron chain rattle behind door
      const hit = this.ctx!.createBufferSource();
      hit.buffer = this.noiseBuffer!;
      const hitFilter = this.ctx!.createBiquadFilter();
      hitFilter.type = 'bandpass';
      hitFilter.frequency.value = 340;
      hitFilter.Q.value = 1.4;
      const hitGain = this.ctx!.createGain();
      hitGain.gain.setValueAtTime(0.0001, t);
      hitGain.gain.linearRampToValueAtTime(0.55 * strength, t + 0.006);
      hitGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);

      hit.connect(hitFilter);
      hitFilter.connect(hitGain);
      hitGain.connect(panner);
      hit.start(t, idx * 0.35, 0.16);
    });

    // Subtle distant low-passed eerie vocal sigh/hum trailing the knocks
    const voiceStart = now + 0.36;
    const voiceOsc = this.ctx.createOscillator();
    const voiceFormant = this.ctx.createBiquadFilter();
    const voiceGain = this.ctx.createGain();
    voiceOsc.type = 'sawtooth';
    voiceOsc.frequency.setValueAtTime(228, voiceStart);
    voiceOsc.frequency.linearRampToValueAtTime(196, voiceStart + 1.15);
    voiceOsc.frequency.linearRampToValueAtTime(178, voiceStart + 2.1);

    voiceFormant.type = 'bandpass';
    voiceFormant.frequency.setValueAtTime(520, voiceStart);
    voiceFormant.frequency.linearRampToValueAtTime(410, voiceStart + 2.0);
    voiceFormant.Q.value = 4.2;

    voiceGain.gain.setValueAtTime(0.0001, voiceStart);
    voiceGain.gain.linearRampToValueAtTime(0.14, voiceStart + 0.28);
    voiceGain.gain.exponentialRampToValueAtTime(0.0001, voiceStart + 2.15);

    voiceOsc.connect(voiceFormant);
    voiceFormant.connect(voiceGain);
    voiceGain.connect(panner);
    voiceOsc.start(voiceStart);
    voiceOsc.stop(voiceStart + 2.2);
  }

  /**
   * Realistic wooden floorboard pry/lift sound (`/audio/floorboard_open.mp3`).
   */
  public playFloorboardOpen(x: number, y: number, z: number) {
    this.showSdhCue('[صدای باز شدن تخته کف]', '[Floorboard opens]', 2200);
    if (!this.ctx || !this.sfxGain) return;

    const triggerWithBuffer = (buffer: AudioBuffer) => {
      if (!this.ctx || !this.sfxGain || this.disposed) return;
      const now = this.ctx.currentTime;
      const panner = this.createSpatialPanner(x, y, z);
      panner.refDistance = 1.6;
      panner.maxDistance = 12;
      panner.rolloffFactor = 1.1;

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.95, now);

      src.connect(gain);
      gain.connect(panner);
      panner.connect(this.sfxGain);
      src.start(now);
    };

    const cached = this.decodedBuffers.get('/audio/floorboard_open.mp3');
    if (cached) {
      triggerWithBuffer(cached);
      return;
    }

    void this.loadAudioBuffer('/audio/floorboard_open.mp3').then((loaded) => {
      if (loaded) {
        triggerWithBuffer(loaded);
      }
    });
  }

  /**
   * Realistic wooden floorboard break/snap sound (`/audio/floorboard_break.mp3`) on wrong sequence.
   */
  public playFloorboardBreak(x: number, y: number, z: number) {
    this.showSdhCue('[شکستن و کوبیده شدن تخته‌ها]', '[Floorboards snap shut]', 2600);
    if (!this.ctx || !this.sfxGain) return;

    const triggerWithBuffer = (buffer: AudioBuffer) => {
      if (!this.ctx || !this.sfxGain || this.disposed) return;
      const now = this.ctx.currentTime;
      const panner = this.createSpatialPanner(x, y, z);
      panner.refDistance = 1.8;
      panner.maxDistance = 14;
      panner.rolloffFactor = 1.0;

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(1.0, now);

      src.connect(gain);
      gain.connect(panner);
      panner.connect(this.sfxGain);
      src.start(now);
    };

    const cached = this.decodedBuffers.get('/audio/floorboard_break.mp3');
    if (cached) {
      triggerWithBuffer(cached);
      return;
    }

    void this.loadAudioBuffer('/audio/floorboard_break.mp3').then((loaded) => {
      if (loaded) {
        triggerWithBuffer(loaded);
      }
    });
  }

  public playFloorboardPryCreak(x: number, y: number, z: number) {
    this.playFloorboardOpen(x, y, z);
  }

  public playFloorboardSnapCreak(x: number, y: number, z: number) {
    this.playFloorboardBreak(x, y, z);
  }

  /**
   * Muted wooden thud when settling objects into the cavity or closing floorboards flush.
   */
  public playFloorboardCloseThud(x: number, y: number, z: number) {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const panner = this.createSpatialPanner(x, y, z);
    panner.refDistance = 1.5;
    panner.maxDistance = 11;
    panner.connect(this.sfxGain);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.48, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(gain);
    gain.connect(panner);
    osc.start(now);
    osc.stop(now + 0.2);

    const clack = this.ctx.createBufferSource();
    clack.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.value = 580;
    lp.Q.value = 1.2;
    const clackGain = this.ctx.createGain();
    clackGain.gain.setValueAtTime(0.0001, now);
    clackGain.gain.linearRampToValueAtTime(0.34, now + 0.006);
    clackGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    clack.connect(lp);
    lp.connect(clackGain);
    clackGain.connect(panner);
    clack.start(now, Math.random() * 2, 0.14);
  }

  /**
   * Three heavy, ominous knocks on the front entrance door at the far end of the straight hallway (4:00 AM trigger).
   */
  public playThreeHeavyEntranceKnocks(x = 18.92, y = 5.1, z = -20.35) {
    this.showSdhCue('[سه ضربه سنگین به در ورودی]', '[Three heavy knocks at the front door]', 3200);
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const panner = this.createSpatialPanner(x, y, z);
    panner.refDistance = 6.2;
    panner.maxDistance = 42;
    panner.rolloffFactor = 0.42;
    panner.connect(this.sfxGain);

    // Exactly 3 heavy deliberate oak knocks echoing down the long straight hallway
    const knockOffsets = [0.0, 0.46, 0.92];
    knockOffsets.forEach((offset, idx) => {
      const t = now + offset;
      const strength = idx === 2 ? 1.0 : 0.88 + idx * 0.06;

      // Deep booming door-slab resonance
      const osc = this.ctx!.createOscillator();
      const lp = this.ctx!.createBiquadFilter();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(108 - idx * 4, t);
      osc.frequency.exponentialRampToValueAtTime(34, t + 0.22);

      lp.type = 'lowpass';
      lp.frequency.value = 240;

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(1.0 * strength, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(panner);
      osc.start(t);
      osc.stop(t + 0.31);

      // Sharp oak panel impact + iron latch vibration
      const hit = this.ctx!.createBufferSource();
      hit.buffer = this.noiseBuffer!;
      const hitFilter = this.ctx!.createBiquadFilter();
      hitFilter.type = 'bandpass';
      hitFilter.frequency.value = 390;
      hitFilter.Q.value = 1.25;
      const hitGain = this.ctx!.createGain();
      hitGain.gain.setValueAtTime(0.0001, t);
      hitGain.gain.linearRampToValueAtTime(0.65 * strength, t + 0.006);
      hitGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);

      hit.connect(hitFilter);
      hitFilter.connect(hitGain);
      hitGain.connect(panner);
      hit.start(t, idx * 0.4, 0.22);
    });
  }

  private lastBookThudTime = 0;

  /**
   * Spatial heavy hardcover book impact thud for the 28-book Study avalanche jumpscare.
   */
  public playBookThud(x: number, y: number, z: number, intensity = 1) {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    // Prevent audio node saturation when multiple books strike within a single frame
    if (now - this.lastBookThudTime < 0.026) return;
    this.lastBookThudTime = now;

    const clamped = Math.max(0.25, Math.min(1.15, intensity));
    const panner = this.createSpatialPanner(x, y, z);
    panner.refDistance = 1.6;
    panner.maxDistance = 14;
    panner.rolloffFactor = 1.25;
    panner.connect(this.sfxGain);

    // 1. Heavy floorboard sub-thump
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'triangle';
    const startFreq = 128 + Math.random() * 34;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.12);
    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.linearRampToValueAtTime(0.58 * clamped, now + 0.006);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(oscGain);
    oscGain.connect(panner);
    osc.start(now);
    osc.stop(now + 0.18);

    // 2. Hardcover leather/page slap transient
    const slap = this.ctx.createBufferSource();
    slap.buffer = this.noiseBuffer;
    const slapFilter = this.ctx.createBiquadFilter();
    slapFilter.type = 'bandpass';
    slapFilter.frequency.value = 620 + Math.random() * 440;
    slapFilter.Q.value = 1.2;
    const slapGain = this.ctx.createGain();
    slapGain.gain.setValueAtTime(0.0001, now);
    slapGain.gain.linearRampToValueAtTime(0.46 * clamped, now + 0.005);
    slapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    slap.connect(slapFilter);
    slapFilter.connect(slapGain);
    slapGain.connect(panner);
    slap.start(now, Math.random() * 2.5, 0.13);
  }

  /**
   * Subtle spatial dripping water drop hitting the rusted sink basin in Act 2 Old Kitchen.
   */
  public playWaterDrip(x: number, y: number, z: number) {
    if (!this.ctx || !this.sfxGain || this.disposed) return;
    const now = this.ctx.currentTime;

    const panner = this.createSpatialPanner(x, y, z);
    panner.refDistance = 1.1;
    panner.maxDistance = 9.5;
    panner.rolloffFactor = 1.65;
    panner.connect(this.sfxGain);

    // Classic pitch-rising bubble plop resonance
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const base = 760 + Math.random() * 140;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 2.15, now + 0.055);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

    osc.connect(gain);
    gain.connect(panner);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  public showSdhCue(faCue: string, enCue: string, durationMs = 2600) {
    if (!this.settings.sdhSubtitles || this.disposed) return;
    if (this.sdhTimer !== null) {
      window.clearTimeout(this.sdhTimer);
      this.sdhTimer = null;
    }
    this.activeSdhCue = this.getSubtitleLanguage() === 'en' ? enCue : faCue;
    this.emitCombinedSubtitle();

    this.sdhTimer = window.setTimeout(() => {
      this.activeSdhCue = null;
      this.sdhTimer = null;
      this.emitCombinedSubtitle();
    }, durationMs);
  }

  public showSubtitle(
    speaker: string,
    text: string,
    durationMs = 6000,
    duckMusic = false,
    forceSubtitle = false,
  ) {
    if (this.subtitleTimer !== null) {
      window.clearTimeout(this.subtitleTimer);
      this.subtitleTimer = null;
    }
    this.voDuckingActive = duckMusic;
    this.updateDuckGain();

    if (!this.isSubtitlesActive() && !forceSubtitle) {
      this.activeDialogue = null;
      this.onSubtitle?.(null);
      this.subtitleTimer = window.setTimeout(() => {
        this.voDuckingActive = false;
        this.updateDuckGain();
        this.subtitleTimer = null;
      }, durationMs);
      return;
    }

    this.activeDialogue = { speaker, text, forceSubtitle };
    this.emitCombinedSubtitle();

    this.subtitleTimer = window.setTimeout(() => {
      this.activeDialogue = null;
      this.voDuckingActive = false;
      this.updateDuckGain();
      this.subtitleTimer = null;
      this.emitCombinedSubtitle();
    }, durationMs);
  }

  public showVoiceCueSubtitle(payload: SubtitlePayload) {
    if (this.disposed) return;
    if (this.subtitleTimer !== null) {
      window.clearTimeout(this.subtitleTimer);
      this.subtitleTimer = null;
    }
    const forceSubtitle = Boolean(
      payload.forceSubtitle || payload.cueId === 'mom_act4_look_mirror',
    );
    this.activeDialogue = null;
    this.activeVoicePayload = { ...payload, forceSubtitle };
    this.voDuckingActive = true;
    this.updateDuckGain();

    if (!this.isSubtitlesActive() && !forceSubtitle) {
      this.onSubtitle?.(null);
      return;
    }
    this.emitCombinedSubtitle();
  }

  public clearVoiceCueSubtitle(cueId?: string) {
    if (this.disposed) return;
    if (
      cueId &&
      this.activeVoicePayload &&
      String(this.activeVoicePayload.cueId) !== String(cueId)
    ) {
      return;
    }
    this.activeVoicePayload = null;
    this.voDuckingActive = false;
    this.updateDuckGain();
    this.emitCombinedSubtitle();
  }

  public playVO(clipId: string, lang: Language, durationMs = 7000) {
    const targetLang: Language = this.settings.englishSubtitles ? 'en' : lang;
    const clip = COPY[targetLang].voClips[clipId] ?? COPY[lang].voClips[clipId];
    if (!clip) return;
    this.showSubtitle(clip.speaker, clip.text, durationMs, true);
  }

  public dispose() {
    this.disposed = true;
    if (this.subtitleTimer !== null) {
      window.clearTimeout(this.subtitleTimer);
      this.subtitleTimer = null;
    }
    if (this.sdhTimer !== null) {
      window.clearTimeout(this.sdhTimer);
      this.sdhTimer = null;
    }
    if (this.hallwayFadeTimer !== null) {
      window.clearTimeout(this.hallwayFadeTimer);
      this.hallwayFadeTimer = null;
    }
    if (this.studyFadeTimer !== null) {
      window.clearTimeout(this.studyFadeTimer);
      this.studyFadeTimer = null;
    }
    if (this.livingIllusionFadeTimer !== null) {
      window.clearTimeout(this.livingIllusionFadeTimer);
      this.livingIllusionFadeTimer = null;
    }
    this.stopTvStaticLoop();
    this.stopCrtCctvHum();
    this.stopBulbBuzz();
    this.stopLivingRoomAudio();
    this.stopEndingAmbient();
    this.detachPositionalDoorTargets();
    if (this.threeListener) {
      this.threeListener.removeFromParent();
      this.threeListener = null;
    }
    this.listenerCamera = null;
    if (this.livingIllusionMediaNode) {
      try {
        this.livingIllusionMediaNode.disconnect();
      } catch {
        // Ignore disconnect error
      }
      this.livingIllusionMediaNode = null;
    }
    if (this.livingIllusionEl) {
      try {
        this.livingIllusionEl.pause();
        this.livingIllusionEl.removeAttribute('src');
        this.livingIllusionEl.load();
      } catch {
        // Ignore media element cleanup error
      }
      this.livingIllusionEl = null;
    }
    [
      this.lobbySource,
      this.act1Source,
      this.hallwaySource,
      this.studySource,
      this.livingIllusionSource,
    ].forEach((src) => {
      if (!src) return;
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Ignore
      }
    });
    this.lobbySource = null;
    this.act1Source = null;
    this.hallwaySource = null;
    this.studySource = null;
    this.livingIllusionSource = null;
    [
      this.lobbyGain,
      this.act1Gain,
      this.hallwayGain,
      this.studyGain,
      this.livingIllusionGain,
      this.musicDuckGain,
      this.ambienceGain,
      this.sfxGain,
      this.masterGain,
    ].forEach((gainNode) => {
      if (!gainNode) return;
      try {
        gainNode.disconnect();
      } catch {
        // Ignore disconnect error
      }
    });
    this.lobbyGain = null;
    this.act1Gain = null;
    this.hallwayGain = null;
    this.studyGain = null;
    this.livingIllusionGain = null;
    this.musicDuckGain = null;
    this.ambienceGain = null;
    this.sfxGain = null;
    this.masterGain = null;
    // Keep the shared AudioContext alive across lobby returns so soundManager,
    // voiceDialogueManager, and subsequent AudioManager instances remain functional.
    this.ctx = null;
  }
}
