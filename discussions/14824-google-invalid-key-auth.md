<!-- Status: claim and bilingual reply published on 2026-12-04. Target: Discussion #14824. -->

# 认领草稿（未发布）

我们接手。

# 中文回复草稿（未发布）

感谢报告，根因定位准确：Google 会用 HTTP 400 和 `API_KEY_INVALID` 表示无效 API key，而 `classifyPiAiError()` 此前只把 401/403 映射为 `AUTH`，含 400 的错误随后进入通用 `INVALID_REQUEST` 分支。

fork 分支 `fix/pi-ai-google-invalid-key-auth`（基于 upstream `master` `841f76d3c5`）已在通用 400 规则之前增加一个窄判断：有效状态为 HTTP 400，且错误文本包含 JSON reason 字段 `"reason":"API_KEY_INVALID"` 时，分类为 `AUTH`。判断同时要求 400 状态，避免把网关 5xx 响应体中转述的该标记误判为认证失败；普通 400 请求错误仍为 `INVALID_REQUEST`。`AUTH` 和 `INVALID_REQUEST` 都不重试，因此重试次数不变。

**验证**：

- 反向验证：临时恢复 upstream `stream.ts` 后，3 项新增回归按预期失败，均得到 `INVALID_REQUEST` 而非 `AUTH`；控制用例仍通过。
- `convert.spec.ts` 与 `adapter.spec.ts`：161/161 通过，其中 adapter 用例通过真实 pi-ai Google 协议适配器访问 mock server。
- `packages/llm/llm-pi-ai`：25 个文件、541 项测试全部通过。
- `pnpm run test:docs`：21/21 通过；双语 README 配对记录已更新。
- 资源约束通知前已启动的完整构建完成，10/10 门禁通过；此后未再启动全量构建。

完整测试矩阵、覆盖率与平台验证交由 CI；本地未调用真实 Google API。

分支：https://github.com/joei4cm/deepseek-harness/tree/fix/pi-ai-google-invalid-key-auth

# English reply draft (unpublished)

Thank you for the report — the root cause is exactly right: Google represents an invalid API key with HTTP 400 and `API_KEY_INVALID`, while `classifyPiAiError()` previously mapped only 401/403 to `AUTH`, so a 400 fell through to the generic `INVALID_REQUEST` branch.

Fork branch `fix/pi-ai-google-invalid-key-auth` (based on upstream `master` `841f76d3c5`) adds one narrow check before the generic 400 rule: an effective HTTP 400 whose error text contains the JSON reason field `"reason":"API_KEY_INVALID"` is classified as `AUTH`. Requiring the 400 status prevents a gateway 5xx that merely quotes the marker from being misclassified; ordinary 400 request errors remain `INVALID_REQUEST`. Both `AUTH` and `INVALID_REQUEST` are non-retryable, so the retry count is unchanged.

**Verification**:

- Negative control: restoring upstream `stream.ts` makes the three new regressions fail as expected with `INVALID_REQUEST` instead of `AUTH`; the control cases still pass.
- `convert.spec.ts` and `adapter.spec.ts`: 161/161 pass. The adapter case drives the real pi-ai Google protocol adapter against a mock server.
- `packages/llm/llm-pi-ai`: all 541 tests across 25 files pass.
- `pnpm run test:docs`: 21/21 pass; the bilingual README pairing record is updated.
- The full build started before the resource-constraint notice completed with 10/10 gates passing; no further full build was started.

CI owns the complete test matrix, coverage, and platform verification. No real Google API call was made locally.

Branch: https://github.com/joei4cm/deepseek-harness/tree/fix/pi-ai-google-invalid-key-auth
