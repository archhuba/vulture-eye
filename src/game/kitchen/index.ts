import * as THREE from 'three';
import { buildAct2Kitchen, type KitchenRoomResult } from '../kitchenBuilder';

export { buildAct2Kitchen as buildOldKitchen, type KitchenRoomResult } from '../kitchenBuilder';
export {
  createGrandfatherClockController,
  type ClockHandSelection,
  type GrandfatherClockController,
  type GrandfatherClockState,
} from './kitchenClockPuzzle';
export {
  createSinkDrainController,
  type SinkDrainController,
  type SinkDrainState,
} from './kitchenSinkPuzzle';
export { KITCHEN_STEP2_COPY, type KitchenStep2Copy } from './kitchenCopy';

export function updateKitchen(
  kitchen: KitchenRoomResult,
  elapsed: number,
  dt: number,
  lanternOrigin?: THREE.Vector3,
  lanternDir?: THREE.Vector3,
  lanternLit = false,
  onWaterDrip?: (x: number, y: number, z: number) => void,
  onSinkKeyRetrieved?: () => void,
): void {
  kitchen.update(
    elapsed,
    dt,
    lanternOrigin,
    lanternDir,
    lanternLit,
    onWaterDrip,
    onSinkKeyRetrieved,
  );
}
