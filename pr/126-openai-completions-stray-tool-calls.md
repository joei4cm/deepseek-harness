## Motivation

上游流在正常 assistant 消息后夹带游离 `tool_calls` delta、最终以 `finish_reason: "stop"` 结束时，dsh 仍把该调用记录进 assistant 消息并真实执行（报告中一条 `pwsh` 命令实际运行）。Refs #14810（Discussion）。

## Changes

**Interface changes**：无。没有新增或移除公开导出、配置键、环境变量、插件注册值或持久化格式；`BlockAssembler.blocks()` 的 JSDoc 契约描述随行为更新。

**Behavior changes**：`BlockAssembler` 原有的 keep/drop 判定（此前只覆盖 `max-tokens` 截断）扩展为：当一个显式的 `finish` chunk 到达且 `finish.kind === 'stop'` 时，组装结果丢弃全部 `tool-call` 块，replay 元数据按块同步裁剪。agent loop 对组装消息中所有 `tool-call` 块无条件派发（`packages/core/agent-loop/src/agent.ts` 只在 `max-tokens` 时提前返回），因此丢弃发生在组装层后，游离调用不会再进入派发，也不会再写入 Session 日志。`tool-calls` finish、`max-tokens` finish 及其他 finish kind 的行为不变；没有 `finish` chunk 的流保持原有块——默认的 `stop` finish 不是 provider 拒绝工具调用的证据（`this._finish !== undefined` 守卫区分两种情况）。

**Module responsibilities and dependencies**：无。只修改 `dsh-llm` 的组装器 `packages/llm/llm/src/assembler.ts` 与其测试、`dsh-llm-pi-ai` 的流式测试，以及 `dsh-agent-loop` 一个测试脚本的修正；没有新增或删除包，没有新增或移除工作区运行时依赖，也没有在包之间移动职责。

**Existing test behavior**：`packages/core/agent-loop/tests/tool-calls.spec.ts` 的 PTC 用例 `denies a model-direct native-tool call under PTC mode` 原脚本为 `[...multiCall(...), ...textResponse('ok')]`，其最后一个 finish chunk 是 `stop`；新规则下 tool-call 块会被丢弃，该用例本意是验证 PTC 模式下对 native tool call 的派发拒绝而非 stop 丢弃，故脚本改为只用 `multiCall(...)`（其 finish 为 `tool-calls`），断言不变。其余既有测试描述的行为未改变。

**GUI evidence**：无界面变化，未嵌入 GIF。本改动位于模型流组装层，用户可见结果由包级测试覆盖。

## Testing

**Test design**：

| 场景 | 修改前 | 修改后 | 覆盖测试 |
|---|---|---|---|
| openai-completions：正文 + 游离 `tool_calls` delta + `finish_reason: "stop"` | tool-call 块保留并被执行 | 组装结果只剩 text 块，finish 为 `stop` | `openai-completions drops a stray tool call a stop finish cannot execute`（`tool-argument-streaming.spec.ts`） |
| 同上，带 replay 元数据 | tool-call 块与其 replay 条目保留 | 块与 replay 条目同步裁剪 | `drops tool calls an explicit stop finish cannot execute, pruning their replay entries`（`assembler.spec.ts`） |
| openai-completions：tool_calls delta + `finish_reason: "tool_calls"` | tool-call 块保留并执行 | 不变 | `openai-completions keeps a tool call its tool_calls finish requests` |
| 无 finish chunk 的流（中断/适配器未发 finish） | 默认 `stop`，块保留 | 不变 | `keeps tool calls when the stream ends without a finish chunk` |
| `max-tokens` finish | 丢弃 tool-call 块 | 不变 | 既有 `prunes per-block replay entries with the tool calls a max-tokens finish drops` 等用例 |
| PTC 模式 native-tool 派发拒绝 | 脚本以 `stop` 收尾 | 脚本改为 `tool-calls` finish，测试目标不变 | `denies a model-direct native-tool call under PTC mode` |

**Test entries**（本地运行，分支 `fix/openai-completions-stray-tool-calls`，基于 upstream `master` `841f76d3c5`；无 CI 证据——上游不接受外部 PR，分支在 fork）：

- 本地回归证明：把 `assembler.ts` 换回修改前的实现后运行新增用例，2 项按预期失败（`drops tool calls an explicit stop finish cannot execute, pruning their replay entries` 与 `openai-completions drops a stray tool call a stop finish cannot execute`），其余通过；恢复修复后全部通过。
- `pnpm exec vitest run packages/llm/llm/tests/assembler.spec.ts packages/llm/llm-pi-ai/tests/tool-argument-streaming.spec.ts`：2 个文件、30 项全部通过。
- `packages/llm` 与 `packages/core/agent-loop` 的 vitest 运行：115 个测试文件、2440 项全部通过（含修正后的 PTC 用例）。
- `packages/llm/llm-pi-ai` 的 vitest 运行：25 个测试文件、536 项全部通过。
- `NODE_OPTIONS="--max-old-space-size=8192" pnpm run build`：10/10 门禁通过（0 failed、0 skipped），覆盖最新 `build:artifacts` 与 `build:check`。
- 推送时 lefthook 预推 typecheck：5/5 门禁通过。

上游 CI 与评审尚未完成。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 确认报告根因为 pi-ai 无条件累积 `tool_calls` delta、组装器无条件重建 tool-call 块、agent loop 只按块类型派发，并把范围收敛到组装层的 keep/drop 判定 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选定扩展 `BlockAssembler.assembled()` 既有的 keep/drop 判定：显式 `stop` finish 丢弃 tool-call 块并同步裁剪 replay 元数据，以 `_finish !== undefined` 守卫保留无 finish chunk 流的行为 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 选定游离调用丢弃、`tool_calls` finish 保留、无 finish chunk 保留与 replay 裁剪四类场景，并用修改前实现做反向验证 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成组装器修改、单元与流式集成用例、PTC 测试脚本修正、fork 分支提交与推送 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
