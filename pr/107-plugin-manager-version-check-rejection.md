## Motivation

插件管理器的版本检查在 `listVersions` 请求被拒（transport 失败）时让 Promise 逃逸：卡片永远停在 `checking`，`void` 调用点产生 unhandled rejection，`refresh()` 等待 `checkAllVersions` 时还会落入共享 catch 把整个 store 标成 `error`。见 [Discussion #14648](https://github.com/deepseek-ai/deepseek-harness/discussions/14648)。

## Changes

**Interface changes** None.

**Behavior changes** 版本检查请求被拒时，卡片按 `done` + `refused`/`unknown` 落定（`reason` 带错误消息），与 `answer.ok === false` 的既有映射同形；`refresh()` 不再因版本检查的拒绝而把整个插件列表标成 `error`；`checkVersions`/`ensureVersions` 的 `void` 调用不再产生 unhandled rejection，失败的包可立即重试。

**Module responsibilities and dependencies** None.

**Existing test behavior** None. 既有「refused 应答 → unknown refusal」用例不变；新增覆盖 Promise 拒绝（`Error` 与非 `Error` 值）与 refresh 级联两条路径。

## Testing

**Test design**

| 场景 | 修改前 | 修改后 | 覆盖 |
|---|---|---|---|
| `listVersions` Promise 拒绝（`Error` / 非 `Error`） | 卡片停在 `checking`，unhandled rejection | 卡片 `done` + `refused`/`unknown` + 原因，Promise 正常落定 | `manager-store.client.spec.ts` 新增用例 |
| `refresh()` 期间某 registry 包的版本请求拒绝 | `checkAllVersions` 拒绝 → 整个 store `status: 'error'` | 该卡片落定 refused，refresh 正常 `idle`/`ready` | 同上新增用例 |
| 失败后再次 `checkVersions` | in-flight 槽已清但卡片无结果 | 重新检查并再次落定 | 同上新增用例 |

**Test entries**

- 本地 `pnpm exec vitest run packages/client/ui-plugin-manager --maxWorkers=2 --coverage --coverage.include='packages/client/ui-plugin-manager/src/**'`，11 个文件 391 项通过，包内源码逐文件 100%。
- 负向对照：暂存修复后新用例失败，vitest 报告 `Unhandled Rejection: Error: socket closed`（正是报告者描述的 unhandled rejection，来自 `manager-store.ts` 的 `void` 调用点）；恢复修复后全部通过。
- 本地 `pnpm exec oxlint`（改动文件）与 `git diff --check` 通过。

<details><summary>Proof</summary>

`ui-plugin-manager`：`391 passed`，覆盖率 `100%`（语句 1626/1626、分支 1805/1805、函数 469/469、行 1335/1335）。未修复代码上新用例报 `Unhandled Rejection` 并失败。

</details>

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|:--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 核对报告者给出的调用链与当前 master 源码。 |
| design 方案设计 | auto 模型自主 | 90% | Agent 采纳「拒绝落定为 refused/unknown」方案，未采纳解除 refresh 与版本检查的耦合（当前为有意设计）。 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 设计拒绝落定、重试与 refresh 级联用例并做负向对照。 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 实现 try/catch 落定与注释。 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理评审评论。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
