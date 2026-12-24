import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import {
  DAILY_MISSIONS, launchGameBrowser, openGamePage, playBriefedDay, readSave, startPreviewServer
} from './helpers/browser-e2e.mjs';

async function inspectWithBridge(page, id) {
  await page.evaluate(targetId => window.__THE_LAST_CHOICE_TEST__.inspect(targetId), id);
  await page.locator('#inspect').waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('#close-inspect').click();
  await page.locator('#inspect').waitFor({ state: 'hidden', timeout: 10000 });
}

async function walkTo(page, x, z, tolerance = 0.45, timeout = 120000) {
  await page.evaluate(([targetX, targetZ]) => window.__THE_LAST_CHOICE_TEST__.facePoint(targetX, targetZ), [x, z]);
  await page.keyboard.down('Shift');
  await page.keyboard.down('KeyW');
  try {
    await page.waitForFunction(({ targetX, targetZ, tolerance }) => {
      const player = window.__THE_LAST_CHOICE_TEST__.playerState();
      return Math.hypot(player.x - targetX, player.z - targetZ) <= tolerance;
    }, { targetX: x, targetZ: z, tolerance }, { timeout });
  } catch (error) {
    const debug = await page.evaluate(() => ({
      player: window.__THE_LAST_CHOICE_TEST__.playerState(),
      diagnostics: window.__THE_LAST_CHOICE_TEST__.anomalyDiagnostics(),
      visiblePanels: [...document.querySelectorAll('.panel:not(.hidden)')].map(panel => panel.id)
    }));
    throw new Error(`Could not reach (${x}, ${z}): ${JSON.stringify(debug)}`, { cause: error });
  } finally {
    await page.keyboard.up('KeyW');
    await page.keyboard.up('Shift');
  }
}

let server;
let browser;
try {
  server = await startPreviewServer('dist-e2e', 4178);
  browser = await launchGameBrowser();
  const { page, errors } = await openGamePage(browser, server.origin);

  // DAY 1 records the baseline and never asks for an anomaly report.
  await page.locator('#start').click();
  await page.locator('#sleep-title').waitFor({ state: 'visible' });
  assert.match(await page.locator('#sleep-title').textContent(), /DAY 01/);
  assert.equal(await page.locator('#anomaly-report').isVisible(), false);
  await playBriefedDay(page, 1, DAILY_MISSIONS[0]);
  let saved = await readSave(page);
  assert.equal(saved.day, 2);
  assert.equal(saved.anomalyReports, undefined);

  // DAY 2 requires a report before sleep, and the explicit choice persists across reload.
  await page.locator('#day-choice-options button').first().click();
  await page.locator('#sleep-action').click();
  await page.locator('#sleep').waitFor({ state: 'hidden' });
  for (const id of DAILY_MISSIONS[1]) await inspectWithBridge(page, id);
  await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.attemptSleep());
  await page.locator('#anomaly-report').waitFor({ state: 'visible' });
  assert.match(await page.locator('#sleep-title').textContent(), /DAY 2 완료/);
  assert.equal(await page.locator('#sleep-action').isDisabled(), true);
  assert.match(await page.locator('#anomaly-report-status').textContent(), /보고해야/);
  await page.locator('#anomaly-flagged').click();
  assert.equal(await page.locator('#anomaly-flagged').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#sleep-action').isDisabled(), false);
  saved = await readSave(page);
  assert.deepEqual(saved.anomalyReports, ['2:flagged']);

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#start').click();
  await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.attemptSleep());
  await page.locator('#anomaly-report').waitFor({ state: 'visible' });
  assert.match(await page.locator('#sleep-title').textContent(), /DAY 2 완료/);
  assert.equal(await page.locator('#anomaly-flagged').getAttribute('aria-pressed'), 'true');
  assert.match(await page.locator('#anomaly-report-status').textContent(), /이상 있음/);
  await page.locator('#anomaly-clear').click();
  saved = await readSave(page);
  assert.deepEqual(saved.anomalyReports, ['2:clear']);
  await page.locator('#sleep-action').click();
  await page.locator('#sleep-title').waitFor({ state: 'visible' });
  assert.match(await page.locator('#sleep-title').textContent(), /DAY 03/);

  // DAY 3: the missed DAY 2 mirror carries over as a persistent silhouette and notebook record.
  await page.locator('#day-choice-options button').first().click();
  await page.locator('#sleep-action').click();
  await page.locator('#sleep').waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.pointerLockElement !== null && window.__THE_LAST_CHOICE_TEST__.playerState().locked, null, { timeout: 5000 });
  await page.waitForFunction(() => {
    const diagnostics = window.__THE_LAST_CHOICE_TEST__.anomalyDiagnostics();
    return diagnostics.carryover === 'mirror'
      && diagnostics.mirrorSilhouetteVisible
      && diagnostics.safeZoneState === 'protected'
      && diagnostics.inArchiveSafeZone === false;
  }, null, { timeout: 5000 });

  await page.keyboard.press('KeyN');
  await page.locator('#notebook').waitFor({ state: 'visible' });
  const notebookText = await page.locator('#notebook-list').textContent();
  assert.match(notebookText ?? '', /기준 상태/);
  assert.match(notebookText ?? '', /정상 규칙/);
  assert.match(notebookText ?? '', /이상 보고 기록/);
  assert.match(notebookText ?? '', /DAY 02/);
  assert.match(notebookText ?? '', /이상 없음/);
  assert.doesNotMatch(notebookText ?? '', /정답|일치|불일치/);
  await page.locator('#notebook-close').click();
  await page.locator('#notebook').waitFor({ state: 'hidden' });
  if (await page.locator('#pause').isVisible().catch(() => false)) await page.locator('#resume').click();
  await page.waitForFunction(() => document.pointerLockElement !== null && window.__THE_LAST_CHOICE_TEST__.playerState().locked, null, { timeout: 5000 });
  await delay(150);

  // Walk through the corridor: the scheduled DAY 3 shadow appears, then the archive protects the player.
  const shadowAppeared = page.waitForFunction(() => window.__THE_LAST_CHOICE_TEST__.anomalyDiagnostics().corridorShadowVisible, null, { timeout: 160000 });
  await walkTo(page, 0, -10, 0.35, 150000);
  await shadowAppeared;
  await walkTo(page, 4.4, -9.9, 0.45, 60000);
  const archiveDiagnostics = await page.evaluate(() => window.__THE_LAST_CHOICE_TEST__.anomalyDiagnostics());
  assert.equal(archiveDiagnostics.inArchiveSafeZone, true);
  assert.equal(archiveDiagnostics.safeZoneState, 'protected');
  assert.equal(archiveDiagnostics.safeZoneCalm, true);
  assert.equal(archiveDiagnostics.carryover, 'mirror');
  assert.equal(archiveDiagnostics.archivePresenceVisible, false);
  assert.deepEqual(errors, [], 'Browser runtime errors occurred during anomaly report, aftermath, and safe-zone flow');
  console.log('Anomaly report flow passed: baseline → report gating → reload restore → missed mirror aftermath → notebook → DAY 3 schedule → archive safe zone.');
} finally {
  if (browser) await browser.close();
  if (server) server.stop();
}
