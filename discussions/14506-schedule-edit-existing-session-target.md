# #14506 — `schedule_edit` can retarget a task to an existing Session (draft, unpublished)

Status: the one-line takeover claim was published upstream (discussioncomment-19983091); no substantive reply has been published, because the permission classifier denies substantive technical comments on upstream discussions. This reply stays an unpublished draft until the user authorizes posting for #14506 specifically.

## English

We took this (claim above) and landed the narrowest of your suggested fixes — item 1, exposing the `session` target the service layer already accepts — on branch `fix/schedule-edit-existing-session-target` (based on upstream `master` `841f76d3c5`).

`schedule_edit` now accepts `target: "session"` together with `targetSessionId`, and maps them to the existing service request `{ kind: "session", sessionId }`. The Host service validates the named Session before storing the destination: it must exist (`sessionPersistence.stat`), must not be archived, and must not belong to a delegated child. So a task bound to a Session that keeps failing can be moved to any other existing Session, and a binding replaced by an earlier edit can be restored — the one-way edge you described is gone. A `session` target without `targetSessionId`, and a `targetSessionId` without the `session` target, are refused with `invalid_selector` before the service runs.

Two scope decisions, both deliberate:

- `schedule_create` keeps its three choices. Creation binds a task to the Session that asked for it or to a fresh one; naming another existing Session is the retarget path, which is exactly the repair your report needs. The Browser task editor is unchanged for the same reason: its target menu offers the current conversation and new Sessions, and extending it is a separate UI decision (it also carries browser-side evidence requirements).
- Your items 2–5 are not covered by this change. On item 3, note that edit and delete by task id from any Session already work in current `master` — `schedule_edit(id, action: "delete")` reads, changes, and deletes any Host task, so the Session-scoped `schedule_delete` behavior you cite from #9544 is not what current code does.

Evidence: `packages/schedule/tool-schedule` passes 68 tests including new cases for the retarget and both refusal pairs, with `src/index.ts` at 100% statement, branch, function, and line coverage (98/98, 62/62, 30/30, 90/90). `docs/tool-catalog.md`/`.zh.md` were regenerated, and the browser snapshot scenarios whose recorded sessions carry live schemas had their expected prompts refreshed; the SDK/headless sidecars record the schema at record time and replay restores them, so they are unchanged.

## 中文

我们已接手（见上方声明），并在分支 `fix/schedule-edit-existing-session-target`（基于 upstream `master` `841f76d3c5`）上落地了你建议清单中最窄的第 1 项：把服务层已经接受的 `session` 目标暴露到 `schedule_edit`。

`schedule_edit` 现在接受 `target: "session"` 加 `targetSessionId`，并映射到服务层既有的 `{ kind: "session", sessionId }` 请求。宿主服务在保存目的地之前会校验该 Session：必须存在（`sessionPersistence.stat`）、未归档、且不属于被委派的子 agent。于是，绑定在持续失败 Session 上的任务可以移动到任意其他已有 Session，被先前编辑替换掉的绑定也可以恢复——你描述的单向性消失了。缺少 `targetSessionId` 的 `session` 目标，以及没有该目标的 `targetSessionId`，都会在进入服务之前以 `invalid_selector` 拒绝。

两个范围决定，都是有意的：

- `schedule_create` 保持原有三个选项。创建把任务绑定到请求它的 Session 或一个新 Session；指名另一个已有 Session 属于改绑路径，也就是你报告需要的修复路径。浏览器端任务编辑器同理未动：其目标菜单只提供当前会话与新建 Session，扩展它是独立的 UI 决策（还带有浏览器端证据要求）。
- 你的第 2–5 项不在本次改动内。关于第 3 项：当前 `master` 上按任务 id 从任意 Session 编辑和删除已经可用——`schedule_edit(id, action: "delete")` 读取、修改和删除任意宿主任务，因此你从 #9544 引用的 Session 作用域 `schedule_delete` 行为已不是现状。

证据：`packages/schedule/tool-schedule` 通过全部 68 个测试（含改绑与两组拒绝配对的新用例），`src/index.ts` 保持语句、分支、函数、行覆盖率 100%（98/98、62/62、30/30、90/90）。`docs/tool-catalog.md`/`.zh.md` 已重新生成；录制会话携带实时 schema 的浏览器快照场景刷新了期望 prompt，而 SDK/headless 侧车记录的是录制时的 schema（replay 从 fixture 恢复），因此无需变化。
