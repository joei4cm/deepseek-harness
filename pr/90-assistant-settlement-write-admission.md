## Motivation

上游 Discussion #14512 报告了一处写入与恢复两侧的校验不一致：`packages/core/session` 的写入准入（`Session.append` → `validateSessionEventData`）不校验 `assistant/message` / `assistant/attempt` 的结算字段 `turn`、`step`、`stream`，而恢复路径（seed 校验 `assertAssistantSettlementShape`）要求这三个字段。结果是一个缺少结算字段的助手事件可以被写入持久日志，直到下次打开会话才报 `seed assistant/message at index N has invalid settlement fields`——写侧静默放行、恢复时才炸。报告方在三次自查中已撤回其余归因，明确剩下的可站得住的一条就是这处不一致，并建议让写入准入与恢复校验对同一组必需字段保持一致。

Refs #14512

## Changes

**Interface changes**:

- `Session.append` 现在拒绝缺少结算字段的 `assistant/message` / `assistant/attempt` 载荷：`turn` 与 `step` 必须是非负安全整数，`stream` 必须是数组。失败信息为 `session event "assistant/message" at seq N has invalid settlement fields`。TypeScript 事件映射本来就要求这三个字段，因此类型化的生产者不受影响；受影响的是面向 JavaScript API 编写的插件或对载荷做过类型断言的生产者。
- 新增升级指南 `docs/upgrade-guide/v0.2.3-alpha.3/assistant-settlement-admission/`（英/中）。

**Behavior changes**:

- 被拒的事件不进入日志，也不进入持久化队列：生产者在追加调用处得到失败，而不是等到下次打开会话。
- 追加路径与恢复路径现在共用同一份结算字段校验实现（`assertAssistantSettlementFields`），两处规则不会再各自漂移。
- 读取路径行为不变：`session-persistence` 的存储校验、v3→v4 解码与查询工具对既有日志的解读都不受影响——既有日志里本就打不开的行依旧打不开，但不会因此让其他读取方也失败。
- 修复点选在 `Session.append` 而不是持久化编解码器的行准入，原因有两条：编解码器的 `assertV4RowAdmission` 在读取时同样执行，把这条规则加进去会改变既有日志能否被读取；而在写入侧，它触发的时机是异步编码，失败会延后到刷盘时才浮现。追加处的同步拒绝是更早也更响亮的失败点。
- 文档：`dsh-session` README 双语在「追加校验」一节补一段结算字段准入；`2026-09-17-native-v4-read-validation` Agent Note 的归属句更新为「Session 接纳器同时负责助手结算字段」。

**Module responsibilities and dependencies**:

| 包 | 职责 | 本 PR 的变化 |
|---|---|---|
| `dsh-session` | 事件日志、surface 与事件准入 | 改动：追加路径新增助手结算字段准入，并与恢复路径共用一份实现 |
| `dsh-session-persistence` | 持久化存储契约与日志读回 | 不变，被依赖（读取路径行为不变） |

依赖边：

- 无新增、无删除
- 反向边：无

## Testing

**Test design**:

| 场景 | 改动前 | 改动后 | 覆盖测试 |
|---|---|---|---|
| 追加缺少 `stream` 的 `assistant/message` | 写入日志；下次打开会话报 `invalid settlement fields` | 追加即拒，日志与 surface 不变 | `rejects an assistant/message without settlement fields before the log changes` |
| 追加缺少结算字段的 `assistant/attempt` | 同上 | 追加即拒 | `rejects an assistant/attempt without settlement fields before the log changes` |
| `turn`/`step` 非非负安全整数 | 写入日志 | 追加即拒 | `rejects a settlement whose turn or step is not a non-negative safe integer` |
| 完整结算 | 写入日志 | 仍写入日志 | `accepts a complete settlement` |
| 写侧与恢复侧规则一致 | 两侧规则不同 | 同一份实现，同一条失败信息 | `applies the rule the restore path applies, so a written log stays openable` |

**Test entries**（本地运行，分支 `fix/assistant-settlement-write-admission`，基于 upstream `master` `841f76d3c5`；无 CI 证据——上游不接受外部 PR，分支在 fork）：

- `pnpm exec vitest run packages/core/session/tests/assistant-settlement.spec.ts --maxWorkers=2`：5 个测试全部通过。
- `pnpm exec vitest run packages/core/session/tests packages/core/agent-loop/tests --maxWorkers=2`：54 个测试文件、1241 个测试全部通过。
- 覆盖率：`pnpm exec vitest run packages/core/session/tests --coverage --coverage.include='packages/core/session/src/**/*.ts' --maxWorkers=2`：23 个文件、692 个测试通过；改动的 `validation.ts` 与 `index.ts` 覆盖率 100%（1006 语句 / 100% 函数 / 100% 行；唯一的未覆盖分支在未改动的 `tool-history.ts`，由仓库级覆盖率门禁的其他测试覆盖）。
- 负向对照：移除追加处的守卫后，新测试 5 个中 4 个失败（缺少 `stream`、缺少 `turn`/`step`、非安全整数、写侧与恢复侧一致那条），仅「完整结算」仍通过；恢复守卫后 5/5 通过。
- 既有夹具更新：`packages/api/session-controller/tests/transport.host.spec.ts` 的两条 `assistant/message` 夹具补上 `stream: []`。这两条夹具通过 `as unknown` 的追加助手绕过了类型系统，新的准入因此拒绝它们——夹具现在补齐类型本来就要求的字段。
- `pnpm run verify-upgrade-guides`、`pnpm run verify-agent-note-format`（512 个 Note）、`pnpm run verify-md-links`（3023 个文件）、`pnpm run verify-doc-budgets` 全部通过；四组双语配对（session README、升级指南、Agent Note）用 `verify-translation-pairing --write` 重录并复验一致。
- `pnpm exec tsx scripts/run-oxlint.ts <改动文件>` 与 `git diff --check` 通过；`pnpm run typecheck` 由推送钩子执行通过；`pnpm run build:check` 的 host 与 client aggregate 检查通过。
- 扩展扫描报告 52 个失败，输出被过滤截断，不能判定全部原因；单独运行 `packages/experimental/client-ui-forge/tests/controller.host.spec.ts` 有 18 个测试超时，将两个修改的 Session 源文件还原为 master 版本后同一文件仍有 21 个超时，不能将这组超时归因于本修复。
- 与本 PR 无关的既有失败：`packages/session/session-persistence-sqlite/tests/cold.spec.ts` 的 "pages candidate batches larger than 32 Sessions" 在未改动的 master 源码上同样失败，已按既有失败记录，未在本 PR 处理。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 复核 #14512 的自审查结论，只取校验不一致这一条：写入准入缺 `turn`/`step`/`stream`，恢复路径要求 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选定在 `Session.append` 处同步准入、与恢复路径共用一份实现，并保持读取路径行为不变 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 设计五条追加与恢复对照用例，并以移除守卫的负向对照证明用例能捕获该回归 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成准入实现与共用校验、测试、夹具修正、双语 README、升级指南与 Agent Note 归属句更新 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
