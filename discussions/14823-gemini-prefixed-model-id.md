<!-- Status: draft, not published. Target: Discussion #14823. Check for new comments before any authorized publication. -->

# 认领草稿（未发布）

我们接手。

# 中文回复草稿（未发布）

感谢报告，根因定位准确：`getGeminiMajorVersion` 的正则以 `^gemini` 锚定在 id 开头，因此 `google/gemini-2.5-flash` 匹配不到任何版本，`supportsMultimodalFunctionResponse` 便落到 `return true` 的默认分支——也就是 Gemini 3 的行为。我们按报告建议的方向落地了修复。

**改动**（`patches/@earendil-works__pi-ai@1.3.0.patch`，`dist/api/google-shared.js` 新增一个 hunk）：判断 Gemini 版本之前先取模型 id 最后一个 `/` 之后的部分再匹配 `gemini(-live)?-(\d+)`，也就是报告里建议的 `modelId.split("/").pop()`。因此：

- `google/gemini-2.5-flash` 恢复 Gemini 2.x 行为——图片工具结果独立成一个 user 轮次（`Tool result image:` + `inlineData`），不保留显式工具调用 id，不启用严格工具采样；
- `google/gemini-3.0-flash` 保持 Gemini 3.x 行为——启用严格工具采样并保留显式工具调用 id；
- 不带前缀的 `gemini-2.5-*` / `gemini-3.*` 行为不变，因为原有的正则与分支没有改动。

补丁走仓库既有的 pi-ai 版本固定补丁流程，`pnpm-lock.yaml` 只更新该补丁的 hash，依赖版本与 workspace 清单都不变。

**验证**：
- 回归证明：补丁应用前，新增用例按预期失败——图片被写进 `functionResponse.parts`，而预期是独立的 user 轮次；应用补丁后通过。
- `llm-pi-ai` 包 25 个文件、535 项全部通过；新增用例同时断言 2.x 与 3.x 两个带前缀 id 的 `requiresToolCallId` 与严格工具采样取值。
- `pnpm run build` 10/10 门禁通过；`pnpm run test:docs` 21/21 门禁通过，README 双语已同步。
- 补丁自检：把补丁应用到上游原始 `dist/api/google-shared.js`（`git apply --check` 通过），产物与 pnpm 安装的文件逐字节一致。
- 边界：本改动只在模型请求序列化层，无 GUI 变化故无 GIF；报告者的 Windows 11 + `dsh web` 环境未在本机复现，验证在仓库内的请求序列化层完成。上游 CI 与评审尚未完成。

分支：https://github.com/joei4cm/deepseek-harness/tree/fix/gemini-prefixed-model-id

# English reply draft (unpublished)

Thank you for the report — the root cause is exactly right: the `^gemini` anchor makes `getGeminiMajorVersion` match nothing for `google/gemini-2.5-flash`, so `supportsMultimodalFunctionResponse` falls through to `return true`, the Gemini 3 branch. We landed the fix in the direction the report suggests.

**Change** (`patches/@earendil-works__pi-ai@1.3.0.patch`, one new hunk in `dist/api/google-shared.js`): before deciding the Gemini version, the helper now reads the part of the model id after the last `/` and matches `gemini(-live)?-(\d+)` against it — the `modelId.split("/").pop()` the report proposed. So:

- `google/gemini-2.5-flash` keeps the Gemini 2.x behavior — an image tool result becomes its own user turn (`Tool result image:` plus `inlineData`), with no explicit tool-call id and no strict tool sampling;
- `google/gemini-3.0-flash` keeps the Gemini 3.x behavior — strict tool sampling and an explicit tool-call id;
- unprefixed `gemini-2.5-*` and `gemini-3.*` are unchanged, because the original pattern and its branches were not touched.

The change goes through the repository's existing pinned-patch flow for pi-ai; `pnpm-lock.yaml` only carries the new patch hash, and no dependency version or workspace manifest changes.

**Verification**:
- Regression proof: before the patch is applied, the new case fails as expected — the image is written into `functionResponse.parts` instead of a separate user turn; it passes once the patch is applied.
- The `llm-pi-ai` package passes 25 files and 535 tests; the new case also asserts `requiresToolCallId` and strict tool sampling for both a prefixed 2.x and a prefixed 3.x id.
- `pnpm run build` passes 10/10 gates; `pnpm run test:docs` passes 21/21, with the README pair re-recorded.
- Patch self-check: applying the patch to the pristine upstream `dist/api/google-shared.js` passes `git apply --check` and reproduces the installed file byte for byte.
- Boundary: the change sits in the request-serialization layer, so there is no GUI change and no GIF; the reporter's Windows 11 + `dsh web` setup was not reproduced here, and the verification covers the repository's request-serialization layer. Upstream CI and review are still pending.

Branch: https://github.com/joei4cm/deepseek-harness/tree/fix/gemini-prefixed-model-id
