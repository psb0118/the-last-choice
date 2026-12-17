import { getAtmosphereFogTarget } from './campaign.ts';

export type EnvironmentFrameInput = {
  day: number;
  environmentStage: number;
  time: number;
  lightStressUntil: number;
  hallwayFlickerStartedAt: number;
  hallwayBlackoutPending: boolean;
  hallwayBlackout: boolean;
  choiceDarkness: boolean;
  omenLightUntil: number;
  panelBlend: number;
  pressureActive: boolean;
  baseFov: number;
  roomReturnLevel: number;
};

export type EnvironmentFrameState = {
  targetFov: number;
  targetFog: number;
  playerLightAngle: number;
  playerLightIntensity: number;
  lampIntensity: number;
  ceilingLampIntensity: number;
  hallwayLightIntensity: number;
};

/** Starts the corridor blackout once, only after the player looks away from the exit. */
export function shouldBeginHallwayBlackout(input: {
  hallwayBlackoutPending: boolean;
  hallwayBlackout: boolean;
  playerZ: number;
  facingDot: number;
}): boolean {
  return !input.hallwayBlackoutPending && !input.hallwayBlackout
    && Number.isFinite(input.playerZ) && Number.isFinite(input.facingDot)
    && input.playerZ < -5.2 && input.facingDot < -0.15;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Converts a smoothing rate into a blend amount that is stable across frame rates. */
export function getFrameRateIndependentBlend(deltaSeconds: number, smoothingRate: number): number {
  const delta = Number.isFinite(deltaSeconds) ? Math.max(0, deltaSeconds) : 0;
  const rate = Number.isFinite(smoothingRate) ? Math.max(0, smoothingRate) : 0;
  return 1 - Math.exp(-delta * rate);
}
const lerp = (from: number, to: number, amount: number) => from + (to - from) * clamp(amount, 0, 1);

/** Pure per-frame environment presentation. Event scheduling and scene objects stay in main.ts. */
export function getEnvironmentFrameState(input: EnvironmentFrameInput): EnvironmentFrameState {
  const day = clamp(Math.floor(Number.isFinite(input.day) ? input.day : 1), 1, 10);
  const stage = clamp(Math.floor(Number.isFinite(input.environmentStage) ? input.environmentStage : 0), 0, 2);
  const time = Number.isFinite(input.time) ? input.time : 0;
  const dayPressure = (day - 1) / 9;
  const panelBlend = clamp(Number.isFinite(input.panelBlend) ? input.panelBlend : 0, 0, 1);
  const returnLevel = clamp(Math.floor(Number.isFinite(input.roomReturnLevel) ? input.roomReturnLevel : 0), 0, 8);
  const targetFov = input.pressureActive ? Math.max(48, input.baseFov - 6) : stage >= 2 ? Math.max(50, input.baseFov - 3) : input.baseFov;
  const stressFlash = time < input.lightStressUntil ? (Math.sin(time * .043) > .15 ? .22 : 1) : 1;
  const slowPulse = day >= 4 ? 1 - Math.max(0, Math.sin(time * .0018)) * ((day - 3) * .012) : 1;
  const stageLightAngle = stage >= 2 ? .48 : .68;
  const normalPlayerAngle = clamp(stageLightAngle - .12 - dayPressure * .04, .34, .56);
  const normalPlayerIntensity = (16 - dayPressure * 2.5) * stressFlash * slowPulse;
  const normalLampIntensity = 4.2 - dayPressure * .7 + Math.sin(time * .0021) * .45 + Math.sin(time * .013) * .12 + (stage >= 1 ? Math.sin(time * .006) * .35 : 0);
  const normalCeilingIntensity = (stage === 1
    ? 1.35 + Math.sin(time * .013) * .06 + Math.sin(time * .037) * .025
    : stage >= 2 ? .82 + Math.sin(time * .009) * .12 + Math.sin(time * .031) * .04 : 1.5) - returnLevel * 0.045;
  const blackoutElapsed = time - input.hallwayFlickerStartedAt;
  const flickerPulse = .22 + .78 * Math.abs(Math.sin(blackoutElapsed * .0085));
  const normalHallwayIntensity = input.choiceDarkness || input.hallwayBlackout ? 0
    : input.hallwayBlackoutPending ? (blackoutElapsed < 1120 ? (3.3 - dayPressure * 1.2) * flickerPulse : 0)
    : time < input.omenLightUntil ? .65 : (3.3 - dayPressure * 1.2) + Math.sin(time * .0007) * .18 - returnLevel * 0.025;
  const readableHallwayIntensity = input.choiceDarkness || input.hallwayBlackout ? 0 : .95 - dayPressure * .25;
  const panelPlayerIntensity = 16 - dayPressure * 2;
  return {
    targetFov,
    targetFog: getAtmosphereFogTarget(day, stage),
    playerLightAngle: lerp(normalPlayerAngle, .58, panelBlend),
    playerLightIntensity: lerp(normalPlayerIntensity, panelPlayerIntensity, panelBlend),
    lampIntensity: lerp(normalLampIntensity, 4.3 - dayPressure * .6, panelBlend),
    ceilingLampIntensity: lerp(normalCeilingIntensity, 1.55, panelBlend),
    hallwayLightIntensity: lerp(normalHallwayIntensity, readableHallwayIntensity, panelBlend)
  };
}
