## Motivation

上游 Discussion #14664 指出：客户端只用本地 `running` 位预测提交回显的位置，而该位可能落后于 Host；Host 在轮次运行时把提示词排入 `next-turn`，客户端却把回显留在 Chat，QueueDock 随即按这条 Chat 回显隐藏 Host 自己的队列行，于是排队提示词在整个等待期间不出现在队列条里，无法编辑、删除或插话。

Refs #14664

## Changes

**Interface changes**:

- None。`PendingSubmissionPlacement` 的取值不变（`transcript`、`queued`、`steering`），Wire 类型与导出不变；改变的只是 `placement` 的推导依据与推导时机。

**Behavior changes**:

- 客户端现在从持久日志的轮次边界（`turn/start`、`turn/end`）读出轮次状态，并把它与 `running` 位一起用于推导回显位置。`running` 位落后时，持久轮次状态给出正确结果。
- 持久 `agent/inbox/spliced` 插入证明提示词排在活跃轮次之后、或排在另一个排队提示词之后时，客户端把仍标记为 `transcript` 的回显移到队列；之后由 `inbox` 投影按既有帧延迟规则完成交接，队列条渲染 Host 自己的行。
- 空闲会话的首条提示词仍留在 Chat，直到它自己的轮次领取它；`next-turn` 的首个位置不会被误判为等待。
- 替换窗口从轮次内部开始时（历史被 `paginate` 截断），客户端仍能读出轮次状态；继承自父会话的 fork seed 不参与该判断。

**Module responsibilities and dependencies**:

- None。本 PR 只在既有 `dsh-api-session-controller` 客户端内改变回显位置的推导，没有新增或删除包，没有新增或删除工作区运行时依赖，也没有在包之间移动职责。

**Existing test behavior**:

- 既有断言未变：回显仍在 Host 接收后公开，位置仍由运行状态与投递模式推导，`running` 为真时 queue 提示词仍落在 `queued`、steer 提示词仍落在 `steering`，回显退休与附件结算规则不变。

**范围边界**:

- 本 PR 只改客户端的位置判定。QueueDock 的过滤规则未变：回显位置一旦正确，Host 的队列行照常渲染；报告者建议的「总是渲染队列行」写法未采纳，因为它会让空闲会话的首条提示词在 Chat 与队列条中短暂重复。
- 本 PR 不改动 Host 侧的入队与领取语义，也不新增投影或 Wire 字段。
- 演示 GIF 已附（见下）。实际页面的设计或产品评审与 CI 仍未完成，因此不能把本变更标为 ready。

**Demonstration GIF**:

![轮次运行期间发送的提示词出现在队列条中，并可编辑](/home/michael/codes/deepseek-harness/.playwright-mcp/queue-dock-14664/demo.gif)

- 演示的提交：`7a8b9a3d62`（分支 `fix/queue-dock-transcript-placement`，fork `joei4cm/deepseek-harness`）。
- 提供画面的树与来源：该提交自身的构建产物（`pnpm run build`），由本机 `pnpm dsh --profile web` 启动，Host 与 Web 客户端都来自这一棵树。
- 模式标志与浏览器状态例外：`web` profile 叠加仓库自带的 `apps/web/tests/pin-browse-picker.overlay.yml`；使用一次性的 `DSH_HOME` 与 `DSH_AGENTS_HOME`；凭据通过应用正常的凭据路径读取操作者自己的凭据文件；首次进入的预览提示被关闭；浏览器为无头 Chromium 的全新上下文。
- 真实模型轮次：是。轮次由 `DeepSeek-V4.1-Flash` 用真实凭据完成，包含真实的工具调用。
- 编码：源视频 14.32 秒，截取 3.0–14.3 秒，1 倍速，末尾定格 2 秒，10 fps，1200 像素宽，128 色；产物 2.1 MB。
- 这段录制证明什么：轮次运行期间发送的提示词出现在输入框上方的队列条中，可以打开行内编辑器编辑、取消编辑，并在整段等待期间保持可见。
- 这段录制不证明什么：本次录制中客户端及时收到了运行状态，因此没有复现 #14664 报告的「客户端以为空闲」竞态；该竞态由客户端定向测试覆盖，录制只展示修复后的可见结果。

## Testing

**Test design**:

| 场景 | 改动前 | 改动后 | 覆盖测试 |
|---|---|---|---|
| 持久轮次状态开启时提交 | 回显留在 Chat | 回显进入队列 | `predicts the queue while the durable turn state is open` |
| 客户端以为空闲、Host 证明提示词在等待 | 回显留在 Chat，Host 的队列行被隐藏 | 回显移入队列并由投影接管 | `moves a stale-idle echo into the queue when the host proves the prompt waits` |
| Inbox 投影先于持久事件到达 | 回显留在 Chat | 持久插入到达后回显移入队列并交接 | `hands off a stale-idle echo when the newer inbox projection arrives first` |
| follow 历史开启轮次 | 只看运行状态，可能留在 Chat | 从历史读出轮次状态，回显进入队列 | `predicts the queue from a follow history that opens a turn` |
| follow 历史从轮次内部开始 | 读不出轮次状态 | 仍能读出轮次状态 | `predicts the queue from a follow history that starts inside a turn` |
| 继承的 fork seed | 父会话的轮次可能被当作当前轮次 | 只有 seed 之后的自有事件决定轮次状态 | `reads the turn state from the session's own events, not from an inherited seed` |
| 空闲会话首条提示词 | 留在 Chat | 留在 Chat，直到自己的轮次领取它 | `keeps an idle echo in Chat until its first turn claims it` |
| follow 窗口重放 | — | 等待中的回显位置不因重放改变 | `keeps a waiting echo in Chat across a follow-window replay` |

**Test entries**（本地运行，分支 `fix/queue-dock-transcript-placement`，基于 upstream `master` `841f76d3c5`；无 CI 证据——上游不接受外部 PR，分支在 fork）：

- `NODE_OPTIONS='--max-old-space-size=4096' pnpm exec vitest run packages/api/session-controller/tests/session-pending-submissions.client.spec.ts --maxWorkers=2`：1 个测试文件、47 个测试全部通过。
- `NODE_OPTIONS='--max-old-space-size=4096' pnpm exec vitest run packages/api/session-controller --maxWorkers=2`：52 个测试文件、1179 个测试全部通过。
- `NODE_OPTIONS='--max-old-space-size=4096' pnpm run test:gui`：854 个测试文件全部通过；15144 个测试通过、2 个跳过。
- `NODE_OPTIONS='--max-old-space-size=4096' pnpm exec tsc --noEmit -p packages/api/session-controller/tsconfig.client.json`：客户端定向类型检查通过。
- `pnpm run test:docs`：21 项文档门禁通过；`pnpm run doc-sync`：43 项文档门禁通过。
- `pnpm run lint` 与 `git diff --check` 通过；推送时的 pre-push 增量 `pnpm run typecheck` 通过。
- 覆盖率未作为证据：`packages/api/session-controller/src/client/sessions/session.ts` 在仓库的 Vitest 配置中被列为覆盖率豁免文件，定向覆盖率运行报告为 0/0，不能据此声称覆盖率达标。
- 真实应用录制（演示 GIF 见「Changes」）：从提交 `7a8b9a3d62` 的构建启动 `web` 服务，用操作者自己的凭据跑通一次真实模型轮次；轮次运行期间发送的提示词出现在队列条中，可打开行内编辑器编辑、取消编辑，并在整段等待期间保持可见。

<details><summary>Proof</summary>

本地 Vitest 汇总分别为 `Test Files  1 passed (1), Tests  47 passed (47)`、`Test Files  52 passed (52), Tests  1179 passed (1179)` 与 `Test Files  854 passed (854), Tests  15144 passed | 2 skipped (15146)`；文档门禁为 `21 passed, 0 failed`。全仓 lint 与 whitespace 检查退出码均为 0。

GIF 编码器汇总：`{"bytes": 2121124, "durationSeconds": 13.3, "encodedFrames": 133, "startSeconds": 3.0, "endSeconds": 14.3, "speed": 1.0, "finalHoldSeconds": 2.0, "fps": 10, "width": 1200, "height": 750}`，源视频时长 14.32 秒。

</details>

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 确认报告者给出的根因，并把问题收敛到客户端的位置预测与队列行的可见性之争 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选定以持久轮次状态与持久插入作为位置依据，不改 QueueDock 的过滤规则 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 选定预测、Host 证明、投影先到、截断历史、fork seed 与空闲首条六类场景 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成客户端逻辑、回归测试与双语文档，无 Host 侧改动 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
