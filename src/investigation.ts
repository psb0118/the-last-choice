import { getDailyAnomaly } from './anomaly.ts';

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

/** Returns the mirror's evidence-linked description only after the recorder was found. */
export function getMirrorEvidenceCopy(inspectedIds: readonly string[]): string | null {
  if (!inspectedIds.includes('archive-recorder')) return null;
  return '거울 아래쪽에 희미한 손자국이 남아 있다. 녹음기에서 들렸던 숨소리와 같은 간격으로 자국이 이어져 있다. 녹음은 기록실에서 끝났는데, 흔적은 왜 이 방에 남아 있을까.';
}


/** The mirror's delayed visitor is scheduled only for the DAY 2 mirror anomaly. */
export function canTriggerMirrorVisitor(day: number): boolean {
  return getDailyAnomaly(day)?.id === 'mirror';
}
