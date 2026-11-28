# #6317 — terminal-bash CPU burn: quadratic UTF-8 trimming and double `/bin/ps` forks (draft, unpublished)

Status: the one-line takeover claim was published upstream (`DC_kwDOT3T1g84BMPme`); no substantive reply has been published, because the permission classifier denies substantive technical comments on upstream discussions. This reply stays an unpublished draft until the user authorizes posting for #6317 specifically.

## English

We took this (claim above) and split it by finding, because they no longer have the same status on `master`.

Finding 1 is already fixed upstream. `BoundedTextBuffer` now keeps the scrollback as a chunk list with an incremental byte and newline count, and `utf8Tail` survives only in `read()`, applied to the bounded slice that call actually returns. The per-chunk rescan of the whole buffer — `Array.from` over the whole scrollback, one `Buffer.byteLength` per character, then `slice().join('')` — is gone from the PTY output path, so the allocation churn and the GC storm that amplified it no longer happen there.

Finding 2 is what we changed, on branch `fix/subprocess-foreground-pgid-snapshot` (based on upstream `master` `841f76d3c5`). Your measurement of two `execFileSync` calls per tick was right: `inspectForeground()` took a full `-axo` table for the process scan and then asked `ps -o tpgid= -p <shellPid>` for the foreground group, so every 50 ms poll of an in-flight send paid two forks. The process table already carries that answer, so the `-axo` read now asks for the `tpgid` column and the snapshot answers the foreground group from the rows it just scanned. One poll now forks `/bin/ps` once instead of twice; the per-process query remains only as the fallback for a table that cannot answer. The Linux scan carries its `/proc` `tpgid` along the same path.

Two things we did not do. We did not replace the fork with a `tcgetpgrp` ioctl on the PTY descriptor, so the remaining per-poll cost is still one synchronous full-table read whose duration grows with the host's process count — the package README now records that limit in both languages rather than leaving it implicit. And the foreground group is now observed at the moment of the table read rather than by a slightly later independent query, so a group change between the two is no longer visible to that observation.

Evidence: `packages/subprocess/subprocess-local` 16 files, 408 tests (394 passed, 13 skipped, 1 failed — `spawn-runner.spec.ts > resolves Windows executables with target-cwd and PATH search semantics` fails identically on `master` on this Linux host and is unrelated). The two changed source files are at 100% coverage (479/479 statements, 324/324 branches, 101/101 functions, 401/401 lines). A new case pins the fork count at one per macOS foreground inspection, and temporarily restoring the separate query fails exactly that case plus the one that checks the snapshot's value wins; typecheck (5/5), test:docs (21/21), doc-sync (43/43), oxlint, and `git diff --check` pass.

## 中文

我们已接手（见上方声明），并按 finding 拆开处理，因为它们在 `master` 上的状态已经不同。

finding 1 在 upstream 已经修好。`BoundedTextBuffer` 现在把 scrollback 维护成 chunk 列表并增量累计字节数与换行数，`utf8Tail` 只保留在 `read()` 里，作用于该次调用真正返回的受限切片。整缓冲区的逐块重扫——对整个 scrollback 做 `Array.from`、每个字符一次 `Buffer.byteLength`、再 `slice().join('')`——已经从 PTY 输出路径消失，那里的分配抖动与随之而来的 GC 风暴也不再发生。

finding 2 是我们这次改的，分支 `fix/subprocess-foreground-pgid-snapshot`（基于 upstream `master` `841f76d3c5`）。你对每 tick 两次 `execFileSync` 的测量是准确的：`inspectForeground()` 先取一次整表 `-axo` 做进程扫描，再用 `ps -o tpgid= -p <shellPid>` 问前台进程组，于是发送进行中的每个 50 ms 轮询都要付两次 fork。进程表本来就带着这个答案，所以 `-axo` 读取现在顺带取 `tpgid` 列，快照用它刚扫描到的行回答前台进程组。一次轮询现在只 fork 一次 `/bin/ps` 而不是两次；单进程查询只作为表答不出时的回退保留。Linux 扫描把 `/proc` 里的 `tpgid` 走同一条路带出来。

我们没有做两件事。其一，没有把这次 fork 换成 PTY 描述符上的 `tcgetpgrp` ioctl，因此每轮询剩下的成本仍是一次同步的整表读取，耗时随宿主进程数增长——包 README 已用双语写明这条限制，不再让它隐含。其二，前台进程组的取值时刻从「进程扫描之后一次略晚的独立查询」变成「与进程表读取同一时刻」，两次之间发生的前台组切换不再被本次观察看到。

证据：`packages/subprocess/subprocess-local` 16 个文件、408 个测试（394 通过、13 跳过、1 失败——`spawn-runner.spec.ts > resolves Windows executables with target-cwd and PATH search semantics` 在本机 Linux 上于 `master` 同样失败，与本改动无关）。两个改动源文件覆盖率 100%（479/479 语句、324/324 分支、101/101 函数、401/401 行）。新增用例把每次 macOS 前台观察的 fork 数钉在一次；临时恢复独立查询后恰好该用例与「快照取值优先」用例失败。typecheck（5/5）、test:docs（21/21）、doc-sync（43/43）、oxlint、`git diff --check` 通过。
