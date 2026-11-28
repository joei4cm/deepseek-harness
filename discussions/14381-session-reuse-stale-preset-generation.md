# #14381 — reused blank Session keeps a replaced preset revision (draft, unpublished)

Status: the one-line takeover claim was published upstream (`DC_kwDOT3T1g84BMPfd`); no substantive reply has been published, because the permission classifier denies substantive technical comments on upstream discussions. This reply stays an unpublished draft until the user authorizes posting for #14381 specifically.

## English

We took this (claim above) and landed the fix on branch `fix/session-reuse-stale-preset-generation` (based on upstream `master` `841f76d3c5`).

Your root-cause reading was exact: `reuseLive()` in `packages/api/session-controller/src/agent.ts` compared only the recorded preset identity, and `target === current` returned the live Session before `presets.select()` could run — so the registry's generation check in `select()` was unreachable on the reuse path.

The fix is one line of behavior: the same-identity early return is gone, so reuse always goes through `select()`. That method's own fast path already distinguishes the two cases you separated — a Session whose log records the preset AND whose Agent runs its current revision returns unlogged; a Session bound to a replaced revision is recomposed and logs the repeated `agent-preset/selected`. One adjacent tightening falls out: a same-identity reuse now also gets `select()`'s `turnBoundaryOf` recheck, which the shortcut used to skip.

On the test contradiction you flagged: the host spec's `agentPresets` double now mirrors the registry's no-op fast path (a Session already running the requested preset returns without recording a selection), and a `stale` option stands in for "bound to a replaced revision", since the double cannot hold generation identities. `keeps a blank Session that already runs the requested preset` still asserts no selection happens — the double's fast path covers what the real registry already did. Two new cases prove reuse recomposes a Session bound to a replaced revision, for a named and for the default preset; temporarily restoring the early return fails exactly those two.

Evidence: `packages/api/session-controller` 52 files, 1,173 tests pass, with `src/agent.ts` at 100% coverage (186/186 statements, 127/127 branches, 46/46 functions, 160/160 lines). Typecheck (5/5), test:docs (21/21), doc-sync (43/43), oxlint, and `git diff --check` pass; the package README states the current-revision contract in both languages.

## 中文

我们已接手（见上方声明），并在分支 `fix/session-reuse-stale-preset-generation`（基于 upstream `master` `841f76d3c5`）上落地了修复。

你对根因的读取是准确的：`packages/api/session-controller/src/agent.ts` 的 `reuseLive()` 只比较记录的 preset id，`target === current` 时在 `presets.select()` 运行之前就直接返回活会话——因此注册表 `select()` 里的 generation 校验在复用路径上不可达。

修复是一处行为变化：同 id 的提前返回被删除，复用一律走 `select()`。该方法自身的快速路径已经区分你分开的两种情况——日志记录该 preset 且 Agent 运行其当前 revision 的会话原样返回、不落日志；绑定到已替换 revision 的会话被重组装并记录重复的 `agent-preset/selected`。一个附带的收紧随修复产生：同 id 复用现在也会经过 `select()` 的 `turnBoundaryOf` 空白边界复核，此前的快捷方式会跳过它。

关于你指出的测试矛盾：host spec 的 `agentPresets` 替身现在镜像了注册表的免操作快速路径（已运行请求 preset 的会话直接返回、不记录选择），并新增 `stale` 选项代表「绑定到已替换的 revision」——替身无法持有 generation 对象身份，所以由测试声明该状态。`keeps a blank Session that already runs the requested preset` 仍断言不发生选择：替身快速路径覆盖的正是真实注册表原有的行为。两个新用例证明复用会重组装绑定到已替换 revision 的会话（命名 preset 与默认 preset 各一）；临时恢复早退后恰好这两个用例失败。

证据：`packages/api/session-controller` 52 个文件、1,173 个测试全部通过，`src/agent.ts` 覆盖率 100%（186/186 语句、127/127 分支、46/46 函数、160/160 行）。typecheck（5/5）、test:docs（21/21）、doc-sync（43/43）、oxlint、`git diff --check` 通过；包 README 已用双语写明当前版本契约。
