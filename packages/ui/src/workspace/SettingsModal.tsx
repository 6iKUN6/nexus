import { Button, Message, Modal } from '@arco-design/web-react';
import {
  IconCopy,
  IconDown,
  IconRobot,
  IconSkin,
  IconThunderbolt,
} from '@arco-design/web-react/icon';
import type {
  Conversation,
  HarnessCapabilities,
  HarnessInfo,
  McpServerInput,
  McpServerView,
  PiExtension,
} from '@nexus/protocol';
import { useState } from 'react';
import { PERSONAS } from '../model/types';
import { checkVersion } from '../model/versionCheck';
import type { ThemePreference } from '../theme/themePreference';
import { AgentAvatar } from './AgentAvatar';
import { McpServersSection } from './McpServersSection';
import { PiExtensionsSection } from './PiExtensionsSection';
import { StatusIcon } from './StatusLabel';
import { ThemeSwitcher } from './ThemeSwitcher';

/**
 * Settings (⌘,), macOS System-Settings style: a left nav with one page per
 * concern. 外观 is the theme; MCP 工具 is the user-level MCP server pool
 * (defined once, injected wherever the harness supports it — D23); Harness
 * 管理 is a grid of compact cards that expand in place for details (status,
 * capabilities, pi extensions, owned conversations).
 */

type SettingsPage = 'appearance' | 'mcp' | 'harness';

const PAGES: Array<{ key: SettingsPage; label: string; icon: React.ReactNode }> = [
  { key: 'appearance', label: '外观', icon: <IconSkin /> },
  { key: 'mcp', label: 'MCP 工具', icon: <IconThunderbolt /> },
  { key: 'harness', label: 'Harness 管理', icon: <IconRobot /> },
];

export function SettingsModal({
  visible,
  onClose,
  theme,
  onThemeChange,
  harnesses,
  conversations,
  onOpenConversation,
  mcpServers,
  onMcpUpsert,
  onMcpRemove,
  piExtensions,
  onPiRefresh,
  onPiInstall,
  onPiRemove,
}: {
  visible: boolean;
  onClose: () => void;
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
  harnesses: HarnessInfo[] | null;
  conversations: Conversation[];
  onOpenConversation: (id: string) => void;
  mcpServers: McpServerView[];
  onMcpUpsert: (input: McpServerInput) => void;
  onMcpRemove: (id: string) => void;
  piExtensions: { extensions: PiExtension[]; piInstalled: boolean } | null;
  onPiRefresh: () => Promise<void>;
  onPiInstall: (source: string) => Promise<void>;
  onPiRemove: (source: string) => Promise<void>;
}) {
  const [page, setPage] = useState<SettingsPage>('appearance');
  const [expandedHarness, setExpandedHarness] = useState<string | null>(null);
  const visibleHarnesses = (harnesses ?? []).filter((h) => h.id !== 'dsh');
  return (
    <Modal
      title="设置"
      visible={visible}
      onCancel={onClose}
      footer={null}
      style={{ width: 720 }}
      aria-label="设置"
    >
      <div className="flex h-[430px] gap-3">
        <nav aria-label="设置导航" className="flex w-[132px] shrink-0 flex-col gap-0.5">
          {PAGES.map((p) => (
            <Button
              key={p.key}
              long
              type="text"
              aria-current={page === p.key ? 'page' : undefined}
              className={`rounded-md ${
                page === p.key ? 'bg-tint-3 text-fg-1' : 'text-fg-2 hover:bg-tint-2'
              }`}
              onClick={() => setPage(p.key)}
            >
              {/* Inner span forces full-width left alignment: Arco centers
                  button content, so utilities alone can't left-align it. */}
              <span className="flex w-full items-center gap-1.5">
                {p.icon}
                {p.label}
              </span>
            </Button>
          ))}
        </nav>
        <div className="min-w-0 flex-1 overflow-y-auto border-l border-line-1 pl-1">
          {page === 'appearance' && (
            <section aria-label="外观" className="px-2 pt-1">
              <SectionHeader>外观</SectionHeader>
              <div className="flex items-center justify-between rounded-lg border border-line-1 bg-elevated px-2.5 py-2">
                <span className="text-xs text-fg-2">主题</span>
                <ThemeSwitcher value={theme} onChange={onThemeChange} />
              </div>
            </section>
          )}

          {page === 'mcp' && (
            <>
              <p className="m-0 px-2 pt-1 text-[11px] leading-relaxed text-fg-3">
                MCP server 是全局工具池：定义一次，在会话详情里按会话勾选启用。 每行标注了哪些
                harness 支持注入。
              </p>
              <McpServersSection
                servers={mcpServers}
                harnesses={visibleHarnesses}
                onUpsert={onMcpUpsert}
                onRemove={onMcpRemove}
              />
            </>
          )}

          {page === 'harness' && (
            <section aria-label="Harness 管理" className="px-2 pt-1">
              {!harnesses ? (
                <p className="py-4 text-center text-xs text-fg-3">检测中…</p>
              ) : (
                <div className="grid grid-cols-2 items-start gap-2">
                  {visibleHarnesses.map((h) => (
                    <HarnessCard
                      key={h.id}
                      harness={h}
                      owned={conversations.filter((c) => c.harnessId === h.id)}
                      expanded={expandedHarness === h.id}
                      onToggle={() => setExpandedHarness(expandedHarness === h.id ? null : h.id)}
                      onOpenConversation={onOpenConversation}
                      piExtensions={piExtensions}
                      onPiRefresh={onPiRefresh}
                      onPiInstall={onPiInstall}
                      onPiRemove={onPiRemove}
                    />
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </Modal>
  );
}

function SectionHeader({ children }: { children: React.ReactNode }) {
  return <h3 className="m-0 px-2 pt-1 pb-1.5 text-[11px] font-semibold text-fg-3">{children}</h3>;
}

const CAPABILITY_LABELS: Array<[keyof HarnessCapabilities, string]> = [
  ['streaming', '流式'],
  ['permissions', '权限卡片'],
  ['cancel', '取消'],
  ['interrupt', '中断注入'],
  ['resume', '会话续传'],
  ['fork', '分支'],
  ['mcp', 'MCP'],
  ['usage', '用量统计'],
];

const AUTH_LABEL: Record<HarnessInfo['auth'], string> = {
  unknown: '认证状态未知',
  authenticated: '已认证',
  unauthenticated: '未认证',
};

function HarnessCard({
  harness: h,
  owned,
  expanded,
  onToggle,
  onOpenConversation,
  piExtensions,
  onPiRefresh,
  onPiInstall,
  onPiRemove,
}: {
  harness: HarnessInfo;
  owned: Conversation[];
  expanded: boolean;
  onToggle: () => void;
  onOpenConversation: (id: string) => void;
  piExtensions: { extensions: PiExtension[]; piInstalled: boolean } | null;
  onPiRefresh: () => Promise<void>;
  onPiInstall: (source: string) => Promise<void>;
  onPiRemove: (source: string) => Promise<void>;
}) {
  // Installed version vs the version the contract tests / probes verified.
  const check = checkVersion(h.version, h.verifiedVersion);
  const copyInstallCommand = () => {
    if (!h.installCommand) return;
    // Copy-only: Nexus never installs or upgrades harnesses by itself.
    void navigator.clipboard.writeText(h.installCommand).then(() => {
      Message.success('已复制安装命令，请在终端里执行');
    });
  };
  return (
    <section className={expanded ? 'col-span-2' : ''}>
      {/* One continuous card: the header toggles, the body hangs off it with
          a divider instead of floating as a second box. */}
      <div className="overflow-hidden rounded-xl border border-line-1 bg-elevated">
        <Button
          long
          type="text"
          aria-expanded={expanded}
          aria-label={`${PERSONAS[h.id].name} 详情`}
          onClick={onToggle}
          className="h-auto rounded-none px-2.5 py-2 hover:bg-tint-2"
        >
          <span className="flex w-full items-center gap-2">
            <AgentAvatar agent={h.id} size="sm" />
            <span className="flex min-w-0 flex-col items-start">
              <span className="text-[13px] font-semibold text-fg-1">{PERSONAS[h.id].name}</span>
              <span className="truncate text-[11px] font-normal text-fg-3">
                {!h.installed ? '未安装' : `${h.version ?? '已安装'} · ${AUTH_LABEL[h.auth]}`}
              </span>
            </span>
            <span className="ml-auto flex shrink-0 items-center gap-1 text-[11px] font-normal text-fg-3">
              {check.kind === 'newer' && (
                <span className="rounded bg-warn-soft px-1 py-px text-warn">未验证组合</span>
              )}
              {check.kind === 'older' && (
                <span className="rounded bg-warn-soft px-1 py-px text-warn">版本过旧</span>
              )}
              {owned.length > 0 && `${owned.length} 个会话`}
              <IconDown className={`transition-transform ${expanded ? 'rotate-180' : ''}`} />
            </span>
          </span>
        </Button>
        {expanded && (
          <div className="border-t border-line-1 px-2.5 py-2.5">
            <dl className="m-0 grid grid-cols-[52px_1fr] gap-x-2 gap-y-1 text-[11px]">
              {check.kind !== 'none' && (
                <>
                  <dt className="text-fg-3">版本验证</dt>
                  <dd className="m-0">
                    {check.kind === 'match' ? (
                      <span className="text-ok">与契约测试版本 {check.tested} 一致</span>
                    ) : (
                      <span className="text-warn">
                        {check.kind === 'newer'
                          ? `未验证组合：当前 ${h.version ?? ''}，契约测试覆盖到 ${check.tested}`
                          : `版本过旧：当前 ${h.version ?? ''}，契约测试版本为 ${check.tested}`}
                      </span>
                    )}
                  </dd>
                </>
              )}
              {(!h.installed || check.kind === 'older') && h.installCommand && (
                <>
                  <dt className="text-fg-3">安装命令</dt>
                  <dd className="m-0 flex items-center gap-1.5">
                    <code className="nx-selectable truncate font-mono text-fg-2">
                      {h.installCommand}
                    </code>
                    <Button
                      size="mini"
                      type="text"
                      icon={<IconCopy />}
                      aria-label={`复制 ${PERSONAS[h.id].name} 安装命令`}
                      onClick={copyInstallCommand}
                    />
                  </dd>
                </>
              )}
              {h.executablePath && (
                <>
                  <dt className="text-fg-3">路径</dt>
                  <dd
                    className="nx-selectable m-0 truncate font-mono text-fg-2"
                    title={h.executablePath}
                  >
                    {h.executablePath}
                  </dd>
                </>
              )}
              {h.capabilities && (
                <>
                  <dt className="text-fg-3">能力</dt>
                  <dd className="m-0 flex flex-wrap gap-1">
                    {CAPABILITY_LABELS.map(([key, label]) => (
                      <span
                        key={key}
                        className={`rounded px-1 py-px ${
                          h.capabilities?.[key]
                            ? 'bg-tint-2 text-fg-1'
                            : 'bg-tint-1 text-fg-4 line-through'
                        }`}
                      >
                        {label}
                      </span>
                    ))}
                  </dd>
                </>
              )}
            </dl>
            {h.problem && <p className="m-0 mt-1.5 text-[11px] text-warn">{h.problem}</p>}
            {(h.limitations ?? []).map((limitation) => (
              <p key={limitation} className="m-0 mt-1 text-[11px] leading-relaxed text-fg-3">
                · {limitation}
              </p>
            ))}
            {h.id === 'pi' && (
              <PiExtensionsSection
                state={piExtensions}
                onRefresh={onPiRefresh}
                onInstall={onPiInstall}
                onRemove={onPiRemove}
              />
            )}
            {owned.length > 0 && (
              <div className="mt-2 border-t border-line-1 pt-2">
                <span className="text-[11px] text-fg-3">会话</span>
                <div className="mt-1 flex flex-col gap-0.5">
                  {owned.map((c) => (
                    <Button
                      key={c.id}
                      long
                      type="text"
                      onClick={() => onOpenConversation(c.id)}
                      className="flex h-auto items-center justify-start gap-2 rounded-md px-2 py-1.5 text-left font-normal hover:bg-tint-2"
                    >
                      <StatusIcon state={c.state} />
                      <span className="truncate text-xs text-fg-2">{c.title}</span>
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
