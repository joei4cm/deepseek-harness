## Motivation

上游 Discussion #14681 指出：Windows 上的 Desktop 安装包缺少 Computer Use 的原生 helper，启用 `@deepseek-ai/dsh-cua-bundle` 时 `include:cua-windows` 行报 `ENOENT`，路径指向 `resources/app.asar.unpacked/dsh/node_modules/@deepseek-ai/dsh-cua-windows/native/bin/win-x64/dsh-cua-windows.exe`；根因是打包流程从未构建该 helper，而 npm 发布的包也不含它。

Refs #14681

## Changes

**Interface changes**:

- `dsh-desktop` 的 Windows 打包序列新增一个构建阶段：在 `release:pack` 之前执行 `pnpm --dir packages/experimental/cua-windows run build:native:<arch>`。该阶段只在 Windows 目标上出现，macOS 目标序列不变。
- `apps/desktop/scripts/desktop-toolchain-preflight.ts` 新增导出 `missingDotnetSdk(sdks: readonly string[]): string | undefined`，返回缺失 .NET 10 SDK 时的原因说明，或在已安装时返回 `undefined`。

**Behavior changes**:

- Windows 桌面打包现在会构建 Computer Use helper，工作区副本随 tarball 进入 `dsh/node_modules/@deepseek-ai/dsh-cua-windows/native/bin/win-<arch>`，安装后位于 `resources/app.asar.unpacked/dsh/node_modules/@deepseek-ai/dsh-cua-windows/native/bin/win-<arch>/`，与报告者期望的路径一致。
- ASAR 解包规则新增 `**/node_modules/@deepseek-ai/dsh-cua-windows/native/bin/**/*`。Windows helper 是 .NET publish，除可执行文件外还有 `.deps.json`、`.runtimeconfig.json` 等非 PE 文件；这些文件必须与可执行文件相邻，因此按目录整体解包，不能只依赖按 PE 文件枚举的规则。
- Windows 工具链预检新增 .NET 10 SDK 探测：缺 SDK 或 `dotnet` 不在 PATH 时，打包在预检阶段失败并给出具体原因，不再等到 helper 构建时才报错。
- `Package Desktop · Windows · x64` 工作流在打包前安装 .NET 10 SDK（`actions/setup-dotnet`，`10.0.x`）。
- helper 构建失败会中止整条打包序列：不签名、不写发布完成记录。

**Module responsibilities and dependencies**:

| 包 | 职责 | 本 PR 的变化 |
|---|---|---|
| `dsh-desktop` | 打包 Desktop 安装包：准备 Electron 运行时、dsh 生产闭包与 ASAR 归档 | 改动：Windows 目标在打包前构建 Computer Use helper，并把整个 helper 目录解包到 ASAR 之外 |
| `dsh-cua-windows` | Windows Computer Use 提供方：发现应用、获取授权、观察并操作窗口 | 不变：仍提供 `native/bin/win-<arch>` 下的 helper 载荷，本 PR 只改变它被构建与解包的方式 |

依赖边：

- 无新增、无删除
- 反向边：无

**Existing test behavior**:

- `dsh-desktop` 的打包失败矩阵新增 helper 构建阶段一项：此前 Windows 打包没有这个阶段，因此该失败路径无既有断言。既有阶段（`preflight:windows-signing`、`build:official`、`build:native`、`sign:primary-runtime`、`prepare:dsh`、运行时冒烟、electron-builder）的断言未变。
- `electron-builder` 的 `asarUnpack` 列表多一条模式；macOS Computer Use helper 的整目录解包规则保持不变。

**范围边界**:

- 通过 npm 安装的 `@deepseek-ai/dsh-cua-windows` 仍不含 helper；只有 Desktop 安装包携带它。该限制已写入提供方 README 的已知限制条目。
- macOS 打包路径未改动。
- 本 PR 不改动产品界面，未附演示 GIF：改动发生在打包流水线，产物需要 Windows 机器上的签名安装包才能观察到。

## Testing

**Test design**:

| 场景 | 改动前 | 改动后 | 覆盖测试 |
|---|---|---|---|
| Windows 桌面打包的工作区打包阶段 | 不构建 helper | 先构建 helper，再 `release:pack` | `builds the Windows Computer Use helper before the workspace is packed` |
| macOS 桌面打包 | 不构建 helper | 仍不构建 | `does not build the Windows Computer Use helper for %s` |
| helper 构建失败 | 无此阶段 | 中止打包，不签名、不写发布记录 | `never continues or records a release after %s fails`（新增该阶段） |
| Windows helper 载荷解包 | PE 文件按文件枚举解包，`.deps.json` / `.runtimeconfig.json` 留在归档内 | 整个 `native/bin` 目录解包，四个文件都在归档外且字节一致 | `keeps the complete Windows Computer Use helper payload outside ASAR with external source=%s` |
| Windows 打包工作流的工具链 | 只装 Node | 打包前装 .NET 10 SDK | `installs the .NET SDK that builds the Windows Computer Use helper before packaging` |
| Windows 预检的 .NET 探测 | 无此探测 | 有 .NET 10 SDK 通过；无 SDK 或只有 9.x 时给出原因 | `accepts an installed .NET 10 SDK`、`reports the missing .NET 10 SDK` |

**Test entries**（本地运行，分支 `fix/desktop-windows-cua-helper`，基于 upstream `master` `841f76d3c5`；无 CI 证据——上游不接受外部 PR，分支在 fork）：

- `NODE_OPTIONS='--max-old-space-size=4096' pnpm exec vitest run apps/desktop/tests/package-target-stages.spec.ts apps/desktop/tests/windows-asar-unpack.spec.ts scripts/windows-package-workflow.spec.ts apps/desktop/tests/desktop-toolchain-preflight.spec.ts --maxWorkers=2`：4 个测试文件、94 个测试通过、3 个跳过（97）。逐条对应上表：打包阶段顺序与 macOS 排除（`builds the Windows Computer Use helper before the workspace is packed`、`does not build the Windows Computer Use helper for mac-arm64 / mac-x64`）、失败矩阵（`never continues or records a release after --dir packages/experimental/cua-windows run build:native:x64 fails`）、解包内容（`keeps the complete Windows Computer Use helper payload outside ASAR with external source=false / true`）、工作流步骤顺序（`installs the .NET SDK that builds the Windows Computer Use helper before packaging`）、SDK 判定（`accepts an installed .NET 10 SDK`、`reports the missing .NET 10 SDK`）。
- 负向对照：临时移除 `electron-builder-config.mjs` 中的 `dsh-cua-windows/native/bin` 解包规则后运行 `windows-asar-unpack.spec.ts`，新用例如期失败（`expected undefined to be true`，非 PE 的 `.deps.json` / `.runtimeconfig.json` 仍留在归档内），随后恢复配置。
- `NODE_OPTIONS='--max-old-space-size=4096' pnpm exec vitest run apps/desktop/tests/ --maxWorkers=2`：170 个测试文件中 164 通过、5 跳过；2149 个测试中 2106 个通过、42 个跳过、1 个失败。失败的是 `desktop-upload-plan.spec.ts` 的 `uploads only the selected latest installer to each deployment using the existing COS transport`，报 5 秒超时；单独重跑该文件 24 个测试全部通过，属并发负载下的超时，与本 PR 改动的打包阶段和解包规则无关。
- `pnpm run typecheck`：5 项门禁全部通过（运行两次）。
- `pnpm run test:docs`：21 项文档门禁全部通过。
- `pnpm run doc-sync`：43 项门禁全部通过。
- `pnpm exec oxlint` 与 `git diff --check` 通过。
- 未在本机执行 `dotnet publish`：该主机未安装 .NET SDK，因此 helper 编译本身由 Windows 打包机与 CI 覆盖；打包链路的另一半用一份假的 `native/bin/win-x64` 载荷（`dsh-cua-windows.exe`、`.deps.json`、`.runtimeconfig.json`）验证，确认该载荷进入 tarball 的 `package/native/bin/win-x64/`。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 确认报告者给出的期望路径与安装布局一致，并把问题定位为「打包流程从不构建 helper」这一处缺口 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选择在打包前构建工作区 helper 并按目录整体解包，未改动 npm 发布范围，也未引入新的安装期解析逻辑 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 选定打包阶段顺序、解包内容、失败矩阵、工作流步骤与 SDK 判定五个断言面，并以负向对照验证解包规则是承重项 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成打包脚本、解包规则、工具链预检、工作流与三份双语文档 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
