export type DailyMission = { title: string; story: string; required: string[]; choiceA: string; choiceB: string };
export const DAILY_MISSIONS: DailyMission[] = [
 { title:'사진 속의 두 번째 사람', story:'사진 속 인물은 분명 한 명이 아니었다. 오늘은 사진과 시계를 다시 살펴봐야 한다.', required:['photo','clock'], choiceA:'사진을 믿는다', choiceB:'시계를 믿는다' },
 { title:'거울의 지연', story:'어젯밤 이후 거울 속 움직임이 더 늦어졌다. 쪽지와 거울을 확인하자.', required:['note','mirror'], choiceA:'거울에 말을 건다', choiceB:'거울을 덮어 둔다' },
 { title:'창문 밖의 소리', story:'창문 바깥에서 세 번 두드리는 소리가 났다. 창문과 서랍, 녹음기를 확인하자.', required:['boarded-window','desk-drawer','archive-recorder'], choiceA:'창문을 살핀다', choiceB:'서랍부터 연다' },
 { title:'돌아온 메모', story:'서랍 속 메모가 어제와 다른 문장을 보여 준다. 메모와 사진을 다시 조사하자.', required:['drawer-paper','photo'], choiceA:'문장을 기록한다', choiceB:'종이를 숨긴다' },
 { title:'멈춘 시각', story:'시계 초침 소리가 방 안이 아닌 복도에서 들린다. 시계와 쪽지를 확인하자.', required:['clock','note'], choiceA:'시간을 적는다', choiceB:'시계를 멈춰 세운다' },
 { title:'누군가의 흔적', story:'거울에는 당신 뒤에 서 있는 형체가 비친다. 거울과 기록철을 다시 살피자.', required:['mirror','archive-files'], choiceA:'형체를 바라본다', choiceB:'시선을 피한다' },
 { title:'서랍의 기록', story:'서랍 안쪽에서 종이를 긁는 소리가 난다. 서랍과 메모를 확인하자.', required:['desk-drawer','drawer-paper'], choiceA:'서랍을 끝까지 연다', choiceB:'서랍을 닫아 둔다' },
 { title:'사진의 뒷면', story:'사진의 뒷면에 없던 글씨가 생겼다. 사진과 녹음기를 확인하자.', required:['photo','archive-recorder'], choiceA:'사진을 찢지 않고 보관한다', choiceB:'사진을 뒤집어 둔다' },
 { title:'문 앞의 발자국', story:'복도에 젖은 발자국이 생겼다. 시계와 메모를 확인해 마지막 밤을 준비하자.', required:['clock','drawer-paper'], choiceA:'발자국을 따라간다', choiceB:'방 안에 남는다' },
 { title:'마지막 기록', story:'더는 아침이 반복되지 않을 것 같다. 여덟 가지 핵심 흔적을 모두 다시 확인하고 문에 남은 암호를 완성하자.', required:['photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files'], choiceA:'모든 기록을 인정한다', choiceB:'마지막 기록을 감춘다' }
];
export function getDailyMission(day:number):DailyMission { return DAILY_MISSIONS[Math.max(0,Math.min(9,day-1))]; }
export function getMissionProgress(day:number, dayInspected:string[]) {
 const required=getDailyMission(day).required;
 const complete=required.filter(id=>dayInspected.includes(id));
 return { required:required.length, complete:complete.length, missing:required.filter(id=>!dayInspected.includes(id)), done:complete.length===required.length };
}
export function canSleep(day:number, dayInspected:string[]):boolean {
 return day < 10 && getMissionProgress(day,dayInspected).done;
}
export function canOpenFinalDoor(day:number, dayInspected:string[], collected:string[]):boolean {
 return day===10 && getMissionProgress(day,dayInspected).done
   && ['photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files'].every(id=>collected.includes(id));
}
export function recordDailyInspection(dayInspected:string[], id:string):string[] {
 return [...new Set([...dayInspected,id])];
}

export type DayAtmosphere = {
 band: 'calm' | 'cold' | 'unsettling' | 'final';
 fogDensity: number;
 playerLightColor: number;
 roomLightColor: number;
 sleepLine: string;
 notebookLine: string;
};
/** Combines authored day fog with a small, bounded clue-pressure increase. */
export function getAtmosphereFogTarget(day:number, environmentStage:number):number {
 const stage=Number.isFinite(environmentStage) ? Math.max(0,Math.min(2,Math.floor(environmentStage))) : 0;
 return Math.min(0.04,getDayAtmosphere(day).fogDensity + stage*0.002);
}

export function getDayAtmosphere(day:number):DayAtmosphere {
 if(day>=10) return {
  band:'final', fogDensity:0.033, playerLightColor:0xd9dce4, roomLightColor:0xb9a6a4,
  sleepLine:'', notebookLine:'오늘 밤에는 네가 먼저 잠들지 못할 거야.'
 };
 if(day>=7) return {
  band:'unsettling', fogDensity:0.029, playerLightColor:0xd8dce8, roomLightColor:0xb5b8c4,
  sleepLine:'잠들기 전 수첩을 덮었다. 그런데 종이를 넘기는 소리는 아직 멈추지 않았다.',
  notebookLine:'오늘은 네가 잠들기 전에 내가 먼저 눈을 감았어.'
 };
 if(day>=4) return {
  band:'cold', fogDensity:0.024, playerLightColor:0xe0d7c5, roomLightColor:0xd0b5a0,
  sleepLine:'방 안의 공기가 차갑다. 눈을 감아도 복도의 기척이 쉽게 사라지지 않는다.',
  notebookLine:'뒤돌아보지 마. 오늘은 어제보다 가까이 있어.'
 };
 return {
  band:'calm', fogDensity:0.018, playerLightColor:0xffdfb5, roomLightColor:0xffc184,
  sleepLine:'오늘의 임무를 마쳤다. 잠들면 다음 날 아침이 시작된다.',
  notebookLine:'뒤돌아보지 마.'
 };
}

export function getDailyRoomEvent(day:number,id:string):string|null {
 const events:Record<number,{id:string;copy:string}[]> = {
  1:[{id:'photo',copy:'사진의 유리 표면에 손가락 자국이 하나 더 있다. 먼지는 그대로인데, 자국만 방금 생긴 것처럼 선명하다.'}],
  2:[
   {id:'mirror',copy:'거울 속 방의 모서리가 실제 방보다 조금 어둡다. 고개를 돌리면 그 어둠도 늦게 따라온다.'},
   {id:'archive-intercom',copy:'호출기 기록에 네가 아직 도착하지 않은 시각의 통화가 남아 있다. 발신 위치는 이 방 안이다.'}
  ],
  3:[{id:'boarded-window',copy:'판자 사이의 틈이 어제보다 좁아 보인다. 바깥 풍경은 보이지 않는데, 희미한 실내 불빛이 틈 안쪽에서 새어 나온다.'}],
  4:[
   {id:'drawer-paper',copy:'메모의 접힌 자국이 달라졌다. 종이 아래에는 누군가 같은 문장을 여러 번 연습한 흔적이 있다.'},
   {id:'maintenance-log',copy:'작업 일지의 종이 모서리가 접혀 있다. 접힌 안쪽에는 “오늘도 전원은 꺼져 있었다”라는 문장이 새로 적혀 있다.'}
  ],
  5:[
   {id:'clock',copy:'시계 바늘이 원래 위치에서 아주 조금 벗어나 있다. 초침은 없는데, 귀에는 한 번의 짧은 째깍임이 남는다.'},
   {id:'archive-cabinet',copy:'잠긴 칸의 분류표에 네 이름과 오늘 날짜가 적혀 있다. 서랍은 열리지 않았는데, 안쪽에서 종이가 한 장 밀리는 소리가 난다.'}
  ],
  6:[{id:'archive-files',copy:'기록철의 페이지 한 장이 반쯤 빠져 있다. 빈 자리에는 오늘 날짜만 눌러 쓴 자국이 남아 있다.'}],
  7:[
   {id:'drawer-paper',copy:'메모 뒷면에 문장이 추가됐다. “네가 확인한 순간부터, 기록도 너를 확인한다.”'},
   {id:'maintenance-breaker',copy:'복도 조명 스위치만 반대 방향으로 기울어 있다. 그런데 분전반의 전원 표시등은 여전히 켜져 있다.'}
  ],
  8:[
   {id:'photo',copy:'사진 속 인물의 윤곽이 흐려졌다. 사진을 움직여도 그 자리는 선명해지지 않는다.'},
   {id:'maintenance-cassette',copy:'카세트 라벨의 글씨가 바뀌었다. “재생하지 말 것” 아래에 “이미 들었음”이라는 문장이 덧씌워져 있다.'}
  ],
  9:[
   {id:'drawer-paper',copy:'종이에는 네 필체와 닮은 글씨가 있다. 하지만 마지막 문장은 아직 쓰이지 않았다.'},
   {id:'maintenance-log',copy:'작업 일지 마지막 줄에 오늘 날짜가 적혀 있다. 그 아래에는 아직 오지 않은 내일의 점검 결과까지 기록되어 있다.'}
  ],
  10:[
   {id:'archive-files',copy:'마지막 페이지에는 빈칸 하나만 남아 있다. 그 아래에는 “읽는 사람이 마지막 줄을 완성한다”라고 적혀 있다.'},
   {id:'archive-intercom',copy:'호출기의 스피커에서 마지막 문장만 반복된다. “문을 열기 전에, 누가 안쪽에 남았는지 확인해.”'},
   {id:'maintenance-cassette',copy:'카세트 케이스 안쪽에 아주 작은 글씨가 보인다. “기록은 끝났지만, 재생은 계속된다.”'}
  ]
 };
 return events[day]?.find(event=>event.id===id)?.copy ?? null;
}

export type NpcHabitProfile = {
  sprintCount?: number;
  stopCount?: number;
  repeatedInspectionCount?: number;
  repeatedInspectionTarget?: string;
};
export type MemoryRoomTrace = { target:string; repetitions:number };
/** Selects every repeatedly inspected prop that should carry a subtle physical trace. */
export function getMemoryRoomTraces(counts:Record<string,number>={}):MemoryRoomTrace[] {
  const eligible=['mirror','desk-drawer','drawer-paper','photo','clock','note','archive-files'];
  return eligible.flatMap(id => {
    const value=counts[id];
    const safe=Number.isFinite(value) ? Math.max(0,Math.min(100,Math.floor(value))) : 0;
    return safe>=2 ? [{target:id,repetitions:safe}] : [];
  });
}

export type PursuerMemoryProfile = {
  sprintCount?:number;
  stopCount?:number;
  noiseCount?:number;
  hideSuccessCount?:number;
};
export type PursuerMemoryResponse = {
  style:'standard'|'interceptor'|'sound-hunter'|'patient'|'observer';
  spawnZ:number;
  speedMultiplier:number;
  noiseMultiplier:number;
  hideDurationMs:number;
};

/** Converts saved habits into a visible change in the next encounter. */
export function getPursuerMemoryResponse(memory:PursuerMemoryProfile={}):PursuerMemoryResponse {
  const safe=(value:number|undefined)=>Number.isFinite(value) ? Math.max(0,Math.min(100,Math.floor(value!))) : 0;
  const sprint=safe(memory.sprintCount);
  const stops=safe(memory.stopCount);
  const noise=safe(memory.noiseCount);
  const hides=safe(memory.hideSuccessCount);
  if(sprint>=2 && sprint>=noise && sprint>=hides) {
    return {style:'interceptor',spawnZ:-13.15,speedMultiplier:1.08,noiseMultiplier:1,hideDurationMs:1250};
  }
  if(noise>=2 && noise>=hides) {
    return {style:'sound-hunter',spawnZ:-13.75,speedMultiplier:1,noiseMultiplier:1.2,hideDurationMs:1250};
  }
  if(hides>=1) {
    return {style:'patient',spawnZ:-15.0,speedMultiplier:1.04,noiseMultiplier:1,hideDurationMs:1550};
  }
  if(stops>=3) {
    return {style:'observer',spawnZ:-14.7,speedMultiplier:0.98,noiseMultiplier:1,hideDurationMs:1250};
  }
  return {style:'standard',spawnZ:-14.25,speedMultiplier:1,noiseMultiplier:1,hideDurationMs:1250};
}

/** Noise sensitivity scales the chance that a recharge sound attracts attention. */
export function getPursuerNoiseChance(noiseMultiplier:number=1):number {
  const safe=Number.isFinite(noiseMultiplier) ? Math.max(0.75,Math.min(1.5,noiseMultiplier)) : 1;
  return Math.max(0.1,Math.min(0.75,0.28*safe));
}

/** The patient profile creates one distant sound after the player commits to hiding. */
export function shouldPlayPursuerCounterCue(style:string,hidingElapsedMs:number):boolean {
  return style==='patient' && Number.isFinite(hidingElapsedMs) && hidingElapsedMs>=650;
}

export type PursuerDecisionInput = {
  observed?: boolean;
  hiding?: boolean;
  moving?: boolean;
  noise?: boolean;
  distance?: number;
  sprintCount?: number;
  stopCount?: number;
  elapsedMs?: number;
  speedMultiplier?: number;
  noiseMultiplier?: number;
  memoryStyle?: 'standard'|'interceptor'|'sound-hunter'|'patient'|'observer';
};
export type PursuerDecision = {
  mode:'hide'|'watch'|'investigate'|'rush'|'hesitate'|'pursue';
  approachSpeed:number;
  gaitWeight:number;
  headIntensity:number;
};

/** Selects one readable pursuit behavior from the player's current actions. */
export function getPursuerDecision(input:PursuerDecisionInput={}):PursuerDecision {
  const finite=(value:number|undefined,fallback=0)=>Number.isFinite(value) ? value! : fallback;
  const distance=Math.max(0,finite(input.distance,10));
  const sprints=Math.max(0,Math.min(20,Math.floor(finite(input.sprintCount))));
  const stops=Math.max(0,Math.min(20,Math.floor(finite(input.stopCount))));
  const elapsed=Math.max(0,finite(input.elapsedMs));
  const speedMultiplier=Math.max(0.75,Math.min(1.3,finite(input.speedMultiplier,1)));
  const noiseMultiplier=Math.max(0.75,Math.min(1.5,finite(input.noiseMultiplier,1)));
  if(input.hiding) return {mode:'hide',approachSpeed:0,gaitWeight:0,headIntensity:0.18};
  if(input.observed) return {mode:'watch',approachSpeed:0.16,gaitWeight:0.08,headIntensity:0.12};
  if(input.noise) return {mode:'investigate',approachSpeed:8.6*speedMultiplier*noiseMultiplier,gaitWeight:1.12,headIntensity:1.2};
  // The interceptor profile commits to a rush from farther away; the observer
  // profile advances slowly while the player is still, keeping its gaze fixed.
  if(input.memoryStyle==='interceptor' && distance<3.4) return {mode:'rush',approachSpeed:8.5*speedMultiplier,gaitWeight:1.2,headIntensity:1.3};
  if(input.memoryStyle==='observer' && !input.moving) return {mode:'hesitate',approachSpeed:4.5*speedMultiplier,gaitWeight:0.42,headIntensity:1.3};
  if(distance<2.15) return {mode:'rush',approachSpeed:8.2*speedMultiplier,gaitWeight:1.18,headIntensity:1.25};
  if(sprints>=2 && input.moving) return {mode:'rush',approachSpeed:8.0*speedMultiplier,gaitWeight:1.1,headIntensity:1.12};
  if(stops>=2 && !input.moving && elapsed<5200) {
    return {mode:'hesitate',approachSpeed:5.6*speedMultiplier,gaitWeight:0.72,headIntensity:0.78};
  }
  return {mode:'pursue',approachSpeed:7.4*speedMultiplier,gaitWeight:1,headIntensity:1};
}

export type CorridorReaction = {
  x:number;
  z:number;
  rotationY:number;
  headTurn:number;
  armSpread:number;
  durationMs:number;
  message:string;
};
/** The visitor's distance and body language reflect choices and observed habits. */
export function getCorridorReaction(
  day:number,
  dayInspectedCount:number,
  trust:number=0,
  doubt:number=0,
  noticedDrawer:boolean=false,
  habits:NpcHabitProfile={}
):CorridorReaction|null {
  if(day<2 || day>10) return null;
  const safeCount=(value:number|undefined)=>Number.isFinite(value) ? Math.max(0,Math.min(20,Math.floor(value!))) : 0;
  const sprints=safeCount(habits.sprintCount);
  const stops=safeCount(habits.stopCount);
  const repeats=safeCount(habits.repeatedInspectionCount);
  const rushed=dayInspectedCount<2;
  const trusting=trust>doubt;
  const doubtful=doubt>trust;
  let xBase=rushed ? 0.68 : 1.38;
  let zBase=rushed ? -8.75 : -9.75;
  let rotationY=trusting ? 0 : doubtful ? 0.58 : 0.22;
  let headTurn=trusting ? -0.18 : doubtful ? 0.62 : 0.12;
  let armSpread=0;
  let durationMs=day>=8 ? 1650 : 1250;
  let habitLine='';
  // Repeatedly examining the same clue makes the visitor appear on that side of the corridor.
  if(repeats>=2) {
    if(habits.repeatedInspectionTarget==='desk-drawer' || habits.repeatedInspectionTarget==='drawer-paper') {
      xBase=-0.72; zBase=-9.35; rotationY=0.82; headTurn=-0.46;
    } else if(habits.repeatedInspectionTarget==='mirror') {
      xBase=1.48; zBase=-10.35; rotationY=-0.42; headTurn=0.58;
    } else {
      xBase=0.12; zBase=-10.15; rotationY=0.42; headTurn=-0.36;
    }
    armSpread=0.14;
    durationMs+=450;
    habitLine='같은 흔적을 반복해서 살피는 습관을 기억한 듯, 인물이 그 물건이 있는 쪽으로 몸을 기울였다.';
  } else if(sprints>=2) {
    // Frequent sprinting makes the silhouette wait closer to the player's approach.
    xBase=-0.48; zBase=-8.15; rotationY=0.74; headTurn=-0.54;
    armSpread=0.22;
    durationMs+=250;
    habitLine='서둘러 지나가는 움직임을 기억한 듯, 인물이 복도 가까운 쪽에 서 있었다.';
  } else if(stops>=2) {
    // Frequent pauses make the visitor keep its distance and hold a longer stare.
    xBase=1.42; zBase=-10.55; rotationY=-0.28; headTurn=0.72;
    armSpread=-0.12;
    durationMs+=550;
    habitLine='걸음을 멈추던 순간들을 기억한 듯, 인물이 멀리서 움직이지 않고 서 있었다.';
  }
  const x=xBase+(trusting ? 0.12 : doubtful ? -0.16 : 0);
  const z=zBase+(trusting ? -0.28 : doubtful ? 0.24 : 0);
  const message=habitLine || (noticedDrawer
    ? (trusting
      ? '복도 끝의 사람이 책상 쪽을 한 번 돌아본 뒤, 당신을 바라봤다.'
      : doubtful
        ? '복도 끝의 사람이 서랍 쪽을 가리키듯 손을 들었다가 내렸다.'
        : '복도 끝의 사람이 당신이 살핀 흔적을 세는 듯 잠시 멈췄다.')
    : trusting
      ? '복도 끝의 사람이 이번에는 당신을 향해 고개를 들었다.'
      : doubtful
        ? '복도 끝의 사람이 시선을 피한 채 한 걸음 가까이 서 있었다.'
        : rushed
          ? '방을 살피지 않았는데도, 누군가는 당신을 먼저 알아봤다.'
          : day>=7
            ? '복도 옆 어둠이 잠깐 사람의 형태를 띠었다.'
            : '복도 옆에서 시선이 느껴졌다.');
  return { x,z,rotationY,headTurn,armSpread,durationMs,message };
}

/** Gradually shifts a decorative prop only after it has stayed outside the view for a while. */
export function getUnobservedPropDriftProgress(awayMs:number):number {
  if (!Number.isFinite(awayMs)) return 0;
  return Math.max(0, Math.min(1, (awayMs - 1600) / 4500));
}
