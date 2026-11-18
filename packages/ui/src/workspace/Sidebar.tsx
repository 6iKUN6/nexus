import { Button, Input, Tooltip } from '@arco-design/web-react';
import { IconDownload, IconPlus, IconSearch, IconSettings } from '@arco-design/web-react/icon';
import type { Conversation, TaskStatus } from '@nexus/protocol';
import { type Ref, useState } from 'react';
import { NexusMark } from '../brand/NexusMark';
import { AgentAvatar } from './AgentAvatar';
import { StatusIcon } from './StatusLabel';

type SidebarProps = {
  conversations: Conversation[];
  activeId: string | null;
  unread: (conversation: Conversation) => boolean;
  onOpen: (id: string) => void;
  onNew: () => void;
  /** Delegated tasks awaiting the user, keyed by parent conversation (M3). */
  taskInbox: ReadonlyArray<{ conversationId: string; status: TaskStatus }>;
  /** Opens the settings modal (appearance, MCP servers, harness management). */
  onOpenSettings: () => void;
  searchRef: Ref<HTMLInputElement>;
  exporting: boolean;
  onExportDiagnostics: () => void;
};

const relative = (at: number) => {
  const date = new Date(at);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) {
    return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  }
  return date.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' });
};

export function Sidebar(props: SidebarProps) {
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const filtered = props.conversations.filter(
    (c) =>
      !needle || c.title.toLowerCase().includes(needle) || c.cwd.toLowerCase().includes(needle),
  );
  // Inbox: anything that needs the user — permission prompts, failures, and
  // delegated tasks awaiting acceptance. A parent in the task inbox is idle
  // itself, so the two sets don't overlap; both are listed.
  const inbox = props.conversations.filter(
    (c) => c.state === 'waiting_user' || c.state === 'failed',
  );
  const taskRows = props.taskInbox.flatMap((item) => {
    const conversation = props.conversations.find((c) => c.id === item.conversationId);
    return conversation ? [{ item, conversation }] : [];
  });
  const inboxCount = inbox.length + taskRows.length;

  return (
    <aside className="flex h-full w-[264px] shrink-0 flex-col border-r border-line-2 bg-sidebar">
      {/* Title bar: traffic lights sit on the left (~80px), brand on the right. Draggable. */}
      <div className="flex h-11 shrink-0 items-center justify-end gap-1.5 pr-4 [-webkit-app-region:drag]">
        <NexusMark size={15} className="text-brand-mark" />
        <span className="text-[13px] font-semibold tracking-tight text-brand-mark">Nexus</span>
      </div>

      <div className="flex flex-col gap-2.5 px-3 pb-2">
        <div className="flex gap-2">
          <Input
            ref={props.searchRef as never}
            size="small"
            allowClear
            value={query}
            onChange={setQuery}
            prefix={<IconSearch />}
            suffix={<span className="text-[11px] text-fg-4">⌘K</span>}
            placeholder="搜索会话"
            aria-label="搜索会话"
          />
          <Tooltip content="新会话 ⌘T" mini>
            <Button size="small" icon={<IconPlus />} aria-label="新会话" onClick={props.onNew} />
          </Tooltip>
        </div>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-2" aria-label="会话">
        {
          <>
            {inboxCount > 0 && (
              <>
                <SectionTitle count={inboxCount}>待我处理</SectionTitle>
                {inbox.map((c) => (
                  <SidebarRow
                    key={`inbox-${c.id}`}
                    selected={false}
                    onClick={() => props.onOpen(c.id)}
                  >
                    <span
                      className={`mt-0.5 size-1.5 shrink-0 self-start rounded-full ${c.state === 'failed' ? 'bg-bad' : 'bg-warn'}`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium text-fg-1">
                        {c.state === 'failed' ? '运行失败' : '等待授权'} · {c.title}
                      </span>
                      <span className="block truncate text-xs text-fg-3">{c.preview}</span>
                    </span>
                  </SidebarRow>
                ))}
                {taskRows.map(({ item, conversation }) => (
                  <SidebarRow
                    key={`task-${item.conversationId}`}
                    selected={false}
                    onClick={() => props.onOpen(item.conversationId)}
                  >
                    <span
                      className={`mt-0.5 size-1.5 shrink-0 self-start rounded-full ${item.status === 'failed' ? 'bg-bad' : 'bg-warn'}`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium text-fg-1">
                        {item.status === 'failed' ? '子任务失败' : '子任务待验收'} ·{' '}
                        {conversation.title}
                      </span>
                      <span className="block truncate text-xs text-fg-3">
                        {conversation.preview}
                      </span>
                    </span>
                  </SidebarRow>
                ))}
              </>
            )}

            <SectionTitle>最近会话</SectionTitle>
            {filtered.map((conversation) => (
              <ConversationRow
                key={conversation.id}
                conversation={conversation}
                unread={props.unread(conversation)}
                selected={conversation.id === props.activeId}
                onClick={() => props.onOpen(conversation.id)}
              />
            ))}
            {filtered.length === 0 && (
              <p className="px-2 py-4 text-center text-xs text-fg-3">
                {props.conversations.length === 0 ? '还没有会话，点 + 新建' : '没有匹配的会话'}
              </p>
            )}
          </>
        }
      </nav>

      <footer className="flex shrink-0 items-center justify-between border-t border-line-1 px-3 py-2">
        <Tooltip content="设置 ⌘," mini>
          <Button
            size="small"
            type="text"
            icon={<IconSettings />}
            aria-label="设置"
            onClick={props.onOpenSettings}
          >
            设置
          </Button>
        </Tooltip>
        <Tooltip content="导出脱敏后的诊断包，用于反馈问题">
          <Button
            size="mini"
            type="text"
            loading={props.exporting}
            icon={<IconDownload />}
            aria-label="导出诊断包"
            onClick={props.onExportDiagnostics}
          />
        </Tooltip>
      </footer>
    </aside>
  );
}

function SectionTitle({
  children,
  count,
  className = 'px-2',
}: {
  children: React.ReactNode;
  count?: number;
  className?: string;
}) {
  return (
    <h3
      className={`m-0 flex items-center gap-1.5 pt-3 pb-1 text-[11px] font-semibold text-fg-3 ${className}`}
    >
      {children}
      {count ? (
        <span className="rounded-full bg-warn px-1.5 text-[10px] leading-4 text-on-accent">
          {count}
        </span>
      ) : null}
    </h3>
  );
}

/** A sidebar navigation row: an Arco text button reshaped into a list item. */
function SidebarRow({
  selected,
  onClick,
  children,
  indent = false,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
  indent?: boolean;
}) {
  return (
    <Button
      long
      type="text"
      aria-current={selected ? 'page' : undefined}
      onClick={onClick}
      className={`flex h-auto items-center justify-start gap-2 rounded-md px-2 py-1.5 text-left font-normal text-fg-1 ${
        indent ? 'ml-5 w-[calc(100%-1.25rem)]' : ''
      } ${selected ? 'bg-tint-3 hover:bg-tint-3' : 'bg-transparent hover:bg-tint-2'}`}
    >
      {children}
    </Button>
  );
}

function ConversationRow({
  conversation,
  selected,
  unread,
  onClick,
}: {
  conversation: Conversation;
  selected: boolean;
  unread: boolean;
  onClick: () => void;
}) {
  return (
    <SidebarRow selected={selected} onClick={onClick}>
      <span className="relative">
        <AgentAvatar agent={conversation.harnessId} />
        <span className="absolute -right-0.5 -bottom-0.5 flex size-3 items-center justify-center rounded-full bg-elevated text-[10px]">
          <StatusIcon state={conversation.state} />
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-1">
          <span
            className={`truncate text-[13px] text-fg-1 ${unread ? 'font-semibold' : 'font-medium'}`}
          >
            {conversation.title}
          </span>
          <span className="ml-auto shrink-0 text-[11px] text-fg-3">
            {relative(conversation.updatedAt)}
          </span>
        </span>
        <span className="flex items-center gap-1">
          <span className="truncate text-xs text-fg-3">{conversation.preview}</span>
          {unread && (
            <span className="ml-auto size-2 shrink-0 rounded-full bg-brand">
              <span className="sr-only">有未读</span>
            </span>
          )}
        </span>
      </span>
    </SidebarRow>
  );
}
