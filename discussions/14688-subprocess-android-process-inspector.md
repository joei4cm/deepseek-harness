# Discussion #14688 reply draft

## English

Your diagnosis matches the tree: `createProcessInspector()` dispatched only `linux`, `darwin`, and `win32`, and Node reports `process.platform === 'android'` on Android, so the terminal path threw before any inspection ran.

The fix is the minimal one you proposed — an `android` entry that reuses `LinuxProcessInspector`. Android exposes the same process table (`/proc`, `kill()`), so no new code path or dependency is needed; the inspector's `isStdinWaiting` already falls back to `false` where the syscall table is unavailable, so opening a terminal keeps working. Every other platform's dispatch is unchanged, and unsupported platforms still fail at plugin load.

Scope notes: this addresses the terminal-inspection gap only. The two other Android items you filed — session persistence (#14687) and the native addon prebuilt (#14689) — are separate changes and are not covered here. I could not run a real Android device, so verification covers the dispatch and the Linux inspector's behavior against an injected `/proc` fixture; the containment path on Android still takes the existing warned fallback. [Discussion #14688](https://github.com/deepseek-ai/deepseek-harness/discussions/14688)

## 中文

你的诊断与代码一致：`createProcessInspector()` 只分派 `linux`、`darwin`、`win32`，而 Node 在 Android 上报告 `process.platform === 'android'`，于是终端路径在真正检查之前就抛错。

修复就是你建议的最小方案——增加一条 `android` 分派，复用 `LinuxProcessInspector`。Android 暴露与 Linux 相同的进程表（`/proc`、`kill()`），不需要新的代码路径或依赖；检查器的 `isStdinWaiting` 在 syscall 表不可用时已经回退为 `false`，因此终端仍能打开。其余平台的分派不变，未支持的平台仍在插件加载时失败。

范围说明：本修复只覆盖终端检查这一处缺口。你另外报告的两项 Android 问题——会话持久化（#14687）与原生 addon 预编译（#14689）——是各自独立的改动，不在这里处理。我没有 Android 真机，验证覆盖分派逻辑以及 Linux 检查器在注入式 `/proc` 夹具下的行为；Android 上的 containment 仍走既有的带警告 fallback。[Discussion #14688](https://github.com/deepseek-ai/deepseek-harness/discussions/14688)
