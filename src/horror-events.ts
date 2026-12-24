import { getAmbientOmenDelay, getAmbientOmenIndex, getClockTickDelay } from './horror.ts';
import { getDailyAnomaly } from './anomaly.ts';

export const MAJOR_EVENT_COOLDOWN_MS = 20000;

export type AmbientHorrorEvent = {
  kind: 'light-dim' | 'low-tone' | 'footstep-echo';
  durationMs: number;
  nextAt: number;
};

export function canTriggerAmbientHorrorEvent(input: {
  gameActive: boolean; locked: boolean; paused: boolean; modalOpen: boolean; storyVisible: boolean;
  corridorShadowVisible: boolean; archivePresenceVisible: boolean;
  falseDoorVisible: boolean; mirrorEventActive: boolean; time: number; nextAt: number;
  inSafeZone?: boolean;
}): boolean {
  return input.gameActive && input.locked && !input.paused && !input.modalOpen && !input.storyVisible
    && !input.inSafeZone && !input.corridorShadowVisible && !input.archivePresenceVisible && !input.falseDoorVisible
    && !input.mirrorEventActive && input.time >= input.nextAt;
}

export function getAmbientHorrorEvent(input: {
  gameActive: boolean; locked: boolean; paused: boolean; modalOpen: boolean; storyVisible: boolean;
  corridorShadowVisible: boolean; archivePresenceVisible: boolean;
  falseDoorVisible: boolean; mirrorEventActive: boolean; time: number; nextAt: number;
  inSafeZone?: boolean;
  randomValue: number; delayRandomValue: number;
}): AmbientHorrorEvent | null {
  if (!canTriggerAmbientHorrorEvent(input)) return null;
  const index = getAmbientOmenIndex(input.randomValue);
  const events: AmbientHorrorEvent['kind'][] = ['light-dim', 'low-tone', 'footstep-echo'];
  const durations = [900, 0, 0];
  return { kind: events[index], durationMs: durations[index],
    nextAt: input.time + getAmbientOmenDelay(input.delayRandomValue) };
}

export function canPlayClockTick(input: { gameActive: boolean; paused: boolean; modalOpen: boolean; time: number; nextAt: number; inSafeZone?: boolean; }): boolean {
  return input.gameActive && !input.paused && !input.modalOpen && !input.inSafeZone && input.time >= input.nextAt;
}

export function getClockTickCue(input: {
  gameActive: boolean; paused: boolean; modalOpen: boolean; time: number;
  nextAt: number; environmentStage: number; randomValue: number; inSafeZone?: boolean;
}): { strength: number; nextAt: number } | null {
  if (!canPlayClockTick(input)) return null;
  const stage = Number.isFinite(input.environmentStage) ? Math.max(0, Math.min(2, Math.floor(input.environmentStage))) : 0;
  const strength = stage >= 2 ? 1.4 : stage >= 1 ? 1.15 : 0.85;
  return { strength, nextAt: input.time + getClockTickDelay(stage, input.randomValue) };
}

export function canStartCorridorReaction(input: {
  panelOpen: boolean; day: number; reactionDay: number; playerZ: number;
  time: number; lastMajorEventAt: number; cooldownMs?: number;
}): boolean {
  const cooldown = input.cooldownMs ?? MAJOR_EVENT_COOLDOWN_MS;
  return !input.panelOpen && getDailyAnomaly(input.day)?.id === 'corridor-shadow' && input.reactionDay !== input.day
    && input.playerZ < -5.5 && input.playerZ > -14.8
    && input.time - input.lastMajorEventAt >= cooldown;
}

export function canStartFalseDoorEvent(input: {
  panelOpen: boolean; day: number; falseDoorDay: number;
  playerX: number; playerZ: number; time: number; lastMajorEventAt: number; cooldownMs?: number;
}): boolean {
  const cooldown = input.cooldownMs ?? MAJOR_EVENT_COOLDOWN_MS;
  return !input.panelOpen && getDailyAnomaly(input.day)?.id === 'false-door' && input.falseDoorDay !== input.day
    && input.playerZ < -7.4 && input.playerZ > -12.2
    && input.playerX > -1.25 && input.playerX < 1.25
    && input.time - input.lastMajorEventAt >= cooldown;
}

export function canStartArchivePresenceEvent(input: {
  panelOpen: boolean; day: number; archiveEventDay: number; archiveEvidenceKnown: boolean;
  playerX: number; playerZ: number; time: number; lastMajorEventAt: number; cooldownMs?: number;
}): boolean {
  const cooldown = input.cooldownMs ?? MAJOR_EVENT_COOLDOWN_MS;
  return !input.panelOpen && input.archiveEvidenceKnown && getDailyAnomaly(input.day)?.id === 'archive-presence'
    && input.archiveEventDay !== input.day && input.playerX > 3.15
    && input.playerZ < -7 && input.playerZ > -13.2
    && input.time - input.lastMajorEventAt >= cooldown;
}
