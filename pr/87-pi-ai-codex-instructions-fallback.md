## Motivation

上游 Discussion #14471 报告：对话压缩之后，约 10% 的回合里，助手回复正文以 `You are a helpful assistant.` 开头，之后才是正常内容（三个独立会话统计：压缩前 200+ 回合 0 次，压缩后 13/54、27/220、1/33 次）。报告方定位到 `@earendil-works/pi-ai` 的 Codex Responses 序列化器：当请求没有携带系统提示词时，`instructions` 字段落入硬编码的英文兜底句 `instructions || "You are a helpful assistant."`——一个会话日志从未记录过的模型可见输入，模型会把它复述进回复正文。

Refs #14471

## Changes

**Interface changes**:

None。

**Behavior changes**:

- `patches/@earendil-works__pi-ai@1.3.0.patch` 新增一段对 `dist/api/openai-codex-responses.js` 的补丁：请求带系统提示词时照常把它作为 Responses `instructions` 发送；没有系统提示词时省略该字段，不再发送硬编码的英文兜底句。修复违反「Model-visible ⟺ logged」约束的模型可见输入：兜底句不来自任何会话事件，日志无法重建。
- `pnpm-lock.yaml` 随补丁内容重录 patch hash（仅 hash 更换，依赖图不变）。
- `packages/llm/llm-pi-ai/README.md` / `README.zh.md` 的 Known Limitations 补一条与既有补丁条目（流式 JSON 重解析、Gemini 思考签名）并列的说明，并重录配对。

**Module responsibilities and dependencies**:

None。未新增或删除包，未增删运行时依赖；改动是对已锁定 `@earendil-works/pi-ai@1.3.0` 的既有补丁文件追加一段，升级 pi-ai 时与其它补丁段一起重新应用或撤销。

## Testing

**Test design**:

| 场景 | 改动前 | 改动后 | 覆盖测试 |
|---|---|---|---|
| 请求带系统提示词 | `instructions` = 系统提示词 | 不变 | `sends the request system prompt as instructions` |
| 请求无系统提示词、带 tools | `instructions` = `"You are a helpful assistant."`（报告方观察到的泄漏源） | 不发送 `instructions` 字段 | `omits instructions when the request carries no system prompt with tools declared` |
| 请求无系统提示词、无 tools | 同上兜底句 | 不发送 `instructions` 字段 | `omits instructions when the request carries no system prompt without tools declared` |

负向对照：打补丁前运行新测试文件，3 个用例中恰好 2 个失败——wire body 显示 `"instructions":"You are a helpful assistant."`（报告方观察到的字面泄漏在请求体层复现），带系统提示词的用例通过（证明通路与正向行为本就正确）；应用补丁后 3/3 通过。

**Test entries**（本地运行，基于 upstream `master` `841f76d3c5`）:

- `pnpm exec vitest run packages/llm/llm-pi-ai/tests/codex-instructions.spec.ts --maxWorkers=2`（补丁前）：1 通过、2 失败，失败断言的 Received 即含 `"instructions":"You are a helpful assistant."` 的完整请求体。
- `pnpm patch-commit` 应用补丁后同命令：3 个测试全部通过；测试通过真实 `LlmRuntime` + 注册的 `PiAiAdapter` + 真实 Codex SSE mock server 断言请求体。
- `pnpm exec vitest run packages/llm/llm-pi-ai/tests/ --maxWorkers=2`：26 个文件、537 个测试全部通过（含既有流式补丁与 Gemini 签名补丁的用例）。
- 其他验证：`pnpm exec oxlint packages/llm/llm-pi-ai` 通过；`git diff --check` 通过；`pnpm run typecheck` 通过；`pnpm run test:docs` 通过（21/21）；`pnpm run doc-sync` 通过（43/43）；`pnpm run verify-translation-pairing --write packages/llm/llm-pi-ai/README.md` 重录配对。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 复核 #14471 的定位：兜底句唯一硬编码处为 pi-ai Codex Responses 序列化器，并在 mock server 上复现请求体泄漏 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选择扩展既有 `@earendil-works/pi-ai@1.3.0` 补丁文件移除兜底（与流式/Gemini 补丁段同机制），而不是在适配器层注入占位系统提示词 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 用真实 runtime + adapter + Codex SSE mock 的三态矩阵钉死 instructions 行为，并以补丁前失败作负向对照 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成 `pnpm patch` 流程、锁文件 hash 重录、README 双语补充与新测试文件 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
