# #14480 — 实时 append 拒绝旧版 plugin source：本轮以 UNKNOWN 失败，step/start 与 turn/end 未落盘（draft, unpublished）

Status: this reply has **not** been published. Per the standing workflow, upstream claims and replies need explicit per-discussion user authorization naming #14480; this draft stays unpublished until then.

## English

Your diagnosis was exact, and we landed a fix on branch `fix/retired-plugin-source-admission` (based on upstream `master` `841f76d3c5`; the upstream repository takes no external pull requests, so the branch lives in our fork).

We reproduced the causal chain you described: the retired wrapper passes `Session.append`, the v4 released codec's `assertV4SourceRowAdmission` rejects it only when persistence encodes the buffered batch, the failed batch is pushed back and background draining pauses (so later durable events are blocked too), and `turn()`'s catch mapped the `SessionFormatError` to `UNKNOWN` — while reopen synthesized a clean interruption over the unclosed turn.

The fix moves the rejection to the admission point and keeps the code durable:

1. `Session` append/seed validation now refuses the retired `plugin` message source in every declared message slot (`user/message`, `system/message`, `developer/message`, `assistant/message`, `tool/result`, `agent/inbox/spliced` inserts, `session/title-llm-request`) with a typed `SessionMessageSourceError` (`INVALID_MESSAGE_SOURCE`) before the event commits, so the invalid event never enters the live log or the persistence queue. The check is deliberately narrow — only exact `kind === 'plugin'`; other malformed sources still reach their own validation and the durable row admission.
2. On your option 1, `agent-loop`'s turn failure mapping now preserves any `HarnessError`'s stable code in `turn/end` (`LlmError` unchanged; other non-LLM errors remain `UNKNOWN`), so this failure persists with `INVALID_MESSAGE_SOURCE` and reopening no longer synthesizes an interruption.
3. On your option 2, we chose admission-time rejection over a live rewrite to `plugin:<name>`: rewriting would fabricate a producer identity the plugin never declared, and silently rewriting a model-visible input contradicts "model-visible ⟺ logged". Skipping the event with a visible warning was also declined because silently dropping it forks the log from model input. Your one-line plugin-side workaround (`source: { kind: 'plugin:<name>' }`) remains the correct producer fix; the upgrade guide documents the migration.

Evidence: focused tests cover all seven slots, the append boundary (log and surface unchanged after rejection), a JSONL persistence regression (the failed turn flushes; the read handle returns a durable `turn/end` with `INVALID_MESSAGE_SOURCE` and no wrapper message in storage), and a generic `HarnessError` keeping its code. Reverting the three production files to `master` reproduces your report as a negative control (append stops throwing; codes fall back to `UNKNOWN`). Both SDK projections were refreshed through the real runtime: the TypeScript snapshot fixture now throws a real `HarnessError` resolved through the running Loader, and the Python single-exe scheduler-recovery scenario records the new code. Full two-package suites pass (55 files, 1253 tests) with 100% coverage on both changed source files; typecheck, doc gates, dependency checks, and lint pass locally. No CI evidence exists — upstream accepts no external PRs, so the branch is fork-only.

## 中文

你的诊断是准确的，我们已在分支 `fix/retired-plugin-source-admission`（基于 upstream `master` `841f76d3c5`；上游不接受外部 PR，分支位于 fork）上落地修复。

我们复现了你描述的完整因果链：退役包装通过 `Session.append`，v4 发布格式的 `assertV4SourceRowAdmission` 直到持久化编码缓冲批次时才拒绝它，失败批次被塞回队列、后台刷写暂停（后续持久事件同样被阻塞），而 `turn()` 的 catch 把 `SessionFormatError` 映射成 `UNKNOWN`——重开时又给未关闭的 turn 合成一次「干净中断」。

修复把拒绝移到准入点，并让错误码持久化：

1. `Session` 的 append/seed 校验现在在每个声明的消息槽位（`user/message`、`system/message`、`developer/message`、`assistant/message`、`tool/result`、`agent/inbox/spliced` 的插入项、`session/title-llm-request`）拒绝退役的 `plugin` 消息来源，抛类型化 `SessionMessageSourceError`（`INVALID_MESSAGE_SOURCE`），事件在提交前被拒——不进活动日志，也不进持久化队列。检查刻意收窄：只拒绝 `kind === 'plugin'`；其余畸形 source 仍交给各自校验与持久层行准入。
2. 对应你的建议 1：`agent-loop` 的 turn 失败映射现在保留任意 `HarnessError` 的稳定错误码（`LlmError` 不变；其余非 LLM 错误仍为 `UNKNOWN`），该失败以 `INVALID_MESSAGE_SOURCE` 持久落盘，重开不再合成中断。
3. 对应你的建议 2：我们选择准入即拒而非在线改写为 `plugin:<name>`——改写会伪造插件从未声明的生产者身份，且静默改写模型可见输入违反「Model-visible ⟺ logged」；「跳过该事件 + 可见警告」也未采纳，因为静默丢弃会让日志与模型输入分叉。你的一行插件侧规避（`source: { kind: 'plugin:<name>' }`）仍是正确的生产者修法；升级指南已写明迁移步骤。

证据：聚焦测试覆盖全部七个槽位、append 边界（拒绝后日志与 surface 不变）、JSONL 持久化回归（失败 turn 可 flush；读回句柄返回持久 `turn/end` `INVALID_MESSAGE_SOURCE`，存储中无 wrapper 消息），以及一般 `HarnessError` 保留自身码。把三个生产文件还原到 `master` 作负向对照可复现你的报告（append 不再抛错；错误码回落 `UNKNOWN`）。两套 SDK 投影均经真实运行时刷新：TypeScript 快照 fixture 改为经运行时 Loader 解析真实 `HarnessError`；Python 单文件运行时的 scheduler-recovery 场景记录新码。两包全量套件通过（55 个文件、1253 个测试），两个改动源文件覆盖率 100%；typecheck、文档门、依赖检查与 lint 本地通过。无 CI 证据——上游不接受外部 PR，分支仅在 fork。
