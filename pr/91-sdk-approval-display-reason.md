## Motivation

上游 Discussion #14517 报告 SDK 的 `approval/request` 只转发 `sessionId`、`toolName`、`callId` 和审计用 `reason`，导致 SDK 客户端看不到审批链路已有的本地化展示文案 `displayReason`。本 PR 只处理报告中的这一项：把已有的展示字段送到 SDK 客户端，同时保持审计原因不变。

Refs #14517

## Changes

**Interface changes**:

- `ApprovalRequestParams` 新增可选字段 `displayReason`，形状与进程内 approval 请求一致：`{ en: string, [locale: string]: string }`。
- 协议与服务端 README 双语文档同步说明该字段。

**Behavior changes**:

- 当 approval 请求带有 `displayReason` 时，`approval/request` 服务端到客户端请求会原样转发该字段；未携带时请求参数保持不变。
- `displayReason` 只用于客户端展示，不进入 `approval/asked` 审计事件，也不替换或改写审计用 `reason`。
- 该改动是纯字段转发，不改变审批结果、审计语义、`never` policy 或 fail-closed 行为。

**Module responsibilities and dependencies**:

| 包 | 职责 | 本 PR 的变化 |
|---|---|---|
| `dsh-sdk-protocol` | SDK JSON-RPC 线协议类型 | 改动：`ApprovalRequestParams` 增加可选 `displayReason` |
| `dsh-sdk-jsonrpc-server` | 将内部 approval 请求投影到 SDK 客户端 | 改动：转发 `displayReason`，保持其余参数与结果校验不变 |
| `dsh-user-approval` | approval 请求、应答与审计 | 不变，被依赖（`displayReason` 已由该 seam 提供） |

依赖边：

- 无新增、无删除
- 反向边：无

## Testing

**Test design**:

| 场景 | 改动前 | 改动后 | 覆盖测试 |
|---|---|---|---|
| approval 请求带 `displayReason` | SDK `approval/request` 参数缺少该字段 | 参数包含同一份本地化展示文案 | `forwards localized display text without adding it to the audit reason` |
| approval 请求不带 `displayReason` | 参数不含该字段 | 参数仍不含该字段，既有参数与结果校验不变 | 既有 `applies and audits %s`、`delegates when approvalRequests is %s`、`fails closed ...` 等用例 |
| 审计记录 | `approval/asked` 记录审计 `reason` | `reason` 不变，且不新增 `displayReason` | 新增用例断言 `approval/asked` 数据不含 `displayReason` |

**Test entries**（本地运行，分支 `fix/sdk-approval-display-reason` `163d3949a7`，基于 upstream `master` `841f76d3c5`；无 CI 证据——上游不接受外部 PR，分支在 fork）：

- `NODE_OPTIONS='--max-old-space-size=4096' pnpm exec vitest run packages/sdk/protocol/tests/transport.spec.ts packages/sdk/server/tests/approval.spec.ts packages/sdk/client/tests/sdk-client.spec.ts --maxWorkers=2`：3 个测试文件、112 个测试全部通过。
- `pnpm exec vitest run packages/sdk/client/tests -t 'server-to-client SDK requests' --maxWorkers=2`：1 个测试通过，5 个文件按名称过滤跳过。
- `pnpm exec vitest run packages/sdk/server/tests/approval.spec.ts`：37 个测试全部通过。
- `pnpm exec oxlint packages/sdk/protocol/src/types.ts packages/sdk/server/src/server.ts packages/sdk/server/tests/approval.spec.ts` 与 `git diff --check` 通过。
- `pnpm run verify-translation-pairing packages/sdk/protocol/README.md packages/sdk/server/README.md` 通过；`pnpm run verify-md-links`、`pnpm run verify-doc-budgets`、`pnpm run verify-upgrade-guides` 通过。
- `pnpm run doc-sync` 43/43 通过；首次运行时本地未跟踪构建目录 `packages/core/tool-executor-native`、`packages/core/tool-executor-ptc`、`packages/document/tool-office` 触发 `verify-tool-catalog` 既有环境问题，临时移出后复验并已恢复。
- 推送钩子执行 `pnpm run typecheck`：5 项全部通过。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 从 #14517 四项报告中只选取 SDK approval `displayReason` 缺失项，并完成开放 PR、讨论与 fork 分支查重 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选择只扩展 SDK 协议与服务端投影，不改 approval 审计或其他安全边界 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 新增线协议参数断言，并验证审计事件不包含展示字段 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成类型、服务端转发、测试、双语 README 与配对记录更新 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
