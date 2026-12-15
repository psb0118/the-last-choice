import test from 'node:test';
import assert from 'node:assert/strict';
import { getAmbientOmenDelay, getAmbientOmenIndex, getClockTickDelay } from '../src/horror.ts';
test('ambient omens leave long quiet gaps and remain bounded across all ten days',()=>{
 for(let day=1;day<=10;day++){ const low=getAmbientOmenDelay(day,0); const high=getAmbientOmenDelay(day,1); assert.ok(low>=40000); assert.ok(high<=62000); assert.ok(high>low); }
 assert.equal(getAmbientOmenDelay(1,0,true),26000); assert.equal(getAmbientOmenDelay(1,1,true),35000);
});
test('ambient omen selection uses four non-duplicative event categories',()=>{
 assert.equal(getAmbientOmenIndex(0),0); assert.equal(getAmbientOmenIndex(.25),1); assert.equal(getAmbientOmenIndex(.5),2); assert.equal(getAmbientOmenIndex(.75),3); assert.equal(getAmbientOmenIndex(Infinity),2);
});
test('clock ticks become more noticeable by stage without rapid-fire intervals',()=>{
 assert.equal(getClockTickDelay(0,0),14500); assert.equal(getClockTickDelay(0,1),21500); assert.equal(getClockTickDelay(2,0),9500); assert.equal(getClockTickDelay(2,1),14500); assert.equal(getClockTickDelay(Infinity,.5),18000);
});
