# Discussion #14654 reply draft

## English

Confirmed against the source: `kScope` in `packages/core/scope/src/index.ts` was a module-local `Symbol('dsh.scope')`, so a second copy of the package tagged contexts with a key the first copy's `scopeOf` could not read — exactly the `Agent preset binding requires a scoped context` failure you traced. The fix changes it to `Symbol.for('dsh.scope')`, which puts the tag in the realm-wide symbol registry so every copy agrees on it; single-copy deployments are unaffected. A regression test loads the module twice via `vi.resetModules()` and asserts `scopeOf` from the second copy reads a scope minted by the first — it fails on `Symbol()` and passes on `Symbol.for`. One residual worth noting: the scope-parent links (`bindScopeParent`/`scopeChainOf`) live in module-private `WeakMap`s, so they still do not cross copies; that only matters if parent binding and chain walks run through different copies, which the reported failure does not. [Discussion #14654](https://github.com/deepseek-ai/deepseek-harness/discussions/14654)

## 中文

已对照源码确认：`packages/core/scope/src/index.ts` 中的 `kScope` 原是模块级 `Symbol('dsh.scope')`，第二份包拷贝打的标签第一份的 `scopeOf` 读不到，正是你追到的 `Agent preset binding requires a scoped context` 失败。修复改为 `Symbol.for('dsh.scope')`，把标签放进 realm 级全局符号注册表，各份拷贝使用同一键；单拷贝部署不受影响。回归测试通过 `vi.resetModules()` 加载两份模块实例，断言第二份的 `scopeOf` 能读到第一份创建的 scope——在 `Symbol()` 下失败、`Symbol.for` 下通过。一个残留点：scope 父级链接（`bindScopeParent`/`scopeChainOf`）保存在模块私有 `WeakMap` 中，仍不跨拷贝；只有当父级绑定与链遍历分属不同拷贝时才有影响，本次报告的失败不涉及。[Discussion #14654](https://github.com/deepseek-ai/deepseek-harness/discussions/14654)
