/**
 * Dynamic Active-Asset Initial Preloader with Real-Time Content-Length Discovery,
 * Byte-Level Progress, Rolling Throughput Measurement, Slow-Connection Detection (< 500 KB/s),
 * Integrity Verification & Targeted Retries, and Persistent In-Memory + Cache-API Lookup.
 *
 * Discovers active assets dynamically from `virtual:active-asset-manifest` (no hardcoded
 * file counts, static byte totals, or deleted-file entries).
 */

import { ACTIVE_ASSETS } from 'virtual:active-asset-manifest';

export const SHORT_AUDIO_BYTE_LIMIT = 400 * 1024; // 400 KB threshold for upfront AudioBuffer decoding

export type AssetCategory = 'image' | 'video' | 'audio' | 'voice';

export interface PreloadAssetEntry {
  url: string;
  category: AssetCategory;
}

export const ACTIVE_ASSET_MANIFEST: readonly PreloadAssetEntry[] = ACTIVE_ASSETS;

const ACTIVE_ASSET_URL_SET = new Set(
  ACTIVE_ASSET_MANIFEST.map((entry) => normalizeAssetPath(entry.url)),
);

export const MIRROR_ENDING_REFLECTION_URL =
  ACTIVE_ASSET_MANIFEST.find(
    (entry) =>
      entry.category === 'image' &&
      normalizeAssetPath(entry.url).includes('mirror_ending_reflection'),
  )?.url ?? '/images/mirror_ending_reflection.png';

export const PUZZLE_CANVAS_IMAGE_URLS: readonly string[] = ACTIVE_ASSET_MANIFEST.filter(
  (entry) =>
    entry.category === 'image' && /^\/images\/canvas_\d+\./i.test(normalizeAssetPath(entry.url)),
)
  .map((entry) => entry.url)
  .sort((a, b) => a.localeCompare(b));

export const HALLWAY_PAINTING_IMAGE_URLS: readonly string[] = ACTIVE_ASSET_MANIFEST.filter(
  (entry) =>
    entry.category === 'image' && /^\/images\/painting_/i.test(normalizeAssetPath(entry.url)),
)
  .map((entry) => entry.url)
  .sort((a, b) => a.localeCompare(b));

export const MIRROR_ENDING_REFLECTION_URLS: readonly string[] = ACTIVE_ASSET_URL_SET.has(
  normalizeAssetPath(MIRROR_ENDING_REFLECTION_URL),
)
  ? [MIRROR_ENDING_REFLECTION_URL]
  : [];

export type AssetPreloadStage =
  | 'downloading'
  | 'verifying'
  | 'retrying'
  | 'failed'
  | 'done';

export interface AssetPreloadSnapshot {
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
  speedKBps: number;
  isSlowConnection: boolean;
  completedFiles: number;
  totalFiles: number;
  stage: AssetPreloadStage;
  retryAttempt: number;
  maxRetries: number;
  failedCount: number;
  failedUrls: string[];
  done: boolean;
}

const MAX_AUTO_RETRIES = 3;

// Persistent in-memory lookup tables
const cachedUint8Arrays = new Map<string, Uint8Array>();
const cachedBlobs = new Map<string, Blob>();
const cachedBlobUrls = new Map<string, string>();
const expectedContentLengthByUrl = new Map<string, number>();
const missingAssetUrls = new Set<string>();
const inFlightDownloads = new Map<string, Promise<Blob | null>>();

// Per-entry dynamic size & download progress (sized directly from ACTIVE_ASSET_MANIFEST)
const entryLoadedBytes = new Array<number>(ACTIVE_ASSET_MANIFEST.length).fill(0);
const entryTotalBytes = new Array<number>(ACTIVE_ASSET_MANIFEST.length).fill(0);
const entryFinished = new Array<boolean>(ACTIVE_ASSET_MANIFEST.length).fill(false);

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

// Fallback decoded images map for any other manifest image entries
const extraDecodedImages = new Map<string, HTMLImageElement>();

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
let manualRetryPromise: Promise<AssetPreloadSnapshot> | null = null;
let rollingMonitorInterval: number | null = null;
let activeCacheStorage: Cache | null = null;

let currentSnapshot: AssetPreloadSnapshot = {
  downloadedBytes: 0,
  totalBytes: 0,
  percent: 0,
  speedKBps: 0,
  isSlowConnection: false,
  completedFiles: 0,
  totalFiles: ACTIVE_ASSET_MANIFEST.length,
  stage: 'downloading',
  retryAttempt: 0,
  maxRetries: MAX_AUTO_RETRIES,
  failedCount: 0,
  failedUrls: [],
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
  if (lower.endsWith('.m4a')) return 'audio/mp4';
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'application/octet-stream';
}

/**
 * Installs a transparent cache-first `window.fetch` interceptor for all project
 * asset paths (`/audio/`, `/video/`, `/images/`, `/textures/`, `/assets/`).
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
      path.startsWith('/assets/');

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

      if (isAssetKnownMissing(path)) {
        return new Response(null, { status: 404, statusText: 'Not Found' });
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
    currentSnapshot.stage !== 'failed' &&
    elapsedSinceStartMs >= 1200 &&
    speedKBps < SLOW_SPEED_THRESHOLD_KBPS;

  return {
    speedKBps: Math.round(speedKBps * 10) / 10,
    isSlow,
  };
}

function computeDynamicMetrics(): {
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
  completedFiles: number;
} {
  const count = ACTIVE_ASSET_MANIFEST.length;
  if (count === 0) {
    return {
      downloadedBytes: 0,
      totalBytes: 0,
      percent: 100,
      completedFiles: 0,
    };
  }

  let totalLoaded = 0;
  let totalKnown = 0;
  let knownCount = 0;
  let completedFiles = 0;

  for (let i = 0; i < count; i++) {
    totalLoaded += entryLoadedBytes[i];
    if (entryTotalBytes[i] > 0) {
      totalKnown += entryTotalBytes[i];
      knownCount += 1;
    }
    if (entryFinished[i]) {
      completedFiles += 1;
    }
  }

  const avgKnownSize = knownCount > 0 ? totalKnown / knownCount : 1;
  let weightedFractionSum = 0;
  let totalWeight = 0;

  for (let i = 0; i < count; i++) {
    const knownSize = entryTotalBytes[i];
    const weight = knownSize > 0 ? knownSize : avgKnownSize;
    const fraction = entryFinished[i]
      ? 1
      : knownSize > 0
        ? Math.min(0.99, entryLoadedBytes[i] / knownSize)
        : 0;
    weightedFractionSum += weight * fraction;
    totalWeight += weight;
  }

  const rawPercent = totalWeight > 0 ? (weightedFractionSum / totalWeight) * 100 : 0;
  return {
    downloadedBytes: totalLoaded,
    totalBytes: Math.max(totalLoaded, totalKnown),
    percent: Math.min(99, Math.floor(rawPercent)),
    completedFiles,
  };
}

function emitPreloadSnapshot(
  partial?: Partial<AssetPreloadSnapshot>,
  allowProgressReset = false,
): void {
  const nowMs = performance.now();
  const { speedKBps, isSlow } = computeRollingSpeedKBps(nowMs);
  const metrics = computeDynamicMetrics();

  const nextDone = partial?.done ?? currentSnapshot.done;
  const nextStage: AssetPreloadStage = nextDone
    ? 'done'
    : (partial?.stage ?? currentSnapshot.stage);

  const nextDownloaded =
    partial?.downloadedBytes ??
    (allowProgressReset
      ? metrics.downloadedBytes
      : Math.max(currentSnapshot.downloadedBytes, metrics.downloadedBytes));
  const nextTotal = Math.max(
    nextDownloaded,
    partial?.totalBytes ?? metrics.totalBytes,
    allowProgressReset ? 0 : currentSnapshot.totalBytes,
  );
  const rawPercent = partial?.percent ?? metrics.percent;
  const percent = nextDone
    ? 100
    : allowProgressReset
      ? Math.min(99, rawPercent)
      : Math.min(99, Math.max(currentSnapshot.percent, rawPercent));

  currentSnapshot = {
    downloadedBytes: nextDone ? nextTotal : nextDownloaded,
    totalBytes: nextTotal,
    percent,
    speedKBps,
    isSlowConnection:
      nextDone || nextStage === 'failed' ? false : isSlow,
    completedFiles: partial?.completedFiles ?? metrics.completedFiles,
    totalFiles: partial?.totalFiles ?? ACTIVE_ASSET_MANIFEST.length,
    stage: nextStage,
    retryAttempt: partial?.retryAttempt ?? currentSnapshot.retryAttempt,
    maxRetries: partial?.maxRetries ?? currentSnapshot.maxRetries,
    failedCount: partial?.failedCount ?? currentSnapshot.failedCount,
    failedUrls: partial?.failedUrls ?? currentSnapshot.failedUrls,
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
 * which detaches its input buffer), or `null` if the asset is not cached.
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

/**
 * Reports whether an asset path is known to be absent (either failed optional probe
 * or an unrecorded audio/video path not present in the active project manifest).
 */
export function isAssetKnownMissing(url: string): boolean {
  const path = normalizeAssetPath(url);
  if (missingAssetUrls.has(path)) return true;
  if (
    (path.startsWith('/audio/') || path.startsWith('/video/')) &&
    !ACTIVE_ASSET_URL_SET.has(path)
  ) {
    return true;
  }
  return false;
}

/**
 * Non-blocking parallel HEAD probe that discovers actual server `Content-Length` headers
 * for active assets concurrently with GET streaming so real-time total MB & weighted %
 * stabilize immediately without delaying downloads.
 */
async function probeActiveAssetSizes(): Promise<void> {
  const indices = ACTIVE_ASSET_MANIFEST.map((_, idx) => idx);
  const concurrency = 12;

  const runProbeWorker = async () => {
    while (indices.length > 0) {
      const idx = indices.shift();
      if (idx === undefined) break;
      if (entryTotalBytes[idx] > 0 || entryFinished[idx]) continue;

      const path = normalizeAssetPath(ACTIVE_ASSET_MANIFEST[idx].url);
      const existing = cachedBlobs.get(path);
      if (existing && existing.size > 0) {
        entryTotalBytes[idx] = existing.size;
        emitPreloadSnapshot();
        continue;
      }

      const controller =
        typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timeoutId =
        controller && typeof window !== 'undefined'
          ? window.setTimeout(() => controller.abort(), 650)
          : null;

      try {
        const res = await nativeFetch(path, {
          method: 'HEAD',
          signal: controller?.signal,
        });
        const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
        if (!res.ok || contentType.includes('text/html')) {
          continue;
        }
        const lenHeader = res.headers.get('content-length');
        const parsedLen = lenHeader ? parseInt(lenHeader, 10) : NaN;
        const contentEncoding = (res.headers.get('content-encoding') ?? '')
          .trim()
          .toLowerCase();
        const isIdentityEncoding = !contentEncoding || contentEncoding === 'identity';

        if (Number.isFinite(parsedLen) && parsedLen > 0) {
          if (entryTotalBytes[idx] === 0) {
            entryTotalBytes[idx] = parsedLen;
          }
          if (isIdentityEncoding) {
            expectedContentLengthByUrl.set(path, parsedLen);
          }
          emitPreloadSnapshot();
        }
      } catch {
        // Ignore HEAD failures; GET headers will still report real sizes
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
}

function delayMs(ms: number): Promise<void> {
  if (ms <= 0 || typeof window === 'undefined') return Promise.resolve();
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function isValidDecodedImage(img: HTMLImageElement | null | undefined): img is HTMLImageElement {
  return Boolean(img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0);
}

function evictCachedAsset(url: string): void {
  const path = normalizeAssetPath(url);
  cachedUint8Arrays.delete(path);
  cachedBlobs.delete(path);
  expectedContentLengthByUrl.delete(path);
  missingAssetUrls.delete(path);

  const existingBlobUrl = cachedBlobUrls.get(path);
  if (existingBlobUrl) {
    try {
      URL.revokeObjectURL(existingBlobUrl);
    } catch {
      // Ignore revoke error
    }
    cachedBlobUrls.delete(path);
  }

  if (path === normalizeAssetPath(MIRROR_ENDING_REFLECTION_URL)) {
    preloadedMirrorEndingImage = null;
    mirrorPreloadPromise = null;
  }
  if (PUZZLE_CANVAS_IMAGE_URLS.includes(path)) {
    preloadedPuzzleCanvasImages.delete(path);
    puzzleCanvasPreloadPromise = null;
  }
  if (HALLWAY_PAINTING_IMAGE_URLS.includes(path)) {
    preloadedHallwayPaintingImages.delete(path);
    hallwayPaintingPreloadPromise = null;
  }
  extraDecodedImages.delete(path);

  if (activeCacheStorage) {
    void activeCacheStorage.delete(path).catch(() => {});
  }
}

async function streamDownloadSingleAsset(
  entry: PreloadAssetEntry,
  index: number,
  cacheStorage: Cache | null,
  bypassHttpCache = false,
): Promise<Blob | null> {
  const path = normalizeAssetPath(entry.url);
  if (!bypassHttpCache) {
    const existing = cachedBlobs.get(path);
    if (existing && existing.size > 0) {
      entryLoadedBytes[index] = existing.size;
      entryTotalBytes[index] = existing.size;
      entryFinished[index] = true;
      emitPreloadSnapshot();
      return existing;
    }
  }

  missingAssetUrls.delete(path);
  entryLoadedBytes[index] = 0;
  entryFinished[index] = false;

  const inFlight = inFlightDownloads.get(path);
  if (inFlight) {
    return inFlight;
  }

  const downloadTask = (async (): Promise<Blob | null> => {
    const controller =
      typeof AbortController !== 'undefined' ? new AbortController() : null;
    let inactivityTimerId: number | null = null;
    let hardTimeoutId: number | null = null;

    const resetInactivityTimer = () => {
      if (!controller || typeof window === 'undefined') return;
      if (inactivityTimerId !== null) {
        window.clearTimeout(inactivityTimerId);
      }
      inactivityTimerId = window.setTimeout(() => {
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
        cache: bypassHttpCache ? 'no-store' : 'default',
      });
      resetInactivityTimer();

      if (!response.ok) {
        return null;
      }

      const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
      // Vite SPA fallback returns index.html (text/html) for missing files
      if (contentType.includes('text/html') || contentType.startsWith('text/')) {
        return null;
      }

      const contentLengthHeader = response.headers.get('content-length');
      const headerBytes = contentLengthHeader ? parseInt(contentLengthHeader, 10) : NaN;
      const contentEncoding = (response.headers.get('content-encoding') ?? '')
        .trim()
        .toLowerCase();
      const isIdentityEncoding = !contentEncoding || contentEncoding === 'identity';

      if (Number.isFinite(headerBytes) && headerBytes > 0) {
        if (isIdentityEncoding) {
          expectedContentLengthByUrl.set(path, headerBytes);
        }
        entryTotalBytes[index] = Math.max(entryTotalBytes[index], headerBytes);
        emitPreloadSnapshot();
      }

      const mimeType = contentType.split(';')[0].trim() || getMimeTypeForUrl(path);
      let combinedBytes: Uint8Array;

      const pushChunkProgress = (chunkLen: number) => {
        if (chunkLen <= 0) return;
        const nowMs = performance.now();
        throughputWindow.push({ timestampMs: nowMs, bytes: chunkLen });
        entryLoadedBytes[index] += chunkLen;
        if (entryTotalBytes[index] > 0 && entryLoadedBytes[index] > entryTotalBytes[index]) {
          entryTotalBytes[index] = entryLoadedBytes[index];
        }
        emitPreloadSnapshot();
      };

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
            pushChunkProgress(value.byteLength);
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
        pushChunkProgress(combinedBytes.byteLength);
      }

      // Reject empty or truncated downloads before caching
      if (combinedBytes.byteLength <= 0) {
        entryLoadedBytes[index] = 0;
        return null;
      }

      if (
        isIdentityEncoding &&
        Number.isFinite(headerBytes) &&
        headerBytes > 0 &&
        combinedBytes.byteLength !== headerBytes
      ) {
        entryLoadedBytes[index] = 0;
        return null;
      }

      entryLoadedBytes[index] = combinedBytes.byteLength;
      entryTotalBytes[index] = combinedBytes.byteLength;
      entryFinished[index] = true;

      const blob = new Blob([combinedBytes.buffer as ArrayBuffer], { type: mimeType });
      // Keep raw Uint8Array copies strictly for WebAudio files (< audio decode path) so large
      // video/image assets do not occupy duplicate buffers in mobile RAM alongside their Blob.
      if (entry.category === 'audio' || entry.category === 'voice') {
        cachedUint8Arrays.set(path, combinedBytes);
      }
      cachedBlobs.set(path, blob);
      if (!cachedBlobUrls.has(path)) {
        cachedBlobUrls.set(path, URL.createObjectURL(blob));
      }

      emitPreloadSnapshot();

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
      entryLoadedBytes[index] = 0;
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

function getDecodedImageForPath(path: string): HTMLImageElement | null {
  if (path === normalizeAssetPath(MIRROR_ENDING_REFLECTION_URL)) {
    return preloadedMirrorEndingImage;
  }
  if (PUZZLE_CANVAS_IMAGE_URLS.includes(path)) {
    return preloadedPuzzleCanvasImages.get(path) ?? null;
  }
  if (HALLWAY_PAINTING_IMAGE_URLS.includes(path)) {
    return preloadedHallwayPaintingImages.get(path) ?? null;
  }
  return extraDecodedImages.get(path) ?? null;
}

async function ensureDecodedImageForUrl(url: string): Promise<HTMLImageElement | null> {
  const path = normalizeAssetPath(url);
  const existingImg = getDecodedImageForPath(path);
  if (isValidDecodedImage(existingImg)) {
    return existingImg;
  }

  const blobUrl = getCachedAssetBlobUrl(path);
  if (!blobUrl) {
    return null;
  }

  const loaded = await loadImageElement(blobUrl);
  if (!loaded) {
    return null;
  }
  await decodeImageWithTimeout(loaded);
  if (!isValidDecodedImage(loaded)) {
    return null;
  }

  if (path === normalizeAssetPath(MIRROR_ENDING_REFLECTION_URL)) {
    preloadedMirrorEndingImage = loaded;
    mirrorReadyListeners.forEach((cb) => {
      try {
        cb(loaded);
      } catch {
        // Ignore callback error
      }
    });
    mirrorReadyListeners.clear();
  } else if (PUZZLE_CANVAS_IMAGE_URLS.includes(path)) {
    preloadedPuzzleCanvasImages.set(path, loaded);
  } else if (HALLWAY_PAINTING_IMAGE_URLS.includes(path)) {
    preloadedHallwayPaintingImages.set(path, loaded);
  } else {
    extraDecodedImages.set(path, loaded);
  }

  return loaded;
}

async function collectIncompleteActiveEntries(): Promise<
  Array<{ entry: PreloadAssetEntry; index: number }>
> {
  const incomplete: Array<{ entry: PreloadAssetEntry; index: number }> = [];

  for (let index = 0; index < ACTIVE_ASSET_MANIFEST.length; index++) {
    const entry = ACTIVE_ASSET_MANIFEST[index];
    const path = normalizeAssetPath(entry.url);
    const blob = cachedBlobs.get(path);
    if (!blob || blob.size <= 0) {
      incomplete.push({ entry, index });
      continue;
    }

    const expectedLen = expectedContentLengthByUrl.get(path);
    if (expectedLen !== undefined && expectedLen > 0 && blob.size !== expectedLen) {
      incomplete.push({ entry, index });
      continue;
    }

    if (entry.category === 'audio' || entry.category === 'voice') {
      const bytes = cachedUint8Arrays.get(path);
      if (!bytes || bytes.byteLength <= 0 || bytes.byteLength !== blob.size) {
        incomplete.push({ entry, index });
        continue;
      }
    }

    if (entry.category === 'image') {
      let decoded = getDecodedImageForPath(path);
      if (!isValidDecodedImage(decoded)) {
        decoded = await ensureDecodedImageForUrl(path);
      }
      if (!isValidDecodedImage(decoded)) {
        incomplete.push({ entry, index });
        continue;
      }
    }
  }

  return incomplete;
}

function stopRollingMonitor(): void {
  if (rollingMonitorInterval !== null && typeof window !== 'undefined') {
    window.clearInterval(rollingMonitorInterval);
    rollingMonitorInterval = null;
  }
}

function ensureRollingMonitor(): void {
  if (typeof window === 'undefined' || rollingMonitorInterval !== null) return;
  rollingMonitorInterval = window.setInterval(() => {
    if (currentSnapshot.done || currentSnapshot.stage === 'failed') {
      stopRollingMonitor();
      return;
    }
    emitPreloadSnapshot();
  }, 250);
}

async function runCompletionCallbacks(): Promise<void> {
  // Run registered post-download tasks (e.g. upfront decoding of < 400KB SFX and voice lines)
  // Guarded with a bounded timeout so suspended iOS WebKit AudioContexts never stall loading completion.
  for (const task of completionCallbacks) {
    try {
      await Promise.race([
        Promise.resolve(task()),
        delayMs(8_000),
      ]);
    } catch {
      // Ignore individual decode failure
    }
  }
}

async function runVerificationAndRetryLoop(): Promise<AssetPreloadSnapshot> {
  const totalActiveCount = ACTIVE_ASSET_MANIFEST.length;

  emitPreloadSnapshot({
    stage: 'verifying',
    retryAttempt: 0,
    maxRetries: MAX_AUTO_RETRIES,
    failedCount: 0,
    failedUrls: [],
  });

  // Brief yield so the verification status renders cleanly before checking
  await delayMs(90);

  let incomplete = await collectIncompleteActiveEntries();
  let attempt = 0;

  while (incomplete.length > 0 && attempt < MAX_AUTO_RETRIES) {
    attempt += 1;
    emitPreloadSnapshot({
      stage: 'retrying',
      retryAttempt: attempt,
      maxRetries: MAX_AUTO_RETRIES,
      failedCount: incomplete.length,
      failedUrls: incomplete.map((item) => item.entry.url),
      completedFiles: Math.max(0, totalActiveCount - incomplete.length),
    });

    await delayMs(700 * attempt);

    const retryQueue = [...incomplete];
    for (let i = 0; i < retryQueue.length; i++) {
      const { entry, index } = retryQueue[i];
      entryLoadedBytes[index] = 0;
      entryFinished[index] = false;
      evictCachedAsset(entry.url);
    }

    const retryConcurrency = Math.min(3, retryQueue.length);
    const runRetryWorker = async () => {
      while (retryQueue.length > 0) {
        const nextItem = retryQueue.shift();
        if (!nextItem) break;
        const { entry, index } = nextItem;
        const downloadedBlob = await streamDownloadSingleAsset(
          entry,
          index,
          activeCacheStorage,
          true,
        );
        if (downloadedBlob && entry.category === 'image') {
          await ensureDecodedImageForUrl(entry.url);
        }
      }
    };

    const retryWorkers: Promise<void>[] = [];
    for (let i = 0; i < retryConcurrency; i++) {
      retryWorkers.push(runRetryWorker());
    }
    await Promise.all(retryWorkers);

    emitPreloadSnapshot({
      stage: 'verifying',
      retryAttempt: attempt,
      maxRetries: MAX_AUTO_RETRIES,
    });
    incomplete = await collectIncompleteActiveEntries();
  }

  if (incomplete.length === 0) {
    await runCompletionCallbacks();
    stopRollingMonitor();
    const metrics = computeDynamicMetrics();
    emitPreloadSnapshot({
      downloadedBytes: metrics.totalBytes,
      totalBytes: metrics.totalBytes,
      completedFiles: totalActiveCount,
      totalFiles: totalActiveCount,
      stage: 'done',
      retryAttempt: 0,
      maxRetries: MAX_AUTO_RETRIES,
      failedCount: 0,
      failedUrls: [],
      done: true,
    });
    return currentSnapshot;
  }

  stopRollingMonitor();
  emitPreloadSnapshot({
    stage: 'failed',
    retryAttempt: attempt,
    maxRetries: MAX_AUTO_RETRIES,
    failedCount: incomplete.length,
    failedUrls: incomplete.map((item) => item.entry.url),
    completedFiles: Math.max(0, totalActiveCount - incomplete.length),
    totalFiles: totalActiveCount,
    done: false,
  });
  return currentSnapshot;
}

/**
 * Starts (or returns the active singleton promise for) the full active-asset initial preload.
 * Dynamically discovers active assets, probes real Content-Length totals asynchronously,
 * streams every file via `fetch()` + `ReadableStream`, verifies active assets for completeness
 * and valid image decoding, and retries only incomplete/failed files automatically.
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
      totalBytes: 0,
      percent: 0,
      completedFiles: 0,
      totalFiles: ACTIVE_ASSET_MANIFEST.length,
      stage: 'downloading',
      retryAttempt: 0,
      maxRetries: MAX_AUTO_RETRIES,
      failedCount: 0,
      failedUrls: [],
    },
    true,
  );

  fullPreloadPromise = (async (): Promise<AssetPreloadSnapshot> => {
    if (ACTIVE_ASSET_MANIFEST.length === 0) {
      await runCompletionCallbacks();
      emitPreloadSnapshot({
        downloadedBytes: 0,
        totalBytes: 0,
        completedFiles: 0,
        totalFiles: 0,
        stage: 'done',
        done: true,
      });
      return currentSnapshot;
    }

    ensureRollingMonitor();

    if (typeof window !== 'undefined' && 'caches' in window && !activeCacheStorage) {
      void window.caches
        .open('cheshm-full-assets-v1')
        .then((opened) => {
          activeCacheStorage = opened;
        })
        .catch(() => {
          activeCacheStorage = null;
        });
    }

    // Fire-and-forget non-blocking HEAD discovery so totalBytes stabilizes dynamically
    // from live Content-Length headers without delaying GET stream workers.
    const headDiscoveryPromise = probeActiveAssetSizes();

    // Concurrent worker pool (4 parallel GET streams) for smooth byte-level progress
    const queue = ACTIVE_ASSET_MANIFEST.map((entry, index) => ({ entry, index }));
    const concurrency = Math.min(4, queue.length);

    const runWorker = async () => {
      while (queue.length > 0) {
        const nextItem = queue.shift();
        if (!nextItem) break;
        const { entry, index } = nextItem;
        await streamDownloadSingleAsset(entry, index, activeCacheStorage);
      }
    };

    const workers: Promise<void>[] = [];
    for (let i = 0; i < concurrency; i++) {
      workers.push(runWorker());
    }
    await Promise.all([...workers, headDiscoveryPromise]);

    // Prepare the Mirror Ending Reflection, Act 1 4-canvas, and Hallway painting HTMLImageElements from cached Blob URLs
    await Promise.all([
      preloadMirrorEndingReflectionImage(),
      preloadPuzzleCanvasImages(),
      preloadHallwayPaintingImages(),
    ]);

    return runVerificationAndRetryLoop();
  })();

  return fullPreloadPromise;
}

/**
 * Manually retries ONLY the active assets that failed or decoded incomplete
 * after the automatic retry pass. Keeps already-verified cached files intact.
 */
export function retryFailedAssetPreload(): Promise<AssetPreloadSnapshot> {
  if (currentSnapshot.done) {
    return Promise.resolve(currentSnapshot);
  }
  if (!fullPreloadPromise) {
    return startFullAssetPreload();
  }
  if (manualRetryPromise) {
    return manualRetryPromise;
  }

  preloadStartedAtMs = performance.now();
  ensureRollingMonitor();

  manualRetryPromise = (async () => {
    try {
      await fullPreloadPromise;
      if (currentSnapshot.done) {
        return currentSnapshot;
      }
      return await runVerificationAndRetryLoop();
    } finally {
      manualRetryPromise = null;
    }
  })();

  return manualRetryPromise;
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
  if (!ACTIVE_ASSET_URL_SET.has(normalizeAssetPath(MIRROR_ENDING_REFLECTION_URL))) {
    return Promise.resolve(null);
  }
  if (isValidDecodedImage(preloadedMirrorEndingImage)) {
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
      if (isValidDecodedImage(loaded)) {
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
    }
    mirrorPreloadPromise = null;
    return null;
  })();

  return mirrorPreloadPromise;
}

export function getPreloadedMirrorEndingImage(): HTMLImageElement | null {
  return isValidDecodedImage(preloadedMirrorEndingImage) ? preloadedMirrorEndingImage : null;
}

export function onMirrorEndingImageReady(callback: (img: HTMLImageElement) => void): () => void {
  if (isValidDecodedImage(preloadedMirrorEndingImage)) {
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
  if (PUZZLE_CANVAS_IMAGE_URLS.length === 0) {
    return Promise.resolve();
  }
  if (puzzleCanvasPreloadPromise) {
    return puzzleCanvasPreloadPromise;
  }

  puzzleCanvasPreloadPromise = (async () => {
    let allValid = true;
    await Promise.all(
      PUZZLE_CANVAS_IMAGE_URLS.map(async (url) => {
        if (isValidDecodedImage(preloadedPuzzleCanvasImages.get(url))) return;
        const blobUrl = getCachedAssetBlobUrl(url);
        const targetSrc = blobUrl ?? url;
        const loaded = await loadImageElement(targetSrc);
        if (loaded) {
          await decodeImageWithTimeout(loaded);
          if (isValidDecodedImage(loaded)) {
            preloadedPuzzleCanvasImages.set(url, loaded);
            return;
          }
        }
        allValid = false;
      }),
    );
    if (!allValid) {
      puzzleCanvasPreloadPromise = null;
    }
  })();

  return puzzleCanvasPreloadPromise;
}

export function getPreloadedPuzzleCanvasImage(url: string): HTMLImageElement | null {
  const img = preloadedPuzzleCanvasImages.get(url);
  return isValidDecodedImage(img) ? img : null;
}

export function preloadHallwayPaintingImages(): Promise<void> {
  if (HALLWAY_PAINTING_IMAGE_URLS.length === 0) {
    return Promise.resolve();
  }
  if (hallwayPaintingPreloadPromise) {
    return hallwayPaintingPreloadPromise;
  }

  hallwayPaintingPreloadPromise = (async () => {
    let allValid = true;
    await Promise.all(
      HALLWAY_PAINTING_IMAGE_URLS.map(async (url) => {
        if (isValidDecodedImage(preloadedHallwayPaintingImages.get(url))) return;
        const blobUrl = getCachedAssetBlobUrl(url);
        const targetSrc = blobUrl ?? url;
        const loaded = await loadImageElement(targetSrc);
        if (loaded) {
          await decodeImageWithTimeout(loaded);
          if (isValidDecodedImage(loaded)) {
            preloadedHallwayPaintingImages.set(url, loaded);
            return;
          }
        }
        allValid = false;
      }),
    );
    if (!allValid) {
      hallwayPaintingPreloadPromise = null;
    }
  })();

  return hallwayPaintingPreloadPromise;
}

export function getPreloadedHallwayPaintingImage(url: string): HTMLImageElement | null {
  const img = preloadedHallwayPaintingImages.get(url);
  return isValidDecodedImage(img) ? img : null;
}
