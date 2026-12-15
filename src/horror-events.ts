import { getAmbientOmenDelay, getAmbientOmenIndex, getClockTickDelay } from './horror.ts';

export type AmbientHorrorEvent = {
  kind: 'corridor-creak' | 'corridor-footsteps' | 'light-shift' | 'distant-tone';
  durationMs: number;
  nextAt: number;
};

export function canTriggerAmbientHorrorEvent(input: {
  gameActive: boolean; paused: boolean; modalOpen: boolean; storyVisible: boolean;
  chaseActive: boolean; corridorShadowVisible: boolean; archivePresenceVisible: boolean;
  falseDoorVisible: boolean; mirrorEventActive: boolean; time: number; nextAt: number;
}): boolean {
  return input.gameActive && !input.paused && !input.modalOpen && !input.storyVisible && !input.chaseActive
    && !input.corridorShadowVisible && !input.archivePresenceVisible && !input.falseDoorVisible
    && !input.mirrorEventActive && input.time >= input.nextAt;
}

export function getAmbientHorrorEvent(input: {
  gameActive: boolean; paused: boolean; modalOpen: boolean; storyVisible: boolean;
  chaseActive: boolean; corridorShadowVisible: boolean; archivePresenceVisible: boolean;
  falseDoorVisible: boolean; mirrorEventActive: boolean; time: number; nextAt: number;
  day: number; randomValue: number; delayRandomValue: number;
}): AmbientHorrorEvent | null {
  if (!canTriggerAmbientHorrorEvent(input)) return null;
  const index = getAmbientOmenIndex(input.randomValue);
  const events: AmbientHorrorEvent['kind'][] = ['corridor-creak','corridor-footsteps','light-shift','distant-tone'];
  const durations = [1050,850,1100,0];
  return { kind: events[index], durationMs: durations[index],
    nextAt: input.time + getAmbientOmenDelay(input.day, input.delayRandomValue) };
}

export function canPlayClockTick(input: { gameActive: boolean; paused: boolean; modalOpen: boolean; time: number; nextAt: number; }): boolean {
  return input.gameActive && !input.paused && !input.modalOpen && input.time >= input.nextAt;
}

export function getClockTickCue(input: {
  gameActive: boolean; paused: boolean; modalOpen: boolean; time: number;
  nextAt: number; environmentStage: number; randomValue: number;
}): { strength: number; nextAt: number } | null {
  if (!canPlayClockTick(input)) return null;
  const stage = Number.isFinite(input.environmentStage) ? Math.max(0, Math.min(2, Math.floor(input.environmentStage))) : 0;
  const strength = stage >= 2 ? 1.4 : stage >= 1 ? 1.15 : 0.85;
  return { strength, nextAt: input.time + getClockTickDelay(stage, input.randomValue) };
}

export function canStartCorridorReaction(input: {
  panelOpen: boolean; chaseActive: boolean; chaseEncounterDay: number; day: number;
  reactionDay: number; playerZ: number;
}): boolean {
  return !input.panelOpen && !input.chaseActive && input.chaseEncounterDay !== input.day
    && input.day >= 2 && input.reactionDay !== input.day
    && input.playerZ < -5.5 && input.playerZ > -14.8;
}

export function canStartFalseDoorEvent(input: {
  panelOpen: boolean; corridorShadowVisible: boolean; chaseActive: boolean;
  day: number; falseDoorDay: number; playerX: number; playerZ: number;
}): boolean {
  return !input.panelOpen && !input.corridorShadowVisible && !input.chaseActive
    && input.day >= 5 && input.falseDoorDay !== input.day
    && input.playerZ < -7.4 && input.playerZ > -12.2
    && input.playerX > -1.25 && input.playerX < 1.25;
}

export function canStartArchivePresenceEvent(input: {
  panelOpen: boolean; corridorShadowVisible: boolean; chaseActive: boolean;
  falseDoorVisible: boolean; day: number; archiveEventDay: number;
  playerX: number; playerZ: number;
}): boolean {
  return !input.panelOpen && !input.corridorShadowVisible && !input.chaseActive
    && !input.falseDoorVisible && input.day >= 4 && input.day <= 9
    && input.archiveEventDay !== input.day && input.playerX > 3.15
    && input.playerZ < -7 && input.playerZ > -13.2;
}
