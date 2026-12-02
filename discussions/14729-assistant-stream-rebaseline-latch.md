<!-- Status: draft, not published. Target: Discussion #14729. Check for new comments before any authorized publication. -->

# 认领草稿（未发布）

我们接手。

# 中文回复草稿（未发布）

针对报告中 Assistant 流索引失步导致的重复 rebaseline，分支在首次 chunk 索引错配时清除活跃 attempt，随后忽略该 attempt 的剩余帧，直到替换 baseline 或新的 start 到达。首次错配仍会请求重建。

确定性单元测试中，首次错配后的 1,000 条帧在旧实现中各返回 rebaseline，新实现中均被忽略；替换 baseline 后下一条连续帧正常接收。包级 1,172 项测试通过，旧实现未通过新增回归断言。这是决策次数，不是实际 follow 重开次数；端到端耗时和内存尚未测量。

报告中的其他性能问题不在此分支范围。实际应用、CI 和评审仍待完成。分支：https://github.com/joei4cm/deepseek-harness/tree/fix/assistant-stream-rebaseline-latch

# English reply draft (unpublished)

For the repeated rebaseline caused by an Assistant stream chunk index mismatch, this branch clears the active attempt on the first mismatch. Remaining frames for that attempt are ignored until a replacement baseline or a new start arrives. The first mismatch still requests a rebaseline.

In a deterministic unit test, each of 1,000 subsequent frames returned rebaseline with the old implementation; all are ignored with the fix, and the next dense frame is accepted after a replacement baseline. The package suite passed 1,172 tests, and the new regression assertion failed against the old implementation. These are decision counts, not actual follow restarts; end-to-end time and memory have not been measured.

The other performance issues in the report are outside this branch. Real-application validation, CI, and review remain pending. Branch: https://github.com/joei4cm/deepseek-harness/tree/fix/assistant-stream-rebaseline-latch
