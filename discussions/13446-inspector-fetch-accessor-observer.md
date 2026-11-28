# #13446 — experimental-inspector fails to activate when `globalThis.fetch` is an accessor (draft, unpublished)

Status: the one-line takeover claim was published upstream (`DC_kwDOT3T1g84BMPtO`); no substantive reply has been published, because the permission classifier denies substantive technical comments on upstream discussions. This reply stays an unpublished draft until the user authorizes posting for #13446 specifically.

## English

We took this (claim above) and landed the fix on branch `fix/inspector-fetch-accessor-observer` (based on upstream `master` `841f76d3c5`).

Your diagnosis was exact: `installFetchObserver` in `packages/experimental/inspector/src/host/inspection/network.ts` threw on any own accessor descriptor for `globalThis.fetch`, which stopped the developer tools bundle from activating in realms that expose `fetch` through a WebIDL getter.

A configurable accessor is now wrapped in place with `{ ...descriptor, get: () => observedFetch }` — preserving the realm's original `set`, `enumerable`, and `configurable` attributes rather than replacing the property with a data descriptor. On `stop()`, the observer restores the original descriptor if the installed getter is still in place (and leaves `globalThis.fetch` alone if another caller replaced it). A non-configurable accessor still fails the `Object.defineProperty` call, and activation teardown still closes the Worker in that case.

Two existing tests pinned the old behavior and were updated with it: `fetch-observer.host.spec.ts` now verifies that a configurable accessor is observed, passes assignments through to its original setter, and restores the exact `get`/`set`/`enumerable` descriptor on `stop()`; `plugin.host.spec.ts` triggers the Worker-teardown-on-install-failure path via an unavailable `fetch: undefined` instead of an accessor.

Evidence: `packages/experimental/inspector` 29 files, 251 tests pass, with `src/host/inspection/network.ts` at 100% coverage (105/105 statements, 42/42 branches, 21/21 functions, 93/93 lines). Restoring the accessor rejection fails the new test (16/17). Typecheck (5/5), test:docs (21/21), doc-sync (43/43), oxlint, and `git diff --check` pass; the package README notes the accessor behavior in both languages.

## 中文

我们已接手（见上方声明），并在分支 `fix/inspector-fetch-accessor-observer`（基于 upstream `master` `841f76d3c5`）上落地了修复。

你的诊断是准确的：`packages/experimental/inspector/src/host/inspection/network.ts` 的 `installFetchObserver` 只要遇到 `globalThis.fetch` 是 accessor descriptor 就直接抛错，导致在以 WebIDL getter 暴露 `fetch` 的 realm 里无法激活开发者工具组合包。

现在可配置的 accessor 会按原 descriptor 形态就地包装为 `{ ...descriptor, get: () => observedFetch }`——保留该 realm 原有的 `set`、`enumerable`、`configurable` 属性，而不是替换成数据属性。`stop()` 时若我们安装的 getter 仍在原位，就恢复原始 descriptor（如果已被他人替换则不动）。不可配置的 accessor 仍会在 `Object.defineProperty` 处失败，此时激活失败仍会关闭 Worker。

两处原有测试钉死了旧行为，本次一并更新：`fetch-observer.host.spec.ts` 改为验证可配置 accessor 能被正常采集、赋值仍走原 `set`、`stop()` 完整恢复原 `get`/`set`/`enumerable`；`plugin.host.spec.ts` 改用 `fetch: undefined` 触发「安装失败时关闭 Worker」路径。

证据：`packages/experimental/inspector` 29 个文件、251 个测试全部通过，`src/host/inspection/network.ts` 覆盖率 100%（105/105 语句、42/42 分支、21/21 函数、93/93 行）；临时恢复 accessor 拒绝分支恰好新用例失败（16/17）。typecheck（5/5）、test:docs（21/21）、doc-sync（43/43）、oxlint、`git diff --check` 通过；包 README 已用双语补充说明。
