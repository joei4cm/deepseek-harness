<!-- Status: draft, not published. Target: Discussion #14738. Check for new comments before any authorized publication. -->

# 认领草稿（未发布）

我们接手。

# 中文回复草稿（未发布）

感谢报告与定位。我们确认了这条链路：排队回显只在 `scheduleObservedRetirement` 里被调度一次 `requestAnimationFrame`，`finishSubmission` 是唯一移除点，而 `settlement.retiring` 的闩锁让之后的任何退休尝试都被直接拒绝。窗口一旦暂停帧时钟（切走、被遮挡、被节流），那一帧不会到达，回显就永久留在快照里；Host 队列行被领取之后，队列面板只剩这条回显，于是显示为「发送中…」并且编辑、删除、插话全部禁用。

分支上的修复很小：`scheduleFrame` 除了排下一动画帧，还额外安排一个兜底计时器。帧先到时行为完全不变——回显仍在下一帧退休，与持久条目的渲染重叠仍由渲染期 rpcId 去重隐藏；帧未到达时兜底计时器在一秒后执行同一次退休，回显只退休一次，`onRetire` 恰好触发一次。

没有采纳的部分：本次没有给 pending 行增加取消入口。那是独立的交互改动，需要设计评审与 GUI 证据；这里只修复「回显永不回收」这一状态本身。

验证：新增用例把 `requestAnimationFrame` 换成永不回调的实现，回显在兜底计时器之后被回收，且迟到的帧不会二次退休；该用例在修改前按预期失败（回显仍留在 `pendingSubmissions` 中）。session-controller 包 52 个文件 1172 项通过，ui-conversation 61 个文件 1023 项通过，构建 10/10、类型检查 5/5、文档门禁 21/21。

边界：本机没有真实模型轮次与可暂停帧时钟的窗口，未录制 GUI 证据；上游 CI 与评审尚未完成。分支：https://github.com/joei4cm/deepseek-harness/tree/fix/queued-submission-retirement

# English reply draft (unpublished)

Thank you for the report and the trace. We confirmed the chain: a queued echo is scheduled exactly once, on an animation frame in `scheduleObservedRetirement`; `finishSubmission` is the only removal point; and the `settlement.retiring` latch rejects every later retirement attempt. Once a window pauses its frame clock — switched away, occluded, throttled — that frame never arrives, so the echo stays in the snapshot forever. After the Host claims the queue row, the queue dock is left with only that echo, which then renders as "sending…" with the edit, remove, and steer actions all disabled.

The fix on the branch is small: `scheduleFrame` now schedules a fallback timer in addition to the next animation frame. When the frame arrives first, behavior is unchanged — the echo still retires on the next frame, and the render-time rpcId dedupe still hides the overlap with the durable entry. When the frame never arrives, the fallback timer performs the same retirement one second later; the echo retires once and `onRetire` fires exactly once.

What we did not take on: this branch does not add a cancel affordance to the pending row. That is a separate interaction change that needs design review and GUI evidence; here we only repair the state where the echo is never reclaimed.

Testing: the new case replaces `requestAnimationFrame` with an implementation that never calls back; the echo is reclaimed after the fallback timer, and a frame that arrives late does not retire it twice. The case fails before the change as expected (the echo remains in `pendingSubmissions`). The session-controller package passes 52 files and 1172 tests, ui-conversation passes 61 files and 1023 tests, the build passes 10/10, typecheck passes 5/5, and the documentation gates pass 21/21.

Boundary: this machine has no real model round and no window whose frame clock can be paused, so there is no GUI recording; upstream CI and review are still pending. Branch: https://github.com/joei4cm/deepseek-harness/tree/fix/queued-submission-retirement
