import { getAtmosphereFogTarget } from './campaign.ts';

export type EnvironmentFrameInput = {
  day: number;
  environmentStage: number;
  time: number;
  flashlightBattery: number;
  lightStressUntil: number;
  hallwayFlickerStartedAt: number;
  hallwayBlackoutPending: boolean;
  hallwayBlackout: boolean;
  choiceDarkness: boolean;
  omenLightUntil: number;
  panelBlend: number;
  flashlightEnabled: boolean;
  pressureActive: boolean;
  baseFov: number;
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

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const lerp = (from: number, to: number, amount: number) => from + (to - from) * clamp(amount, 0, 1);

/** Pure per-frame environment presentation. Event scheduling and scene objects stay in main.ts. */
export function getEnvironmentFrameState(input: EnvironmentFrameInput): EnvironmentFrameState {
  const day = clamp(Math.floor(Number.isFinite(input.day) ? input.day : 1), 1, 10);
  const stage = clamp(Math.floor(Number.isFinite(input.environmentStage) ? input.environmentStage : 0), 0, 2);
  const time = Number.isFinite(input.time) ? input.time : 0;
  const dayPressure = (day - 1) / 9;
  const battery = clamp(Number.isFinite(input.flashlightBattery) ? input.flashlightBattery : 100, 0, 100);
  const panelBlend = clamp(Number.isFinite(input.panelBlend) ? input.panelBlend : 0, 0, 1);
  const targetFov = input.pressureActive ? Math.max(48, input.baseFov - 6) : stage >= 2 ? Math.max(50, input.baseFov - 3) : input.baseFov;
  const stressFlash = time < input.lightStressUntil ? (Math.sin(time * .043) > .15 ? .22 : 1) : 1;
  const slowPulse = day >= 4 ? 1 - Math.max(0, Math.sin(time * .0018)) * ((day - 3) * .012) : 1;
  const stageLightAngle = stage >= 2 ? .48 : .68;
  const normalPlayerAngle = clamp(stageLightAngle - .12 - dayPressure * .04, .34, .56);
  const normalPlayerIntensity = (14 - dayPressure * 2.5) * stressFlash * slowPulse * Math.max(.22, battery / 100);
  const normalLampIntensity = 3.6 - dayPressure * .7 + Math.sin(time * .0021) * .45 + Math.sin(time * .013) * .12 + (stage >= 1 ? Math.sin(time * .006) * .35 : 0);
  const normalCeilingIntensity = stage === 1
    ? 1.15 + Math.sin(time * .013) * .06 + Math.sin(time * .037) * .025
    : stage >= 2 ? .82 + Math.sin(time * .009) * .12 + Math.sin(time * .031) * .04 : 1.25;
  const blackoutElapsed = time - input.hallwayFlickerStartedAt;
  const flickerPulse = .22 + .78 * Math.abs(Math.sin(blackoutElapsed * .0085));
  const normalHallwayIntensity = input.choiceDarkness || input.hallwayBlackout ? 0
    : input.hallwayBlackoutPending ? (blackoutElapsed < 1120 ? (3 - dayPressure * 1.2) * flickerPulse : 0)
    : time < input.omenLightUntil ? .65 : (3 - dayPressure * 1.2) + Math.sin(time * .0007) * .18;
  const readableHallwayIntensity = input.choiceDarkness || input.hallwayBlackout ? 0 : .85 - dayPressure * .25;
  const panelPlayerIntensity = 15 - dayPressure * 2;
  return {
    targetFov,
    targetFog: getAtmosphereFogTarget(day, stage),
    playerLightAngle: lerp(normalPlayerAngle, .58, panelBlend),
    playerLightIntensity: lerp(normalPlayerIntensity, panelPlayerIntensity, panelBlend) * (input.flashlightEnabled ? 1 : 0),
    lampIntensity: lerp(normalLampIntensity, 3.8 - dayPressure * .6, panelBlend),
    ceilingLampIntensity: lerp(normalCeilingIntensity, 1.35, panelBlend),
    hallwayLightIntensity: lerp(normalHallwayIntensity, readableHallwayIntensity, panelBlend)
  };
}
