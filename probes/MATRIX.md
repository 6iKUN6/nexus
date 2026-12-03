# Harness 能力矩阵

状态：**第一轮（headless CLI）已完成**，2026-11-07。第二轮在设计适配器时测长连接协议。DeepSeek Harness 于 2026-12-03 完成免费探针（help/配置），额度场景待跑。

图例：✓ 支持 · ◐ 降级（写明方式）· ✗ 不支持 · ？ 未测

## 测试版本

运行时对照以 `packages/core/src/harness/catalog.ts` 的 `verifiedVersion` 为准；更新钉子时两处一起改。

| Harness | 版本 | 第一轮接入方式 | 适配器目标接入方式 |
|---|---|---|---|
| Claude Code | 2.1.319 | `claude -p --output-format stream-json --include-partial-messages` | Claude Agent SDK（可由宿主应答权限） |
| Codex | 0.154.0 | `codex exec --json` | `codex app-server`（JSON-RPC，有流式增量和审批请求） |
| pi | 0.84.2 | `pi -p --mode json --session-id` | `pi --mode rpc` 或 `pi-acp`，第二轮对比 |
| DeepSeek Harness | 0.2.2-rc.5 | `dsh --profile headless --json`（一次性任务，NDJSON 运行事件） | 同左（无长连接模式；逐条 prompt 一个进程，`--session-id` 续传） |

## 能力（第一轮实测）

| 能力 | Claude Code | Codex | pi |
|---|---|---|---|
| 结构化流式输出 | ✓ `stream_event/content_block_delta` | ◐ `exec` 只给整段 `item.completed`，没有增量；app-server 有 `item/agentMessage/delta` | ✓ `message_update` |
| 中文 / 长输出 | ✓ | ✓ | ✓ |
| 工具调用事件 | ✓ assistant `tool_use` + user `tool_result` | ✓ `item.started/completed` · `command_execution` | ✓ `tool_execution_start/end` |
| 权限请求可被宿主应答 | ◐ headless 模式下自动拒绝，并记录在 `result.permission_denials`；要应答需用 SDK 或 `--permission-prompt-tool` | ◐ `exec` 默认只读沙箱，直接拒绝，没有审批事件；app-server 有 `item/*/requestApproval` | ✗ **没有权限拦截，直接写入了文件** |
| 取消后无残留进程 | ✓ 对进程组发 SIGINT 即可，最后还会输出 `result`（exit 0） | ✓ SIGINT 后 exit 1 | ✓ 被 SIGINT 终止 |
| 会话恢复 | ✓ `--resume <session_id>` | ✓ `exec resume <thread_id>` | ✓ `--session-id`，id 可以由宿主预先指定 |
| 加载 MCP | ✅ SDK `mcpServers` 按会话注入 | ✅ `thread/start`/`thread/resume` 的 `config.mcp_servers` 按线程注入（0.154.0 已验证，probes/output/codex/mcp-inject）；工具调用审批走 `mcpServer/elicitation/request` | ❌（pi 不加载 stdio MCP，用 extension） |
| 用量 / token 信息 | ？ | ？ | ？ |
| 未登录时的错误可识别 | ？ | ？ | ？ |

## DeepSeek Harness 免费探针（2026-12-03，0.2.2-rc.5，未耗额度）

- 接入面：`dsh --profile headless "<task>" --json` 一次性执行并把 NDJSON 运行事件写到 stdout（诊断走 stderr）；`-` 可读 stdin；`--session-id` 续传持久化 Session（未知 id 报错）。
- 权限：预设 `read-only` / `workspace-write`（默认）/ `danger-full-access`，`--approval-policy ask|never`，`--add-dir` 扩大可写范围；审批通道在 headless 下如何到达宿主（stdin 应答？事件？）**未知，需额度场景观察**。
- 其他 profile：`web`（127.0.0.1:3080）、`tui`，均非适配器目标。插件化（Cordis），配置可用 `--dump-config` / `--dump-config-schema` 展开（已存档 probes/output/dsh/）。
- 风险：developer preview，官方声明会有兼容性破坏变更；接入后 fixtures 钉版本。
- 待额度探针回答：--json 是否含增量 delta、权限请求事件形态与应答方式、用量/未登录错误、取消语义。

## 结论与适配器决策

1. **Claude Code 用 Agent SDK**，不走 CLI 的 headless 模式。原因是 headless 模式无法让宿主应答权限请求，而 IM 界面里的权限卡片依赖这一点。
2. **Codex 用 `app-server`**。`exec --json` 既没有流式增量，也没有审批事件，只能作为兜底。`codex app-server generate-ts` 可以生成协议类型。
3. **pi 没有内置权限拦截**，这是安全上的硬约束：
   - pi 的会话**必须**在独立 worktree 中运行，界面上标明"无逐次授权"；
   - 第二轮要确认能否用 `--tools` 白名单或扩展来拦截写操作；
   - 在确认之前，委派给 pi 的任务默认只读（`--tools read`，可用性待验证）。
4. 三个 harness 对进程组发 SIGINT 都能干净退出。为防止工具子进程残留（自测中观察到过），仍然保留 SIGTERM → SIGKILL 的升级步骤。
5. 第二轮待测：MCP 加载、用量信息、未登录时的错误、权限应答（SDK 和 app-server），以及 pi 的 rpc / acp 模式。
