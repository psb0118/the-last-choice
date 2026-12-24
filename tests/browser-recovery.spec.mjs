import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { launchGameBrowser, openGamePage, startPreviewServer } from './helpers/browser-e2e.mjs';

// Track the real AudioContext instances created by the game without changing game code.
const trackAudioContexts = () => {
  const NativeAudioContext = window.AudioContext;
  window.__e2eAudioContexts = [];
  if (!NativeAudioContext) return;
  const WrappedAudioContext = function (...args) {
    const context = new NativeAudioContext(...args);
    window.__e2eAudioContexts.push(context);
    return context;
  };
  WrappedAudioContext.prototype = NativeAudioContext.prototype;
  window.AudioContext = WrappedAudioContext;
};

let server;
let browser;
try {
  server = await startPreviewServer('dist-e2e', 4177);
  browser = await launchGameBrowser();
  const { page, errors } = await openGamePage(browser, server.origin, { initScript: trackAudioContexts });

  // Begin DAY 1 under pointer lock and confirm the game created one running audio context.
  await page.locator('#start').click();
  await page.locator('#sleep-title').waitFor({ state: 'visible' });
  await page.locator('#day-choice-options button').first().click();
  await page.locator('#sleep-action').click();
  await page.locator('#sleep').waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.pointerLockElement !== null && window.__THE_LAST_CHOICE_TEST__.playerState().locked, null, { timeout: 5000 });
  await page.waitForFunction(() => window.__e2eAudioContexts?.length === 1 && window.__e2eAudioContexts[0].state === 'running', null, { timeout: 5000 });

  const audioStates = () => page.evaluate(() => window.__e2eAudioContexts.map(context => context.state));
  const audioCount = () => page.evaluate(() => window.__e2eAudioContexts.length);
  const setVisibility = hidden => page.evaluate(hiddenValue => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hiddenValue });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => hiddenValue ? 'hidden' : 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  const suspendAudio = () => page.evaluate(() => Promise.all(
    window.__e2eAudioContexts.map(context => context.state === 'running' ? context.suspend() : Promise.resolve())
  ));
  const moveDistance = (from, to) => Math.hypot(to.x - from.x, to.z - from.z);

  // Hold W to prove movement input is active, then simulate the tab becoming hidden.
  const startPosition = await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.playerState());
  await page.keyboard.down('KeyW');
  await page.waitForFunction(({ x, z }) => {
    const player = window.__THE_LAST_CHOICE_TEST__.playerState();
    return Math.hypot(player.x - x, player.z - z) > 0.05;
  }, { x: startPosition.x, z: startPosition.z }, { timeout: 3000 });
  await setVisibility(true);
  await suspendAudio();
  await page.evaluate(() => document.exitPointerLock());
  await page.locator('#pause').waitFor({ state: 'visible' });
  await page.waitForFunction(() => document.pointerLockElement === null && !window.__THE_LAST_CHOICE_TEST__.playerState().locked, null, { timeout: 5000 });
  assert.deepEqual(await audioStates(), ['suspended'], 'The suspended background tab must hold the audio context');
  const hiddenPosition = await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.playerState());
  await delay(250);
  const pausedPosition = await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.playerState());
  assert.ok(moveDistance(hiddenPosition, pausedPosition) < 0.01, 'Held movement input must stop when the tab is hidden');
  await page.keyboard.up('KeyW');

  // Returning to the tab keeps the pause guard, and the resume button is itself a user gesture
  // that must resume audio immediately without waiting for the next gameplay input.
  await setVisibility(false);
  assert.equal(await page.locator('#pause').isVisible(), true);
  assert.deepEqual(await audioStates(), ['suspended']);
  await page.locator('#resume').click();
  await page.waitForFunction(() => document.pointerLockElement !== null && window.__THE_LAST_CHOICE_TEST__.playerState().locked, null, { timeout: 5000 });
  await page.waitForFunction(() => window.__e2eAudioContexts.length === 1 && window.__e2eAudioContexts[0].state === 'running', null, { timeout: 5000 });
  assert.deepEqual(await audioStates(), ['running'], 'The resume button must resume audio immediately');
  assert.equal(await audioCount(), 1, 'Resume button audio recovery must reuse the existing AudioContext');
  const resumedPosition = await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.playerState());
  await delay(250);
  const stillPosition = await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.playerState());
  assert.ok(moveDistance(resumedPosition, stillPosition) < 0.01, 'A movement key held before hiding must not resume movement after returning');

  // Suspend again during active play so pressing W proves keyboard resume and movement recovery.
  await suspendAudio();
  assert.deepEqual(await audioStates(), ['suspended']);
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => window.__e2eAudioContexts.length === 1 && window.__e2eAudioContexts[0].state === 'running', null, { timeout: 5000 });
  await page.waitForFunction(({ x, z }) => {
    const player = window.__THE_LAST_CHOICE_TEST__.playerState();
    return Math.hypot(player.x - x, player.z - z) > 0.05;
  }, { x: resumedPosition.x, z: resumedPosition.z }, { timeout: 3000 });
  await page.keyboard.up('KeyW');
  assert.equal(await audioCount(), 1, 'Keyboard audio resume must reuse the existing AudioContext');

  // A second background cycle resumes immediately from the resume button, then proves a
  // pointer gesture resumes a suspended context without creating another context.
  await setVisibility(true);
  await suspendAudio();
  await page.evaluate(() => document.exitPointerLock());
  await page.locator('#pause').waitFor({ state: 'visible' });
  await page.waitForFunction(() => document.pointerLockElement === null && !window.__THE_LAST_CHOICE_TEST__.playerState().locked, null, { timeout: 5000 });
  await setVisibility(false);
  await page.locator('#resume').click();
  await page.waitForFunction(() => document.pointerLockElement !== null && window.__THE_LAST_CHOICE_TEST__.playerState().locked, null, { timeout: 5000 });
  await page.waitForFunction(() => window.__e2eAudioContexts.length === 1 && window.__e2eAudioContexts[0].state === 'running', null, { timeout: 5000 });
  assert.deepEqual(await audioStates(), ['running'], 'The second resume button click must resume audio immediately');
  await suspendAudio();
  assert.deepEqual(await audioStates(), ['suspended']);
  await page.locator('#game canvas').click();
  await page.waitForFunction(() => window.__e2eAudioContexts.length === 1 && window.__e2eAudioContexts[0].state === 'running', null, { timeout: 5000 });
  assert.deepEqual(await audioStates(), ['running']);
  assert.equal(await audioCount(), 1, 'Pointer audio resume must reuse the existing AudioContext');

  // Walk within interaction reach of the bed with real movement keys.
  const bedPosition = await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.interactablePosition('bed'));
  assert.ok(bedPosition, 'Bed interactable position was not available');
  await page.keyboard.down('Shift');
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyA');
  try {
    await page.waitForFunction(() => {
      const player = window.__THE_LAST_CHOICE_TEST__.playerState();
      const bed = window.__THE_LAST_CHOICE_TEST__.interactablePosition('bed');
      return !!bed && Math.hypot(player.x - bed.x, player.z - bed.z) < 2.6;
    }, null, { timeout: 10000 });
  } finally {
    await page.keyboard.up('KeyA');
    await page.keyboard.up('KeyW');
    await page.keyboard.up('Shift');
  }

  const aimAwayFromBed = async () => {
    await page.evaluate(() => {
      const player = window.__THE_LAST_CHOICE_TEST__.playerState();
      const bed = window.__THE_LAST_CHOICE_TEST__.interactablePosition('bed');
      window.__THE_LAST_CHOICE_TEST__.facePoint(2 * player.x - bed.x, 2 * player.z - bed.z);
      // Consume the first mouse delta guard that pointer-lock acquisition enables.
      document.querySelector('#game canvas').dispatchEvent(new MouseEvent('mousemove', { bubbles: true, movementX: 0, movementY: 0 }));
    });
    await page.waitForFunction(() => window.__THE_LAST_CHOICE_TEST__.playerState().targetId !== 'bed', null, { timeout: 3000 });
  };

  await aimAwayFromBed();
  const sensitivity = await page.evaluate(() => {
    const canvas = document.querySelector('#game canvas');
    const before = window.__THE_LAST_CHOICE_TEST__.playerState().yaw;
    canvas.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, movementX: 100, movementY: 0 }));
    const after = window.__THE_LAST_CHOICE_TEST__.playerState().yaw;
    return (before - after) / 100;
  });
  assert.ok(sensitivity > 0.001 && sensitivity < 0.005, `Unexpected default mouse sensitivity: ${sensitivity}`);

  // Turn quickly from a non-target view to the bed and press E before the next frame.
  // These browser events run through the real input handlers in one task, so the 30 Hz
  // target cache cannot refresh between the turn and the key press.
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    await aimAwayFromBed();
    const rapid = await page.evaluate(sensitivityValue => {
      const canvas = document.querySelector('#game canvas');
      canvas.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, movementX: 0, movementY: 0 }));
      const player = window.__THE_LAST_CHOICE_TEST__.playerState();
      const bed = window.__THE_LAST_CHOICE_TEST__.interactablePosition('bed');
      const dx = bed.x - player.x;
      const dy = bed.y - player.y;
      const dz = bed.z - player.z;
      const targetYaw = Math.atan2(-dx, -dz);
      const targetPitch = Math.atan2(dy, Math.hypot(dx, dz));
      const yawDelta = Math.atan2(Math.sin(targetYaw - player.yaw), Math.cos(targetYaw - player.yaw));
      const pitchDelta = targetPitch - player.pitch;
      const beforeTarget = player.targetId;
      canvas.dispatchEvent(new MouseEvent('mousemove', {
        bubbles: true,
        movementX: -yawDelta / sensitivityValue,
        movementY: -pitchDelta / sensitivityValue
      }));
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e', bubbles: true }));
      return {
        beforeTarget,
        afterTarget: window.__THE_LAST_CHOICE_TEST__.playerState().targetId,
        sleepVisible: !document.querySelector('#sleep').classList.contains('hidden'),
        title: document.querySelector('#sleep-title').textContent
      };
    }, sensitivity);
    assert.notEqual(rapid.beforeTarget, 'bed', `Attempt ${attempt}: the cached target must not be the bed before the rapid turn`);
    assert.equal(rapid.sleepVisible, true, `Attempt ${attempt}: E was missed during a rapid turn (cached target: ${rapid.beforeTarget})`);
    assert.equal(rapid.afterTarget, 'bed', `Attempt ${attempt}: the live raycast did not resolve the bed`);
    assert.match(rapid.title, /오늘의 임무가 끝나지 않았다/);
    await page.locator('#sleep').waitFor({ state: 'visible', timeout: 2000 });
    await page.locator('#sleep-action').click();
    await page.locator('#sleep').waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.pointerLockElement !== null && window.__THE_LAST_CHOICE_TEST__.playerState().locked, null, { timeout: 5000 });
  }

  assert.deepEqual(errors, [], 'Browser runtime errors occurred during audio, visibility, and rapid input recovery');
  console.log('Recovery E2E passed: hidden-tab audio and input recovery → pointer and keyboard audio resume → repeated rapid-turn E input.');
} finally {
  if (browser) await browser.close();
  if (server) server.stop();
}
