export type MirrorPositionSample = { time: number; x: number };

export type MirrorEventFrame = {
  targetX: number;
  visible: boolean;
};

export function getMirrorEventFrame(input: {
  time: number;
  cameraX: number;
  cameraY: number;
  cameraZ: number;
  directionX: number;
  directionY: number;
  directionZ: number;
  history: readonly MirrorPositionSample[];
}): MirrorEventFrame {
  const delayedTime = input.time - 350;
  let delayedX = input.cameraX;
  for (let i = input.history.length - 1; i >= 0; i--) {
    if (input.history[i].time <= delayedTime) {
      delayedX = input.history[i].x;
      break;
    }
  }

  const rawTargetX = 2.55 + (delayedX - input.cameraX) * 0.5;
  const targetX = Math.max(2.18, Math.min(2.92, rawTargetX));
  const toMirrorX = 2.55 - input.cameraX;
  const toMirrorY = 1.55 - input.cameraY;
  const toMirrorZ = -3.75 - input.cameraZ;
  const distance = Math.hypot(toMirrorX, toMirrorY, toMirrorZ);
  const directionLength = distance;
  const facingDot = directionLength > 0
    ? (input.directionX * toMirrorX + input.directionY * toMirrorY + input.directionZ * toMirrorZ) / directionLength
    : 0;

  return {
    targetX,
    visible: distance < 4.5 && facingDot > 0.94
  };
}
