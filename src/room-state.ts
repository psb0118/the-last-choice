import * as THREE from 'three';
import { applyDailyRoomChanges, applyChoiceRoomChanges, applyRoomReturnChanges } from './room.ts';
import { getCarryoverAnomaly, type AnomalyId } from './anomaly.ts';

export type RoomStateSnapshot = {
  day: number;
  inspectionCounts?: Record<string, number>;
  dailyChoices: readonly string[];
  roomReturnCount?: number;
  inspected?: readonly string[];
  anomalyReports?: readonly string[];
};

/** Applies the missed-anomaly aftermath after the regular room layers. */
export function applyAnomalyAftermathChanges(scene: THREE.Scene, anomaly: AnomalyId | null): void {
  const archiveLight = scene.getObjectByName('archive-light') as THREE.PointLight | null;
  const archiveFile = scene.getObjectByName('archive-files');
  const paperA = scene.getObjectByName('paper-scrap-a');
  const cable = scene.getObjectByName('bedside-cable-loop');
  if (archiveLight) archiveLight.intensity = anomaly === 'archive-presence' ? 0.85 : 1.45;
  if (archiveFile) {
    if (anomaly === 'archive-presence') {
      archiveFile.position.x += 0.08;
      archiveFile.position.z = -8.6;
      archiveFile.rotation.y += 0.12;
    } else {
      archiveFile.position.z = -8.65;
    }
  }
  if (paperA) {
    if (anomaly === 'drifting-prop') {
      paperA.position.z = 0.9 - 0.12;
      paperA.rotation.z = 0.16;
    } else {
      paperA.position.z = 0.9;
      paperA.rotation.z = 0;
    }
  }
  if (cable) {
    if (anomaly === 'drifting-prop') {
      cable.position.z = -2.45 + 0.085;
      cable.rotation.z = -0.2;
    } else {
      cable.position.z = -2.45;
    }
  }
}

/**
 * Applies all persistent room layers in a fixed order:
 * authored day state → player choice offsets → room-return drift → anomaly aftermath.
 * Each layer is recalculated from saved state, so reapplying it is idempotent.
 */
export function applyRoomState(scene: THREE.Scene, state: RoomStateSnapshot): void {
  applyDailyRoomChanges(scene, state.day, state.inspectionCounts ?? {}, state.inspected ?? []);
  applyChoiceRoomChanges(scene, state.day, state.dailyChoices);
  applyRoomReturnChanges(scene, state.roomReturnCount ?? 0, state.dailyChoices);
  applyAnomalyAftermathChanges(scene, getCarryoverAnomaly(state.anomalyReports ?? [], state.day));
}
