import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

export const SAVE_KEY = 'the-last-choice-campaign-v4';
export const ENDING_HISTORY_KEY = 'the-last-choice-ending-history-v1';
export const COMPLETED_RUNS_KEY = 'the-last-choice-completed-runs-v1';
export const FINAL_TARGETS = ['photo', 'clock', 'note', 'mirror', 'boarded-window', 'drawer-paper', 'archive-recorder', 'archive-files'];
export const DAILY_MISSIONS = [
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

const viteBin = fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url));

/** Starts a Vite preview server and resolves when it answers HTTP requests. */
export async function startPreviewServer(outDir, port) {
  const origin = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, [viteBin, 'preview', '--outDir', outDir, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    stdio: 'ignore', env: process.env
  });
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(origin);
      if (response.ok) return { origin, stop: () => server.kill('SIGTERM') };
    } catch {}
    await delay(500);
  }
  server.kill('SIGTERM');
  throw new Error(`Preview server for ${outDir} on port ${port} did not become ready`);
}

export function launchGameBrowser() {
  return chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader']
  });
}

/** Opens a game page with an empty campaign save and collects browser runtime errors. */
export async function openGamePage(browser, origin, { initScript } = {}) {
  const page = await browser.newPage();
  if (initScript) await page.addInitScript(initScript);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin, { waitUntil: 'networkidle' });
  await page.evaluate(key => localStorage.removeItem(key), SAVE_KEY);
  return { page, errors };
}

export function readSave(page) {
  return page.evaluate(key => JSON.parse(localStorage.getItem(key) || 'null'), SAVE_KEY);
}

async function inspectThroughGameState(page, id) {
  await page.evaluate(targetId => window.__THE_LAST_CHOICE_TEST__.inspect(targetId), id);
  await page.locator('#inspect').waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('#close-inspect').click();
  await page.locator('#inspect').waitFor({ state: 'hidden', timeout: 10000 });
}

/** Records the first (trust) morning choice, completes the day mission, sleeps, and waits for the next briefing. */
export async function playBriefedDay(page, day, mission, reportDecision = 'clear') {
  await page.locator('#sleep-title').waitFor({ state: 'visible' });
  assert.match(await page.locator('#sleep-title').textContent(), new RegExp(`DAY ${String(day).padStart(2, '0')}`));
  assert.equal(await page.locator('#day-choice-options button').count(), 2);
  await page.locator('#day-choice-options button').first().click();
  await page.locator('#sleep-action').click();
  await page.locator('#sleep').waitFor({ state: 'hidden' });
  for (const id of mission) await inspectThroughGameState(page, id);
  const saved = await readSave(page);
  assert.equal(saved.day, day);
  assert.deepEqual(saved.dayInspected, mission);
  await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.attemptSleep());
  await page.locator('#sleep-title').waitFor({ state: 'visible' });
  assert.match(await page.locator('#sleep-title').textContent(), new RegExp(`DAY ${day} 완료`));
  if (day >= 2 && day <= 9) {
    await page.locator('#anomaly-report').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#sleep-action').isDisabled(), true);
    await page.locator(reportDecision === 'flagged' ? '#anomaly-flagged' : '#anomaly-clear').click();
    assert.equal(await page.locator('#sleep-action').isDisabled(), false);
  }
  await page.locator('#sleep-action').click();
  await page.locator('#sleep-title').waitFor({ state: 'visible' });
  assert.match(await page.locator('#sleep-title').textContent(), new RegExp(`DAY ${String(day + 1).padStart(2, '0')}`));
}

/** Records the DAY 10 morning choice and closes the briefing through the real UI. */
export async function beginFinalDay(page) {
  await page.locator('#sleep-title').waitFor({ state: 'visible' });
  assert.match(await page.locator('#sleep-title').textContent(), /DAY 10/);
  assert.equal(await page.locator('#day-choice-options button').count(), 2);
  await page.locator('#day-choice-options button').first().click();
  await page.locator('#sleep-action').click();
  await page.locator('#sleep').waitFor({ state: 'hidden' });
}

/** Verifies the DAY 10 eight-clue door gate and leaves the player ready to inspect the door. */
export async function passFinalDoorGate(page) {
  await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.inspect('door'));
  assert.equal(await page.locator('#puzzle').isVisible(), false);
  assert.match(await page.locator('#message').textContent(), /임무 0\/8/);
  for (const id of FINAL_TARGETS) await inspectThroughGameState(page, id);
  const saved = await readSave(page);
  assert.equal(saved.day, 10);
  assert.deepEqual(saved.dayInspected, FINAL_TARGETS);
  await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.attemptSleep());
  await page.locator('#sleep-title').waitFor({ state: 'visible' });
  assert.match(await page.locator('#sleep-title').textContent(), /마지막 날은 잠들 수 없다/);
  await page.locator('#sleep-action').click();
  await page.locator('#sleep').waitFor({ state: 'hidden' });
  return saved;
}

/** Solves the final door puzzle, reads the four dialogue lines, and stops at the first-choice panel. */
export async function solveFinalDoorPuzzle(page) {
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
}

/** Starts a clean run and plays DAY 1–10 through the real briefing, inspection, sleep, and final-day gate. */
export async function playCampaignToFinalDay(page) {
  await page.locator('#start').click();
  await page.locator('#sleep-title').waitFor({ state: 'visible' });
  assert.match(await page.locator('#sleep-title').textContent(), /DAY 01/);
  for (let day = 1; day <= 9; day += 1) {
    await playBriefedDay(page, day, DAILY_MISSIONS[day - 1]);
  }
  await beginFinalDay(page);
  return readSave(page);
}

export async function waitForStoryStep(page, step, eyebrow) {
  try {
    await page.waitForFunction(({ step, eyebrow, key }) => {
      const saved = JSON.parse(localStorage.getItem(key) || 'null');
      return saved?.storyStep === step && document.querySelector('#story-eyebrow')?.textContent?.includes(eyebrow);
    }, { step, eyebrow, key: SAVE_KEY }, { timeout: 15000 });
  } catch (error) {
    const details = await page.evaluate(key => ({
      eyebrow: document.querySelector('#story-eyebrow')?.textContent,
      buttons: [...document.querySelectorAll('#story-options button')].map(button => ({ text: button.textContent, disabled: button.disabled })),
      saved: JSON.parse(localStorage.getItem(key) || 'null')
    }), SAVE_KEY);
    throw new Error(`Final conversation did not reach step ${step}. State: ${JSON.stringify(details)}. Original: ${error.message}`);
  }
}

export async function waitForEnding(page, errors = []) {
  try {
    await page.waitForFunction(() => document.querySelector('#story-eyebrow')?.textContent?.startsWith('ENDING ·'), null, { timeout: 15000 });
  } catch (error) {
    const details = await page.evaluate(key => ({
      eyebrow: document.querySelector('#story-eyebrow')?.textContent,
      buttons: [...document.querySelectorAll('#story-options button')].map(button => ({ text: button.textContent, disabled: button.disabled })),
      saved: JSON.parse(localStorage.getItem(key) || 'null')
    }), SAVE_KEY);
    throw new Error(`Final conversation did not reach an ending. Browser errors: ${errors.join(' | ') || 'none'}. State: ${JSON.stringify(details)}. Original: ${error.message}`);
  }
}
