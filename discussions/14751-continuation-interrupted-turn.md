<!-- Status: draft, not published. Target: Discussion #14751. Check for new comments before any authorized publication. -->

# 认领草稿（未发布）

我们接手。

# 中文回复草稿（未发布）

感谢报告，根因定位准确。我们按建议落地了投影侧的修复，并核实了你不确定的第 3 点。

**改动**（`packages/api/session-controller/src/continuation.ts`）：`turn/end` 分支现在把 `reason.kind === 'interrupted'` 视为可续失败，只要求存在已入档的人类输入（普通用户消息或空重试消息），不要求最后一次 attempt 失败——正如你分析的，assistant 消息落地后工具执行中崩溃时 `failedAttempt` 已被清除，这类中断最需要「继续」。`error` 原因保持原判定（白名单错误码 + 失败 attempt），`completed` / `max-tokens` / `blocked` / `forked` / `aborted` 仍不显示。

**stateVersion 必须升版**：已核实。`session-projection` 把 `stateVersion` 写进检查点行的 `ver`，只有 `ver === def.stateVersion` 的行才会被复用（`packages/session/session-projection/src/index.ts` 的 restore 路径），所以 4 → 5 会让旧检查点按版本不匹配重新计算，不会出现「旧缓存说没有、实际有」的滞后。

**验证**：
- `continuation.host.spec.ts` 新增 interrupted 用例：未失败 attempt 的中断、assistant 消息已落地后崩溃的中断都给出续写 seq；无已入档输入的中断仍为 `null`；修改前新增用例按预期失败。
- Web 端到端 `apps/web/tests/interrupted-turn.e2e.ts` 在真实浏览器里复现了你描述的界面：修改前输入框是禁用的 `Send message`，修改后 golden 显示 `Continue generating`（中文界面为「继续生成」），golden 只改一行。
- session-controller 包 52 个文件 1172 项通过；构建 10/10、类型检查 5/5、文档门禁 21/21。

**边界**：没有录制真实模型轮次下的 GIF；上游 CI 与评审尚未完成。分支：https://github.com/joei4cm/deepseek-harness/tree/fix/continuation-interrupted-turn

# English reply draft (unpublished)

Thank you for the report — the root cause is exactly as you traced. We landed the projection-side fix along the lines you suggested and verified the one point you were unsure about.

**Change** (`packages/api/session-controller/src/continuation.ts`): the `turn/end` branch now treats `reason.kind === 'interrupted'` as a continuable failure, requiring only admitted human input (an ordinary user message or an empty retry message) and no longer requiring the last attempt to have failed — as you analyzed, a crash during tool execution after the assistant message landed clears `failedAttempt`, and those are the interruptions that most need "continue". `error` reasons keep the previous rule (allowlisted code plus a failed attempt); `completed`, `max-tokens`, `blocked`, `forked`, and `aborted` still show nothing.

**The state version must be bumped**: confirmed. `session-projection` writes `stateVersion` into the checkpoint row's `ver`, and only rows whose `ver` matches the live definition are reused (the restore path in `packages/session/session-projection/src/index.ts`), so 4 → 5 makes stored checkpoints recompute instead of serving a stale "not continuable" answer.

**Verification**:
- New interrupted cases in `continuation.host.spec.ts`: an interrupted turn whose last attempt never failed, and one whose assistant message had already landed before the crash, both yield the continuation seq; an interrupted turn without admitted input stays `null`; the new cases fail before the change as expected.
- The web end-to-end `apps/web/tests/interrupted-turn.e2e.ts` reproduces your UI description in a real browser: before the change the composer showed a disabled `Send message`; after it, the golden shows `Continue generating` (「继续生成」 in Chinese), a one-line golden change.
- The session-controller package passes 52 files and 1172 tests; the build passes 10/10, typecheck 5/5, and the documentation gates 21/21.

**Boundary**: no GIF recorded from a real model round; upstream CI and review are still pending. Branch: https://github.com/joei4cm/deepseek-harness/tree/fix/continuation-interrupted-turn
