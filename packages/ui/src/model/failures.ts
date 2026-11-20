/**
 * Failure classes that get a dedicated recovery path (ADR 0022). Adapter
 * error codes are not standardized, so this is a best-effort classification
 * of the harness text — it only chooses the card's copy and actions, never
 * whether a run succeeded.
 */

export type FailureKind = 'context' | 'storage' | 'other';

// Wording seen from (or expected of) the harnesses: Anthropic says "prompt is
// too long", OpenAI "context_length_exceeded"/"maximum context length",
// pi passes its model error text through in English or Chinese.
const CONTEXT_PATTERN =
  /context[_ -]?(?:length|window)|prompt is too long|too many tokens|maximum context|token limit|上下文.{0,8}(?:超|上限|限制)/i;

export function failureKind(code: string, message: string): FailureKind {
  // Core's own write failure (ADR 0012), not something the harness said.
  if (code === 'storage_error') return 'storage';
  if (/context|token/i.test(code) || CONTEXT_PATTERN.test(message)) return 'context';
  return 'other';
}
