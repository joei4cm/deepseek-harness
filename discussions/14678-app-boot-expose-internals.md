# Discussion #14678 reply draft

## English

Confirmed on current master: `dsh-app-boot` called `node-addon-requireBuiltin` unconditionally, while the vendored Loader and HMR already prefer a direct `require` when `--expose-internals` is present. The fix centralizes that preference in the runtime resolver: it reads each of the five Node internal modules directly when the flag is present, falls back to the addon if that direct read fails, and preserves the addon-only path when the flag is absent. The built Worker bootstrap uses the same resolver code, so it receives the same preference. I did not change the inspector Worker's explicit `execArgv: []`; such Workers still need the addon to support their Electron fingerprint, and broadening Worker argument inheritance is a separate lifecycle change. Verification includes a Node 24 smoke run that blocks `node-addon-require-builtin` from loading and still installs the runtime interception, 5,793 app-boot tests, and 100% coverage on both changed source files. [Discussion #14678](https://github.com/deepseek-ai/deepseek-harness/discussions/14678)

## 中文

已在当前 master 上确认：`dsh-app-boot` 无条件调用 `node-addon-require-builtin`，而 vendored Loader 与 HMR 在存在 `--expose-internals` 时已优先直接 `require`。修复把该优先级集中到 runtime resolver：有该参数时直接读取五个 Node 内部模块；直接读取失败时回退 addon；无该参数时保持原有 addon 路径。构建后的 Worker bootstrap 使用同一 resolver，因此获得相同优先级。本次没有修改 inspector Worker 显式设置的 `execArgv: []`；这类 Worker 仍需要 addon 支持对应 Electron 指纹，扩大 Worker 参数继承属于另一项生命周期修改。验证包括一次屏蔽 `node-addon-require-builtin` 加载、仍成功安装 runtime interception 的 Node 24 smoke，5,793 项 app-boot 测试，以及两个改动源码文件的 100% 覆盖率。[Discussion #14678](https://github.com/deepseek-ai/deepseek-harness/discussions/14678)
