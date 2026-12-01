## Motivation

Electron 45.5.0 已用 `--expose-internals` 启动，但 `dsh-app-boot` 的 runtime resolver 仍无条件调用不支持该 Electron 指纹的 `node-addon-require-builtin`，导致官方 Profile 解析和桌面启动失败；同仓 Loader 与 HMR 已优先使用直接 `require`。见 [Discussion #14678](https://github.com/deepseek-ai/deepseek-harness/discussions/14678)。

## Changes

**Interface changes** None.

**Behavior changes** 进程带有 `--expose-internals` 时，`dsh-app-boot` 直接读取 Node 内部模块；直接读取失败时仍回退到 `node-addon-require-builtin`，未启用该参数时也保持原有 addon 路径。构建后的 Worker runtime-resolution bootstrap 通过同一 resolver 获得该行为。主动清空 `execArgv` 的 Worker 不在本次修改范围内，仍需要 addon 支持对应运行时。

**Module responsibilities and dependencies** None.

**Existing test behavior** None. 新增内部模块读取 helper 的用例，覆盖直接读取、无参数回退、直接读取失败后回退，以及 addon 失败继续抛出。

## Testing

**Test design**

| 场景 | 修改前 | 修改后 | 覆盖 |
|---|---|---|---|
| 进程带 `--expose-internals`，内部模块可直接读取 | 无条件调用 addon，不支持该运行时时启动失败 | 直接 `require`，不加载 addon | `require-internal.spec.ts` |
| 进程不带 `--expose-internals` | 调用 addon | 不变 | 同上 |
| 带参数但直接读取仍失败 | 无回退判断，直接调用 addon | addon 回退 | 同上 |
| 两条路径都不可用 | addon 错误向外抛出 | 不变 | 同上 |
| 实际 Node 24 直接读取 | 未验证 | 屏蔽 addon 加载后仍能安装并释放 runtime interception | 本地源码 smoke |

**Test entries**

- 本地 `pnpm exec vitest run packages/boot/app-boot/tests/require-internal.spec.ts --maxWorkers=2`：4 项通过。
- 负向对照：暂时禁用直接读取分支后，同一组用例 2 项失败（错误调用 addon 与调用顺序不符）；恢复修复后通过。
- 本地 `pnpm exec vitest run packages/boot/app-boot --coverage --coverage.include='packages/boot/app-boot/src/profile-resolution/require-internal.ts' --coverage.include='packages/boot/app-boot/src/profile-resolution/resolver.ts' --maxWorkers=2`：24 个文件 5793 项通过；两个改动源码文件逐文件 100%（语句 522/522、分支 351/351、函数 81/81、行 433/433）。
- 本地 `node --expose-internals --import tsx/esm --input-type=module ...` smoke：在 `Module._load` 拒绝 `node-addon-require-builtin` 的条件下，源码 resolver 仍成功安装并释放 runtime interception。
- 本地 `pnpm run build`：10/10 通过；构建产物中的主入口和 Worker bootstrap 都包含 `--expose-internals` 优先路径。
- 本地 `pnpm run doc-sync`：43/43 通过；`pnpm run test:docs`：21/21 通过；改动文件 `oxlint` 与 `git diff --check` 通过。

<details><summary>Proof</summary>

`app-boot`：`5793 passed`。改动源码覆盖率 `100%`（语句 522/522、分支 351/351、函数 81/81、行 433/433）。直接读取 smoke 输出 `expose-internals resolver smoke passed`。

</details>

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|:--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 核对报告者的 Electron 复现与仓库内 Loader/HMR 实现。 |
| design 方案设计 | auto 模型自主 | 90% | Agent 采用直接读取优先、addon 回退，保留 Worker 清空 execArgv 的现有语义。 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 新增 helper 用例、负向对照和屏蔽 addon 的源码 smoke。 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 提取读取 helper 并替换五处内部模块加载。 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理评审评论。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
