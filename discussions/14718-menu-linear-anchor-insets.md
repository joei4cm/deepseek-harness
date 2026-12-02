<!-- Status: draft, not published. Target: Discussion #14718. Check for new comments before any authorized publication. -->

# 认领草稿（未发布）

我们接手。

# 中文回复草稿（未发布）

感谢报告。我们在当前 Chromium（149）上用生产 CSS 与应用 DOM 形态（slot `display: contents`、粘性座 `will-change: transform`、portal 卡片）测量：菜单打开时与 chip 对齐，`display: contents` 祖先不影响锚点解析。但共享 `Menu` 的 portal 卡片用 `max()` 夹取 `anchor()` 派生的 inset，Chromium 在布局后应用滚动补偿，粘性座中对话增长时夹取值会漂移——实测菜单与触发器的间距由 4px 漂移到 152px。这与 `docs/web-styling.md` 的线性 inset 规则及 composer stat 面板（`ContextMeter`、`stat-dialog`，081affb313）是同一类问题，共享 `Menu` 当时未覆盖。

分支把共享 `Menu` 的锚点 inset 改为线性，并把它纳入粘性座浏览器回归：修复前新用例按预期失败（间距 152px），修复后保持 4px。Chromium 通道 `anchored-panels` 与 `menu-position` 共 9 项通过，`context-menus` 24 项通过，`test:gui` 15,144 项通过，构建、类型检查与 lint 通过；WebKit 通道本机缺少系统依赖，由 CI 覆盖。

边界：报告中的 Chromium 134 `display: contents` 锚点解析失败场景本机无法验证（沙箱限制，未获 `--no-sandbox` 授权）。若浏览器确实无法解析 `anchor()`，CSS 侧无法恢复位置，需要 JS 测量回退（#13577 的方向），这属于架构决策，未在本分支范围。真实应用 GIF 与设计评审待完成。分支：https://github.com/joei4cm/deepseek-harness/tree/fix/menu-linear-anchor-insets

# English reply draft (unpublished)

Thank you for the report. On current Chromium (149), with the production CSS and the app's DOM shape (slot `display: contents`, sticky seat with `will-change: transform`, portaled card), the menu opens aligned with its chip, and a `display: contents` ancestor does not affect anchor resolution. However, the shared `Menu` portal card clamps its `anchor()`-derived insets with `max()`, and Chromium applies scroll compensation after layout, so the clamped value drifts from a trigger in a sticky or scrolling container — measured here as the menu-to-trigger gap growing from 4px to 152px while the transcript streams. This is the same class the repository fixed for the composer stat panels (`ContextMeter`, `stat-dialog`, 081affb313) under the linear-inset rule in `docs/web-styling.md`; the shared `Menu` was not covered.

The branch makes the shared `Menu`'s anchor insets linear and adds it to the sticky-seat browser regression: the new case fails before the fix (152px gap) and holds 4px after. Chromium `anchored-panels` and `menu-position` pass 9 cases, `context-menus` passes 24, `test:gui` passes 15,144 tests, and build, typecheck, and lint pass; the WebKit lane cannot run on this host (missing system dependencies) and is left to CI.

Boundary: the Chromium 134 `display: contents` anchor-resolution failure could not be verified locally (sandbox restriction, no `--no-sandbox` authorization). If a browser truly cannot resolve `anchor()`, CSS cannot recover the position and a JS-measured fallback (#13577's direction) is needed; that is an architecture decision outside this branch. A real-application GIF and design review remain pending. Branch: https://github.com/joei4cm/deepseek-harness/tree/fix/menu-linear-anchor-insets
