## Motivation

部署中一旦加载第二份 `@deepseek-ai/dsh-scope`（profile 的插件集可以各自物化一份依赖），`createScope()` 打的标签 `scopeOf()` 在另一份拷贝里读不到，`session.create` 绑定 agent preset 时抛出 `Agent preset binding requires a scoped context`，Web UI 只显示笼统的「新建会话失败」。见 [Discussion #14654](https://github.com/deepseek-ai/deepseek-harness/discussions/14654)。

## Changes

**Interface changes** None.

**Behavior changes** `dsh-scope` 的上下文标签改用 `Symbol.for('dsh.scope')`：同一 realm 内无论加载几份包，`createScope` 打的标签都能被任何一份拷贝的 `scopeOf`/`scopeTarget` 读到。单拷贝部署行为不变。

**Module responsibilities and dependencies** None.

**Existing test behavior** None.

## Testing

**Test design**

| 场景 | 修改前 | 修改后 | 覆盖 |
|---|---|---|---|
| 单份拷贝内 `createScope`/`scopeOf` | 正常 | 不变 | `scope.spec.ts` 既有用例 |
| 两份模块实例（`vi.resetModules` 后重复 import） | 第二份 `scopeOf` 返回 `undefined` | 返回 scope key | `scope.spec.ts` 新增用例 |

**Test entries**

- 本地 `pnpm exec vitest run packages/core/scope --maxWorkers=2`，2 个文件 22 项通过。
- 本地 `pnpm exec vitest run packages/core/scope --coverage --coverage.include='packages/core/scope/src/**'`，语句/分支/函数/行均 100%。
- 本地 `pnpm exec vitest run packages/preset/agent-preset-registry --maxWorkers=2`，6 个文件 54 项通过（报告者的失败点所在包）。
- 负向对照：把 `Symbol.for` 临时改回 `Symbol()` 后新用例按预期失败（`scopeOf` 返回 `undefined`），恢复后通过。
- 本地 `pnpm exec oxlint`（改动文件）与 `git diff --check` 通过。

<details><summary>Proof</summary>

`packages/core/scope`：`22 passed`，覆盖率 `100%`（语句 125/125、分支 56/56、函数 34/34、行 102/102）。`agent-preset-registry`：`54 passed`。

</details>

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|:--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 核对报告者给出的 Symbol 机制与本仓库源码。 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选择 `Symbol.for` 全局注册表方案并评估同类 `Symbol()` 键。 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 设计双模块实例回归用例并做负向对照。 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 实现一行修改与注释。 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理评审评论。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
