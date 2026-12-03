<!-- Status: claim and bilingual reply unpublished. Target: Discussion #14826. -->

# 认领草稿（未发布）

我们接手。

# 中文回复草稿（未发布）

感谢报告，根因定位准确：pi-ai 的 Anthropic Messages 请求转换会对 `block.thinking` 调用 `sanitizeSurrogates()`，但在同一个 thinking 块里保留原 `signature`。文本中的孤立 UTF-16 代理项被删除后，签名仍对应原文本，因此服务端会因签名不匹配拒绝后续请求。

我们在 fork 分支 `fix/anthropic-signed-thinking-surrogates`（基于 upstream `master` `841f76d3c5`）落地了修复：仅在已签名 thinking 块中原样保留 `block.thinking`，不再清理；未签名 thinking 转为文本或空签名 thinking 的路径继续使用 `sanitizeSurrogates()`。JSON 序列化会把孤立代理项安全转义，服务端解析后得到的 UTF-16 文本仍与签名覆盖内容相同。

**验证**：

- 回归证明：移除补丁新增 hunk 并重新安装后，用例按预期失败：请求体里的 `left\ud83dright` 被改成 `leftright`，signature 仍保留；恢复补丁后通过。
- `packages/llm/llm-pi-ai/tests/prefix-binding.spec.ts`：11/11 通过。
- `packages/llm/llm-pi-ai`：25 个文件、535 项测试全部通过。首次整包运行有一个既有 adapter 用例短暂失败；该用例单独重跑通过，整包重跑也全部通过。
- `pnpm run test:docs`：21/21 门禁通过；双语 README 配对 sidecar 已重录。
- `pnpm run build`：待完成后补充结果。

分支：https://github.com/joei4cm/deepseek-harness/tree/fix/anthropic-signed-thinking-surrogates

# English reply draft (unpublished)

Thank you for the report — the root cause is exactly right: pi-ai's Anthropic Messages request conversion calls `sanitizeSurrogates()` on `block.thinking` while preserving the original `signature` on that same block. Removing a lone UTF-16 surrogate changes the signed text, so the provider rejects the next request because the signature no longer matches.

We implemented the fix on fork branch `fix/anthropic-signed-thinking-surrogates` (based on upstream `master` `841f76d3c5`): signed thinking blocks now preserve `block.thinking` unchanged; unsigned thinking that is converted to text or empty-signature thinking still uses `sanitizeSurrogates()`. JSON serialization safely escapes a lone surrogate, and the server parses the same UTF-16 text that the signature covers.

**Verification**:

- Regression proof: removing the new patch hunk and reinstalling makes the test fail as expected: `left\ud83dright` becomes `leftright` in the request body while the signature remains; it passes with the patch restored.
- `packages/llm/llm-pi-ai/tests/prefix-binding.spec.ts`: 11/11 pass.
- `packages/llm/llm-pi-ai`: all 535 tests across 25 files pass. The first package run had one transient failure in an existing adapter case; it passed alone, and the full package rerun passed.
- `pnpm run test:docs`: 21/21 gates pass; the bilingual README pairing sidecar was re-recorded.
- `pnpm run build`: result to be added after completion.

Branch: https://github.com/joei4cm/deepseek-harness/tree/fix/anthropic-signed-thinking-surrogates
