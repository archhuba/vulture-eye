import type * as THREE from 'three';
import type { ProceduralTexturePack } from './textures';
import type { Language, ResolvedGraphicsQuality } from './types';
import {
  buildLivingRoom,
  type AABB2D,
  type LivingRoomResult,
  type SmellZone,
} from './rooms/livingRoomBuilder';
import { buildHallway, type HallwayResult } from './rooms/hallwayBuilder';

export type { AABB2D, SmellZone };

export type Act1RoomResult = Omit<
  LivingRoomResult,
  'dims' | 'allInteractables' | 'isOnLivingRugAt' | 'updateExitDoor'
> &
  Omit<HallwayResult, 'colliders' | 'isOnHallwayRugAt' | 'updateHallwayDoors'> & {
    interactables: THREE.Object3D[];
    isOnRugAt: (x: number, z: number) => boolean;
    updateHallwayAndDoors: (elapsed: number, dt: number) => void;
    update: (elapsed: number, dt: number) => { chairRockVelocity: number };
    setGraphicsQuality: (quality: ResolvedGraphicsQuality) => void;
  };

export function buildAct1LivingRoom(
  textures: ProceduralTexturePack,
  _isSoftwareGl: boolean,
  initialLanguage: Language,
): Act1RoomResult {
  const living = buildLivingRoom(textures, initialLanguage);
  const hallway = buildHallway(textures, living.sharedMaterials, living.dims);
  living.roomGroup.add(hallway.hallwayGroup);

  const colliders: AABB2D[] = [...living.colliders, ...hallway.colliders];
  const interactables: THREE.Object3D[] = [
    ...living.allInteractables,
    ...hallway.hallwayInteractables,
  ];
  const isOnRugAt = (x: number, z: number) =>
    living.isOnLivingRugAt(x, z) || hallway.isOnHallwayRugAt(x, z);
  const updateHallwayAndDoors = (_elapsed: number, dt: number) => {
    living.updateExitDoor(dt);
    hallway.updateHallwayDoors(dt);
  };
  const update = (elapsed: number, dt: number) => {
    updateHallwayAndDoors(elapsed, dt);
    return living.updateLivingRoom(elapsed, dt);
  };
  const setGraphicsQuality = (quality: ResolvedGraphicsQuality) => {
    living.setGraphicsQuality?.(quality);
    hallway.setHallwayGraphicsQuality?.(quality);
  };

  return {
    ...living,
    ...hallway,
    colliders,
    interactables,
    isOnRugAt,
    updateHallwayAndDoors,
    update,
    setGraphicsQuality,
  };
}
