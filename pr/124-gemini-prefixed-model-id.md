## Motivation

带 provider 前缀的 Gemini 2.x 模型 id（如 `google/gemini-2.5-flash`）被 pi-ai 按 Gemini 3 的方式序列化：图片工具结果被嵌入 `functionResponse.parts` 而不是独立成一个 user 轮次，工具采样走严格模式，函数调用也带上显式 id。Refs #14823（Discussion）。

## Changes

**Interface changes**：无。没有新增或移除公开导出、配置键、环境变量、插件注册值或持久化格式。

**Behavior changes**：pi-ai 判断 Gemini 版本时，先取模型 id 最后一个 `/` 之后的部分再匹配 `gemini(-live)?-(\d+)`。因此 `google/gemini-2.5-flash` 恢复 Gemini 2.x 的行为（图片工具结果独立成一个 user 轮次、不保留显式工具调用 id、不启用严格工具采样），`google/gemini-3.0-flash` 保持 Gemini 3.x 的行为（启用严格工具采样并保留显式工具调用 id）。不带前缀的 id 行为不变。

**Module responsibilities and dependencies**：无。只修改仓库已跟踪的 pi-ai 依赖补丁 `patches/@earendil-works__pi-ai@1.3.0.patch`（`dist/api/google-shared.js` 新增一个 hunk）与 `pnpm-lock.yaml` 中该补丁的 hash，没有新增或移除任何 workspace 包，也没有新增或移除任何运行时依赖边。

**Existing test behavior**：既有测试描述的行为未改变。`packages/llm/llm-pi-ai` 的既有 Gemini 协议用例继续通过；新增用例只覆盖此前无覆盖的带前缀 id。

**GUI evidence**：无界面变化，未嵌入 GIF。本改动位于模型请求序列化层，用户可见结果由包级测试覆盖。

## Testing

**Test design**：

| 场景 | 修改前 | 修改后 | 覆盖 |
|---|---|---|---|
| 带前缀 Gemini 2.x 的图片工具结果序列化 | 嵌入 `functionResponse.parts`，与 Gemini 3 相同 | 独立成一个 user 轮次 | `gemini-protocol.spec.ts` 新增 `keeps Gemini 2.x image tool results in a separate user turn for prefixed model IDs` |
| 带前缀 Gemini 2.x 的 `requiresToolCallId` | `true`（版本未知落到 Gemini 3 分支） | `false` | 同上 |
| 带前缀 Gemini 2.x 的严格工具采样 | `true` | `false` | 同上 |
| 带前缀 Gemini 3.x 的 `requiresToolCallId` 与严格工具采样 | `true` | 不变 | 同上 |
| 不带前缀的 `gemini-2.5-*` / `gemini-3.*` | 各自的 2.x / 3.x 行为 | 不变 | 补丁只改前缀处理，原有正则与分支不变 |
| 非 Gemini 模型 id | 不变 | 不变 | 同上 |

**Test entries**：

- 本地回归证明：补丁应用前，新增用例按预期失败——`google/gemini-2.5-flash` 的图片被写入 `functionResponse.parts`，而预期是独立的 user 轮次；应用补丁后该用例通过。
- 本地：`NODE_OPTIONS='--max-old-space-size=4096' pnpm vitest run packages/llm/llm-pi-ai/tests/gemini-protocol.spec.ts`：1 个文件、3 项通过。
- 本地：`NODE_OPTIONS='--max-old-space-size=4096' pnpm vitest run packages/llm/llm-pi-ai --maxWorkers=2`：25 个文件、535 项全部通过。更早一次同命令的整包运行中，`loader-composition.spec.ts` 的 `boots with zero routes and registers one the moment settings supply a profile` 失败一次（期望回复 `hello`，实得空内容）；该用例单独重跑通过，此后整包运行不再复现。
- 本地：`NODE_OPTIONS='--max-old-space-size=4096' pnpm run build`：10/10 门禁通过（0 failed、0 skipped）。
- 本地：`pnpm run test:docs`：21/21 门禁通过；README 双语已同步，配对 sidecar 用 `verify-translation-pairing --write` 重录。
- 本地补丁自检：把补丁应用到上游原始 `dist/api/google-shared.js`（`git apply --check` 通过），产物与 pnpm 安装的文件逐字节一致；补丁头记录了上游 blob hash。
- 推送时 lefthook 预推 typecheck 通过。

上游 CI 与评审尚未完成。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 100% | AI 定位根因为 pi-ai `getGeminiMajorVersion` 只在 id 开头匹配 `gemini`，带前缀的 id 版本未知因而落到 Gemini 3 的默认分支。 |
| design 方案设计 | auto 模型自主 | 100% | AI 选择在仓库已跟踪的 pi-ai 补丁中新增一个 hunk，先剥离 id 的 provider 前缀再匹配版本，不改模型配置 API 与上游依赖版本。 |
| testing 验收测试 | auto 模型自主 | 100% | AI 覆盖带前缀 2.x 的图片序列化、显式工具调用 id 与严格工具采样三项，并确认带前缀 3.x 与不带前缀的 id 行为不变。 |
| implementation 技术实现 | auto 模型自主 | 100% | AI 完成补丁、锁文件 hash 更新、回归用例、README 双语更新与 fork 分支推送。 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理评审意见。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
