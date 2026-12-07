import * as THREE from 'three';
import type { AABB2D } from '../roomBuilder';
import type { GamePhase, LanternMode } from '../types';
import { isActionKeyPressed, type KeybindsMap } from './keybinds';

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveVec = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

export interface PlayerCollisionContext {
  roomColliders: AABB2D[];
  exitDoorBlocker: AABB2D;
  exitDoorOpen: boolean;
  studyDoorBlocker: AABB2D;
  studyDoorOpen: boolean;
  kitchenDoorBlocker: AABB2D;
  kitchenDoorOpen: boolean;
  stairwellDoorBlocker?: AABB2D;
  stairwellDoorOpen?: boolean;
  bedroomDoorBlocker?: AABB2D;
  bedroomDoorOpen?: boolean;
  studyColliders: AABB2D[] | null;
  kitchenColliders: AABB2D[] | null;
  stairwellColliders?: AABB2D[] | null;
  bedroomColliders?: AABB2D[] | null;
  outerBounds?: Partial<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
}

export interface PlayerMovementInput {
  dt: number;
  phase: GamePhase;
  keys: Record<string, boolean>;
  keybinds: KeybindsMap;
  joystick: { x: number; y: number };
  yaw: number;
  playerPos: THREE.Vector3;
  lanternMode: LanternMode;
  isCrouching: boolean;
  headBobEnabled: boolean;
  groundHeightAt: (z: number) => number;
  collisionContext: PlayerCollisionContext;
  onFootstep: (onStep: boolean) => void;
}

export interface PlayerMovementOutput {
  walkRatio: number;
  bobOffset: number;
  moved: boolean;
}

export class PlayerController {
  private bobPhase = 0;
  private stepAccum = 0;

  // Wide outer safety bounds (detailed walls & doorway handled by active room colliders)
  private readonly outerBounds = {
    minX: -9.8,
    maxX: 21.0,
    minZ: -26.5,
    maxZ: 6.4,
    playerRadius: 0.32,
  };

  private pushOutOfBox(pos: THREE.Vector3, box: AABB2D, r: number) {
    const closestX = THREE.MathUtils.clamp(pos.x, box.minX, box.maxX);
    const closestZ = THREE.MathUtils.clamp(pos.z, box.minZ, box.maxZ);
    const dx = pos.x - closestX;
    const dz = pos.z - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < r * r && distSq > 1e-8) {
      const dist = Math.sqrt(distSq);
      const push = r - dist;
      pos.x += (dx / dist) * push;
      pos.z += (dz / dist) * push;
    }
  }

  public resolveCollisions(pos: THREE.Vector3, ctx: PlayerCollisionContext) {
    const r = this.outerBounds.playerRadius;
    const minX = ctx.outerBounds?.minX ?? this.outerBounds.minX;
    const maxX = ctx.outerBounds?.maxX ?? this.outerBounds.maxX;
    const minZ = ctx.outerBounds?.minZ ?? this.outerBounds.minZ;
    const maxZ = ctx.outerBounds?.maxZ ?? this.outerBounds.maxZ;
    pos.x = THREE.MathUtils.clamp(pos.x, minX + r, maxX - r);
    pos.z = THREE.MathUtils.clamp(pos.z, minZ + r, maxZ - r);

    const colliders = ctx.roomColliders;
    for (let i = 0; i < colliders.length; i++) {
      this.pushOutOfBox(pos, colliders[i], r);
    }
    if (!ctx.exitDoorOpen) {
      this.pushOutOfBox(pos, ctx.exitDoorBlocker, r);
    }
    if (!ctx.studyDoorOpen) {
      this.pushOutOfBox(pos, ctx.studyDoorBlocker, r);
    }
    if (!ctx.kitchenDoorOpen) {
      this.pushOutOfBox(pos, ctx.kitchenDoorBlocker, r);
    }
    if (ctx.stairwellDoorBlocker && !ctx.stairwellDoorOpen) {
      this.pushOutOfBox(pos, ctx.stairwellDoorBlocker, r);
    }
    if (ctx.bedroomDoorBlocker && !ctx.bedroomDoorOpen) {
      this.pushOutOfBox(pos, ctx.bedroomDoorBlocker, r);
    }
    if (ctx.studyColliders) {
      for (let i = 0; i < ctx.studyColliders.length; i++) {
        this.pushOutOfBox(pos, ctx.studyColliders[i], r);
      }
    }
    if (ctx.kitchenColliders) {
      for (let i = 0; i < ctx.kitchenColliders.length; i++) {
        this.pushOutOfBox(pos, ctx.kitchenColliders[i], r);
      }
    }
    if (ctx.stairwellColliders) {
      for (let i = 0; i < ctx.stairwellColliders.length; i++) {
        this.pushOutOfBox(pos, ctx.stairwellColliders[i], r);
      }
    }
    if (ctx.bedroomColliders) {
      for (let i = 0; i < ctx.bedroomColliders.length; i++) {
        this.pushOutOfBox(pos, ctx.bedroomColliders[i], r);
      }
    }
  }

  public updateMovementAndBob(input: PlayerMovementInput): PlayerMovementOutput {
    const {
      dt,
      phase,
      keys,
      keybinds,
      joystick,
      yaw,
      playerPos,
      lanternMode,
      isCrouching,
      headBobEnabled,
      groundHeightAt,
      collisionContext,
      onFootstep,
    } = input;

    let moveZ = 0;
    let moveX = 0;
    let isSprinting = false;

    if (phase === 'playing') {
      if (isActionKeyPressed(keys, keybinds, 'moveForward')) moveZ += 1;
      if (isActionKeyPressed(keys, keybinds, 'moveBackward')) moveZ -= 1;
      if (isActionKeyPressed(keys, keybinds, 'moveRight')) moveX += 1;
      if (isActionKeyPressed(keys, keybinds, 'moveLeft')) moveX -= 1;
      isSprinting = !isCrouching && isActionKeyPressed(keys, keybinds, 'sprint');

      moveX += joystick.x;
      moveZ -= joystick.y;
    }

    _forward.set(-Math.sin(yaw), 0, -Math.cos(yaw)).normalize();
    _right.crossVectors(_forward, _up).normalize();

    _moveVec.set(0, 0, 0);
    _moveVec.addScaledVector(_forward, moveZ);
    _moveVec.addScaledVector(_right, moveX);

    const len = _moveVec.length();
    let walkRatio = 0;
    let moved = false;
    if (len > 0.01) {
      moved = true;
      if (len > 1) _moveVec.divideScalar(len);
      const baseSpeed = lanternMode === 0 ? 1.85 : 2.35;
      const speed = isCrouching
        ? baseSpeed * 0.65
        : isSprinting
          ? baseSpeed * 1.42
          : baseSpeed;
      playerPos.addScaledVector(_moveVec, speed * dt);
      this.resolveCollisions(playerPos, collisionContext);
      walkRatio = Math.min(1, len);

      const stride = speed * walkRatio * dt;
      this.bobPhase += stride * 3.8;
      this.stepAccum += stride;
      if (this.stepAccum >= 0.86) {
        this.stepAccum = 0;
        const onStep = playerPos.z < -0.75 && playerPos.z > -1.25;
        onFootstep(onStep);
      }
    }

    const floorY = groundHeightAt(playerPos.z);
    const targetEyeY = floorY + (isCrouching ? 1.02 : 1.65);
    playerPos.y = THREE.MathUtils.damp(playerPos.y, targetEyeY, 14, dt);

    const bobOffset =
      headBobEnabled && walkRatio > 0.02
        ? Math.sin(this.bobPhase * 2) * 0.026 * walkRatio
        : 0;

    return { walkRatio, bobOffset, moved };
  }

  public updateFocusZoomFov(
    camera: THREE.PerspectiveCamera,
    isZooming: boolean,
    dt: number,
    baseFov = 60,
    zoomFov = 32,
  ): boolean {
    const targetFov = isZooming ? zoomFov : baseFov;
    const nextFov = THREE.MathUtils.damp(camera.fov, targetFov, 11, Math.min(dt, 0.1));
    const resolvedFov = Math.abs(nextFov - targetFov) < 0.04 ? targetFov : nextFov;
    if (Math.abs(camera.fov - resolvedFov) > 0.005) {
      camera.fov = resolvedFov;
      camera.updateProjectionMatrix();
    }
    return Math.abs(camera.fov - baseFov) > 0.5;
  }
}
