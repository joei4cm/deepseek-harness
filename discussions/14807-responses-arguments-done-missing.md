<!-- Status: claim and bilingual reply published on 2026-12-04. Target: Discussion #14807. -->

# 认领草稿（未发布）

我们接手。

# 中文回复草稿（未发布）

感谢报告，根因定位准确：`@earendil-works/pi-ai` 的 `openai-responses-shared.js` 在处理 `response.function_call_arguments.done` 时，无条件把 `event.arguments` 传给 `String.prototype.startsWith`；当该事件省略 `arguments` 字段时，`undefined.startsWith(...)` 直接抛出 `TypeError`，回合被中止。

我们按报告建议的方向落地了修复（fork 分支 `fix/responses-arguments-done-missing`，基于 upstream `master` `841f76d3c5`）：

- 在仓库已跟踪的 pi-ai 依赖补丁 `patches/@earendil-works__pi-ai@1.3.0.patch` 中，为 `response.function_call_arguments.done` 分支增加 `if (typeof event.arguments !== "string") continue;` 守卫；
- 当 `arguments` 缺失时，跳过对 `slot.block.partialJson` 的覆盖，保留此前 `response.function_call_arguments.delta` 累积的流式参数；后续 `response.output_item.done` 的既有回退逻辑（`item.arguments || slot.block.partialJson`）会用这些参数完成解析；
- `arguments` 为字符串时的行为完全不变，包括增量 `toolcall_delta` 的推送逻辑。

**验证**：

- 回归证明：把补丁换回修改前的实现后，新增用例按预期失败，错误信息与报告一致（`Cannot read properties of undefined (reading 'startsWith')`）；应用补丁后通过。
- `packages/llm/llm-pi-ai`：25 个文件、535 项测试全部通过。
- `pnpm run build` 10/10 门禁通过。
- 补丁自检：`pnpm install` 成功应用更新后的补丁，解析后的 `dist/api/openai-responses-shared.js` 包含新增守卫。

分支：https://github.com/joei4cm/deepseek-harness/tree/fix/responses-arguments-done-missing

关于 pi-ai 上游报送的问题：仓库当前通过版本固定补丁管理 `@earendil-works/pi-ai`，修复先落在补丁层；如需同步给 pi-ai 上游，我们可以另行整理最小复现。

# English reply draft (unpublished)

Thank you for the report — the root cause is exactly right: `openai-responses-shared.js` in `@earendil-works/pi-ai` unconditionally passes `event.arguments` to `String.prototype.startsWith` when handling `response.function_call_arguments.done`; when the event omits the `arguments` field, `undefined.startsWith(...)` throws a `TypeError` and aborts the turn.

We landed the fix in the direction the report suggests on fork branch `fix/responses-arguments-done-missing` (based on upstream `master` `841f76d3c5`):

- the repository's tracked pi-ai patch `patches/@earendil-works__pi-ai@1.3.0.patch` now guards the `response.function_call_arguments.done` branch with `if (typeof event.arguments !== "string") continue;`;
- when `arguments` is absent, the handler skips overwriting `slot.block.partialJson`, preserving the streamed arguments accumulated by `response.function_call_arguments.delta`; the existing fallback in `response.output_item.done` (`item.arguments || slot.block.partialJson`) then parses those arguments;
- behavior is unchanged when `arguments` is a string, including the incremental `toolcall_delta` push logic.

**Verification**:

- Regression proof: with the patch reverted to its pre-change implementation, the new case fails as expected with the same error as the report (`Cannot read properties of undefined (reading 'startsWith')`); it passes once the patch is applied.
- `packages/llm/llm-pi-ai`: 25 files, 535 tests, all pass.
- `pnpm run build` passes 10/10 gates.
- Patch self-check: `pnpm install` applies the updated patch cleanly, and the resolved `dist/api/openai-responses-shared.js` contains the new guard.

Branch: https://github.com/joei4cm/deepseek-harness/tree/fix/responses-arguments-done-missing

On reporting pi-ai upstream: this repository manages `@earendil-works/pi-ai` through a pinned patch, so the fix lands in the patch layer first; we can prepare a minimal upstream reproduction separately if needed.
