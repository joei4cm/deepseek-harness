# #14512 — 长会话把 host 顶到 V8 堆上限后 SIGABRT（draft, unpublished）

Status: the one-line takeover claim on #14512 needs explicit per-discussion user authorization naming #14512, so neither the claim nor this reply has been published. This draft stays unpublished until the user authorizes posting for #14512 specifically.

Scope: this draft covers the validator-consistency item of the report (建议 1). The report's memory growth root cause is not addressed by our branch, and the reply says so.

## English

We took the validator-consistency item of this report and landed the fix on branch `fix/assistant-settlement-write-admission` (based on upstream `master` `841f76d3c5`).

Your diagnosis of that item was exact, and the inconsistency was real: the write path admitted an `assistant/message` or `assistant/attempt` whose payload lacked `turn`, `step`, or `stream`, while the restore path refuses such a row — so the session could be written and then not reopened.

`Session.append` now applies that same rule before the event enters the log, so a settlement without those fields is refused at the append call and never reaches the log or the persistence queue. Both paths share one implementation of the rule (`assertAssistantSettlementFields`), so they cannot drift apart again. The read side is unchanged: the storage contract, the v3→v4 decoder, and the query tools still interpret existing logs exactly as before, and a row the restore path already refused still fails the same way. `turn` and `step` must be non-negative safe integers and `stream` must be an array; the TypeScript event map already required all three, so typed producers are unaffected and only JavaScript-side or cast payloads are.

One deliberate placement note: we did not add the rule to the format codec's own row admission. That admission also runs when reading, so the rule there would change whether existing logs can be read at all, and on the write side it fires during asynchronous encoding — the failure would surface at flush time instead of at the append call. The append site is the earlier and louder failure point, and it covers every writer that reaches a Session.

Evidence: a new spec drives the append path for a missing `stream`, a missing `turn`/`step`, a non-integer turn, and a complete settlement, and asserts that a rejected append leaves the log and the surface empty. The same spec checks that the event the restore path refuses is the event the append path refuses. Removing the append-side guard fails four of the five cases, and restoring it passes them again. The session and agent-loop suites pass (54 files, 1241 tests) with 100% coverage on both changed source files; typecheck, the documentation gates, lint, the bilingual README update and a new upgrade guide pass. There is no CI on this branch — upstream accepts no external pull requests, so the change lives on our fork.

The memory half of the report is not addressed here, and we did not try to guess at it: your own measurements show that loading the session accounts for 339 MB of the 3.6 GB, and that the remaining growth accrues while the host runs. We have not located that growth either. If you obtain the heap snapshot from `--heapsnapshot-near-heap-limit=1`, the retained-object chain in it would be the most useful input for a separate investigation; we are happy to work from that snapshot.

## 中文

我们接手了本报告中的校验不一致一项，并在分支 `fix/assistant-settlement-write-admission`（基于 upstream `master` `841f76d3c5`）上落地了修复。

你对这一项的诊断是准确的，不一致也确实存在：写入路径会接受缺少 `turn`、`step` 或 `stream` 的 `assistant/message` 与 `assistant/attempt` 载荷，而恢复路径拒绝这样的行——于是会话写得进去，却打不开。

`Session.append` 现在在事件进入日志之前应用同一条规则：缺少这些字段的结算在追加调用处被拒，既不进入日志，也不进入持久化队列。两条路径共用同一份实现（`assertAssistantSettlementFields`），不会再各自漂移。读取侧行为不变：存储契约、v3→v4 解码与查询工具对既有日志的解读完全照旧，恢复路径本就拒绝的行依旧以同样的方式失败。`turn` 与 `step` 必须是不为负的安全整数，`stream` 必须是数组；TypeScript 事件映射本来就要求这三个字段，因此类型化的生产者不受影响，只有 JavaScript 侧或做过类型断言的载荷会受影响。

关于落点有一处刻意的取舍：我们没有把这条规则加进格式编解码器自己的行准入。该准入在读取时同样执行，把规则放在那里会改变既有日志能否被读取；而在写入侧，它触发于异步编码，失败会推迟到刷盘时才浮现。追加处是更早也更响亮的失败点，而且覆盖了所有经由 Session 的写入方。

证据：新增的 spec 覆盖追加时缺少 `stream`、缺少 `turn`/`step`、`turn` 非整数，以及完整结算四种情形，并断言被拒的追加不会改变日志与 surface；同一份 spec 验证恢复路径拒绝的事件正是追加路径拒绝的事件。移除追加侧的守卫后五个用例中四个失败，恢复守卫后重新全部通过。session 与 agent-loop 的测试全部通过（54 个文件、1241 个测试），两个改动源文件覆盖率 100%；typecheck、文档门禁、lint、README 双语更新与新增的升级指南均通过。该分支没有 CI——上游不接受外部 PR，改动在我们的 fork 上。

报告中的内存部分不在本次处理范围内，我们也没有去猜：按你自己的实测，加载会话只占 3.6 GB 中的 339 MB，其余增长是在 host 运行期间累积的。我们同样没有定位到那部分增长。若你能拿到 `--heapsnapshot-near-heap-limit=1` 产出的 heap snapshot，其中的对象保留链是另开一次排查最有价值的输入，我们很乐意基于该 snapshot 继续。
