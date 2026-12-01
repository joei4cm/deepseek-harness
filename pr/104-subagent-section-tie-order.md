## Motivation

子智能体活动时间相同时，较早的目录条目排在前面，新条目可能被折叠隐藏；参考 [Discussion #14624](https://github.com/deepseek-ai/deepseek-harness/discussions/14624)。

## Changes

**Interface changes:** None。

**Behavior changes:** 子智能体分栏仍按运行状态及活动时间排序；活动时间相同时按创建时间倒序，创建时间也相同时按目录事件倒序。更新双语说明。

**Existing test behavior:** 原有用例要求打平时保留目录顺序；现在改为优先显示较新的目录条目，避免它们被折叠隐藏。

**Module responsibilities and dependencies:** None。

**GUI demonstration:** 尚无真实模型交互的演示 GIF；浏览器回放覆盖了组装页面，但不能代替真实模型录屏。

## Testing

**Test design**

| 场景 | 修改前 | 修改后 | 覆盖 |
|---|---|---|---|
| 活动时间相同、创建时间不同 | 目录顺序 | 创建时间倒序 | `conversation-ui.client.spec.tsx` |
| 活动时间及创建时间相同 | 目录顺序 | 目录事件倒序 | 组件测试、`subagent-conversation.e2e.ts` |
| 七项及以上折叠 | 打平时早期条目可见 | 打平时后记录的条目可见 | 同上 |

**Test entries:**

- 本地：`pnpm exec vitest run packages/client/ui-subagent/tests/conversation-ui.client.spec.tsx --maxWorkers=2`：79 项通过。
- 本地：重建该客户端包后，`DSH_SNAPSHOT=replay pnpm exec vitest run --config vitest.web.config.ts apps/web/tests/subagent-conversation.e2e.ts --maxWorkers=2`：18 项通过。回放场景覆盖真实组装页面及折叠操作，并非真实模型调用。
- 本地：`pnpm run test:gui --maxWorkers=2`：854 个文件、15144 项通过，2 项跳过。
- 本地：`DSH_GATE_CONCURRENCY=1 pnpm run doc-sync`：43 项通过。
- 本地：修改的 TS/TSX 文件通过 `pnpm exec oxlint`，`git diff --check` 通过；推送钩子的增量类型检查 5 项通过。

<details><summary>Proof</summary>

组件：79 passed；浏览器回放：18 passed；GUI：854 files passed，15144 passed，2 skipped；doc-sync：43 passed。

</details>

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 核对时间及目录事件顺序。 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选择创建时间及目录事件作为排序依据。 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 设计打平、折叠与浏览器回放用例。 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 实现排序、测试及文档。 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理评审评论。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
