## Motivation

上游 Discussion #6317 报告了 `terminal-bash` 的两处 CPU 热点。其 finding 1（`utf8Tail` 对整个 scrollback 缓冲区逐字符重扫）已被 upstream master 上的增量式 `BoundedTextBuffer` 消除——`utf8Tail` 现在只在 `read()` 的受限切片上调用，PTY 每块输出不再重扫缓冲区。finding 2 仍然成立：macOS 上每次前台观察要 fork 两次 `/bin/ps`，即一次整表 `-axo` 扫描加一次 `ps -o tpgid= -p` 单进程查询；而 `terminal-bash` 的就绪轮询在终端发送进行中按其自身节奏反复调用前台观察，每次都同步 fork+exec，阻塞事件循环。

Refs #6317

## Changes

**Interface changes**:

None。未新增或删除公开导出、命令、参数、配置键、协议或持久化格式。`ProcessSnapshot` 增加的是包内可选方法，不属于该包的公开导出面。

**Behavior changes**:

- `packages/subprocess/subprocess-local/src/process-inspector.ts` 的 macOS 进程表读取改为 `ps -axo pid=,ppid=,lstart=,tpgid=`，行解析同时取回 `tpgid` 列（无控制终端时为 `-`，记为 undefined）。`ProcessRow` 增加 `tpgid` 字段。
- `ProcessSnapshot` 增加可选方法 `foregroundPgid?(pid)`，由 `PosixProcessSnapshot` 实现：从同一次扫描得到的行里回答该进程的控制终端前台进程组（`tpgid > 0` 才算数）。平台表不带该列的实现不提供该方法。
- Linux 扫描把 `/proc/<pid>/stat` 里本就解析出的 `tpgid` 一并带进行，`snapshot().foregroundPgid(pid)` 与既有 `LinuxProcessInspector.foregroundPgid(pid)` 取值同源。
- `packages/subprocess/subprocess-local/src/terminal.ts` 的 `inspectForeground()` 与 `inspectActivity()` 改为优先用这一次进程表观察回答前台进程组，答不出时才回退到原有的单进程查询。**每次 macOS 前台观察的 `/bin/ps` fork 由两次降为一次**，就绪轮询按其节奏重复时同比例下降。
- 可观察语义有一处收窄：前台进程组的取值时刻从「进程扫描之后的一次独立查询」变为「与进程扫描同一次读取」。此前两者之间发生的前台组切换不再被本次观察看到，属于同一次观察内的统一口径。
- 表答不出时（macOS 行无 `tpgid`、Windows 实现不提供该方法）回退路径与此前完全一致，行为不变。
- 包 README 双语新增一条 Known Limitations：macOS 每次前台/活动观察仍要读整张进程表，耗时随宿主进程数增长；用 PTY 描述符上的原生 `tcgetpgrp` 去掉这次 fork 属于未实现的后续工作。

**Module responsibilities and dependencies**:

None。未新增或删除包，未增删工作区包之间的运行时依赖，未转移包职责。

## Testing

**Test design**:

| 场景 | 改动前 | 改动后 | 覆盖测试 |
|---|---|---|---|
| macOS 前台观察（0/2/10 个后代） | 2 次 `/bin/ps` fork：整表扫描 + `ps -o tpgid= -p` 查询 | 1 次 fork：整表扫描自带 `tpgid` | `forks /bin/ps once per macOS foreground inspection` |
| macOS 快照回答前台进程组 | 快照没有该能力 | 快照按扫描行回答 `tpgid` | `reads tpgid and process trees, contains cycles, and identity-fences signals` |
| macOS 行没有控制终端（`tpgid` 为 `-`） | — | 快照回答 undefined，回退查询照旧 | 同上（`foregroundPgid?.(13)` 为 undefined） |
| Linux 快照回答前台进程组 | 快照没有该能力 | 取 `/proc` 的 `tpgid`，与 `foregroundPgid()` 同源 | `parses stat safely, captures only the rooted process tree, and signals identities` |
| 平台表不带该列的实现（Windows） | 走 `inspector.foregroundPgid` | 快照无该方法，仍走 `inspector.foregroundPgid` | `windows-inspector.spec.ts` 既有用例 |
| 快照能回答时的选择 | — | 用快照的值，不再单独查询 | `takes the foreground group from the process-table observation the poll already read` |

负向对照：把 `terminal.ts` 两处改回 `this.inspector.foregroundPgid(this.pid)`，恰好两个新用例失败（`takes the foreground group from the process-table observation the poll already read`、`forks /bin/ps once per macOS foreground inspection`），其余 67 个通过；恢复修复后 69/69。

既有测试行为变化说明：macOS 的 `ps` 固定表已包含 `tpgid` 列，因此测试夹具的 `ps` 行末补了一列 `tpgid` 值；`process-table read amplification` 的 shell 表夹具同样补了该列。

**Test entries**（本地运行，基于 upstream `master` `841f76d3c5`）:

- `pnpm exec vitest run packages/subprocess/subprocess-local/tests/process-inspector.spec.ts packages/subprocess/subprocess-local/tests/terminal.spec.ts --maxWorkers=2`：2 个文件、69 个测试全部通过。
- `pnpm exec vitest run packages/subprocess/subprocess-local/tests/process-inspector.spec.ts packages/subprocess/subprocess-local/tests/terminal.spec.ts packages/subprocess/subprocess-local/tests/local.spec.ts --maxWorkers=2 --coverage --coverage.include='packages/subprocess/subprocess-local/src/process-inspector.ts' --coverage.include='packages/subprocess/subprocess-local/src/terminal.ts'`：3 个文件、101 个测试全部通过；两个改动源文件语句/分支/函数/行覆盖率 100%（479/479、324/324、101/101、401/401）。
- 负向对照：临时把 `terminal.ts` 改回独立查询重跑上面两个文件，恰好 2 个新用例失败（67/69 通过）；恢复修复后 69/69。
- `pnpm exec vitest run packages/subprocess/subprocess-local/tests/ --maxWorkers=2 --coverage ...`：16 个文件、408 个测试中 394 通过、13 跳过、1 失败；失败项 `spawn-runner.spec.ts > resolves Windows executables with target-cwd and PATH search semantics` 在 upstream `master` 同一提交上同样失败（把四个改动文件换回 master 版本复跑结果一致），与本改动无关。
- `pnpm exec vitest run packages/terminal/terminal-bash/tests/ --maxWorkers=2`（消费方）：6 个文件、117 个测试通过、3 个跳过。
- 其他验证：`pnpm exec oxlint packages/subprocess/subprocess-local` 通过；`git diff --check` 通过；`pnpm run typecheck` 通过（5/5）；`pnpm run test:docs` 通过（21/21）；`pnpm run doc-sync` 通过（43/43）；`pnpm run verify-translation-pairing --write packages/subprocess/subprocess-local/README.md` 重录配对。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 复核 #6317 的两处 finding：finding 1 在 master 上已被增量式 `BoundedTextBuffer` 消除，finding 2 的两次 `ps` fork 仍成立 |
| design 方案设计 | auto 模型自主 | 95% | Agent 决定把 `tpgid` 并入同一次进程表读取、以可选方法挂在快照上并保留单进程查询作为回退，不引入原生 ioctl |
| testing 验收测试 | auto 模型自主 | 95% | Agent 设计 fork 计数与快照取值用例，并以改回独立查询的负向对照证明命中缺陷 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成进程表列扩展、快照方法、`terminal.ts` 两处调用与 README 双语更新 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
