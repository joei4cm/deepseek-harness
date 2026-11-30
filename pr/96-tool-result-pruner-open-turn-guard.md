## Motivation

上游 Discussion #14571 报告：`dsh-compaction-tool-result-pruner` 的 `pruneSession()` 在没有打开的 turn 时也会写入 `compaction/prune` 影子计价事件和 `tool/result` 表面替换事件；v4 格式读取器（`dsh-session-format-v3-to-v4` 的 `Relationships.tool()`）要求非 `append` 的 `tool/result` 必须落在打开的 turn 内，因此一次 turn 外的修剪就写出一个同一构建版本**永久拒绝加载**的日志（`tool/result is outside an open turn`），六份生产会话日志因此不可恢复。报告者定位到触发方是第三方 `ds-bot` 插件的空闲压力清扫（`pruneToolResults(agent, { inTurn: false })`），ds-bot 0.4.3 已自行加 fail-closed 守卫，但 DSH 侧 `pruneSession`（以及经它进入的 `compactPressure`）这条不变量对任何当前和未来的调用方仍未设防。本 PR 在 pruner 层落地报告推荐的 option 1：无打开 turn 时跳过该次修剪，而不是写出破坏性的日志。

Refs #14571

## Changes

**Interface changes**:

`ToolResultPruner` 的 `static inject` 增加 `sessionProjections`（`tokenMeter` 注入已经间接要求它，公开配置 schema 不变）。新增一个 host-only 会话投影单元 `pruneTurnOpen`（折叠已提交的 `turn/start`/`turn/end` 边界，`stateVersion: 1`，无 wire 视图，不进客户端快照），注册发生在 `Service.init`，使恢复的会话也能通过投影的按需折叠得到与格式读取器一致的 turn 游标。

**Behavior changes**:

- `pruneSession` 在会话没有打开的 turn 时跳过该次修剪：记一条 warn 日志并返回 `{ pruned: [], charsRemoved: 0 }`，不再写任何事件。修复前同样的调用会写入一个读取器随后永久拒绝的替换事件。
- `Service.init` 之前被调用的服务（不在 Cordis 激活契约内，历史上为直接构造的单测所用）保留原先不设防的行为，不引入行为回退。
- 打开 turn 内的修剪、计价、替换与内容变换完全不变；`compaction/prune` 影子计价事件本来就允许出现在 turn 外，因此守卫以整个修剪 pass 为单位跳过。
- README（中英对照）补充 turn 准入契约；`api-catalog.ts`、`config-catalog`、`subsystems/compaction` 文档由生成器同步。

**Module responsibilities and dependencies**:

| 包 | 职责 | 本 PR 的变化 |
|---|---|---|
| `dsh-compaction-tool-result-pruner` | 回放安全、无模型的工具结果修剪 | 改动：新增 `pruneTurnOpen` 投影与 turn 外修剪守卫 |

依赖边：`dsh-compaction-tool-result-pruner` 新增 `@deepseek-ai/dsh-session-projection` peer 依赖（注入已要求该服务存在）与 `zod` 运行依赖（投影 stateSchema），均在 devDependencies/ tsconfig reference 中同步声明。

**Settings and non-default deployment**: 无新配置；守卫永远生效，因为「turn 外写 `tool/result` 替换」在任何部署下都只是把日志写坏。

**Compatibility and migration**: `pruneSession` 签名不变，返回值类型不变；可能触发该行为的唯一外部调用方（ds-bot ≤0.4.2 的空闲清扫）由此从「写坏日志」变为「空修剪 + warn」，这与 ds-bot 0.4.3 自带的 fail-closed 语义一致。已损坏日志的修复（报告者给出的块重定位方案）不在本 PR 范围：那是一次性的恢复操作，属于独立设计。

**How to validate this change**: 负对照先行——把 `src/index.ts` 换回 `origin/master`，新增测试「turn 外的 pass 被跳过」失败（修剪照常写入替换）；恢复后全绿。

## Testing

- `pnpm exec vitest run packages/compaction` —— 13 文件 / 261 用例全过；新增 2 个激活路径用例：turn 外修剪被跳过且日志未写入、下一个 turn 内同一表面正常修剪；从未开 turn 的空日志同样跳过并返回空结果。
- 覆盖率（`--coverage.include` 限定本包 src）：语句/分支/函数/行 100%，含 `turnOpen` 未定义回退路径。
- `pnpm run lint` —— 0 错误。
- `pnpm run typecheck` —— 5 门全过。
- `pnpm run test:docs` —— 21 门全过（翻译配对重录）。
- `pnpm run doc-sync` —— 40 过、3 失败：`tool catalog` 为上游 master 的既有缺口（`tool-executor-native`/`tool-executor-ptc`/`tool-office` 未列入 `TOOL_PACKAGES`，`scripts/gen-tool-catalog.ts` 与升级指南文件与 master 字节一致，本分支未触碰该门禁输入）；`cordis catalog` 与 `config catalog` 由本 diff 导致的过期已由 `gen-cordis-catalog` / `gen-config-catalog` 重新生成并通过 `--check`。
- `verify-package-dependencies` —— 110 包通过发布依赖策略。
- 快照（keyless recorded-session replay）判断：守卫只影响发生在已提交日志之外的写入时刻，录制会话中的修剪全部发生在 turn 内，模型可见的行为不变，故无需新快照。

## AI Usage

由 Claude Code 辅助实现：defect 复核、投影方案选型（弃用同步历史读 → `session/event` 驱动投影，符合 2026-09-09 弃用决议）、测试与文档编写。

🤖 Generated with [Claude Code](https://claude.com/claude-code)
