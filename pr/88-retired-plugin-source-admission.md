## Motivation

上游 Discussion #14480 报告（desktop 0.2.2-rc.5 / Windows）：一个插件的 `agent/pre-step` 注入 `source` 为 v3 旧形状 `{ kind: 'plugin', plugin: 'x' }` 的 UserMessage。当前 v4 发布格式在异步持久化编码时才拒绝它（`assertV4SourceRowAdmission` → `SessionFormatError`），于是：`turn/end.reason.error.code` 落为 `UNKNOWN`；`step/start` 与 `turn/end` 未落盘（持久化把被拒批次塞回队列、暂停后续刷写）；重新打开会话时加载器把未关闭的 turn 补成一次「干净中断」，这次失败在任何地方都不留痕迹。报告方要求稳定错误码、非 `UNKNOWN` 的映射、以及失败的 `turn/end` 落盘。

Refs #14480

## Changes

**Interface changes**:

- `@deepseek-ai/dsh-session` 新导出类型化错误 `SessionMessageSourceError`（继承 `HarnessError`，稳定码 `INVALID_MESSAGE_SOURCE`）。
- 新增两道运行时依赖边（见下方 Module responsibilities and dependencies）。

**Behavior changes**:

- `Session` 的 append 与 seed 校验现在在每个声明的消息槽位（`user/message`、`system/message`、`developer/message`、`assistant/message`、`tool/result`、`agent/inbox/spliced` 的插入项、`session/title-llm-request`）同步拒绝已退役的 `plugin` 包装，抛 `SessionMessageSourceError`，事件在提交前被拒——不进活动日志，也不进持久化队列。范围刻意收窄：只拒绝 `kind === 'plugin'`；其余畸形 source 仍交给既有校验与持久层准入。选择「append 即拒」而非报告方建议的「在线改写为 `plugin:<name>`」：改写会替插件伪造一个它从未声明的生产者身份，且静默改写模型可见输入；也不采用「跳过该事件 + 警告」：静默丢弃会使日志与模型输入分叉。旧插件按升级指南改为生产者自有 kind 后即可恢复。
- `agent-loop` 的 turn 失败映射保留 `HarnessError` 的稳定错误码（`LlmError` 行为不变，其余非 LLM 错误仍为 `UNKNOWN`）。由此，被拒来源结束的 turn 以 `INVALID_MESSAGE_SOURCE` 持久化 `turn/end`，重新打开不再合成中断。
- 文档：`dsh-session` 与 `dsh-agent-loop` README 双语更新；`docs/architecture.md`/.zh 在 turn 流落盘段补一句错误码保留；新增升级指南 `docs/upgrade-guide/v0.2.3-alpha.3/turn-error-message-source/`（英/中）。

**Module responsibilities and dependencies**:

| 包 | 职责 | 本 PR 的变化 |
|---|---|---|
| `dsh-session` | 事件日志与 surface：append/seed 处的事件准入 | 改动：在 append/seed 准入处拒绝已退役 `plugin` 消息来源，新增导出 `SessionMessageSourceError` |
| `dsh-agent-loop` | turn/step 执行与 `turn/end` 落盘 | 改动：turn 失败映射保留 `HarnessError` 稳定码 |
| `dsh-error` | `HarnessError` 基类（零依赖工具） | 不变，被依赖 |

依赖边：

- 新增 `dsh-session → dsh-error`（peer + dev 声明，`workspace:*`）
- 新增 `dsh-agent-loop → dsh-error`（dependencies，`workspace:*`）
- 反向边：无。`dsh-error` 的运行时依赖仅 `@deepseek-ai/cordis` peer，不依赖这两个包

调用流程：

```ts
// plugin 在 agent/pre-step 注入 { kind: 'plugin', ... } 并进入 enter 决策
Session.append('user/message', message)
  → validateSessionEventData → admittedMessageSlots → assertProducerOwnedSource
  → throw SessionMessageSourceError('INVALID_MESSAGE_SOURCE')   // 提交前，事件不进日志/持久化队列
agent-loop catch → error instanceof HarnessError
  → turn/end { kind: 'error', error: { code: 'INVALID_MESSAGE_SOURCE' } }  // 持久化
```

**Existing test behavior**: `canonical-envelopes.spec.ts` 此前对 `plugin` 来源断言通用畸形来源诊断；该行为随收窄的退役检查变化，测试改为断言新的退役文案（`runtime-context`/`user` 等其余畸形来源仍走原诊断）。

## Testing

**Test design**:

| 场景 | 改动前 | 改动后 | 覆盖测试 |
|---|---|---|---|
| pre-step 注入 retired wrapper | append 进日志 → v4 编码异步拒绝 → `UNKNOWN`，`step/start`/`turn/end` 不落盘 | append 同步拒绝；turn 以 `INVALID_MESSAGE_SOURCE` 持久结束 | `ends the turn with the validation code and commits no wrapper message`；`flushes and reopens the failed turn without the invalid message` |
| 七个声明槽位中的 wrapper | 接受，持久层才拒 | append/seed 即拒 | `it.each` 7 个槽位用例（含 `developer/message`） |
| producer-owned kind（`plugin:highres-vision`） | 通过 | 仍通过 | `admits producer-owned kinds`；`keeps a producer-owned kind flowing through the same boundary` |
| 其他非 LLM `HarnessError` | `UNKNOWN` | 保留原码 | `preserves another HarnessError code in the turn ending` |
| 非 array/缺失消息槽位 | — | 留给各自校验，不误拒 | `leaves %s with a non-array or absent message slot...` |

**Test entries**（本地运行，分支 `fix/retired-plugin-source-admission` `fc5e6ac52e`，基于 upstream `master` `841f76d3c5`；无 CI 证据——上游不接受外部 PR，分支在 fork）：

- `pnpm exec vitest run packages/core/session/tests/message-source-admission.spec.ts packages/core/agent-loop/tests/message-source-turn-end.spec.ts --maxWorkers=2`：17 个测试全部通过。
- 负向对照：把三个生产文件（`surface.ts`/`agent.ts`/`index.ts`）还原到 master 后跑同组测试，11 个目标用例按预期失败——append 不再抛错（8 项「expected [Function] to throw」）、agent-loop 三项错误码回落（如 `MIDDLEWARE_EXPLODED` → `UNKNOWN`）；恢复后 17/17 通过。
- 持久化回归：harness 挂真实 JSONL 持久化 + checkpoint policy；失败 turn `flush()` 后经 `sessionPersistence.open(id, 'read')` 读回，事件含 `turn/end` `INVALID_MESSAGE_SOURCE`，且存储中不含被注入的 wrapper 消息。
- 双 SDK 投影（两项均为真实 `dsh` 运行时，非 mock 断言）：
  - TypeScript：`scheduler-failure.mjs` fixture 改为经运行时 Loader 解析真实 `HarnessError` 抛 `SCHEDULER_PREPARATION_FAILED`；`pnpm run test:snapshot:refresh snapshots/sdk/sdk.snapshot.ts -t 'refreshs tool-scheduler-recovery'` 后 `pnpm run test:snapshot ... -t 'replays tool-scheduler-recovery'` 通过；`session.v4.jsonl` 与 `notifications.expected.jsonl` 记录新码（刷新前同 fixture 在旧构建产物上得到 `UNKNOWN`，构成构建层负向对照）。
  - Python：定向重建两个受影响包的 `lib/` 后以 `scripts/build-exe-for-python-sdk.ts --skip-build --compress=None` 打包单文件运行时；`smoke-python-runtime.py --scenario sdk-recovery --update-snapshots` 刷新后去参重放通过；驱动新增对 `failed.events` 中 `turn/end` 错误码的显式断言；`scheduler-recovery/session.v4.jsonl` 记录新码。
- `pnpm exec vitest run packages/core/session/tests packages/core/agent-loop/tests --coverage --coverage.include=<两个改动源文件> --maxWorkers=2`：55 个文件、1253 个测试通过；`surface.ts` + `agent.ts` 覆盖率 100%（633 语句 / 504 分支 / 88 函数 / 555 行）。
- `pnpm exec tsc -b tsconfig.host.json` 通过；`pnpm run typecheck` 通过（推送钩子执行，推送成功）。
- `pnpm run test:docs` 21/21；`pnpm run doc-sync` 43/43（三个与本 PR 无关的本地未跟踪目录临时移出后复验，已原样恢复）；`pnpm run verify-package-dependencies` 通过。
- `pnpm exec oxlint <改动文件>` 通过；`git diff --check` 通过；`verify-translation-pairing --write` 重录 session README、architecture、升级指南三对配对。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 复核 #14480 的失败链：append 接受旧包装 → v4 编码异步拒绝 → 持久化队列阻塞 → 重开合成中断 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选择 append/seed 同步准入拒绝（不在线改写、不静默跳过），并把槽位清单镜像 v4 行准入；agent-loop 保留 `HarnessError` 码 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 设计七槽位矩阵、持久化 flush/重读回归、双 SDK 快照与三层负向对照（源码还原、构建产物陈旧） |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成准入实现、错误映射、依赖声明与 peer 修正、双语 README/架构/升级指南、两套 SDK fixture 与快照刷新 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
