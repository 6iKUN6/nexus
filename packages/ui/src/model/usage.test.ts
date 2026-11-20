import { describe, expect, it } from 'vitest';
import type { RunSummary } from './types';
import {
  contextPercent,
  contextTone,
  firstTokenMs,
  formatRate,
  formatSeconds,
  formatTokens,
  latestUsage,
  outputRate,
} from './usage';

const run = (overrides: Partial<RunSummary>): RunSummary => ({
  runId: 'r1',
  startedAt: 0,
  endedAt: null,
  outcome: 'completed',
  inputTokens: null,
  outputTokens: null,
  contextWindow: null,
  model: null,
  firstTokenAt: null,
  estimated: false,
  durationMs: null,
  ...overrides,
});

describe('latestUsage', () => {
  it('takes the newest run that reported tokens', () => {
    const usage = latestUsage([
      run({ runId: 'a', inputTokens: 1000, model: 'old' }),
      run({ runId: 'b', inputTokens: null }),
      run({ runId: 'c', inputTokens: 32000, contextWindow: 200000, model: 'new' }),
    ]);
    expect(usage).toEqual({
      inputTokens: 32000,
      outputTokens: null,
      contextWindow: 200000,
      model: 'new',
      estimated: false,
    });
  });

  it('keeps the last known window while a newer run has not reported one', () => {
    const usage = latestUsage([
      run({ runId: 'a', inputTokens: 1000, contextWindow: 200000, model: 'known' }),
      run({ runId: 'b', inputTokens: 2500 }),
    ]);
    expect(usage).toMatchObject({
      inputTokens: 2500,
      contextWindow: 200000,
      model: 'known',
    });
  });

  it('returns null when no run reported tokens', () => {
    expect(latestUsage([])).toBeNull();
    expect(latestUsage([run({})])).toBeNull();
  });
});

describe('contextPercent and contextTone', () => {
  const usage = (inputTokens: number, contextWindow: number | null) =>
    ({ inputTokens, contextWindow }) as Parameters<typeof contextPercent>[0];

  it('rounds the share of the window and tolerates overflow', () => {
    expect(contextPercent(usage(32000, 200000))).toBe(16);
    expect(contextPercent(usage(0, 200000))).toBe(0);
    expect(contextPercent(usage(205000, 200000))).toBe(102);
  });

  it('has no percentage without a window', () => {
    expect(contextPercent(usage(32000, null))).toBeNull();
    expect(contextTone(null)).toBeNull();
  });

  it('turns warn at 80% and bad at 95%', () => {
    expect(contextTone(79)).toBeNull();
    expect(contextTone(80)).toBe('warn');
    expect(contextTone(94)).toBe('warn');
    expect(contextTone(95)).toBe('bad');
  });
});

describe('outputRate', () => {
  it('measures the output phase from the first token', () => {
    const rate = outputRate(
      run({ startedAt: 0, firstTokenAt: 2000, endedAt: 4000, outputTokens: 100 }),
    );
    expect(rate).toBe(50);
  });

  it('falls back to the harness duration', () => {
    const rate = outputRate(
      run({ startedAt: 0, endedAt: null, outputTokens: 90, durationMs: 3000 }),
    );
    expect(rate).toBe(30);
  });

  it('measures a running run up to now', () => {
    const rate = outputRate(
      run({ outcome: 'running', startedAt: 0, firstTokenAt: 1000, outputTokens: 50 }),
      3000,
    );
    expect(rate).toBe(25);
    // Without a clock it cannot be measured.
    expect(
      outputRate(run({ outcome: 'running', startedAt: 0, firstTokenAt: 1000, outputTokens: 50 })),
    ).toBeNull();
  });

  it('has no rate without output tokens or elapsed time', () => {
    expect(outputRate(run({ endedAt: 4000, outputTokens: 0 }))).toBeNull();
    expect(outputRate(run({ startedAt: 0, endedAt: null, outputTokens: 10 }))).toBeNull();
  });
});

describe('firstTokenMs', () => {
  it('is the gap between run start and the first delta', () => {
    expect(firstTokenMs(run({ startedAt: 1000, firstTokenAt: 3400 }))).toBe(2400);
  });

  it('is unknown when either side is missing', () => {
    expect(firstTokenMs(run({ startedAt: null, firstTokenAt: 3000 }))).toBeNull();
    expect(firstTokenMs(run({ startedAt: 1000, firstTokenAt: null }))).toBeNull();
  });
});

describe('formatting', () => {
  it('formats token counts compactly', () => {
    expect(formatTokens(942)).toBe('942');
    expect(formatTokens(1000)).toBe('1k');
    expect(formatTokens(1234)).toBe('1.2k');
    expect(formatTokens(258400)).toBe('258k');
    expect(formatTokens(1048576)).toBe('1M');
  });

  it('formats rates and seconds', () => {
    expect(formatRate(18.44)).toBe('18.4 tok/s');
    expect(formatRate(123.6)).toBe('124 tok/s');
    expect(formatSeconds(2405)).toBe('2.4s');
  });
});
