import { execFile } from 'node:child_process';
import { constants } from 'node:fs';
import { access, stat } from 'node:fs/promises';
import { delimiter, join } from 'node:path';
import type { HarnessInfo } from '@nexus/protocol';
import { HARNESS_CATALOG, type HarnessDefinition } from './catalog';

export type DetectDeps = {
  /** PATH used both for lookup and for running `--version` (scripts need `node` on PATH). */
  pathValue: string;
  isExecutable(file: string): Promise<boolean>;
  /** Resolves with combined stdout/stderr; rejects on non-zero exit or timeout. */
  runVersion(file: string, args: string[], pathValue: string): Promise<string>;
};

const VERSION_PATTERN = /\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?/;

export function parseVersion(output: string): string | null {
  return VERSION_PATTERN.exec(output)?.[0] ?? null;
}

export async function findExecutable(
  binaryName: string,
  deps: Pick<DetectDeps, 'pathValue' | 'isExecutable'>,
): Promise<string | null> {
  for (const dir of deps.pathValue.split(delimiter)) {
    if (!dir) continue;
    const candidate = join(dir, binaryName);
    if (await deps.isExecutable(candidate)) return candidate;
  }
  return null;
}

/**
 * Turn a failed `--version` run into a sentence the user can act on. The raw
 * reason stays in parentheses: it is what a bug report needs, and tests match
 * on it.
 */
export function describeRunProblem(def: HarnessDefinition, error: unknown): string {
  const raw = (error instanceof Error ? error.message : String(error)).replace(/\s+/g, ' ').trim();
  const cmd = `${def.binaryName} ${def.versionArgs.join(' ')}`;
  const lower = raw.toLowerCase();
  if (lower.includes('timed out') || raw.includes('超时')) {
    return `${cmd} 超时无响应，程序可能已损坏或正在等待输入`;
  }
  if (lower.includes('eacces')) {
    return `${cmd} 无法执行：文件缺少执行权限（${raw.slice(0, 120)}）`;
  }
  // A shebang script (e.g. an npm shim) spawns fine but the kernel reports
  // ENOENT when the interpreter (node) is missing from PATH.
  if (lower.includes('enoent')) {
    return `${cmd} 无法执行：运行它依赖的程序（如 Node.js）缺失或不在 PATH 中（${raw.slice(0, 120)}）`;
  }
  if (lower.includes('bad cpu type')) {
    return `${cmd} 无法执行：与本机 CPU 架构不匹配（${raw.slice(0, 120)}）`;
  }
  return `执行 ${cmd} 失败：${raw.slice(0, 160)}`;
}

export async function detectHarness(
  def: HarnessDefinition,
  deps: DetectDeps,
): Promise<HarnessInfo> {
  const base = {
    id: def.id,
    displayName: def.displayName,
    binaryName: def.binaryName,
    verifiedVersion: def.verifiedVersion,
    installCommand: def.installCommand,
    // Auth is only known once an adapter probe runs (M0/M1); never guess it here.
    auth: 'unknown' as const,
    // Set by core, which knows which adapters exist.
    chatSupported: false,
  };

  const executablePath = await findExecutable(def.binaryName, deps);
  if (!executablePath) {
    return { ...base, installed: false, executablePath: null, version: null, problem: null };
  }

  try {
    const output = await deps.runVersion(executablePath, def.versionArgs, deps.pathValue);
    const version = parseVersion(output);
    return {
      ...base,
      installed: true,
      executablePath,
      version,
      problem: version
        ? null
        : `无法从 ${def.binaryName} ${def.versionArgs.join(' ')} 的输出中识别版本号：${output.trim().slice(0, 120)}`,
    };
  } catch (error) {
    return {
      ...base,
      installed: true,
      executablePath,
      version: null,
      problem: describeRunProblem(def, error),
    };
  }
}

export function detectHarnesses(deps: DetectDeps): Promise<HarnessInfo[]> {
  return Promise.all(HARNESS_CATALOG.map((def) => detectHarness(def, deps)));
}

export const nodeDetectDeps = (pathValue: string): DetectDeps => ({
  pathValue,
  async isExecutable(file) {
    try {
      await access(file, constants.X_OK);
      return (await stat(file)).isFile();
    } catch {
      return false;
    }
  },
  runVersion(file, args, path) {
    return new Promise((resolve, reject) => {
      execFile(
        file,
        args,
        { timeout: 10_000, encoding: 'utf8', env: { ...process.env, PATH: path, NO_COLOR: '1' } },
        (error, stdout, stderr) => {
          if (!error) {
            resolve(`${stdout}\n${stderr}`);
          } else if (error.killed) {
            // The 10s timeout above kills the child; a killed `--version` means
            // the binary hung, which reads as "timed out" to the user.
            reject(new Error('timed out after 10s'));
          } else {
            reject(error);
          }
        },
      );
    });
  },
});
