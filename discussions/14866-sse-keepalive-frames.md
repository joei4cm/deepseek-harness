<!-- Status: claim and bilingual reply published 2026-12-04. Target: Discussion #14866. Claim: discussioncomment-20127834. Replies: discussioncomment-20127843, discussioncomment-20127852. Links: https://github.com/deepseek-ai/deepseek-harness/discussions/14866#discussioncomment-20127834 ; https://github.com/deepseek-ai/deepseek-harness/discussions/14866#discussioncomment-20127843 ; https://github.com/deepseek-ai/deepseek-harness/discussions/14866#discussioncomment-20127852 -->

# 认领（已发布）

我们接手。

# 中文回复（已发布）

感谢报告。已复现两个问题：SSE 注释保活不会生成模型事件，因此原来的空闲计时器仍会超时；仅含 event 的帧则会让 OpenAI SDK 尝试解析空 JSON。

修复在支持自定义 fetch 的 pi-ai 路由上将收到的 SSE 响应体字节计为活动，并让 OpenAI SDK 的 CJS/ESM 解析器跳过空 data 帧。Google 等不支持自定义 fetch 的路由仍以解析后的事件作为活动。

定向回归 2/2、`llm-pi-ai` 包 536/536、文档快速检查 21/21 和增量 typecheck 5/5 通过。两项回归在修复前分别复现 `TIMEOUT` 与 `PI_AI_ERROR`；移除 fetch 包装后也再次复现超时。没有调用真实提供方 API，完整构建、覆盖率及跨平台矩阵待 CI。

分支：https://github.com/joei4cm/deepseek-harness/tree/fix/sse-keepalive-frames

# English reply (published)

Thank you for the report. Both failures were reproduced: SSE comment keepalives do not produce model events, so the idle timer previously expired; event-only frames caused the OpenAI SDK to parse empty JSON.

The fix counts received SSE response-body bytes as activity for pi-ai routes that support custom fetch, and skips empty-data frames in both CJS and ESM OpenAI SDK parsers. Routes such as Google that do not support custom fetch still count parsed events as activity.

The focused regressions passed 2/2, the `llm-pi-ai` package passed 536/536, documentation quick checks passed 21/21, and incremental typecheck passed 5/5. Before the fix, the regressions reproduced `TIMEOUT` and `PI_AI_ERROR`; removing the fetch wrapper also reproduced the timeout. No real provider API was called; full build checks, coverage, and the cross-platform matrix remain for CI.

Branch: https://github.com/joei4cm/deepseek-harness/tree/fix/sse-keepalive-frames
