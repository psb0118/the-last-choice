import type { DailyChoice } from './interaction.ts';

/** Reads the saved choice for one morning without changing the run history. */
export function getMorningChoice(entries: readonly string[], day: number): DailyChoice | undefined {
  const prefix = `${day}:`;
  const entry = entries.find(item => item.startsWith(prefix));
  const value = entry?.slice(prefix.length);
  return value === 'trust' || value === 'doubt' ? value : undefined;
}

/** A morning can begin only after one of its two authored choices is recorded. */
export function hasMorningChoice(entries: readonly string[], day: number): boolean {
  return getMorningChoice(entries, day) !== undefined;
}

/** Applies or replaces today's choice and reverses its previous score contribution. */
export function applyMorningChoice(entries: string[], day: number, value: DailyChoice, trust: number, doubt: number) {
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
