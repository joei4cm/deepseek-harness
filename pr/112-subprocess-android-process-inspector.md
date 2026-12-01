## Motivation

上游 Discussion #14688 指出：`createProcessInspector()` 只分派 `linux`、`darwin`、`win32`，而 Node 在 Android 上报告 `process.platform === 'android'`，于是终端路径抛出 `subprocess-local: terminal inspection is unsupported on platform android`，Android 上的终端与持久 shell 完全不可用。

Refs #14688

## Changes

**Interface changes**:

- None。`createProcessInspector(platform, arch, internals)` 的签名与既有参数含义不变。

**Behavior changes**:

- `platform === 'android'` 现在与 `linux` 一样返回 Linux 进程检查器，而不是抛出「unsupported on platform android」。Android 暴露与 Linux 相同的进程表（`/proc`、`kill()`），因此终端的前台进程组、stdin 等待判定、进程树/会话快照与存活检查都沿用同一实现。
- 其余平台的分派不变：`darwin` 仍用 macOS 检查器，`win32` 仍用 Windows 检查器，未列出的平台（如 `freebsd`）仍抛出同一错误。
- Android 上若内核不提供 syscall 编号，`isStdinWaiting` 已按既有逻辑返回 `false`，终端仍可打开。

**Module responsibilities and dependencies**:

| 包 | 职责 | 本 PR 的变化 |
|---|---|---|
| `dsh-subprocess-local` | 宿主子进程提供方：解析可执行文件、分配受管范围与真实终端会话、收集输出并在退出时回收 | 改动：进程检查器分派把 Android 归入 Linux 实现 |

依赖边：

- 无新增、无删除
- 反向边：无

**Existing test behavior**:

- 既有断言未变：`freebsd` 等未支持平台仍抛出 `unsupported on platform freebsd`，`darwin`/`win32`/`linux` 的行为不变。
- 新增一条 Android 分派用例，验证 `createProcessInspector('android', 'arm64', …)` 走 `/proc` 路径（`foregroundPgid` 返回 stat 中的 tpgid），而不是 macOS 的 `ps` 路径。

**范围边界**:

- 本 PR 只解决终端检查这一处 Android 缺口。同一作者报告的另外两项 Android 问题（#14687 会话持久化的 flock/硬链接、#14689 原生 addon 缺 Android 预编译）不在本 PR 范围内，Android 上的完整可用性仍需它们各自处理。
- Android 上的进程 containment 仍走既有的「无原生受管范围」fallback 并给出警告；本 PR 不改变 containment 选择。
- 本机没有 Android 设备，未在真实 Android 上验证；验证覆盖分派逻辑与 Linux 检查器在注入式 `/proc` 假数据下的行为。
- 本 PR 不改动产品界面，未附演示 GIF：改动发生在进程检查层，无可视界面。

## Testing

**Test design**:

| 场景 | 改动前 | 改动后 | 覆盖测试 |
|---|---|---|---|
| Android 平台分派 | 抛出 `unsupported on platform android` | 返回 Linux 检查器，读取 `/proc` | `uses the Linux process inspector on Android` |
| 未支持平台（`freebsd`） | 抛出 `unsupported on platform freebsd` | 仍抛出同一错误 | `returns undefined for missing or invalid foreground groups and dispatches platform inspectors`（既有） |
| Linux/macOS/Windows 分派 | 各自检查器 | 不变 | 既有分派用例（`linux`、`darwin`、`win32`） |

**Test entries**（本地运行，分支 `fix/subprocess-android-process-inspector`，基于 upstream `master` `841f76d3c5`；无 CI 证据——上游不接受外部 PR，分支在 fork）：

- `NODE_OPTIONS='--max-old-space-size=4096' pnpm exec vitest run packages/subprocess/subprocess-local/tests/process-inspector.spec.ts --maxWorkers=2`：1 个测试文件、14 个测试全部通过。
- `NODE_OPTIONS='--max-old-space-size=4096' pnpm exec vitest run packages/subprocess/subprocess-local/tests/process-inspector.spec.ts packages/subprocess/subprocess-local/tests/process-exit.spec.ts packages/subprocess/subprocess-local/tests/terminal.spec.ts --coverage --coverage.include='packages/subprocess/subprocess-local/src/process-inspector.ts' --maxWorkers=2`：3 个测试文件、72 个测试全部通过；`process-inspector.ts` 覆盖率为语句 100%（201/201）、分支 100%（154/154）、函数 100%（45/45）、行 100%（164/164），满足仓库的逐文件 100% 门槛。
- 负向对照：临时把 `src/process-inspector.ts` 还原为 upstream `master` 版本后重跑 `process-inspector.spec.ts`，新增用例如期失败（1 失败 / 13 通过），随后恢复修复版本。
- `NODE_OPTIONS='--max-old-space-size=4096' pnpm exec vitest run packages/subprocess/subprocess-local/tests/ --maxWorkers=2`：16 个测试文件中 13 个通过、1 个跳过、2 个失败；406 个测试中 396 个通过、7 个跳过、3 个失败。3 个失败均为本机 Linux 环境下的既有失败，与本 PR 无关，已在基线提交（`841f76d3c5`，stash 掉本 PR 改动后）逐一复现：`spawn-runner.spec.ts` 的 Windows 可执行文件 PATH 语义用例（1 个）、`shell-activity.spec.ts` 的 Zsh 终端活动用例（单独运行 1 个失败，并发全量运行时偶发第 2 个）。
- `pnpm exec oxlint`（两个改动文件）与 `git diff --check` 通过。
- 推送时的 pre-push 增量 `pnpm run typecheck` 通过。
- 未运行 `test:docs` / `doc-sync`：本 PR 不含任何文档改动，包 README 也不枚举平台矩阵，无需更新。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 确认报告者给出的分派表与源码一致，并把根因定位为 Android 平台名未被分派 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选择让 Android 复用 Linux 检查器而非新增实现，并确认 `isStdinWaiting` 已有降级 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 选定 Android 分派、未支持平台与既有平台三类断言面，并以负向对照证明新用例是承重项 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成分派改动、注释与一条单元用例，无文档改动 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
