import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getDistantFootstepDelay, getDistantFootstepPan } from '../src/audio.ts';

test('ambient drone uses a softly detuned second tone and slow pitch modulation', async () => {
  const audio = await readFile(new URL('../src/audio.ts', import.meta.url), 'utf8');
  assert.match(audio, /ambientSecondOscillator\.frequency\.setValueAtTime\(73\.5, now\)/);
  assert.match(audio, /ambientLfo\.frequency\.setValueAtTime\(0\.11, now\)/);
  assert.match(audio, /lfoDepth\.gain\.setValueAtTime\(0\.42, now\)/);
  assert.match(audio, /exponentialRampToValueAtTime\(0\.018, now \+ 1\.1\)/);
});

test('environment cues have shaped frequency movement and bounded gain', async () => {
  const audio = await readFile(new URL('../src/audio.ts', import.meta.url), 'utf8');
  assert.match(audio, /band\.frequency\.exponentialRampToValueAtTime\(720, now \+ 0\.48\)/);
  assert.match(audio, /band\.frequency\.exponentialRampToValueAtTime\(940, now \+ 0\.78\)/);
  assert.match(audio, /linearRampToValueAtTime\(0\.018, now \+ 0\.2\)/);
  assert.match(audio, /linearRampToValueAtTime\(0\.04, now \+ 0\.09\)/);
  assert.match(audio, /exponentialRampToValueAtTime\(0\.03, now \+ 0\.022\)/);
  assert.match(audio, /Math\.min\(0\.045, Number\.isFinite\(peakGain\)/);
});

test('clock tick strength changes pitch and loudness with a safe upper limit', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  const events = await readFile(new URL('../src/horror-events.ts', import.meta.url), 'utf8');
  const audio = await readFile(new URL('../src/audio.ts', import.meta.url), 'utf8');
  assert.match(main, /canPlayClockTick\(/);
  assert.match(main, /audio\.playTick\(clockCue\.strength\)/);
  assert.match(events, /stage >= 2 \? 1\.4 : stage >= 1 \? 1\.15 : 0\.85/);
  assert.match(audio, /function playTick/);
});


test('ambient includes a restrained midrange layer for small speakers', async () => {
  const audio = await readFile(new URL('../src/audio.ts', import.meta.url), 'utf8');
  assert.match(audio, /ambientPresenceOscillator\.frequency\.setValueAtTime\(147, now\)/);
  assert.match(audio, /presenceGain\.gain\.setValueAtTime\(0\.22, now\)/);
  assert.match(audio, /exponentialRampToValueAtTime\(0\.018, now \+ 1\.1\)/);
});


test('distant footsteps use delayed, low-volume paired impacts and bounded timing', async () => {
  const audio = await readFile(new URL('../src/audio.ts', import.meta.url), 'utf8');
  assert.equal(getDistantFootstepDelay(0, true), 8000);
  assert.equal(getDistantFootstepDelay(1, true), 13000);
  assert.equal(getDistantFootstepDelay(0), 24000);
  assert.equal(getDistantFootstepDelay(1), 36000);
  assert.equal(getDistantFootstepDelay(Infinity, true), 10500);
  assert.match(audio, /function playDistantFootsteps/);
  assert.match(audio, /exponentialRampToValueAtTime\(0\.0055, now \+ 0\.014\)/);
  assert.match(audio, /filter\.frequency\.setValueAtTime\(310, now\)/);
  assert.match(audio, /playDistantFootsteps/);
});


test('distant footsteps pan from a world position relative to the player camera', () => {
  const right = getDistantFootstepPan(0, 0, 0, 2, 0);
  const left = getDistantFootstepPan(0, 0, 0, -2, 0);
  const behind = getDistantFootstepPan(0, 0, 0, 0, 2);
  const turned = getDistantFootstepPan(0, 0, Math.PI / 2, 2, 0);
  assert.ok(right > 0.85);
  assert.ok(left < -0.85);
  assert.ok(Math.abs(behind) < 0.001);
  assert.ok(Math.abs(turned) < 0.001);
  assert.equal(getDistantFootstepPan(0, 0, 0, Infinity, 2), 0);
});

test('panel audio policy mutes only the intended narrative and mirror panels', async () => {
  const { getPanelAudioPolicy } = await import('../src/audio.ts');
  assert.deepEqual(getPanelAudioPolicy('story'), { muteEffects: true, muteAmbient: true });
  assert.deepEqual(getPanelAudioPolicy('dialogue'), { muteEffects: true, muteAmbient: true });
  assert.deepEqual(getPanelAudioPolicy('choice'), { muteEffects: true, muteAmbient: true });
  assert.deepEqual(getPanelAudioPolicy('inspect', true), { muteEffects: false, muteAmbient: true });
  for (const panel of ['intro', 'inspect', 'puzzle', 'sleep', 'notebook', 'pause', 'settings', 'none']) {
    assert.deepEqual(getPanelAudioPolicy(panel), { muteEffects: false, muteAmbient: false });
  }
});

test('mirror-only muting never disables sound effects', async () => {
  const { getPanelAudioPolicy } = await import('../src/audio.ts');
  const policy = getPanelAudioPolicy('inspect', true);
  assert.equal(policy.muteEffects, false);
  assert.equal(policy.muteAmbient, true);
});

test('resume button click resumes suspended audio immediately while paused', async () => {
  const main = await readFile(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /ui\.resume\.addEventListener\('click', \(\) => \{[^}]*paused = false;[^}]*closePanel\(ui\.pause\);[^}]*audio\.resumeFromGesture\(\);/);
});

test('audio context resumes after suspension without creating a second context', async () => {
  const previousWindow = globalThis.window;
  const contexts = [];
  class FakeParam {
    setValueAtTime() {} setTargetAtTime() {} cancelScheduledValues() {}
    exponentialRampToValueAtTime() {} linearRampToValueAtTime() {}
  }
  class FakeNode extends EventTarget {
    constructor() { super(); this.frequency = new FakeParam(); this.gain = new FakeParam(); this.pan = new FakeParam(); this.type = 'sine'; }
    connect() {} disconnect() {} start() {} stop() {}
  }
  class FakeAudioContext {
    constructor() { this.state = 'suspended'; this.currentTime = 0; this.sampleRate = 44100; this.destination = {}; this.resumeCalls = 0; this.nodes = []; contexts.push(this); }
    resume() { this.resumeCalls++; this.state = 'running'; return Promise.resolve(); }
    createOscillator() { const node = new FakeNode(); this.nodes.push(node); return node; }
    createGain() { const node = new FakeNode(); this.nodes.push(node); return node; }
    createStereoPanner() { const node = new FakeNode(); this.nodes.push(node); return node; }
    createBiquadFilter() { const node = new FakeNode(); this.nodes.push(node); return node; }
    createBuffer() { return { getChannelData: () => new Float32Array(32) }; }
    createBufferSource() { const node = new FakeNode(); this.nodes.push(node); return node; }
  }
  globalThis.window = { AudioContext: FakeAudioContext };
  try {
    const { createGameAudio } = await import('../src/audio.ts');
    const audio = createGameAudio();
    audio.resumeFromGesture();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(contexts.length, 1);
    assert.equal(contexts[0].state, 'running');
    assert.equal(contexts[0].resumeCalls, 1);
    contexts[0].state = 'suspended';
    audio.resumeFromGesture();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(contexts.length, 1);
    assert.equal(contexts[0].state, 'running');
    assert.equal(contexts[0].resumeCalls, 2);
    audio.startAmbient();
    assert.equal(contexts.length, 1);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});

test('simultaneous sound effects use independent nodes and release them when playback ends', async () => {
  const previousWindow = globalThis.window;
  let context;
  class FakeParam { setValueAtTime() {} setTargetAtTime() {} cancelScheduledValues() {} exponentialRampToValueAtTime() {} linearRampToValueAtTime() {} }
  class FakeNode extends EventTarget {
    constructor() { super(); this.frequency = new FakeParam(); this.gain = new FakeParam(); this.pan = new FakeParam(); this.Q = new FakeParam(); this.disconnected = false; this.endedListenerCount = 0; }
    addEventListener(type, listener, options) {
      if (type === 'ended') this.endedListenerCount++;
      super.addEventListener(type, listener, options);
    }
    connect() {} disconnect() { this.disconnected = true; } start() {} stop() {}
  }
  class FakeAudioContext {
    constructor() { context = this; this.state = 'running'; this.currentTime = 0; this.sampleRate = 44100; this.destination = {}; this.nodes = []; }
    createOscillator() { const node = new FakeNode(); this.nodes.push(node); return node; }
    createGain() { const node = new FakeNode(); this.nodes.push(node); return node; }
    createStereoPanner() { const node = new FakeNode(); this.nodes.push(node); return node; }
    createBiquadFilter() { const node = new FakeNode(); this.nodes.push(node); return node; }
    createBuffer() { return { getChannelData: () => new Float32Array(64) }; }
    createBufferSource() { const node = new FakeNode(); this.nodes.push(node); return node; }
  }
  globalThis.window = { AudioContext: FakeAudioContext };
  try {
    const { createGameAudio } = await import('../src/audio.ts');
    const audio = createGameAudio();
    audio.resumeFromGesture();
    audio.playDoorCreak();
    audio.playTone(440, 0.1);
    assert.equal(context.nodes.length, 7);
    const playbackSources = context.nodes.filter(node => node.endedListenerCount > 0);
    assert.equal(playbackSources.length, 2, 'each playback oscillator must own one ended cleanup handler');
    for (const source of playbackSources) source.dispatchEvent(new Event('ended'));
    assert.ok(context.nodes.every(node => node.disconnected), 'all nodes belonging to both effects must be disconnected');
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
