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

export type NpcProximityBehavior = { retreating: boolean; retreatDistance: number };

/** Uses hysteresis so the visitor does not jitter at the approach boundary. */
export function getNpcProximityBehavior(distance: number, wasRetreating: boolean): NpcProximityBehavior {
  const safeDistance = Number.isFinite(distance) ? Math.max(0, distance) : Number.POSITIVE_INFINITY;
  const retreating = safeDistance < (wasRetreating ? 4.1 : 3.2);
  return { retreating, retreatDistance: retreating ? 0.78 : 0 };
}


export type NpcTrackingPose = { bodyYaw: number; torsoYaw: number; headYaw: number; influence: number };

/** Turns the visitor toward a nearby player, with a restrained range and smooth falloff. */
export function getNpcTrackingPose(dx: number, dz: number, distance: number): NpcTrackingPose {
  if (![dx, dz, distance].every(Number.isFinite) || distance >= 9 || distance < 0.001) {
    return { bodyYaw: 0, torsoYaw: 0, headYaw: 0.08, influence: 0 };
  }
  const influence = Math.max(0, Math.min(1, (9 - distance) / 5.5));
  const angle = Math.max(-0.82, Math.min(0.82, Math.atan2(dx, dz)));
  const bodyYaw = angle * influence;
  return {
    bodyYaw,
    torsoYaw: angle * 0.09 * influence,
    headYaw: 0.08 + (angle - bodyYaw) * 0.35 * influence,
    influence
  };
}


export type NpcRememberedTrackingPose = {
  bodyYaw: number;
  torsoYaw: number;
  headYaw: number;
  memoryYaw: number;
  remembering: boolean;
};

/** Holds the last visible bearing briefly when the player moves behind the visitor. */
export function getNpcRememberedTrackingPose(
  dx: number,
  dz: number,
  distance: number,
  currentBodyYaw: number,
  lastKnownWorldYaw: number,
  elapsedSinceSeenMs: number,
  holdDurationMs = 1450
): NpcRememberedTrackingPose {
  const values = [dx, dz, distance, currentBodyYaw, lastKnownWorldYaw, elapsedSinceSeenMs];
  if (!values.every(Number.isFinite) || distance < 0.001) {
    return { bodyYaw: 0, torsoYaw: 0, headYaw: 0.08, memoryYaw: lastKnownWorldYaw, remembering: false };
  }

  const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
  const playerYaw = Math.atan2(dx, dz);
  const relativeYaw = wrap(playerYaw - currentBodyYaw);
  const inFront = distance < 9 && Math.abs(relativeYaw) <= 1.15;
  const remembering = !inFront && distance < 9 && elapsedSinceSeenMs >= 0 && elapsedSinceSeenMs < holdDurationMs;
  const targetYaw = inFront ? playerYaw : remembering ? lastKnownWorldYaw : 0;
  const memoryYaw = inFront ? playerYaw : lastKnownWorldYaw;
  const influence = inFront || remembering
    ? Math.max(0, Math.min(1, (9 - distance) / 5.5))
    : 1;
  const delta = wrap(targetYaw - currentBodyYaw);
  const limitedDelta = Math.max(-0.82, Math.min(0.82, delta));
  const bodyYaw = currentBodyYaw + limitedDelta * influence;
  const torsoYaw = limitedDelta * 0.09 * influence;
  const headYaw = 0.08 + (delta - limitedDelta) * 0.35 * influence;

  return { bodyYaw, torsoYaw, headYaw, memoryYaw, remembering };
}


export type NpcActionReaction = {
  bodyTilt: number;
  armTilt: number;
  headTilt: number;
  distanceOffset: number;
};

/** Gives restrained physical feedback to the player's recent movement and investigation. */
export function getNpcActionReaction(
  sprinting: boolean,
  stoppedRecently: boolean,
  inspectingRecently: boolean,
  repeatedInspections: number
): NpcActionReaction {
  const repeats = Number.isFinite(repeatedInspections) ? Math.max(0, Math.min(5, repeatedInspections)) : 0;
  if (sprinting) {
    return { bodyTilt: 0.065, armTilt: -0.11, headTilt: -0.075, distanceOffset: 0.2 };
  }
  if (inspectingRecently) {
    const attention = Math.min(1, repeats / 3);
    return {
      bodyTilt: 0.018 + attention * 0.018,
      armTilt: -0.035 - attention * 0.025,
      headTilt: -0.035 - attention * 0.035,
      distanceOffset: attention * 0.12
    };
  }
  if (stoppedRecently) {
    return { bodyTilt: -0.025, armTilt: 0.025, headTilt: 0.045, distanceOffset: 0 };
  }
  return { bodyTilt: 0, armTilt: 0, headTilt: 0, distanceOffset: 0 };
}
