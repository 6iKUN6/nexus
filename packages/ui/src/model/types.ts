import type { HandoffState, HarnessId, PermissionOption, TaskStatus } from '@nexus/protocol';

/**
 * View models: what the screen renders. Derived from core events by
 * `buildTimeline`; never persisted, never sent back to core.
 */

export type Persona = {
  name: string;
  monogram: string;
  /** Tailwind background class (token-based). */
  tone: string;
};

export const PERSONAS: Record<HarnessId, Persona> = {
  'claude-code': { name: 'Claude Code', monogram: 'C', tone: 'bg-sys-orange' },
  codex: { name: 'Codex', monogram: 'X', tone: 'bg-sys-indigo' },
  pi: { name: 'pi', monogram: 'π', tone: 'bg-sys-purple' },
  dsh: { name: 'DeepSeek Harness', monogram: 'D', tone: 'bg-sys-teal' },
  fake: { name: 'Fake', monogram: 'F', tone: 'bg-sys-gray' },
};

export type ToolItem = {
  kind: 'tool';
  id: string;
  runId: string;
  name: string;
  detail: string;
  status: 'running' | 'ok' | 'error' | 'unknown';
  output: string | null;
  /** Set for calls made inside a sub-agent (Task); the item nests under its parent. */
  parentToolCallId: string | null;
  children: ToolItem[];
};

export type TimelineItem =
  | { kind: 'user'; id: string; at: number; text: string; queued: boolean }
  | { kind: 'agent'; id: string; at: number; runId: string; text: string; streaming: boolean }
  | {
      kind: 'thinking';
      id: string;
      at: number;
      runId: string;
      text: string;
      streaming: boolean;
    }
  | ToolItem
  | {
      kind: 'permission';
      id: string;
      runId: string;
      requestId: string;
      description: string;
      options: PermissionOption[];
      state: 'pending' | 'resolved' | 'expired';
      chosen: PermissionOption | null;
    }
  | { kind: 'failure'; id: string; runId: string; code: string; message: string }
  | {
      kind: 'delegation';
      id: string;
      at: number;
      taskId: string;
      childConversationId: string;
      goal: string;
      acceptance: string | null;
      harnessId: HarnessId;
      status: TaskStatus;
      /** Latest result summary (review) or the feedback sent back (running). */
      summary: string | null;
    }
  | {
      kind: 'handoff';
      id: string;
      at: number;
      fromHarnessId: HarnessId;
      toHarnessId: HarnessId;
      goal: string;
      /** Final state only: transient steps are never written to the log. */
      state: Extract<HandoffState, 'committed' | 'aborted' | 'needs_reconciliation'>;
      problem: string | null;
    }
  | {
      kind: 'agentMessage';
      id: string;
      at: number;
      messageId: string;
      /** `out` on the sender's log, `in` on the recipient's (D14). */
      direction: 'in' | 'out';
      peerConversationId: string;
      text: string;
    }
  | {
      kind: 'handoffRequest';
      id: string;
      at: number;
      toHarnessId: HarnessId;
      reason: string;
    }
  | { kind: 'previewRequest'; id: string; at: number; url: string }
  | { kind: 'system'; id: string; text: string };

export type RunSummary = {
  runId: string;
  startedAt: number | null;
  endedAt: number | null;
  outcome: 'running' | 'completed' | 'cancelled' | 'failed' | 'queued';
  inputTokens: number | null;
  outputTokens: number | null;
  /** Context window of the model, when the harness reports it (ADR 0023). */
  contextWindow: number | null;
  /** The model the harness actually used, when it names one. */
  model: string | null;
  /** First content token (text or thinking); TTFT = this − startedAt. */
  firstTokenAt: number | null;
  /** True when the harness numbers are estimates rather than exact counts. */
  estimated: boolean;
  /** Wall-clock duration reported by the harness, when available. */
  durationMs: number | null;
};
