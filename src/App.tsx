import { useCallback, useEffect, useRef, useState } from 'react';
import { BrightnessCalibrationOverlay, GameHUD } from './components/GameHUD';
import { LoadingScreen } from './components/LoadingScreen';
import { MainMenu } from './components/MainMenu';
import {
  OrientationBlockerOverlay,
  enterFullscreen,
  isFullscreenActive,
  isMobilePortraitBlocked,
  isTouchOrMobileDevice,
  requestMobileFullscreen,
  tryLockLandscapeOrientation,
} from './components/OrientationBlockerOverlay';
import {
  DEFAULT_SETTINGS_STATE,
  type SettingsState,
} from './components/SettingsMenu';
import { CheshmEngine, type MenuCameraView } from './game/CheshmEngine';
import {
  getAssetPreloadSnapshot,
  subscribeAssetPreload,
} from './game/core/assetPreloader';
import type { CheckpointSaveData } from './game/core/saveManager';
import { soundManager } from './game/core/soundManager';
import { COPY } from './game/localization';
import type {
  GameSettings,
  GraphicsQuality,
  HudSnapshot,
  Inspect3DItemId,
  Language,
  LanternMode,
  PreGameOptions,
  ShadowQuality,
} from './game/types';

const SETTINGS_STORAGE_KEY = 'cheshm_settings_v1';
const BRIGHTNESS_CALIBRATED_STORAGE_KEY = 'cheshm_brightness_calibrated_v1';

function isBrightnessCalibrated(): boolean {
  try {
    return window.localStorage.getItem(BRIGHTNESS_CALIBRATED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function markBrightnessCalibrated(): void {
  try {
    window.localStorage.setItem(BRIGHTNESS_CALIBRATED_STORAGE_KEY, '1');
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

const DEFAULT_SETTINGS: GameSettings = {
  language: DEFAULT_SETTINGS_STATE.language,
  graphicsQuality: DEFAULT_SETTINGS_STATE.graphicsQuality,
  shadows: DEFAULT_SETTINGS_STATE.shadows,
  subtitlesEnabled: false,
  sdhSubtitles: DEFAULT_SETTINGS_STATE.sdhSubtitles,
  englishSubtitles: DEFAULT_SETTINGS_STATE.englishSubtitles,
  brightnessCalibration: DEFAULT_SETTINGS_STATE.brightness,
  mouseSensitivity: DEFAULT_SETTINGS_STATE.cameraSensitivity,
  headBobEnabled: DEFAULT_SETTINGS_STATE.headBobbing,
  reduceShake: DEFAULT_SETTINGS_STATE.reduceAnxietyShake,
  masterVolume: DEFAULT_SETTINGS_STATE.masterVolume / 100,
  ambienceVolume: DEFAULT_SETTINGS_STATE.musicVolume / 100,
  sfxVolume: DEFAULT_SETTINGS_STATE.sfxVolume / 100,
  muted: DEFAULT_SETTINGS_STATE.muteAll,
};

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function loadPersistedSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings> | null;
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_SETTINGS };
    const language: Language = parsed.language === 'en' ? 'en' : 'fa';
    const graphicsQuality: GraphicsQuality =
      parsed.graphicsQuality === 'auto' ||
      parsed.graphicsQuality === 'potato' ||
      parsed.graphicsQuality === 'low' ||
      parsed.graphicsQuality === 'medium_low' ||
      parsed.graphicsQuality === 'medium' ||
      parsed.graphicsQuality === 'high'
        ? parsed.graphicsQuality
        : DEFAULT_SETTINGS.graphicsQuality;
    const shadows: ShadowQuality =
      parsed.shadows === 'off' || parsed.shadows === 'soft'
        ? parsed.shadows
        : DEFAULT_SETTINGS.shadows;
    return {
      language,
      graphicsQuality,
      shadows,
      subtitlesEnabled: parsed.subtitlesEnabled === true,
      sdhSubtitles: parsed.sdhSubtitles === true,
      englishSubtitles: parsed.englishSubtitles === true,
      brightnessCalibration: clampNumber(
        parsed.brightnessCalibration,
        0.5,
        2.4,
        DEFAULT_SETTINGS.brightnessCalibration,
      ),
      mouseSensitivity: clampNumber(
        parsed.mouseSensitivity,
        0.2,
        2.5,
        DEFAULT_SETTINGS.mouseSensitivity,
      ),
      headBobEnabled:
        typeof parsed.headBobEnabled === 'boolean'
          ? parsed.headBobEnabled
          : DEFAULT_SETTINGS.headBobEnabled,
      reduceShake:
        typeof parsed.reduceShake === 'boolean'
          ? parsed.reduceShake
          : DEFAULT_SETTINGS.reduceShake,
      masterVolume: clampNumber(
        parsed.masterVolume,
        0,
        1,
        DEFAULT_SETTINGS.masterVolume,
      ),
      ambienceVolume: clampNumber(
        parsed.ambienceVolume,
        0,
        1,
        DEFAULT_SETTINGS.ambienceVolume,
      ),
      sfxVolume: clampNumber(parsed.sfxVolume, 0, 1, DEFAULT_SETTINGS.sfxVolume),
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : DEFAULT_SETTINGS.muted,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function savePersistedSettings(next: GameSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'menu',
  lanternMode: 2,
  stressLevel: 8,
  pointerLocked: false,
  audioUnlocked: false,
  showAudioGate: false,
  doorSecretDiscovered: false,
  doorUnlocked: false,
  doorWideOpen: false,
  inHallway: false,
  inStudy: false,
  inKitchen: false,
  doctorNameDiscovered: false,
  studyBulb2Exploded: false,
  archiveLedgerCollected: false,
  studyScrapsCollected: 0,
  jigsawSolved: false,
  jigsawSnappedCount: 0,
  jigsawAvailableCount: 11,
  jigsawSelectedPiece: null,
  hollowBookCollected: false,
  isCrouching: false,
  isFocusZoomed: false,
  inspectZoom: 1,
  caseObjective: 'living_room',
  boxUnlocked: false,
  lanternAssembled: false,
  hoveredProp: null,
  subtitle: null,
  isTouchDevice: false,
  webglError: null,
  inventory: [],
  inventoryOpen: false,
  activeInspection: null,
  endingFade: 0,
  endingChoiceVisible: false,
  endingVariant: null,
  endingStats: {
    playTimeSeconds: 0,
    cluesCount: 0,
    puzzlesSolvedCount: 0,
    wrongAttempts: 0,
    totalHintsUsed: 0,
    hintsEnabled: true,
    heartConditionMode: false,
    studyAllDocumentsCollected: false,
    chessSolved: false,
  },
  graphicsApplyProgress: null,
  lowFpsNotice: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CheshmEngine | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => loadPersistedSettings());
  const settingsRef = useRef<GameSettings>(settings);
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    ...INITIAL_HUD,
    phase: isBrightnessCalibrated() ? 'menu' : 'calibration',
  }));
  const [bootProgress, setBootProgress] = useState<number>(0);
  const [bootStatus, setBootStatus] = useState<string>(
    () => COPY[settings.language].loading.audio,
  );
  const [bootReady, setBootReady] = useState<boolean>(false);
  const [hasEnteredHouse, setHasEnteredHouse] = useState<boolean>(false);
  const [isOrientationBlocked, setIsOrientationBlocked] = useState<boolean>(() =>
    isMobilePortraitBlocked(),
  );
  const [assetsPreloaded, setAssetsPreloaded] = useState<boolean>(
    () => getAssetPreloadSnapshot().done,
  );
  const [bootAllowed, setBootAllowed] = useState<boolean>(
    () => !isMobilePortraitBlocked() && getAssetPreloadSnapshot().done,
  );
  const [engineGeneration, setEngineGeneration] = useState<number>(0);
  const autoStartLoopRef = useRef<boolean>(false);
  const preGameOptionsRef = useRef<PreGameOptions>({
    hintsEnabled: true,
    heartConditionMode: false,
  });

  useEffect(() => {
    document.documentElement.lang = settingsRef.current.language;
    document.documentElement.dir = settingsRef.current.language === 'fa' ? 'rtl' : 'ltr';
  }, []);

  useEffect(() => {
    const snap = getAssetPreloadSnapshot();
    if (snap.done) {
      setAssetsPreloaded(true);
      return;
    }
    return subscribeAssetPreload((next) => {
      if (next.done) {
        setAssetsPreloaded(true);
      }
    });
  }, []);

  useEffect(() => {
    if (!isOrientationBlocked && assetsPreloaded) {
      setBootAllowed(true);
    }
  }, [isOrientationBlocked, assetsPreloaded]);

  useEffect(() => {
    if (!bootAllowed) return;

    let cancelled = false;
    let engine: CheshmEngine | null = null;
    let rafId = 0;

    if (engineGeneration > 0) {
      const shouldAutoStartLoop = autoStartLoopRef.current;
      autoStartLoopRef.current = false;
      rafId = window.requestAnimationFrame(() => {
        if (cancelled || !mountRef.current) return;
        void (async () => {
          const created = await CheshmEngine.createAsync(
            mountRef.current!,
            settingsRef.current,
            (snapshot) => {
              setHud(snapshot);
            },
            undefined,
            { startInCalibration: !isBrightnessCalibrated() },
          );
          if (cancelled) {
            created.dispose();
            return;
          }
          engine = created;
          engineRef.current = created;
          created.setOrientationBlocked(isMobilePortraitBlocked());
          if (shouldAutoStartLoop) {
            created.setRunAccessibilityOptions(preGameOptionsRef.current);
            await created.unlockAudio();
            if (!cancelled) {
              await created.startFromAct1Loop();
            }
          } else {
            await created.unlockAudio();
          }
        })();
      });

      return () => {
        cancelled = true;
        window.cancelAnimationFrame(rafId);
        engine?.dispose();
        engineRef.current = null;
      };
    }

    rafId = window.requestAnimationFrame(() => {
      if (cancelled || !mountRef.current) return;
      const loadingCopy = COPY[settingsRef.current.language].loading;
      setBootProgress(85);
      setBootStatus(loadingCopy.building);

      void (async () => {
        const created = await CheshmEngine.createAsync(
          mountRef.current!,
          settingsRef.current,
          (snapshot) => {
            setHud(snapshot);
          },
          (progress, statusKey) => {
            if (cancelled) return;
            setBootProgress(progress);
            setBootStatus(COPY[settingsRef.current.language].loading[statusKey]);
          },
          { startInCalibration: !isBrightnessCalibrated() },
        );
        if (cancelled) {
          created.dispose();
          return;
        }
        engine = created;
        engineRef.current = created;
        created.setOrientationBlocked(isMobilePortraitBlocked());
        setBootProgress(100);
        setBootStatus(COPY[settingsRef.current.language].loading.ready);
        setBootReady(true);
      })();
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      engine?.dispose();
      engineRef.current = null;
    };
  }, [engineGeneration, bootAllowed]);

  const mergeMenuSettings = useCallback((menuSettings: SettingsState): GameSettings => {
    const next: GameSettings = {
      ...settingsRef.current,
      language: menuSettings.language,
      graphicsQuality: menuSettings.graphicsQuality,
      shadows: menuSettings.shadows,
      brightnessCalibration: clampNumber(
        menuSettings.brightness,
        0.5,
        2.4,
        DEFAULT_SETTINGS.brightnessCalibration,
      ),
      muted: menuSettings.muteAll,
      masterVolume: menuSettings.masterVolume / 100,
      ambienceVolume: menuSettings.musicVolume / 100,
      sfxVolume: menuSettings.sfxVolume / 100,
      mouseSensitivity: menuSettings.cameraSensitivity,
      reduceShake: menuSettings.reduceAnxietyShake,
      headBobEnabled: menuSettings.headBobbing,
      sdhSubtitles: menuSettings.sdhSubtitles,
      englishSubtitles: menuSettings.englishSubtitles,
      subtitlesEnabled: menuSettings.sdhSubtitles || menuSettings.englishSubtitles,
    };
    document.documentElement.lang = next.language;
    document.documentElement.dir = next.language === 'fa' ? 'rtl' : 'ltr';
    settingsRef.current = next;
    setSettings(next);
    savePersistedSettings(next);
    return next;
  }, []);

  const handleMenuSettingsChange = useCallback(
    (menuSettings: SettingsState) => {
      const next = mergeMenuSettings(menuSettings);
      engineRef.current?.updateSettings(next);
    },
    [mergeMenuSettings],
  );

  const handleStartDive = useCallback(
    (menuSettings: SettingsState, preGameOptions: PreGameOptions) => {
      enterFullscreen();
      preGameOptionsRef.current = preGameOptions;
      const next = mergeMenuSettings(menuSettings);
      engineRef.current?.setRunAccessibilityOptions(preGameOptions);
      engineRef.current?.updateSettings(next);
      void engineRef.current?.startDive();
    },
    [mergeMenuSettings],
  );

  const handleContinueGame = useCallback(
    (menuSettings: SettingsState, save: CheckpointSaveData) => {
      enterFullscreen();
      preGameOptionsRef.current = {
        hintsEnabled: save.hintsEnabled,
        heartConditionMode: save.heartConditionMode,
      };
      const next = mergeMenuSettings(menuSettings);
      engineRef.current?.updateSettings(next);
      void engineRef.current?.continueFromCheckpoint(save);
    },
    [mergeMenuSettings],
  );

  const handleMenuHoverStart = useCallback((hovering: boolean) => {
    engineRef.current?.setMenuHoverStart(hovering);
  }, []);

  const handleMenuViewChange = useCallback((view: MenuCameraView) => {
    engineRef.current?.setMenuView(view);
  }, []);

  const handleUnlockAudio = useCallback(() => {
    soundManager.unlock();
    enterFullscreen();
    void engineRef.current?.unlockAudio();
  }, []);

  const handleLoadingEnterStart = useCallback(() => {
    soundManager.unlock();
    enterFullscreen();
    void engineRef.current?.unlockAudio();
  }, []);

  const handleLoadingEnterComplete = useCallback(() => {
    if (isTouchOrMobileDevice()) {
      tryLockLandscapeOrientation();
    }
    setHasEnteredHouse(true);
  }, []);

  const handleUpdateSettings = useCallback((next: GameSettings) => {
    const normalized: GameSettings = {
      ...next,
      brightnessCalibration: clampNumber(
        next.brightnessCalibration,
        0.5,
        2.4,
        DEFAULT_SETTINGS.brightnessCalibration,
      ),
    };
    document.documentElement.lang = normalized.language;
    document.documentElement.dir = normalized.language === 'fa' ? 'rtl' : 'ltr';
    settingsRef.current = normalized;
    setSettings(normalized);
    savePersistedSettings(normalized);
    engineRef.current?.updateSettings(normalized);
  }, []);

  const handleConfirmCalibration = useCallback(() => {
    markBrightnessCalibrated();
    requestMobileFullscreen();
    tryLockLandscapeOrientation();
    engineRef.current?.confirmCalibration();
  }, []);

  const handleStart = useCallback(() => {
    requestMobileFullscreen();
    tryLockLandscapeOrientation();
    void engineRef.current?.startGame();
  }, []);

  const handleOrientationBlockedChange = useCallback((blocked: boolean) => {
    setIsOrientationBlocked(blocked);
    engineRef.current?.setOrientationBlocked(blocked);
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (isFullscreenActive() && isTouchOrMobileDevice()) {
        tryLockLandscapeOrientation();
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', onFullscreenChange);
    };
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.pauseGame();
  }, []);

  const handleResume = useCallback(() => {
    requestMobileFullscreen();
    engineRef.current?.resumeGame();
  }, []);

  const handleToggleInventory = useCallback(() => {
    engineRef.current?.toggleInventory();
  }, []);

  const handleOpenInventoryItem = useCallback((id: Inspect3DItemId) => {
    engineRef.current?.useInventoryItem(id);
  }, []);

  const handleDropInventoryItem = useCallback((id: Inspect3DItemId) => {
    engineRef.current?.dropInventoryItem(id);
  }, []);

  const handleTakeInspected = useCallback(() => {
    engineRef.current?.takeInspectedItem();
  }, []);

  const handleOpenCrimsonBook = useCallback(() => {
    engineRef.current?.openCrimsonBookInInspection();
  }, []);

  const handleCloseInspection = useCallback(() => {
    engineRef.current?.closeInspection();
  }, []);

  const handleRotateInspection = useCallback((dx: number, dy: number) => {
    engineRef.current?.rotateInspection3D(dx, dy);
  }, []);

  const handleZoomInspection = useCallback((delta: number) => {
    engineRef.current?.zoomInspection3D(delta);
  }, []);

  const handleCycleLantern = useCallback(() => {
    engineRef.current?.cycleLanternMode();
  }, []);

  const handleSelectLanternMode = useCallback((mode: LanternMode) => {
    engineRef.current?.setLanternMode(mode);
  }, []);

  const handleInspect = useCallback(() => {
    engineRef.current?.inspectHoveredProp();
  }, []);

  const handleJoystickMove = useCallback((x: number, y: number) => {
    engineRef.current?.setJoystickInput(x, y);
  }, []);

  const handleTouchLookDelta = useCallback((dx: number, dy: number) => {
    engineRef.current?.applyTouchLookDelta(dx, dy);
  }, []);

  const handleSubmitLockbox = useCallback((code: string) => {
    return engineRef.current?.tryUnlockBox(code) ?? false;
  }, []);

  const handleCloseLockbox = useCallback(() => {
    engineRef.current?.closeLockbox();
  }, []);

  const handleDialClick = useCallback(() => {
    engineRef.current?.playLockboxDialClick();
  }, []);

  const handleRotateJigsawPiece = useCallback((deltaRad: number) => {
    engineRef.current?.rotateJigsawPiece(deltaRad);
  }, []);

  const handleCloseJigsaw = useCallback(() => {
    engineRef.current?.closeJigsawPuzzle();
  }, []);

  const handleToggleCrouch = useCallback(() => {
    engineRef.current?.toggleCrouch();
  }, []);

  const handleToggleFocusZoom = useCallback(() => {
    engineRef.current?.toggleTouchFocusZoom();
  }, []);

  const handleSelectEndingChoice = useCallback((choice: 'awakening' | 'denial') => {
    engineRef.current?.selectEndingChoice(choice);
  }, []);

  const handleRequestHint = useCallback(() => {
    engineRef.current?.requestPuzzleHint();
  }, []);

  const handleReturnToMainMenu = useCallback(() => {
    autoStartLoopRef.current = false;
    engineRef.current?.dispose();
    engineRef.current = null;
    setHud({
      ...INITIAL_HUD,
      phase: isBrightnessCalibrated() ? 'menu' : 'calibration',
    });
    setEngineGeneration((gen) => gen + 1);
  }, []);

  const handleRestartEternalLoop = useCallback(() => {
    autoStartLoopRef.current = true;
    engineRef.current?.dispose();
    engineRef.current = null;
    setHud({
      ...INITIAL_HUD,
      phase: 'playing',
      endingFade: 1,
    });
    setEngineGeneration((gen) => gen + 1);
  }, []);

  const showMainMenu = hud.phase === 'menu' || hud.phase === 'diving';
  const showGameHud =
    hud.phase !== 'menu' &&
    hud.phase !== 'diving' &&
    hud.phase !== 'calibration' &&
    hud.phase !== 'title';

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#090a0d]">
      <div
        ref={mountRef}
        className="h-full w-full"
        style={
          hud.webglError
            ? { filter: `brightness(${settings.brightnessCalibration})` }
            : undefined
        }
      />

      {showMainMenu && (
        <MainMenu
          onStartDive={handleStartDive}
          onContinueGame={handleContinueGame}
          onSettingsChange={handleMenuSettingsChange}
          onMenuViewChange={handleMenuViewChange}
          onHoverStartChange={handleMenuHoverStart}
          isExiting={hud.phase === 'diving'}
          audioUnlocked={hud.audioUnlocked}
          showAudioGate={hasEnteredHouse && hud.showAudioGate}
          onUnlockAudio={handleUnlockAudio}
          initialSettings={{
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
          }}
          resolvedGraphicsQuality={hud.resolvedGraphicsQuality}
          graphicsApplyProgress={hud.graphicsApplyProgress ?? null}
        />
      )}

      {!hasEnteredHouse && (
        <LoadingScreen
          progress={bootProgress}
          statusText={bootStatus}
          language={settings.language}
          isReady={bootReady}
          canStartPreload={!isOrientationBlocked}
          onEnterStart={handleLoadingEnterStart}
          onEnter={handleLoadingEnterComplete}
        />
      )}

      {hasEnteredHouse && hud.phase === 'calibration' && (
        <BrightnessCalibrationOverlay
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onConfirm={handleConfirmCalibration}
        />
      )}

      {showGameHud && (
        <GameHUD
          hud={hud}
          settings={settings}
          onConfirmCalibration={handleConfirmCalibration}
          onStart={handleStart}
          onPause={handlePause}
          onResume={handleResume}
          onToggleInventory={handleToggleInventory}
          onOpenInventoryItem={handleOpenInventoryItem}
          onDropInventoryItem={handleDropInventoryItem}
          onTakeInspected={handleTakeInspected}
          onOpenCrimsonBook={handleOpenCrimsonBook}
          onCloseInspection={handleCloseInspection}
          onRotateInspection={handleRotateInspection}
          onZoomInspection={handleZoomInspection}
          onCycleLantern={handleCycleLantern}
          onSelectLanternMode={handleSelectLanternMode}
          onInspect={handleInspect}
          onUpdateSettings={handleUpdateSettings}
          onJoystickMove={handleJoystickMove}
          onTouchLookDelta={handleTouchLookDelta}
          onSubmitLockbox={handleSubmitLockbox}
          onCloseLockbox={handleCloseLockbox}
          onDialClick={handleDialClick}
          onRotateJigsawPiece={handleRotateJigsawPiece}
          onCloseJigsaw={handleCloseJigsaw}
          onToggleCrouch={handleToggleCrouch}
          onToggleFocusZoom={handleToggleFocusZoom}
          onSelectEndingChoice={handleSelectEndingChoice}
          onRequestHint={handleRequestHint}
          onReturnToMainMenu={handleReturnToMainMenu}
          onRestartEternalLoop={handleRestartEternalLoop}
        />
      )}

      <OrientationBlockerOverlay
        language={settings.language}
        onBlockedChange={handleOrientationBlockedChange}
      />
    </main>
  );
}
