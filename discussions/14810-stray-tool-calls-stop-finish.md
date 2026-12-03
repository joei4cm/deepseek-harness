<!-- Status: claim and bilingual reply published on 2026-12-04. Target: Discussion #14810. -->

# 认领草稿（未发布）

我们接手。

# 中文回复草稿（未发布）

感谢报告，根因链条与我们核对的结果一致：pi-ai 的 openai-completions 流式解析会把 `tool_calls` delta 无条件累积进 `output.content`（不看 `choice.finish_reason`），`BlockAssembler` 随后把它重建为 `tool-call` 块，而 agent loop 对组装消息里所有 `tool-call` 块派发——`max-tokens` 是唯一在派发前提前返回的 finish kind。

我们在 fork 分支 `fix/openai-completions-stray-tool-calls`（基于 upstream `master` `841f76d3c5`）落地了一版实现，修复点选在 `BlockAssembler` 而不是 `agent.ts`：

- `assembled()` 原本已有一处 keep/drop 判定（`max-tokens` 截断时丢弃 tool-call 块并同步裁剪 replay 元数据），本次把同一判定扩展为：显式的 `finish` chunk 到达且 `finish.kind === 'stop'` 时同样丢弃 tool-call 块；
- 选组装层而非派发层的原因：组装结果同时写入 Session 日志与 replay，如果只在 `agent.ts` 拦截，日志里仍会留下没有对应 tool result 的游离 `tool-call` 块；在组装层丢弃后，记录的 assistant 消息与 provider 实际完成的内容一致；
- `this._finish !== undefined` 守卫区分「显式 stop finish」与「流结束时根本没有 finish chunk」：后者保持原有块，因为默认的 `stop` 不是 provider 拒绝工具调用的证据；
- `tool-calls` finish、`max-tokens` finish 及其他 finish kind 的行为不变。各适配器路径核对过：凡是合法携带 tool call 的响应，finish 都会是 `tool-calls`/`toolUse`（OpenAI `tool_calls`、Anthropic `tool_use`、Gemini 有 toolCall 块时升级 `toolUse`、DeepSeek `tool_use`、pi-ai 无 finish_reason 时的回退推断），不存在「合法 tool call + 显式 stop finish」的组合。

与 @argszero 的 plugin guard 方案的关系：我们的修改在更上游的一层，让这类流根本不再产出 tool-call 块；guard 插件的 `drop` arm 对同一信号仍然有效，两者可以共存。

一个已知边界，与 guard 插件的说明相同：如果某个 provider 发了 `tool_calls` delta 却把 `finish_reason` 错写成 `"stop"`，本修复同样会丢弃这些调用——这是按 provider 显式信号处理，无法区分「游离 delta」与「provider 漏写 finish_reason」。对 OpenAI 兼容协议来说 `"tool_calls"` 才是携带调用的正确信号，此时丢弃是符合协议语义的。

**验证**：

- 回归证明：把 `assembler.ts` 换回修改前的实现，新增的 2 个用例按预期失败（组装器 stop 丢弃用例、openai-completions 游离调用用例），恢复后全部通过。
- `packages/llm` + `packages/core/agent-loop`：115 个文件、2440 项测试全部通过；`packages/llm/llm-pi-ai`：25 个文件、536 项全部通过。
- `pnpm run build` 10/10 门禁通过；推送时预推 typecheck 通过。
- 新增覆盖：openai-completions 游离 `tool_calls` + `"stop"` 被丢弃、`"tool_calls"` finish 保留调用、无 finish chunk 保留块、replay 元数据同步裁剪。

分支：https://github.com/joei4cm/deepseek-harness/tree/fix/openai-completions-stray-tool-calls

# English reply draft (unpublished)

Thank you for the report — the chain matches what we verified: pi-ai's openai-completions streaming accumulates `tool_calls` deltas unconditionally (ignoring `choice.finish_reason`), `BlockAssembler` rebuilds them into `tool-call` blocks, and the agent loop dispatches every `tool-call` block in the assembled message — `max-tokens` is the only finish kind that returns before dispatch.

We implemented a fix on fork branch `fix/openai-completions-stray-tool-calls` (based on upstream `master` `841f76d3c5`), placing it in `BlockAssembler` rather than `agent.ts`:

- `assembled()` already owned a keep/drop decision (dropping tool calls on `max-tokens` truncation, with replay metadata pruned in step); this extends the same decision so an explicit `finish` chunk with `finish.kind === 'stop'` also drops tool-call blocks;
- the assembler layer rather than the dispatch layer because the assembled result is also what gets written to the Session log and replay — dropping at `agent.ts` would leave a stray `tool-call` block with no matching tool result in the log, while dropping at assembly keeps the recorded message consistent with what the provider actually completed;
- a `this._finish !== undefined` guard distinguishes an explicit `stop` finish from a stream that ended with no finish chunk at all: the latter keeps its blocks, since the default `stop` is not evidence the provider declined tool use;
- `tool-calls`, `max-tokens`, and other finish kinds are unchanged. We checked every adapter path: any legitimate tool-calling response finishes as `tool-calls`/`toolUse` (OpenAI `tool_calls`, Anthropic `tool_use`, Gemini's toolUse upgrade when toolCall blocks are present, DeepSeek `tool_use`, and pi-ai's fallback inference when `finish_reason` is absent), so no valid combination yields tool calls plus an explicit `stop`.

Relation to @argszero's guard plugin: our change sits one layer further upstream, so these streams no longer produce tool-call blocks at all; the plugin's `drop` arm remains effective for the same signal and the two can coexist.

One known boundary, same caveat the guard plugin documents: if a provider sends `tool_calls` deltas but writes `finish_reason` as `"stop"` by mistake, this fix drops those calls too — we honor the provider's explicit signal and cannot distinguish a stray delta from a provider that forgot `finish_reason`. For OpenAI-compatible protocols `"tool_calls"` is the correct finish reason for a call-carrying response, so dropping here is protocol-consistent.

**Verification**:

- Regression proof: reverting `assembler.ts` to its pre-change implementation fails the 2 new cases as expected (the assembler stop-drop case and the openai-completions stray-call case); all pass with the fix restored.
- `packages/llm` + `packages/core/agent-loop`: 115 files, 2440 tests, all pass; `packages/llm/llm-pi-ai`: 25 files, 536 tests, all pass.
- `pnpm run build` passes 10/10 gates; the pre-push typecheck passes.
- New coverage: stray `tool_calls` + `"stop"` dropped on openai-completions, calls kept on a `"tool_calls"` finish, blocks kept when no finish chunk arrives, and replay metadata pruned in step.

Branch: https://github.com/joei4cm/deepseek-harness/tree/fix/openai-completions-stray-tool-calls
