# Discussion #14664 reply draft

## English

The Client derived a submission's placement from the running bit alone, and that bit can lag behind the Host. A prompt the Host queued behind a running turn therefore kept its Chat echo, and QueueDock hid the Host's own next-turn row for the whole wait.

The proposed client change reads the turn state from the durable log's turn boundaries and uses it beside the running bit. A durable next-turn insertion moves a waiting Chat echo into the queue, where the Inbox projection hands it over to the Host's own row. A history window that starts inside a turn still yields the turn state, an inherited fork seed does not, and the first prompt of an idle session stays in Chat until its own turn claims it.

Focused tests cover the prediction, the Host proof, the projection arriving first, a truncated history, an inherited seed, and the idle first prompt. An isolated real-model application check showed the queued prompt in the strip and the editor opening and closing; it did not reproduce the stale-status race. A privacy-cropped demonstration is recorded locally; attachment, design review and CI are still pending. [Discussion #14664](https://github.com/deepseek-ai/deepseek-harness/discussions/14664)

## 中文

客户端此前只用运行状态推导提交回显的位置，而该状态可能落后于 Host。Host 在轮次运行时排入 `next-turn` 的提示词因此留在 Chat 回显里，QueueDock 也在整个等待期间隐藏了 Host 自己的队列行。

这个客户端改动从持久日志的轮次边界读出轮次状态，并把它与运行状态一起用于推导位置；持久 `next-turn` 插入会把等待中的 Chat 回显移入队列，再由 Inbox 投影交接给 Host 的队列行。从轮次内部开始的历史窗口仍能读出轮次状态，继承的 fork seed 不参与该判断，空闲会话的首条提示词仍留在 Chat，直到自己的轮次领取它。

定向测试覆盖了预测、Host 证明、投影先到、截断历史、继承 seed 与空闲首条提示词。独立状态下的真实模型应用检查显示排队提示词出现在队列条中，且编辑器可以打开和取消；该检查未复现状态滞后竞态。本地已录制并裁切隐私画面，附件上传、设计评审与 CI 仍待完成。[Discussion #14664](https://github.com/deepseek-ai/deepseek-harness/discussions/14664)
