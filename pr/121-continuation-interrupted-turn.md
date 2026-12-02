## Motivation

会话因进程退出（重启、崩溃、被系统杀掉）而中断后，输入框仍显示禁用的「发送」，不出现「继续生成」：`conversationContinuation` 投影只认 `error` 类 `turn/end` 且错误码在手动白名单内，整类漏掉了 `reason.kind === 'interrupted'`。Refs #14751（Discussion）。

## Changes

**Interface changes**：无。

**Behavior changes**：`conversationContinuation` 投影把 `turn/end` 的 `interrupted` 原因视为可续失败：只要求存在已入档的人类输入（普通用户消息或空重试消息），不再要求最后一次 attempt 失败——中断可以发生在 assistant 消息落地、工具执行途中，此时 `failedAttempt` 已被清除。`error` 原因保持原判定（白名单错误码 + 失败 attempt）。投影 `stateVersion` 从 4 升到 5，已存的投影检查点按版本不匹配重新计算。用户可见结果：进程退出后重开的会话，输入框从禁用的「发送」变为「继续生成」。

**Module responsibilities and dependencies**：无。改动只落在 `dsh-api-session-controller` 的 `conversationContinuation` 投影定义与其测试，不新增或移除包间依赖，也不转移职责。

**GUI evidence**：未嵌入 GIF。本次改动是投影资格判定，用户可见结果由 keyless 录制回放的 Web 端到端 golden 覆盖：`snapshots/web/interrupted-turn/ui.expected.md` 现在显示 `Continue generating` 而不是禁用的 `Send message`；真实模型轮次下的录屏留待后续。

## Testing

**Test design**：

| 场景 | 修改前 | 修改后 | 覆盖 |
|---|---|---|---|
| `error` 原因 + 白名单错误码 + 失败 attempt | 显示「继续生成」 | 不变 | `packages/api/session-controller/tests/continuation.host.spec.ts` 既有用例 |
| `error` 原因 + 非白名单错误码，或最后一次 attempt 未失败 | 不显示 | 不变 | 同一文件既有用例 |
| `interrupted` + 已入档输入（最后一次 attempt 未失败） | 不显示「继续生成」 | 显示 | 同一文件新增的 `offers a manual new turn after an interrupted turn` |
| `interrupted` + assistant 消息已落地、工具执行中崩溃 | 不显示 | 显示 | 同一新增用例的 `crashDuringTool` 分支 |
| `interrupted` + 无已入档的人类输入 | 不显示 | 不变 | 同一文件新增的 `leaves an interrupted turn without admitted human input unchanged` |
| `completed` / `max-tokens` / `blocked` / `forked` / `aborted` 结束 | 不显示 | 不变（`interrupted` 已从该组移出） | 同一文件更新后的 `$kind turn unchanged` 用例 |
| Web 端到端（真实浏览器、真实宿主） | 输入框禁用「发送」 | 显示「Continue generating」 | `apps/web/tests/interrupted-turn.e2e.ts` + `snapshots/web/interrupted-turn/ui.expected.md` |

**Test entries**：

- 本地：`NODE_OPTIONS='--max-old-space-size=4096' pnpm vitest run packages/api/session-controller/tests/continuation.host.spec.ts --maxWorkers=2`：1 个文件、32 项通过。将 `continuation.ts` 恢复为修改前版本后，新增的 interrupted 用例按预期失败（投影为 `null`），两个检查点版本断言也按预期失败（`stateVersion` 仍为 4）。
- 本地：`NODE_OPTIONS='--max-old-space-size=4096' pnpm vitest run packages/api/session-controller --maxWorkers=2`：52 个文件、1172 项通过。
- 本地：`pnpm run build`：10/10 门禁通过（含 Web 客户端构建）。
- 本地：`NODE_OPTIONS='--max-old-space-size=4096' pnpm run typecheck`：5/5 通过；分支推送前 lefthook 再次执行 typecheck 通过。
- 本地：`pnpm vitest run --config vitest.web.config.ts apps/web/tests/interrupted-turn.e2e.ts --maxWorkers=1`：修改前 golden 失败（收到 `Continue generating`），`DSH_SNAPSHOT=refresh` 后 2 项通过，golden 只改一行。
- 本地：`pnpm run test:docs`：21/21 门禁通过；`pnpm run verify-translation-pairing`：1496 对一致。

真实模型轮次下的 GUI 录屏、上游 CI 与评审尚未完成。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 100% | AI 按报告定位到 `conversationContinuation` 投影只认 `error` 原因与白名单错误码，漏掉 `interrupted`。 |
| design 方案设计 | auto 模型自主 | 100% | AI 采用报告建议的口径：interrupted 只要求已入档输入，error 保持失败 attempt 要求，并把 `stateVersion` 升到 5。 |
| testing 验收测试 | auto 模型自主 | 100% | AI 选择 interrupted 有/无失败 attempt、无入档输入、非 error 结束四类用例，并刷新 Web 端到端 golden。 |
| implementation 技术实现 | auto 模型自主 | 100% | AI 完成投影、单测、golden、双语 Agent Note 与 fork 分支推送。 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理评审意见。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
