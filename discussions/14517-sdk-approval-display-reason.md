# #14517 — SDK approval request 缺少 displayReason（已发布接管声明）

Status: takeover claim published after explicit per-discussion authorization for the SDK approval displayReason item only.

Scope: this reply covers only the SDK approval `displayReason` projection item. The hook peer/activation issue, MCP read-only/approval coverage, and file-write symlink race are not addressed here.

## English

We took the SDK approval `displayReason` item of this report and landed the fix on branch `fix/sdk-approval-display-reason` (based on upstream `master` `841f76d3c5`).

The internal approval request already carries `displayReason` for localized presentation, while `reason` remains the audit text. The SDK server-to-client `approval/request` projection was dropping that presentation field. The SDK protocol type now includes optional `displayReason`, and the server forwards the exact value when present. The approval audit events remain unchanged: `approval/asked` still records the audit `reason`, and `displayReason` is not persisted there.

Evidence: a new SDK server test sends an approval request with both `reason` and localized `displayReason`, verifies that the client receives both fields unchanged, and verifies that the audit event has the reason without `displayReason`. The focused SDK protocol/server/client tests pass (3 files, 112 tests), the client request-path test passes, documentation gates pass including `doc-sync` (43/43), lint passes, and the push hook typecheck passes. There is no CI on this branch because upstream accepts no external pull requests; the change is on our fork.

The other items in the report remain outside this change: hook plugin activation, MCP tool sandbox/approval coverage, and the filesystem resolve-to-write race.

## 中文

我们接手了本报告中的 SDK approval `displayReason` 项，并在分支 `fix/sdk-approval-display-reason`（基于 upstream `master` `841f76d3c5`）上落地。

内部 approval 请求本来就携带 `displayReason` 用于本地化展示，`reason` 仍是审计文本；但 SDK 的服务端到客户端 `approval/request` 投影把这个展示字段丢掉了。现在 SDK 协议类型加入可选 `displayReason`，服务端在请求存在该字段时原样转发。审批审计事件保持不变：`approval/asked` 仍记录审计 `reason`，不会持久化 `displayReason`。

证据：新增 SDK server 测试同时发送 `reason` 与本地化 `displayReason`，验证客户端收到两者且不变，并验证审计事件只含 `reason`、不含 `displayReason`。聚焦的 SDK protocol/server/client 测试通过（3 个文件、112 个测试），客户端请求路径测试通过，文档门禁通过（包括 `doc-sync` 43/43），lint 通过，推送钩子的 typecheck 通过。该分支没有 CI，因为上游不接受外部 PR；改动在我们的 fork 上。

报告中的其他项目不在本次处理范围：hook 插件激活、MCP 工具的 sandbox/approval 覆盖，以及文件系统 resolve-to-write 竞争。
