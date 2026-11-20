import { describe, expect, it } from 'vitest';
import { agentEventSchema } from './events';

describe('usage.updated', () => {
  it('keeps logs written before ADR 0023 parseable', () => {
    // Persisted events are re-validated when a conversation is loaded; the
    // fields added by ADR 0023 must default instead of failing the load.
    const parsed = agentEventSchema.parse({
      type: 'usage.updated',
      runId: 'r1',
      inputTokens: 10,
      outputTokens: 20,
      estimated: false,
    });
    expect(parsed).toMatchObject({ contextWindow: null, model: null });
  });

  it('carries the model and window when the adapter reports them', () => {
    const parsed = agentEventSchema.parse({
      type: 'usage.updated',
      runId: 'r1',
      inputTokens: 32000,
      outputTokens: 480,
      contextWindow: 200000,
      model: 'gpt-6-astra',
      estimated: false,
    });
    expect(parsed).toMatchObject({ contextWindow: 200000, model: 'gpt-6-astra' });
  });
});
