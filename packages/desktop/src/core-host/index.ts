import { join } from 'node:path';
import { createClaudeAdapter } from '@nexus/adapter-claude';
import { createCodexAdapter } from '@nexus/adapter-codex';
import { createFakeAdapter, type FakeStep } from '@nexus/adapter-fake';
import { createPiAdapter } from '@nexus/adapter-pi';
import { createCore } from '@nexus/core';
import type { AgentAdapter, HarnessId, RpcPort } from '@nexus/protocol';
import type { MessagePortMain } from 'electron';

/**
 * Entry of the core utility process. Thin glue only: it picks adapters,
 * adapts Electron MessagePortMain to the transport-agnostic RpcPort and hands
 * ports to core.
 */

const dataDir = process.env.NEXUS_DATA_DIR;
if (!dataDir) throw new Error('NEXUS_DATA_DIR is not set');

/** Development harness: exercises streaming, tools and permissions without spending quota. */
const demoScript = (prompt: string): FakeStep[] =>
  prompt.includes('触发上下文失败')
    ? [
        { kind: 'text', text: '好的，我整理一下思路。' },
        // Mirrors a real overflow (Claude/Codex/pi wordings differ, the UI
        // classifies by code/message): no retry, the way out is a handoff.
        {
          kind: 'fail',
          code: 'context_length_exceeded',
          message: 'prompt is too long: 210000 tokens > 200000 maximum context window',
        },
      ]
    : [
        { kind: 'thinking', text: '先搜一下相关代码，再让子代理看入口文件，最后写入笔记。' },
        { kind: 'text', text: '好的，我先看一下项目结构。' },
        {
          kind: 'tool',
          name: 'Grep',
          input: { pattern: prompt.slice(0, 20) },
          summary: '找到 3 处匹配',
        },
        {
          kind: 'tool',
          name: 'Task',
          input: { description: '探索项目入口' },
          summary: '子代理完成：入口在 src/main.ts',
          children: [
            { name: 'Glob', input: { pattern: 'src/**/*.ts' }, summary: '12 个文件' },
            { name: 'Read', input: { file_path: 'src/main.ts' }, summary: '读取 80 行' },
          ],
        },
        { kind: 'permission', description: '写入 notes.md' },
        { kind: 'text', text: `\n\n已完成：${prompt}` },
      ];

const adapters: Partial<Record<HarnessId, AgentAdapter>> = {
  'claude-code': createClaudeAdapter(),
  codex: createCodexAdapter(),
  pi: createPiAdapter(),
  ...(process.env.NEXUS_FAKE_HARNESS === '1'
    ? { fake: createFakeAdapter({ script: demoScript, stepDelayMs: 350 }) }
    : {}),
};

// The helper ships next to this bundle. electron-builder unpacks it from the
// asar (see asarUnpack) because Electron-as-Node executes it as a real file.
const helperScript = join(__dirname, 'helper.js').replace('app.asar', 'app.asar.unpacked');
// Main knows the app binary that can run Electron-as-Node; its own execPath is
// also a usable fallback, but only main's is guaranteed to be the app binary.
const electronPath = process.env.NEXUS_ELECTRON_PATH ?? process.execPath;

const core = createCore({
  version: process.env.NEXUS_VERSION ?? '0.0.0',
  databasePath: join(dataDir, 'nexus.sqlite'),
  adapters,
  collaboration: {
    helperScript,
    runner: { command: electronPath, env: { ELECTRON_RUN_AS_NODE: '1' } },
  },
});

function toRpcPort(port: MessagePortMain): RpcPort {
  return {
    send: (message) => port.postMessage(message),
    onMessage(listener) {
      const handler = (event: { data: unknown }) => listener(event.data);
      port.on('message', handler);
      return () => port.off('message', handler);
    },
  };
}

process.parentPort.on('message', (event) => {
  const data = event.data as { type?: unknown } | null;
  if (data?.type === 'nexus:shutdown') {
    void core.dispose().finally(() => process.exit(0));
    return;
  }
  const port = event.ports[0];
  if (data?.type !== 'nexus:connect' || !port) return;

  const detach = core.attach(toRpcPort(port));
  port.on('close', detach);
  port.start();
});
