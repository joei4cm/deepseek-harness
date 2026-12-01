## Motivation

聊天中的 `#L111` 文件链接能打开 Markdown 预览，但预览不会滚动到第 111 行所在的内容。见 [Discussion #14646](https://github.com/deepseek-ai/deepseek-harness/discussions/14646)。

## Changes

**Interface changes** 增加可选的 `MarkdownText.sourceLines` 属性，内置 Markdown 预览声明支持源码行导航。

**Behavior changes** 侧边栏按需读取到目标所在页，再滚动并高亮目标行对应的渲染块。行号计入开头的 YAML frontmatter。块之间的空行定位到前一个块，超出文件末尾的行号直接结束导航。同一次导航在切换预览器后不会再次跳转。

**Existing test behavior** 原测试要求 Markdown 接收行号但保持原滚动位置。现在验证它滚动到目标块，并在切换预览器时保留阅读位置。

**Module responsibilities and dependencies** None.

**GUI demonstration** 已检查组装后的 Chromium 页面截图。点击聊天链接后，第 111 行的标题出现在预览顶部并高亮。截图来自会话回放。真实模型交互 GIF 和设计或产品评审待完成。

## Testing

**Test design**

| 场景 | 修改前 | 修改后 | 覆盖 |
|---|---|---|---|
| 带 `#L111` 的聊天链接指向第二页的 Markdown 标题 | 打开文件并停在第一页 | 自动读到目标页，标题进入视口 | `markdown-file-links.e2e.ts` |
| YAML frontmatter、列表项和分页 | 预览没有源码行锚点 | 使用文件行号选择对应块 | `markdown-source-lines.client.spec.tsx`、`markdown-body.client.spec.tsx`、`text-preview.client.spec.tsx` |
| 空文档、空行和越界行号 | 行号导航直接结束 | 空文档和越界行号直接结束，块之间的空行定位到前一个块 | `text-preview.client.spec.tsx` |
| 切换预览器 | 已响应的导航不重放 | 跳转后切换预览器保留阅读位置 | `text-preview.client.spec.tsx` |

**Test entries**

- 本地 `pnpm run build`，10 项通过，包含 Host 和 Client 聚合类型检查。
- 本地 `DSH_SNAPSHOT=replay pnpm run test:web:built apps/web/tests/markdown-file-links.e2e.ts apps/web/tests/document-preview.e2e.ts --maxWorkers=2`，3 个文件通过，14 项通过，7 项未执行。浏览器用例验证了从聊天点击链接后的实际滚动位置。
- 本地 `pnpm run test:gui --maxWorkers=2`，855 个文件通过，15,156 项通过，2 项跳过。
- 本地 `pnpm run doc-sync`（`DSH_GATE_CONCURRENCY=1`），43 项门禁全部通过。
- 本地 Markdown 渲染、DOM 兼容性、文档导航与所属覆盖率套件，覆盖率门槛对改动文件逐文件 100%。测试覆盖首个块之前的空行、块之间的空行、多页加载、预览器切换和越界行号。
- 本地 `pnpm run test:docs`，21 项通过。双语 README 的配对记录已更新。

<details><summary>Proof</summary>

构建 `10 passed, 0 failed`。浏览器 `3 files passed, 14 tests passed (21)`。GUI `855 files passed, 15156 tests passed, 2 skipped`。文档门禁 `43 passed, 0 failed, 0 skipped`。文档快检 `21 passed, 0 failed, 0 skipped`。覆盖率 `81 files passed, 1277 tests passed`，改动文件语句/分支/函数/行均 100%。

</details>

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|:--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 追踪文件链接和预览器的行号传递。 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选择沿用分页导航，将源码行映射到 Markdown 渲染块。 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 设计跨页链接、frontmatter 和切换预览器的用例。 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 实现行号映射、滚动和双语文档。 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理评审评论。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
