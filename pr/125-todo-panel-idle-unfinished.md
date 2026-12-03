## Motivation

回合结束后，Todo 面板仍把最后一次 `todo_write` 留下的 `in_progress` 行渲染为无限转圈的「进行中」，空闲会话里一直显示有工作在跑。Refs #14827（Discussion）。

## Changes

**Interface changes**：`TodoPanelProps` 新增必填字段 `running: boolean`（`packages/client/ui-conversation/src/client/skeleton/TodoPanel.tsx`），`TodoDock` 通过 `useSession(s => s.running)` 提供它。没有新增或移除公开导出、配置键、环境变量、插件注册值或持久化格式。

**Behavior changes**：Todo 投影在 `turn/end` 后按设计保留最后一份计划（`packages/todo/tool-todo/src/index.ts` 的 `turn/start` 才清空），本次只改客户端的呈现层。会话仍在跑时，`in_progress` 行保持 `ongoing` 标记与「进行中」措辞；会话空闲时同一行降级为 `warning` 标记与新的 `unfinished` 措辞，面板头部计数同步从「N 进行中」变为「N 未完成」。`completed` 与 `pending` 行不受影响。八个语言包各新增 `todo.progress.unfinished` 与 `todo.status.unfinished` 两个键。`packages/client/ui-conversation/README.md` 与 `README.zh.md` 的 Todo dock 描述同步更新，配对 sidecar 已重录。

**Module responsibilities and dependencies**：None。只修改既有的 `dsh-client-ui-conversation` 客户端组件与其测试、文档，没有新增或删除包，没有新增或移除工作区运行时依赖，也没有在包之间移动职责。

**Existing test behavior**：既有 `TodoPanel` 用例改为显式传入 `running`，其中一处原本依赖「进行中」文案的用例改为构造 `running: true` 的会话快照；`packages/client/ui-tool/tests/assembly-surfaces.client.spec.tsx` 中 Todo 面板装配断言的头部文案从「1 进行中」更新为「1 未完成」，因为该装配夹具的会话是空闲的。其余断言未变。

**GUI evidence**：本 PR 改变用户可见的界面行为，演示 GIF 已在独立状态下录制并检查，尚未嵌入——上游不接受外部 PR，分支在 fork，待 PR 创建后通过规定的附件流程上传。

- 录制使用提交 `01e67c0b12efb7ce43f251b6f0effc084db4e5ee` 的分支构建（`pnpm run build` 10/10 门禁通过，版本串 `0.2.3-alpha.3-01e67c0-dirty`；工作树仅有未跟踪的非源码文件 `lan.overlay.yml` 与 `output/`）与本地 `pnpm dsh web` 服务，真实模型轮次（DeepSeek-V4.1-Flash，经应用正常的凭据提供路径解析，未读取或输出凭据值），全新浏览器上下文、全新 `DSH_HOME` 与 `DSH_AGENTS_HOME`，以及该 scratch profile 自己的默认工作区（应用在 `~/Documents` 下创建，录制中只生成任务清单与一篇示例文章，未读取任何用户文件）。
- 画面为 1440×900 视口的 1× 录制，源视频 21.72 秒，选取 11.0–21.7 秒连续区间，结尾停留 3 秒，编码为 1200×750、137 帧、4.1 MiB 的 GIF。期间没有使用 fixture、mock 传输或合成事件注入。
- 录制内容：模型先用 `todo_write` 建立三步计划并把第一步标为进行中，随后写一篇约八百字的示例文章；回合结束后，面板行从 `ongoing` 标记与「In progress」变为 `warning` 标记与「Not finished」，头部计数从「1 in progress · 2 pending」变为「1 not finished · 2 pending」。界面语言为应用默认的英文，因此文案是英文。
- 设计或产品评审与 CI 仍待完成，因此不能把本变更标为 ready。

## Testing

**Test design**：

| 场景 | 修改前 | 修改后 | 覆盖测试 |
|---|---|---|---|
| 回合结束后仍有 `in_progress` 行 | `data-state="ongoing"` 无限动画，文案「进行中」 | `data-state="warning"`，文案「未完成」，头部计数同步 | `demotes in-progress work to unfinished after the turn ends` |
| 空闲会话里有多个并行 `in_progress` 行 | 每行都显示「进行中」 | 每行都显示「未完成」，计数不丢 | `counts every unfinished parallel item while the session is idle` |
| `TodoDock` 跟随会话运行状态 | 不读取会话状态，文案固定 | `running` 在 true/false 之间切换时，标记与文案同步变化 | `follows session activity when demoting retained in-progress items` |
| 回合仍在运行时的 `in_progress` 行 | `ongoing` + 「进行中」 | 不变 | 既有 `marks every parallel active item…`（显式传入 `running`）与装配用例 |
| `completed` / `pending` 行 | `done` / `idle` | 不变 | 既有用例继续通过 |

**Test entries**（本地运行，分支 `fix/todo-panel-idle-unfinished`，基于 upstream `master` `841f76d3c5`；无 CI 证据——上游不接受外部 PR，分支在 fork）：

- 本地回归证明：把 `TodoPanel.tsx` 换回修改前的实现后运行新增用例，3 项按预期失败（`demotes in-progress work to unfinished after the turn ends`、`counts every unfinished parallel item while the session is idle`、`follows session activity when demoting retained in-progress items`），9 项通过；恢复修复后 12 项全部通过。
- `pnpm exec vitest run packages/client/ui-conversation/tests/todo-panel.client.spec.tsx`：1 个测试文件、12 个测试全部通过。
- `NODE_OPTIONS="--max-old-space-size=4096" pnpm run test:gui`：854 个测试文件全部通过；15147 个测试通过、2 个跳过。
- `pnpm run verify-client-ui-i18n`：通过（1509 个源码文件）。
- `pnpm run test:docs`：21/21 门禁通过；`pnpm run doc-sync`：43/43 门禁通过，README 双语配对 sidecar 已用 `verify-translation-pairing --write` 重录。
- `NODE_OPTIONS="--max-old-space-size=4096" pnpm run build`：10/10 门禁通过（0 failed、0 skipped），覆盖最新 `build:artifacts` 与 `build:check`。
- 本地真实应用检查与 GIF 录制：见上文「GUI evidence」，真实模型轮次中观察到 `ongoing` → `warning` 的切换，录制与编码产物已检查。

上游 CI 与评审尚未完成。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 确认报告的根因为 UI 无条件把 `in_progress` 当作活动状态，并把范围收敛到呈现层，不改投影语义 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选定让 `TodoPanel` 接收会话运行状态、在空闲时把残留行降级为 `warning` + `unfinished`，并为八个语言包补两个键 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 选定空闲降级、并行多行降级与 `TodoDock` 跟随运行状态三类场景，并用修改前实现做反向验证 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成组件、八个语言包、组件与装配测试、双语文档、fork 分支提交与真实应用 GIF 录制 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
