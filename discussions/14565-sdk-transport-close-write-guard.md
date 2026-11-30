# #14565 — JsonRpcLineTransport close() write-after-close（草稿，未发布）

Status: takeover claim and reply are NOT published. This draft waits for explicit per-discussion authorization naming #14565.

Scope: this reply covers the transport-level fix only. It does not change which handlers the server runs during shutdown.

---

## English

Confirmed on upstream `master` `841f76d3c5` and fixed on fork branch `fix/sdk-transport-close-write-guard` (head `4f6a04593a`). Posting is on hold — this is a draft reply describing fork work; nothing below claims upstream merged it.

**What we confirmed.** `close()` detached the input listeners and failed pending outbound requests, but a request handler still awaiting inside `handleIncomingRequest` kept its write path: after `await handler(...)` it called `this.write(...)` unconditionally, so a reply (or the `-32603` frame) could land on the output stream after `close()` returned — exactly the `ERR_STREAM_WRITE_AFTER_END` scenario you described when the stream owner ends the stream on close.

**One constraint shaped the fix.** A naive "drop writes after close" breaks a contract the SDK server already relies on: `plugin-apply.spec.ts` pins that a `session/wait` still in flight when the runtime is disposed must deliver its error reply *after* `harness.dispose()` resolves. Our first attempt (a `closed` flag that silently dropped every post-close write) made that spec time out — the reply the shutdown path owes the client was being swallowed. So the shipped semantics are drain-then-seal instead of drop-on-close:

- `close()` still detaches listeners and fails pending outbound requests synchronously, and now returns a `Promise<void>` (idempotent, never rejects).
- It waits until every reply still owed to an in-flight inbound request handler has been written, and only then seals the transport: after the returned promise resolves, `write()` is a no-op for `notify()`, late handler replies, and the `flush()` barrier alike.
- With nothing in flight, `close()` still completes synchronously, so existing fire-and-forget callers see no behavior change beyond the new guarantee.

Callers were adapted accordingly: the SDK server plugin now `await`s `transport.close()` in its dispose path (so the fiber reports unloaded only after the seal), while the client and the codex wire mark their calls `void` — safe because the promise never rejects.

**Verification.** New specs cover the two directions: an in-flight handler's normal reply *and* its `-32603` error reply are both delivered before `close()` resolves (frame contents asserted), and after resolution `notify`/`flush` write nothing — the post-seal case fails against the pre-fix source (a `notify` after close really did emit a frame). Full `packages/sdk` + `subagent-codex` suites: 28 files / 579 tests pass; the previously failing shutdown spec passes; coverage on the changed source is 100%; lint and typecheck gates pass.

**Limit of this evidence.** Fork-only work: upstream takes reports here, not PRs, and the fix has not run against a real `dsh` runtime process exit — the guarantee is pinned at the transport contract level, which is where your report located the defect.

---

## 中文

已在 upstream `master` `841f76d3c5` 复核属实，并在 fork 分支 `fix/sdk-transport-close-write-guard`（head `4f6a04593a`）上修复。本条暂不发布——这是描述 fork 工作的回复草稿，不代表上游已合入。

**已确认的事实。** `close()` 只摘除输入监听并失败挂起的出站请求；仍在 `await` 处理器里的入站请求在 `await handler(...)` 之后无条件 `this.write(...)`，于是回复（或 `-32603` 帧）可能在 `close()` 返回后才落到输出流——正是你描述的、流所有者在 close 后结束流时撞上 `ERR_STREAM_WRITE_AFTER_END` 的场景。

**一个约束决定了修法。** 天真的「close 后丢弃写入」会破坏 SDK server 已有的契约：`plugin-apply.spec.ts` 钉住了 runtime dispose 期间仍在途的 `session/wait` 必须在 `harness.dispose()` resolve 之后送达其错误回复。我们第一版实现（`closed` 标志静默丢弃一切 post-close 写入）让该用例超时——停机路径欠客户端的回复被吞了。因此最终语义是 drain-then-seal 而非 drop-on-close：

- `close()` 仍同步摘除监听、失败挂起出站请求，并返回 `Promise<void>`（幂等、永不 reject）。
- 它等待所有仍欠在途入站 handler 的回复写完后才封口；返回的 Promise resolve 之后，`write()` 对 `notify()`、迟到 handler 回复、`flush()` 屏障全部变为 no-op。
- 无在途工作时 `close()` 仍同步完成，既有 fire-and-forget 调用方除新保证外无行为变化。

调用方相应适配：SDK server 插件的 dispose 路径改为 `await transport.close()`（fiber 报告卸载完成前完成封口）；client 与 codex wire 三处/一处调用标 `void`——因为 Promise 永不 reject，这是安全的。

**验证。** 新增用例覆盖两个方向：在途 handler 的正常回复与 `-32603` 错误回复都在 `close()` resolve 前送达（帧内容有断言），resolve 后 `notify`/`flush` 不再写入——封口用例在修复前源码上失败（close 后的 `notify` 真的发出了一帧）。`packages/sdk` + `subagent-codex` 全套 28 文件 / 579 用例通过，比之前失败的 shutdown 用例通过；改动源文件覆盖率 100%；lint、typecheck 门禁通过。

**证据边界。** 仅 fork 工作：上游在此收报告而非 PR，且该修复没有对真实 `dsh` 运行时进程退出跑过——保证钉在传输契约层，正是你报告定位缺陷的层。
