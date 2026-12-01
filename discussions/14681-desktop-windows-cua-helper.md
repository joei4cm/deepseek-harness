# Discussion #14681 reply draft

## English

Your diagnosis matches the tree: nothing in the Desktop packaging sequence ever built the Windows helper, and the npm package omits it, so `resources/app.asar.unpacked/dsh/node_modules/@deepseek-ai/dsh-cua-windows/native/bin/win-x64/` was never populated.

The fix has three parts:

1. `package-target.ts` builds the helper from the selected source before the workspace is packed (`pnpm --dir packages/experimental/cua-windows run build:native:<arch>`), so the workspace copy travels inside the packed provider and lands under `resources/app.asar.unpacked/dsh/node_modules/@deepseek-ai/dsh-cua-windows/native/bin/win-x64/` — the exact path in your diagnostic. The step runs for Windows targets only.
2. The `electron-builder` unpack list gains `**/node_modules/@deepseek-ai/dsh-cua-windows/native/bin/**/*`. The helper is a .NET publish, so the executable is accompanied by `.deps.json` and `.runtimeconfig.json`; those are not PE files and would stay inside `app.asar` under the existing per-file rule, which is why the whole directory is unpacked instead.
3. The Windows toolchain preflight now probes for the .NET 10 SDK and the `Package Desktop · Windows · x64` workflow installs it before packaging, so a build host without the SDK fails in the preflight with a concrete reason instead of inside the helper build.

Scope notes: the npm package still omits the helper, so this fixes the Desktop installer only — that limitation is now stated in the provider README. macOS packaging is untouched, and no published interface changed. Verification covers the packaging stage order, the unpacked payload contents, the failure path when the helper build fails, the workflow step order, and the SDK probe; a negative control confirmed the unpack rule is load-bearing. The helper compile itself needs a Windows machine with the .NET 10 SDK, so it was not exercised on the Linux side of this work. [Discussion #14681](https://github.com/deepseek-ai/deepseek-harness/discussions/14681)

## 中文

你的诊断与代码一致：Desktop 打包序列里没有任何环节构建过 Windows helper，而 npm 发布的包又不含它，因此 `resources/app.asar.unpacked/dsh/node_modules/@deepseek-ai/dsh-cua-windows/native/bin/win-x64/` 从未被填充。

修复分三部分：

1. `package-target.ts` 在工作区打包之前从所选源码构建 helper（`pnpm --dir packages/experimental/cua-windows run build:native:<arch>`），工作区副本随打包后的提供方进入安装包，落在 `resources/app.asar.unpacked/dsh/node_modules/@deepseek-ai/dsh-cua-windows/native/bin/win-x64/`——正是你诊断里那条路径。该步骤只在 Windows 目标上执行。
2. `electron-builder` 的解包列表新增 `**/node_modules/@deepseek-ai/dsh-cua-windows/native/bin/**/*`。helper 是 .NET publish 产物，可执行文件旁边还有 `.deps.json` 与 `.runtimeconfig.json`；它们不是 PE 文件，按现有的逐文件规则会留在 `app.asar` 内，因此改为整目录解包。
3. Windows 工具链预检现在探测 .NET 10 SDK，`Package Desktop · Windows · x64` 工作流在打包前安装该 SDK——没有 SDK 的构建机会在预检阶段带着明确原因失败，而不是在 helper 构建时才发现。

范围说明：npm 发布的包仍然不含 helper，因此本修复只覆盖 Desktop 安装包，该限制已写入提供方 README。macOS 打包路径未改动，也没有改变任何已发布的接口。验证覆盖打包阶段顺序、解包后的载荷内容、helper 构建失败时的中止路径、工作流步骤顺序与 SDK 探测；负向对照确认了解包规则是承重项。helper 本身的编译需要装有 .NET 10 SDK 的 Windows 机器，因此未在本次 Linux 侧工作中执行。[Discussion #14681](https://github.com/deepseek-ai/deepseek-harness/discussions/14681)
