## Motivation

共享 `Menu` 的 portal 卡片用 `max()` 夹取由 `anchor()` 派生的 inset；Chromium 在布局后应用滚动补偿，粘性或滚动容器中的触发器会让夹取值漂移，对话增长时 composer 里的菜单（如权限 chip）会远离触发器。Refs #14718（Discussion）。

## Changes

**Interface changes**：无。

**Behavior changes**：共享 `Menu` 的 portal 卡片及其 `position-try` 候选中由 `anchor()` 派生的 inset 不再用 `max()` 夹取；窗口边距改由不含 `anchor()` 的对侧 inset 与 `position-try` 兜底提供，与 `docs/web-styling.md` 的规则及 composer stat 面板（`ContextMeter`、`stat-dialog`）一致。粘性 composer 中对话增长时，菜单保持与触发器的锚定。

**Module responsibilities and dependencies**：无。`ui-primitives` 的 `Menu` 样式与 `apps/web` 的浏览器测试各自归原负责人，不新增 workspace 包依赖。

**GUI evidence**：未嵌入 GIF。本次改动由生产 CSS 的浏览器 e2e 覆盖（见 Testing）；真实应用录制与设计或产品评审待完成。

## Testing

**Test design**：

| 场景 | 修改前 | 修改后 | 覆盖 |
|---|---|---|---|
| 粘性 composer 中对话增长，共享 `Menu` 打开在触发器上方 | 卡片与触发器间距由 4px 漂移到 152px | 保持 4px | `apps/web/tests/anchored-panels.e2e.ts` 新增共享 `Menu` 用例 |
| 菜单位置与横向锚定 | 既有行为 | 不变 | `menu-position.e2e.ts`、`anchored-panels.e2e.ts` 第二用例 |
| 其余 composer 面板 | 既有行为 | 不变 | `ContextMeter`、`stat-dialog` 用例 |

**Test entries**：

- 本地：`NODE_OPTIONS="--max-old-space-size=4096" pnpm vitest run --config vitest.web.config.ts apps/web/tests/anchored-panels.e2e.ts apps/web/tests/menu-position.e2e.ts --maxWorkers=2 -t Chromium`：Chromium 通道 9 项通过。把 `Menu.module.css` 恢复为修改前版本后，新用例按预期失败（`above` 由 4 变为 152）。
- 本地：`NODE_OPTIONS="--max-old-space-size=4096" pnpm vitest run --config vitest.web.config.ts apps/web/tests/context-menus.e2e.ts --maxWorkers=2`：24 项通过。
- 本地：`NODE_OPTIONS="--max-old-space-size=4096" pnpm run test:gui --maxWorkers=2`：854 个文件、15,144 项通过（2 项跳过）。
- 本地：`NODE_OPTIONS="--max-old-space-size=4096" pnpm run build`：10/10 门禁通过；`pnpm run typecheck`：5/5 通过；`pnpm run lint` 通过。
- 本地：`packages/experimental/client-ui-forge` 的 `local-head.host.spec.ts` 为 git 密集型 host 规格，本机 5s 超时（11 项失败），与本改动无关；WebKit 通道因本机缺少系统依赖无法运行，由 CI 覆盖。

真实应用 GIF、WebKit 通道、CI 与设计或产品评审尚未完成。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 100% | AI 将报告定位为粘性 composer 中共享 `Menu` 的锚点 inset 夹取漂移。 |
| design 方案设计 | auto 模型自主 | 100% | AI 选择按 `docs/web-styling.md` 与 composer stat 面板把锚点 inset 改为线性。 |
| testing 验收测试 | auto 模型自主 | 100% | AI 选择粘性座浏览器回归、既有位置用例与 GUI 套件。 |
| implementation 技术实现 | auto 模型自主 | 100% | AI 完成样式、测试、本地验证与分支推送。 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理评审意见。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
