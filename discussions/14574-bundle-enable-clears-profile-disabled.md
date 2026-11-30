# #14574 — bundle 级开关不清理 profile 补丁层的 disabled 覆盖行（已发布）

Status: takeover claim 已发布；中英文回复已于 2026-11-30 发布：https://github.com/deepseek-ai/deepseek-harness/discussions/14574#discussioncomment-20029188。

Scope: 本回复只覆盖 plugin-manager 的 bundle 级启用路径：清理 profile patch 中决定性的 `disabled` 覆盖，并在覆盖仍然生效时把冲突报告出来。它不涉及 dshmarket 自己的禁用名单，也不改变组合层（bundle patch → profile patch → home patch → 单次启动 overlay → telemetry）的优先级顺序。

---

## English

Confirmed on upstream `master` `841f76d3c5`, and fixed on fork branch `fix/bundle-enable-clears-profile-disabled` (head `afdb629139`). Posting is on hold — this is a draft reply describing fork work; nothing below claims upstream merged it.

**What we confirmed.** Your root cause analysis is right, and the second half of it explains the silence:

- `setBundleEnabled` only rewrote `package.json`'s `dsh.profile.bundles`; it never edited the profile patch. The plugin-level toggle goes through `writePluginEnabled`, which removes an override holding only `id` and `disabled` when the remaining composition already implies the requested state — the bundle-level path had no counterpart, so your `disabled: true` row survived the enable.
- Nothing downstream noticed. The composition skips entries whose `disabled` resolves to true, so the row was never a required id that failed to start, and `reload` had no reason to report a conflict: the operation settled as `applied` with `changed: true`, exactly as your `operations.jsonl` shows.

**What the fix does.** Enabling a bundle — and activating a bundle that an installation just added — now clears the profile patch's decisive overrides of the rows the bundle's own layers leave enabled:

- An override holding only `id` and `disabled` is removed, the same way the plugin toggle removes it, so the profile patch keeps recording only departures from the bundles.
- An override holding more fields — your row, with its `name` — is rewritten to `disabled: false` and keeps the rest, including the `dsh-market` comment.
- Rows the bundle disables itself, `!!js` conditional disables, group rows, the home patch, and launch overlays are never rewritten, so a bundle that deliberately ships a row disabled keeps it disabled.

When a row is still disabled after the reload — a higher-priority layer keeps it off — the change now reports `overridden` instead of `applied`, which is the same outcome the plugin toggle already uses for a conflicting overlay. That covers the second half of your expectation: the conflict reaches the interface instead of settling silently.

**Verification.** New specs drive a real profile composition through the Loader: a simple override is cleared and the plugin starts under both live and startup reload; a name-qualified override becomes `disabled: false`; a launch overlay that still disables the row reports `overridden` while the override is cleared; a `!!js` override is left alone and reports `overridden`; a row the bundle disables itself is untouched; an installation that activates a bundle clears the same overrides. Full `packages/boot/plugin-manager` suite: 19 files / 506 tests pass, coverage on the changed file is 100%, and the lint, typecheck, and documentation gates pass. The new cases fail against the pre-fix source.

**Limit of this evidence.** Fork-only work: upstream takes reports here, not pull requests. The specs exercise the plugin-manager against a profile composition in the repository's own harness; we did not run your DSH Desktop 0.2.2-rc.5 installation, and the `dshmarket` disable list in `<profile>/.dsh-market/state.json` is outside the harness — if that list still names the entry, the next market start can disable it again, as you noted.

---

## 中文

已在 upstream `master` `841f76d3c5` 复核属实，并在 fork 分支 `fix/bundle-enable-clears-profile-disabled`（head `afdb629139`）上修复。本条暂不发布——这是描述 fork 工作的回复草稿，不代表上游已合入。

**已确认的事实。** 你的根因分析是对的，后半段也解释了「为什么没有任何提示」：

- `setBundleEnabled` 只改写 `package.json` 的 `dsh.profile.bundles`，从不编辑 profile patch；插件级开关走 `writePluginEnabled`，在删除覆盖行后组合层已隐含所请求状态时会把仅含 `id` 与 `disabled` 的行删掉——bundle 级路径没有对应逻辑，于是你那条 `disabled: true` 在启用后依然留着。
- 下游也没有人发现。组合阶段会跳过 `disabled` 解析为 true 的条目，因此该行从来不是一个「启动失败」的 required id，`reload` 也就没有理由报告冲突：操作以 `applied` 结算、`changed: true`，与你 `operations.jsonl` 里记的一致。

**修法。** 启用组合包——以及安装后激活一个组合包——现在会清理 profile patch 中对该组合包「自身层本来启用」行的决定性覆盖：

- 仅含 `id` 与 `disabled` 的覆盖行按插件级开关的同一语义删除，profile patch 继续只记录与组合包不同的设置；
- 含更多字段的覆盖行——就是你那行带 `name` 的——被改写为 `disabled: false`，其余字段与 `dsh-market` 注释保留；
- 组合包自身禁用的行、`!!js` 条件禁用、group 行、home patch 与单次启动 overlay 一律不改写，因此刻意把某行设为禁用的组合包仍然保持禁用。

若重新组合后该行仍是禁用的（更高优先级层仍把它关着），这次变更会报告 `overridden` 而不是 `applied`——与插件级开关在 overlay 冲突时的既有结果一致。这对应你期望的第二点：冲突会传到界面，而不是静默结算。

**验证。** 新增用例驱动真实的 profile 组合与 Loader：简单覆盖行被清理且插件在 live 与 startup 两种 reload 下都启动；带 `name` 的覆盖行变为 `disabled: false`；单次启动 overlay 仍禁用该行时报告 `overridden` 且覆盖行已清理；`!!js` 覆盖不被改写并报告 `overridden`；组合包自身禁用的行不受影响；安装后激活组合包时清理同样的覆盖。`packages/boot/plugin-manager` 全套 19 文件 / 506 用例通过，改动源文件覆盖率 100%，lint、typecheck 与文档门禁通过；新增用例在修复前的源码上失败。

**证据边界。** 仅 fork 工作：上游在此收报告而非 PR。用例是在仓库自身的测试环境里针对 plugin-manager 与 profile 组合跑的，我们没有运行你的 DSH Desktop 0.2.2-rc.5 安装包；另外 `<profile>/.dsh-market/state.json` 里的 dshmarket 禁用名单不在 harness 范围内——如果其中仍列着该条目，下次市场启动仍可能再次禁用它，这一点你已经提到。
