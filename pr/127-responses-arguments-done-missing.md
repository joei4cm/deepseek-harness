## Motivation

OpenAI Responses 兼容流在发完所有 `response.function_call_arguments.delta` 后，可能发出一个不带 `arguments` 字段的 `response.function_call_arguments.done`；pi-ai 把该字段直接传给 `String.prototype.startsWith`，`undefined.startsWith(...)` 抛出 `TypeError`，整个回合被中止。Refs #14807（Discussion）。

## Changes

**Interface changes**：无。没有新增或移除公开导出、配置键、环境变量、插件注册值或持久化格式。

**Behavior changes**：仓库跟踪的 pi-ai 补丁 `patches/@earendil-works__pi-ai@1.3.0.patch` 为 `dist/api/openai-responses-shared.js` 的 `response.function_call_arguments.done` 分支增加守卫：当 `event.arguments` 不是字符串时跳过该分支，不再覆盖 `slot.block.partialJson`，此前由 `response.function_call_arguments.delta` 累积的流式参数被保留下来。参数最终仍由既有的 `response.output_item.done` 回退逻辑（`item.arguments || slot.block.partialJson`）解析，因此这类流不再崩溃，得到的工具参数与流式内容一致。`arguments` 为字符串时的行为完全不变，包括增量 `toolcall_delta` 的推送逻辑。

**Module responsibilities and dependencies**：无。只修改仓库已跟踪的 pi-ai 依赖补丁、`pnpm-lock.yaml` 中该补丁的 hash，以及 `dsh-llm-pi-ai` 的测试；没有新增或移除任何 workspace 包，没有新增或移除任何运行时依赖边，也没有在包之间移动职责。

**Existing test behavior**：既有测试描述的行为未改变。`packages/llm/llm-pi-ai` 的既有 Responses 协议用例继续通过；新增用例只覆盖此前会崩溃的终止事件形态。

**GUI evidence**：无界面变化，未嵌入 GIF。本改动位于模型流解析层，用户可见结果由包级测试覆盖。

## Testing

**Test design**：

| 场景 | 修改前 | 修改后 | 覆盖测试 |
|---|---|---|---|
| `function_call_arguments.done` 带 `arguments` | 参数在调用结束时解析一次 | 不变 | 既有 `openai-responses parses arguments once, at the end of the call` |
| `function_call_arguments.done` 省略 `arguments`（报告的复现序列） | `undefined.startsWith(...)` 抛 `TypeError`，回合中止 | 跳过覆盖，保留 delta 累积的参数，由 `output_item.done` 的回退解析出完整参数 | 新增 `openai-responses keeps streamed arguments when function_call_arguments.done omits them` |
| 其他 provider 与其他参数形态 | 不变 | 不变 | 补丁只触及 `openai-responses-shared.js` 的这一个分支；`anthropic-messages`、`openai-completions` 的既有用例继续通过 |

**Test entries**（本地运行，分支 `fix/responses-arguments-done-missing`，基于 upstream `master` `841f76d3c5`；无 CI 证据——上游不接受外部 PR，分支在 fork）：

- 本地回归证明：把补丁与 `pnpm-lock.yaml` 还原到修改前并重新 `pnpm install` 后，新增用例按预期失败，错误信息与报告一致——`Cannot read properties of undefined (reading 'startsWith')`；恢复补丁后该用例通过。
- `pnpm exec vitest run packages/llm/llm-pi-ai/tests/tool-argument-streaming.spec.ts`：1 个测试文件、5 项全部通过。
- `pnpm exec vitest run packages/llm/llm-pi-ai --maxWorkers=2`：25 个测试文件、535 项全部通过。
- `NODE_OPTIONS="--max-old-space-size=8192" pnpm run build`：10/10 门禁通过（0 failed、0 skipped），覆盖最新 `build:artifacts` 与 `build:check`。
- 补丁自检：`pnpm install` 成功应用更新后的补丁，解析到的 `dist/api/openai-responses-shared.js` 包含新增守卫，`pnpm-lock.yaml` 中的补丁 hash 随之更新。
- 推送时 lefthook 预推 typecheck：5/5 门禁通过。

上游 CI 与评审尚未完成。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 确认根因为 pi-ai 的 `function_call_arguments.done` 分支无条件使用 `event.arguments`，并核实参数最终由 `output_item.done` 的回退解析，因此修复只需保住已累积的流式参数 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选定在仓库既有的 pi-ai 版本固定补丁中增加字符串类型守卫，非字符串即跳过覆盖，字符串路径完全不动 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 用报告的最小 SSE 序列编写回归用例，并以还原补丁的方式确认用例在修复前按报告的错误信息失败 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成补丁 hunk、锁文件 hash 更新、回归用例、fork 分支提交与推送 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
