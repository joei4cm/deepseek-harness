## Motivation

上游 Discussion #14511（第一项）报告：在系统里把已注册的工作区目录改名或删除后，`session.create` 仍会成功——`createAgent` 的 `mkdir(cwd, { recursive: true })` 在旧路径静默重建出一个空目录（错误文案「failed to ensure project directory」所属的目录保障逻辑），Session 被创建在一个「空孪生」目录里：看不到任何报错、无法触达真实文件，且改名回原目录会被占位阻止。报告方期望「一个指明缺失目录的错误」。

Refs #14511

## Changes

**Interface changes**:

- 新增类型化错误码 `session/workspace-directory-missing`，details 为 `{ workspaceId, path }`（`packages/api/session-controller/src/types.ts` 的 `RemoteErrorDetailsMap` 声明合并）。

**Behavior changes**:

- `packages/api/session-controller/src/commands.ts` 的 `SessionCommandController.create()` 在解析出请求指明的 Workspace 后、进入 Agent 创建（即 `mkdir` 保障目录）之前，调用工作区自带的 `Workspace.status()` 活检；目录缺失时以 `session/workspace-directory-missing` 失败，错误信息指明缺失的目录路径。
- 未指明 Workspace（显式 `cwd` 或默认目录）的创建行为不变：`createAgent` 的目录保障逻辑保持原样。
- 工作区记录本身不因目录缺失而改动（`status()` 是无缓存活检，目录可能只是被暂时移动）。

**Existing test behavior**:

- `commands-create-fork.host.spec.ts` 与 `session-presets.host.spec.ts` 的 Workspace 测试替身此前不实现 `status()`；`create()` 现在会调用它，替身补充 `status: () => Promise.resolve('ok' as const)`，断言不变。

**Generated artifacts**:

- `docs/event-producer-consumer.md`、`docs/event-producer-consumer.zh.md`、`docs/persistence-catalog.md`、`docs/persistence-catalog.zh.md`、`docs/persistence-catalog.i18n.yaml`、`docs/persistence-schema.json` 由对应生成器重录：它们记录 `packages/api/session-controller/src/types.ts` 的行号引用，本次在 `RemoteErrorDetailsMap` 中新增两行使后续声明整体下移。

**Module responsibilities and dependencies**:

None。未新增或删除包，未增删工作区包之间的运行时依赖（`@deepseek-ai/dsh-workspace` 本就是 session-controller 的 peer 依赖），未转移包职责；目录缺失的判定沿用 Workspace 包自有的 `status()` 原语，不在 session-controller 内重复实现。

## Testing

**Test design**:

| 场景 | 改动前 | 改动后 | 覆盖测试 |
|---|---|---|---|
| 工作区目录存在时 `session.create` | 正常创建并挂接 | 不变（守卫放行，Agent 路径照常保障目录） | `creates a Session while the Workspace directory exists` |
| 工作区目录已被改名/删除 | `mkdir` 静默重建空目录，Session 创建成功 | 以 `session/workspace-directory-missing` 失败，错误信息含目录路径，目录不被重建 | `rejects a Session whose Workspace directory is gone and leaves no directory behind` |
| 未指明 Workspace 的创建 | `createAgent` 保障目录 | 不变 | `agent.host.spec.ts` 既有用例 |
| 显式 `cwd` 与 `workspaceId` 同时给出 | `gateway/bad-request` | 不变 | `commands-create-fork.host.spec.ts` 既有用例 |

负向对照：临时移除守卫后重跑新测试文件，`rejects a Session whose Workspace directory is gone and leaves no directory behind` 失败——错误退回 `gateway/internal`，且 `existsSync` 证实空目录确实被重建（`expected true to be false`），即报告方观察到的「空孪生」复现；恢复守卫后 2/2 通过。

**Test entries**（本地运行，基于 upstream `master` `841f76d3c5`）:

- `pnpm exec vitest run packages/api/session-controller/tests/commands-workspace-directory.host.spec.ts --maxWorkers=2`：2 个测试全部通过；测试通过真实的 `WorkspaceRegistry`、真实目录与真实 Agent 控制器，断言拒绝码、错误信息含缺失路径、目录未被重建。
- 负向对照：临时移除守卫后重跑，恰好新用例失败（1/2），且空目录被重建（`existsSync` 为 true）；恢复后 2/2。
- `pnpm exec vitest run packages/api/session-controller/tests/ --maxWorkers=2`：53 个文件、1173 个测试全部通过（含两处替身补 `status` 的既有文件）。
- 覆盖率：`pnpm exec vitest run packages/api/session-controller/tests/ --maxWorkers=2 --coverage --coverage.include='packages/api/session-controller/src/commands.ts' --coverage.include='packages/api/session-controller/src/types.ts'`：`commands.ts` 语句/分支/函数/行 100%（257/257、207/207、34/34、230/230），`types.ts` 无未覆盖运行时行。
- 其他验证：`pnpm exec oxlint packages/api/session-controller` 通过；`git diff --check` 通过；`pnpm run typecheck` 通过（5/5）；`pnpm run test:docs` 通过（21/21）；`pnpm run doc-sync` 通过（43/43）；`pnpm run verify-translation-pairing --write packages/api/session-controller/README.md` 重录配对。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 复核 #14511 第一项的 `createAgent` mkdir 重建路径与报告方的空孪生观察 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选择在 `create()` 解析 Workspace 后用工作区自有 `status()` 活检并以类型化错误码失败，而不是改动 Agent 路径的目录保障 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 用真实 WorkspaceRegistry + 真实目录的用例钉死拒绝码与「目录不被重建」，并以移除守卫的负向对照复现空孪生 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成守卫、错误码声明、替身补 `status`、README 双语同步与新测试文件 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
