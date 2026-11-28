## Motivation

上游 Discussion #13446 报告：在桌面端启用开发者工具组合包（`@deepseek-ai/dsh-experimental-inspector-profile`）时，`experimental-inspector` 因 `inspector: globalThis.fetch is an accessor and cannot be observed safely` 激活失败。插件运行所在的 realm 将 `globalThis.fetch` 暴露为 accessor（WebIDL getter）而非数据属性，而 `installFetchObserver` 直接拒绝任何 accessor descriptor。

Refs #13446

## Changes

**Interface changes**:

None。无公开导出、配置键、命令或持久化格式变化。

**Behavior changes**:

- `packages/experimental/inspector/src/host/inspection/network.ts` 的 `installFetchObserver` 移除对 accessor descriptor 的拒绝分支：当 `globalThis.fetch` 是可配置的 accessor 属性时，以 `{ ...descriptor, get: () => observedFetch }` 包装——保留原有的 `set`、`enumerable`、`configurable` 属性。
- `stop()` 改为同时检查数据属性（`current.value === observedFetch`）和我们安装的 getter（`current.get === installedGet`），仍属于本次安装时恢复原始 descriptor（含原 `get`/`set`/`enumerable`）；若中途已被他人替换则不覆盖。
- 不可配置的 accessor 仍无法被 `Object.defineProperty` 改写，仍会抛出失败（激活失败时 Worker 仍会被关闭）。
- 包 README（中英文）在「fetch 拦截范围」限制项中写明：可配置 accessor 会保留其 get/set 结构，不可配置 accessor 无法包装。

**Existing test behavior**:

- `fetch-observer.host.spec.ts` 原有的 `rejects an accessor fetch property` 钉死了拒绝行为；本 PR 将其替换为 `wraps a configurable accessor fetch property and restores its descriptor`，验证采集生效、原 setter 仍接收赋值、`stop()` 恢复原 `get`/`set`/`enumerable`。
- `plugin.host.spec.ts` 的 `closes the Worker when fetch capture installation fails` 原来借用 accessor 触发安装失败，现改用不可用的 `fetch: undefined` 触发同一条失败路径，继续断言 Worker 随安装失败关闭、端口立即释放。

**Module responsibilities and dependencies**:

None。未新增或删除包，未增删工作区包之间的运行时依赖，未转移包职责。

## Testing

**Test design**:

| 场景 | 改动前 | 改动后 | 覆盖测试 |
|---|---|---|---|
| `globalThis.fetch` 为可配置 accessor（含自定义 `get`/`set`、`enumerable: false`） | `installFetchObserver` 抛错 `globalThis.fetch is an accessor`，插件激活失败 | 包装为 `get: () => observedFetch`，正常采集请求/响应；后续赋值仍走原 `set`；`stop()` 恢复原 `get`/`set`/`enumerable` | `wraps a configurable accessor fetch property and restores its descriptor` |
| `globalThis.fetch` 不可用（`undefined`） | 抛 `globalThis.fetch is unavailable`，Worker 关闭 | 不变 | `rejects installation without a callable global fetch`、`closes the Worker when fetch capture installation fails` |
| `globalThis.fetch` 为数据属性或原型链继承属性 | 正常包装并在 `stop()` 恢复 | 不变 | 其余 15 个 `fetch-observer.host.spec.ts` 用例 |

负向对照：临时恢复 `if (descriptor !== undefined && !('value' in descriptor)) throw ...` 后重跑 `fetch-observer.host.spec.ts`，恰好新用例 `wraps a configurable accessor fetch property and restores its descriptor` 失败（16/17 通过）；恢复修复后 17/17。

**Test entries**（本地运行，基于 upstream `master` `841f76d3c5`）:

- `pnpm exec vitest run packages/experimental/inspector/tests/fetch-observer.host.spec.ts packages/experimental/inspector/tests/plugin.host.spec.ts --maxWorkers=2 --coverage --coverage.include='packages/experimental/inspector/src/host/inspection/network.ts'`：2 个文件、21 个测试全部通过；`network.ts` 语句/分支/函数/行覆盖率 100%（105/105、42/42、21/21、93/93）。
- 负向对照：临时恢复 accessor 拒绝分支后重跑 `fetch-observer.host.spec.ts`，恰好新用例失败（16/17）；恢复后 17/17。
- `pnpm exec vitest run packages/experimental/inspector/tests/ --maxWorkers=2 --coverage --coverage.include='packages/experimental/inspector/src/host/inspection/network.ts'`：29 个文件、251 个测试全部通过，`network.ts` 100% 覆盖。
- 其他验证：`pnpm exec oxlint packages/experimental/inspector` 通过；`git diff --check` 通过；`pnpm run typecheck` 通过（5/5）；`pnpm run test:docs` 通过（21/21）；`pnpm run doc-sync` 通过（43/43）；`pnpm run verify-translation-pairing --write packages/experimental/inspector/README.md` 重录配对。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 复核 #13446 报告的 `installFetchObserver` 拒绝逻辑与两处钉死拒绝行为的测试 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选择保留原 accessor descriptor 的 `set`/`enumerable`/`configurable` 并用身份比对决定 `stop()` 是否恢复 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 用 accessor 包装与恢复用例替换原拒绝用例、将 Worker 失败用例改为 `fetch: undefined`，并以负向对照验证 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成 `network.ts` 修复、测试更新与 README 双语同步，处理了 `exactOptionalPropertyTypes` 与 `unbound-method` 约束 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
