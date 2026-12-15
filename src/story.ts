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


export type NpcMemory = {
  choiceLine: string;
  openingLine: string;
  evidenceLine: string;
  attentionLine: string;
  lastChoiceLine: string;
  recordLine: string;
  finalLine: string;
  pose: 'open' | 'guarded' | 'neutral';
};

/** Builds the visitor's memory and visible demeanor from the player's actual actions. */
export function getNpcMemory(state: Pick<StoryState, 'dailyChoices' | 'inspected' | 'trust' | 'doubt' | 'choice'>): NpcMemory {
  const trustChoices = state.dailyChoices.filter(item => item.endsWith(':trust')).length;
  const doubtChoices = state.dailyChoices.filter(item => item.endsWith(':doubt')).length;
  const trust = Math.max(state.trust, trustChoices);
  const doubt = Math.max(state.doubt, doubtChoices);
  const pose = trust > doubt ? 'open' : doubt > trust ? 'guarded' : 'neutral';
  const choiceLine = trustChoices > doubtChoices
    ? '“아침마다 내 말을 조금씩 믿어 줬지. 네가 고른 쪽은 기억하고 있어.”'
    : doubtChoices > trustChoices
      ? '“매번 내 말을 의심했어. 그래도 끝까지 여기까지 왔네.”'
      : '“믿지도, 완전히 의심하지도 않았지. 네 선택은 늘 중간에 걸쳐 있었어.”';

  const openingLine = state.choice === 'help'
    ? '“처음 문 앞에서 내게 말을 걸었지. 그 선택을 기억하고 있어.”'
    : state.choice === 'leave'
      ? '“처음에는 나를 두고 떠나려 했어. 그래도 결국 내 앞에 다시 섰네.”'
      : '“아직 네가 처음 내린 결정을 알 수 없어.”';
  const lastDailyChoice = state.dailyChoices[state.dailyChoices.length - 1];
  const lastChoiceKind = lastDailyChoice?.split(':')[1];
  const lastChoiceLine = lastChoiceKind === 'trust'
    ? '“마지막 아침에는 내 말을 믿는 쪽을 골랐더라.”'
    : lastChoiceKind === 'doubt'
      ? '“마지막 아침에도 내 말을 의심하는 쪽을 골랐지.”'
      : '“마지막 아침의 선택은 기록에 남아 있지 않아.”';
  const firstEvidence = state.inspected.find(id =>
    ['photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files'].includes(id)
  );
  const evidenceLines: Record<string,string> = {
    photo: '“처음 네가 붙잡은 건 사진이었어. 거기서부터 이야기가 시작됐지.”',
    clock: '“시계부터 확인했지. 시간을 맞추면 모든 게 설명될 거라고 생각했나?”',
    note: '“쪽지를 가장 먼저 읽었어. 누군가 남긴 지시를 믿는 편이구나.”',
    mirror: '“처음부터 거울을 봤지. 네 모습이 낯설다는 걸 이미 알고 있었던 거야.”',
    'boarded-window': '“창문부터 살폈어. 나갈 곳을 찾는 게 먼저였던 거지.”',
    'drawer-paper': '“서랍 속 메모를 먼저 찾았어. 숨겨진 기록을 의심했구나.”',
    'archive-recorder': '“녹음기를 먼저 켰지. 누가 이 모든 걸 기록하는지 궁금했겠지.”',
    'archive-files': '“기록철부터 펼쳤어. 처음부터 답이 어딘가에 적혀 있다고 생각했나 봐.”'
  };
  const evidenceLine = firstEvidence
    ? evidenceLines[firstEvidence]
    : '“아무것도 살피지 않고 여기까지 왔군. 그래도 네가 지나온 시간은 기록돼 있어.”';
  const attentionLine = state.inspected.includes('desk-drawer')
    ? '“서랍 안쪽까지 확인했더라. 남들이 지나치는 작은 흔적도 놓치지 않았어.”'
    : '“책상 서랍은 끝내 열지 않았지. 급하게 답을 찾느라 바로 옆의 흔적은 지나쳤어.”';
  const clueCount = ['photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files']
    .filter(id => state.inspected.includes(id)).length;
  const recordLine = clueCount >= 8
    ? '“여덟 가지 흔적을 전부 모았어. 이제 모른 척할 수는 없겠지.”'
    : clueCount >= 4
      ? `“네가 찾은 흔적은 ${clueCount}개야. 아직 설명되지 않은 부분이 남아 있어.”`
      : `“네가 찾은 흔적은 ${clueCount}개야. 아직 기록을 충분히 살펴보지 않았어.”`;
  const finalLine = trust > doubt
    ? '“네가 내 쪽으로 한 걸음 다가온 건 알아. 하지만 마지막 한 걸음은 내가 대신 걸을 수 없어.”'
    : doubt > trust
      ? '“끝까지 거리를 두는구나. 그 판단이 틀렸다고 말하진 않겠어. 다만 기록은 네 의심까지 남겼지.”'
      : clueCount >= 8
        ? '“모든 기록을 읽었는데도 아직 결론을 내리지 못했구나. 어쩌면 그게 가장 솔직한 대답일지도 몰라.”'
        : '“아직 빈칸이 남아 있어. 네가 무엇을 믿을지는 그 빈칸을 보고 정해.”';
  return { choiceLine, openingLine, evidenceLine, attentionLine, lastChoiceLine, recordLine, finalLine, pose };
}


export type NpcMaintenanceMemory = {
  line: string;
  discovered: 'none' | 'log' | 'breaker' | 'both';
};

export type MaintenanceDeduction = { title: string; line: string; confronted: boolean };

/** Turns the two optional maintenance records into a notebook deduction, without counting it as a core clue. */
export function getMaintenanceDeduction(inspected: readonly string[], dialogueHistory: readonly string[] = []): MaintenanceDeduction | null {
  if (!inspected.includes('maintenance-log') || !inspected.includes('maintenance-breaker')) return null;
  const confronted = dialogueHistory.includes('2:confront-maintenance');
  return {
    title: '전원 기록의 모순',
    confronted,
    line: confronted
      ? '작업 일지의 정전 기록과 전원이 살아 있던 차단기 표시가 서로 맞지 않는다. 조명은 고장 난 것이 아니라 누군가 의도적으로 조작한 것이었다. 녹음기가 선택을 기록했고 기록철이 관찰자와 관찰 대상이 같다고 말한다. 조명을 조작한 시선도 방 안의 나와 분리된 존재가 아닐 수 있다.'
      : '작업 일지에는 전원이 꺼졌다고 적혀 있지만, 차단기의 표시등은 계속 켜져 있었다. 실제 정전이 아니라 조명이 의도적으로 조작됐을 가능성이 있다. 마지막 대화에서 이 모순을 직접 확인할 수 있다.'
  };
}

export function getNpcMaintenanceConfrontation(inspected: readonly string[], trust: number, doubt: number): string {
  if (!inspected.includes('maintenance-log') || !inspected.includes('maintenance-breaker')) return '';
  if (trust > doubt) return '“네가 믿고 확인해 준 덕분에 말할 수 있겠어. 조명은 고장 난 게 아니야. 누군가 네 선택에 맞춰 스위치를 조작했어. 전원 표시등이 계속 켜져 있었던 게 증거야. 이 방은 단순히 고장 난 곳이 아니라, 네 반응을 기록하는 곳이었어.”';
  if (doubt > trust) return '“네 의심이 맞아. 차단기 표시등은 켜져 있었어. 정전이 아니라 누군가 조명을 의도적으로 조작한 거야. 녹음기와 기록철까지 연결하면, 너를 관찰한 시선이 누구였는지도 짐작할 수 있겠지.”';
  return '“그 모순은 실수가 아니야. 전원은 살아 있었고, 조명만 바뀌었어. 누군가 네 선택을 지켜보며 조명을 조작한 거지. 녹음기와 기록철을 함께 보면 그 시선의 정체에 가까워질 수 있어.”';
}

/** Connects the two maintenance records only when the player actually inspected them. */
export function getNpcMaintenanceMemory(inspected: readonly string[]): NpcMaintenanceMemory {
  const hasLog = inspected.includes('maintenance-log');
  const hasBreaker = inspected.includes('maintenance-breaker');
  if (hasLog && hasBreaker) {
    return {
      discovered: 'both',
      line: '“작업 일지에는 조명이 고장 난 적이 없다고 적혀 있어. 그런데 분전반의 메모는 전원이 꺼져 있었다고 하지. 두 기록은 같은 순간을 설명하는데, 서로 맞지 않아. 누군가 기록을 바꿨거나… 처음부터 서로 다른 상황을 적은 거겠지.”'
    };
  }
  if (hasLog) {
    return {
      discovered: 'log',
      line: '“작업 일지를 읽었구나. 조명은 고장 난 적이 없고, 누군가 지나갈 때만 꺼진다고 적혀 있었지. 그건 전기 문제가 아니라 누군가의 움직임을 감지한다는 뜻일 수도 있어.”'
    };
  }
  if (hasBreaker) {
    return {
      discovered: 'breaker',
      line: '“분전반을 확인했네. 스위치가 바뀌어도 전원 표시등은 켜져 있었지. 누군가 손댄 흔적은 있는데, 전원이 끊긴 흔적은 없어.”'
    };
  }
  return { discovered: 'none', line: '' };
}


export type FinalSceneProfile = {
  key: 'ordinary' | 'unresolved' | 'contradiction' | 'exposed';
  line: string;
  xOffset: number;
  zOffset: number;
  headYaw: number;
  bodyTilt: number;
};

/** Evidence and the player's confrontation determine how the visitor behaves after the final choice. */
export function getFinalSceneProfile(inspected: readonly string[], dialogueHistory: readonly string[]): FinalSceneProfile {
  const hasBothMaintenance = inspected.includes('maintenance-log') && inspected.includes('maintenance-breaker');
  const confronted = dialogueHistory.includes('2:confront-maintenance');
  const hasRecorder = inspected.includes('archive-recorder');
  const hasFiles = inspected.includes('archive-files');

  if (hasBothMaintenance && confronted && hasRecorder && hasFiles) {
    return {
      key: 'exposed',
      line: '문밖의 사람은 천천히 문 옆으로 물러나 길을 비켰다. 그가 서 있던 자리에도 방 안과 똑같은 조명이 켜졌다. 관찰자는 문밖에만 있었던 것이 아니었다.',
      xOffset: 1.05,
      zOffset: -1.6,
      headYaw: -0.22,
      bodyTilt: -0.05
    };
  }
  if (hasBothMaintenance && confronted) {
    return {
      key: 'contradiction',
      line: '문밖의 사람은 대답 대신 한 걸음 가까이 다가왔다. 모순은 밝혀졌지만, 녹음기와 기록철의 빈칸은 아직 남아 있다.',
      xOffset: -0.18,
      zOffset: 0.22,
      headYaw: 0.62,
      bodyTilt: 0.035
    };
  }
  if (hasBothMaintenance) {
    return {
      key: 'unresolved',
      line: '문밖의 사람은 문 옆에서 움직이지 않았다. 두 기록의 모순을 알아냈지만, 직접 묻지 않은 질문은 그대로 남았다.',
      xOffset: 0,
      zOffset: 0.15,
      headYaw: 0.38,
      bodyTilt: 0.015
    };
  }
  return {
    key: 'ordinary',
    line: '문밖의 사람은 아무 말 없이 복도 끝을 바라봤다.',
    xOffset: 0,
    zOffset: 0,
    headYaw: 0.08,
    bodyTilt: 0
  };
}

export type EndingChoice = 'truth-final' | 'trust' | 'stay';
export type EndingEvaluation = {
  ending: Exclude<StoryEnding, null>;
  clueCount: number;
  choiceCount: number;
  trustCount: number;
  doubtCount: number;
  reason: string;
};

/** Evaluates the whole run, not just the final button pressed. */
export function evaluateEnding(
  state: Pick<StoryState, 'choice' | 'inspected' | 'dailyChoices' | 'trust' | 'doubt' | 'truth'>,
  finalChoice: EndingChoice
): EndingEvaluation {
  const clueIds = ['photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files'];
  const clueCount = clueIds.filter(id => state.inspected.includes(id)).length;
  const trustCount = state.dailyChoices.filter(item => item.endsWith(':trust')).length;
  const doubtCount = state.dailyChoices.filter(item => item.endsWith(':doubt')).length;
  const choiceCount = state.dailyChoices.length;
  if (finalChoice === 'stay') {
    return { ending: 'stay', clueCount, choiceCount, trustCount, doubtCount, reason: '마지막에 반복을 선택했다.' };
  }
  const trust = state.trust;
  const doubt = state.doubt;
  const completeRecord = clueCount === clueIds.length && choiceCount >= 8;
  const compassionate = state.choice === 'help' && trust >= doubt;
  if (state.truth && completeRecord && compassionate) {
    return { ending: 'truth', clueCount, choiceCount, trustCount, doubtCount, reason: '기록을 완성했고, 상대에게 손을 내밀었다.' };
  }
  return {
    ending: 'escape',
    clueCount,
    choiceCount,
    trustCount,
    doubtCount,
    reason: !completeRecord ? '기록의 빈칸이 남아 있다.' : !compassionate ? '마지막까지 서로를 믿지 못했다.' : '진실을 선택하지 않았다.'
  };
}

export function getEndingPresentation(ending: Exclude<StoryEnding, null>) {
  if (ending === 'truth') return {
    title: '진실 엔딩',
    subtitle: '기록의 끝',
    description: '열흘 동안 모은 기록이 하나로 이어졌다. 문밖의 사람은 당신이 외면했던 또 다른 선택이었다. 복도에 처음으로 아침빛이 들어온다.',
    creditLine: '기록은 끝났지만, 선택의 의미는 남는다.'
  };
  if (ending === 'stay') return {
    title: '반복 엔딩',
    subtitle: '다시 첫날',
    description: '당신은 문을 닫았다. 복도 끝의 시계가 다시 움직이고, 침대 위에는 새로운 날짜가 적힌 종이가 놓였다. 방은 다시 조용해졌다.',
    creditLine: '어떤 선택은 다음 시작이 된다.'
  };
  return {
    title: '탈출 엔딩',
    subtitle: '문 너머',
    description: '당신은 문을 통과했다. 뒤에서 누군가 부르는 듯했지만, 이번에는 돌아보지 않았다. 바깥 공기는 낯설 만큼 차갑다.',
    creditLine: '밖으로 나왔지만, 모든 질문에 답한 것은 아니다.'
  };
}



const coreClueNames: Record<string, string> = {
  photo: '사진', clock: '시계', note: '쪽지', mirror: '거울',
  'boarded-window': '막힌 창문', 'drawer-paper': '서랍 속 메모',
  'archive-recorder': '녹음기', 'archive-files': '기록철'
};

/** Compares the first core clue inspected this run with the previous run's recorded habit. */
export function getNpcHabitChangeLine(previousFirst: string | undefined, currentFirst: string): string {
  const previousName = previousFirst ? coreClueNames[previousFirst] : undefined;
  const currentName = coreClueNames[currentFirst];
  if (!previousName || !currentName) return '';
  if (previousFirst === currentFirst) {
    return `\n\n문밖의 사람 · 익숙한 행동\n“이번에도 ${currentName}부터 확인했네. 지난번과 같은 순서야.”`;
  }
  return `\n\n문밖의 사람 · 달라진 행동\n“지난번에는 ${previousName}부터 살폈지. 그런데 이번에는 ${currentName}이 먼저였어. 일부러 순서를 바꾼 건가?”`;
}

export type NpcBehavior = {
  avoidGaze: boolean;
  evidenceCaution: boolean;
  gazeYawOffset: number;
  distanceOffset: number;
};

/** The visitor reacts to sustained attention and to the player's recorded discoveries. */
export function getNpcBehavior(gazeDurationMs: number, hasArchiveEvidence: boolean): NpcBehavior {
  const avoidGaze = Number.isFinite(gazeDurationMs) && gazeDurationMs >= 2200;
  return {
    avoidGaze,
    evidenceCaution: hasArchiveEvidence,
    gazeYawOffset: avoidGaze ? 0.52 : 0,
    distanceOffset: hasArchiveEvidence ? 0.16 : 0
  };
}

/** Keeps the visitor's gaze for a brief beat after the player looks away. */
export function shouldMaintainNpcGaze(isWatching: boolean, elapsedSinceLookAwayMs: number, holdDurationMs = 1050): boolean {
  if (isWatching) return true;
  return Number.isFinite(elapsedSinceLookAwayMs) && elapsedSinceLookAwayMs >= 0 && elapsedSinceLookAwayMs < holdDurationMs;
}

export type NpcProximityBehavior = { retreating: boolean; retreatDistance: number };

/** Uses hysteresis so the visitor does not jitter at the approach boundary. */
export function getNpcProximityBehavior(distance: number, wasRetreating: boolean): NpcProximityBehavior {
  const safeDistance = Number.isFinite(distance) ? Math.max(0, distance) : Number.POSITIVE_INFINITY;
  const retreating = safeDistance < (wasRetreating ? 4.1 : 3.2);
  return { retreating, retreatDistance: retreating ? 0.78 : 0 };
}


export type NpcTrackingPose = { bodyYaw: number; torsoYaw: number; headYaw: number; influence: number };

/** Turns the visitor toward a nearby player, with a restrained range and smooth falloff. */
export function getNpcTrackingPose(dx: number, dz: number, distance: number): NpcTrackingPose {
  if (![dx, dz, distance].every(Number.isFinite) || distance >= 9 || distance < 0.001) {
    return { bodyYaw: 0, torsoYaw: 0, headYaw: 0.08, influence: 0 };
  }
  const influence = Math.max(0, Math.min(1, (9 - distance) / 5.5));
  const angle = Math.max(-0.82, Math.min(0.82, Math.atan2(dx, dz)));
  const bodyYaw = angle * influence;
  return {
    bodyYaw,
    torsoYaw: angle * 0.09 * influence,
    headYaw: 0.08 + (angle - bodyYaw) * 0.35 * influence,
    influence
  };
}


export type NpcRememberedTrackingPose = {
  bodyYaw: number;
  torsoYaw: number;
  headYaw: number;
  memoryYaw: number;
  remembering: boolean;
};

/** Holds the last visible bearing briefly when the player moves behind the visitor. */
export function getNpcRememberedTrackingPose(
  dx: number,
  dz: number,
  distance: number,
  currentBodyYaw: number,
  lastKnownWorldYaw: number,
  elapsedSinceSeenMs: number,
  holdDurationMs = 1450
): NpcRememberedTrackingPose {
  const values = [dx, dz, distance, currentBodyYaw, lastKnownWorldYaw, elapsedSinceSeenMs];
  if (!values.every(Number.isFinite) || distance < 0.001) {
    return { bodyYaw: 0, torsoYaw: 0, headYaw: 0.08, memoryYaw: lastKnownWorldYaw, remembering: false };
  }

  const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
  const playerYaw = Math.atan2(dx, dz);
  const relativeYaw = wrap(playerYaw - currentBodyYaw);
  const inFront = distance < 9 && Math.abs(relativeYaw) <= 1.15;
  const remembering = !inFront && distance < 9 && elapsedSinceSeenMs >= 0 && elapsedSinceSeenMs < holdDurationMs;
  const targetYaw = inFront ? playerYaw : remembering ? lastKnownWorldYaw : 0;
  const memoryYaw = inFront ? playerYaw : lastKnownWorldYaw;
  const influence = inFront || remembering
    ? Math.max(0, Math.min(1, (9 - distance) / 5.5))
    : 1;
  const delta = wrap(targetYaw - currentBodyYaw);
  const limitedDelta = Math.max(-0.82, Math.min(0.82, delta));
  const bodyYaw = currentBodyYaw + limitedDelta * influence;
  const torsoYaw = limitedDelta * 0.09 * influence;
  const headYaw = 0.08 + (delta - limitedDelta) * 0.35 * influence;

  return { bodyYaw, torsoYaw, headYaw, memoryYaw, remembering };
}


export type NpcActionReaction = {
  bodyTilt: number;
  armTilt: number;
  headTilt: number;
  distanceOffset: number;
};

/** Gives restrained physical feedback to the player's recent movement and investigation. */
export function getNpcActionReaction(
  sprinting: boolean,
  stoppedRecently: boolean,
  inspectingRecently: boolean,
  repeatedInspections: number
): NpcActionReaction {
  const repeats = Number.isFinite(repeatedInspections) ? Math.max(0, Math.min(5, repeatedInspections)) : 0;
  if (sprinting) {
    return { bodyTilt: 0.065, armTilt: -0.11, headTilt: -0.075, distanceOffset: 0.2 };
  }
  if (inspectingRecently) {
    const attention = Math.min(1, repeats / 3);
    return {
      bodyTilt: 0.018 + attention * 0.018,
      armTilt: -0.035 - attention * 0.025,
      headTilt: -0.035 - attention * 0.035,
      distanceOffset: attention * 0.12
    };
  }
  if (stoppedRecently) {
    return { bodyTilt: -0.025, armTilt: 0.025, headTilt: 0.045, distanceOffset: 0 };
  }
  return { bodyTilt: 0, armTilt: 0, headTilt: 0, distanceOffset: 0 };
}


export type NpcActionMemory = { actionLine: string };

/** Turns observed player habits into a short, contextual line in the final conversation. */
export function getNpcActionMemory(sprintCount: number, stopCount: number, inspectionCount: number, repeatedInspectionCount = 0): NpcActionMemory {
  const sprints = Number.isFinite(sprintCount) ? Math.max(0, Math.floor(sprintCount)) : 0;
  const stops = Number.isFinite(stopCount) ? Math.max(0, Math.floor(stopCount)) : 0;
  const inspections = Number.isFinite(inspectionCount) ? Math.max(0, Math.floor(inspectionCount)) : 0;
  const repeated = Number.isFinite(repeatedInspectionCount) ? Math.max(0, Math.floor(repeatedInspectionCount)) : 0;
  if (repeated >= 3) return { actionLine: '“같은 물건을 몇 번이고 다시 확인했지. 처음 본 것과 달라진 점까지 놓치고 싶었던 거야.”' };
  if (inspections >= 8) return { actionLine: '“방 안의 흔적을 빠짐없이 살폈어. 어느 하나도 그냥 지나치지 않았지.”' };
  if (sprints >= 3) return { actionLine: '“복도를 서둘러 지나갈 때가 많았어. 무언가에게 쫓긴다고 느꼈던 걸까, 아니면 나를 피하고 싶었던 걸까?”' };
  if (stops >= 3) return { actionLine: '“걷다가 갑자기 멈추곤 했지. 뒤에서 들리는 소리를 기다리는 것처럼.”' };
  if (inspections >= 3) return { actionLine: '“방 안의 물건을 하나씩 꼼꼼히 살폈어. 작은 차이도 그냥 넘기지 않았지.”' };
  if (sprints > 0) return { actionLine: '“가끔은 달려서 복도를 지나갔지. 서두를 이유가 있었던 거야?”' };
  if (stops > 0) return { actionLine: '“몇 번이나 걸음을 멈췄어. 그때마다 무언가를 듣고 있었던 거겠지.”' };
  return { actionLine: '“천천히 주변을 살피며 움직였어. 서두르기보다 이 방을 이해하려고 했지.”' };
}


export type NpcDialogueBranch = {
  branch: 'compassionate' | 'guarded' | 'investigator' | 'uncertain';
  line: string;
  optionLabels: string[];
};

/** Personalizes the visitor's final dialogue and prompts from the player's earlier choices. */
export function getNpcDialogueBranch(
  state: Pick<StoryState, 'choice' | 'dailyChoices' | 'trust' | 'doubt' | 'inspected'>,
  step: number
): NpcDialogueBranch {
  const trustChoices = state.dailyChoices.filter(item => item.endsWith(':trust')).length;
  const doubtChoices = state.dailyChoices.filter(item => item.endsWith(':doubt')).length;
  const clueIds = ['photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files'];
  const clueCount = clueIds.filter(id => state.inspected.includes(id)).length;
  const trust = Math.max(state.trust, trustChoices);
  const doubt = Math.max(state.doubt, doubtChoices);
  const branch = clueCount >= 6 ? 'investigator'
    : state.choice === 'help' && trust > doubt ? 'compassionate'
      : state.choice === 'leave' || doubt > trust ? 'guarded'
        : 'uncertain';
  if (branch === 'investigator') {
    return {
      branch,
      line: step === 0
        ? '“이번에는 감으로 답하지 않았어. 기록을 모아 직접 확인하려 했지.”'
        : step === 1
          ? '“증거를 충분히 모았으니, 이제 내 말보다 기록을 먼저 믿겠지.”'
          : '“네가 모은 기록은 네 손에 있어. 마지막 판단도 네가 내려.”',
      optionLabels: step === 1
        ? ['기록의 서로 다른 부분을 대조하겠어.', '아직 설명되지 않은 부분이 있어.', '네가 알고 있는 마지막 사실을 말해.']
        : ['모든 기록을 확인하고 문을 통과한다.', '기록을 함께 읽고 나가자.', '판단을 미루고 이곳에 남는다.']
    };
  }
  if (branch === 'compassionate') {
    return {
      branch,
      line: step === 0
        ? '“처음부터 나를 혼자 두지 않으려 했지. 그 마음이 지금도 같은지 알고 싶어.”'
        : step === 1
          ? '“네가 내 말을 들어 준 건 기억해. 이번에는 나도 숨기지 않고 말할게.”'
          : '“서로를 믿는다고 해서 모든 일이 사라지진 않아. 그래도 함께 결정할 수는 있어.”',
      optionLabels: step === 1
        ? ['네가 숨긴 일을 나에게도 알려 줘.', '잠시 이곳의 일을 잊고 싶어.', '혼자 두지 않을게. 함께 나가자.']
        : ['기록을 확인하고 진실을 마주한다.', '네 손을 잡고 함께 나간다.', '여기서 잠시 더 이야기한다.']
    };
  }
  if (branch === 'guarded') {
    return {
      branch,
      line: step === 0
        ? '“처음부터 나를 믿지 않았지. 그 선택을 탓하진 않아. 다만 네가 무엇을 두려워하는지는 알고 싶어.”'
        : step === 1
          ? '“네가 거리를 둔 이유를 알 것 같아. 이제는 말보다 확인할 수 있는 것을 보여 줄게.”'
          : '“끝까지 의심해도 괜찮아. 마지막 선택은 네가 책임지면 돼.”',
      optionLabels: step === 1
        ? ['증거를 보여 줘. 직접 판단하겠어.', '더는 듣지 않겠어.', '네 말을 한 번만 더 들어 보겠어.']
        : ['남은 기록을 확인하고 나간다.', '확인할 수 있는 사실부터 함께 살핀다.', '문을 닫고 이곳에 남는다.']
    };
  }
  return {
    branch,
    line: step === 0
      ? '“네 선택은 한쪽으로 기울지 않았어. 그래서 마지막 대답이 더 궁금해.”'
      : step === 1
        ? '“아직 네가 무엇을 믿는지 모르겠어. 이번에는 네가 먼저 정해 줘.”'
        : '“정답을 고를 필요는 없어. 다만 네가 무엇을 선택했는지는 남게 될 거야.”',
    optionLabels: step === 1
      ? ['기록을 더 확인하겠어.', '이야기를 여기서 끝내고 싶어.', '네 입장에서 설명해 줘.']
      : ['기록을 완성하고 문을 통과한다.', '그 사람과 함께 나간다.', '문을 닫고 이곳에 남는다.']
  };
}


export type NpcConversationMemory = {
  line: string;
  patternLine: string;
};

/** Responds to the player's previous dialogue choice, including repeated patterns. */
export function getNpcConversationMemory(history: readonly string[], step: number): NpcConversationMemory {
  const safeHistory = history.filter(item => /^(0|1|2):(truth|trust|doubt|truth-final|stay|claim-files|claim-first-photo|confront-maintenance)$/.test(item));
  const previousStep = step - 1;
  const previousChoice = [...safeHistory].reverse().find(item => item.startsWith(`${previousStep}:`))?.split(':')[1];
  const firstChoice = safeHistory.find(item => item.startsWith('0:'))?.split(':')[1];
  const secondChoice = safeHistory.find(item => item.startsWith('1:'))?.split(':')[1];

  if (step === 1) {
    const lines: Record<string, string> = {
      truth: '“내가 누구인지부터 물었지. 이름보다 네가 확인할 수 있는 사실부터 말해 볼게.”',
      trust: '“믿어도 되냐고 물었어. 그 질문을 피하지 않을게. 다만 믿으라고 강요하진 않겠어.”',
      doubt: '“거울 속의 나냐고 물었지. 그렇게 생각한 이유를 먼저 듣고 싶어.”'
    };
    return { line: lines[previousChoice ?? ''] ?? '“아까 네가 고른 질문을 기억해. 그 질문부터 이어서 답할게.”', patternLine: '' };
  }

  if (step === 2) {
    const lines: Record<string, string> = {
      truth: '“기록을 직접 확인하겠다고 했지. 마지막으로 남은 사실도 숨기지 않을게.”',
      trust: '“내가 이 반복에서 나가고 싶은지 물었지. 나 역시 끝을 원하지만, 네 선택을 대신할 순 없어.”',
      doubt: '“잊고 싶다고 했어. 하지만 잊는 것과 끝내는 건 같은 일이 아니야.”'
    };
    const repeated = firstChoice && secondChoice && firstChoice === secondChoice;
    const patternLine = repeated
      ? firstChoice === 'truth'
        ? '“두 번 모두 사실을 확인하는 쪽을 골랐네. 말보다 기록을 믿는다는 뜻으로 받아들일게.”'
        : firstChoice === 'trust'
          ? '“두 번 모두 내게 답을 구했어. 이번에는 네가 스스로 답을 정해도 돼.”'
          : '“두 번 모두 한 걸음 물러섰지. 그 거리를 존중하지만, 이제 마지막 선택이 남았어.”'
      : '';
    return { line: lines[previousChoice ?? ''] ?? '“앞선 대답을 기억하고 있어. 그 말에서 이어서 마지막 이야기를 할게.”', patternLine };
  }

  return { line: '', patternLine: '' };
}


export type NpcConsistencyMemory = {
  line: string;
  pattern: 'consistent' | 'changed' | 'conflicted' | 'none';
};

/** Compares the player's daily trust/doubt pattern with their final-conversation choices. */
export function getNpcConsistencyMemory(
  dailyChoices: readonly string[],
  dialogueHistory: readonly string[],
  step: number
): NpcConsistencyMemory {
  const dailyTrust = dailyChoices.filter(item => item.endsWith(':trust')).length;
  const dailyDoubt = dailyChoices.filter(item => item.endsWith(':doubt')).length;
  const dailyPattern = dailyTrust >= 2 && dailyTrust > dailyDoubt
    ? 'trust'
    : dailyDoubt >= 2 && dailyDoubt > dailyTrust
      ? 'doubt'
      : null;
  const choices = dialogueHistory
    .filter(item => /^(0|1):(trust|doubt)$/.test(item))
    .map(item => item.split(':')[1] as 'trust' | 'doubt');
  const first = choices[0];
  const latest = choices[choices.length - 1];

  if (step < 1) return { line: '', pattern: 'none' };

  if (step >= 2 && first && latest && first !== latest) {
    return {
      line: first === 'trust'
        ? '“처음에는 내 말을 믿어 보겠다고 했어. 그런데 지금은 거리를 두려는구나. 생각이 바뀐 이유가 있겠지.”'
        : '“처음에는 나를 의심했지만, 지금은 내 말을 들어 보려는구나. 무엇이 달라졌는지 궁금해.”',
      pattern: 'changed'
    };
  }

  if (dailyPattern && latest && dailyPattern !== latest) {
    return {
      line: dailyPattern === 'trust'
        ? '“아침마다 내 쪽을 믿는 선택을 했는데, 지금은 의심하고 있어. 네가 마음을 바꾼 이유를 듣고 싶어.”'
        : '“아침마다 나를 의심하는 쪽을 골랐는데, 지금은 내 말을 믿어 보려는구나. 그 변화가 낯설어.”',
      pattern: 'conflicted'
    };
  }

  if (dailyPattern && latest && dailyPattern === latest) {
    return {
      line: dailyPattern === 'trust'
        ? '“아침마다 보여 준 태도와 지금 네 대답이 같아. 적어도 네 마음이 어디를 향하는지는 알겠어.”'
        : '“아침마다 나와 거리를 두었고, 지금도 쉽게 믿지 않는구나. 네 태도는 일관돼.”',
      pattern: 'consistent'
    };
  }

  return { line: '', pattern: 'none' };
}


export type NpcClaimMemory = {
  line: string;
  verdict: 'verified' | 'contradicted' | 'none';
};

/** Checks an explicit player claim against collected evidence, never guesses intent. */
export function getNpcClaimMemory(inspected: readonly string[], dialogueHistory: readonly string[], step: number): NpcClaimMemory {
  if (step !== 2 || !dialogueHistory.includes('1:claim-files')) {
    return { line: '', verdict: 'none' };
  }
  if (inspected.includes('archive-files')) {
    return {
      line: '“기록철을 확인했다는 말은 사실이야. 네가 직접 살펴본 흔적이 남아 있어. 이번에는 네 말을 믿을게.”',
      verdict: 'verified'
    };
  }
  return {
    line: '“기록철을 이미 확인했다고 했지. 하지만 네가 남긴 조사 기록에는 그 흔적이 없어. 일부러 속였다고 단정하진 않겠어. 기억이 섞였을 수도 있으니까.”',
    verdict: 'contradicted'
  };
}


export type NpcOrderMemory = {
  line: string;
  verdict: 'verified' | 'contradicted' | 'none';
};

/** Verifies the player's claim about the first inspected object using saved inspection order. */
export function getNpcOrderMemory(inspected: readonly string[], dialogueHistory: readonly string[], step: number): NpcOrderMemory {
  if (step !== 2 || !dialogueHistory.includes('1:claim-first-photo')) {
    return { line: '', verdict: 'none' };
  }
  if (inspected[0] === 'photo') {
    return {
      line: '“맞아. 네가 처음 살펴본 건 사진이었어. 그때부터 이 방의 기록을 따라가기 시작했지.”',
      verdict: 'verified'
    };
  }
  const firstLabels: Record<string, string> = {
    clock: '시계',
    note: '쪽지',
    mirror: '거울',
    'boarded-window': '못 박힌 창문',
    'drawer-paper': '서랍 속 메모',
    'archive-recorder': '녹음기',
    'archive-files': '기록철'
  };
  const actualFirst = inspected[0] ? firstLabels[inspected[0]] ?? '다른 물건' : '아직 조사한 물건이 없었어';
  return {
    line: `“사진을 먼저 봤다고 했지만, 기록에는 ${actualFirst}이(가) 먼저 남아 있어. 네 기억과 실제 순서가 다른 것 같아.”`,
    verdict: 'contradicted'
  };
}


export type NpcHabitMemory = {
  line: string;
  repeatedTarget: string | null;
  skippedTarget: string | null;
};

/** Summarizes repeated inspections and important objects left unexamined. */
export function getNpcHabitMemory(
  inspectionCounts: Readonly<Record<string, number>> = {},
  inspected: readonly string[] = []
): NpcHabitMemory {
  const labels: Record<string, { name: string; objectParticle: string; topicParticle: string }> = {
    photo: { name: '사진', objectParticle: '을', topicParticle: '은' },
    clock: { name: '시계', objectParticle: '를', topicParticle: '는' },
    note: { name: '쪽지', objectParticle: '를', topicParticle: '는' },
    mirror: { name: '거울', objectParticle: '을', topicParticle: '은' },
    'boarded-window': { name: '못 박힌 창문', objectParticle: '을', topicParticle: '은' },
    'drawer-paper': { name: '서랍 속 메모', objectParticle: '를', topicParticle: '는' },
    'archive-recorder': { name: '녹음기', objectParticle: '를', topicParticle: '는' },
    'archive-files': { name: '기록철', objectParticle: '을', topicParticle: '은' },
    'desk-drawer': { name: '책상 서랍', objectParticle: '을', topicParticle: '은' }
  };
  const clueOrder = ['photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files','desk-drawer'];
  const repeatedTarget = clueOrder
    .filter(id => Number.isFinite(inspectionCounts[id]) && inspectionCounts[id] >= 2)
    .sort((a,b) => inspectionCounts[b] - inspectionCounts[a])[0] ?? null;
  const totalInspections = Object.values(inspectionCounts)
    .reduce((sum,count) => sum + (Number.isFinite(count) ? Math.max(0,count) : 0), 0);
  const skippedTarget = totalInspections >= 4
    ? clueOrder.find(id => !inspected.includes(id)) ?? null
    : null;
  if (!repeatedTarget && !skippedTarget) return { line:'', repeatedTarget:null, skippedTarget:null };
  const repeatedLabel = repeatedTarget ? labels[repeatedTarget] : null;
  const skippedLabel = skippedTarget ? labels[skippedTarget] : null;
  const repeatedLine = repeatedLabel
    ? `“${repeatedLabel.name}${repeatedLabel.objectParticle} 여러 번 확인했지. 한 번 본 것으로는 마음이 놓이지 않았던 모양이야.”`
    : '';
  const skippedLine = skippedLabel
    ? `“반면 ${skippedLabel.name}${skippedLabel.topicParticle} 끝내 확인하지 않았어. 일부러 피한 건지, 다른 흔적에 집중하느라 지나친 건지는 모르겠어.”`
    : '';
  return {
    line: [repeatedLine, skippedLine].filter(Boolean).join(' '),
    repeatedTarget,
    skippedTarget
  };
}


export type NpcEmotionalPose = {
  expression: 'open' | 'guarded' | 'curious' | 'evasive' | 'neutral';
  bodyLean: number;
  armAngle: number;
  headTilt: number;
  headYaw: number;
  distance: number;
};

/** Converts the player's accumulated choices and inspection habits into restrained body language. */
export function getNpcEmotionalPose(
  trust: number,
  doubt: number,
  dailyChoices: readonly string[] = [],
  inspectionCounts: Readonly<Record<string, number>> = {},
  inspected: readonly string[] = []
): NpcEmotionalPose {
  const trustChoices = dailyChoices.filter(item => item.endsWith(':trust')).length;
  const doubtChoices = dailyChoices.filter(item => item.endsWith(':doubt')).length;
  const trustScore = Math.max(Number.isFinite(trust) ? trust : 0, trustChoices);
  const doubtScore = Math.max(Number.isFinite(doubt) ? doubt : 0, doubtChoices);
  const repeatedCount = Object.values(inspectionCounts)
    .reduce((sum,count) => sum + (Number.isFinite(count) ? Math.max(0,count - 1) : 0), 0);
  const totalInspections = Object.values(inspectionCounts)
    .reduce((sum,count) => sum + (Number.isFinite(count) ? Math.max(0,count) : 0), 0);
  const importantIds = ['photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files'];
  const skippedImportant = totalInspections >= 4 && importantIds.some(id => !inspected.includes(id));

  if (repeatedCount >= 2) {
    return { expression:'curious', bodyLean:-0.035, armAngle:0.035, headTilt:-0.15, headYaw:-0.09, distance:-0.06 };
  }
  if (skippedImportant) {
    return { expression:'evasive', bodyLean:0.045, armAngle:-0.045, headTilt:0.085, headYaw:0.18, distance:0.12 };
  }
  if (trustScore >= doubtScore + 2) {
    return { expression:'open', bodyLean:-0.025, armAngle:0.075, headTilt:0.025, headYaw:-0.06, distance:-0.08 };
  }
  if (doubtScore >= trustScore + 2) {
    return { expression:'guarded', bodyLean:0.035, armAngle:-0.065, headTilt:-0.075, headYaw:0.13, distance:0.10 };
  }
  return { expression:'neutral', bodyLean:0, armAngle:0, headTilt:0, headYaw:0, distance:0 };
}


export type NpcReplyMemory = {
  line: string;
  tone: 'open' | 'guarded' | 'measured' | 'none';
  length: 'short' | 'medium' | 'long';
};

/** Writes the visitor's next spoken reply from the player's immediately previous answer and run history. */
export function getNpcReplyMemory(
  dialogueHistory: readonly string[],
  trust: number,
  doubt: number,
  dailyChoices: readonly string[] = [],
  inspected: readonly string[] = [],
  step: number
): NpcReplyMemory {
  if (step <= 0) return { line: '', tone: 'none', length: 'short' };
  const previous = [...dialogueHistory].reverse().find(item => item.startsWith(`${step - 1}:`));
  if (!previous) return { line: '', tone: 'none', length: 'short' };
  const choice = previous.slice(previous.indexOf(':') + 1);
  const trustScore = Math.max(Number.isFinite(trust) ? trust : 0, dailyChoices.filter(item => item.endsWith(':trust')).length);
  const doubtScore = Math.max(Number.isFinite(doubt) ? doubt : 0, dailyChoices.filter(item => item.endsWith(':doubt')).length);
  const clues = ['photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files'];
  const clueCount = clues.filter(id => inspected.includes(id)).length;

  if (choice === 'claim-files') {
    return inspected.includes('archive-files')
      ? { line: '“기록철을 직접 확인했다는 말은 사실이야. 네가 본 내용을 숨기지 않고 함께 맞춰 보자.”', tone: 'open', length: 'medium' }
      : { line: '“그 기록철은 아직 네 조사 기록에 없어. 나를 설득하려고 사실을 바꾸지는 않아도 돼.”', tone: 'guarded', length: 'short' };
  }
  if (choice === 'claim-first-photo') {
    return inspected[0] === 'photo'
      ? { line: '“맞아. 사진이 처음이었지. 그 뒤에 네가 무엇을 발견했는지도 순서대로 기억하고 있어.”', tone: 'measured', length: 'medium' }
      : { line: `“처음 확인한 건 사진이 아니라 ${({ clock: "시계", note: "쪽지", mirror: "거울", "boarded-window": "창문", "drawer-paper": "서랍 속 메모", "archive-recorder": "녹음기", "archive-files": "기록철" } as Record<string, string>)[inspected[0]] ?? "다른 흔적"}였어. 기억은 달라질 수 있지만 기록은 그대로 남아.”`, tone: 'guarded', length: 'medium' };
  }
  if (choice === 'trust') {
    if (doubtScore >= trustScore + 2) {
      return { line: '“네가 지금 손을 내밀었다고 해서 지난 열흘이 사라지는 건 아니야. 그래도 그 선택을 가볍게 여기진 않을게.”', tone: 'measured', length: 'long' };
    }
    if (trustScore >= doubtScore + 2) {
      return { line: '“고마워. 네가 내 말을 들어 준 순간들을 기억해. 이번에는 나도 중요한 사실을 숨기지 않을게.”', tone: 'open', length: 'long' };
    }
    return { line: '“네가 함께 가겠다고 한 뜻은 알겠어. 다만 서로 믿는 일은 말 한마디로 끝나지 않겠지.”', tone: 'measured', length: 'medium' };
  }
  if (choice === 'doubt') {
    return trustScore >= doubtScore + 2
      ? { line: '“나를 의심하는 게 당연해. 네가 직접 확인한 기록을 기준으로 판단해.”', tone: 'measured', length: 'medium' }
      : { line: '“그래. 지금은 내 말을 믿지 않아도 돼. 네가 확인한 것만으로 결론을 내려.”', tone: 'guarded', length: 'short' };
  }
  if (choice === 'truth' || choice === 'truth-final') {
    if (clueCount >= 6) {
      return { line: `“네가 모은 흔적은 여덟 개 중 ${clueCount}개야. 서로 다른 기록이 같은 일을 가리키고 있어. 남은 빈칸까지 확인하면 내가 왜 여기 있는지 알게 될 거야.”`, tone: 'measured', length: 'long' };
    }
    return { line: '“답을 원한다는 건 알아. 하지만 아직 확인하지 않은 흔적이 있어. 내 설명만 듣기보다 네가 본 기록부터 연결해 봐.”', tone: 'measured', length: 'medium' };
  }
  return { line: '', tone: 'none', length: 'short' };
}

export type NpcRepetitionMemory = {
  line: string;
  repeatedChoice: string | null;
  repeatCount: number;
};

/** Replaces a repeated generic reply with a fresh, choice-aware response. */
export function getNpcRepetitionMemory(
  dialogueHistory: readonly string[],
  step: number,
  inspected: readonly string[] = []
): NpcRepetitionMemory {
  if (step < 2) return { line: '', repeatedChoice: null, repeatCount: 0 };
  const safeHistory = dialogueHistory
    .map(item => {
      const match = /^(\d+):(truth|trust|doubt|truth-final|stay|claim-files|claim-first-photo|confront-maintenance)$/.exec(item);
      return match ? { step: Number(match[1]), choice: match[2] } : null;
    })
    .filter((item): item is { step: number; choice: string } => item !== null && item.step < step);
  const previous = safeHistory.find(item => item.step === step - 1);
  if (!previous) return { line: '', repeatedChoice: null, repeatCount: 0 };
  const repeatCount = safeHistory.filter(item => item.choice === previous.choice).length;
  if (repeatCount < 2) return { line: '', repeatedChoice: null, repeatCount };
  const clueCount = ['photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files']
    .filter(id => inspected.includes(id)).length;
  const lines: Record<string, string> = {
    trust: '“아까도 내 말을 믿어도 되는지 물었고, 이번에도 내 쪽으로 한 걸음 다가왔어. 같은 말을 되풀이하지 않을게. 이번에는 네가 확인한 기록에 맞춰 대답하겠어.”',
    doubt: '“앞서도 나를 의심했고, 지금도 거리를 두는구나. 같은 변명을 늘어놓지는 않겠어. 네가 직접 확인한 사실만으로 판단해.”',
    truth: '“두 번이나 기록을 확인하겠다고 했지. 같은 설명을 반복하지 않을게. 지금 네 손에 남은 흔적은 ' + clueCount + '개야. 그 기록부터 하나씩 연결해 보자.”',
    'truth-final': '“마지막에도 기록을 완성하겠다고 했어. 같은 말을 더 보태기보다, 네가 모은 ' + clueCount + '개의 흔적이 가리키는 결론을 존중할게.”'
  };
  return {
    line: lines[previous.choice] ?? '“같은 질문을 다시 꺼냈다는 건 아직 답이 충분하지 않았다는 뜻이겠지. 이번에는 앞선 대답과 다른 사실부터 이야기할게.”',
    repeatedChoice: previous.choice,
    repeatCount
  };
}

export type NpcPreviousRunRecord = {
  ending: 'truth' | 'escape' | 'stay';
  clues: number;
  trust: number;
  doubt: number;
  choice: 'help' | 'leave' | null;
  firstInspected?: string;
  mostInspected?: string;
  uninspectedOptional?: string[];
};

export function getNpcPreviousRunMemory(
  history: readonly NpcPreviousRunRecord[],
  completedRuns: number,
  step: number,
  inspected: readonly string[],
  trust: number,
  doubt: number
): { line: string; previousEnding: string | null } {
  if (completedRuns < 1 || history.length === 0 || step < 0 || step > 2) {
    return { line: '', previousEnding: null };
  }
  const previous = history[history.length - 1];
  if (!previous || !['truth','escape','stay'].includes(previous.ending)) {
    return { line: '', previousEnding: null };
  }
  const endingNames = { truth: '진실 엔딩', escape: '탈출 엔딩', stay: '반복 엔딩' } as const;
  const endingLine = previous.ending === 'truth'
    ? '“지난번에는 끝까지 기록을 모아 진실에 도달했지. 네가 그때 남긴 선택을 나는 기억하고 있어.”'
    : previous.ending === 'escape'
      ? '“지난번에는 모든 답을 얻지 못한 채 문을 통과했어. 이번에도 같은 결정을 내릴지는 지켜보겠어.”'
      : '“지난번에는 이곳에 남기로 했지. 그런데도 다시 돌아왔네. 이번에는 무엇이 달라졌을까?”';
  if (step === 0) {
    const clueNames: Record<string, string> = {
      photo: '사진', clock: '시계', note: '쪽지', mirror: '거울',
      'boarded-window': '막힌 창문', 'drawer-paper': '서랍 속 메모',
      'archive-recorder': '녹음기', 'archive-files': '기록철'
    };
    const firstObjectLine = previous.firstInspected && clueNames[previous.firstInspected]
      ? `처음 확인한 건 ${clueNames[previous.firstInspected]}였지.`
      : '';
    const mostObjectLine = previous.mostInspected && clueNames[previous.mostInspected]
      ? `가장 여러 번 살펴본 건 ${clueNames[previous.mostInspected]}였어.`
      : '';
    const optionalNames: Record<string, string> = {
      'maintenance-log': '작업 일지', 'maintenance-breaker': '분전반'
    };
    const omittedOptional = (previous.uninspectedOptional ?? [])
      .filter(id => optionalNames[id])
      .map(id => optionalNames[id]);
    const omittedOptionalLine = omittedOptional.length === 2
      ? '작업 일지와 분전반은 끝내 확인하지 않았지.'
      : omittedOptional.length === 1
        ? `${omittedOptional[0]}은(는) 끝내 확인하지 않았어.`
        : '';
    const priorApproach = previous.choice === 'help'
      ? '지난번에는 문 앞의 사람에게 먼저 손을 내밀었지.'
      : previous.choice === 'leave'
        ? '지난번에는 문 앞의 사람에게서 물러섰지.'
        : '지난번에는 네가 어떤 태도를 보였는지도 기억하고 있어.';
    return {
      line: endingLine + ' “그리고 핵심 흔적은 ' + previous.clues + '개를 찾았어. ' + priorApproach + ' ' + firstObjectLine + ' ' + mostObjectLine + ' ' + omittedOptionalLine + ' 이번에는 첫날부터 달라질 수 있을까?”',
      previousEnding: previous.ending
    };
  }
  const clueIds = ['photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files'];
  const currentClues = clueIds.filter(id => inspected.includes(id)).length;
  if (step === 1) {
    const progress = currentClues > previous.clues
      ? '이번에는 지난번보다 더 많은 흔적을 찾아냈어.'
      : currentClues < previous.clues
        ? '이번에는 지난번보다 아직 확인하지 못한 흔적이 많아.'
        : '지금까지 찾은 흔적의 수가 지난번과 같아.';
    return { line: '“' + progress + ' 지난번에는 ' + previous.clues + '개였고, 지금은 ' + currentClues + '개야.”', previousEnding: previous.ending };
  }
  const previousBalance = previous.trust - previous.doubt;
  const currentBalance = trust - doubt;
  const direction = currentBalance > previousBalance + 1
    ? '지난번보다 내 말을 조금 더 믿는 쪽으로 기울었구나.'
    : currentBalance < previousBalance - 1
      ? '지난번보다 나를 더 의심하고 있네.'
      : '지난번과 비교해 네 태도는 크게 달라지지 않았어.';
  return { line: '“' + direction + ' 지난번의 결말이 이번에도 반복될지는 네 선택에 달렸어.”', previousEnding: previous.ending };
}

export type NpcResponseChoice = 'trust' | 'truth' | 'doubt' | 'truth-final' | 'stay' | 'claim-files' | 'claim-first-photo' | 'confront-maintenance';
export type NpcResponseTiming = {
  delayMs: number;
  beatLine: string;
  headYawOffset: number;
  headTilt: number;
  bodyLean: number;
};

/** Adds a short, choice-sensitive pause before the visitor answers. */
export function getNpcResponseTiming(
  choice: NpcResponseChoice,
  trust: number,
  doubt: number,
  dailyChoices: readonly string[] = [],
  inspected: readonly string[] = []
): NpcResponseTiming {
  const trustScore = Math.max(Number.isFinite(trust) ? trust : 0, dailyChoices.filter(item => item.endsWith(':trust')).length);
  const doubtScore = Math.max(Number.isFinite(doubt) ? doubt : 0, dailyChoices.filter(item => item.endsWith(':doubt')).length);

  if (choice === 'confront-maintenance') {
    return { delayMs: 1050, beatLine: '그 사람의 시선이 잠깐 흔들렸다. 두 기록을 떠올리는 듯 말없이 고개를 숙였다.', headYawOffset: 0.38, headTilt: -0.16, bodyLean: -0.045 };
  }
  if (choice === 'claim-files' && !inspected.includes('archive-files')) {
    return { delayMs: 1250, beatLine: '그 사람은 대답하기 전, 기록철이 놓였던 자리를 잠시 바라봤다.', headYawOffset: 0.34, headTilt: -0.08, bodyLean: -0.025 };
  }
  if (choice === 'claim-first-photo' && inspected[0] !== 'photo') {
    return { delayMs: 980, beatLine: '그 사람의 시선이 잠깐 바닥으로 향했다.', headYawOffset: 0.28, headTilt: 0.12, bodyLean: -0.02 };
  }
  if (choice === 'stay') {
    return { delayMs: 1050, beatLine: '그 사람은 바로 대답하지 않았다. 복도에서 희미한 소리만 들렸다.', headYawOffset: 0.2, headTilt: -0.06, bodyLean: 0.035 };
  }
  if ((choice === 'trust' && doubtScore >= trustScore + 2) || (choice === 'doubt' && trustScore >= doubtScore + 2)) {
    return { delayMs: 900, beatLine: '그 사람은 네 대답을 듣고도 잠시 말을 잇지 못했다.', headYawOffset: 0.3, headTilt: 0.1, bodyLean: 0.025 };
  }
  if (choice === 'truth' || choice === 'truth-final') {
    return { delayMs: 720, beatLine: '그 사람은 잠시 생각을 정리한 뒤 입을 열었다.', headYawOffset: 0.06, headTilt: -0.04, bodyLean: 0 };
  }
  if (choice === 'trust' && trustScore >= doubtScore + 2) {
    return { delayMs: 360, beatLine: '그 사람은 망설임 없이 고개를 끄덕였다.', headYawOffset: -0.12, headTilt: -0.1, bodyLean: -0.035 };
  }
  return { delayMs: 540, beatLine: '짧은 침묵이 흐른 뒤, 그 사람이 대답했다.', headYawOffset: 0.02, headTilt: 0.02, bodyLean: 0 };
}
