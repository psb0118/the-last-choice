export type NpcBehavior = {
  avoidGaze: boolean;
  evidenceCaution: boolean;
  gazeYawOffset: number;
  distanceOffset: number;
};

/** The visitor reacts to sustained attention and to the player's recorded discoveries. */
export function getNpcBehavior(gazeDurationMs: number, hasArchiveEvidence: boolean): NpcBehavior {
  const avoidGaze = Number.isFinite(gazeDurationMs) && gazeDurationMs >= 2200;
  return {
    avoidGaze,
    evidenceCaution: hasArchiveEvidence,
    gazeYawOffset: avoidGaze ? 0.52 : 0,
    distanceOffset: hasArchiveEvidence ? 0.16 : 0
  };
}

/** Keeps the visitor's gaze for a brief beat after the player looks away. */
export function shouldMaintainNpcGaze(isWatching: boolean, elapsedSinceLookAwayMs: number, holdDurationMs = 1050): boolean {
  if (isWatching) return true;
  return Number.isFinite(elapsedSinceLookAwayMs) && elapsedSinceLookAwayMs >= 0 && elapsedSinceLookAwayMs < holdDurationMs;
}
