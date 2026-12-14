export type DailyMission = { title: string; story: string; required: string[]; clueGoal: number; choiceA: string; choiceB: string };
export const DAILY_MISSIONS: DailyMission[] = [
 { title:'사진 속의 두 번째 사람', story:'사진 속 인물은 분명 한 명이 아니었다. 오늘은 사진과 시계를 다시 살펴봐야 한다.', required:['photo','clock'], clueGoal:2, choiceA:'사진을 믿는다', choiceB:'시계를 믿는다' },
 { title:'거울의 지연', story:'어젯밤 이후 거울 속 움직임이 더 늦어졌다. 쪽지와 거울을 확인하자.', required:['note','mirror'], clueGoal:2, choiceA:'거울에 말을 건다', choiceB:'거울을 덮어 둔다' },
 { title:'창문 밖의 소리', story:'창문 바깥에서 세 번 두드리는 소리가 났다. 창문과 서랍을 확인하자.', required:['boarded-window','desk-drawer','archive-recorder'], clueGoal:3, choiceA:'창문을 살핀다', choiceB:'서랍부터 연다' },
 { title:'돌아온 메모', story:'서랍 속 메모가 어제와 다른 문장을 보여 준다. 메모와 사진을 다시 조사하자.', required:['drawer-paper','photo'], clueGoal:2, choiceA:'문장을 기록한다', choiceB:'종이를 숨긴다' },
 { title:'멈춘 시각', story:'시계 초침 소리가 방 안이 아닌 복도에서 들린다. 시계와 쪽지를 확인하자.', required:['clock','note'], clueGoal:2, choiceA:'시간을 적는다', choiceB:'시계를 멈춰 세운다' },
 { title:'누군가의 흔적', story:'거울에는 당신 뒤에 서 있는 형체가 비친다. 거울과 창문을 다시 살피자.', required:['mirror','archive-files'], clueGoal:2, choiceA:'형체를 바라본다', choiceB:'시선을 피한다' },
 { title:'서랍의 기록', story:'서랍 안쪽에서 종이를 긁는 소리가 난다. 서랍과 메모를 확인하자.', required:['desk-drawer','drawer-paper'], clueGoal:2, choiceA:'서랍을 끝까지 연다', choiceB:'서랍을 닫아 둔다' },
 { title:'사진의 뒷면', story:'사진의 뒷면에 없던 글씨가 생겼다. 사진과 거울을 확인하자.', required:['photo','archive-recorder'], clueGoal:2, choiceA:'사진을 찢지 않고 보관한다', choiceB:'사진을 뒤집어 둔다' },
 { title:'문 앞의 발자국', story:'복도에 젖은 발자국이 생겼다. 시계와 메모를 확인해 마지막 밤을 준비하자.', required:['clock','drawer-paper'], clueGoal:2, choiceA:'발자국을 따라간다', choiceB:'방 안에 남는다' },
 { title:'마지막 기록', story:'더는 아침이 반복되지 않을 것 같다. 여섯 흔적을 모두 다시 확인하고 문에 남은 암호를 완성하자.', required:['photo','clock','note','mirror','boarded-window','drawer-paper','archive-recorder','archive-files'], clueGoal:8, choiceA:'모든 기록을 인정한다', choiceB:'마지막 기록을 감춘다' }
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
