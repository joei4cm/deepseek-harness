## Motivation

上游 Discussion #14612 报告：`@deepseek-ai/dsh-atomic-write` 的 `withFileLock` 只在「锁记录的 PID 没有任何进程」时接管遗留锁；`holderExited` 对 `pid === process.pid` 直接返回 false（活着的进程不能被判定为已退出），于是记录着自身 PID 的锁永远被视为持锁。

容器里只有一个进程，它每次重启都拿到 PID 1。进程在持锁期间被 OOM kill / SIGKILL 后，`<file>.lock` 留在原地，下一次启动读到的正是自己的 PID：等待、超时、抛 `FileLockError` `FILE_LOCK_TIMEOUT`，此后对该文件的每次写入都失败。当被守护的文件是 `$DSH_HOME/.credentials.yaml` 时，dsh 起不来；报告者的容器因此在崩溃循环里重启了 15 分钟，只能手工删锁。

按当前 upstream `master` `841f76d3c5` 复核属实：`holderExited` 的自身 PID 分支、`takeOverExitedLock` 的接管条件与 `withFileLock` 的等待/超时语义与报告一致。本 PR 采用报告者的方案 1（同 PID 且锁早于本进程启动即视为已死的前任），保留方案 2（记录启动身份）不采纳。

Refs #14612

## Changes

**Interface changes**:

无。锁文件格式（`<pid>\n`）、`withFileLock` / `writeFileAtomic` 的签名、`FileLockError` 的 code 与消息都不变。

**Behavior changes**:

- `holderExited` 读取自身 PID 分支时不再无条件判定为持锁：锁文件的修改时间早于本进程启动（留出文件系统时间戳粒度的余量）即说明锁属于一个持有过同一 PID 的已崩溃前任，该锁可被接管。活进程创建的锁不可能早于该进程启动，因此进程内互斥（同一进程的两个 `withFileLock` 仍互相排斥）保持不变。
- 本进程启动时间按 `Date.now() - process.uptime() * 1000` 在每次判定时重新计算，而不是模块加载时取一次常量：文件系统时间戳与 `Date.now()` 都取自挂钟，系统时钟被调整时两端一起移动，不会把自身的新锁误判为陈旧。
- 余量为 2 秒：只精确到秒（FAT 为 2 秒、ext3/HFS+ 为 1 秒）的文件系统会把新锁的时间截断到本进程启动之前，余量覆盖该截断以及文件系统采样文件时间所用的粗时钟。
- 接管仍走原有的认领文件协议：认领后重新读取锁的记录与时间戳，只在记录未变且当前状态仍证明持有者已死时才移除锁。因此同一 PID 的锁在认领期间被重新创建（新的时间戳）时不会被移除。
- 报告者方案 2（`<pid> <starttime>` 记录启动身份）未采纳：锁格式变更会让旧读取方把新记录判为不完整而继续等待，所有共享同一 home 的写入方必须同时升级。

**Module responsibilities and dependencies**:

| 包 | 职责 | 本 PR 的变化 |
|---|---|---|
| `dsh-atomic-write` | 原子文件替换与跨进程写锁 | 改动：同 PID 的遗留锁按锁文件时间与本进程启动时间判定是否可接管 |

依赖边不变；无新增依赖；vendor 未改动。

**Compatibility and migration**: 锁文件格式未变，旧锁与新锁互读。只有「记录的是竞争者自身 PID」这一分支的行为改变：此前永远等待，现在在锁早于本进程启动时接管。其余情形（记录为空或不完整、记录的是另一个存活进程、跨主机或跨 PID 命名空间）保持原样，仍需操作者处理。代价：容器在崩溃后 2 秒内重启时，那一次启动仍会等待并超时，下一次启动才会接管该锁。

**How to validate this change**: 负对照先行——把 `packages/util/atomic-write/src/index.ts` 换回 `origin/master`，新增用例「takes over the lock a crashed predecessor left under this process's own PID」失败，错误与报告一致（`FileLockError: atomic-write: timed out waiting for the writer lock`）；恢复后全绿。

## Testing

- `pnpm exec vitest run packages/util/atomic-write --maxWorkers=2` —— 38 用例全过；新增 2 个用例：同 PID 且时间戳早于本进程启动的遗留锁被接管（锁文件随后被清理），以及本进程持锁时第二个写入方仍然等待（进程内互斥不变）。
- 负对照：换回 `origin/master` 后上述接管用例失败，报错与报告中的 `FILE_LOCK_TIMEOUT` 一致。
- `pnpm exec vitest run packages/credentials packages/util --maxWorkers=2` —— 54 文件 / 1160 用例通过（`withFileLock` 的调用方含 credentials-local、app-boot、config-editor、plugin-manager、plugin-market、llm-deepseek）。
- 覆盖率：`packages/util/atomic-write/src/**` 语句/分支/函数/行 100%（CI 的 per-file 门禁要求）。
- `pnpm run lint` —— 0 错误；`pnpm run test:docs` —— 21 门全过（README 中英对照已重录）；全量 typecheck 交 CI。
- 快照判断：本次改动不改变模型可见内容，无需新快照。

## AI Usage

由 Claude Code 辅助实现：缺陷复核、修复方案取舍（采用报告者的方案 1，未采用方案 2 及其格式兼容代价）、时钟与文件系统时间戳粒度分析、测试与文档编写。

🤖 Generated with [Claude Code](https://claude.com/claude-code)
