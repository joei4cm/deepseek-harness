## Motivation

Anthropic Messages 对话重放含有签名 `thinking` 块且文本中带孤立 UTF-16 代理项时，pi-ai 在发送请求前会清理该文本，却仍原样保留原签名，导致签名不匹配并使后续请求被拒绝。Refs #14826（Discussion）。

## Changes

**Interface changes**：无。没有新增或移除公开导出、配置键、环境变量、插件注册值或持久化格式。

**Behavior changes**：仓库跟踪的 pi-ai 补丁 `patches/@earendil-works__pi-ai@1.3.0.patch` 将 Anthropic Messages 请求转换中已签名 thinking 块的文本从 `sanitizeSurrogates(block.thinking)` 改为原样使用 `block.thinking`。JSON 序列化会安全地转义孤立代理项，解析后的文本与原始签名覆盖文本一致；未签名 thinking 和普通文本仍沿用现有代理项清理行为。

**Module responsibilities and dependencies**：无。只修改仓库已跟踪的 pi-ai 依赖补丁、`pnpm-lock.yaml` 中该补丁的 hash、`dsh-llm-pi-ai` 的 Anthropic 前缀绑定测试及其双语 README；没有新增或移除 workspace 包，没有新增或移除运行时依赖边，也没有在包之间移动职责。

**Existing test behavior**：既有测试描述的行为未改变。新增用例只覆盖含孤立代理项的已签名 thinking 请求重放；无签名文本的清理行为保持不变。

**GUI evidence**：无界面变化，未嵌入 GIF。本改动位于 Anthropic 请求序列化层，验证覆盖经真实协议适配器发出的 mock-server 请求体。

## Testing

**Test design**：

| 场景 | 修改前 | 修改后 | 覆盖测试 |
|---|---|---|---|
| 已签名 thinking 文本含孤立 UTF-16 代理项并在同一请求前缀下重放 | thinking 文本被清理为 `leftright`，原 signature 保留，签名验证失败 | thinking 文本原样保留，JSON wire body 安全转义代理项，签名与文本一致 | `preserves lone surrogates in signed thinking during replay` |
| 未签名 thinking 或普通文本含代理项 | 继续经 `sanitizeSurrogates` 清理 | 不变 | 既有 Anthropic 文本与 reasoning 用例 |

**Test entries**（本地运行，分支 `fix/anthropic-signed-thinking-surrogates`，基于 upstream `master` `841f76d3c5`；无 CI 证据——上游不接受外部 PR，分支在 fork）：

- 本地回归证明：移除新增补丁 hunk 并重新安装后，新用例按预期失败，wire body 中变为 `leftright`，而预期保留 `left\\ud83dright`；恢复补丁后通过。
- `pnpm exec vitest run packages/llm/llm-pi-ai/tests/prefix-binding.spec.ts`：1 个文件、11 项全部通过。
- `pnpm exec vitest run packages/llm/llm-pi-ai --maxWorkers=2`：25 个文件、535 项全部通过。首次整包运行有一个既有 adapter 用例短暂失败（得到空内容而非 `hello`）；该用例单独重跑通过，整包重跑也全部通过。
- `pnpm run test:docs`：21/21 门禁通过；双语 README 配对 sidecar 已重录。
- `NODE_OPTIONS="--max-old-space-size=8192" pnpm run build`：10/10 门禁通过（0 failed、0 skipped），覆盖最新 `build:artifacts` 与 `build:check`。
- 补丁自检：`pnpm install` 成功应用更新后的补丁，变更可应用到 pi-ai 1.3.0 原始分发文件。

上游 CI 与评审尚未完成。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 确认 pi-ai 清理了签名覆盖文本却保留原 signature，并验证 JSON 序列化可安全携带孤立代理项 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选定只在 Anthropic 已签名 thinking 分支跳过 surrogate 清理，未签名 thinking 和普通文本保持现有清理路径 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 用报告中的 lone-surrogate 场景覆盖第二轮请求体，并用移除补丁的反向验证确认回归 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成 pi-ai 补丁 hunk、锁文件 hash、双语 README、回归测试与 fork 分支提交推送 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
