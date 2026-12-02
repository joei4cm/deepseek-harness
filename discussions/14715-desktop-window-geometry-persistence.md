<!-- Status: draft, not published. Target: Discussion #14715. Check for new comments before any authorized publication. -->

# 认领草稿（未发布）

我们接手。

# English reply draft (unpublished)

The shell now stores the main window's normal bounds and maximized state in `userData/desktop/window-state.json`. Startup restores valid state and clamps it to the matching display's work area and the window minimum; missing or invalid state uses the existing default. Resize, move, maximize, and unmaximize events save after a short delay, and close saves immediately. Fullscreen and minimized windows leave the saved normal bounds intact.

The branch passes 197 focused Desktop tests, with 100% coverage of the new state module, plus build, typecheck, and documentation gates locally. A real Electron run restored a seeded 1100 × 760 state at 80, 60, but the complete adjust-then-relaunch recording is not finished, so no GIF is claimed yet.

Branch: https://github.com/joei4cm/deepseek-harness/tree/fix/desktop-window-geometry-persistence

# 中文回复草稿（未发布）

桌面壳现在把主窗口的正常边界和最大化状态保存在 `userData/desktop/window-state.json`。启动时恢复有效状态，并夹取到匹配显示器的工作区和窗口最小尺寸；状态缺失或无效时沿用原默认值。缩放、移动、最大化和取消最大化后短暂延迟保存，关闭时立即保存；全屏或最小化不会覆盖正常边界。

分支本地通过 197 项 Desktop 聚焦测试，新状态模块覆盖率 100%，构建、类型检查和文档门禁通过。真实 Electron 运行已按预置状态恢复到 80, 60 的 1100 × 760 窗口，但“调整后完整重启”的录制尚未完成，因此暂不声称已有 GIF。

分支：https://github.com/joei4cm/deepseek-harness/tree/fix/desktop-window-geometry-persistence
