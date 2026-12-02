<!-- Status: draft, not published. Target: Discussion #14742. Check for new comments before any authorized publication. -->

# 认领草稿（未发布）

我们接手。

# 中文回复草稿（未发布）

感谢详尽的报告与生产数据，根因定位完全准确。我们按建议在摘要调用层落地了有界重试，并把你提到的适配器侧分类也一并覆盖。

**改动**（`packages/compaction/compaction-basic/src/summarizer.ts` 的 `summarizeWithLlm`）：空完成现在被视为可重试条件——干净结束但没有任何非空文本块，或终止 finish 携带 `EMPTY_RESPONSE` 码——在判定失败前最多发起 3 次调用（含首次），每次尝试使用独立的 `BlockAssembler` 并在发起前检查 `signal.throwIfAborted()`。你建议的「不重试 finishError」我们做了一个小的扩展：`EMPTY_RESPONSE` 本身就是适配器对同一类空完成的规范分类（`dsh-llm` 的错误码文档明确其「可安全重试」），默认 DeepSeek 路由的空内容响应正是经此路径抛出；只修文本分支会让默认路由仍然卡死，所以两类空完成统一重试。其余终止失败（`max-tokens`、`aborted`、其他错误码、图片输出 `UNSUPPORTED_CONTENT`）仍在首次出现时抛出。穷尽后空文本分支抛出 `summarization produced no text summary content after 3 attempts`（保留原消息前缀），`EMPTY_RESPONSE` 穷尽时重抛带原错误码的 `LlmError`。

**与建议补丁的两处差异**：
1. 重试次数是固定上界 3（含首次），没有新增配置项——它是单次摘要调用内部的韧性细节，而非 `compactionRetries`/`maxOverflowRetries` 那样的策略预算；若维护者认为需要可配置，评审中可以再加。
2. 多次尝试的 provider 用量按字段求和写入 `compaction/summary`（可选计数仅在每次尝试都上报时保留），避免把重试成本漏记。

**验证**：
- `compaction-basic` 包 5 个文件 190 项通过；新增用例覆盖空文本/EMPTY_RESPONSE 的成功与穷尽、终止失败恰好 1 次调用、usage 求和与可选计数、中止传播；将 `summarizer.ts` 恢复为修改前版本后新增用例按预期失败。
- `summarizer.ts` 覆盖率 100%（含全部新分支）；`compaction`、`compaction-image-offload` 相邻包 256 项通过；typecheck 5/5、`test:docs` 21/21。
- 边界：没有录制真实模型下间歇空响应的 GIF（该现象依赖采样抖动，无法稳定复现录屏）；上游 CI 与评审尚未完成。分支：https://github.com/joei4cm/deepseek-harness/tree/fix/compaction-empty-summarizer-retry

# English reply draft (unpublished)

Thank you for the detailed report and the production numbers — the root cause is exactly right. We landed a bounded retry at the summarization call along the lines you suggested, and covered the adapter-side classification you mentioned as a secondary note as well.

**Change** (`summarizeWithLlm` in `packages/compaction/compaction-basic/src/summarizer.ts`): an empty completion is now a retryable condition — a clean finish carrying no non-empty text block, or a terminal finish coded `EMPTY_RESPONSE` — re-issued for up to 3 calls in total (first included) before it fails the compaction, with a fresh `BlockAssembler` and a `signal.throwIfAborted()` check per attempt. We made one small extension to your "not on finishError" suggestion: `EMPTY_RESPONSE` is the canonical adapter classification of this same empty-completion flake (the `dsh-llm` code documentation states such attempts are safe to repeat), and the default DeepSeek route surfaces empty content through exactly this path — fixing only the text branch would leave the default route wedged, so both empty flavors retry together. Every other terminal failure (`max-tokens`, `aborted`, other codes, image output's `UNSUPPORTED_CONTENT`) still throws on first occurrence. After exhaustion the text branch throws `summarization produced no text summary content after 3 attempts` (keeping the original message prefix), and an exhausted `EMPTY_RESPONSE` rethrows the coded `LlmError`.

**Two differences from your suggested hunk**:
1. The bound is a fixed 3 total attempts with no new config field — it is a resilience detail inside one summarization call, not a policy budget like `compactionRetries`/`maxOverflowRetries`; if maintainers want it configurable, that can be added in review.
2. Provider usage across attempts is summed into `compaction/summary` (optional counters kept only when every attempt reported them), so retry cost is not under-recorded.

**Verification**:
- The `compaction-basic` package passes 5 files and 190 tests; new cases cover empty-text/EMPTY_RESPONSE success and exhaustion, exactly-one-call terminal failures, usage summing with optional counters, and abort propagation; reverting `summarizer.ts` makes the new cases fail as expected.
- `summarizer.ts` coverage is 100% including all new branches; the sibling `compaction` and `compaction-image-offload` packages pass 256 tests; typecheck 5/5 and `test:docs` 21/21.
- Boundary: no GIF from a real-model intermittent empty response (the flake depends on sampling and cannot be recorded reliably); upstream CI and review are still pending. Branch: https://github.com/joei4cm/deepseek-harness/tree/fix/compaction-empty-summarizer-retry
