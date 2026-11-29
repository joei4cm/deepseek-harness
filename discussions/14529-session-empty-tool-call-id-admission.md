# #14529 — 空 tool-call id 写坏会话日志（草稿，未发布）

Status: takeover claim and reply are NOT published. This draft waits for explicit per-discussion authorization naming #14529.

Scope: this reply covers only the P0 write-side item (refuse a tool call with an empty identity before it reaches the log). The P1 pi-ai adapter hardening lives in the dependency, not this repository; the P2 read-side recovery path is deliberately not added; the diagnostic-error request is out of scope.

## English

We took the P0 item of this report and landed it on branch `fix/session-empty-tool-call-id-admission`, based on upstream `master` `841f76d3c5`.

The write path had no tool-call identity check. A provider that reports an empty `id` for a tool call reached the log verbatim through the assistant message and its dispatch, and the released-format reader rejects a stored tool call with an empty `id`. Because such a record is not a torn physical tail, the write-side torn-tail repair never runs and the reader rejects the whole log. Session event admission now refuses an `assistant/message` whose content holds a `tool-call` block with an empty `id`, and refuses a `tool/call` event with an empty `callId`. The append is rejected before the log or the message surface changes, the same admission runs on fork seeds, persistence restore, and query snapshots, and the turn ends as a recorded `turn/end` error whose text names the rule.

Evidence: the new unit cases assert that both appends are refused and that the log is unchanged; the seed/load table asserts the same shape is refused when imported; a new agent-loop regression streams a tool call with an empty id and asserts that neither `assistant/message` nor `tool/call` is committed and that the turn ends with `{ kind: 'error', error: { code: 'UNKNOWN' } }` naming the rule. Both negative controls fail on the pre-fix source — the unit case because the append succeeds, the end-to-end case because the malformed assistant message is committed. The affected suites pass (59 files, 1358 tests), lint and whitespace checks pass, the repository typecheck passes, and one recorded-session snapshot scenario passes. There is no CI on this branch because upstream accepts no external pull requests; the change is on our fork.

We did not add a nonempty-`name` rule: the released reader requires a nonempty `id` and requires `tool/call` to match the advertised call, but it accepts an empty `name`, so a write-side `name` rule would refuse logs the reader still reads. We also did not change the pi-ai adapter, which is an installed dependency rather than repository source, and we did not add a read-side recovery path for logs that are already corrupt; the frame-boundary truncation in your report remains the remedy for an already-damaged log. The `ToolCallRecovery` path you flagged is covered by the same fix: it only reacts to committed `tool/call` events, and a dispatch with an empty `callId` can no longer be committed.

## 中文

我们接手了本报告的 P0 项，并在分支 `fix/session-empty-tool-call-id-admission`（基于 upstream `master` `841f76d3c5`）上落地。

写入端原先没有 tool-call 身份校验。provider 给出空 `id` 的 tool call 会经 assistant 消息及其派发原样落盘，而 released-format 读取端拒绝存储中 `id` 为空的 tool call；由于该记录不是物理撕裂尾，写入端的撕裂尾修复不会触发，读取端于是拒绝整份日志。现在 Session 事件准入拒绝内容中含空 `id` `tool-call` 块的 `assistant/message`，也拒绝 `callId` 为空的 `tool/call`。追加在日志或消息表面发生变化前即被拒绝；fork 种子、持久化恢复与 query 快照走同一准入；该回合以已记录的 `turn/end` error 收尾，错误文本指明该规则。

证据：新增单事件用例断言两类追加都被拒绝且日志不变；seed/load 表驱动用例断言同一形状在导入时即被拒绝；新增 agent-loop 回归用例流式给出空 `id` 的 tool call，断言既不提交 `assistant/message` 也不提交 `tool/call`，且回合以 `{ kind: 'error', error: { code: 'UNKNOWN' } }` 收尾并指明规则。两处负向对照在改动前源码上都如期失败——单元用例因为追加成功，端到端用例因为畸形 assistant 消息被提交。相关测试套件通过（59 个文件、1358 个测试），lint 与空白检查通过，仓库 typecheck 通过，一个录制会话快照场景通过。该分支没有 CI，因为上游不接受外部 PR；改动在我们的 fork 上。

我们没有新增 `name` 非空规则：读取端要求 `id` 非空、要求 `tool/call` 与已广告调用一致，但接受空 `name`，因此写入端的 `name` 规则会拒绝读取端仍能读回的日志。我们也没有修改 pi-ai 适配器——它是安装依赖而非仓库源码；没有为已经损坏的日志增加读取端恢复路径，报告中的按 frame 边界截断仍是已损坏日志的处置办法。你提到的 `ToolCallRecovery` 路径由同一修复覆盖：它只对已提交的 `tool/call` 事件反应，而 `callId` 为空的派发已无法提交。
