## 中文草稿（未发布）

排查发现，Desktop 的退出与更新检查把 `next-step` 队列中的所有消息都视为活动工作；审批策略和计划任务也会向这个队列注入不唤醒 agent 的上下文通知。修复将下一步队列中用户输入作为活动工作，保留待执行轮次、运行中的 agent 和活动后台任务的既有检查；计划提醒仍单独检查。通知本身继续保留供后续轮次使用。

本地退出与更新测试共 26 项通过，其中包含一项使用真实审批服务、agent 注册表和任务注册表的组合用例：空闲会话切换审批策略后产生的通知不再被计为活动工作；恢复旧判定时该组合用例报告活动任务。尚未验证实际 Desktop 退出流程，CI、GIF 与设计或产品评审也未完成。

## English draft (unpublished)

Desktop's quit and update checks count every `next-step` message as active work, including non-waking context notices injected by approval-policy and schedule changes. The fix counts user-authored next-step messages while retaining the existing checks for queued turns, running agents, and active background jobs. Armed reminders remain a separate check, and context notices remain available to later turns.

The focused quit and update suites passed 26 tests locally, including a composition case that mounts the real approval, agent, and job services: the notice produced by an approval-policy switch in an idle session is no longer counted as active work, and that case reports active work again when the previous predicate is restored. The actual Desktop quit flow, CI, a demonstration GIF, and design or product review remain outstanding.
