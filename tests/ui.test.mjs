import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('start screen explains the ten-day campaign, controls, platform, and local save', async () => {
  const ui = await readFile(new URL('../src/ui.ts', import.meta.url), 'utf8');
  assert.match(ui, /열흘 동안 방과 복도/);
  assert.match(ui, /여덟 가지 핵심 흔적/);
  assert.match(ui, /N 진행도/);
  assert.match(ui, /모바일 조작은 지원하지 않습니다/);
  assert.match(ui, /현재 브라우저에 저장됩니다/);
});

test('sleep panel includes the anomaly report controls', async () => {
  const ui = await readFile(new URL('../src/ui.ts', import.meta.url), 'utf8');
  assert.match(ui, /id="anomaly-report"/);
  assert.match(ui, /id="anomaly-clear"[^>]*>이상 없음</);
  assert.match(ui, /id="anomaly-flagged"[^>]*>이상 있음</);
});

test('intro panels remain scrollable on short and narrow screens', async () => {
  const css = await readFile(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(css, /max-height: min\(88vh, 760px\)/);
  assert.match(css, /@media \(max-height: 620px\)/);
  assert.match(css, /@media \(max-width: 560px\)/);
});

test('README describes the current campaign and does not present desktop packaging as released', async () => {
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');
  assert.match(readme, /Ten-day campaign/);
  assert.match(readme, /Mobile touch controls are not implemented/);
  assert.match(readme, /not a currently released Windows executable/);
  assert.match(readme, /local storage/);
});
