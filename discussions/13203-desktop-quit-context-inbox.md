## 中文草稿（未发布）

排查与报告一致：Desktop 的退出检查与更新准入共用同一个判定，它把 `next-step` 队列中所有消息都视为活动工作；审批服务在审批策略实际变化时会向该队列注入不唤醒 agent 的上下文通知（`source.kind` 为 `user-approval`）。从「完全权限」切到其他权限，或反向切换，都会留下这样一条通知；空闲会话没有 step 边界消费它，于是退出时被误报为「当前正在运行的任务将会中断」。

修复只改判定本身：`next-step` 中只统计 `source.kind === 'user'` 的消息，用户自己排队的输入仍会拦截；待执行的 `next-turn`、运行中的 agent、运行或停止中的后台任务保持不变，已武装的计划提醒仍由单独的检查报告。通知本身继续保留，下一轮仍会读取它。

本地退出与更新测试共 26 项通过，其中包含一项使用真实审批服务、agent 注册表和任务注册表的组合用例：空闲会话切换审批策略后产生的通知不再被计为活动工作；恢复旧判定时该组合用例报告活动任务。尚未验证实际 Desktop 退出流程，CI、GIF 与设计或产品评审也未完成。[Discussion #13203](https://github.com/deepseek-ai/deepseek-harness/discussions/13203)

## English draft (unpublished)

The investigation matches the report: Desktop's quit inspection and update admission share one predicate that counted every `next-step` message as active work, while the approval service injects a non-waking context notice (`source.kind` `user-approval`) into that queue whenever the approval policy actually changes. Switching to or from full access leaves such a notice, and an idle session has no step boundary to consume it, so quitting reports "tasks will be interrupted".

The fix changes only the predicate: within `next-step`, only `source.kind === 'user'` messages count, so user-queued input still blocks quitting; queued `next-turn` messages, running agents, and running or stopping background jobs are unchanged, and armed schedule reminders remain a separate check. The notice itself is retained for later turns.

The focused quit and update suites passed 26 tests locally, including a composition case that mounts the real approval, agent, and job services: the notice produced by an approval-policy switch in an idle session is no longer counted as active work, and that case reports active work again when the previous predicate is restored. The actual Desktop quit flow, CI, a demonstration GIF, and design or product review remain outstanding. [Discussion #13203](https://github.com/deepseek-ai/deepseek-harness/discussions/13203)
