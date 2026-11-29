## Motivation

上游 Discussion #14527 报告默认模型写回会丢失 `reasoningEffort`，导致新建会话首条消息被端点以 400 拒绝。在当前 master 上，GUI 模型选择器与 `initializeDefaultModel` 都已携带思考挡位；但 Session fork 仍是唯一一条只取 `provider`/`model` 的 Agent 创建路径：当被 fork 的源 Session 没有记录过模型选择时，子 Session 回退到适配器默认挡位，而不是部署配置的挡位。本 PR 补上这一处缺口，让 fork 与其余创建路径一致。

Refs #14527

## Changes

**Interface changes**:

None.

**Behavior changes**:

- `sessions.fork` 创建子 Agent 时，`agentOptions` 由只含 `provider`/`model` 改为完整的默认模型选择（含 `reasoningEffort`）。
- 只影响"源 Session 前缀中没有 `model/selection` 或 `request/header` 记录"的 fork：此时子 Session 的模型解析回退到 Agent options，原先会静默丢失配置的思考挡位。
- 源 Session 已记录模型选择的 fork 不受影响：记录值优先于 Agent options，行为与之前完全一致。
- 不改变 `agent-default-model` 的写回语义（省略 `reasoningEffort` 仍表示移除该字段）、GUI 选择器、`initializeDefaultModel` 或任何 Session 事件格式。

**Module responsibilities and dependencies**:

| 包 | 职责 | 本 PR 的变化 |
|---|---|---|
| `dsh-api-session-controller` | Session 命令控制器（create/selectModel/fork 等） | 改动：fork 把完整默认选择传给 `agents.create` |
| `dsh-agent-default-model` | 默认模型选择的读取与保存 | 不变，被依赖（`currentSelection()` 已返回三字段） |
| `dsh-agent` | Agent 创建与 `AgentOptions` 契约 | 不变，被依赖 |

依赖边：

- 无新增、无删除
- 反向边：无

## Testing

**Test design**:

| 场景 | 改动前 | 改动后 | 覆盖测试 |
|---|---|---|---|
| 源 Session 已记录模型选择（含 effort） | 子 Session 继承记录值 | 不变 | 既有 `inherits model selection through the completed turn and excludes later changes` |
| 源 Session 无任何模型记录，默认选择含 effort | 子 Session 回退为 `{provider, model}`，丢失 effort | 子 Session 回退为完整默认选择 | 新增 `carries the default reasoning effort when the source recorded no selection` |
| 源 Session 无任何模型记录，默认选择不含 effort | 子 Session 回退为 `{provider, model}` | 不变（展开结果相同） | 既有 fork 用例与新增用例的对照 |

**Test entries**（本地运行，分支 `fix/fork-default-reasoning-effort`，基于 upstream `master` `841f76d3c5`；无 CI 证据——上游不接受外部 PR，分支在 fork）：

- `NODE_OPTIONS='--max-old-space-size=4096' pnpm exec vitest run packages/api/session-controller/tests/session-fork.host.spec.ts --maxWorkers=2`：1 个测试文件、31 个测试全部通过。
- 负向对照：将 `src/commands.ts` 临时恢复为改动前版本后运行 `pnpm exec vitest run packages/api/session-controller/tests/session-fork.host.spec.ts -t 'carries the default reasoning effort' --maxWorkers=2`：新增用例如期失败（`child.model.current()` 缺少 `reasoningEffort: 'high'`），30 个用例按名称过滤跳过；随后恢复修复。
- `NODE_OPTIONS='--max-old-space-size=4096' pnpm exec vitest run packages/api/session-controller/tests/commands-create-fork.host.spec.ts packages/api/session-controller/tests/fork-source.host.spec.ts packages/api/session-controller/tests/session-models.host.spec.ts --maxWorkers=2`：3 个测试文件、46 个测试全部通过。
- `pnpm exec oxlint packages/api/session-controller/src/commands.ts packages/api/session-controller/tests/session-fork.host.spec.ts` 与 `git diff --check` 通过。
- 推送钩子执行仓库 typecheck 与 run-gates 聚合检查：5 项全部通过。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 从 #14527 的多项报告中只选取 fork 路径丢失 `reasoningEffort` 这一可在仓库内验证的缺口，并完成开放 PR、讨论与 fork 分支查重 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选择复用 `currentSelection()` 的完整返回值而非改写 `agent-default-model` 的写回语义 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 新增无记录源 Session 的 fork 用例，并以改动前源码做负向对照 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成 `commands.ts` 一处调用点修改与一个测试用例 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
