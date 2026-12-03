import { Button, Input, Tooltip } from '@arco-design/web-react';
import {
  IconFolder,
  IconMindMapping,
  IconRecordStop,
  IconSend,
  IconSwap,
} from '@arco-design/web-react/icon';
import type { Conversation } from '@nexus/protocol';
import { PERSONAS, type RunSummary } from '../model/types';
import {
  contextPercent,
  contextTone,
  firstTokenMs,
  formatRate,
  formatSeconds,
  formatTokens,
  latestUsage,
  outputRate,
} from '../model/usage';
import { AgentAvatar } from '../workspace/AgentAvatar';

type ComposerProps = {
  conversation: Conversation;
  draft: string;
  onDraftChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  /** 'delegate' opens the delegation dialog (M3); 'handoff' opens the handoff drawer (M4). */
  onCollaboration: (kind: 'delegate' | 'handoff') => void;
  /** Runs of the open conversation; the newest usage feeds the context chip (ADR 0023). */
  runs: RunSummary[];
};

const busyStates = new Set<Conversation['state']>(['running', 'waiting_user']);

/**
 * Recipient and working directory sit above the input so a message is never
 * sent to the wrong task. Enter sends, Shift+Enter breaks the line, and Enter
 * during IME composition (Chinese input) only confirms the candidate.
 */
export function Composer(props: ComposerProps) {
  const { conversation } = props;
  const persona = PERSONAS[conversation.harnessId];
  const busy = busyStates.has(conversation.state);
  const canSend = props.draft.trim().length > 0;
  // Context and speed come from whatever the harness last reported; without a
  // window only the used tokens are shown, never a made-up percentage.
  const usage = latestUsage(props.runs);
  const percent = usage ? contextPercent(usage) : null;
  const tone = contextTone(percent);
  const latestRun = props.runs.at(-1) ?? null;
  const rate = latestRun
    ? outputRate(latestRun, latestRun.outcome === 'running' ? Date.now() : null)
    : null;
  const ttft = latestRun ? firstTokenMs(latestRun) : null;
  const toneClass = tone === 'bad' ? 'text-bad' : tone === 'warn' ? 'text-warn' : 'text-fg-3';

  return (
    <div className="shrink-0 px-6 pt-1 pb-4">
      <div className="mx-auto max-w-[780px] rounded-xl border border-line-2 bg-elevated shadow-mac focus-within:border-brand">
        <div className="flex items-center gap-3 px-3 pt-2 text-xs text-fg-3">
          <span className="flex shrink-0 items-center gap-1.5">
            发给
            <AgentAvatar agent={conversation.harnessId} size="xs" />
            <span className="font-medium text-fg-1">{persona.name}</span>
          </span>
          <Tooltip content={conversation.cwd} mini>
            <span className="flex min-w-0 items-center gap-1">
              <IconFolder />
              <span className="truncate font-mono text-[11px]">{conversation.cwd}</span>
            </span>
          </Tooltip>
          {busy && <span className="ml-auto shrink-0 text-warn">运行中 · 新消息会排队发送</span>}
        </div>

        {/* Proactive relief (ADR 0024): past 80% of the window, waiting for the
            overflow error is worse than moving work early. The hint is derived
            from the same tone thresholds as the chip and stays advisory. */}
        {tone !== null && percent !== null && (
          <div
            className={`mx-3 mt-1 flex items-center gap-1 rounded-md px-2 py-1 text-[11px] ${
              tone === 'bad' ? 'bg-bad-soft text-bad' : 'bg-warn-soft text-warn'
            }`}
          >
            <span className="min-w-0 flex-1 leading-snug">
              {tone === 'bad'
                ? `上下文已用 ${percent}%，随时可能触达模型上限导致运行失败。建议立即交接或委派，在新的上下文中继续。`
                : `上下文已用 ${percent}%，继续对话在接近模型上限。可以把后续工作交接出去，或把新任务委派给子会话。`}
            </span>
            <Button size="mini" type="text" onClick={() => props.onCollaboration('handoff')}>
              交接
            </Button>
            <Button size="mini" type="text" onClick={() => props.onCollaboration('delegate')}>
              委派
            </Button>
          </div>
        )}

        <Input.TextArea
          value={props.draft}
          onChange={props.onDraftChange}
          autoSize={{ minRows: 2, maxRows: 8 }}
          placeholder={`给 ${persona.name} 发消息…`}
          aria-label="消息"
          className="border-none bg-transparent px-3 shadow-none"
          onKeyDown={(event: React.KeyboardEvent<HTMLTextAreaElement>) => {
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            if (canSend) props.onSend();
          }}
        />

        <div className="flex items-center gap-1 px-2 pb-2">
          <Tooltip content="把一部分工作委派给另一个 Agent 的子会话" mini>
            <Button
              size="small"
              type="text"
              icon={<IconMindMapping />}
              onClick={() => props.onCollaboration('delegate')}
            >
              委派
            </Button>
          </Tooltip>
          <Tooltip content="停止当前 Agent，把任务交给另一个 Agent 在同一目录继续" mini>
            <Button
              size="small"
              type="text"
              icon={<IconSwap />}
              onClick={() => props.onCollaboration('handoff')}
            >
              交接
            </Button>
          </Tooltip>
          {usage && (
            <Tooltip
              mini
              content={
                <div className="flex flex-col gap-0.5 text-[11px]">
                  {usage.model && <span>模型：{usage.model}</span>}
                  <span>
                    本轮输入：{usage.inputTokens.toLocaleString()} tokens
                    {usage.estimated ? '（估算）' : ''}
                  </span>
                  {usage.contextWindow !== null && (
                    <span>窗口：{usage.contextWindow.toLocaleString()} tokens</span>
                  )}
                  {rate !== null && (
                    <span>
                      输出速率：{formatRate(rate)}
                      {latestRun?.outcome === 'running' ? '（约）' : ''}
                    </span>
                  )}
                  {ttft !== null && <span>首 token：{formatSeconds(ttft)}</span>}
                </div>
              }
            >
              <span className={`ml-2 min-w-0 shrink truncate text-[11px] ${toneClass}`}>
                {percent !== null && usage.contextWindow !== null
                  ? `上下文 ${percent}% · ${formatTokens(usage.inputTokens)} / ${formatTokens(usage.contextWindow)}`
                  : `已用 ${formatTokens(usage.inputTokens)} tokens`}
              </span>
            </Tooltip>
          )}
          <span className="ml-auto pr-2 text-[11px] text-fg-4">⏎ 发送 · ⇧⏎ 换行</span>
          {busy && (
            <Button size="small" status="danger" icon={<IconRecordStop />} onClick={props.onStop}>
              停止
            </Button>
          )}
          <Button
            size="small"
            type="primary"
            icon={<IconSend />}
            disabled={!canSend}
            onClick={props.onSend}
          >
            {busy ? '排队发送' : '发送'}
          </Button>
        </div>
      </div>
    </div>
  );
}
