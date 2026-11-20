import type { RunSummary } from './types';

/**
 * Presentation helpers for harness-reported usage (ADR 0023). Everything is
 * derived per render from the run summaries; nothing is stored or cached.
 */

export type ContextUsage = {
  /** Prompt tokens of the latest turn: what the next turn starts from. */
  inputTokens: number;
  outputTokens: number | null;
  contextWindow: number | null;
  model: string | null;
  estimated: boolean;
};

/**
 * The newest usage any run reported. Token counts and the window are tracked
 * separately: Claude only reports the window at the end of a run, and the
 * chip should keep showing the percentage during the next run instead of
 * falling back to a bare token count.
 */
export function latestUsage(runs: readonly RunSummary[]): ContextUsage | null {
  let latest: RunSummary | null = null;
  let inputTokens: number | null = null;
  let latestWindow: RunSummary | null = null;
  for (let index = runs.length - 1; index >= 0; index -= 1) {
    if (latest !== null && latestWindow !== null) break;
    const run = runs[index];
    if (!run) continue;
    if (latest === null && run.inputTokens !== null) {
      latest = run;
      inputTokens = run.inputTokens;
    }
    if (latestWindow === null && run.contextWindow !== null) latestWindow = run;
  }
  if (latest === null || inputTokens === null) return null;
  return {
    inputTokens,
    outputTokens: latest.outputTokens,
    contextWindow: latest.contextWindow ?? latestWindow?.contextWindow ?? null,
    model: latest.model ?? latestWindow?.model ?? null,
    estimated: latest.estimated,
  };
}

export function contextPercent(usage: ContextUsage): number | null {
  if (usage.contextWindow === null || usage.contextWindow <= 0) return null;
  return Math.round((usage.inputTokens / usage.contextWindow) * 100);
}

/** Warning levels reuse the status tokens; the caller maps them to classes. */
export function contextTone(percent: number | null): 'warn' | 'bad' | null {
  if (percent === null) return null;
  if (percent >= 95) return 'bad';
  if (percent >= 80) return 'warn';
  return null;
}

/**
 * Average generation rate: output tokens per second of the output phase.
 * The phase starts at the first token, so tool time before it is not counted.
 * A running run measures up to `now`; pass null to leave it unmeasured.
 */
export function outputRate(run: RunSummary, now: number | null = null): number | null {
  if (!run.outputTokens || run.outputTokens <= 0) return null;
  const started = run.firstTokenAt ?? run.startedAt;
  const ended = run.endedAt ?? (run.outcome === 'running' ? now : null);
  const elapsed = ended !== null && started !== null ? ended - started : (run.durationMs ?? null);
  if (elapsed === null || elapsed <= 0) return null;
  return (run.outputTokens * 1000) / elapsed;
}

/** Time from run start to the first text/thinking delta. */
export function firstTokenMs(run: RunSummary): number | null {
  if (run.startedAt === null || run.firstTokenAt === null) return null;
  return Math.max(0, run.firstTokenAt - run.startedAt);
}

export function formatTokens(tokens: number): string {
  if (tokens < 1000) return String(tokens);
  if (tokens < 1_000_000) {
    const value = tokens / 1000;
    return `${value >= 100 ? Math.round(value) : Number(value.toFixed(1))}k`;
  }
  const value = tokens / 1_000_000;
  return `${value >= 100 ? Math.round(value) : Number(value.toFixed(1))}M`;
}

export function formatRate(rate: number): string {
  return `${rate >= 100 ? Math.round(rate) : Number(rate.toFixed(1))} tok/s`;
}

export function formatSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}
