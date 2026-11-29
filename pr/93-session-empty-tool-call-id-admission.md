## Motivation

上游 Discussion #14529 报告：provider 返回空 `id`/`name` 的 tool call 时，Session 写入端原样落盘，而 released-format 读取端以 `tool call id requires a nonempty string` 拒绝；由于该记录不是物理撕裂尾，torn-tail 修复不触发，整份会话日志永久不可读。本 PR 在写入端补齐与读取端对齐的准入规则：tool-call 身份为空时拒绝该事件，回合以已记录的 error 收尾，此前全部事件保持可读。

Refs #14529

## Changes

**Interface changes**:

None。

**Behavior changes**:

- `Session` 事件准入（`validateSessionEventData`）新增两条规则：`assistant/message` 内容中任一 `tool-call` 块的 `id` 必须是非空串；`tool/call` 事件的 `callId` 必须是非空串。任一不满足即拒绝该 append/batch，日志与表面状态不变。
- agent-loop 中，provider 给出空 `id` 的 tool call 时：不再提交 `assistant/message`，也不再派发 `tool/call`/`tool/result`；该回合以 `turn/end` `{ kind: 'error', error: { code: 'UNKNOWN' } }` 记录，错误文本包含 `assistant tool call requires a nonempty id`，此前事件全部可读。
- 种子/导入路径（fork seed、持久化恢复、query 快照）同样经过该准入，因此同样形状的已存储事件在导入时即被拒绝，而不是留到 released-format reader 才整份拒绝。
- 不改变 `reasoning` 名称非空规则：读取端不要求 `name` 非空（只要求与 `tool/call` 一致），写入端因此也不新增该规则，避免拒绝读取端仍能读回的日志。
- 不改变任何事件格式、事件类型、Session 事件数据形状或 reader 行为。

**Module responsibilities and dependencies**:

| 包 | 职责 | 本 PR 的变化 |
|---|---|---|
| `dsh-session` | Session 事件日志与 append 准入 | 改动：准入新增 tool-call 身份非空规则 |
| `dsh-agent-loop` | 模型流到 assistant 消息与工具派发的回路 | 不变，被依赖（其 append 现在被该规则拒绝） |
| `dsh-session-format-v3-to-v4` | released-format 读取端 | 不变，被依赖（本 PR 的规则与其对齐） |

依赖边：

- 无新增、无删除
- 反向边：无

## Testing

**Test design**:

| 场景 | 改动前 | 改动后 | 覆盖测试 |
|---|---|---|---|
| 追加含空 `id` tool-call 块的 `assistant/message` | 追加成功，日志留下读取端会拒绝的事件 | 追加被拒，日志不变 | `refuses an assistant tool call with an empty id, matching the released reader` |
| 追加空 `callId` 的 `tool/call` | 追加成功，日志留下读取端会拒绝的事件 | 追加被拒，日志不变 | `refuses a tool dispatch whose callId is empty, matching the released reader` |
| 导入含空 `id` tool-call 块的历史 | 导入成功（直到 reader 整份拒绝） | 导入即被拒 | seed/load 表驱动用例 `assistant tool call id` |
| provider 流出空 `id` tool call 的完整回合 | 提交畸形 `assistant/message` 并派发，日志不可读 | 回合以 error 收尾，无 `assistant/message`、无 `tool/call` | `ends the turn as an error without committing the assistant message or its dispatch` |

**Test entries**（本地运行，分支 `fix/session-empty-tool-call-id-admission`，基于 upstream `master` `841f76d3c5`；无 CI 证据——上游不接受外部 PR，分支在 fork）：

- `NODE_OPTIONS='--max-old-space-size=4096' pnpm exec vitest run packages/core/session/tests packages/core/agent-loop/tests packages/session-query/session-query/tests packages/session/session-persistence/tests --maxWorkers=2`：59 个测试文件、1358 个测试全部通过。
- 负向对照（assistant 规则）：将 `src/surface.ts` 恢复为改动前版本后运行 `pnpm exec vitest run packages/core/session/tests/session.spec.ts -t 'assistant tool call' --maxWorkers=2`，新用例如期失败；随后恢复修复。
- 负向对照（端到端）：同一临时还原下运行 `pnpm exec vitest run packages/core/agent-loop/tests/contract-regressions.spec.ts -t 'empty id' --maxWorkers=2`，端到端用例如期失败（畸形 `assistant/message` 被提交）；随后恢复修复。
- `pnpm exec oxlint packages/core/session/src/surface.ts packages/core/session/tests/session.spec.ts packages/core/agent-loop/tests/contract-regressions.spec.ts` 与 `git diff --check` 通过。
- `pnpm run typecheck`：5 项门禁全部通过。首次推送时该门禁发现测试缺少 `assistant/message` 必需的 `stream` 字段，已补上后复跑通过。
- 快照冒烟：`pnpm run test:snapshot snapshots/session/headless.snapshot.ts -t 'cordis-inspect-jsdoc' --maxWorkers=2`：1 个用例通过、255 个按名称过滤跳过。763 个快照 jsonl 中不存在 `"type":"tool-call","id":""` 形状的记录。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 从 #14529 的 P0–P3 建议中只选取写入端准入一项，并完成开放 PR、讨论与 fork 分支查重 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选择在 Session 准入层对齐读取端规则，而非改适配器或加读取端恢复路径 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 新增单事件、种子导入与端到端三层用例，并以改动前源码做两处负向对照 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成准入规则、JSDoc、三类测试与快照冒烟 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
