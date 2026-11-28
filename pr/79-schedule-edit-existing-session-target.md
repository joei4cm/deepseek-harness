## Motivation

上游 Discussion #14506 报告：定时任务一旦绑定某个 Session，其投递目标无法改绑到任何其他已有 Session。服务层 `ScheduleTargetRequest` 支持 `{ kind: 'session', sessionId }`，而 `schedule_edit` 的 `target` 只收敛为 `this_session | new_once | new`：`this_session` 只能指向调用方 Session，两个新建目标会捕获编辑者的工作目录与 preset。于是改绑是单向的——被 `new_once` 替换掉的既有绑定无法恢复，绑定在持续失败 Session（例如连续 `CONTENT_REFUSED`）上的任务也无法迁移到另一个已有 Session。

Refs #14506

## Changes

**Interface changes**:

- `schedule_edit` 新增 `session` 目标选项与 `targetSessionId` 参数（string，可选）。二者必须成对：`target: 'session'` 需要非空 `targetSessionId`，`targetSessionId` 只在 `target` 为 `session` 时允许；违反组合在进入服务之前以 `invalid_selector` 拒绝，`delete` 携带 `targetSessionId` 同样拒绝。
- 没有其他对外 API、配置键、事件或持久化格式变化。`schedule_create` 的目标选项保持 `this_session | new_once | new`：创建把任务绑定到请求它的 Session 或一个新 Session，指名其他已有 Session 属于改绑路径。

**Behavior changes**:

- `schedule_edit` 可以把任务改绑到由 id 指名的任意已有 Session，并恢复被先前编辑替换的绑定。宿主服务沿用既有 `resolveTarget`/`validateTarget` 路径，在存储目的地之前校验该 Session 存在、未归档且不属于被委派的子 agent；校验失败以 `invalid_rule`/`subagent_session` 返回。
- 浏览器端任务编辑器的目标菜单不变（当前会话 / `new_once` / `new`）；扩展它是独立的 UI 决策。文档（包 README 双语、`docs/tool-catalog.md` 与 `.zh.md`）与携带实时 schema 的浏览器快照期望同步更新，反映新的模型侧 schema。

**Module responsibilities and dependencies**:

None。未新增或删除包，未增删工作区包之间的运行时依赖，未转移包职责。

## Testing

**Test design**:

纯行为增量（新增模型侧能力），验证目标是改绑行为与参数组合校验：

| 场景 | 改动前 | 改动后 | 覆盖测试 |
|---|---|---|---|
| `schedule_edit(target: 'session', targetSessionId: 'other-session')` | schema 拒绝（`session` 不在枚举中） | 任务目标变为 `{ kind: 'session', sessionId: 'other-session' }`，存储值与返回值一致 | `retargets a task to an existing Session named by id` |
| `target: 'session'` 未带 `targetSessionId` | — | `invalid_selector`「the session target requires targetSessionId.」 | `returns the input error for … a session target without a named Session` |
| `target: 'session'` 带空白 `targetSessionId` | — | 同上拒绝 | `… a blank named Session` |
| 只给 `targetSessionId`（无 `target`） | 未知参数被忽略，目标不变 | `invalid_selector`「targetSessionId applies only to the session target.」 | `… a named Session without the session target` |
| `targetSessionId` 配 `target: 'new_once'` | 未知参数被忽略 | 同上拒绝 | `… a named Session with another target` |
| `delete` 携带 `targetSessionId` | — | `invalid_selector`「delete accepts only id, action, and expectedUpdatedAt.」 | `… a delete that names a Session` |
| 编辑目标的模型 schema | 枚举无 `session`、无 `targetSessionId` | 枚举为 `this_session / session / new_once / new`，`targetSessionId` 带说明 | `describes the edit target choices for the model` |
| `schedule_create` 的目标枚举 | 三项 | 三项（不变），`session` 仍被 schema 拒绝 | `rejects a target outside the create choices before the service runs` |
| 模型侧 schema 快照（浏览器场景） | 旧描述与枚举 | 刷新后的描述、枚举与 `targetSessionId` | `snapshots/web/**` 的 expected 输出经 `test:web:refresh` 更新并 replay 通过；`snapshots/sdk/**`/`snapshots/session/**` 的侧车记录的是录制时的 schema（replay 从 fixture 恢复），无需变化 |

**Test entries**（本地运行，基于 upstream `master` `841f76d3c5`）:

- `pnpm exec vitest run packages/schedule/tool-schedule --maxWorkers=2 --coverage --coverage.include='packages/schedule/tool-schedule/src/**/*.ts'`：1 个测试文件、68 个测试全部通过；`src/index.ts` 的 statements/branches/functions/lines 均为 100%（98/98、62/62、30/30、90/90）。
- `pnpm run gen-tool-catalog`：重写 `docs/tool-catalog.md`，`docs/tool-catalog.zh.md` 同步更新，`pnpm run verify-translation-pairing` 通过（1496 对一致）。
- `pnpm run test:snapshot:refresh`：320 个用例通过；SDK 与 headless 侧车记录的是录制时的 schema（replay 从 fixture 恢复），无需变化（refresh 只重写了纯时间戳漂移，已还原）。
- `pnpm run build && DSH_SNAPSHOT=refresh vitest run --config vitest.web.config.ts <受影响的 10 个场景文件>`：刷新 `snapshots/web/**` 中随实时 schema 变化的 11 个 sidecar（8 个 `tool-schemas.expected.json`、4 个 `system-prompt.expected.md` 中的 3 个 + `session-send-message`），34 个测试通过；随后以 replay 模式重跑同一组文件，36 个测试全部通过。
- 其他验证：`pnpm exec oxlint packages/schedule/tool-schedule/src/index.ts packages/schedule/tool-schedule/tests/tool-schedule.spec.ts` 通过；`git diff --check` 通过；`pnpm run typecheck` 通过；`pnpm run doc-sync` 通过。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 核对 #14506 报告并确认服务层已支持 `session` 目标、缺口只在 `schedule_edit` 的模型侧枚举 |
| design 方案设计 | auto 模型自主 | 95% | Agent 决定以 `target: 'session'` + `targetSessionId` 参数成对暴露，`schedule_create` 与浏览器编辑器保持不变 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 设计改绑用例与两组参数组合拒绝用例，并刷新模型侧 schema 快照 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成工具、测试、README 双语、目录与快照更新 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
