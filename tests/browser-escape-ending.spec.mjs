import assert from 'node:assert/strict';
import {
  COMPLETED_RUNS_KEY, ENDING_HISTORY_KEY,
  launchGameBrowser, openGamePage, passFinalDoorGate, playCampaignToFinalDay, readSave,
  solveFinalDoorPuzzle, startPreviewServer, waitForEnding, waitForStoryStep
} from './helpers/browser-e2e.mjs';

let server;
let browser;
try {
  server = await startPreviewServer('dist-e2e', 4176);
  browser = await launchGameBrowser();
  const { page, errors } = await openGamePage(browser, server.origin);
  let saved = await playCampaignToFinalDay(page);
  assert.equal(saved.day, 10);
  assert.equal(saved.dailyChoices.length, 10);
  assert.equal(saved.trust, 10);
  assert.equal(saved.doubt, 0);

  await passFinalDoorGate(page);
  await solveFinalDoorPuzzle(page);
  saved = await readSave(page);
  assert.equal(saved.choice, null, 'The first choice must stay unrecorded until the player answers');
  assert.equal(saved.finalConversationStarted, false);
  assert.equal(saved.ending, null);

  // Step back from the door, then finish the conversation with the truth option.
  // Choosing leave keeps compassion false, so the ending resolves to escape.
  await page.locator('#choose-leave').click();
  await page.locator('#story').waitFor({ state: 'visible', timeout: 5000 });
  await page.locator('#story-eyebrow').waitFor({ state: 'visible' });
  assert.match(await page.locator('#story-eyebrow').textContent(), /DAY 10 · 1\/3/);
  saved = await readSave(page);
  assert.equal(saved.choice, 'leave');
  assert.equal(saved.finalConversationStarted, true);
  assert.equal(saved.storyStep, 0);

  await page.locator('#story-options button').first().click();
  await waitForStoryStep(page, 1, 'DAY 10 · 2/3');
  saved = await readSave(page);
  assert.equal(saved.truth, true);
  assert.deepEqual(saved.storyDialogueHistory, ['0:truth']);

  await page.locator('#story-options button').first().click();
  await waitForStoryStep(page, 2, 'DAY 10 · 3/3');
  saved = await readSave(page);
  assert.equal(saved.truth, true);
  assert.deepEqual(saved.storyDialogueHistory, ['0:truth', '1:truth']);

  await page.locator('#story-options button').first().click();
  await waitForEnding(page, errors);
  assert.equal((await page.locator('#story-title').textContent()).trim(), '탈출 엔딩');
  assert.match((await page.locator('#story-eyebrow').textContent()).trim(), /^ENDING · 문 너머$/);
  const storyCopy = await page.locator('#story-copy').textContent();
  assert.match(storyCopy, /당신은 문을 통과했다/);
  assert.doesNotMatch(storyCopy, /열흘 동안 모은 기록이 하나로 이어졌다/);
  assert.match(storyCopy, /발견한 핵심 단서: 8\/8/);
  assert.match(storyCopy, /아침 선택: 10\/10 · 신뢰 10 · 의심 0/);
  assert.match(storyCopy, /결말에 영향을 준 기록: 마지막까지 서로를 믿지 못했다\./);
  assert.deepEqual(errors, [], 'Browser runtime errors occurred during the escape-ending flow');

  saved = await readSave(page);
  assert.equal(saved.day, 10);
  assert.equal(saved.ending, 'escape');
  assert.equal(saved.choice, 'leave');
  assert.equal(saved.truth, true);
  assert.equal(saved.finalConversationStarted, false);
  assert.deepEqual(saved.storyDialogueHistory, ['0:truth', '1:truth', '2:truth-final']);

  const endingHistory = await page.evaluate(key => JSON.parse(localStorage.getItem(key) || '[]'), ENDING_HISTORY_KEY);
  assert.equal(endingHistory.length, 1);
  assert.equal(endingHistory[0].run, 1);
  assert.equal(endingHistory[0].ending, 'escape');
  assert.equal(endingHistory[0].clues, 8);
  assert.equal(endingHistory[0].choice, 'leave');
  assert.equal(endingHistory[0].trust, 10);
  assert.equal(endingHistory[0].doubt, 0);
  assert.equal(await page.evaluate(key => localStorage.getItem(key), COMPLETED_RUNS_KEY), '1');
  console.log('Escape-ending E2E passed: DAY 1–10 missions → final door puzzle → dialogue → leave choice → final conversation → escape ending.');
} finally {
  if (browser) await browser.close();
  if (server) server.stop();
}
