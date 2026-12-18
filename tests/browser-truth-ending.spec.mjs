import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const origin = 'http://127.0.0.1:4175';
const saveKey = 'the-last-choice-campaign-v4';
const endingHistoryKey = 'the-last-choice-ending-history-v1';
const completedRunsKey = 'the-last-choice-completed-runs-v1';
const viteBin = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
const server = spawn(process.execPath, [viteBin, 'preview', '--outDir', 'dist-e2e', '--host', '127.0.0.1', '--port', '4175', '--strictPort'], {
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
  assert.equal(ready, true, 'Truth-ending E2E preview server did not become ready');

  browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader']
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin, { waitUntil: 'networkidle' });
  await page.evaluate(key => localStorage.removeItem(key), saveKey);
  await page.locator('#start').click();
  await page.locator('#sleep-title').waitFor({ state: 'visible' });
  assert.match(await page.locator('#sleep-title').textContent(), /DAY 01/);

  const readSave = () => page.evaluate(key => JSON.parse(localStorage.getItem(key) || 'null'), saveKey);
  const inspectThroughGameState = async id => {
    await page.evaluate(targetId => window.__THE_LAST_CHOICE_TEST__.inspect(targetId), id);
    await page.locator('#inspect').waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('#close-inspect').click();
    await page.locator('#inspect').waitFor({ state: 'hidden', timeout: 5000 });
  };

  // Complete DAY 1–9 through the real briefing, inspection, and sleep flow.
  // The first morning option is the trust choice, so trust stays 10 and doubt 0.
  const dailyMissions = [
    ['clock', 'photo'],
    ['note', 'mirror'],
    ['boarded-window', 'desk-drawer', 'archive-recorder'],
    ['drawer-paper', 'photo'],
    ['clock', 'note'],
    ['mirror', 'archive-files'],
    ['desk-drawer', 'drawer-paper'],
    ['photo', 'archive-recorder'],
    ['clock', 'drawer-paper']
  ];
  for (let index = 0; index < dailyMissions.length; index += 1) {
    const day = index + 1;
    await page.locator('#sleep-title').waitFor({ state: 'visible' });
    assert.match(await page.locator('#sleep-title').textContent(), new RegExp(`DAY ${String(day).padStart(2, '0')}`));
    assert.equal(await page.locator('#day-choice-options button').count(), 2);
    await page.locator('#day-choice-options button').first().click();
    await page.locator('#sleep-action').click();
    await page.locator('#sleep').waitFor({ state: 'hidden' });
    for (const id of dailyMissions[index]) await inspectThroughGameState(id);
    const saved = await readSave();
    assert.equal(saved.day, day);
    assert.deepEqual(saved.dayInspected, dailyMissions[index]);
    assert.equal(saved.trust, day);
    assert.equal(saved.doubt, 0);
    await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.attemptSleep());
    await page.locator('#sleep-title').waitFor({ state: 'visible' });
    assert.match(await page.locator('#sleep-title').textContent(), new RegExp(`DAY ${day} 완료`));
    await page.locator('#sleep-action').click();
    await page.locator('#sleep-title').waitFor({ state: 'visible' });
    assert.match(await page.locator('#sleep-title').textContent(), new RegExp(`DAY ${String(day + 1).padStart(2, '0')}`));
  }

  // DAY 10: record the last morning choice, then verify the final-door evidence gate.
  await page.locator('#sleep-title').waitFor({ state: 'visible' });
  assert.match(await page.locator('#sleep-title').textContent(), /DAY 10/);
  await page.locator('#day-choice-options button').first().click();
  await page.locator('#sleep-action').click();
  await page.locator('#sleep').waitFor({ state: 'hidden' });
  let saved = await readSave();
  assert.equal(saved.day, 10);
  assert.equal(saved.dailyChoices.length, 10);
  assert.equal(saved.trust, 10);
  assert.equal(saved.doubt, 0);
  await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.inspect('door'));
  assert.equal(await page.locator('#puzzle').isVisible(), false);
  assert.match(await page.locator('#message').textContent(), /임무 0\/8/);
  const finalTargets = ['photo', 'clock', 'note', 'mirror', 'boarded-window', 'drawer-paper', 'archive-recorder', 'archive-files'];
  for (const id of finalTargets) await inspectThroughGameState(id);
  saved = await readSave();
  assert.equal(saved.day, 10);
  assert.deepEqual(saved.dayInspected, finalTargets);
  await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.attemptSleep());
  await page.locator('#sleep-title').waitFor({ state: 'visible' });
  assert.match(await page.locator('#sleep-title').textContent(), /마지막 날은 잠들 수 없다/);
  await page.locator('#sleep-action').click();
  await page.locator('#sleep').waitFor({ state: 'hidden' });

  // Solve the final door puzzle through the real UI and read all four lines.
  await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.inspect('door'));
  await page.locator('#puzzle').waitFor({ state: 'visible' });
  await page.locator('#puzzle-code').fill('317');
  await page.locator('#puzzle-submit').click();
  await page.locator('#dialogue').waitFor({ state: 'visible', timeout: 15000 });
  for (let line = 0; line < 4; line += 1) {
    await page.waitForFunction(() => {
      const label = document.querySelector('#dialogue-next')?.textContent;
      return label === '다음' || label === '선택하기';
    }, null, { timeout: 10000 });
    await page.locator('#dialogue-next').click();
  }
  await page.locator('#choice').waitFor({ state: 'visible', timeout: 5000 });
  saved = await readSave();
  assert.equal(saved.choice, null, 'The first choice must stay unrecorded until the player answers');
  assert.equal(saved.finalConversationStarted, false);
  assert.equal(saved.ending, null);

  // Choose help, record the first choice, and verify the final conversation opens.
  await page.locator('#choose-help').click();
  await page.locator('#story').waitFor({ state: 'visible', timeout: 5000 });
  await page.locator('#story-eyebrow').waitFor({ state: 'visible' });
  assert.match(await page.locator('#story-eyebrow').textContent(), /DAY 10 · 1\/3/);
  saved = await readSave();
  assert.equal(saved.choice, 'help');
  assert.equal(saved.finalConversationStarted, true);
  assert.equal(saved.storyStep, 0);

  const waitForStoryStep = async (step, eyebrow) => {
    try {
      await page.waitForFunction(({ step, eyebrow }) => {
        const saved = JSON.parse(localStorage.getItem('the-last-choice-campaign-v4') || 'null');
        return saved?.storyStep === step && document.querySelector('#story-eyebrow')?.textContent?.includes(eyebrow);
      }, { step, eyebrow }, { timeout: 15000 });
    } catch (error) {
      const details = await page.evaluate(() => ({
        eyebrow: document.querySelector('#story-eyebrow')?.textContent,
        buttons: [...document.querySelectorAll('#story-options button')].map(button => ({ text: button.textContent, disabled: button.disabled })),
        saved: JSON.parse(localStorage.getItem('the-last-choice-campaign-v4') || 'null')
      }));
      throw new Error(`Final conversation did not reach step ${step}. State: ${JSON.stringify(details)}. Original: ${error.message}`);
    }
  };

  // Pick the truth option and the evidence option, then finish with truth-final.
  await page.locator('#story-options button').first().click();
  await waitForStoryStep(1, 'DAY 10 · 2/3');
  saved = await readSave();
  assert.equal(saved.truth, true);
  assert.deepEqual(saved.storyDialogueHistory, ['0:truth']);

  await page.locator('#story-options button').first().click();
  await waitForStoryStep(2, 'DAY 10 · 3/3');
  saved = await readSave();
  assert.equal(saved.truth, true);
  assert.deepEqual(saved.storyDialogueHistory, ['0:truth', '1:truth']);

  await page.locator('#story-options button').first().click();
  await page.waitForFunction(() => document.querySelector('#story-eyebrow')?.textContent?.startsWith('ENDING ·'), null, { timeout: 15000 }).catch(async error => {
    const details = await page.evaluate(() => ({
      eyebrow: document.querySelector('#story-eyebrow')?.textContent,
      buttons: [...document.querySelectorAll('#story-options button')].map(button => ({ text: button.textContent, disabled: button.disabled })),
      saved: JSON.parse(localStorage.getItem('the-last-choice-campaign-v4') || 'null')
    }));
    throw new Error(`Final conversation did not reach an ending. Browser errors: ${errors.join(' | ') || 'none'}. State: ${JSON.stringify(details)}. Original: ${error.message}`);
  });
  assert.equal((await page.locator('#story-title').textContent()).trim(), '진실 엔딩');
  assert.match((await page.locator('#story-eyebrow').textContent()).trim(), /^ENDING · 기록의 끝$/);
  const storyCopy = await page.locator('#story-copy').textContent();
  assert.match(storyCopy, /열흘 동안 모은 기록이 하나로 이어졌다/);
  assert.match(storyCopy, /발견한 핵심 단서: 8\/8/);
  assert.match(storyCopy, /아침 선택: 10\/10 · 신뢰 10 · 의심 0/);
  assert.match(storyCopy, /기록을 완성했고, 상대에게 손을 내밀었다\./);
  assert.deepEqual(errors, [], 'Browser runtime errors occurred during the truth-ending flow');

  saved = await readSave();
  assert.equal(saved.day, 10);
  assert.equal(saved.ending, 'truth');
  assert.equal(saved.choice, 'help');
  assert.equal(saved.truth, true);
  assert.equal(saved.finalConversationStarted, false);
  assert.deepEqual(saved.storyDialogueHistory, ['0:truth', '1:truth', '2:truth-final']);

  const endingHistory = await page.evaluate(key => JSON.parse(localStorage.getItem(key) || '[]'), endingHistoryKey);
  assert.equal(endingHistory.length, 1);
  assert.equal(endingHistory[0].run, 1);
  assert.equal(endingHistory[0].ending, 'truth');
  assert.equal(endingHistory[0].clues, 8);
  assert.equal(endingHistory[0].choice, 'help');
  assert.equal(endingHistory[0].trust, 10);
  assert.equal(endingHistory[0].doubt, 0);
  assert.equal(await page.evaluate(key => localStorage.getItem(key), completedRunsKey), '1');
  console.log('Truth-ending E2E passed: DAY 1–10 missions → final door puzzle → dialogue → help choice → final conversation → truth ending.');
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
