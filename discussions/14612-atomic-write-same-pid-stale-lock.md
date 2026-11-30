# #14612 — dsh-atomic-write：崩溃留下的 PID 1 锁永不被接管（草稿，未发布）

Status: 认领评论与中英文回复均已发布（2026-11-30）；认领评论：https://github.com/deepseek-ai/deepseek-harness/discussions/14612#discussioncomment-20028281；回复：https://github.com/deepseek-ai/deepseek-harness/discussions/14612#discussioncomment-20028289。

Scope: 本回复只覆盖 `withFileLock` 的接管判定：同 PID 的遗留锁如何被识别为已死前任的锁。不改锁文件格式，不涉及 dshmarket、凭据存储的其余行为，也不改变跨主机或跨 PID 命名空间的限制。

---

## English

Confirmed on upstream `master` `841f76d3c5`, and fixed on fork branch `fix/atomic-write-same-pid-stale-lock` (head `64d4657be2`). Posting is on hold — this is a draft reply describing fork work; nothing below claims upstream merged it.

**What we confirmed.** Your mechanism analysis is accurate, including the part that says the `pid === process.pid` guard exists for a good reason. `holderExited` returns false for the reader's own PID, so a lock naming it always counts as held; `takeOverExitedLock` therefore never removes it, and `withFileLock` waits out `waitMs` and throws `FileLockError` `FILE_LOCK_TIMEOUT`. In a container whose only process is PID 1, every restart reuses the dead holder's PID, so the reuse is not an edge case there — it is the normal case, exactly as you describe.

**What the fix does.** We took your option 1. A lock naming the contender's own PID is read the same way as any other record: the lock file's modification time is compared with the moment this process started, and a lock older than that names a crashed predecessor that held the same PID, so it is taken over. The takeover still runs through the existing claim protocol — under the claim the lock is re-read and re-judged, and it is removed only while it still holds the same record and that record still proves the holder gone — so a lock that another writer recreated in the meantime is not removed.

Two details worth stating:

- The process start is recomputed at each judgement as `Date.now() - process.uptime() * 1000`, not captured once at module load. File timestamps and `Date.now()` both come from the wall clock, so when the clock is adjusted both ends move together and a lock this process just wrote is never mistaken for a predecessor's.
- The comparison keeps a 2-second margin. A filesystem that stores file times only to the second — FAT to two seconds, ext3 and HFS+ to one — truncates a fresh lock's timestamp below the moment the process started, and the filesystem samples file times from a coarse clock; the margin covers both, so the margin is what keeps in-process exclusion intact. The cost is that a container restarting faster than two seconds after the crash still waits once and times out; the restart after that reclaims the lock.

We did not take your option 2. A `<pid> <starttime>` record is the general fix — it also covers a PID another live process reused — but today's parser treats a longer record as incomplete and waits on it, so every writer sharing a home would have to upgrade together. We kept the lock format unchanged and left that case to the operator, as the current documentation does.

**One clarification about the reproduction script.** The script writes the lock with the live process, so its timestamp is that of the running process and the lock legitimately stays held — under this fix as well as the current code. What distinguishes the container case is the timestamp of the *earlier* incarnation's file. The regression test therefore writes the lock with the contender's own PID and ages its timestamp, which is the shape a crashed PID 1 leaves behind; against the pre-fix source that test fails with exactly your `FILE_LOCK_TIMEOUT`.

**Verification.** The new cases cover both directions: a lock naming this process and older than this process is taken over and removed, while a lock this process holds keeps a second writer waiting, so two `withFileLock` calls in one process still exclude each other. Full `packages/util/atomic-write` suite: 38 tests pass with 100% coverage of the package source; the `packages/credentials` and `packages/util` suites (1159 tests) pass, covering the `withFileLock` callers; lint and the documentation gates pass. The takeover case fails against the pre-fix source with the error you reported.

**Limit of this evidence.** Fork-only work: upstream takes reports here, not pull requests. The verification is at the package level, on Linux; we did not run your container, so the end-to-end path — a PID 1 killed while holding `.credentials.yaml.lock` — is not reproduced here beyond the unit-level shape of the leftover lock.

---

## 中文

已在 upstream `master` `841f76d3c5` 复核属实，并在 fork 分支 `fix/atomic-write-same-pid-stale-lock`（head `64d4657be2`）上修复。本条暂不发布——这是描述 fork 工作的回复草稿，不代表上游已合入。

**已确认的事实。** 你的机制分析准确，包括「`:96` 存在是有正当理由的」那一点。`holderExited` 对读取者自身 PID 返回 false，于是记录着它的锁永远算持锁，`takeOverExitedLock` 不会移除它，`withFileLock` 等满 `waitMs` 后抛 `FileLockError` `FILE_LOCK_TIMEOUT`。容器里只有一个进程，每次重启都拿到 PID 1，因此 PID 复用在那里不是边缘情况，而是常态——正如你所述。

**修法。** 我们采用了你的方案 1。记录着竞争者自身 PID 的锁与其他记录同样判定：把锁文件的修改时间与本进程启动时刻比较，锁早于该时刻即说明它属于持有过同一 PID 的已崩溃前任，因此可以被接管。接管仍走原有的认领文件协议——在认领之下重新读取并重新判定，只有记录未变、且该记录仍能证明持有者已死时才移除锁——因此期间被其他写入方重新创建的锁不会被移除。

有两点值得说明：

- 本进程启动时刻在每次判定时按 `Date.now() - process.uptime() * 1000` 重新计算，而不是在模块加载时取一次常量。文件系统时间戳与 `Date.now()` 同取挂钟，系统时钟被调整时两端一起移动，本进程刚写下的锁不会被误判成前任的。
- 比较留出 2 秒余量。只精确到秒的文件系统（FAT 2 秒，ext3 与 HFS+ 1 秒）会把新锁的时间戳截断到进程启动之前，文件时间也取自粗时钟；余量同时覆盖这两者，也正是余量保证了进程内互斥不受影响。代价是：崩溃后 2 秒内重启的容器，这一次启动仍会等待并超时，再下一次重启才会接管该锁。

我们没有采用方案 2。`<pid> <starttime>` 是更通用的修法——它同时覆盖「PID 被另一个存活进程复用」——但今天的解析器把更长的记录视为不完整而继续等待，共享同一 home 的写入方必须一起升级。我们保持锁格式不变，把那种情形仍留给操作者，与当前文档一致。

**关于复现脚本的一点澄清。** 该脚本用活着的进程写下锁，其时间戳就属于这个运行中的进程，因此该锁理应继续被持有——在本次修复下与当前代码下都是如此。区分容器场景的是**更早那一次化身**留下的文件时间戳。因此回归用例写成「记录为竞争者自身 PID、但时间戳早于本进程启动」，也就是崩溃的 PID 1 留下的形状；在修复前的源码上，该用例失败时报出的正是你报告中的 `FILE_LOCK_TIMEOUT`。

**验证。** 新增用例覆盖两个方向：记录为本进程 PID 且早于本进程启动的遗留锁被接管并清理，而本进程持有的锁仍让第二个写入方等待——同一进程的两个 `withFileLock` 依旧互相排斥。`packages/util/atomic-write` 全套 38 用例通过且该包源码覆盖率 100%；`packages/credentials` 与 `packages/util` 两套（1159 用例）通过，覆盖 `withFileLock` 的调用方；lint 与文档门禁通过。接管用例在修复前的源码上失败，错误与你报告的一致。

**证据边界。** 仅 fork 工作：上游在此收报告而非 PR。验证在包层面、于 Linux 上完成；我们没有运行你的容器，因此「持锁的 PID 1 被 kill」这一端到端路径，除遗留锁的单元级形状外并未在此复现。
