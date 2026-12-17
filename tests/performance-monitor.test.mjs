import test from 'node:test';
import assert from 'node:assert/strict';
import { createPerformanceMonitor } from '../src/performance-monitor.ts';

test('performance monitor stays inactive unless explicitly enabled', () => {
  const monitor = createPerformanceMonitor({ enabled: false, windowMs: 20 });
  assert.equal(monitor.recordFrame({ timestamp: 0, updateMs: 1, renderSubmitMs: 1, renderStats: { calls: 1, triangles: 2, points: 0, lines: 0 } }), null);
});

test('performance monitor reports frame pacing and CPU submission metrics by window', () => {
  const summaries = [];
  const monitor = createPerformanceMonitor({ enabled: true, windowMs: 30, log: summary => summaries.push(summary) });
  const stats = { calls: 12, triangles: 240, points: 0, lines: 0 };
  for (const timestamp of [0, 10, 20, 30]) {
    monitor.recordFrame({ timestamp, updateMs: 2, renderSubmitMs: 1, renderStats: stats });
  }
  assert.equal(summaries.length, 1);
  assert.equal(summaries[0].samples, 3);
  assert.equal(summaries[0].fps, 100);
  assert.equal(summaries[0].averageFrameMs, 10);
  assert.equal(summaries[0].p95FrameMs, 10);
  assert.equal(summaries[0].averageUpdateMs, 2);
  assert.equal(summaries[0].averageRenderSubmitMs, 1);
  assert.equal(summaries[0].drawCalls, 12);
  assert.equal(summaries[0].triangles, 240);
});

test('performance monitor starts a fresh measurement window after reporting', () => {
  const summaries = [];
  const monitor = createPerformanceMonitor({ enabled: true, windowMs: 20, log: summary => summaries.push(summary) });
  const stats = { calls: 1, triangles: 2, points: 0, lines: 0 };
  for (const timestamp of [0, 10, 20, 30, 40]) {
    monitor.recordFrame({ timestamp, updateMs: 1, renderSubmitMs: 1, renderStats: stats });
  }
  assert.equal(summaries.length, 2);
  assert.equal(summaries[1].samples, 2);
});
