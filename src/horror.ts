/** Ambient horror scheduling leaves deliberate quiet gaps between events. */
function unit(value:number):number { return Number.isFinite(value) ? Math.max(0,Math.min(0.999999,value)) : 0.5; }
export function getAmbientOmenDelay(day:number, randomValue:number, first=false):number {
 const safeDay=Number.isFinite(day) ? Math.max(1,Math.min(10,Math.floor(day))) : 1;
 const progress=(safeDay-1)/9;
 const base=first ? 26000 : 46000-progress*6000;
 const spread=first ? 9000 : 16000;
 return Math.round(base+unit(randomValue)*spread);
}
export function getAmbientOmenIndex(randomValue:number):number { return Math.min(3,Math.floor(unit(randomValue)*4)); }
/** Later clue stages make the clock more noticeable, never rapid-fire. */
export function getClockTickDelay(environmentStage:number, randomValue:number):number {
 const stage=Number.isFinite(environmentStage) ? Math.max(0,Math.min(2,Math.floor(environmentStage))) : 0;
 const base=14500-stage*2500;
 const spread=7000-stage*1000;
 return Math.round(base+unit(randomValue)*spread);
}
