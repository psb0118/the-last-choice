import * as THREE from 'three';
import { applyDailyRoomChanges, applyChoiceRoomChanges, applyRoomReturnChanges } from './room.ts';

export type RoomStateSnapshot = {
  day: number;
  inspectionCounts?: Record<string, number>;
  dailyChoices: readonly string[];
  roomReturnCount?: number;\n  inspected?: readonly string[];
};

/**
 * Applies all persistent room layers in a fixed order:
 * authored day state → player choice offsets → room-return drift.
 * Each layer is recalculated from saved state, so reapplying it is idempotent.
 */
export function applyRoomState(scene: THREE.Scene, state: RoomStateSnapshot): void {
  applyDailyRoomChanges(scene, state.day, state.inspectionCounts ?? {}, state.inspected ?? []);
  applyChoiceRoomChanges(scene, state.day, state.dailyChoices);
  applyRoomReturnChanges(scene, state.roomReturnCount ?? 0, state.dailyChoices);
}
