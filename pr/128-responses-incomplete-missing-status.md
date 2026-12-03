## Motivation

OpenAI Responses 兼容流以 `response.incomplete` 终止、但 `response` 对象省略 `status` 字段时，pi-ai 只根据 `response.status` 判断结束原因，缺失的 status 让 `mapStopReason` 直接返回 `stop`；于是 `max_output_tokens` 截断被记为正常完成，其他 incomplete 原因也丢失。Refs #14814（Discussion）。

## Changes

**Interface changes**：无。没有新增或移除公开导出、配置键、环境变量、插件注册值或持久化格式。

**Behavior changes**：仓库跟踪的 pi-ai 补丁 `patches/@earendil-works__pi-ai@1.3.0.patch` 在 `dist/api/openai-responses-shared.js` 的终止事件分支中，为 `response.incomplete` 且缺失 `response.status` 的对象补上 `"incomplete"` 后再调用既有的 `finalizeResponse`。显式提供的 status 保持不变，`response.completed` 分支不受影响。补齐后，`max_output_tokens` 经既有映射成为 `length`（dsh 的 `max-tokens`），其他 incomplete 原因成为 `error`；已经流式输出的部分文本继续保留。

**Module responsibilities and dependencies**：无。只修改仓库已跟踪的 pi-ai 依赖补丁、`pnpm-lock.yaml` 中该补丁的 hash，以及 `dsh-llm-pi-ai` 的测试；没有新增或移除任何 workspace 包，没有新增或移除任何运行时依赖边，也没有在包之间移动职责。

**Existing test behavior**：既有测试描述的行为未改变。新增用例覆盖此前会把 incomplete 误记为 stop 的终止事件形态；`response.completed` 缺 status 的既有语义由新增对照用例固定为正常 `stop`。

**GUI evidence**：无界面变化，未嵌入 GIF。本改动位于模型流解析层，用户可见结果由包级测试覆盖。

## Testing

**Test design**：

| 场景 | 修改前 | 修改后 | 覆盖测试 |
|---|---|---|---|
| `response.incomplete` 缺 `status`，原因为 `max_output_tokens` | `finish.kind === 'stop'`，截断原因丢失 | `finish.kind === 'max-tokens'`，部分文本保留 | `maps an incomplete response without status to max-tokens and keeps its partial text` |
| `response.incomplete` 缺 `status`，原因为 `content_filter` | `finish.kind === 'stop'` | `finish.kind === 'error'`，failure 消息保留 provider 原因 | `maps an incomplete response without status and a non-length reason to an error` |
| `response.completed` 缺 `status` | `finish.kind === 'stop'` | 不变 | `keeps a completed response without status as a normal stop` |

**Test entries**（本地运行，分支 `fix/responses-incomplete-missing-status`，基于 upstream `master` `841f76d3c5`；无 CI 证据——上游不接受外部 PR，分支在 fork）：

- 本地回归证明：把补丁与 `pnpm-lock.yaml` 还原到修改前并重新 `pnpm install` 后，两项 incomplete 用例按预期失败（都得到 `stop`），completed 对照用例仍通过；恢复补丁后 3/3 通过。
- `pnpm exec vitest run packages/llm/llm-pi-ai/tests/responses-terminal.spec.ts`：1 个测试文件、3 项全部通过。
- `pnpm exec vitest run packages/llm/llm-pi-ai --maxWorkers=2`：26 个测试文件、537 项全部通过。
- `NODE_OPTIONS="--max-old-space-size=8192" pnpm run build`：10/10 门禁通过（0 failed、0 skipped），覆盖最新 `build:artifacts` 与 `build:check`。
- 补丁自检：`pnpm install` 成功应用更新后的补丁，解析到的 `dist/api/openai-responses-shared.js` 包含状态回退逻辑，`pnpm-lock.yaml` 中的补丁 hash 随之更新。
- 推送时 lefthook 预推 typecheck：5/5 门禁通过。

上游 CI 与评审尚未完成。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 确认根因为终止分支丢弃事件类型、`finalizeResponse` 只读 `response.status`，并核实既有 `mapStopReason` 已能区分截断与其他 incomplete 原因 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选定在 pi-ai 补丁中仅为缺失 status 的 `response.incomplete` 补上 `"incomplete"`，保留显式 status 与 completed 分支的原行为 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 覆盖截断、非截断错误与 completed 对照三类终止场景，并以还原补丁的方式确认两项回归在修复前失败 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成补丁 hunk、锁文件 hash 更新、终止事件测试、fork 分支提交与推送 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
