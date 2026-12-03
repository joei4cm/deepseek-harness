<!-- Status: claim and bilingual reply published on 2026-12-04. Target: Discussion #14827. -->

# 认领草稿（未发布）

我们接手。

# 中文回复草稿（未发布）

感谢报告，根因分析与我们核对的结果一致：`turn/end` 保留最后一份计划是投影的既定语义，而 `TodoPanel` 的 `statusDotState` 无条件把 `in_progress` 映射为 `ongoing`，与会话是否还在跑无关，于是残留行会一直转圈。

我们按报告的「UI 层最小改动」方向落地了一版实现（fork 分支 `fix/todo-panel-idle-unfinished`，基于 upstream `master` `841f76d3c5`），与你给出的补丁在核心上一致：

- `TodoPanel` 新增 `running` prop，`TodoDock` 用 `useSession(s => s.running)` 提供；
- `running === false` 时，`in_progress` 行渲染 `warning` 点与新的 `unfinished` 措辞，`running === true` 时保持 `ongoing` 与「进行中」；
- 面板头部计数同样区分两种状态；
- 八个语言包各补 `todo.progress.unfinished` 与 `todo.status.unfinished`；
- 投影与事件层没有改动，`turn/end` 保留清单的语义保持不变。

与补丁的差异只有两处：文案取值与补丁逐项相同，但我们同时更新了 `packages/client/ui-conversation` 的 README 双语（Todo dock 的标记说明），并把装配测试夹具改为显式构造空闲会话快照。

**验证**：

- 回归证明：把 `TodoPanel.tsx` 换回修改前的实现，新增的 3 个用例全部失败（空闲降级、并行多行降级、`TodoDock` 跟随运行状态），恢复修复后 12/12 通过。
- `pnpm run test:gui`：854 个文件、15147 个测试通过、2 个跳过；`pnpm run verify-client-ui-i18n` 通过。
- `pnpm run build` 10/10 门禁通过；`pnpm run doc-sync` 43/43 门禁通过，README 双语配对已重录。
- 真实应用录制（本地 `dsh web` + 真实模型轮次 + 全新浏览器上下文与 scratch 状态）：模型先建三步计划并把第一步标为进行中，回合结束后行从 `ongoing`/「In progress」变为 `warning`/「Not finished」，头部计数同步变化。界面为英文，因此文案是英文。GIF 已录制并检查，尚未随 PR 附上（上游目前不接受外部 PR）。

分支：https://github.com/joei4cm/deepseek-harness/tree/fix/todo-panel-idle-unfinished

如果你希望由报告者本人提交，或者你更倾向于投影层的方案（#11956 的方向），也请告诉我们；我们这边的实现可以作为 UI 层的对照。

# English reply draft (unpublished)

Thank you for the report — the root cause matches what we verified: `turn/end` keeping the last plan is the projection's intended semantics, while `TodoPanel`'s `statusDotState` maps `in_progress` to `ongoing` unconditionally, regardless of whether the session is still running, so the retained row spins forever.

We implemented the report's "minimal UI-layer change" direction on a fork branch (`fix/todo-panel-idle-unfinished`, based on upstream `master` `841f76d3c5`), consistent with your patch at the core:

- `TodoPanel` takes a `running` prop and `TodoDock` provides it with `useSession(s => s.running)`;
- with `running === false`, an `in_progress` row renders the `warning` marker and the new `unfinished` wording, while `running === true` keeps `ongoing` and "in progress";
- the header counts follow the same rule;
- all eight locales gain `todo.progress.unfinished` and `todo.status.unfinished`;
- the projection and event layers are untouched, so `turn/end` still retains the plan.

The only differences from your patch are two additions: the locale values are identical, but we also updated the `dsh-client-ui-conversation` README pair (the Todo dock marker description), and the assembly test fixture now builds an explicitly idle session snapshot.

**Verification**:

- Regression proof: reverting `TodoPanel.tsx` to its pre-change implementation fails all 3 new cases (idle demotion, parallel demotion, and the `TodoDock` running-state follow); with the fix restored, 12/12 pass.
- `pnpm run test:gui`: 854 files, 15147 tests passed, 2 skipped; `pnpm run verify-client-ui-i18n` passes.
- `pnpm run build` passes 10/10 gates; `pnpm run doc-sync` passes 43/43, with the bilingual README pairing re-recorded.
- Real-app recording (local `dsh web` + a real model round + a fresh browser context and scratch state): the model wrote a three-step plan with the first step in progress, and after the turn ended the row changed from `ongoing`/"In progress" to `warning`/"Not finished" with the header count following. The interface is in English, so the wording shown is English. The GIF is recorded and checked but not attached yet (upstream does not currently accept external PRs).

Branch: https://github.com/joei4cm/deepseek-harness/tree/fix/todo-panel-idle-unfinished

If you would rather submit this yourself, or you prefer the projection-layer direction from #11956, please let us know — our implementation can serve as the UI-layer counterpart.
