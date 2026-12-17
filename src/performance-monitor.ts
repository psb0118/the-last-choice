export type RenderStats = {
  calls: number;
  triangles: number;
  points: number;
  lines: number;
};

export type PerformanceSample = {
  timestamp: number;
  updateMs: number;
  renderSubmitMs: number;
  renderStats: RenderStats;
};

export type PerformanceSummary = {
  samples: number;
  fps: number;
  averageFrameMs: number;
  p95FrameMs: number;
  averageUpdateMs: number;
  averageRenderSubmitMs: number;
  drawCalls: number;
  triangles: number;
};

type PerformanceMonitorOptions = {
  enabled: boolean;
  windowMs?: number;
  log?: (summary: PerformanceSummary) => void;
};

export function createPerformanceMonitor({
  enabled,
  windowMs = 10_000,
  log = summary => console.info('[THE LAST CHOICE] 성능 측정', summary),
}: PerformanceMonitorOptions) {
  let windowStartedAt: number | null = null;
  let previousFrameAt: number | null = null;
  let frameIntervals: number[] = [];
  let updateTimes: number[] = [];
  let renderSubmitTimes: number[] = [];
  let latestRenderStats: RenderStats = { calls: 0, triangles: 0, points: 0, lines: 0 };

  function recordFrame(sample: PerformanceSample): PerformanceSummary | null {
    if (!enabled) return null;
    if (windowStartedAt === null) windowStartedAt = sample.timestamp;
    if (previousFrameAt !== null) frameIntervals.push(Math.max(0, sample.timestamp - previousFrameAt));
    previousFrameAt = sample.timestamp;
    updateTimes.push(Math.max(0, sample.updateMs));
    renderSubmitTimes.push(Math.max(0, sample.renderSubmitMs));
    latestRenderStats = { ...sample.renderStats };

    if (sample.timestamp - windowStartedAt < windowMs || frameIntervals.length === 0) return null;

    const sortedIntervals = [...frameIntervals].sort((a, b) => a - b);
    const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
    const summary: PerformanceSummary = {
      samples: frameIntervals.length,
      fps: frameIntervals.length * 1000 / (sample.timestamp - windowStartedAt),
      averageFrameMs: average(frameIntervals),
      p95FrameMs: sortedIntervals[Math.min(sortedIntervals.length - 1, Math.ceil(sortedIntervals.length * 0.95) - 1)],
      averageUpdateMs: average(updateTimes),
      averageRenderSubmitMs: average(renderSubmitTimes),
      drawCalls: latestRenderStats.calls,
      triangles: latestRenderStats.triangles,
    };
    log(summary);
    windowStartedAt = sample.timestamp;
    previousFrameAt = sample.timestamp;
    frameIntervals = [];
    updateTimes = [];
    renderSubmitTimes = [];
    return summary;
  }

  return { enabled, recordFrame };
}
