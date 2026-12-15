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

/** Pure presentation step for short-lived corridor appearances; chase motion stays in main/chase. */
export function getCorridorShadowFrame(input: CorridorShadowFrameInput): CorridorShadowFrame {
  const delta = Number.isFinite(input.deltaSeconds) ? Math.max(0, input.deltaSeconds) : 0;
  const scale = Number.isFinite(input.scale) ? input.scale : 1;
  const head = Number.isFinite(input.headRotationY) ? input.headRotationY : 0;
  const target = Number.isFinite(input.headTarget) ? input.headTarget : 0;
  return {
    scale: scale + (1 - scale) * Math.min(1, delta * 2.4),
    headRotationY: head + (target - head) * Math.min(1, delta * 2.8),
    expired: input.time >= input.reactionUntil
  };
}
