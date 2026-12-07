/**
 * Full-Asset Initial Preloader with Byte-Level Progress, Rolling Throughput Measurement,
 * Slow-Connection Detection (< 500 KB/s), and Persistent In-Memory + Cache-API Lookup.
 *
 * Ensures 100% of project assets (textures, 3D/video files, all audio SFX/music/ambient,
 * and all voice dialogue subfolders) are downloaded during the initial LoadingScreen
 * so zero network requests occur during gameplay or between Acts.
 */

export const SHORT_AUDIO_BYTE_LIMIT = 400 * 1024; // 400 KB threshold for upfront AudioBuffer decoding

export const MIRROR_ENDING_REFLECTION_URL = '/images/mirror_ending_reflection.png';

export const PUZZLE_CANVAS_IMAGE_URLS = [
  '/images/canvas_1.webp',
  '/images/canvas_2.webp',
  '/images/canvas_3.webp',
  '/images/canvas_4.webp',
] as const;

export const HALLWAY_PAINTING_IMAGE_URLS = [
  '/images/painting_family_portrait.webp',
  '/images/painting_decrepit_mansion.webp',
  '/images/painting_oldman_reflection.webp',
  '/images/painting_still_life_lanterns.webp',
  '/images/painting_veranda_shadow.webp',
  '/images/painting_journey_forest.webp',
  '/images/painting_twisted_roots.webp',
] as const;

export const MIRROR_ENDING_REFLECTION_URLS = [
  MIRROR_ENDING_REFLECTION_URL,
] as const;

export interface PreloadAssetEntry {
  url: string;
  expectedBytes: number;
  category: 'image' | 'video' | 'audio' | 'voice';
  optional?: boolean;
}

/**
 * Complete inventory of 100% of project assets across public/images,
 * public/video, public/assets/aistudio, public/audio, and public/audio/voice/*.
 */
export const FULL_ASSET_MANIFEST: readonly PreloadAssetEntry[] = [
  // Mirror reflection texture & Act 1 4-canvas rotation puzzle artwork
  { url: '/images/mirror_ending_reflection.png', expectedBytes: 3_330_995, category: 'image' },
  { url: '/images/canvas_1.webp', expectedBytes: 209_824, category: 'image' },
  { url: '/images/canvas_2.webp', expectedBytes: 227_322, category: 'image' },
  { url: '/images/canvas_3.webp', expectedBytes: 234_288, category: 'image' },
  { url: '/images/canvas_4.webp', expectedBytes: 258_538, category: 'image' },

  // Regular Hallway & Long Hallway decorative oil paintings
  { url: '/images/painting_family_portrait.webp', expectedBytes: 235_160, category: 'image' },
  { url: '/images/painting_decrepit_mansion.webp', expectedBytes: 247_834, category: 'image' },
  { url: '/images/painting_oldman_reflection.webp', expectedBytes: 247_890, category: 'image' },
  { url: '/images/painting_still_life_lanterns.webp', expectedBytes: 336_788, category: 'image' },
  { url: '/images/painting_veranda_shadow.webp', expectedBytes: 360_294, category: 'image' },
  { url: '/images/painting_journey_forest.webp', expectedBytes: 394_084, category: 'image' },
  { url: '/images/painting_twisted_roots.webp', expectedBytes: 233_868, category: 'image' },

  // Video assets
  { url: '/video/old_man_cctv.mp4', expectedBytes: 1_142_610, category: 'video' },

  // AI Studio audio fallbacks
  { url: '/assets/aistudio/ending_theme_7a4d6c1f.mp3', expectedBytes: 3_276_799, category: 'audio' },
  { url: '/assets/aistudio/Hallway.part1_no-ContBass__682ec3f3.mp3', expectedBytes: 2_109_857, category: 'audio' },
  { url: '/assets/aistudio/library_s_windows_c2ff9c48.mp3', expectedBytes: 2_562_088, category: 'audio' },
  { url: '/assets/aistudio/return_to_start_c0ac1673.mp3', expectedBytes: 699_663, category: 'audio' },

  // Public /audio/ SFX, ambient & music tracks
  { url: '/audio/act1_ambient.mp3', expectedBytes: 1_105_128, category: 'audio' },
  { url: '/audio/after_old_man_death.mp3', expectedBytes: 2_720_958, category: 'audio' },
  { url: '/audio/bulb_shatter.mp3', expectedBytes: 47_520, category: 'audio' },
  { url: '/audio/cabinet_slam.mp3', expectedBytes: 10_000, category: 'audio' },
  { url: '/audio/clock_bell.mp3', expectedBytes: 276_211, category: 'audio' },
  { url: '/audio/credits_theme.mp3', expectedBytes: 878_594, category: 'audio' },
  { url: '/audio/door_close.mp3', expectedBytes: 45_974, category: 'audio' },
  { url: '/audio/door_open_1.mp3', expectedBytes: 34_271, category: 'audio' },
  { url: '/audio/door_open_2.mp3', expectedBytes: 36_779, category: 'audio' },
  { url: '/audio/door_slam_lock.mp3', expectedBytes: 17_181, category: 'audio' },
  { url: '/audio/door_sound-1.mp3', expectedBytes: 34_271, category: 'audio' },
  { url: '/audio/door_sound.mp3', expectedBytes: 34_271, category: 'audio' },
  { url: '/audio/ending2_theme.mp3', expectedBytes: 1_110_979, category: 'audio' },
  { url: '/audio/ending_theme.mp3', expectedBytes: 1_638_444, category: 'audio' },
  { url: '/audio/fireplace_crackle.mp3', expectedBytes: 207_561, category: 'audio' },
  { url: '/audio/footstep_wood_heavy.mp3', expectedBytes: 287_555, category: 'audio' },
  { url: '/audio/footstep_wood_normal.mp3', expectedBytes: 493_190, category: 'audio' },
  { url: '/audio/fridge_hum.mp3', expectedBytes: 336_711, category: 'audio' },
  { url: '/audio/hallway_ambient.mp3', expectedBytes: 1_054_973, category: 'audio' },
  { url: '/audio/jumpscare_impact.mp3', expectedBytes: 219_009, category: 'audio' },
  { url: '/audio/key_pry_pipe.mp3', expectedBytes: 111_168, category: 'audio' },
  { url: '/audio/kitchen_clock.mp3', expectedBytes: 736_443, category: 'audio' },
  { url: '/audio/library_books_fall.mp3', expectedBytes: 91_114, category: 'audio' },
  { url: '/audio/living_illusion_theme.mp3', expectedBytes: 699_663, category: 'audio' },
  { url: '/audio/lobby_theme.mp3', expectedBytes: 1_031_149, category: 'audio' },
  { url: '/audio/mental_attack.mp3', expectedBytes: 0, category: 'audio', optional: true },
  { url: '/audio/mirror_jumpscare.mp3', expectedBytes: 71_520, category: 'audio' },
  { url: '/audio/morse_0930.mp3', expectedBytes: 239_535, category: 'audio' },
  { url: '/audio/oldman_window_rain.mp3', expectedBytes: 1_320_691, category: 'audio' },
  { url: '/audio/puzzle_solved.mp3', expectedBytes: 121_581, category: 'audio' },
  { url: '/audio/stone_dial_grind.mp3', expectedBytes: 180_916, category: 'audio' },
  { url: '/audio/study_ambient.mp3', expectedBytes: 768_671, category: 'audio' },
  { url: '/audio/tv_jumpscare.mp3', expectedBytes: 30_799, category: 'audio' },
  { url: '/audio/tv_static.mp3', expectedBytes: 327_620, category: 'audio' },
  { url: '/audio/water_drip.mp3', expectedBytes: 14_209, category: 'audio' },
  { url: '/audio/floorboard_open.mp3', expectedBytes: 25_389, category: 'audio' },
  { url: '/audio/floorboard_break.mp3', expectedBytes: 13_293, category: 'audio' },
  { url: '/audio/floorboard_plank.mp3', expectedBytes: 0, category: 'audio', optional: true },

  // Voice Dialogue - Mother (/audio/voice/mom/)
  { url: '/audio/voice/mom/mom_act1_midnight.mp3', expectedBytes: 109_548, category: 'voice' },
  { url: '/audio/voice/mom/mom_act2_mirror_shatter.mp3', expectedBytes: 186_870, category: 'voice' },
  { url: '/audio/voice/mom/mom_act3_door_plea.mp3', expectedBytes: 212_784, category: 'voice' },
  { url: '/audio/voice/mom/mom_act4_police_whisper.mp3', expectedBytes: 204_425, category: 'voice' },
  { url: '/audio/voice/mom/mom_ending1_awakening.mp3', expectedBytes: 133_372, category: 'voice' },
  { url: '/audio/voice/mom/mom_mirror_look.mp3', expectedBytes: 105_871, category: 'voice' },

  // Voice Dialogue - Narrator (/audio/voice/narrator/)
  { url: '/audio/voice/narrator/narrator_act1_intro.mp3', expectedBytes: 665_434, category: 'voice' },
  { url: '/audio/voice/narrator/narrator_act1_lantern_slit.mp3', expectedBytes: 337_754, category: 'voice' },
  { url: '/audio/voice/narrator/narrator_act1_livingroom.mp3', expectedBytes: 706_394, category: 'voice' },
  { url: '/audio/voice/narrator/narrator_act2_checkmate.mp3', expectedBytes: 353_636, category: 'voice' },
  { url: '/audio/voice/narrator/narrator_act2_seven_nights.mp3', expectedBytes: 586_439, category: 'voice' },
  { url: '/audio/voice/narrator/narrator_act3_4am.mp3', expectedBytes: 348_621, category: 'voice' },
  { url: '/audio/voice/narrator/narrator_act3_hide_body.mp3', expectedBytes: 741_502, category: 'voice' },
  { url: '/audio/voice/narrator/narrator_act4_madness_peak.mp3', expectedBytes: 639_102, category: 'voice' },
  { url: '/audio/voice/narrator/narrator_scream_reply.mp3', expectedBytes: 117_220, category: 'voice' },
  { url: '/audio/voice/narrator/narrator_oldman_reply.mp3', expectedBytes: 57_762, category: 'voice' },
  { url: '/audio/voice/narrator/narrator_invite_in_short.mp3', expectedBytes: 80_927, category: 'voice' },
  { url: '/audio/voice/narrator/narrator_ending1_confession.mp3', expectedBytes: 258_341, category: 'voice' },
  { url: '/audio/voice/narrator/narrator_ending2_denial.mp3', expectedBytes: 262_103, category: 'voice' },
  { url: '/audio/voice/narrator/narrator_act1_kitchen_loop.mp3', expectedBytes: 0, category: 'voice', optional: true },
  { url: '/audio/voice/narrator/narrator_act2_see_eye.mp3', expectedBytes: 0, category: 'voice', optional: true },

  // Voice Dialogue - Police Officer (/audio/voice/officer/)
  { url: '/audio/voice/officer/officer_act3_door_knock.mp3', expectedBytes: 181_334, category: 'voice' },
  { url: '/audio/voice/officer/officer_act4_whisper.mp3', expectedBytes: 123_675, category: 'voice' },
  { url: '/audio/voice/officer/officer_scream_question.mp3', expectedBytes: 21_963, category: 'voice' },
  { url: '/audio/voice/officer/officer_oldman_question.mp3', expectedBytes: 33_631, category: 'voice' },

  // Voice Dialogue - Old Man (/audio/voice/old_man/)
  { url: '/audio/voice/old_man/old_man_bed_creak.mp3', expectedBytes: 185_174, category: 'voice' },
  { url: '/audio/voice/old_man/old_man_checkmate_death.mp3', expectedBytes: 226_262, category: 'voice' },
  { url: '/audio/voice/old_man/old_man_chess_intro.mp3', expectedBytes: 323_414, category: 'voice' },
  { url: '/audio/voice/old_man/old_man_chess_lose_1.mp3', expectedBytes: 260_438, category: 'voice' },
  { url: '/audio/voice/old_man/old_man_chess_lose_2.mp3', expectedBytes: 200_534, category: 'voice' },
  { url: '/audio/voice/old_man/old_man_chess_lose_3.mp3', expectedBytes: 156_758, category: 'voice' },
] as const;

export interface AssetPreloadSnapshot {
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
  speedKBps: number;
  isSlowConnection: boolean;
  completedFiles: number;
  totalFiles: number;
  done: boolean;
}

const INITIAL_TOTAL_BYTES = FULL_ASSET_MANIFEST.reduce(
  (sum, item) => sum + item.expectedBytes,
  0,
);

// Persistent in-memory lookup tables
const cachedUint8Arrays = new Map<string, Uint8Array>();
const cachedBlobs = new Map<string, Blob>();
const cachedBlobUrls = new Map<string, string>();
const missingAssetUrls = new Set<string>();
const inFlightDownloads = new Map<string, Promise<Blob | null>>();

// Mirror ending reflection image singleton
let preloadedMirrorEndingImage: HTMLImageElement | null = null;
let mirrorPreloadPromise: Promise<HTMLImageElement | null> | null = null;
const mirrorReadyListeners = new Set<(img: HTMLImageElement) => void>();

// Act 1 4-canvas puzzle artwork singletons
const preloadedPuzzleCanvasImages = new Map<string, HTMLImageElement>();
let puzzleCanvasPreloadPromise: Promise<void> | null = null;

// Decorative hallway oil paintings singletons
const preloadedHallwayPaintingImages = new Map<string, HTMLImageElement>();
let hallwayPaintingPreloadPromise: Promise<void> | null = null;

// Rolling 3-second throughput window
interface ThroughputSample {
  timestampMs: number;
  bytes: number;
}
const throughputWindow: ThroughputSample[] = [];
const ROLLING_WINDOW_MS = 3000;
const SLOW_SPEED_THRESHOLD_KBPS = 500;

let preloadStartedAtMs = 0;
let fullPreloadPromise: Promise<AssetPreloadSnapshot> | null = null;
let rollingMonitorInterval: number | null = null;

let currentSnapshot: AssetPreloadSnapshot = {
  downloadedBytes: 0,
  totalBytes: INITIAL_TOTAL_BYTES,
  percent: 0,
  speedKBps: 0,
  isSlowConnection: false,
  completedFiles: 0,
  totalFiles: FULL_ASSET_MANIFEST.length,
  done: false,
};

const preloadListeners = new Set<(snapshot: AssetPreloadSnapshot) => void>();
const completionCallbacks = new Set<() => Promise<void> | void>();

// Save native fetch before installing cache-first interceptor
const nativeFetch: typeof window.fetch =
  typeof window !== 'undefined' && typeof window.fetch === 'function'
    ? window.fetch.bind(window)
    : fetch;

let fetchInterceptorInstalled = false;

function normalizeAssetPath(input: string): string {
  try {
    if (input.startsWith('http://') || input.startsWith('https://')) {
      const parsed = new URL(input, window.location.origin);
      if (parsed.origin === window.location.origin) {
        return parsed.pathname;
      }
      return input;
    }
  } catch {
    // Ignore URL parse error
  }
  return input.startsWith('/') ? input : `/${input}`;
}

function getMimeTypeForUrl(url: string): string {
  const lower = url.toLowerCase();
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'application/octet-stream';
}

/**
 * Installs a transparent cache-first `window.fetch` interceptor for all project
 * asset paths (`/audio/`, `/video/`, `/images/`, `/textures/`, `/assets/aistudio/`).
 * Any module calling `fetch()` during boot or gameplay receives an immediate in-memory
 * `Response` with zero duplicate network traffic.
 */
function installAssetFetchInterceptor(): void {
  if (fetchInterceptorInstalled || typeof window === 'undefined') return;
  fetchInterceptorInstalled = true;

  const interceptedFetch: typeof window.fetch = async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input.url;

    const path = normalizeAssetPath(rawUrl);
    const isManagedAsset =
      path.startsWith('/audio/') ||
      path.startsWith('/video/') ||
      path.startsWith('/images/') ||
      path.startsWith('/textures/') ||
      path.startsWith('/assets/aistudio/');

    if (isManagedAsset && (!init?.method || init.method.toUpperCase() === 'GET')) {
      const existingBlob = cachedBlobs.get(path);
      if (existingBlob) {
        return new Response(existingBlob.slice(0), {
          status: 200,
          headers: {
            'Content-Type': existingBlob.type || getMimeTypeForUrl(path),
            'Content-Length': String(existingBlob.size),
          },
        });
      }

      if (missingAssetUrls.has(path)) {
        return new Response(null, { status: 404, statusText: 'Not Found (Optional Asset)' });
      }

      const pending = inFlightDownloads.get(path);
      if (pending) {
        const blob = await pending;
        if (blob) {
          return new Response(blob.slice(0), {
            status: 200,
            headers: {
              'Content-Type': blob.type || getMimeTypeForUrl(path),
              'Content-Length': String(blob.size),
            },
          });
        }
        return new Response(null, { status: 404, statusText: 'Not Found' });
      }
    }

    return nativeFetch(input, init);
  };

  try {
    Object.defineProperty(window, 'fetch', {
      value: interceptedFetch,
      configurable: true,
      writable: true,
    });
  } catch {
    // In environments where window.fetch is non-configurable and getter-only,
    // direct lookup functions (getCachedAssetBytes / getCachedAssetBlobUrl) still serve all cached assets.
  }
}

function computeRollingSpeedKBps(nowMs: number): { speedKBps: number; isSlow: boolean } {
  const cutoff = nowMs - ROLLING_WINDOW_MS;
  while (throughputWindow.length > 0 && throughputWindow[0].timestampMs < cutoff) {
    throughputWindow.shift();
  }

  const elapsedSinceStartMs = Math.max(1, nowMs - preloadStartedAtMs);
  const windowDurationMs = Math.min(ROLLING_WINDOW_MS, elapsedSinceStartMs);

  let bytesInWindow = 0;
  for (let i = 0; i < throughputWindow.length; i++) {
    bytesInWindow += throughputWindow[i].bytes;
  }

  const speedKBps =
    windowDurationMs > 150 ? (bytesInWindow / 1024) / (windowDurationMs / 1000) : 0;

  // Trigger slow connection warning if loading has been active for >= 1.2s,
  // is not yet complete, and rolling 3-second throughput is below 500 KB/s (or stalled).
  const isSlow =
    !currentSnapshot.done &&
    elapsedSinceStartMs >= 1200 &&
    speedKBps < SLOW_SPEED_THRESHOLD_KBPS;

  return {
    speedKBps: Math.round(speedKBps * 10) / 10,
    isSlow,
  };
}

function emitPreloadSnapshot(
  partial?: Partial<AssetPreloadSnapshot>,
  allowPreFlightReset = false,
): void {
  const nowMs = performance.now();
  const { speedKBps, isSlow } = computeRollingSpeedKBps(nowMs);

  const requestedTotal = partial?.totalBytes ?? currentSnapshot.totalBytes;
  const nextTotal = allowPreFlightReset
    ? Math.max(1, requestedTotal)
    : Math.max(currentSnapshot.totalBytes, requestedTotal);
  const rawDownloaded = partial?.downloadedBytes ?? currentSnapshot.downloadedBytes;
  const nextDownloaded = Math.min(
    nextTotal,
    Math.max(currentSnapshot.downloadedBytes, rawDownloaded),
  );
  const nextDone = partial?.done ?? currentSnapshot.done;
  const rawPercent =
    nextTotal > 0 ? (nextDownloaded / nextTotal) * 100 : 0;
  const percent = nextDone
    ? 100
    : Math.min(99, Math.max(currentSnapshot.percent, Math.floor(rawPercent)));

  currentSnapshot = {
    downloadedBytes: nextDone ? nextTotal : nextDownloaded,
    totalBytes: nextTotal,
    percent,
    speedKBps,
    isSlowConnection: nextDone ? false : isSlow,
    completedFiles: partial?.completedFiles ?? currentSnapshot.completedFiles,
    totalFiles: partial?.totalFiles ?? currentSnapshot.totalFiles,
    done: nextDone,
  };

  preloadListeners.forEach((listener) => {
    try {
      listener(currentSnapshot);
    } catch {
      // Ignore subscriber error
    }
  });
}

/**
 * Registers an optional async post-download hook (e.g., upfront `< 400KB` SFX/voice AudioBuffer decoding)
 * that runs right before `startFullAssetPreload()` marks the preloader 100% done.
 */
export function registerPreloadCompletionTask(task: () => Promise<void> | void): void {
  completionCallbacks.add(task);
}

/**
 * Subscribes to real-time byte progress and rolling throughput snapshots.
 */
export function subscribeAssetPreload(
  listener: (snapshot: AssetPreloadSnapshot) => void,
): () => void {
  preloadListeners.add(listener);
  listener(currentSnapshot);
  return () => {
    preloadListeners.delete(listener);
  };
}

export function getAssetPreloadSnapshot(): AssetPreloadSnapshot {
  return currentSnapshot;
}

/**
 * Returns a fresh cloned `ArrayBuffer` for a preloaded asset URL (safe for `AudioContext.decodeAudioData`,
 * which detaches its input buffer), or `null` if the asset was an optional 404.
 */
export function getCachedAssetBytes(url: string): ArrayBuffer | null {
  const path = normalizeAssetPath(url);
  const bytes = cachedUint8Arrays.get(path);
  if (!bytes) return null;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

/**
 * Returns the exact byte size of a preloaded asset from RAM, or 0 if not cached.
 */
export function getCachedAssetSize(url: string): number {
  const path = normalizeAssetPath(url);
  return cachedUint8Arrays.get(path)?.byteLength ?? cachedBlobs.get(path)?.size ?? 0;
}

/**
 * Returns the cached `Blob` for a preloaded asset URL, or `null` if missing.
 */
export function getCachedAssetBlob(url: string): Blob | null {
  const path = normalizeAssetPath(url);
  return cachedBlobs.get(path) ?? null;
}

/**
 * Returns a persistent `blob:` object URL (`URL.createObjectURL`) for a preloaded asset,
 * ideal for playing long music tracks or video files via `HTMLAudioElement` / `HTMLVideoElement`
 * without decoding multi-megabyte PCM buffers into mobile RAM.
 */
export function getCachedAssetBlobUrl(url: string): string | null {
  const path = normalizeAssetPath(url);
  const existingUrl = cachedBlobUrls.get(path);
  if (existingUrl) return existingUrl;

  const blob = cachedBlobs.get(path);
  if (!blob) return null;

  const objectUrl = URL.createObjectURL(blob);
  cachedBlobUrls.set(path, objectUrl);
  return objectUrl;
}

export function isAssetKnownMissing(url: string): boolean {
  return missingAssetUrls.has(normalizeAssetPath(url));
}

async function resolvePreFlightAssetSizes(): Promise<number[]> {
  const resolved = FULL_ASSET_MANIFEST.map((entry) => entry.expectedBytes);
  const indices = FULL_ASSET_MANIFEST.map((_, idx) => idx);
  const concurrency = 16;

  const runProbeWorker = async () => {
    while (indices.length > 0) {
      const idx = indices.shift();
      if (idx === undefined) break;
      const entry = FULL_ASSET_MANIFEST[idx];
      const path = normalizeAssetPath(entry.url);

      const existing = cachedBlobs.get(path);
      if (existing) {
        resolved[idx] = existing.size;
        continue;
      }

      const controller =
        typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timeoutId =
        controller && typeof window !== 'undefined'
          ? window.setTimeout(() => controller.abort(), 550)
          : null;

      try {
        const res = await nativeFetch(path, {
          method: 'HEAD',
          signal: controller?.signal,
        });
        const contentType = res.headers.get('content-type') ?? '';
        if (!res.ok || contentType.includes('text/html')) {
          resolved[idx] = 0;
          continue;
        }
        const lenHeader = res.headers.get('content-length');
        const parsedLen = lenHeader ? parseInt(lenHeader, 10) : NaN;
        if (Number.isFinite(parsedLen) && parsedLen > 0) {
          resolved[idx] = parsedLen;
        }
      } catch {
        // Keep manifest expectedBytes fallback when HEAD is unsupported or times out
      } finally {
        if (timeoutId !== null && typeof window !== 'undefined') {
          window.clearTimeout(timeoutId);
        }
      }
    }
  };

  const probeWorkers: Promise<void>[] = [];
  for (let i = 0; i < concurrency; i++) {
    probeWorkers.push(runProbeWorker());
  }
  await Promise.all(probeWorkers);
  return resolved;
}

async function streamDownloadSingleAsset(
  entry: PreloadAssetEntry,
  initialExpectedBytes: number,
  onChunkBytes: (deltaBytes: number) => void,
  onMeasuredEntryBytes: (measuredBytes: number) => void,
  cacheStorage: Cache | null,
): Promise<Blob | null> {
  const path = normalizeAssetPath(entry.url);
  const existing = cachedBlobs.get(path);
  if (existing) {
    onMeasuredEntryBytes(existing.size);
    return existing;
  }

  const downloadTask = (async (): Promise<Blob | null> => {
    let targetExpected = initialExpectedBytes;
    const controller =
      typeof AbortController !== 'undefined' ? new AbortController() : null;
    let timedOut = false;
    let inactivityTimerId: number | null = null;
    let hardTimeoutId: number | null = null;

    const resetInactivityTimer = () => {
      if (!controller || typeof window === 'undefined') return;
      if (inactivityTimerId !== null) {
        window.clearTimeout(inactivityTimerId);
      }
      inactivityTimerId = window.setTimeout(() => {
        timedOut = true;
        try {
          controller.abort();
        } catch {
          // Ignore abort error
        }
      }, 15_000);
    };

    if (controller && typeof window !== 'undefined') {
      resetInactivityTimer();
      hardTimeoutId = window.setTimeout(() => {
        timedOut = true;
        try {
          controller.abort();
        } catch {
          // Ignore abort error
        }
      }, 45_000);
    }

    try {
      const response = await nativeFetch(path, {
        signal: controller?.signal,
      });
      resetInactivityTimer();

      if (!response.ok) {
        missingAssetUrls.add(path);
        onMeasuredEntryBytes(0);
        return null;
      }

      const contentType = response.headers.get('content-type') ?? '';
      // Vite SPA fallback returns index.html (text/html) for nonexistent optional files
      if (contentType.includes('text/html')) {
        missingAssetUrls.add(path);
        onMeasuredEntryBytes(0);
        return null;
      }

      const contentLengthHeader = response.headers.get('content-length');
      const headerBytes = contentLengthHeader ? parseInt(contentLengthHeader, 10) : NaN;
      if (Number.isFinite(headerBytes) && headerBytes > 0 && headerBytes !== targetExpected) {
        targetExpected = headerBytes;
        onMeasuredEntryBytes(headerBytes);
      }

      const mimeType = contentType.split(';')[0].trim() || getMimeTypeForUrl(path);
      let combinedBytes: Uint8Array;

      if (response.body && typeof response.body.getReader === 'function') {
        const reader = response.body.getReader();
        const chunks: Uint8Array[] = [];
        let receivedLength = 0;

        while (true) {
          const { done, value } = await reader.read();
          resetInactivityTimer();
          if (done) break;
          if (value && value.byteLength > 0) {
            chunks.push(value);
            receivedLength += value.byteLength;
            onChunkBytes(value.byteLength);
          }
        }

        combinedBytes = new Uint8Array(receivedLength);
        let offset = 0;
        for (let i = 0; i < chunks.length; i++) {
          combinedBytes.set(chunks[i], offset);
          offset += chunks[i].byteLength;
        }
      } else {
        const ab = await response.arrayBuffer();
        combinedBytes = new Uint8Array(ab);
        onChunkBytes(combinedBytes.byteLength);
      }

      // Reconcile actual stream length against tracked entry total
      if (combinedBytes.byteLength !== targetExpected) {
        onMeasuredEntryBytes(combinedBytes.byteLength);
      }

      const blob = new Blob([combinedBytes.buffer as ArrayBuffer], { type: mimeType });
      cachedUint8Arrays.set(path, combinedBytes);
      cachedBlobs.set(path, blob);
      if (!cachedBlobUrls.has(path)) {
        cachedBlobUrls.set(path, URL.createObjectURL(blob));
      }

      if (cacheStorage) {
        void cacheStorage
          .put(
            path,
            new Response(blob.slice(0), {
              status: 200,
              headers: {
                'Content-Type': mimeType,
                'Content-Length': String(blob.size),
              },
            }),
          )
          .catch(() => {});
      }

      return blob;
    } catch {
      if (!timedOut) {
        missingAssetUrls.add(path);
      }
      onMeasuredEntryBytes(0);
      return null;
    } finally {
      if (typeof window !== 'undefined') {
        if (inactivityTimerId !== null) window.clearTimeout(inactivityTimerId);
        if (hardTimeoutId !== null) window.clearTimeout(hardTimeoutId);
      }
      inFlightDownloads.delete(path);
    }
  })();

  inFlightDownloads.set(path, downloadTask);
  return downloadTask;
}

/**
 * Starts (or returns the active singleton promise for) the 100% full-asset initial preload.
 * Resolves exact pre-flight Content-Length sizes up front, streams every file via
 * `fetch()` + `ReadableStream`, tracks monotonic byte progress and rolling 3-second
 * download throughput, and decodes short `< 400KB` SFX/voice buffers before completing.
 */
export function startFullAssetPreload(): Promise<AssetPreloadSnapshot> {
  installAssetFetchInterceptor();

  if (fullPreloadPromise) {
    return fullPreloadPromise;
  }

  preloadStartedAtMs = performance.now();
  emitPreloadSnapshot(
    {
      downloadedBytes: 0,
      totalBytes: INITIAL_TOTAL_BYTES,
    },
    true,
  );

  fullPreloadPromise = (async (): Promise<AssetPreloadSnapshot> => {
    const preFlightSizes = await resolvePreFlightAssetSizes();
    const entryMeasuredBytes = [...preFlightSizes];
    const preFlightTotal = Math.max(
      1,
      entryMeasuredBytes.reduce((sum, bytes) => sum + bytes, 0),
    );

    let runningDownloadedBytes = 0;
    let runningTotalBytes = preFlightTotal;
    let completedCount = 0;

    preloadStartedAtMs = performance.now();
    emitPreloadSnapshot(
      {
        downloadedBytes: 0,
        totalBytes: runningTotalBytes,
      },
      true,
    );

    if (typeof window !== 'undefined' && rollingMonitorInterval === null) {
      rollingMonitorInterval = window.setInterval(() => {
        if (currentSnapshot.done) {
          if (rollingMonitorInterval !== null) {
            window.clearInterval(rollingMonitorInterval);
            rollingMonitorInterval = null;
          }
          return;
        }
        emitPreloadSnapshot();
      }, 250);
    }

    let cacheStorage: Cache | null = null;
    if (typeof window !== 'undefined' && 'caches' in window) {
      try {
        cacheStorage = await window.caches.open('cheshm-full-assets-v1');
      } catch {
        cacheStorage = null;
      }
    }

    const onChunkBytes = (deltaBytes: number) => {
      const nowMs = performance.now();
      runningDownloadedBytes += deltaBytes;
      throughputWindow.push({ timestampMs: nowMs, bytes: deltaBytes });
      const clampedDownloaded = Math.min(runningTotalBytes, runningDownloadedBytes);
      emitPreloadSnapshot({
        downloadedBytes: clampedDownloaded,
        totalBytes: runningTotalBytes,
      });
    };

    const updateMeasuredEntryBytes = (index: number, measuredBytes: number) => {
      entryMeasuredBytes[index] = Math.max(0, measuredBytes);
      let newlyMeasuredTotal = 0;
      for (let i = 0; i < entryMeasuredBytes.length; i++) {
        newlyMeasuredTotal += entryMeasuredBytes[i];
      }
      // Enforce monotonic totalBytes so the displayed MB total never shrinks mid-load
      runningTotalBytes = Math.max(
        runningTotalBytes,
        runningDownloadedBytes,
        newlyMeasuredTotal,
      );
      emitPreloadSnapshot({
        downloadedBytes: Math.min(runningTotalBytes, runningDownloadedBytes),
        totalBytes: runningTotalBytes,
      });
    };

    // Concurrent worker pool (4 parallel streams) for smooth byte-level progress
    const queue = FULL_ASSET_MANIFEST.map((entry, index) => ({ entry, index }));
    const concurrency = 4;

    const runWorker = async () => {
      while (queue.length > 0) {
        const nextItem = queue.shift();
        if (!nextItem) break;
        const { entry, index } = nextItem;
        await streamDownloadSingleAsset(
          entry,
          preFlightSizes[index],
          onChunkBytes,
          (measuredBytes) => updateMeasuredEntryBytes(index, measuredBytes),
          cacheStorage,
        );
        completedCount += 1;
        emitPreloadSnapshot({
          downloadedBytes: Math.min(runningTotalBytes, runningDownloadedBytes),
          totalBytes: runningTotalBytes,
          completedFiles: completedCount,
        });
      }
    };

    const workers: Promise<void>[] = [];
    for (let i = 0; i < concurrency; i++) {
      workers.push(runWorker());
    }
    await Promise.all(workers);

    // Prepare the Mirror Ending Reflection, Act 1 4-canvas, and Hallway painting HTMLImageElements from cached Blob URLs
    await Promise.all([
      preloadMirrorEndingReflectionImage(),
      preloadPuzzleCanvasImages(),
      preloadHallwayPaintingImages(),
    ]);

    // Run registered post-download tasks (e.g. upfront decoding of < 400KB SFX and voice lines)
    // Guarded with a bounded timeout so suspended iOS WebKit AudioContexts never stall loading completion.
    for (const task of completionCallbacks) {
      try {
        await Promise.race([
          Promise.resolve(task()),
          new Promise<void>((resolve) => {
            if (typeof window !== 'undefined') {
              window.setTimeout(resolve, 8_000);
            } else {
              resolve();
            }
          }),
        ]);
      } catch {
        // Ignore individual decode failure
      }
    }

    if (rollingMonitorInterval !== null && typeof window !== 'undefined') {
      window.clearInterval(rollingMonitorInterval);
      rollingMonitorInterval = null;
    }

    emitPreloadSnapshot({
      downloadedBytes: runningTotalBytes,
      totalBytes: runningTotalBytes,
      completedFiles: FULL_ASSET_MANIFEST.length,
      done: true,
    });

    return currentSnapshot;
  })();

  return fullPreloadPromise;
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';

    let settled = false;
    let timeoutId: number | null = null;
    const finish = (result: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      if (timeoutId !== null && typeof window !== 'undefined') {
        window.clearTimeout(timeoutId);
      }
      img.onload = null;
      img.onerror = null;
      resolve(result);
    };

    if (typeof window !== 'undefined') {
      timeoutId = window.setTimeout(() => finish(null), 6_000);
    }

    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        finish(img);
      } else {
        finish(null);
      }
    };

    img.onerror = () => {
      finish(null);
    };

    img.src = src;
  });
}

async function decodeImageWithTimeout(img: HTMLImageElement, timeoutMs = 2_500): Promise<void> {
  if (typeof img.decode !== 'function') return;
  try {
    await Promise.race([
      img.decode(),
      new Promise<void>((resolve) => {
        if (typeof window !== 'undefined') {
          window.setTimeout(resolve, timeoutMs);
        } else {
          resolve();
        }
      }),
    ]);
  } catch {
    // Ignore decode rejection if onload already succeeded
  }
}

/**
 * Preloads the Act 4 / Ending mirror reflection artwork into an HTMLImageElement,
 * backed directly by the preloaded Blob URL when available so zero extra network requests occur.
 */
export function preloadMirrorEndingReflectionImage(): Promise<HTMLImageElement | null> {
  if (preloadedMirrorEndingImage) {
    return Promise.resolve(preloadedMirrorEndingImage);
  }
  if (mirrorPreloadPromise) {
    return mirrorPreloadPromise;
  }

  mirrorPreloadPromise = (async () => {
    const blobUrl = getCachedAssetBlobUrl(MIRROR_ENDING_REFLECTION_URL);
    const targetSrc = blobUrl ?? MIRROR_ENDING_REFLECTION_URL;
    const loaded = await loadImageElement(targetSrc);
    if (loaded) {
      await decodeImageWithTimeout(loaded);
      preloadedMirrorEndingImage = loaded;
      mirrorReadyListeners.forEach((cb) => {
        try {
          cb(loaded);
        } catch {
          // Ignore callback error
        }
      });
      mirrorReadyListeners.clear();
      return loaded;
    }
    return null;
  })();

  return mirrorPreloadPromise;
}

export function getPreloadedMirrorEndingImage(): HTMLImageElement | null {
  return preloadedMirrorEndingImage;
}

export function onMirrorEndingImageReady(callback: (img: HTMLImageElement) => void): () => void {
  if (preloadedMirrorEndingImage) {
    callback(preloadedMirrorEndingImage);
    return () => {};
  }
  mirrorReadyListeners.add(callback);
  void preloadMirrorEndingReflectionImage();
  return () => {
    mirrorReadyListeners.delete(callback);
  };
}

export function preloadPuzzleCanvasImages(): Promise<void> {
  if (puzzleCanvasPreloadPromise) {
    return puzzleCanvasPreloadPromise;
  }

  puzzleCanvasPreloadPromise = Promise.all(
    PUZZLE_CANVAS_IMAGE_URLS.map(async (url) => {
      if (preloadedPuzzleCanvasImages.has(url)) return;
      const blobUrl = getCachedAssetBlobUrl(url);
      const targetSrc = blobUrl ?? url;
      const loaded = await loadImageElement(targetSrc);
      if (loaded) {
        await decodeImageWithTimeout(loaded);
        preloadedPuzzleCanvasImages.set(url, loaded);
      }
    }),
  ).then(() => undefined);

  return puzzleCanvasPreloadPromise;
}

export function getPreloadedPuzzleCanvasImage(url: string): HTMLImageElement | null {
  return preloadedPuzzleCanvasImages.get(url) ?? null;
}

export function preloadHallwayPaintingImages(): Promise<void> {
  if (hallwayPaintingPreloadPromise) {
    return hallwayPaintingPreloadPromise;
  }

  hallwayPaintingPreloadPromise = Promise.all(
    HALLWAY_PAINTING_IMAGE_URLS.map(async (url) => {
      if (preloadedHallwayPaintingImages.has(url)) return;
      const blobUrl = getCachedAssetBlobUrl(url);
      const targetSrc = blobUrl ?? url;
      const loaded = await loadImageElement(targetSrc);
      if (loaded) {
        await decodeImageWithTimeout(loaded);
        preloadedHallwayPaintingImages.set(url, loaded);
      }
    }),
  ).then(() => undefined);

  return hallwayPaintingPreloadPromise;
}

export function getPreloadedHallwayPaintingImage(url: string): HTMLImageElement | null {
  return preloadedHallwayPaintingImages.get(url) ?? null;
}
