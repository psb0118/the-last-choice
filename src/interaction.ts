export type InteractionRoute = 'inspect' | 'choice' | 'puzzle' | 'sleep';
export type InteractionAction = 'choice' | 'puzzle' | 'sleep' | undefined;
export type DailyChoice = 'trust' | 'doubt';

/** Resolves an interactable's game action without coupling it to DOM or Three.js. */
export function getInteractionRoute(action: InteractionAction): InteractionRoute {
  if (action === 'choice' || action === 'puzzle' || action === 'sleep') return action;
  return 'inspect';
}

/** Keeps the door's three-digit code check in one testable interaction rule. */
export function isCorrectPuzzleCode(value: string, expected = '317'): boolean {
  return value.trim() === expected;
}

export { applyMorningChoice as updateDailyChoice } from './morning.ts';
