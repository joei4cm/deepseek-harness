<!-- Status: claim and bilingual reply published on 2026-12-04. Target: Discussion #14814. -->

# 认领草稿（未发布）

我们接手。

# 中文回复草稿（未发布）

感谢报告，根因定位准确：pi-ai 的 `openai-responses-shared.js` 把 `response.completed` 与 `response.incomplete` 合并到同一个分支，调用 `finalizeResponse(event.response)` 时丢掉了事件类型；`finalizeResponse` 只读取 `response.status`，字段缺失时 `mapStopReason(undefined, incompleteReason)` 直接返回 `stop`，于是 `max_output_tokens` 等截断原因被忽略。

我们在 fork 分支 `fix/responses-incomplete-missing-status`（基于 upstream `master` `841f76d3c5`）落地了修复：

- 在仓库已跟踪的 pi-ai 补丁中，`response.incomplete` 分支在调用 `finalizeResponse` 前为缺失的 `response.status` 补上 `"incomplete"`；
- 显式提供的 `status` 保持不变（`event.response?.status ?? "incomplete"`），`response.completed` 分支完全不变；
- 补齐后，`max_output_tokens` 经既有 `mapStopReason` 映射为 `length`（dsh 的 `max-tokens`），其他原因映射为 `error`，部分文本仍保留。

**验证**：

- 回归证明：还原补丁后，新增的两项 incomplete 用例按预期失败（都得到 `stop`），completed 用例仍通过；恢复补丁后 3/3 通过。
- `packages/llm/llm-pi-ai`：26 个文件、537 项测试全部通过。
- `pnpm run build` 10/10 门禁通过。
- 补丁自检：`pnpm install` 成功应用更新后的补丁，解析后的 `dist/api/openai-responses-shared.js` 包含状态回退逻辑。

分支：https://github.com/joei4cm/deepseek-harness/tree/fix/responses-incomplete-missing-status

# English reply draft (unpublished)

Thank you for the report — the root cause is exactly right: pi-ai's `openai-responses-shared.js` merges `response.completed` and `response.incomplete` into one branch and calls `finalizeResponse(event.response)` without the event type; `finalizeResponse` reads only `response.status`, so a missing status makes `mapStopReason(undefined, incompleteReason)` return `stop` immediately, ignoring reasons such as `max_output_tokens`.

We landed the fix on fork branch `fix/responses-incomplete-missing-status` (based on upstream `master` `841f76d3c5`):

- in the repository's tracked pi-ai patch, the `response.incomplete` branch now defaults a missing `response.status` to `"incomplete"` before calling `finalizeResponse`;
- an explicitly provided status is preserved (`event.response?.status ?? "incomplete"`), and the `response.completed` branch is unchanged;
- with the status restored, the existing `mapStopReason` maps `max_output_tokens` to `length` (`max-tokens` in dsh) and other reasons to `error`, while keeping the partial text.

**Verification**:

- Regression proof: with the patch reverted, both new incomplete cases fail as expected (both finish as `stop`) while the completed case still passes; all 3 pass with the fix restored.
- `packages/llm/llm-pi-ai`: 26 files, 537 tests, all pass.
- `pnpm run build` passes 10/10 gates.
- Patch self-check: `pnpm install` applies the updated patch cleanly, and the resolved `dist/api/openai-responses-shared.js` contains the status fallback.

Branch: https://github.com/joei4cm/deepseek-harness/tree/fix/responses-incomplete-missing-status
