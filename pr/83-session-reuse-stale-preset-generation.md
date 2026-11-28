## Motivation

上游 Discussion #14381 报告：`session.create` 复用存活空白 Session 时，`reuseLive()` 只比较 preset 的 id 字符串，不比较该 preset 的定义版本。当 cordis.patch.yml 里同名 preset 的工具行被增删（id 不变、组装变了），被复用的空白会话仍跑在旧的 generation 上：`select()` 一次都不会被调用，「新会话」的第一轮发出的是上一版工具面和系统提示词。报告者已在 0.2.2-rc.5 实机验证：复用绑定到「无 tool-todo」旧版的空白会话发出 47 个工具，而同时刻新建会话发出 48 个。

Refs #14381

## Changes

**Interface changes**:

None。无公开 API、配置键、事件或持久化格式变化；`agentPresets.select()` 的签名与语义不变。

**Behavior changes**:

- `packages/api/session-controller/src/agent.ts` 的 `reuseLive()` 删除 `target === current` 的提前返回，复用存活空白 Session 时始终调用 `agentPresets.select()`。该方法的自身快速路径（mounted generation 与当前定义相同、且 `agentPreset` 投影等于请求的 preset 时原样返回、不落日志）已经区分「同 id」与「同 revision」，复用路径不再绕过它。
- 绑定到同名 preset 已被替换版本的空白 Session，复用时会重组装并记录一条 `agent-preset/selected`（重复选择）；已运行当前 revision 的空白 Session 仍不产生任何选择调用与日志，行为不变。
- 一个附带收紧：会话被复用后、请求同 id preset 时，`select()` 会复核空白边界（`turnBoundaryOf`），此前同 id 复用跳过该复核。
- 包 README 双语补一句：被复用的 Session 运行请求的 `agentPreset` 的当前版本，绑定到已替换版本的活动 Session 会重组装。

**Module responsibilities and dependencies**:

None。未新增或删除包，未增删工作区包之间的运行时依赖，未转移包职责。

## Testing

**Test design**:

| 场景 | 改动前 | 改动后 | 覆盖测试 |
|---|---|---|---|
| 复用存活空白 Session，请求与记录同名的 preset，且该 preset 定义已被替换 | `target === current` 直接返回，`select()` 未被调用，Session 继续跑旧工具面 | `select()` 发现 mounted generation ≠ 当前定义，重组装并记录 `agent-preset/selected` | `recomposes a live blank Session that runs a replaced revision of the requested preset`、`recomposes a live blank Session that runs a replaced revision of the default preset` |
| 复用存活空白 Session，已运行请求 preset 的当前 revision | `select()` 不被调用，无日志 | `select()` 的快速路径原样返回，仍无选择调用与日志 | `keeps a blank Session that already runs the requested preset`（替身补充快速路径后仍断言 `selections` 为空） |
| 复用存活空白 Session，请求不同 preset | `select()` 重组装并记录 | 不变 | `recomposes a blank Session under the default…` / `…under the named preset` |
| 复用时新一轮已先开始（同 id） | 早退，不复核空白边界 | `select()` 的 `turnBoundaryOf` 复核，抛 `agent-preset/locked` 后改走新建 | `creates a new Session when a turn starts before the preset switch` |

替身建模说明：`session-presets.host.spec.ts` 的 `agentPresets` 替身补上了真实注册表的免操作快速路径（投影等于请求值时直接返回），并新增 `stale` 选项表达「Session 绑定到已替换的 revision」——真实注册表比较的是 generation 对象身份，替身无法持有 Agent 上下文中的 generation，因此由测试声明该状态。负向对照：恢复 `target === current` 早退后，恰好两个新用例失败。

快照说明：本改动只在「同名 preset 定义被替换且存在存活空白会话」时改变模型可见面，录制回放不覆盖该前置条件；现有 host spec 覆盖，不新增录制快照。

**Test entries**（本地运行，基于 upstream `master` `841f76d3c5`）:

- `pnpm exec vitest run packages/api/session-controller/tests/session-presets.host.spec.ts --maxWorkers=2`：38 个测试全部通过。
- 负向对照：临时恢复 `target === current` 早退重跑同文件，`recomposes a live blank Session that runs a replaced revision of the requested preset` 与 `recomposes a live blank Session that runs a replaced revision of the default preset` 恰好失败（36/38 通过）；恢复修复后 38/38。
- `pnpm exec vitest run packages/api/session-controller/tests --coverage --coverage.include='packages/api/session-controller/src/agent.ts' --maxWorkers=2`：52 个文件、1173 个测试全部通过；`src/agent.ts` 语句/分支/函数/行覆盖率 100%（186/186、127/127、46/46、160/160）。
- `pnpm exec vitest related packages/api/session-controller/src/agent.ts --run --maxWorkers=2`：32 个文件、525 个测试全部通过。
- 其他验证：`pnpm exec oxlint packages/api/session-controller/src/agent.ts packages/api/session-controller/tests/session-presets.host.spec.ts` 通过；`git diff --check` 通过；`pnpm run typecheck` 通过（5/5）；`pnpm run test:docs` 通过（21/21）；`pnpm run doc-sync` 通过（43/43）；`pnpm run verify-translation-pairing --write packages/api/session-controller/README.md` 重录配对。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 核对 #14381 报告的 `reuseLive()` 早退与 `select()` 的 generation 校验，确认复用路径绕过版本比较 |
| design 方案设计 | auto 模型自主 | 95% | Agent 决定删除同 id 早退、让 `select()` 自身快速路径同时服务两种情况，并为替身设计 `stale` 选项模拟已替换 revision |
| testing 验收测试 | auto 模型自主 | 95% | Agent 设计已替换 revision 的复用用例（请求值与默认值各一），并以恢复早退的负向对照证明用例命中缺陷 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成 `reuseLive()` 修复、替身快速路径、新用例与 README 双语更新 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
