import * as THREE from 'three';
import {
  ACTIVE_ASSET_MANIFEST,
  getCachedAssetBlobUrl,
  getCachedAssetBytes,
  isAssetKnownMissing,
  preloadMirrorEndingReflectionImage,
} from './assetPreloader';

export type StagingPriority = 'high' | 'normal' | 'low';

export interface StagedTask {
  /** Unique identifier used for deduplication and diagnostics. */
  id: string;
  /** Optional zone/room tag so tasks can be canceled cleanly when a room unloads. */
  tag?: string;
  /** Execution priority bucket ('high' runs before 'normal' before 'low'). */
  priority?: StagingPriority;
  /**
   * Synchronous time-sliced work step.
   * Return `true` (or `void`) when complete, or `false` to yield and resume on the next frame.
   */
  run: (budgetRemainingMs: number) => boolean | void;
}

export interface PredictiveStagerOptions {
  /** Maximum synchronous CPU milliseconds spent per animation frame on pre-staging (default 2.5ms). */
  frameBudgetMs?: number;
  /** Maximum synchronous CPU milliseconds spent per animation frame on time-sliced disposal (default 1.5ms). */
  disposalBudgetMs?: number;
  /** Default number of geometries/materials/textures disposed per frame slice (default 5, range 4–6). */
  maxDisposalsPerFrame?: number;
  /** Skip background staging/disposal work on frames where dt exceeds this spike threshold (seconds). */
  frameSpikeThresholdSec?: number;
}

export interface SubtreeDisposalOptions {
  /** Optional scene roots whose shared materials/textures must be preserved during disposal. */
  protectedRoots?: readonly THREE.Object3D[];
  /** Optional lights owned by the zone whose shadow maps should be disposed incrementally. */
  extraLights?: readonly THREE.Light[];
  /** Optional flag: keep extraLights attached (e.g. parked at intensity 0) instead of detaching immediately. */
  detachExtraLights?: boolean;
  /** Max GPU resource disposals per frame (default 5, clamped 1–6). */
  batchSize?: number;
  /** Optional cleanup callback invoked after the entire subtree has been time-sliced disposed & cleared. */
  onComplete?: () => void;
}

export interface HiddenCompileWarmupOptions {
  /** Optional zone/room tag so warmup tasks cancel cleanly if a room unloads. */
  tag?: string;
  /** Execution priority bucket ('high' runs before 'normal' before 'low'). */
  priority?: StagingPriority;
  /** Number of unique textures uploaded via `renderer.initTexture` per frame slice (default 2). */
  texturesPerFrame?: number;
  /** Deprecated sync mesh compile cap (kept for backwards-compatible signatures; sync compiles are disabled). */
  meshesPerFrame?: number;
  /** When true, schedules a single non-blocking `compileAsync` pass after texture uploads (default false). */
  compileShadersAsync?: boolean;
  /** Whether to descend into currently hidden children (default true). */
  includeHidden?: boolean;
  /** Optional predicate restricting which objects in `root` are collected for warmup. */
  filter?: (obj: THREE.Object3D) => boolean;
  /** Optional callback fired once all textures and shader programs have finished compiling. */
  onComplete?: () => void;
}

export interface InspectPropWarmupOptions extends HiddenCompileWarmupOptions {}

export interface NetworkCacheSnapshot {
  totalAudioFiles: number;
  cachedAudioFiles: number;
  videoCached: boolean;
  fontsLoaded: boolean;
  mirrorImageCached: boolean;
  done: boolean;
}

export interface NetworkAssetCacheHandle {
  getSnapshot: () => NetworkCacheSnapshot;
  getCachedAudioBytes: (url: string) => ArrayBuffer | null;
  getCachedVideoBlobUrl: () => string | null;
  dispose: () => void;
}

/**
 * Dynamic manifest of active external audio/voice files to pre-fetch or bind from cache
 * at startup (zero hardcoded paths or deleted files).
 */
export const STARTUP_AUDIO_MANIFEST: readonly string[] = ACTIVE_ASSET_MANIFEST.filter(
  (entry) => entry.category === 'audio' || entry.category === 'voice',
).map((entry) => entry.url);

export const STARTUP_VIDEO_URL =
  ACTIVE_ASSET_MANIFEST.find((entry) => entry.category === 'video')?.url ??
  '/video/old_man_cctv.mp4';

const STARTUP_FONT_SPECS: ReadonlyArray<{ spec: string; sample: string }> = [
  { spec: '400 16px Vazirmatn', sample: 'چشمِ کرکس ۰۱۲۳۴۵۶۷۸۹' },
  { spec: '500 16px Vazirmatn', sample: 'چشمِ کرکس ۰۱۲۳۴۵۶۷۸۹' },
  { spec: '600 16px Vazirmatn', sample: 'چشمِ کرکس ۰۱۲۳۴۵۶۷۸۹' },
  { spec: '700 16px Vazirmatn', sample: 'چشمِ کرکس ۰۱۲۳۴۵۶۷۸۹' },
  { spec: '500 18px "Cormorant Garamond"', sample: 'Cheshm-e Karkas 1843' },
  { spec: '600 18px "Cormorant Garamond"', sample: 'Cheshm-e Karkas 1843' },
  { spec: 'italic 400 18px "Cormorant Garamond"', sample: 'The Tell-Tale Heart' },
  { spec: '400 14px "JetBrains Mono"', sample: '04:00 AM' },
  { spec: '400 15px "Plus Jakarta Sans"', sample: 'Inventory Evidence' },
  { spec: '600 15px "Plus Jakarta Sans"', sample: 'Inventory Evidence' },
];

// Process-wide in-memory cache of pre-fetched external audio bytes so even
// engine restarts (e.g. Eternal Loop restart) never hit the network a second time.
const globalAudioBytesCache = new Map<string, ArrayBuffer>();
let globalVideoBlob: Blob | null = null;

/**
 * Performs upfront network-only caching during initial startup:
 * - Pre-fetches all standardized `.mp3` audio files into RAM + HTTP cache (bounded concurrency)
 * - Pre-fetches the CCTV `.mp4` video into an in-memory Blob + off-DOM preload `<video>` element
 * - Pre-loads and decodes `/images/mirror_ending_reflection.png` into memory
 * - Pre-loads all UI/subtitle/note web fonts via `document.fonts.load`
 *
 * Strictly avoids uploading room textures or creating WebGL resources upfront so VRAM stays low.
 */
export function startUpfrontNetworkCache(): NetworkAssetCacheHandle {
  const abortController = new AbortController();
  const signal = abortController.signal;

  let cachedAudioFiles = 0;
  let videoCached = false;
  let fontsLoaded = false;
  let mirrorImageCached = false;
  let disposed = false;
  let videoBlobUrl: string | null = null;
  let preloadVideoEl: HTMLVideoElement | null = null;

  // 0. Pre-load & decode Act 4 / Ending mirror reflection artwork
  void preloadMirrorEndingReflectionImage().finally(() => {
    if (!disposed) {
      mirrorImageCached = true;
    }
  });

  // 1. Pre-load UI & subtitle fonts without blocking main thread
  if (typeof document !== 'undefined' && 'fonts' in document && document.fonts?.load) {
    void Promise.allSettled(
      STARTUP_FONT_SPECS.map(({ spec, sample }) => document.fonts.load(spec, sample)),
    ).then(() => {
      if (!disposed) {
        fontsLoaded = true;
      }
    });
  } else {
    fontsLoaded = true;
  }

  // 2. Bounded-concurrency upfront check reusing assetPreloader's in-memory bytes first
  const audioQueue = [...STARTUP_AUDIO_MANIFEST];
  const workerCount = 3;

  const runAudioWorker = async (): Promise<void> => {
    while (!disposed && !signal.aborted) {
      const url = audioQueue.shift();
      if (!url) return;

      if (globalAudioBytesCache.has(url) || getCachedAssetBytes(url) !== null || isAssetKnownMissing(url)) {
        cachedAudioFiles += 1;
        continue;
      }

      try {
        const res = await fetch(url, { cache: 'force-cache', signal });
        if (!res.ok) continue;
        const contentType = res.headers.get('content-type') ?? '';
        if (contentType.includes('text/html')) continue;
        const buf = await res.arrayBuffer();
        if (!disposed && !signal.aborted && buf.byteLength > 0) {
          globalAudioBytesCache.set(url, buf);
          cachedAudioFiles += 1;
        }
      } catch {
        // Ignore abort or offline/missing optional asset errors silently
      }
    }
  };

  for (let w = 0; w < workerCount; w++) {
    void runAudioWorker();
  }

  // 3. Reuse assetPreloader's cached CCTV video Blob URL without spawning a duplicate download or
  // eager mobile H.264 decoder at boot (CCTV decode warmup runs cleanly on milestone transition).
  const preloadedVideoUrl = getCachedAssetBlobUrl(STARTUP_VIDEO_URL);
  if (preloadedVideoUrl) {
    videoCached = true;
  } else if (globalVideoBlob) {
    try {
      videoBlobUrl = URL.createObjectURL(globalVideoBlob);
    } catch {
      videoBlobUrl = null;
    }
    videoCached = true;
  } else {
    void (async () => {
      try {
        const res = await fetch(STARTUP_VIDEO_URL, { cache: 'force-cache', signal });
        if (!res.ok) return;
        const contentType = res.headers.get('content-type') ?? '';
        if (contentType.includes('text/html')) return;
        const blob = await res.blob();
        if (!disposed && !signal.aborted && blob.size > 0) {
          globalVideoBlob = blob;
          videoBlobUrl = URL.createObjectURL(blob);
          videoCached = true;
        }
      } catch {
        // Ignore abort or network errors silently
      }
    })();
  }

  return {
    getSnapshot: (): NetworkCacheSnapshot => ({
      totalAudioFiles: STARTUP_AUDIO_MANIFEST.length,
      cachedAudioFiles,
      videoCached,
      fontsLoaded,
      mirrorImageCached,
      done:
        cachedAudioFiles >= STARTUP_AUDIO_MANIFEST.length &&
        videoCached &&
        fontsLoaded &&
        mirrorImageCached,
    }),
    getCachedAudioBytes: (url: string): ArrayBuffer | null =>
      getCachedAssetBytes(url) ?? globalAudioBytesCache.get(url) ?? null,
    getCachedVideoBlobUrl: (): string | null =>
      getCachedAssetBlobUrl(STARTUP_VIDEO_URL) ?? videoBlobUrl,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      abortController.abort();
      if (preloadVideoEl) {
        try {
          preloadVideoEl.pause();
          preloadVideoEl.removeAttribute('src');
          preloadVideoEl.load();
        } catch {
          // Ignore teardown errors
        }
        preloadVideoEl = null;
      }
      if (videoBlobUrl) {
        try {
          URL.revokeObjectURL(videoBlobUrl);
        } catch {
          // Ignore revoke errors
        }
        videoBlobUrl = null;
      }
    },
  };
}

interface InternalTask {
  id: string;
  tag: string;
  priority: StagingPriority;
  run: (budgetRemainingMs: number) => boolean | void;
  canceled: boolean;
}

interface AsyncCompileJob {
  id: string;
  tag: string;
  target: THREE.Object3D;
  renderer: THREE.WebGLRenderer;
  camera: THREE.Camera;
  scene: THREE.Scene;
  canceled: boolean;
}

const DISPOSAL_TEXTURE_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'alphaMap',
  'bumpMap',
  'lightMap',
  'envMap',
  'specularMap',
] as const;

type DisposableEntry =
  | { kind: 'geometry'; target: THREE.BufferGeometry }
  | { kind: 'material'; target: THREE.Material }
  | { kind: 'texture'; target: THREE.Texture }
  | { kind: 'shadowMap'; target: THREE.RenderTarget }
  | { kind: 'callback'; run: () => void };

interface SubtreeDisposalJob {
  kind: 'subtree';
  root: THREE.Object3D;
  protectNodes: THREE.Object3D[];
  protectedMaterials: Set<THREE.Material>;
  protectedTextures: Set<THREE.Texture>;
  pendingNodes: THREE.Object3D[];
  pendingDisposables: DisposableEntry[];
  extraLights: THREE.Light[];
  detachExtraLights: boolean;
  disposedGeoms: Set<THREE.BufferGeometry>;
  disposedMats: Set<THREE.Material>;
  disposedTex: Set<THREE.Texture>;
  batchSize: number;
  onComplete?: () => void;
  finalized: boolean;
}

interface CallbackDisposalJob {
  kind: 'callback';
  run: () => void;
}

type DisposalJob = SubtreeDisposalJob | CallbackDisposalJob;

/**
 * Lightweight, frame-budgeted predictive background staging & time-sliced disposal queue.
 *
 * - Pre-staging tasks stay within `<= 2.5ms` per frame.
 * - Room-unload GPU disposals run in a dedicated Time-Sliced Disposal Queue (`<= 1.5ms` per frame,
 *   4–6 meshes/textures per frame over ~30–60 idle frames) so closing doors never causes a freeze.
 */
export class PredictiveStager {
  private readonly frameBudgetMs: number;
  private readonly disposalBudgetMs: number;
  private readonly defaultDisposalsPerFrame: number;
  private readonly frameSpikeThresholdSec: number;

  private readonly highQueue: InternalTask[] = [];
  private readonly normalQueue: InternalTask[] = [];
  private readonly lowQueue: InternalTask[] = [];
  private readonly enqueuedIds = new Set<string>();

  private readonly compileQueue: AsyncCompileJob[] = [];
  private readonly compileIds = new Set<string>();
  private activeCompileJob: AsyncCompileJob | null = null;
  private compileInFlight = false;

  private readonly disposalQueue: DisposalJob[] = [];
  private readonly initializedTextures = new WeakSet<THREE.Texture>();

  private disposed = false;

  constructor(options: PredictiveStagerOptions = {}) {
    this.frameBudgetMs = Math.max(0.5, Math.min(2.5, options.frameBudgetMs ?? 2.5));
    this.disposalBudgetMs = Math.max(0.4, Math.min(1.5, options.disposalBudgetMs ?? 1.5));
    this.defaultDisposalsPerFrame = Math.max(
      1,
      Math.min(6, Math.round(options.maxDisposalsPerFrame ?? 5)),
    );
    this.frameSpikeThresholdSec = options.frameSpikeThresholdSec ?? 0.055;
  }

  /**
   * Enqueues a synchronous time-sliced task (geometry chunk, procedural canvas draw, etc.).
   * Deduplicates automatically by `task.id`.
   */
  public enqueue(task: StagedTask): boolean {
    if (this.disposed || this.enqueuedIds.has(task.id)) {
      return false;
    }

    const priority: StagingPriority = task.priority ?? 'normal';
    const internal: InternalTask = {
      id: task.id,
      tag: task.tag ?? 'global',
      priority,
      run: task.run,
      canceled: false,
    };

    this.enqueuedIds.add(task.id);
    this.getBucket(priority).push(internal);
    return true;
  }

  /**
   * Splits an array of work items (geometry chunks, procedural textures, material warmups)
   * into an incremental task that yields automatically whenever the `<= 2.5ms` frame budget
   * is exhausted and resumes seamlessly on the next animation frame.
   */
  public enqueueChunkedList<T>(
    id: string,
    items: readonly T[],
    processItem: (item: T, index: number) => void,
    options?: {
      tag?: string;
      priority?: StagingPriority;
      maxItemsPerFrame?: number;
      onComplete?: () => void;
    },
  ): boolean {
    if (this.disposed || items.length === 0) return false;
    let cursor = 0;
    const maxItems = Math.max(1, options?.maxItemsPerFrame ?? 6);

    return this.enqueue({
      id,
      tag: options?.tag,
      priority: options?.priority ?? 'normal',
      run: (budgetRemainingMs) => {
        const start = performance.now();
        let processedThisSlice = 0;

        while (cursor < items.length && processedThisSlice < maxItems) {
          processItem(items[cursor], cursor);
          cursor += 1;
          processedThisSlice += 1;

          if (performance.now() - start >= Math.max(0.35, budgetRemainingMs)) {
            break;
          }
        }

        if (cursor >= items.length) {
          options?.onComplete?.();
          return true;
        }
        return false;
      },
    });
  }

  /**
   * Enqueues a localized, non-blocking shader/material warmup for a specific `Object3D`
   * subtree using Three.js `renderer.compileAsync(target, camera, scene)`.
   *
   * Processes strictly ONE in-flight async shader compile at a time so mobile and desktop
   * WebGL drivers never stall. Only call on active or imminently-needed subtrees (never
   * bulk-upload distant disabled rooms' heavy textures upfront).
   */
  public enqueueLocalizedCompile(
    id: string,
    target: THREE.Object3D,
    renderer: THREE.WebGLRenderer,
    camera: THREE.Camera,
    scene: THREE.Scene,
    _tag = 'global',
  ): boolean {
    if (this.disposed || this.compileIds.has(id)) return false;
    this.compileIds.add(id);
    this.compileQueue.push({
      id,
      tag: _tag,
      target,
      renderer,
      camera,
      scene,
      canceled: false,
    });
    return true;
  }

  public enqueueLocalizedSubtreeWarmup(
    id: string,
    root: THREE.Object3D,
    renderer: THREE.WebGLRenderer,
    camera: THREE.Camera,
    scene: THREE.Scene,
    options?: { tag?: string; priority?: StagingPriority; batchSize?: number },
  ): boolean {
    return this.enqueueHiddenCompileWarmup(id, root, renderer, camera, scene, {
      tag: options?.tag,
      priority: options?.priority,
      texturesPerFrame: options?.batchSize ?? 2,
      meshesPerFrame: 2,
      includeHidden: false,
    });
  }

  public warmCompileHiddenTarget(
    target: THREE.Object3D,
    renderer: THREE.WebGLRenderer,
    camera: THREE.Camera,
    scene: THREE.Scene,
  ): void {
    if (this.disposed) return;
    if (!this.isChainVisible(target, scene)) return;
    this.enqueueLocalizedCompile(
      `async_warm:${target.uuid}`,
      target,
      renderer,
      camera,
      scene,
      'global',
    );
  }

  public enqueueHiddenCompileWarmup(
    id: string,
    root: THREE.Object3D,
    renderer: THREE.WebGLRenderer,
    camera: THREE.Camera,
    scene: THREE.Scene,
    options?: HiddenCompileWarmupOptions,
  ): boolean {
    if (this.disposed || this.enqueuedIds.has(id)) {
      return false;
    }

    const includeHidden = options?.includeHidden ?? true;
    const filter = options?.filter;
    const texturesPerFrame = Math.max(1, Math.min(2, options?.texturesPerFrame ?? 2));
    const compileShadersAsync = options?.compileShadersAsync ?? false;

    const textures: THREE.Texture[] = [];
    const seenTex = new Set<THREE.Texture>();

    const collectTextures = (mat: THREE.Material | null | undefined) => {
      if (!mat) return;
      const rec = mat as unknown as Record<string, unknown>;
      for (let k = 0; k < DISPOSAL_TEXTURE_KEYS.length; k++) {
        const val = rec[DISPOSAL_TEXTURE_KEYS[k]];
        if (
          val instanceof THREE.Texture &&
          !(val instanceof THREE.VideoTexture) &&
          !this.initializedTextures.has(val) &&
          !seenTex.has(val)
        ) {
          seenTex.add(val);
          textures.push(val);
        }
      }
    };

    const visit = (node: THREE.Object3D) => {
      if (!includeHidden && !node.visible && node !== root) return;
      if (!filter || filter(node)) {
        const renderable = node as THREE.Mesh & { material?: THREE.Material | THREE.Material[] };
        if (renderable.material) {
          if (Array.isArray(renderable.material)) {
            for (let i = 0; i < renderable.material.length; i++) {
              collectTextures(renderable.material[i]);
            }
          } else {
            collectTextures(renderable.material);
          }
        }
      }
      for (let i = 0; i < node.children.length; i++) {
        visit(node.children[i]);
      }
    };
    visit(root);

    if (textures.length === 0 && !compileShadersAsync) {
      options?.onComplete?.();
      return false;
    }

    let texIdx = 0;
    let asyncQueued = false;

    return this.enqueue({
      id,
      tag: options?.tag,
      priority: options?.priority ?? 'normal',
      run: (budgetRemainingMs) => {
        const start = performance.now();
        let texDone = 0;
        while (texIdx < textures.length && texDone < texturesPerFrame) {
          if (performance.now() - start >= Math.max(0.35, budgetRemainingMs)) {
            return false;
          }
          const tex = textures[texIdx++];
          if (!this.initializedTextures.has(tex)) {
            this.initializedTextures.add(tex);
            try {
              renderer.initTexture(tex);
            } catch {
              // Ignore transient texture upload warnings
            }
          }
          texDone += 1;
        }

        if (texIdx < textures.length) {
          return false;
        }

        if (compileShadersAsync && !asyncQueued) {
          asyncQueued = true;
          this.enqueueLocalizedCompile(
            `${id}:compile_async`,
            root,
            renderer,
            camera,
            scene,
            options?.tag ?? 'global',
          );
        }

        options?.onComplete?.();
        return true;
      },
    });
  }

  public enqueueInspectPropWarmup(
    itemId: string,
    targetOrFactory: THREE.Object3D | (() => THREE.Object3D | null),
    renderer: THREE.WebGLRenderer,
    camera: THREE.Camera,
    scene: THREE.Scene,
    options?: InspectPropWarmupOptions,
  ): boolean {
    if (this.disposed) return false;
    const jobId = `inspect_warmup:${itemId}`;
    if (this.enqueuedIds.has(jobId)) return false;

    return this.enqueue({
      id: jobId,
      tag: options?.tag ?? 'global',
      priority: options?.priority ?? 'normal',
      run: () => {
        const target =
          typeof targetOrFactory === 'function' ? targetOrFactory() : targetOrFactory;
        if (!target) {
          options?.onComplete?.();
          return true;
        }
        this.enqueueHiddenCompileWarmup(
          `inspect_gpu:${itemId}`,
          target,
          renderer,
          camera,
          scene,
          options,
        );
        return true;
      },
    });
  }

  public cancelTag(tag: string): void {
    const cancelBucket = (bucket: InternalTask[]) => {
      for (let i = bucket.length - 1; i >= 0; i--) {
        if (bucket[i].tag === tag) {
          bucket[i].canceled = true;
          this.enqueuedIds.delete(bucket[i].id);
          bucket.splice(i, 1);
        }
      }
    };

    cancelBucket(this.highQueue);
    cancelBucket(this.normalQueue);
    cancelBucket(this.lowQueue);
  }

  public enqueueSubtreeDisposal(
    root: THREE.Object3D,
    options?: SubtreeDisposalOptions,
  ): void {
    // Immediately hide without triggering mid-game GPU buffer/texture deletion stalls or GC spikes.
    root.visible = false;
    options?.onComplete?.();
  }

  /**
   * Enqueues a lightweight disposal callback to run inside the time-sliced disposal queue.
   */
  public enqueueDisposalCallback(run: () => void): void {
    if (this.disposed) {
      try {
        run();
      } catch {
        // Ignore teardown callback error
      }
      return;
    }
    this.disposalQueue.push({ kind: 'callback', run });
  }

  /**
   * Returns total number of pending CPU tasks + queued async GPU compiles.
   */
  public getPendingCount(): number {
    return (
      this.highQueue.length +
      this.normalQueue.length +
      this.lowQueue.length +
      this.compileQueue.length +
      (this.compileInFlight ? 1 : 0)
    );
  }

  /**
   * Returns number of active time-sliced disposal jobs currently draining in the background.
   */
  public getPendingDisposalCount(): number {
    return this.disposalQueue.length;
  }

  /**
   * Executes one strictly frame-budgeted (`<= 2.5ms`) slice of queued background staging work.
   * Hooked directly into `CheshmEngine.ts`'s main animation loop.
   */
  public step(dt: number): void {
    if (this.disposed) return;

    // Never pile background work onto a frame that just suffered a frame-time spike
    if (dt > this.frameSpikeThresholdSec) {
      return;
    }

    const frameStart = performance.now();
    // Dynamically tighten budget slightly on slower frames (~20–30 FPS mobile GPUs)
    const effectiveBudgetMs =
      dt > 0.032 ? Math.min(this.frameBudgetMs, 1.4) : this.frameBudgetMs;

    // 1. Run synchronous CPU chunks strictly within `effectiveBudgetMs`
    while (!this.disposed) {
      const elapsed = performance.now() - frameStart;
      const remaining = effectiveBudgetMs - elapsed;
      if (remaining <= 0.15) break;

      const nextTask = this.shiftNextTask();
      if (!nextTask) break;
      if (nextTask.canceled) {
        this.enqueuedIds.delete(nextTask.id);
        continue;
      }

      let finished = true;
      try {
        const res = nextTask.run(remaining);
        if (res === false) {
          finished = false;
        }
      } catch {
        finished = true;
      }

      if (finished || nextTask.canceled) {
        this.enqueuedIds.delete(nextTask.id);
      } else {
        // Yield back to the front of its priority bucket to resume next frame
        this.getBucket(nextTask.priority).unshift(nextTask);
        break;
      }
    }

    // 2. Kick off at most ONE non-blocking `renderer.compileAsync` job if frame budget remains
    if (
      !this.disposed &&
      !this.compileInFlight &&
      this.compileQueue.length > 0 &&
      performance.now() - frameStart < effectiveBudgetMs * 0.75
    ) {
      this.pumpNextCompileJob();
    }
    // 3. Drain a tiny time-sliced batch from the Disposal Queue (`<= 1.5ms/frame`, 4–6 items/frame)
    if (!this.disposed && this.disposalQueue.length > 0) {
      const stagingElapsed = performance.now() - frameStart;
      // Leave breathing room on frames that already spent budget on pre-staging
      const remainingWindow = Math.max(0, effectiveBudgetMs + 0.5 - stagingElapsed);
      const disposalCap =
        dt > 0.032 ? Math.min(this.disposalBudgetMs, 0.85) : this.disposalBudgetMs;
      const budgetForDisposal = Math.min(disposalCap, remainingWindow);
      if (budgetForDisposal >= 0.3) {
        this.stepDisposalQueue(budgetForDisposal);
      }
    }
  }

  /**
   * Synchronously flushes any remaining time-sliced disposal jobs (used ONLY on full engine teardown).
   */
  public flushDisposals(): void {
    while (this.disposalQueue.length > 0) {
      this.stepDisposalQueue(Infinity, true);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.highQueue.length = 0;
    this.normalQueue.length = 0;
    this.lowQueue.length = 0;
    this.enqueuedIds.clear();
    this.compileQueue.length = 0;
    this.compileIds.clear();
    if (this.activeCompileJob) {
      this.activeCompileJob.canceled = true;
      this.activeCompileJob = null;
    }
    this.compileInFlight = false;
    this.flushDisposals();
  }

  private stepDisposalQueue(budgetMs: number, flushAll = false): void {
    const start = performance.now();
    let disposalsThisFrame = 0;

    while (this.disposalQueue.length > 0) {
      if (!flushAll && performance.now() - start >= budgetMs) {
        break;
      }

      const job = this.disposalQueue[0];
      if (job.kind === 'callback') {
        this.disposalQueue.shift();
        try {
          job.run();
        } catch {
          // Ignore non-fatal cleanup errors
        }
        disposalsThisFrame += 1;
        if (!flushAll && disposalsThisFrame >= this.defaultDisposalsPerFrame) {
          break;
        }
        continue;
      }

      const maxBatch = flushAll ? Number.MAX_SAFE_INTEGER : job.batchSize;

      // Phase 1: Incrementally collect protected materials/textures from remaining active rooms
      if (job.protectNodes.length > 0) {
        let scanCount = 0;
        while (job.protectNodes.length > 0) {
          const node = job.protectNodes.pop()!;
          const meshLike = node as THREE.Mesh;
          if (meshLike.material) {
            const mats = Array.isArray(meshLike.material)
              ? meshLike.material
              : [meshLike.material];
            for (let i = 0; i < mats.length; i++) {
              const m = mats[i];
              if (!m) continue;
              job.protectedMaterials.add(m);
              const rec = m as unknown as Record<string, unknown>;
              for (let k = 0; k < DISPOSAL_TEXTURE_KEYS.length; k++) {
                const val = rec[DISPOSAL_TEXTURE_KEYS[k]];
                if (val instanceof THREE.Texture) {
                  job.protectedTextures.add(val);
                }
              }
            }
          }
          for (let c = 0; c < node.children.length; c++) {
            job.protectNodes.push(node.children[c]);
          }
          scanCount += 1;
          if (!flushAll && (scanCount >= 40 || performance.now() - start >= budgetMs)) {
            return;
          }
        }
      }

      // Phase 2: Incrementally harvest nodes from the unloaded room & dispose 4–6 GPU resources/frame
      while (
        (job.pendingDisposables.length > 0 || job.pendingNodes.length > 0) &&
        disposalsThisFrame < maxBatch
      ) {
        if (!flushAll && performance.now() - start >= budgetMs) {
          return;
        }

        // Refill small chunk of disposables from pendingNodes only when needed
        let harvestedNodes = 0;
        while (job.pendingDisposables.length === 0 && job.pendingNodes.length > 0) {
          const node = job.pendingNodes.pop()!;
          for (let c = 0; c < node.children.length; c++) {
            job.pendingNodes.push(node.children[c]);
          }

          const renderable = node as THREE.Mesh & {
            geometry?: THREE.BufferGeometry;
            material?: THREE.Material | THREE.Material[];
          };
          if (renderable.geometry && !job.disposedGeoms.has(renderable.geometry)) {
            job.disposedGeoms.add(renderable.geometry);
            job.pendingDisposables.push({ kind: 'geometry', target: renderable.geometry });
          }
          if (renderable.material) {
            const mats = Array.isArray(renderable.material)
              ? renderable.material
              : [renderable.material];
            for (let i = 0; i < mats.length; i++) {
              const mat = mats[i];
              if (!mat || job.protectedMaterials.has(mat) || job.disposedMats.has(mat)) {
                continue;
              }
              job.disposedMats.add(mat);
              const rec = mat as unknown as Record<string, unknown>;
              for (let k = 0; k < DISPOSAL_TEXTURE_KEYS.length; k++) {
                const val = rec[DISPOSAL_TEXTURE_KEYS[k]];
                if (
                  val instanceof THREE.Texture &&
                  !job.protectedTextures.has(val) &&
                  !job.disposedTex.has(val)
                ) {
                  job.disposedTex.add(val);
                  job.pendingDisposables.push({ kind: 'texture', target: val });
                }
              }
              job.pendingDisposables.push({ kind: 'material', target: mat });
            }
          }
          if (node instanceof THREE.Light) {
            node.intensity = 0;
            node.visible = false;
            const shadowMap = (
              node as THREE.Light & { shadow?: THREE.LightShadow | null }
            ).shadow?.map;
            if (shadowMap) {
              job.pendingDisposables.push({ kind: 'shadowMap', target: shadowMap });
            }
          }
          if (node !== job.root) {
            node.children.length = 0;
          }

          harvestedNodes += 1;
          if (!flushAll && (harvestedNodes >= 24 || performance.now() - start >= budgetMs)) {
            break;
          }
        }

        while (job.pendingDisposables.length > 0 && disposalsThisFrame < maxBatch) {
          if (!flushAll && performance.now() - start >= budgetMs) {
            return;
          }
          const entry = job.pendingDisposables.pop()!;
          try {
            if (entry.kind === 'callback') {
              entry.run();
            } else {
              entry.target.dispose();
            }
          } catch {
            // Ignore already-disposed WebGL resource errors
          }
          disposalsThisFrame += 1;
        }

        if (!flushAll && performance.now() - start >= budgetMs) {
          return;
        }
      }

      if (job.pendingNodes.length > 0 || job.pendingDisposables.length > 0) {
        return;
      }

      // Phase 3: Clean up extra zone lights & shadow maps in small slices
      while (job.extraLights.length > 0 && disposalsThisFrame < maxBatch) {
        if (!flushAll && performance.now() - start >= budgetMs) {
          return;
        }
        const light = job.extraLights.pop()!;
        light.intensity = 0;
        if (job.detachExtraLights) {
          light.visible = false;
          light.removeFromParent();
        }
        try {
          (light as THREE.Light & { shadow?: THREE.LightShadow | null }).shadow?.map?.dispose();
        } catch {
          // Ignore already-disposed shadow map
        }
        disposalsThisFrame += 1;
      }

      if (job.extraLights.length > 0) {
        return;
      }

      // Phase 4: Clear now-empty root container and run final lightweight onComplete hook
      if (!job.finalized) {
        job.finalized = true;
        job.root.clear();
        this.disposalQueue.shift();
        if (job.onComplete) {
          try {
            job.onComplete();
          } catch {
            // Ignore non-fatal teardown callback error
          }
        }
        if (!flushAll) {
          return;
        }
      }
    }
  }

  private getBucket(priority: StagingPriority): InternalTask[] {
    if (priority === 'high') return this.highQueue;
    if (priority === 'low') return this.lowQueue;
    return this.normalQueue;
  }

  private shiftNextTask(): InternalTask | null {
    if (this.highQueue.length > 0) return this.highQueue.shift() ?? null;
    if (this.normalQueue.length > 0) return this.normalQueue.shift() ?? null;
    if (this.lowQueue.length > 0) return this.lowQueue.shift() ?? null;
    return null;
  }

  private isChainVisible(obj: THREE.Object3D, scene: THREE.Scene): boolean {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (!cur.visible) return false;
      if (cur === scene) return true;
      cur = cur.parent;
    }
    return false;
  }

  private subtreeContainsVisibleLight(root: THREE.Object3D): boolean {
    let found = false;
    root.traverseVisible((obj) => {
      if (obj instanceof THREE.Light) {
        found = true;
      }
    });
    return found;
  }

  private pumpNextCompileJob(): void {
    while (this.compileQueue.length > 0) {
      const job = this.compileQueue.shift()!;
      if (job.canceled || this.disposed) {
        this.compileIds.delete(job.id);
        continue;
      }

      const rendererAny = job.renderer as THREE.WebGLRenderer & {
        compileAsync?: (
          scene: THREE.Object3D,
          camera: THREE.Camera,
          targetScene?: THREE.Scene | null,
        ) => Promise<THREE.Object3D>;
      };

      if (typeof rendererAny.compileAsync !== 'function') {
        this.compileIds.delete(job.id);
        continue;
      }

      this.compileInFlight = true;
      this.activeCompileJob = job;

      // In Three.js WebGLRenderer, passing a separate targetScene duplicates any visible lights
      // contained inside `target`. Compile the full scene when `target` holds lights (or matches scene),
      // and pass `(target, camera, scene)` only for lightless subtrees attached to scene.
      const hasLights = this.subtreeContainsVisibleLight(job.target);
      const compileTarget =
        hasLights || job.target === job.scene || !job.target.parent ? job.scene : job.target;
      const targetScene = compileTarget === job.scene ? undefined : job.scene;

      void rendererAny
        .compileAsync(compileTarget, job.camera, targetScene)
        .catch(() => {
          // Ignore WebGL context-loss or disposed-material compile errors
        })
        .finally(() => {
          this.compileIds.delete(job.id);
          if (this.activeCompileJob === job) {
            this.activeCompileJob = null;
          }
          this.compileInFlight = false;
        });
      return;
    }
  }
}
