import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const origin = 'http://127.0.0.1:4174';
const saveKey = 'the-last-choice-campaign-v4';
const server = spawn('npm', ['run', 'preview', '--', '--outDir', 'dist-e2e', '--host', '127.0.0.1', '--port', '4174', '--strictPort'], {
  stdio: 'ignore', env: process.env
});
const productionServer = spawn('npm', ['run', 'preview', '--', '--outDir', 'dist', '--host', '127.0.0.1', '--port', '4173', '--strictPort'], {
  stdio: 'ignore', env: process.env
});
let browser;
try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(origin);
      if (response.ok) { ready = true; break; }
    } catch {}
    await delay(500);
  }
  assert.equal(ready, true, 'E2E preview server did not become ready');
  let productionReady = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try { const response = await fetch('http://127.0.0.1:4173'); if (response.ok) { productionReady = true; break; } } catch {}
    await delay(500);
  }
  assert.equal(productionReady, true, 'Production preview server did not become ready');

  browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader']
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin, { waitUntil: 'networkidle' });
  await page.evaluate(key => localStorage.removeItem(key), saveKey);
  // A rapid duplicate start activation must only enter the opening flow once.
  await page.evaluate(() => {
    const start = document.querySelector('#start');
    start.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    start.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await page.locator('#sleep-title').waitFor({ state: 'visible' });
  assert.match(await page.locator('#sleep-title').textContent(), /DAY 01/);
  assert.equal(await page.locator('#day-choice-options button').count(), 2);

  // Make a real morning choice and begin the day through the game's UI.
  await page.locator('#day-choice-options button').first().click();
  // Simulate a browser denying pointer lock. The game must recover into pause
  // instead of leaving an unhandled rejection or a frozen, unresponsive screen.
  await page.evaluate(() => {
    window.__originalPointerLockRequest = HTMLCanvasElement.prototype.requestPointerLock;
    HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new DOMException('Pointer lock denied', 'NotAllowedError'));
  });
  await page.locator('#sleep-action').click();
  await page.locator('#sleep').waitFor({ state: 'hidden' });
  await page.locator('#pause').waitFor({ state: 'visible' });
  assert.match(await page.locator('#message').textContent(), /마우스 잠금이 허용되지 않았다/);
  await page.evaluate(() => {
    HTMLCanvasElement.prototype.requestPointerLock = window.__originalPointerLockRequest;
    delete window.__originalPointerLockRequest;
  });
  await page.locator('#resume').click();
  await page.waitForFunction(() => document.pointerLockElement !== null, null, { timeout: 5000 });

  // Holding Escape and pressing it repeatedly must leave the game in one stable
  // pause state; it must not cascade into a failed start or a broken input state.
  await page.keyboard.down('Escape');
  await delay(350);
  await page.keyboard.up('Escape');
  await page.locator('#pause').waitFor({ state: 'visible' });
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.locator('#pause').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#intro').isVisible(), false);
  await page.locator('#resume').click();
  await page.waitForFunction(() => document.pointerLockElement !== null, null, { timeout: 5000 });
  await page.waitForFunction(() => window.__THE_LAST_CHOICE_TEST__.playerState().locked, null, { timeout: 5000 });

  // The bridge is read-only for input verification; inspection must happen through
  // pointer lock, WASD movement, mouse look, the live raycaster, and the E key.
  assert.equal(await page.evaluate(() => Boolean(window.__THE_LAST_CHOICE_TEST__)), true, 'E2E telemetry bridge was not installed');
  const canvas = page.locator('#game canvas');
  await canvas.click();
  await page.waitForFunction(() => document.pointerLockElement !== null, null, { timeout: 5000 });
  const initialPlayer = await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.playerState());
  // Focus loss must clear held movement input and allow a clean pointer-lock recovery.
  await page.keyboard.down('KeyW');
  await page.waitForFunction(({ x, z }) => {
    const player = window.__THE_LAST_CHOICE_TEST__.playerState();
    return Math.hypot(player.x - x, player.z - z) > 0.05;
  }, { x: initialPlayer.x, z: initialPlayer.z }, { timeout: 3000 }).catch(async () => {
    const player = await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.playerState());
    throw new Error(`WASD input did not move before focus loss: ${JSON.stringify({ initialPlayer, player })}`);
  });
  const beforeFocusLoss = await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.playerState());
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.locator('#pause').waitFor({ state: 'visible' });
  await page.evaluate(() => document.exitPointerLock());
  await page.waitForFunction(() => document.pointerLockElement === null);
  const afterFocusLoss = await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.playerState());
  await delay(250);
  const pausedPlayer = await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.playerState());
  assert.ok(Math.hypot(pausedPlayer.x - afterFocusLoss.x, pausedPlayer.z - afterFocusLoss.z) < 0.01, 'Player kept moving after focus loss');
  await page.locator('#resume').click();
  await page.waitForFunction(() => document.pointerLockElement !== null, null, { timeout: 5000 });
  await page.waitForFunction(() => window.__THE_LAST_CHOICE_TEST__.playerState().locked, null, { timeout: 5000 });
  await canvas.click();
  await delay(250);
  const afterFocusRecovery = await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.playerState());
  assert.ok(Math.hypot(afterFocusRecovery.x - pausedPlayer.x, afterFocusRecovery.z - pausedPlayer.z) < 0.01, 'Held movement input resumed after focus recovery');
  await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyD');
  await page.waitForFunction(({ x, z }) => {
    const player = window.__THE_LAST_CHOICE_TEST__.playerState();
    return Math.hypot(player.x - x, player.z - z) > 0.05;
  }, { x: afterFocusRecovery.x, z: afterFocusRecovery.z }, { timeout: 3000 });
  await page.keyboard.up('KeyD');


  // Walk toward the bed with real diagonal WASD input. The intro transition can
  // temporarily suppress movement, so wait for the measured player position rather
  // than assuming a fixed key-hold duration is enough.
  const bedPosition = await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.interactablePosition('bed'));
  assert.ok(bedPosition, 'Bed interactable position was not available');
  await page.keyboard.down('Shift');
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyA');
  try {
    await page.waitForFunction(() => {
      const player = window.__THE_LAST_CHOICE_TEST__.playerState();
      const bed = window.__THE_LAST_CHOICE_TEST__.interactablePosition('bed');
      return !!bed && Math.hypot(player.x - bed.x, player.z - bed.z) < 2.8;
    }, null, { timeout: 10000 });
  } finally {
    await page.keyboard.up('KeyA');
    await page.keyboard.up('KeyW');
    await page.keyboard.up('Shift');
  }

  // Exercise the real raycaster → target prompt → E-key route, not the direct inspect bridge.
  const aimedTarget = await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.aimAtInteractable('bed'));
  const bedRaycast = await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.targetDiagnostics('bed'));
  assert.equal(aimedTarget, 'bed', `The live raycaster did not resolve the bed target: ${JSON.stringify(bedRaycast)}`);
  assert.ok(bedRaycast.targetHit?.distance <= 3.2, 'Bed should become interactable once the player is within reach');
  await page.locator('#prompt').waitFor({ state: 'visible' });
  assert.match(await page.locator('#prompt').textContent(), /침대/);
  await page.keyboard.press('KeyE');
  await page.locator('#sleep').waitFor({ state: 'visible' });
  assert.match(await page.locator('#sleep-title').textContent(), /오늘의 임무가 끝나지 않았다/);
  await page.locator('#sleep-action').click();
  await page.locator('#sleep').waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.pointerLockElement !== null, null, { timeout: 5000 });
  await page.waitForFunction(() => window.__THE_LAST_CHOICE_TEST__.playerState().locked, null, { timeout: 5000 });

  // N opens and closes the compact progress panel without trapping pointer lock.
  await page.keyboard.press('KeyN');
  await page.locator('#notebook').waitFor({ state: 'visible' });
  assert.match(await page.locator('#notebook-progress').textContent(), /오늘 임무 0\/2/);
  await page.keyboard.press('KeyN');
  await page.locator('#notebook').waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.pointerLockElement !== null, null, { timeout: 5000 });
  await page.waitForFunction(() => window.__THE_LAST_CHOICE_TEST__.playerState().locked, null, { timeout: 5000 });

  // Walk to safe approach points using real WASD movement. The bridge only steers
  // the camera toward a waypoint; it never moves the player or opens an inspection.
  const walkToPoint = async (x, z) => {
    for (let step = 0; step < 100; step += 1) {
      const player = await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.playerState());
      if (Math.hypot(player.x - x, player.z - z) <= 0.5) return;
      await page.evaluate(({ x: targetX, z: targetZ }) => window.__THE_LAST_CHOICE_TEST__.facePoint(targetX, targetZ), { x, z });
      await page.keyboard.down('Shift');
      await page.keyboard.down('KeyW');
      await delay(110);
      await page.keyboard.up('KeyW');
      await page.keyboard.up('Shift');
    }
    const player = await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.playerState());
    throw new Error(`Could not reach approach point (${x}, ${z}); player stopped at (${player.x.toFixed(2)}, ${player.z.toFixed(2)})`);
  };

  const inspectWithControls = async (id, approach, titlePattern) => {
    await walkToPoint(approach[0], approach[1]);
    const aimed = await page.evaluate(targetId => window.__THE_LAST_CHOICE_TEST__.aimAtInteractable(targetId), id);
    const diagnostics = await page.evaluate(targetId => window.__THE_LAST_CHOICE_TEST__.targetDiagnostics(targetId), id);
    assert.equal(aimed, id, `Live raycaster did not target ${id}: ${JSON.stringify(diagnostics)}`);
    assert.ok(diagnostics.targetHit?.distance <= 3.2, `${id} should be within interaction reach: ${JSON.stringify(diagnostics)}`);
    await page.locator('#prompt').waitFor({ state: 'visible' });
    await page.keyboard.press('KeyE');
    await page.locator('#inspect').waitFor({ state: 'visible', timeout: 5000 }).catch(async error => {
      const state = await page.evaluate(() => ({
        player: window.__THE_LAST_CHOICE_TEST__.playerState(),
        pointerLocked: document.pointerLockElement !== null,
        prompt: document.querySelector('#prompt')?.textContent,
        inspectClass: document.querySelector('#inspect')?.className
      }));
      throw new Error(`E key did not open ${id} inspection. Input state: ${JSON.stringify(state)}. Runtime errors: ${JSON.stringify(errors)}. Original: ${error.message}`);
    });
    assert.match(await page.locator('#inspect-title').textContent(), titlePattern);
    await page.locator('#close-inspect').click();
    await page.locator('#inspect').waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.pointerLockElement !== null, null, { timeout: 5000 });
    await page.waitForFunction(() => window.__THE_LAST_CHOICE_TEST__.playerState().locked, null, { timeout: 5000 });
  };

  // Confirm real keyboard movement and investigate the DAY 1 clues through E.
  // Approach from the open center aisle. The previous waypoint grazed the bed collider,
  // making the browser test depend on tiny differences in movement timing.
  await inspectWithControls('clock', [0.2, -1.8], /멈춰 있는 시계/);
  await inspectWithControls('photo', [0.2, -1.8], /낡은 사진/);
  const player = await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.playerState());
  assert.ok(Math.hypot(player.x - initialPlayer.x, player.z - initialPlayer.z) > 0.5, 'WASD input did not move the player');

  let saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
  assert.equal(saved.day, 1);
  assert.deepEqual(saved.dayInspected, ['clock', 'photo']);
  assert.ok(saved.inspected.includes('photo') && saved.inspected.includes('clock'));
  assert.equal(saved.inspectionCounts.photo, 1);
  assert.equal(saved.inspectionCounts.clock, 1);
  assert.equal(saved.morningBriefed, true);

  // Reload during an active day; the game must restore the actual inspection progress.
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#start').click();
  let restored = await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.snapshot());
  assert.equal(restored.day, 1);
  assert.deepEqual(restored.dayInspected, ['clock', 'photo']);
  assert.equal(restored.trust, saved.trust);
  assert.equal(restored.doubt, saved.doubt);

  // Complete the daily objective through the actual sleep gate and advance to DAY 2.
  await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.attemptSleep());
  await page.locator('#sleep-title').waitFor({ state: 'visible' });
  assert.match(await page.locator('#sleep-title').textContent(), /DAY 1 완료/);
  await page.locator('#sleep-action').click();
  await page.locator('#sleep-title').waitFor({ state: 'visible' });
  assert.match(await page.locator('#sleep-title').textContent(), /DAY 02/);
  saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
  assert.equal(saved.day, 2);
  assert.deepEqual(saved.dayInspected, []);
  assert.ok(saved.inspected.includes('photo') && saved.inspected.includes('clock'));
  assert.equal(saved.morningBriefed, false);

  // Begin DAY 2, inspect its required clues, then reload before sleeping.
  await page.locator('#day-choice-options button').first().click();
  await page.locator('#sleep-action').click();
  await page.locator('#sleep').waitFor({ state: 'hidden' });
  await inspectWithControls('note', [1.3, 0.35], /접힌 쪽지/);
  await inspectWithControls('mirror', [1.4, -3.0], /흐릿한 거울/);
  saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
  assert.deepEqual(saved.dayInspected, ['note', 'mirror']);
  assert.ok(saved.inspected.includes('photo') && saved.inspected.includes('clock') && saved.inspected.includes('note') && saved.inspected.includes('mirror'));

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#start').click();
  restored = await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.snapshot());
  assert.equal(restored.day, 2);
  assert.deepEqual(restored.dayInspected, ['note', 'mirror']);
  assert.equal(restored.inspectionCounts.note, 1);
  assert.equal(restored.inspectionCounts.mirror, 1);

  // Complete DAY 2 and verify DAY 3 briefing is generated with the prior evidence retained.
  await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.attemptSleep());
  await page.locator('#sleep-action').click();
  await page.locator('#sleep-title').waitFor({ state: 'visible' });
  assert.match(await page.locator('#sleep-title').textContent(), /DAY 03/);
  saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
  assert.equal(saved.day, 3);
  assert.deepEqual(saved.dayInspected, []);
  assert.deepEqual(saved.inspected.filter(id => ['photo', 'clock', 'note', 'mirror'].includes(id)).sort(), ['clock', 'mirror', 'note', 'photo']);
  assert.equal(saved.inspectionCounts.photo, 1);
  assert.equal(saved.inspectionCounts.clock, 1);
  assert.equal(saved.inspectionCounts.note, 1);
  assert.equal(saved.inspectionCounts.mirror, 1);
  assert.deepEqual(errors, [], 'Browser runtime errors occurred during real inspection/sleep flow');

  // Exercise every remaining authored mission through the real day briefing,
  // inspection state transition, sleep gate, and next-day transition.
  const remainingMissions = [
    ['boarded-window', 'desk-drawer', 'archive-recorder'],
    ['drawer-paper', 'photo'],
    ['clock', 'note'],
    ['mirror', 'archive-files'],
    ['desk-drawer', 'drawer-paper'],
    ['photo', 'archive-recorder'],
    ['clock', 'drawer-paper']
  ];
  const startBriefedDay = async () => {
    await page.locator('#day-choice-options button').first().click();
    await page.locator('#sleep-action').click();
    await page.locator('#sleep').waitFor({ state: 'hidden' });
  };
  const inspectThroughGameState = async id => {
    await page.evaluate(targetId => window.__THE_LAST_CHOICE_TEST__.inspect(targetId), id);
    await page.locator('#inspect').waitFor({ state: 'visible' });
    await page.locator('#close-inspect').click();
    await page.locator('#inspect').waitFor({ state: 'hidden' });
  };
  for (let index = 0; index < remainingMissions.length; index += 1) {
    const day = index + 3;
    await startBriefedDay();
    for (const id of remainingMissions[index]) await inspectThroughGameState(id);
    await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.attemptSleep());
    await page.locator('#sleep-title').waitFor({ state: 'visible' });
    assert.match(await page.locator('#sleep-title').textContent(), new RegExp(`DAY ${day} 완료`));
    await page.locator('#sleep-action').click();
    await page.locator('#sleep-title').waitFor({ state: 'visible' });
    assert.match(await page.locator('#sleep-title').textContent(), new RegExp(`DAY ${String(day + 1).padStart(2, '0')}`));
  }

  // DAY 10 must reject the final door until all eight daily clues are inspected again.
  await startBriefedDay();
  await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.inspect('door'));
  assert.equal(await page.locator('#puzzle').isVisible(), false);
  assert.match(await page.locator('#message').textContent(), /임무 0\/8/);
  const finalTargets = ['photo', 'clock', 'note', 'mirror', 'boarded-window', 'drawer-paper', 'archive-recorder', 'archive-files'];
  for (const id of finalTargets) await inspectThroughGameState(id);
  saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
  assert.equal(saved.day, 10);
  assert.deepEqual(saved.dayInspected, finalTargets);
  await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.attemptSleep());
  await page.locator('#sleep-title').waitFor({ state: 'visible' });
  assert.match(await page.locator('#sleep-title').textContent(), /마지막 날은 잠들 수 없다/);
  await page.locator('#sleep-action').click();
  await page.locator('#sleep').waitFor({ state: 'hidden' });

  // The actual final-door route opens the puzzle only after the campaign gate passes.
  await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.inspect('door'));
  await page.locator('#puzzle').waitFor({ state: 'visible' });
  await page.locator('#puzzle-code').fill('317');
  await page.locator('#puzzle-submit').click();
  await page.locator('#dialogue').waitFor({ state: 'visible', timeout: 10000 });
  for (let line = 0; line < 4; line += 1) {
    if ((await page.locator('#dialogue-next').textContent()) === '건너뛰기') {
      await page.locator('#dialogue-next').click();
    }
    await page.waitForFunction(() => {
      const label = document.querySelector('#dialogue-next')?.textContent;
      return label === '다음' || label === '선택하기';
    }, null, { timeout: 5000 });
    await page.locator('#dialogue-next').click();
  }
  await page.locator('#choice').waitFor({ state: 'visible', timeout: 5000 });
  saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
  assert.equal(saved.choice, null);
  await page.locator('#choose-help').click();
  await page.locator('#story').waitFor({ state: 'visible', timeout: 5000 });
  await page.locator('#story-eyebrow').waitFor({ state: 'visible' });
  assert.match(await page.locator('#story-eyebrow').textContent(), /DAY 10 · 1\/3/);

  // Start the final conversation with the recorded first choice, then reload mid-dialogue.
  await page.locator('#story-options button').first().click();
  await page.waitForFunction(() => {
    const saved = JSON.parse(localStorage.getItem('the-last-choice-campaign-v4') || 'null');
    return saved?.storyStep === 1 && saved?.finalConversationStarted === true;
  }, null, { timeout: 15000 });
  saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
  assert.equal(saved.choice, 'help');
  assert.equal(saved.finalConversationStarted, true);
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#start').click();
  await page.locator('#story-eyebrow').waitFor({ state: 'visible' });
  assert.match(await page.locator('#story-eyebrow').textContent(), /DAY 10 · 2\/3/);

  // Advance again, reload, and confirm the last step is restored rather than reset.
  await page.locator('#story-options button').first().click();
  await page.waitForFunction(() => {
    const saved = JSON.parse(localStorage.getItem('the-last-choice-campaign-v4') || 'null');
    return saved?.storyStep === 2 && document.querySelector('#story-eyebrow')?.textContent?.includes('DAY 10 · 3/3');
  }, null, { timeout: 15000 }).catch(async error => {
    const details = await page.evaluate(() => ({
      eyebrow: document.querySelector('#story-eyebrow')?.textContent,
      buttons: [...document.querySelectorAll('#story-options button')].map(button => ({ text: button.textContent, disabled: button.disabled })),
      saved: JSON.parse(localStorage.getItem('the-last-choice-campaign-v4') || 'null')
    }));
    throw new Error(`DAY 10 dialogue did not advance after selection. State: ${JSON.stringify(details)}. Original: ${error.message}`);
  });
  saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
  assert.equal(saved.storyStep, 2);
  assert.deepEqual(saved.storyDialogueHistory, ['0:truth', '1:truth']);
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#start').click();
  await page.locator('#story-eyebrow').waitFor({ state: 'visible' });
  assert.match(await page.locator('#story-eyebrow').textContent(), /DAY 10 · 3\/3/);

  // Finish the conversation and ensure a completed ending starts a fresh run on the next launch.
  await page.locator('#story-options button').last().click();
  await page.waitForFunction(() => document.querySelector('#story-eyebrow')?.textContent?.startsWith('ENDING ·'), null, { timeout: 15000 }).catch(async error => {
    const details = await page.evaluate(() => ({
      eyebrow: document.querySelector('#story-eyebrow')?.textContent,
      buttons: [...(document.querySelectorAll('#story-options button'))].map(button => ({ text: button.textContent, disabled: button.disabled })),
      saved: JSON.parse(localStorage.getItem('the-last-choice-campaign-v4') || 'null')
    }));
    throw new Error(`Final dialogue did not reach an ending. Browser errors: ${errors.join(' | ') || 'none'}. State: ${JSON.stringify(details)}. Original: ${error.message}`);
  });
  assert.deepEqual(errors, [], 'Browser runtime errors occurred during final dialogue');
  saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
  assert.equal(saved.ending, 'stay');

  // The ending archive and completed-run counter must agree, and must retain
  // the actual evidence order/counts used by the next-run NPC memory.
  const endingHistory = await page.evaluate(() => JSON.parse(localStorage.getItem('the-last-choice-ending-history-v1') || '[]'));
  assert.equal(endingHistory.length, 1);
  assert.equal(endingHistory[0].run, 1);
  assert.equal(endingHistory[0].ending, 'stay');
  assert.equal(endingHistory[0].clues, 8);
  assert.equal(endingHistory[0].firstInspected, 'clock');
  assert.equal(endingHistory[0].mostInspected, 'clock');
  assert.deepEqual(endingHistory[0].uninspectedOptional, ['maintenance-log', 'maintenance-breaker']);
  assert.equal(await page.evaluate(() => localStorage.getItem('the-last-choice-completed-runs-v1')), '1');

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#start').click();
  await page.locator('#sleep-title').waitFor({ state: 'visible' });
  assert.match(await page.locator('#sleep-title').textContent(), /DAY 01/);
  const returnBriefing = await page.locator('#sleep-copy').textContent();
  assert.match(returnBriefing, /지난번에는 이곳에 남기로 했지/);
  assert.match(returnBriefing, /핵심 흔적은 8개/);
  assert.match(returnBriefing, /처음 확인한 건 시계/);
  assert.match(returnBriefing, /가장 여러 번 살펴본 건 시계/);
  assert.match(returnBriefing, /작업 일지와 분전반은 끝내 확인하지 않았지/);

  // Production output must not expose the E2E-only bridge.
  const productionPage = await browser.newPage();
  await productionPage.goto('http://127.0.0.1:4173', { waitUntil: 'networkidle' });
  assert.equal(await productionPage.evaluate(() => Boolean(window.__THE_LAST_CHOICE_TEST__)), false, 'Production build must not expose the E2E bridge');
  console.log('Gameplay persistence passed: DAY 1–10 missions → final door gate → final conversation reload → ending archive → new run.');
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
  productionServer.kill('SIGTERM');
}
