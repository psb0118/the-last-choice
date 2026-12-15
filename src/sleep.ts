import { getMissionProgress, canSleep } from './campaign.ts';

export type SleepGate =
  | { kind: 'final-day'; message: string }
  | { kind: 'incomplete'; message: string; complete: number; required: number; missing: string[] }
  | { kind: 'ready'; message: string };

const CLUE_LABELS: Record<string, string> = {
  photo: '낡은 사진', clock: '멈춘 시계', note: '접힌 쪽지', mirror: '흐릿한 거울',
  'boarded-window': '못 박힌 창문', 'desk-drawer': '책상 서랍', 'drawer-paper': '서랍 속 메모',
  'archive-recorder': '오래된 녹음기', 'archive-files': '기록철'
};

/** Describes whether sleeping is forbidden, blocked by objectives, or allowed. */
export function getSleepGate(day: number, dayInspected: string[]): SleepGate {
  if (day >= 10) return { kind: 'final-day', message: '열 번째 아침은 반복되지 않는다. 오늘의 임무와 여덟 가지 핵심 흔적을 모두 확인한 뒤 복도 끝의 문으로 가야 한다.' };
  const progress = getMissionProgress(day, dayInspected);
  if (!canSleep(day, dayInspected)) return {
    kind: 'incomplete', complete: progress.complete, required: progress.required, missing: progress.missing,
    message: `아직 확인하지 않은 흔적: ${progress.missing.map(id => CLUE_LABELS[id] ?? id).join(', ')}.\n진행도 ${progress.complete}/${progress.required}. 임무를 마치기 전에는 다음 날로 넘어갈 수 없다.`
  };
  return { kind: 'ready', message: '오늘의 임무를 마쳤다.' };
}

/** Pure state transition for the nine permitted sleeps (DAY 01 → DAY 10). */
export function getAdvancedDayState(currentDay: number) {
  const safeDay = Number.isFinite(currentDay) ? Math.max(1, Math.floor(currentDay)) : 1;
  return { day: Math.min(10, safeDay + 1), dayInspected: [] as string[], morningBriefed: false };
}
