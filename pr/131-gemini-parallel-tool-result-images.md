## Motivation

Gemini 2.x requires the function responses for one model turn to appear together in a single following user turn, but a tool result containing an image was serialized between parallel tool responses, splitting them and causing strict Gemini endpoints to reject the next request. Refs #14820（Discussion）。

## Changes

**Interface changes**：无。没有新增或移除公开导出、配置键、环境变量、插件注册值或持久化格式。

**Behavior changes**：仓库跟踪的 pi-ai 补丁在 Gemini 3 之前的消息转换中暂存独立工具结果图片消息，先连续合并工具结果的 `functionResponse`，再发送这些图片消息。并行工具调用仍以同一个 user turn 回答，图片仍作为后续 user 消息发送；其他提供方与支持多模态 function response 的 Gemini 3+ 路径不变。

**Module responsibilities and dependencies**：无。只修改仓库已跟踪的 pi-ai 依赖补丁、`pnpm-lock.yaml` 中该补丁的 hash、`dsh-llm-pi-ai` Gemini 协议回归测试及双语 README；没有新增或移除 workspace 包，没有新增运行时依赖边，也没有跨包移动职责。

**Existing test behavior**：既有测试描述的行为未改变。新增真实适配器回归覆盖 Gemini 2.5 同一轮的并行调用，其中一个工具结果含图片、另一个只含文本；测试检查请求中的 function responses 位于同一个 user turn，图片 user turn 紧随其后。

**GUI evidence**：无界面变化，未嵌入 GIF。修复位于 Google API 请求序列化层，验证覆盖真实 pi-ai Google 协议适配器发出的 mock-server 请求体。

## Testing

**Test design**：

| 场景 | 修改前 | 修改后 | 覆盖测试 |
|---|---|---|---|
| Gemini 2.5 并行工具调用中，第一个工具结果含图片 | 图片 user 消息插在两个 `functionResponse` user turn 之间，形成额外 turn | 两个 function response 同处一个 user turn，图片作为后续 user turn | `batches parallel Gemini function responses before legacy tool-result image turns` |
| 普通 Gemini 手工路由文本请求与单工具结果回放 | 按既有协议转换 | 不变 | `streams a hand-declared Gemini route from its configured endpoint`；`returns a Gemini function call and replays it with its result` |

**Test entries**（本地运行，分支 `fix/gemini-parallel-tool-result-images`，基于 upstream `master` `841f76d3c5`；上游不接受外部 PR，因此没有上游 CI）：

- 反向验证：恢复未新增 Gemini 补丁的依赖并重新安装后，回归因请求包含额外的 user turn 而失败；恢复补丁并重装后通过。
- `pnpm exec vitest run packages/llm/llm-pi-ai/tests/gemini-protocol.spec.ts`：1 个文件、3 项全部通过。
- `pnpm exec vitest run packages/llm/llm-pi-ai --maxWorkers=2`：25 个文件、535 项全部通过。
- `pnpm run test:docs`：21/21 门禁通过；双语 README 配对 sidecar 已重录。
- 增量 typecheck：5/5 门禁通过；完整测试矩阵、覆盖率与平台验证交由 CI。没有调用真实 Google API。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 沿 Gemini 的并行工具结果与图片消息追踪，确认图片消息打断同轮响应合并 |
| design 方案设计 | auto 模型自主 | 95% | Agent 采用暂存旧版 Gemini 的工具结果图片消息，保持连续 function response 在同一轮 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 覆盖真实适配器请求顺序，并通过恢复旧补丁验证新增场景失败 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 更新依赖补丁、锁文件、回归测试和双语 README |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
