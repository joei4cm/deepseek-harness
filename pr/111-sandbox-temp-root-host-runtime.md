## Motivation

上游 Discussion #14674 指出：宿主进程以 AppImage 方式运行时 `process.execPath` 位于 `/tmp/.mount_<name><random>/...`，而 `@deepseek-ai/dsh-sandbox-local` 的 bwrap profile 在 `workspace-write` 下用 `--tmpfs /tmp` 替换整个临时根目录，安装目录因此在沙箱内消失，每条受限命令在执行前就以 `bwrap: execvp /tmp/.mount_.../node/bin/node: No such file or directory` 失败。

Refs #14674

## Changes

**Interface changes**:

- `dsh-sandbox-local` 新增导出 `maskedTempRootEntry(path: string): string | undefined`，返回该路径在被遮蔽临时根目录下所属的条目路径，或在路径不位于该根目录下时返回 `undefined`。
- `dsh-sandbox-local` 的 `SandboxInternals` 新增可选字段 `runtimePath?: string`，替换被保留可见的宿主运行时路径，供测试注入。
- `bwrapProfileArgs(policy, runtimePath?)` 新增第二个可选参数，默认为 `process.execPath`；既有单参数调用点行为不变。

**Behavior changes**:

- bwrap profile 在 `workspace-write` 下于 `--tmpfs /tmp` 之后追加一条 `--ro-bind <条目> <条目>`：当宿主运行时位于被遮蔽的临时根目录下时，它所属的那个条目保持只读可见，受限命令因此能执行它被交给的运行时。其余临时根目录内容仍然是临时的。
- `read-only` 与 `danger-full-access` 不变：前者本就不遮蔽临时根目录，后者不使用 bwrap。
- 运行时不在临时根目录下时（例如解包安装的 AppImage、`/opt` 下的安装目录）profile 完全不变，仍是「只读根 + 临时 `/tmp` + 工作区可写绑定」。
- 提供方 README 的「Platform profiles」小节与「Known Limitations and Deferred Work」新增对应条目：只保留宿主运行时所属的那一个条目可见，临时根目录下的其他程序仍然不可见。

**Module responsibilities and dependencies**:

| 包 | 职责 | 本 PR 的变化 |
|---|---|---|
| `dsh-sandbox-local` | 宿主本地进程隔离后端：选择平台 runner，把策略表达成各平台的 mount / grant / SBPL 描述 | 改动：bwrap profile 在遮蔽临时根目录时保留宿主运行时所属条目的只读可见性 |

依赖边：

- 无新增、无删除
- 反向边：无

**Existing test behavior**:

- 既有断言未变：临时 `/tmp` 的临时性、工作区写入落地与工作区外写入被拒、私有 PID 命名空间、只读模式的拒绝方言、`read-only` 模式不遮蔽临时根目录，均保持原样。
- `bwrapProfileArgs` 的既有单参数调用点（`read-only`、`workspace-write`）产出的参数序列未变。

**范围边界**:

- 本 PR 只处理 Linux 的 bwrap rung。Seatbelt 与 Landlock 都授予宿主临时区域，不需要同样的处理。
- 只保留宿主运行时所属的那一个条目可见；临时根目录下的其他程序仍然被隐藏，需要它们时应把安装位置移出临时根目录，或使用 `danger-full-access`。
- 本 PR 不改动产品界面，未附演示 GIF：改动发生在进程隔离层，现象是受限命令无法启动，不产生可视界面。

## Testing

**Test design**:

| 场景 | 改动前 | 改动后 | 覆盖测试 |
|---|---|---|---|
| 运行时位于被遮蔽临时根目录下时的 `workspace-write` profile | `--tmpfs /tmp` 之后没有额外绑定，运行时不可见 | 追加 `--ro-bind /tmp/.mount_dsh /tmp/.mount_dsh` | `bwrap workspace-write keeps the host runtime visible when the installation lives under the masked temp root` |
| 运行时位于临时根目录之外时的 `workspace-write` profile | 与改动后一致 | 不追加任何绑定，参数序列不变 | `bwrap workspace-write leaves the masked temp root alone when the runtime lives outside it` |
| `read-only` profile | 不遮蔽临时根目录 | 同样不遮蔽，也不保留任何条目 | `bwrap read-only neither masks the temp root nor keeps an entry of it visible` |
| 条目名解析 | 无此函数 | 取临时根目录下的第一段路径名；根目录本身、路径分隔异常、前缀相近的目录都返回 `undefined` | `reads the masked temp root entry of %s as %s`（表驱动 7 组） |
| 提供方在 Linux 上选择 bwrap rung 时的 argv | 不含运行时条目绑定 | argv 含 `--ro-bind` 运行时条目 | `linux keeps the host runtime entry visible when the installation lives under the masked temp root` |
| 真实 bwrap 进程执行位于 `/tmp` 下的运行时 | 命令以 `No such file or directory` 失败 | 命令成功执行并输出 | `workspace-write execs a host runtime that lives under the masked temp root`（bwrap e2e） |

**Test entries**（本地运行，分支 `fix/sandbox-temp-root-host-runtime`，基于 upstream `master` `841f76d3c5`；无 CI 证据——上游不接受外部 PR，分支在 fork）：

- `NODE_OPTIONS='--max-old-space-size=4096' pnpm exec vitest run packages/sandbox/sandbox-local/tests/ --coverage --coverage.include='packages/sandbox/sandbox-local/src/**/*.ts' --maxWorkers=2`：3 个测试文件、70 个测试全部通过；覆盖率为语句 100%（185/185）、分支 100%（107/107）、函数 100%（33/33）、行 100%（164/164），满足仓库的逐文件 100% 门槛。
- `NODE_OPTIONS='--max-old-space-size=4096' pnpm exec vitest run --config vitest.e2e.config.ts packages/sandbox/sandbox-local/tests/bwrap.e2e.ts`：1 个测试文件、11 个测试全部通过（本机 bwrap 0.11.1）。其中新用例在真实 bwrap 进程下把可执行文件放在 `/tmp` 下，证明受限命令能执行位于被遮蔽根目录下的宿主运行时。
- 负向对照：临时把 `packages/sandbox/sandbox-local/src/profiles.ts` 还原为 upstream `master` 版本后重跑上述两个套件——e2e 用例在退出状态上失败，单元用例有 7 个失败；随后恢复修复版本。
- `NODE_OPTIONS='--max-old-space-size=4096' pnpm exec vitest run packages/sandbox/ packages/shell/bash-sandbox/ --maxWorkers=2`：29 个测试文件中 22 个通过、7 个跳过；434 个测试中 362 个通过、72 个跳过。
- `pnpm run typecheck`：5 项门禁全部通过（推送时的 pre-push 增量类型检查同样通过）。
- `pnpm run test:docs`：21 项文档门禁全部通过。
- `pnpm run doc-sync`：43 项门禁全部通过。
- `pnpm exec oxlint packages/sandbox/sandbox-local/` 与 `git diff --check` 通过。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 依据报告者给出的 profile 参数复现了遮蔽行为，确认根因是 `--tmpfs /tmp` 隐藏了安装目录本身 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选择只保留宿主运行时所属条目的只读可见性，而非整体放弃临时 `/tmp`，并沿用报告者建议的第一种方案 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 选定 profile 参数序列、条目名解析、提供方 argv 与真实 bwrap 执行四个断言面，并以负向对照证明新条目绑定是承重项 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成 profile 构建、提供方接入、单元与 e2e 用例，以及英中双语的 README 条目与配对记录 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
