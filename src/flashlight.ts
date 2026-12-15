export function drainFlashlightBattery(charge: number, deltaSeconds: number, ratePerSecond = 1.15): number {
  if (![charge, deltaSeconds, ratePerSecond].every(Number.isFinite)) return 0;
  return Math.max(0, Math.min(100, charge - Math.max(0, deltaSeconds) * Math.max(0, ratePerSecond)));
}
export function rechargeFlashlightBattery(charge: number, deltaSeconds: number, ratePerSecond = 26): number {
  if (![charge, deltaSeconds, ratePerSecond].every(Number.isFinite)) return 0;
  return Math.max(0, Math.min(100, charge + Math.max(0, deltaSeconds) * Math.max(0, ratePerSecond)));
}
export function shouldPursuerReactToNoise(randomValue: number, probability = 0.28): boolean {
  if (!Number.isFinite(randomValue) || !Number.isFinite(probability)) return false;
  return randomValue >= 0 && randomValue < Math.max(0, Math.min(1, probability));
}
