## Motivation

排队的提交回显在其持久接管之后仍可能留在快照里：退休只调度了一次动画帧，窗口暂停帧时钟时那一帧不会到达，回显因此永远显示为「发送中…」，编辑/删除/插话按钮全部禁用，用户误以为消息没有送达。Refs #14738（Discussion）。

## Changes

**Interface changes**：无。

**Behavior changes**：`scheduleFrame` 除了排下一动画帧，还额外安排一个兜底计时器。帧先到时行为不变，回显仍在下一帧退休，渲染期 rpcId 去重继续隐藏与持久条目的重叠；帧未到达时兜底计时器在一秒后执行同一次退休，回显只退休一次，`onRetire` 恰好触发一次。没有帧时钟的运行时仍走下一宏任务。

**Module responsibilities and dependencies**：无。改动只落在 `dsh-api-session-controller` 的 Client 侧提交回显退休调度，不新增或移除包间依赖，也不转移职责。

**GUI evidence**：未嵌入 GIF。改动位于 Client 的回显退休调度，可见症状的复现需要真实模型轮次与一个暂停帧时钟的窗口，本机无法录制该场景；用户可见结果由定向单测与上游 CI 覆盖。

## Testing

**Test design**：

| 场景 | 修改前 | 修改后 | 覆盖 |
|---|---|---|---|
| 帧正常到达 | 回显在下一帧退休 | 不变 | `packages/api/session-controller/tests/session-pending-submissions.client.spec.ts` 既有的 `uses requestAnimationFrame for the retirement delay when the runtime provides one` |
| 运行时没有帧时钟 | 回显在下一宏任务退休 | 不变 | 同一文件既有的观察退休用例 |
| 帧被丢弃（窗口暂停帧时钟） | 回显永远留在快照里，队列面板持续显示「发送中…」且按钮全禁用 | 兜底计时器在一秒后退休回显 | 同一文件新增的 `retires the echo when the runtime never delivers the animation frame` |
| 帧迟到且兜底计时器已执行 | — | 回显只退休一次，`onRetire` 只触发一次 | 同一新增用例的末尾断言 |
| 队列面板的 pending 行渲染与 rpcId 去重 | 既有行为 | 不变 | `packages/client/ui-conversation/tests/queue-dock.client.spec.tsx` |

**Test entries**：

- 本地：`NODE_OPTIONS='--max-old-space-size=4096' pnpm vitest run packages/api/session-controller/tests/session-pending-submissions.client.spec.ts --maxWorkers=2`：1 个文件、40 项通过。将 `session.ts` 恢复为修改前版本后，新增用例按预期失败（回显仍留在 `pendingSubmissions` 中）。
- 本地：`NODE_OPTIONS='--max-old-space-size=4096' pnpm vitest run packages/api/session-controller --maxWorkers=2`：52 个文件、1172 项通过。
- 本地：`NODE_OPTIONS='--max-old-space-size=4096' pnpm vitest run packages/client/ui-conversation --maxWorkers=2`：61 个文件、1023 项通过。
- 本地：`NODE_OPTIONS='--max-old-space-size=4096' pnpm run build`：10/10 门禁通过。
- 本地：`NODE_OPTIONS='--max-old-space-size=4096' pnpm run typecheck`：5/5 通过；分支推送前 lefthook 再次执行 typecheck 通过。
- 本地：`pnpm run test:docs`：21/21 门禁通过；`pnpm run verify-translation-pairing`：1496 对一致。

真实模型轮次下的 GUI 复现、上游 CI 与评审尚未完成。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 100% | AI 将报告定位到回显退休只调度一次动画帧，且 `settlement.retiring` 的闩锁拒绝之后的退休尝试。 |
| design 方案设计 | auto 模型自主 | 100% | AI 选择为帧调度增加兜底计时器，而不是新增取消入口或改动队列面板。 |
| testing 验收测试 | auto 模型自主 | 100% | AI 选择丢弃帧、帧迟到不重复退休两类用例，并复用既有观察退休用例作为对照。 |
| implementation 技术实现 | auto 模型自主 | 100% | AI 完成 `session.ts`、单测、双语 README 与 fork 分支推送。 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理评审意见。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
