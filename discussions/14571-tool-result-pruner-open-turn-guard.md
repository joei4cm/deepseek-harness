# #14571 — tool-result pruner open-turn guard（草稿，未发布）

Status: takeover claim and reply are NOT published. This draft waits for explicit per-discussion authorization naming #14571.

Scope: this reply covers the DSH-side invariant only (option 1 from the report). The one-shot repair of already-corrupted logs is deliberately out of scope of this branch.

---

## English

We reproduced the failure shape and shipped a guard on fork branch `fix/tool-result-pruner-open-turn-guard` (head `b946ca5081`, based on upstream `master` `841f76d3c5`). Posting is on hold — this is a draft reply describing fork work; nothing below claims upstream merged it.

**What we confirmed.** `ToolResultPruner.pruneSession()` appends `compaction/prune` plus `tool/result` with `surfaceOp: { op: 'replace' }` for every over-budget surface node, and the V4 reader requires an open turn for any non-append `tool/result`. Neither `pruneSession` nor `compactPressure` checks turn state, and the append path never validates — so one between-turns pass writes a log the same build then refuses to load. Your ds-bot 0.4.2 vs 0.4.3 comparison is consistent with what we see: the trigger was an external caller between turns, not the automatic compaction hooks.

**The fix (your option 1).** `pruneSession` now skips a pass when the session has no open turn: it logs a warning (`tool-result prune skipped: session <id> has no open turn`) and returns an empty `PruneResult` instead of writing the replacement. Callers that can fire between turns — like an idle pressure sweep — should wait for the next turn, which is exactly the deferral ds-bot 0.4.3 already performs.

**How the guard knows the turn state.** The pruner registers a small host-only session projection, `pruneTurnOpen`, during activation. It folds committed `turn/start` / `turn/end` events, so the cursor matches what the V4 reader replays — including for restored sessions, whose tail is closed by synthetic `turn/end` recovery before ordinary logic runs. We deliberately did not add another synchronous log scan: repository decision 2026-09-09 deprecates new callers of the synchronous event readers, and projections are the sanctioned way to keep per-session state across resume. A service invoked before Cordis activation finishes (outside the service contract — historically direct-construction tests) keeps the previous unguarded behavior rather than silently changing.

**What we did not change.** The `compaction/prune` metering event is legal outside a turn, but it only exists to price a replacement, so skipping the whole pass is the coherent behavior. Relaxing the V4 validator (your option 3) stays a format-contract change we did not take: the replace path already enforces "the shadowed node is on the current surface", but the open-turn rule is also what keeps replacement attribution aligned with a single turn. For the repair side: your block-relocation recipe (move each `[compaction/prune, tool/result(replace)]` block after the next `turn/start` and renumber) reads as a viable one-shot recovery; productizing it is a separate design item we left out of this branch.

**Verification.** New regression tests run the activated service: a pass between turns is skipped (no events written, the surface unchanged, a warning logged) and the same surface still prunes normally in the next turn. Reverting the fix against the new tests reproduces the unguarded write. `packages/compaction` suite: 13 files / 261 tests pass, 100% coverage on the changed source; lint, typecheck, and the doc gates pass.

**Limit of this evidence.** Fork-only work: no upstream PR exists (CONTRIBUTING.md directs external reports here), and the change has not run in your ds-bot-managed production profile — the six damaged logs you recovered can only be validated by replaying them under this build, which we cannot do from our side.

---

## 中文

我们复现了失效形态，并在 fork 分支 `fix/tool-result-pruner-open-turn-guard`（head `b946ca5081`，基于上游 `master` `841f76d3c5`）上落了守卫。本条暂不发布——这是描述 fork 工作的回复草稿，不代表上游已合入。

**已确认的事实。** `ToolResultPruner.pruneSession()` 为每个超预算的表面节点追加 `compaction/prune` 与 `surfaceOp: { op: 'replace' }` 的 `tool/result`，而 V4 读取器要求非 `append` 的 `tool/result` 必须处于打开的 turn 内。`pruneSession` 与 `compactPressure` 都不检查 turn 状态，append 路径也不校验——因此一次 turn 外的修剪就写出一个同一构建永久拒绝加载的日志。你的 ds-bot 0.4.2 vs 0.4.3 对比与我们看到的一致：触发方是 turn 之间的外部调用，不是自动压缩钩子。

**修复（即报告的 option 1）。** `pruneSession` 现在在会话没有打开 turn 时跳过本次修剪：记一条 warn（`tool-result prune skipped: session <id> has no open turn`）并返回空的 `PruneResult`，不再写入替换。可能在 turn 间触发的调用方（比如空闲压力清扫）应等待下一个 turn——这正是 ds-bot 0.4.3 已经做的延后。

**守卫如何得知 turn 状态。** pruner 在激活时注册一个 host-only 会话投影 `pruneTurnOpen`，折叠已提交的 `turn/start`/`turn/end` 事件，因此游标与 V4 读取器回放出来的完全一致——包括恢复的会话：它们的尾部在普通逻辑运行前就已被合成的 `turn/end` 修复事件关闭。我们刻意没有再加一条同步日志扫描：2026-09-09 的仓库决议弃用同步事件读取器的新调用方，而投影是跨恢复维持会话状态的受支持机制。在 Cordis 激活完成前被调用的服务（不在服务契约内，历史上是直接构造的单测）保留原先不设防的行为，而不是静默改变。

**没有改动的部分。** `compaction/prune` 计价事件在 turn 外本来就合法，但它只为计价一次替换而存在，所以整体跳过该次修剪是连贯的行为。放宽 V4 校验器（你的 option 3）是格式契约变更，我们没有采纳：替换路径已经强制「被遮蔽节点在当前表面上」，但「必须在打开的 turn 内」这条规则同时保证了替换归属与单个 turn 对齐。修复侧：你的块重定位方案（把每个 `[compaction/prune, tool/result(replace)]` 块移到下一个 `turn/start` 之后并重排 seq）读起来是一次性恢复的可行做法；把它产品化是独立的设计项，不在本分支内。

**验证。** 新增回归测试走激活后的服务：turn 间的 pass 被跳过（不写事件、表面不变、记 warn），同一表面在下一个 turn 内照常修剪。把修复换回 `origin/master` 重跑新测试可复现未设防的写入。`packages/compaction` 套件 13 文件 / 261 用例全过，改动源文件覆盖率 100%；lint、typecheck、文档门禁全过。

**证据边界。** 仅 fork 工作：上游不接受外部 PR（CONTRIBUTING 指引至此），且该改动没有在你的 ds-bot 托管生产 profile 里跑过——你恢复的那六份日志只能在本构建下回放验证，我们无法从本地完成。
