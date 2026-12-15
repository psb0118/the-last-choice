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

/** Applies or replaces today's trust/doubt choice while keeping counters consistent. */
export function updateDailyChoice(entries: string[], day: number, value: DailyChoice, trust: number, doubt: number) {
  const prefix = `${day}:`;
  const currentIndex = entries.findIndex(item => item.startsWith(prefix));
  const currentValue = currentIndex >= 0 ? entries[currentIndex].slice(prefix.length) : null;
  if (currentValue === value) return { dailyChoices: entries, trust, doubt, changed: false };
  let nextTrust = trust;
  let nextDoubt = doubt;
  if (currentValue === 'trust') nextTrust = Math.max(0, nextTrust - 1);
  if (currentValue === 'doubt') nextDoubt = Math.max(0, nextDoubt - 1);
  if (value === 'trust') nextTrust += 1;
  else nextDoubt += 1;
  const dailyChoices = [...entries];
  const entry = `${day}:${value}`;
  if (currentIndex >= 0) dailyChoices[currentIndex] = entry;
  else dailyChoices.push(entry);
  return { dailyChoices, trust: nextTrust, doubt: nextDoubt, changed: true };
}
