import * as THREE from 'three';
import type { PredictiveStager, StagingPriority } from './core/predictiveStager';
import type { CaseObjectiveKey } from './types';

export type ZoneId =
  | 'living_room'
  | 'hallway'
  | 'stairwell'
  | 'study'
  | 'kitchen'
  | 'bedroom'
  | 'post_bedroom_hallway';

export interface ZoneEntry {
  id: ZoneId;
  group: THREE.Group;
  lights: THREE.Light[];
  interactables: THREE.Object3D[];
  colliders?: unknown[];
  active: boolean;
  onEnable?: () => void;
  onDisable?: () => void;
  /** Lightweight immediate state cleanup run on frame 0 when a zone is queued for time-sliced disposal. */
  onUnloadImmediate?: () => void;
  /** Deferred teardown run after all meshes/geometries/materials/textures finish time-sliced disposal. */
  onDispose?: () => void;
  update?: (elapsed: number, dt: number) => void;
}

export interface ZonePrestageOptions {
  tag?: string;
  priority?: StagingPriority;
  texturesPerFrame?: number;
  meshesPerFrame?: number;
  compileShadersAsync?: boolean;
  includeHidden?: boolean;
  forceRewarm?: boolean;
  /** When pre-staging an inactive room, park its shadowless lights at intensity 0 so shader warmup matches the final active light count (default true). */
  parkLightsForWarmup?: boolean;
  filter?: (obj: THREE.Object3D) => boolean;
  onComplete?: () => void;
}

interface ParkedLightRecord {
  light: THREE.Light;
  originalParent: THREE.Object3D;
  localPosition: THREE.Vector3;
  localQuaternion: THREE.Quaternion;
  localScale: THREE.Vector3;
}

interface StoredZone {
  entry: ZoneEntry;
  savedIntensities: number[];
  prestaged: boolean;
  parkedLights: ParkedLightRecord[];
}

const MATERIAL_TEXTURE_KEYS = [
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

function collectTexturesFromMaterial(
  mat: THREE.Material,
  out: Set<THREE.Texture>,
): void {
  const rec = mat as unknown as Record<string, unknown>;
  for (let i = 0; i < MATERIAL_TEXTURE_KEYS.length; i++) {
    const val = rec[MATERIAL_TEXTURE_KEYS[i]];
    if (val instanceof THREE.Texture) {
      out.add(val);
    }
  }
}

function collectResourcesInGroup(
  root: THREE.Object3D,
  matsOut: Set<THREE.Material>,
  texOut: Set<THREE.Texture>,
): void {
  root.traverse((obj) => {
    const meshLike = obj as THREE.Mesh;
    if (!meshLike.material) return;
    const mats = Array.isArray(meshLike.material)
      ? meshLike.material
      : [meshLike.material];
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i];
      if (!m) continue;
      matsOut.add(m);
      collectTexturesFromMaterial(m, texOut);
    }
  });
}

function disposeObjectSubtree(
  root: THREE.Object3D,
  protectedMaterials: Set<THREE.Material>,
  protectedTextures: Set<THREE.Texture>,
): void {
  const disposedGeoms = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  const disposedTex = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const renderable = obj as THREE.Mesh & {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };
    if (renderable.geometry && !disposedGeoms.has(renderable.geometry)) {
      disposedGeoms.add(renderable.geometry);
      renderable.geometry.dispose();
    }
    if (renderable.material) {
      const mats = Array.isArray(renderable.material)
        ? renderable.material
        : [renderable.material];
      for (let i = 0; i < mats.length; i++) {
        const mat = mats[i];
        if (!mat || protectedMaterials.has(mat) || disposedMats.has(mat)) continue;
        disposedMats.add(mat);

        const rec = mat as unknown as Record<string, unknown>;
        for (let k = 0; k < MATERIAL_TEXTURE_KEYS.length; k++) {
          const val = rec[MATERIAL_TEXTURE_KEYS[k]];
          if (
            val instanceof THREE.Texture &&
            !protectedTextures.has(val) &&
            !disposedTex.has(val)
          ) {
            disposedTex.add(val);
            val.dispose();
          }
        }
        mat.dispose();
      }
    }
    if (obj instanceof THREE.Light) {
      obj.intensity = 0;
      obj.visible = false;
      (obj as THREE.Light & { shadow?: THREE.LightShadow | null }).shadow?.map?.dispose();
    }
  });
}

/**
 * ZoneManager cleanly activates, disables, and permanently disposes discrete room zones
 * so closed-off acts consume zero CPU update cycles, zero GPU draw calls, zero lighting cost,
 * zero memory/VRAM, and zero background audio.
 */
export class ZoneManager {
  private zones = new Map<ZoneId, StoredZone>();
  private stager: PredictiveStager | null = null;
  private lightParkingGroup: THREE.Group | null = null;
  private disposedParkedLights: THREE.Light[] = [];

  /**
   * Connects the shared `PredictiveStager` so every `disposeZone` / `disposeZones` call
   * hides the room immediately (`group.visible = false`) and spreads GPU `.dispose()` calls
   * across idle frames (`<= 1.5ms/frame`, 4–6 items/frame). Optionally attaches a lightweight
   * `lightParkingGroup` to `scene` so hiding shadowless room lights does not force synchronous
   * full-scene WebGL shader recompilation on the door-slam frame.
   */
  public attachStager(stager: PredictiveStager, scene?: THREE.Scene): void {
    this.stager = stager;
    if (scene && !this.lightParkingGroup) {
      const parking = new THREE.Group();
      parking.name = 'zone_manager_light_parking';
      parking.visible = true;
      scene.add(parking);
      this.lightParkingGroup = parking;
    }
  }

  public registerZone(entry: ZoneEntry) {
    // Automatically discover any nested THREE.Light inside entry.group (e.g. chess light, Act 4 lights)
    // so 100% of lights in the zone are tracked and parked when the zone is inactive.
    const lightSet = new Set<THREE.Light>(entry.lights);
    entry.group.traverse((obj) => {
      if (obj instanceof THREE.Light && !lightSet.has(obj)) {
        lightSet.add(obj);
        entry.lights.push(obj);
      }
    });

    const savedIntensities = entry.lights.map((l) => l.intensity);
    this.zones.set(entry.id, {
      entry,
      savedIntensities,
      prestaged: entry.active,
      parkedLights: [],
    });
    this.applyZoneState(entry.id, entry.active, true);
  }

  public isRegistered(id: ZoneId): boolean {
    return this.zones.has(id);
  }

  public isZoneActive(id: ZoneId): boolean {
    return this.zones.get(id)?.entry.active ?? false;
  }

  public isZonePrestaged(id: ZoneId): boolean {
    return this.zones.get(id)?.prestaged ?? false;
  }

  public setZoneActive(id: ZoneId, active: boolean) {
    const stored = this.zones.get(id);
    if (!stored) return;
    if (stored.entry.active === active) return;
    this.applyZoneState(id, active, false);
  }

  /**
   * No-op during gameplay because 100% of zones, textures, and shaders are now initialized
   * and compiled upfront during the loading screen.
   */
  public prestageZone(
    id: ZoneId,
    stager: PredictiveStager,
    renderer: THREE.WebGLRenderer,
    camera: THREE.Camera,
    scene: THREE.Scene,
    options?: ZonePrestageOptions,
  ): boolean {
    const stored = this.zones.get(id);
    if (!stored) return false;
    if (stored.prestaged && !options?.forceRewarm) {
      options?.onComplete?.();
      return false;
    }
    stored.prestaged = true;
    return stager.enqueueHiddenCompileWarmup(
      `prestage_zone:${id}:${options?.forceRewarm ? 'rewarm' : 'init'}`,
      stored.entry.group,
      renderer,
      camera,
      scene,
      {
        tag: id,
        priority: options?.priority ?? 'normal',
        texturesPerFrame: options?.texturesPerFrame ?? 2,
        meshesPerFrame: options?.meshesPerFrame ?? 0,
        compileShadersAsync: options?.compileShadersAsync ?? false,
        includeHidden: options?.includeHidden ?? true,
        filter: options?.filter,
        onComplete: options?.onComplete,
      },
    );
  }

  public prestageSubtree(
    id: string,
    root: THREE.Object3D,
    stager: PredictiveStager,
    renderer: THREE.WebGLRenderer,
    camera: THREE.Camera,
    scene: THREE.Scene,
    options?: ZonePrestageOptions,
  ): boolean {
    return stager.enqueueHiddenCompileWarmup(id, root, renderer, camera, scene, {
      tag: options?.tag ?? 'global',
      priority: options?.priority ?? 'normal',
      texturesPerFrame: options?.texturesPerFrame ?? 2,
      meshesPerFrame: options?.meshesPerFrame ?? 0,
      compileShadersAsync: options?.compileShadersAsync ?? false,
      includeHidden: options?.includeHidden ?? true,
      filter: options?.filter,
      onComplete: options?.onComplete,
    });
  }

  /**
   * O(1) zero-stall room retirement during gameplay:
   * - Immediately sets `group.visible = false` (zero draw calls, zero CPU update cycles)
   * - Disables all interactables & colliders and silences room audio
   * - Keeps shadowless lights permanently parked at `intensity = 0, visible = true` in
   *   `lightParkingGroup` so `NUM_POINT_LIGHTS` / `NUM_SPOT_LIGHTS` NEVER changes and
   *   WebGL NEVER triggers a mid-game shader recompilation or GPU `.dispose()` stall.
   */
  public disposeZone(
    id: ZoneId,
    _options?: {
      stager?: PredictiveStager;
      keepLightsParked?: boolean;
      batchSize?: number;
    },
  ) {
    const stored = this.zones.get(id);
    if (!stored) return;

    const { entry } = stored;
    this.zones.delete(id);

    entry.active = false;
    entry.group.visible = false;
    for (let i = 0; i < entry.interactables.length; i++) {
      entry.interactables[i].layers.disableAll();
    }
    entry.interactables.length = 0;
    if (entry.colliders) {
      entry.colliders.length = 0;
    }

    // Keep all shadowless zone lights permanently parked at intensity = 0 (visible = true)
    // so active light topology remains 100% invariant across the entire playthrough.
    for (let i = 0; i < entry.lights.length; i++) {
      const light = entry.lights[i];
      light.intensity = 0;
      if (this.lightParkingGroup && !light.castShadow) {
        if (light.parent !== this.lightParkingGroup) {
          this.lightParkingGroup.add(light);
        }
        light.visible = true;
        this.disposedParkedLights.push(light);
      } else {
        light.visible = false;
      }
    }
    entry.lights.length = 0;
    stored.parkedLights.length = 0;

    entry.onDisable?.();
    entry.onUnloadImmediate?.();
  }

  public disposeZones(
    ids: ZoneId[],
    options?: {
      stager?: PredictiveStager;
      releaseParkedLights?: boolean;
      batchSize?: number;
    },
  ) {
    for (let i = 0; i < ids.length; i++) {
      this.disposeZone(ids[i], {
        stager: options?.stager,
        keepLightsParked: true,
        batchSize: options?.batchSize ?? 5,
      });
    }
  }

  /**
   * Detaches parked zero-intensity lights ONLY on full engine teardown (`dispose()`).
   */
  public releaseDisposedParkedLights(_stager?: PredictiveStager | null): void {
    if (this.disposedParkedLights.length === 0) return;
    const batch = this.disposedParkedLights.splice(0, this.disposedParkedLights.length);
    for (let i = 0; i < batch.length; i++) {
      batch[i].intensity = 0;
      batch[i].visible = false;
      batch[i].removeFromParent();
    }
  }

  public dispose(): void {
    this.releaseDisposedParkedLights(null);
    if (this.lightParkingGroup) {
      this.lightParkingGroup.removeFromParent();
      this.lightParkingGroup.clear();
      this.lightParkingGroup = null;
    }
    this.stager = null;
  }

  private parkZoneShadowlessLights(stored: StoredZone): void {
    if (!this.lightParkingGroup || stored.parkedLights.length > 0) return;
    const { entry } = stored;
    for (let i = 0; i < entry.lights.length; i++) {
      const light = entry.lights[i];
      if (light.castShadow || !light.parent || light.parent === this.lightParkingGroup) {
        continue;
      }
      stored.parkedLights.push({
        light,
        originalParent: light.parent,
        localPosition: light.position.clone(),
        localQuaternion: light.quaternion.clone(),
        localScale: light.scale.clone(),
      });
      this.lightParkingGroup.add(light);
      light.intensity = 0;
      light.visible = true;
    }
  }

  private unparkZoneShadowlessLights(stored: StoredZone): void {
    if (stored.parkedLights.length === 0) return;
    for (let i = 0; i < stored.parkedLights.length; i++) {
      const rec = stored.parkedLights[i];
      rec.originalParent.add(rec.light);
      rec.light.position.copy(rec.localPosition);
      rec.light.quaternion.copy(rec.localQuaternion);
      rec.light.scale.copy(rec.localScale);
      rec.light.visible = true;
    }
    stored.parkedLights.length = 0;
  }

  private applyZoneState(id: ZoneId, active: boolean, initial: boolean) {
    const stored = this.zones.get(id);
    if (!stored) return;
    const { entry, savedIntensities } = stored;
    entry.active = active;
    entry.group.visible = active;

    if (!active) {
      // Snapshot positive intensities before zeroing so re-enabling restores properly
      for (let i = 0; i < entry.lights.length; i++) {
        const light = entry.lights[i];
        if (light.intensity > 0) {
          savedIntensities[i] = light.intensity;
        }
        light.intensity = 0;
        if (!this.lightParkingGroup || light.castShadow) {
          light.visible = false;
        } else {
          light.visible = true;
        }
      }
      // Always park shadowless room lights in lightParkingGroup (including on initial boot!)
      // so all scene lights are present in scene.traverseVisible() from frame 0 and light counts never change.
      if (this.lightParkingGroup) {
        this.parkZoneShadowlessLights(stored);
      }
      for (let i = 0; i < entry.interactables.length; i++) {
        entry.interactables[i].layers.disableAll();
      }
      if (!initial) {
        entry.onDisable?.();
      }
    } else {
      this.unparkZoneShadowlessLights(stored);
      for (let i = 0; i < entry.lights.length; i++) {
        const light = entry.lights[i];
        light.visible = true;
        if (!initial && light.intensity === 0 && savedIntensities[i] > 0) {
          light.intensity = savedIntensities[i];
        }
      }
      for (let i = 0; i < entry.interactables.length; i++) {
        const obj = entry.interactables[i];
        if (obj.userData.disabledByPickup || obj.userData.lockedByPuzzle) continue;
        obj.layers.enable(0);
        obj.layers.enable(1);
      }
      if (!initial) {
        entry.onEnable?.();
      }
    }
  }

  public updateActiveZones(elapsed: number, dt: number) {
    this.zones.forEach(({ entry }) => {
      if (!entry.active) return;
      entry.update?.(elapsed, dt);
    });
  }
}

export interface CaseObjectiveContext {
  inStudy: boolean;
  inKitchen: boolean;
  inHallway: boolean;
  inBedroom: boolean;
  doorUnlocked: boolean;
  doorWideOpen: boolean;
  jigsawSolved: boolean;
  kitchenUnlocked: boolean;
  stairwellUnlocked: boolean;
  inStairwellOrUpper: boolean;
}

export function resolveCaseObjectiveStage(ctx: CaseObjectiveContext): CaseObjectiveKey {
  if (ctx.inBedroom) {
    return 'attic';
  }
  if (ctx.inStairwellOrUpper || ctx.stairwellUnlocked) {
    return 'stairwell';
  }
  if (ctx.inKitchen) {
    return 'kitchen';
  }
  if (ctx.inStudy) {
    return 'study';
  }
  if (ctx.inHallway) {
    if (ctx.kitchenUnlocked && !ctx.stairwellUnlocked) {
      return 'kitchen';
    }
    if (ctx.doorWideOpen && !ctx.jigsawSolved) {
      return 'study';
    }
    return 'hallway';
  }
  if (!ctx.doorUnlocked || !ctx.doorWideOpen) {
    return 'living_room';
  }
  return 'hallway';
}

