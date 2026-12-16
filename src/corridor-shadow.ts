export interface CorridorShadowAppearanceInput {
  x: number;
  z: number;
  rotationY: number;
  headRotationY?: number;
  armSpread?: number;
  headTarget?: number;
  durationMs: number;
  scale?: number;
}

export interface CorridorShadowAppearance {
  x: number;
  z: number;
  rotationY: number;
  headRotationY: number;
  armSpread: number;
  headTarget: number;
  durationMs: number;
  scale: number;
}

/** Normalizes one non-chasing corridor appearance before the scene applies it. */
export function getCorridorShadowAppearance(input: CorridorShadowAppearanceInput): CorridorShadowAppearance {
  const finite = (value: number | undefined, fallback: number) =>
    Number.isFinite(value) ? value as number : fallback;
  return {
    x: finite(input.x, 0),
    z: finite(input.z, -8.8),
    rotationY: finite(input.rotationY, 0),
    headRotationY: finite(input.headRotationY, 0),
    armSpread: finite(input.armSpread, 0),
    headTarget: finite(input.headTarget, 0),
    durationMs: Math.max(0, finite(input.durationMs, 0)),
    scale: Math.max(0.1, Math.min(2, finite(input.scale, 0.92)))
  };
}

export interface CorridorShadowFrameInput {
  time: number;
  reactionUntil: number;
  deltaSeconds: number;
  scale: number;
  headRotationY: number;
  headTarget: number;
}

export interface CorridorShadowFrame {
  scale: number;
  headRotationY: number;
  expired: boolean;
}

/** Pure presentation step for short-lived corridor appearances; the visitor never chases. */
export function getCorridorShadowFrame(input: CorridorShadowFrameInput): CorridorShadowFrame {
  const expired = !Number.isFinite(input.time) || !Number.isFinite(input.reactionUntil)
    || input.time >= input.reactionUntil;
  if (expired) return { scale: 1, headRotationY: 0, expired: true };

  const delta = Number.isFinite(input.deltaSeconds) ? Math.max(0, input.deltaSeconds) : 0;
  const scale = Number.isFinite(input.scale) ? Math.max(0.1, Math.min(2, input.scale)) : 1;
  const head = Number.isFinite(input.headRotationY) ? input.headRotationY : 0;
  const target = Number.isFinite(input.headTarget) ? input.headTarget : 0;
  return {
    scale: scale + (1 - scale) * Math.min(1, delta * 2.4),
    headRotationY: head + (target - head) * Math.min(1, delta * 2.8),
    expired: false
  };
}
