import type { AgentEvent, StopReason } from '@nexus/protocol';

/**
 * Pure translation from Claude Agent SDK messages to Nexus AgentEvents.
 * Shapes were verified against recorded `stream-json` output of
 * claude 2.1.319 (fixtures/*.jsonl), which is the same message format the SDK
 * yields. Text comes only from stream deltas (assistant messages carry empty
 * text when partial messages are on); tool calls come from assistant
 * `tool_use` blocks and their results from user `tool_result` blocks.
 *
 * Input is typed loosely on purpose: the SDK union is large, and anything we
 * don't recognise is ignored rather than failing the run.
 */

type Json = Record<string, unknown>;

export type MapperState = {
  runId: string;
  /** tool_use id → tool name, for pairing results. */
  tools: Map<string, string>;
  /** Set by an assistant message `error` field; used if the run then fails. */
  assistantError: string | null;
  terminal: boolean;
};

export function createMapperState(runId: string): MapperState {
  return { runId, tools: new Map(), assistantError: null, terminal: false };
}

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// Generous enough for a readable trace (full commands, diffs, tool output);
// the UI collapses long payloads instead of the adapter dropping them.
const MAX_SUMMARY = 2000;
const MAX_INPUT = 2000;

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** Prompt tokens of one turn: input + cache reads + cache writes (ADR 0023). */
function promptTokens(usage: Json): number | null {
  const parts = [
    usage.input_tokens,
    usage.cache_creation_input_tokens,
    usage.cache_read_input_tokens,
  ].filter((part): part is number => typeof part === 'number');
  if (parts.length === 0) return null;
  return parts.reduce((sum, part) => sum + part, 0);
}

/** Keeps the fields a human needs to recognise the call; large payloads are cut. */
export function summarizeToolInput(input: unknown): unknown {
  if (!isObject(input)) return input ?? null;
  const picked: Json = {};
  for (const key of ['file_path', 'path', 'command', 'pattern', 'url', 'description', 'query']) {
    if (typeof input[key] === 'string') picked[key] = truncate(input[key], MAX_INPUT);
  }
  if (Object.keys(picked).length > 0) return picked;
  const json = JSON.stringify(input);
  return json.length > MAX_INPUT ? { preview: truncate(json, MAX_INPUT) } : input;
}

function toolResultText(content: unknown): string | null {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    const text = content
      .map((part) => (isObject(part) && typeof part.text === 'string' ? part.text : ''))
      .filter(Boolean)
      .join('\n');
    return text || null;
  }
  return null;
}

function mapStopReason(reason: unknown): StopReason {
  switch (reason) {
    case 'end_turn':
    case 'stop_sequence':
    case 'tool_use':
      return 'end_turn';
    case 'max_tokens':
      return 'max_tokens';
    case 'refusal':
      return 'refused';
    default:
      return 'other';
  }
}

export function mapSdkMessage(message: unknown, state: MapperState): AgentEvent[] {
  if (!isObject(message) || state.terminal) return [];
  const { runId } = state;
  // Sub-agent (Task) traffic carries parent_tool_use_id: tool calls are kept
  // and nested under the parent call, sub-agent text stays out of the main
  // timeline (the Task result carries its summary), like the CLI does.
  const parent = typeof message.parent_tool_use_id === 'string' ? message.parent_tool_use_id : null;

  switch (message.type) {
    case 'stream_event': {
      const event = message.event;
      if (!isObject(event) || event.type !== 'content_block_delta') return [];
      const delta = event.delta;
      if (!isObject(delta)) return [];
      if (delta.type === 'thinking_delta' && typeof delta.thinking === 'string') {
        return delta.thinking
          ? [{ type: 'thinking.delta', runId, text: delta.thinking, parentToolCallId: parent }]
          : [];
      }
      // Sub-agent prose is not inlined in the main timeline.
      if (parent !== null) return [];
      if (delta.type === 'text_delta' && typeof delta.text === 'string') {
        return delta.text ? [{ type: 'text.delta', runId, text: delta.text }] : [];
      }
      return [];
    }

    case 'assistant': {
      if (typeof message.error === 'string') state.assistantError = message.error;
      const inner = isObject(message.message) ? message.message : null;
      const content = inner?.content ?? null;
      const events: AgentEvent[] = [];
      if (Array.isArray(content)) {
        for (const block of content) {
          if (!isObject(block) || block.type !== 'tool_use') continue;
          const toolCallId = String(block.id ?? '');
          const name = String(block.name ?? 'tool');
          if (!toolCallId || state.tools.has(toolCallId)) continue;
          state.tools.set(toolCallId, name);
          events.push({
            type: 'tool.started',
            runId,
            toolCallId,
            name,
            input: summarizeToolInput(block.input),
            parentToolCallId: parent,
          });
        }
      }
      // Per-turn usage (ADR 0023): the prompt side is what the context holds.
      // Sub-agent messages report their own window, so they never move the
      // main conversation's number.
      if (parent === null && inner) {
        const usage = isObject(inner.usage) ? inner.usage : null;
        if (usage) {
          const input = promptTokens(usage);
          const output = typeof usage.output_tokens === 'number' ? usage.output_tokens : null;
          if (input !== null || output !== null) {
            events.push({
              type: 'usage.updated',
              runId,
              inputTokens: input,
              outputTokens: output,
              contextWindow: null,
              model: typeof inner.model === 'string' ? inner.model : null,
              estimated: false,
            });
          }
        }
      }
      return events;
    }

    case 'user': {
      const content = isObject(message.message) ? message.message.content : null;
      if (!Array.isArray(content)) return [];
      const events: AgentEvent[] = [];
      for (const block of content) {
        if (!isObject(block) || block.type !== 'tool_result') continue;
        const toolCallId = String(block.tool_use_id ?? '');
        if (!state.tools.has(toolCallId)) continue;
        const text = toolResultText(block.content);
        events.push({
          type: 'tool.completed',
          runId,
          toolCallId,
          status: block.is_error === true ? 'error' : 'ok',
          summary: text === null ? null : truncate(text.trim(), MAX_SUMMARY),
        });
      }
      return events;
    }

    case 'result': {
      state.terminal = true;
      const events: AgentEvent[] = [];
      const usage = message.usage;
      if (isObject(usage)) {
        // The result is the only place the window appears; assistant messages
        // carry the per-turn tokens. modelUsage is keyed by model id.
        const modelUsage = isObject(message.modelUsage) ? message.modelUsage : null;
        let contextWindow: number | null = null;
        let model: string | null = null;
        if (modelUsage) {
          const [key, entry] =
            Object.entries(modelUsage).find(([, value]) => isObject(value)) ?? [];
          if (key !== undefined && isObject(entry)) {
            model = typeof entry.canonicalModel === 'string' ? entry.canonicalModel : key;
            contextWindow = typeof entry.contextWindow === 'number' ? entry.contextWindow : null;
          }
        }
        events.push({
          type: 'usage.updated',
          runId,
          inputTokens: promptTokens(usage),
          outputTokens: typeof usage.output_tokens === 'number' ? usage.output_tokens : null,
          contextWindow,
          model,
          estimated: false,
        });
      }
      if (message.subtype === 'success' && message.is_error !== true) {
        events.push({
          type: 'run.completed',
          runId,
          stopReason: mapStopReason(message.stop_reason),
          durationMs: typeof message.duration_ms === 'number' ? message.duration_ms : null,
        });
        return events;
      }
      const errors = Array.isArray(message.errors) ? message.errors.map(String) : [];
      const resultText = typeof message.result === 'string' ? message.result : '';
      events.push({
        type: 'run.failed',
        runId,
        error: {
          code: state.assistantError ?? String(message.subtype ?? 'error'),
          message: truncate(errors.join('\n') || resultText || 'Claude Code 运行失败', 1000),
        },
      });
      return events;
    }

    default:
      return [];
  }
}
