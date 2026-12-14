import type { StoryState, StoryEnding } from './state.ts';

export type StoryOption = 'truth' | 'hide' | 'escape' | 'stay';
type Chapter = { chapter: string; title: string; body: (state: StoryState) => string };

const chapters: Chapter[] = [
  {
    chapter: 'CHAPTER 02 — THE CHOICE',
    title: '문 너머의 목소리',
    body: state => state.choice === 'help'
      ? '문을 열자 복도에는 아무도 없다. 바닥에는 젖은 발자국만 남아 있다. 발자국은 당신의 방 안쪽에서 시작해 문 앞에서 끝난다.'
      : '돌아서려는 순간 복도 끝의 시계가 멈춘다. 쪽지 뒷면에 없던 문장이 떠오른다. “외면한 것도 선택이다.”'
  },
  {
    chapter: 'CHAPTER 03 — THE RECORD',
    title: '기록실',
    body: () => '벽 뒤에서 작은 문이 열린다. 안에는 오래된 모니터와 수많은 녹음 파일이 있다. 가장 최근 파일에는 오늘 날짜가 적혀 있다. 파일의 이름은 당신이 방금 내린 선택이다.'
  },
  {
    chapter: 'CHAPTER 04 — THE FUTURE',
    title: '아직 오지 않은 방',
    body: () => '방으로 돌아오자 가구의 위치가 달라져 있다. 거울에는 지금의 당신이 아니라 낯선 방에 서 있는 모습이 비친다. 책상 위 종이에는 다음에 일어날 일이 적혀 있고, 마지막 줄만 비어 있다.'
  },
  {
    chapter: 'CHAPTER 05 — THE LAST CHOICE',
    title: '마지막 선택',
    body: () => '이 집은 미래를 예언한 것이 아니다. 당신의 선택을 기록하고 다음 선택의 조건으로 사용해 왔다. 마지막 파일에는 아직 저장되지 않은 한 줄이 남아 있다. “이 기록을 끝낼 것인가, 반복할 것인가?”'
  }
];

export function getStoryChapter(state: StoryState, step: number): {
  chapter: string; title: string; body: string;
} {
  const index = Math.max(0, Math.min(chapters.length - 1, Math.floor(step)));
  const selected = chapters[index];
  return { chapter: selected.chapter, title: selected.title, body: selected.body(state) };
}

export function getStoryEnding(
  choice: 'escape' | 'stay',
  truth: boolean,
  compassion: boolean
): Exclude<StoryEnding, null> {
  if (choice === 'stay') return 'stay';
  return truth && compassion ? 'truth' : 'escape';
}
