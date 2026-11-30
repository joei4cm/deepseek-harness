## Motivation

上游 Discussion #14574 报告：bundle 级开关（`setBundleEnabled`）只改写 manifest 的 `dsh.profile.bundles` 列表，从不编辑 profile 的 `cordis.patch.yml`。于是一条形如

```yaml
- id: ui-skin-maid-atelier
  disabled: true
  name: '@smalltailqwq/dsh-client-ui-skin-maid-atelier'
```

的覆盖行会在启用 bundle 之后继续生效：插件页显示该 bundle 已启用，操作记录 `application: "applied"`，而组合结果里该条目仍是 `disabled: true`，插件不加载；`reload` 也不把「requiredIds 在组合结果中仍为 disabled」当作冲突报告。

插件级开关（`setPluginEnabled` → `writePluginEnabled`）本来就有「清理死覆盖行」的逻辑：仅含 `id` 与 `disabled` 的覆盖行在删除后组合层已隐含目标值时被直接删除。bundle 级开关缺这一半，于是「把名字加回 bundles」≠「插件恢复启用」。

按当前 upstream `master` `841f76d3c5` 复核属实。本 PR 让 bundle 级启用与安装后激活走与插件级开关同一条清理路径，并在更高优先级层仍然禁用该行时把冲突报告出来。

Refs #14574

## Changes

**Interface changes**:

无。`ChangeResult.application` 的取值集合不变（`overridden` 早已是文档化结果），`setBundleEnabled` / `installBundle` 的签名与返回字段不变。

**Behavior changes**:

- `setBundleEnabled(name, true)` 在选中 bundle 后，先清理 profile patch 中对该 bundle「组合层本来启用」行的决定性覆盖，再重新组合：
  - 仅含 `id` 与 `disabled` 的覆盖行按 `writePluginEnabled` 的既有语义删除（组合层已隐含启用，profile patch 只记录与组合包不同的设置）；
  - 含其他字段（例如 `name`）的覆盖行写入 `disabled: false`，保留其余字段与注释；
  - 组合包自身禁用的行、`!!js` 条件禁用、group 行一律不改写；home patch 与单次启动 patch 也从不被改写。
- 清理后若该行在实时组合中仍被禁用（更高优先级层或残留覆盖所致），本次变更报告 `overridden` 而不是 `applied`，与插件级开关的既有语义一致。
- `installBundle` 激活新 bundle 时执行同一清理，使安装后即可用的 bundle 不再被同名覆盖行挡住。
- 未启用 HMR 的 profile 仍只保存变更并报告 `restart-required`；清理同样写入 profile patch，重启后生效。

**Module responsibilities and dependencies**:

| 包 | 职责 | 本 PR 的变化 |
|---|---|---|
| `dsh-plugin-manager` | profile 插件与组合包的管理 | 改动：bundle 启用/安装激活时清理 profile patch 的决定性 `disabled` 覆盖，并报告 `overridden` |
| `dsh-app-boot` | 组合层读取与 profile 组合 | 不变：仍由 `readBundlePatches` / `loadOptionalPatches` 提供层内容 |
| `dsh-cordis-plugin-include`（vendor） | patch 应用算法 | 不变：沿用 `applyPatches` 的 id + name 匹配语义 |

依赖边不变；无新增依赖；vendor 未改动。

**Compatibility and migration**: 只改写 profile patch 中「组合包自己会启用、且该覆盖行是决定性因素」的行。用户此前手工写入的 `disabled: true` 会在启用 bundle 时被清理或改写为 `disabled: false`——这正是报告的期望行为（手工改行的状态 D 与本 PR 的结果一致）。被组合包自身禁用的行、条件禁用与 group 行不受影响，因此 base bundle 中刻意禁用的条目（如 `tool-plugin-manager`、`agent-preset-registry`）不会被意外打开。

**How to validate this change**: 负对照先行——把 `packages/boot/plugin-manager/src/index.ts` 换回 `origin/master`，新增的 5 个用例失败（profile 覆盖行未被清理、插件不启动、结果报 `applied` 而非 `overridden`）；恢复后全绿。

## Testing

- `pnpm exec vitest run packages/boot/plugin-manager --maxWorkers=2` —— 19 文件 / 506 用例；其中 `offers approval for a real git-hosted package pnpm refused to prepare` 需要真实网络安装，本沙箱内在 `origin/master` 上同样超时失败，与本次改动无关。
- 新增 8 个用例（`packages/boot/plugin-manager/tests/manager.spec.ts`）：live / startup 两种 reload 下清理简单覆盖行并启动插件；带 `name` 的覆盖行被改写为 `disabled: false`；单次启动 overlay 仍然禁用该行时报告 `overridden` 且覆盖行已清理；`!!js` 条件覆盖不被改写并报告 `overridden`；组合包自身禁用的行与组合包自身的条件禁用不被改写；profile 无 `cordis.patch.yml` 时启用 bundle；安装后激活 bundle 时清理覆盖行并启动插件；安装后被 overlay 禁用的行报告 `overridden`。
- 覆盖率：`packages/boot/plugin-manager/src/index.ts` 在本包测试下语句/分支/函数/行 100%（CI 的 per-file 门禁要求）。
- `pnpm run lint` —— 0 错误；`pnpm run typecheck` —— 5 门全过；`pnpm run test:docs` —— 21 门全过（README 中英对照已重录）。
- 快照判断：本次改动不改变模型可见内容，无需新快照。

## AI Usage

由 Claude Code 辅助实现：缺陷复核与根因定位（bundle 开关与插件开关走不同路径）、清理规则的取舍（只清理组合层本来启用的行、只改写字面量 `disabled: true`）、测试与文档编写。

🤖 Generated with [Claude Code](https://claude.com/claude-code)
