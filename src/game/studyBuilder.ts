import type * as THREE from 'three';
import type { AABB2D } from './roomBuilder';
import type { ProceduralTexturePack } from './textures';
import { buildStudyRoomGeometry } from './rooms/studyRoomBuilder';
import { createStudyPuzzles, type StudyPuzzlesResult } from './rooms/studyPuzzles';

export type StudyRoomResult = StudyPuzzlesResult & {
  studyGroup: THREE.Group;
  bookshelfAudioAnchor: THREE.Object3D;
  lights: THREE.Light[];
  colliders: AABB2D[];
  interactables: THREE.Object3D[];
  bulb2WorldPos: THREE.Vector3;
};

export function buildAct2Study(textures: ProceduralTexturePack): StudyRoomResult {
  const room = buildStudyRoomGeometry(textures);
  const puzzles = createStudyPuzzles(textures, room);

  return {
    studyGroup: room.studyGroup,
    bookshelfAudioAnchor: room.bookshelfAudioAnchor,
    lights: room.lights,
    colliders: room.colliders,
    interactables: room.interactables,
    bulb2WorldPos: room.bulb2WorldPos,
    ...puzzles,
  };
}
