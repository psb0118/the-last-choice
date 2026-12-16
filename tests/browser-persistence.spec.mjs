import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const origin = 'http://127.0.0.1:4173';
const saveKey = 'the-last-choice-campaign-v4';

const server = spawn('npm', ['run', 'preview', '--', '--host', '127.0.0.1', '--port', '4173', '--strictPort'], {
  stdio: 'ignore',
  env: process.env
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
  assert.equal(ready, true, 'Vite preview server did not become ready');

  browser = await chromium.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--use-gl=angle',
      '--use-angle=swiftshader'
    ]
  });

  // Simulate a real browser reload with a previously saved mid-campaign state.
  const campaignPage = await browser.newPage();
  const campaignErrors = [];
  campaignPage.on('pageerror', error => campaignErrors.push(error.message));
  await campaignPage.goto(origin, { waitUntil: 'networkidle' });
  await campaignPage.locator('#start').waitFor({ state: 'visible' });

  const campaignSave = {
    version: 4,
    choice: 'leave',
    inspected: ['photo', 'clock', 'mirror', 'drawer-paper'],
    completedRunRecorded: false,
    storyStep: 0,
    storyChoices: ['truth'],
    storyDialogueHistory: ['0:truth'],
    inspectionCounts: { photo: 3, clock: 1, mirror: 2 },
    roomReturnCount: 2,
    truth: true,
    ending: null,
    day: 4,
    dayInspected: ['drawer-paper'],
    dailyChoices: ['1:trust', '2:doubt', '3:trust', '4:doubt'],
    trust: 4,
    doubt: 2,
    morningBriefed: true
  };
  await campaignPage.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), {
    key: saveKey,
    value: campaignSave
  });
  await campaignPage.reload({ waitUntil: 'networkidle' });
  const savedAfterReload = await campaignPage.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
  assert.deepEqual(savedAfterReload, campaignSave, 'Browser localStorage did not retain the seeded campaign save');
  const hudBeforeStart = await campaignPage.locator('#day-hud').textContent();
  assert.match(hudBeforeStart, /DAY 04 \/ 10/, `Loaded save was not reflected in the HUD before starting: ${hudBeforeStart}`);
  await campaignPage.locator('#start').click();
  assert.match(await campaignPage.locator('#day-hud').textContent(), /DAY 04 \/ 10/);
  const restoredCampaign = await campaignPage.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
  assert.deepEqual(restoredCampaign, campaignSave, 'Campaign save changed during reload/startup');
  assert.deepEqual(campaignErrors, [], 'Browser runtime errors occurred during campaign restore');

  // Verify that an unfinished final conversation returns to its saved dialogue step.
  const storyPage = await browser.newPage();
  const storyErrors = [];
  storyPage.on('pageerror', error => storyErrors.push(error.message));
  await storyPage.goto(origin, { waitUntil: 'networkidle' });
  await storyPage.locator('#start').waitFor({ state: 'visible' });

  const storySave = {
    ...campaignSave,
    choice: 'help',
    inspected: ['photo', 'clock', 'note', 'mirror', 'boarded-window', 'drawer-paper', 'archive-recorder', 'archive-files'],
    completedRunRecorded: false,
    storyStep: 2,
    storyChoices: ['truth'],
    storyDialogueHistory: ['0:truth', '1:trust'],
    truth: true,
    ending: null,
    day: 10,
    dayInspected: ['photo', 'clock', 'note', 'mirror', 'boarded-window', 'drawer-paper', 'archive-recorder', 'archive-files'],
    dailyChoices: Array.from({ length: 10 }, (_, index) => `${index + 1}:trust`),
    morningBriefed: true
  };
  await storyPage.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), {
    key: saveKey,
    value: storySave
  });
  await storyPage.reload({ waitUntil: 'networkidle' });
  await storyPage.locator('#start').click();
  await storyPage.locator('#story-eyebrow').waitFor({ state: 'visible' });
  assert.match(await storyPage.locator('#story-eyebrow').textContent(), /DAY 10 · 3\/3/);
  assert.deepEqual(storyErrors, [], 'Browser runtime errors occurred while restoring final conversation');

  console.log('Browser persistence checks passed: DAY 4 campaign state and DAY 10 final dialogue restored after reload.');
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
