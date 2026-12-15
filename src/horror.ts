/** Ambient horror scheduling leaves deliberate quiet gaps between events. */
function unit(value:number):number { return Number.isFinite(value) ? Math.max(0,Math.min(0.999999,value)) : 0.5; }
/** Random omens wait between 45 and 65 seconds regardless of the day. */
export function getAmbientOmenDelay(randomValue:number):number {
 return Math.round(45000 + unit(randomValue) * 20000);
}
/** Selects one of the three restrained ambient omen cues. */
export function getAmbientOmenIndex(randomValue:number):number { return Math.min(2, Math.floor(unit(randomValue) * 3)); }
/** Later clue stages make the clock more noticeable, never rapid-fire. */
export function getClockTickDelay(environmentStage:number, randomValue:number):number {
 const stage=Number.isFinite(environmentStage) ? Math.max(0,Math.min(2,Math.floor(environmentStage))) : 0;
 const base=14500-stage*2500;
 const spread=7000-stage*1000;
 return Math.round(base+unit(randomValue)*spread);
}
