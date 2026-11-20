# 0023 上下文占用与 token 速率指示（草案）

日期：2026-11-20。状态：已实现（`usage.updated` 增字段已落地，按规矩仍待两位开发者复核协议变更）。

## 目标

在会话里显示：当前选定模型的上下文窗口、已用上下文百分比、输出 token 速率。数据都来自 harness 自己报告的用量，Nexus 不自己数 token。

## 数据来源（已从现有 fixtures 验证，无需额外探针）

| harness | 模型名 | 上下文窗口 | 用量 |
|---|---|---|---|
| Claude Code | `result.modelUsage` 的 key / `canonicalModel`（fixture：`claude-opus-5-5`） | `modelUsage[model].contextWindow`（fixture：1,000,000） | assistant `message.usage`：`input_tokens` 只有 4，而 `cache_read_input_tokens` 19523 + `cache_creation_input_tokens` 19831 才是本轮 prompt 总量；`result.duration_ms` / `ttft_ms` 给时长 |
| Codex | thread 启动参数里的 `model`（fixture：`gpt-6-astra`） | `tokenUsage.modelContextWindow`（fixture：258400） | `tokenUsage.last.inputTokens`（已含 cached）/ `outputTokens`，运行中途持续推送 |
| pi | `get_state.model.id` / `name`（fixture：`k3` / `Kimi K3`） | `model.contextWindow`（fixture：1048576） | `message.usage.input/output`；`maxTokens` 是输出上限 |

## 首 token 时间（TTFT）

原生 CLI 的提供情况（从现有 fixtures 验证）：

| harness | 是否报告 TTFT |
|---|---|
| Claude Code | 是：result 里有 `ttft_ms`（如 4515）与 `ttft_stream_ms`（首帧 3984） |
| Codex | 否，只有整轮 `durationMs` |
| pi | 否，只有事件时间戳 |

**决定：统一在 UI 侧测量**——`run.started` 事件的 `at` 到该 run 第一条 `text.delta`/`thinking.delta` 的 `at`。这样三家的数字口径一致（都包含 Nexus 到 harness 的调度开销，正是用户体感的等待时间）；Claude 自报的 `ttft_ms` 暂不入协议，将来若需要可加一个可选字段。子 agent 的 thinking 不算主 run 的首 token。

## 协议变更

`usage.updated` 增加两个可空字段，并把 input 口径写进注释：

- `contextWindow: number | null` —— 模型窗口；harness 没报告时为 null，UI 退化为只显示已用量。
- `model: string | null` —— 人类可读的模型名，用于指示器 tooltip。
- `inputTokens` 语义明确为「本轮请求的 prompt token 总量（含缓存命中与缓存写入）」，`outputTokens` 为本轮生成量。适配器负责把各家口径归一。

不新增独立事件的理由：模型、窗口、用量同源同频，分成两路会让 UI 合并两个可能不同步的状态。

## 适配器映射

- **claude**：assistant `message.usage` → `input_tokens + cache_read_input_tokens + cache_creation_input_tokens`；`result.modelUsage[model]` 提供 `contextWindow` 与模型名，在运行结束时补发一次 `usage.updated`（窗口值只在 result 出现）。
- **codex**：`tokenUsage.last` → input/output；`modelContextWindow`；`model` 取自 thread 启动响应。
- **pi**：启动时 `get_state`（已经在调用）解析 `model.contextWindow` 与 `model.name`；`message.usage` 即本轮用量。
- **fake**：固定发一条 `usage.updated`（含窗口与模型），供 e2e 断言。
- 每个适配器补回放 fixture 的映射测试；三份 fixture 都不需要重新采集。

## UI

- `RunSummary` 增加 `contextWindow`、`model`、`estimated`；会话的「当前占用」取最近一次 `usage.updated` 的 inputTokens（不是累计求和）。
- 输入框下方状态条：`上下文 12% · 31k / 258k`，tooltip 展开模型名、本轮输入/输出、速率；≥80% 用 `text-warn`，≥95% 用 `text-bad`；窗口未知时只显示已用量。
- 详情面板「用量」：会话累计 input/output 之外，增加最近一轮的窗口占用与模型名；运行记录每行增加 tok/s = outputTokens ÷ 运行时长（优先 harness 报告的 `durationMs`，缺失时用事件时间差）。
- 运行中的速率：每次 `usage.updated` 到达时按「本轮输出 tokens ÷ 运行已持续时长」估算并标注「约」；运行结束后固定为该次运行的平均值。
- 格式化（`12.3k`、`1.2M`、`tok/s` 取一位小数）与阈值判定放 `packages/ui/src/model/`，纯函数单测；颜色只用现有 token。

## 验收

- 单测：窗口未知、token 为 null、阈值边界（79/80/95）、速率近似值。
- 三个 adapter 的 fixture 回放测试断言新字段。
- fake harness 的 `pnpm e2e:smoke`：断言状态条出现百分比、详情出现 tok/s。
- `pnpm check` 全绿。

## 风险

- Claude 的窗口值只在运行结束时出现：中途先显示已用量、无百分比，结束后补齐。可接受，Claude 的百分比本来就要等上一条 assistant 消息才知道。
- 各家 input 是否包含缓存的口径不同，统一口径放在适配器里，protocol 注释写清楚，避免 UI 端各自猜。
- 协议变更未获同意前，UI 只做「无窗口」退化版本也可以先落地；百分比部分等协议。
