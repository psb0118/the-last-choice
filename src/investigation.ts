export const CORE_CLUE_IDS = ['photo', 'clock', 'note', 'mirror', 'boarded-window', 'drawer-paper', 'archive-recorder', 'archive-files'] as const;

/** True only when this is the first core clue inspected in the current run. */
export function isFirstCoreClueInspection(targetId: string, inspectedIds: readonly string[]): boolean {
  return CORE_CLUE_IDS.includes(targetId as typeof CORE_CLUE_IDS[number])
    && !inspectedIds.some(id => CORE_CLUE_IDS.includes(id as typeof CORE_CLUE_IDS[number]));
}

/** Counts unique discovered clue IDs from the requested clue group. */
export function getCoreClueCount(inspectedIds: readonly string[], clueIds: readonly string[]): number {
  const inspected = new Set(inspectedIds);
  return clueIds.filter(id => inspected.has(id)).length;
}
