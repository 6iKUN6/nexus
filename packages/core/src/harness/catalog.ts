import type { HarnessId } from '@nexus/protocol';

export type HarnessDefinition = {
  id: HarnessId;
  displayName: string;
  binaryName: string;
  versionArgs: string[];
  /**
   * CLI version the contract tests / probes ran against (see the contract test
   * headers and probes/MATRIX.md). The UI flags any other installed version as
   * an unverified combination. Null when nothing has been verified yet.
   */
  verifiedVersion: string | null;
  /**
   * Install/upgrade command shown for the user to copy and run themselves.
   * Nexus never installs or upgrades harnesses on its own.
   */
  installCommand: string | null;
};

/** Harnesses detected on startup. Order is the display order. */
export const HARNESS_CATALOG: readonly HarnessDefinition[] = [
  {
    id: 'claude-code',
    displayName: 'Claude Code',
    binaryName: 'claude',
    versionArgs: ['--version'],
    // Claude Agent SDK 0.3.319, contract-tested against CLI 2.1.319.
    verifiedVersion: '2.1.319',
    installCommand: 'npm install -g @anthropic-ai/claude-code',
  },
  {
    id: 'codex',
    displayName: 'Codex',
    binaryName: 'codex',
    versionArgs: ['--version'],
    // Contract-tested against codex-cli 0.154.0 (app-server JSON-RPC).
    verifiedVersion: '0.154.0',
    installCommand: 'npm install -g @openai/codex',
  },
  {
    id: 'pi',
    displayName: 'pi',
    binaryName: 'pi',
    versionArgs: ['--version'],
    // Probed and contract-tested against 0.84.2 (--mode rpc).
    verifiedVersion: '0.84.2',
    installCommand: 'npm install -g @earendil-works/pi-coding-agent',
  },
  {
    id: 'dsh',
    displayName: 'DeepSeek Harness',
    binaryName: 'dsh',
    versionArgs: ['--version'],
    // Free probe only (headless --json, 2026-12-03); developer preview, no
    // contract test yet.
    verifiedVersion: '0.2.2-rc.5',
    installCommand: 'npm install -g @deepseek-ai/dsh',
  },
];

/** Display name for a harness id, including the dev-only fake harness. */
export function harnessLabel(id: HarnessId): string {
  if (id === 'fake') return 'Fake';
  return HARNESS_CATALOG.find((def) => def.id === id)?.displayName ?? id;
}
