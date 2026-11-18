import type { HarnessCapabilities } from '@nexus/protocol';

/**
 * Whether a harness loads user-managed MCP servers (D23, ADR 0020). Verified
 * for Claude Code (SDK mcpServers) and Codex (thread config.mcp_servers); pi
 * has its own extension system instead, and the fake harness ignores them.
 * Keep in sync with the adapters — the settings page and the detail panel
 * both derive their MCP UI from this.
 */
export function supportsUserMcp(
  harnessId: string,
  capabilities: HarnessCapabilities | null | undefined,
): boolean {
  return (harnessId === 'claude-code' || harnessId === 'codex') && capabilities?.mcp === true;
}
