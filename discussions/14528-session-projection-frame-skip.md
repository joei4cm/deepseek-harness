# Discussion #14528 reply draft — unpublished

## English

We prepared a narrow fix on [`fix/session-projection-frame-skip`](https://github.com/joei4cm/deepseek-harness/tree/fix/session-projection-frame-skip).

The control stream applies a projection frame per key under the higher-seq-wins rule, but the Manager marked the list dirty for every received frame, even when the frame changed nothing: `ProjectionValueStore.apply()` returns early for a replayed or stale seq, and `SessionManager.handleControlFrame()` still called `this.notifier.markDirty()` unconditionally. The Client session store subscribes to that notifier and rebuilds the whole list on each notification, so a duplicate frame still produced a full list rebuild and a new set of row identities.

The fix checks the frame before it applies it: when every key the frame carries already holds a sequenced value at or beyond the frame's sequence, the frame cannot change any projected value, so the list is not rebuilt. A newer frame, a frame carrying a key that has no sequenced row yet, and a cached row keep their current behavior.

Scope: this removes the publications for frames that change nothing. It does not address the rebuild cost of a frame that does bring a new value — the host-wide fan-out and the O(N) rebuild in `projectList()` remain, so the reported render rate is not claimed to be fixed by this change.

Focused tests and the full session-controller suite pass on Linux. We have not reproduced the 166/s render rate on Windows — our evidence is store-level: a stale frame no longer produces a list publication. The [staged change description](https://github.com/joei4cm/deepseek-harness/blob/pr-descriptions/pr/102-session-projection-frame-skip.md) lists the test details.

## 中文

我们在 [`fix/session-projection-frame-skip`](https://github.com/joei4cm/deepseek-harness/tree/fix/session-projection-frame-skip) 准备了一个窄范围修复。

control 帧按 key 逐个应用，遵循「较新 sequence 胜出」的规则，但 Manager 对每一个收到的帧都把列表标记为脏：`ProjectionValueStore.apply()` 对重放或陈旧的 seq 会提前返回，而 `SessionManager.handleControlFrame()` 仍会无条件调用 `this.notifier.markDirty()`。Client 会话 store 订阅该 notifier，每次通知都重建整个列表，因此重复帧同样会产生一次完整列表重建和一批新的行标识。

修复在应用帧之前先判断：当帧携带的每个 key 都已持有不低于该帧 sequence 的 sequenced 值时，该帧不可能改变任何投影值，因此不重建列表。较新的帧、携带尚无 sequenced 行的 key 的帧，以及 cached 行保持原有行为。

范围：本 PR 只移除「帧未改变任何值」这一类无效发布。帧确实带来新值时的整表重建成本、host 端的全局广播以及 `projectList()` 的 O(N) 重建都不在本 PR 范围内，因此我们不声称本次修改解决了报告中的重渲染率。

针对性测试与 session-controller 全量测试在 Linux 上通过。我们尚未在 Windows 上复现 166/s 的重渲染率——我们的证据是存储层的：陈旧帧不再产生列表发布。[待提交的变更说明](https://github.com/joei4cm/deepseek-harness/blob/pr-descriptions/pr/102-session-projection-frame-skip.md)列出了测试细节。
