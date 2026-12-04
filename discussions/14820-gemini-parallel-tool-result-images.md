<!-- Status: claim and bilingual reply unpublished. Target: Discussion #14820. -->

# 认领草稿（未发布）

我们接手。

# 中文回复草稿（未发布）

感谢报告，根因定位准确：pi-ai 为 Gemini 3 之前的模型把含图片的工具结果拆成独立 user 消息，并在遍历每个工具结果时立即插入图片消息。这会打断相邻 `functionResponse` 的合并，使同一次模型工具调用产生多个 user turn；严格的 Gemini 端点会拒绝该顺序。

fork 分支 `fix/gemini-parallel-tool-result-images`（基于 upstream `master` `841f76d3c5`）已修复此顺序：暂存 Gemini 3 之前模型的工具结果图片消息，先把连续工具结果合并到一个 user turn，再追加图片消息。Gemini 3+ 的多模态 function response 和其他协议路径不变。

**验证**：

- 反向验证：移除新增 pi-ai 补丁并重装后，回归按预期因多出一个 user turn 而失败；恢复补丁后通过。
- `packages/llm/llm-pi-ai/tests/gemini-protocol.spec.ts`：3/3 通过，回归用例经过真实 Google 协议适配器向 mock server 发出请求。
- `packages/llm/llm-pi-ai`：25 个文件、535 项全部通过。
- `pnpm run test:docs`：21/21 通过；双语 README 配对 sidecar 已更新。
- 增量 typecheck：5/5 门禁通过；完整测试矩阵与覆盖率由 CI 承担。本地没有调用真实 Google API。

分支：https://github.com/joei4cm/deepseek-harness/tree/fix/gemini-parallel-tool-result-images

# English reply draft (unpublished)

Thank you for the report — the root cause is exactly right: for Gemini models before version 3, pi-ai emits an image-bearing tool result as a separate user message immediately while iterating over tool results. That image message interrupts the merging of adjacent `functionResponse` parts, so parallel calls from one model turn become multiple user turns; strict Gemini endpoints reject that ordering.

Fork branch `fix/gemini-parallel-tool-result-images` (based on upstream `master` `841f76d3c5`) fixes the order by deferring image-bearing tool-result messages for pre-Gemini-3 models: consecutive tool responses are first merged into one user turn, followed by the image messages. Gemini 3+ multimodal function responses and other protocol paths are unchanged.

**Verification**:

- Negative control: removing the new pi-ai patch and reinstalling makes the regression fail as expected because the request contains an extra user turn; it passes with the patch restored.
- `packages/llm/llm-pi-ai/tests/gemini-protocol.spec.ts`: all 3 tests pass. The regression sends the request through the real Google protocol adapter to a mock server.
- `packages/llm/llm-pi-ai`: all 535 tests across 25 files pass.
- `pnpm run test:docs`: 21/21 pass; the bilingual README pairing sidecar is updated.
- Incremental typecheck: all 5 checks passed. CI owns the complete test matrix and coverage. No real Google API request was made locally.

Branch: https://github.com/joei4cm/deepseek-harness/tree/fix/gemini-parallel-tool-result-images
