## Motivation

`dsh-compaction-basic` 的摘要调用在模型返回「成功结束但没有文本内容」或适配器将其归类为 `EMPTY_RESPONSE` 时立即抛出不可重试错误：`compactionRetries` 循环没有 `try/catch`，`maxOverflowRetries` 只在已有持久缩减时才重试，因此一次间歇性空响应就可能让会话的压缩卡死、后续轮次反复报 `CONTEXT_WINDOW_EXCEEDED`。Refs #14742（Discussion）。

## Changes

**Interface changes**：无。没有新增配置项或导出；`SummaryResult.usage` 在发生重试时的语义变为各次尝试的 provider 用量之和，`llmStreamCall` 的注释相应更新，均为注释层面说明。

**Behavior changes**：`summarizeWithLlm` 把「空完成」视为可重试条件——干净结束但没有任何非空文本块，或终止 finish 携带 `EMPTY_RESPONSE` 码——在判定失败前最多发起 3 次调用（含首次），每次尝试使用独立的 `BlockAssembler` 并在发起前检查 `signal.throwIfAborted()`。其余终止性失败（`max-tokens`、`aborted`、其他错误码、图片输出的 `UNSUPPORTED_CONTENT`）仍在首次出现时抛出，不重试。穷尽后：空文本分支抛出 `summarization produced no text summary content after 3 attempts`（保留原消息前缀），`EMPTY_RESPONSE` 分支重抛带原错误码的 `LlmError`。多次尝试的 provider 用量按字段求和；可选计数（`totalTokens`、`cacheReadTokens` 等）只在每次尝试都上报时保留，避免把部分合计当作完整值。用户可见结果：摘要模型间歇返回空完成时，压缩自行重发摘要调用并通常在第二次成功，不再把会话卡死在无法压缩的状态。

**Module responsibilities and dependencies**：无。改动只落在 `dsh-compaction-basic` 的 `summarizeWithLlm` 与其测试，并同步 `dsh-compaction` 中 `compaction/summary` 事件字段的注释，不新增或移除包间依赖，也不转移职责。

**GUI evidence**：无界面变化，未嵌入 GIF。本改动是压缩内部的重试韧性，用户可见结果由包级测试覆盖；真实模型下的空响应复现依赖采样抖动，无法稳定录屏。

## Testing

**Test design**：

| 场景 | 修改前 | 修改后 | 覆盖 |
|---|---|---|---|
| 干净结束但无非空文本（含只有 reasoning 的输出） | 首次即抛 `no text summary content` | 最多 3 次调用，第 2 次给出摘要则成功 | `packages/compaction/compaction-basic/tests/compaction-basic.spec.ts` 新增 `retries an empty summarization response and returns the later summary`；既有 `rejects empty or reasoning-only successful output` 仍覆盖穷尽路径 |
| finish 携带 `EMPTY_RESPONSE` 码 | 首次即抛带码 `LlmError` | 最多 3 次调用后成功或重抛原错误码 | 新增 `retries an EMPTY_RESPONSE finish and returns the later summary`、`rethrows the EMPTY_RESPONSE failure after the attempt bound` |
| 每次尝试都为空 | 首次即失败 | 第 3 次后抛 `... after 3 attempts` | 新增 `fails after the attempt bound when every summarization response is empty`（断言恰好 3 次调用） |
| 其他终止失败（`SERVER`、`max-tokens`、`aborted`、非空错误码） | 首次即抛 | 不变，恰好 1 次调用 | 新增 `does not retry terminal finish`（断言恰好 1 次调用）；既有 `rejects terminal finish` 与 `rejects a failed summary` 用例保持通过 |
| 多次尝试的 usage | 单次 `assembler.usage` | 跨尝试求和；可选计数仅在全部尝试上报时保留 | 新增 `sums provider usage across summarization attempts`、`keeps only the optional usage counters every attempt reported` |
| 尝试之间信号中止 | 无此路径 | 不再发起下一次调用，抛出中止原因 | 新增 `stops retrying when the signal aborts between attempts` |

**Test entries**：

- 本地：`NODE_OPTIONS='--max-old-space-size=4096' pnpm vitest run packages/compaction/compaction-basic --maxWorkers=2`：5 个文件、190 项通过。将 `summarizer.ts` 恢复为修改前版本后，新增的重试用例按预期失败（空响应/EMPTY_RESPONSE 首次即抛、穷尽计数与 usage 断言不成立、中止原因不传播）。
- 本地：`pnpm vitest run packages/compaction/compaction-basic --coverage --coverage.include='packages/compaction/compaction-basic/src/summarizer.ts'`：语句/分支/函数/行均 100%。
- 本地：`NODE_OPTIONS='--max-old-space-size=4096' pnpm vitest run packages/compaction/compaction-image-offload packages/compaction/compaction --maxWorkers=2`：11 个文件、256 项通过。
- 本地：`NODE_OPTIONS='--max-old-space-size=4096' pnpm run typecheck`：5/5 通过；推送前 lefthook 再次执行 typecheck 通过。
- 本地：`pnpm run test:docs`：21/21 门禁通过（含翻译配对与文档预算）；配对 sidecar 已用 `verify-translation-pairing --write` 重录。

真实模型轮次下的端到端复现（间歇空响应）与上游 CI、评审尚未完成。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 100% | AI 按报告核实 `compactionRetries` 无 `try/catch`、`maxOverflowRetries` 只认持久缩减，并发现适配器 `EMPTY_RESPONSE` 分类会走同一卡死路径。 |
| design 方案设计 | auto 模型自主 | 100% | AI 将重试放在 `summarizeWithLlm` 内部、覆盖空文本与 `EMPTY_RESPONSE` 两类空完成，次数用固定上界 3，usage 跨尝试求和。 |
| testing 验收测试 | auto 模型自主 | 100% | AI 选择空文本/EMPTY_RESPONSE 的成功与穷尽、终止失败不重试、usage 求和、中止传播五类用例。 |
| implementation 技术实现 | auto 模型自主 | 100% | AI 完成实现、测试、README 双语更新、`dsh-compaction` 事件注释与 fork 分支推送。 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理评审意见。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
