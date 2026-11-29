# #14471 — 压缩后回复正文开头出现 "You are a helpful assistant."（instructions 兜底值泄漏）(draft, unpublished)

Status: per the tightened permission policy, the takeover claim on #14471 needs explicit user authorization naming this discussion, so neither the claim nor this reply has been posted. The fix is on fork branch `fix/pi-ai-codex-instructions-fallback` (PR row 87).

## English

We took this report and landed the fix on branch `fix/pi-ai-codex-instructions-fallback` (based on upstream `master` `841f76d3c5`).

Your localization was exact: the only hardcoded occurrence of that sentence is the Codex Responses serializer in `@earendil-works/pi-ai` — `instructions: instructions || "You are a helpful assistant."` — and it fires whenever the request carries no system prompt. We reproduced the wire-level half of your observation: driving the real adapter against a local Codex SSE server with a system-prompt-less request, the captured request body contains `"instructions":"You are a helpful assistant."`. That sentence is a model-visible input no session event records, which is exactly the kind of input the harness's model-visible-⟺-logged rule forbids. Your turn statistics attribute the echoed text to this sentence; whether your three sessions' named routes (`deepseek-account/deepseek-flash`, `workbuddy/deepseek-v4.1-flash`, `trae/deepseek-v4.1-flash`) actually traverse this serializer is unconfirmed — see the scopes below.

The fix extends the existing `patches/@earendil-works__pi-ai@1.3.0.patch` (which already carries the streamed-JSON and Gemini thought-signature corrections): a request with a system prompt still sends it as `instructions`; a request without one omits the field entirely instead of substituting the hardcoded English sentence. The Responses API documents `instructions` as optional; our evidence is a local wire-level mock, and no real-endpoint round trip was run, so acceptance of the omitted field by the real endpoint is unverified.

Evidence: a new spec drives the real `LlmRuntime` + registered `PiAiAdapter` + real Codex SSE mock and asserts the three shapes — system prompt → `instructions` carries it; no system prompt with tools → no `instructions` field; no system prompt without tools → no `instructions` field. Before the patch, exactly the two omission cases fail with your sentence visible in the captured body; after it, 3/3 pass. The full `llm-pi-ai` suite passes (26 files, 537 tests) alongside the existing patch-behavior specs; typecheck, doc gates, lint, and the bilingual README note (documented beside the other two patch bullets) pass.

Two honest scopes: (1) your build is `0.2.2-rc.1`; on current master the main-loop request keeps the protected surface-head system message through compaction, so the no-system-prompt state is narrower there (system-prompt-less sessions and the head-rebuild window after compaction) — the patch removes this fallback everywhere, so it can no longer leak through any trigger that reaches this serializer. (2) We have not established that your observed echo routes through this serializer: your named routes (`deepseek-account/deepseek-flash`, `workbuddy/deepseek-v4.1-flash`, `trae/deepseek-v4.1-flash`) are not confirmed Codex Responses routes, and our evidence stops at the local wire-level mock. The patch removes the only known hardcoded occurrence of the sentence; if your echo persists after upgrading, another source would need its own report.

## 中文

我们接手了本报告，并在分支 `fix/pi-ai-codex-instructions-fallback`（基于 upstream `master` `841f76d3c5`）上落地了修复。

你的定位是准确的：这句英文的唯一硬编码处就是 `@earendil-works/pi-ai` 的 Codex Responses 序列化器——`instructions: instructions || "You are a helpful assistant."`——在请求没有携带系统提示词时生效。我们复现了你观察的请求体这一半：用真实适配器对接本地 Codex SSE mock server 发送一个无系统提示词的请求，捕获到的请求体里就有 `"instructions":"You are a helpful assistant."`。这句话是任何会话事件都不曾记录的模型可见输入，正是 harness「Model-visible ⟺ logged」规则禁止的那类输入。你的回合统计把正文里被复述的句子归因于它；但你的三个会话所命名的路由（`deepseek-account/deepseek-flash`、`workbuddy/deepseek-v4.1-flash`、`trae/deepseek-v4.1-flash`）是否真的经过这个序列化器未被证实——见下方范围说明。

修法扩展了既有的 `patches/@earendil-works__pi-ai@1.3.0.patch`（它已经带着流式 JSON 与 Gemini 思考签名两处修正）：带系统提示词的请求照常把它作为 `instructions` 发送；没有系统提示词的请求整个省略该字段，不再替换为硬编码英文句。Responses API 文档标记 `instructions` 可选；我们的证据止于本地请求体级 mock，未对真实端点跑过整轮请求，因此真实端点是否接受省略后的字段未经验证。

证据：新增 spec 用真实 `LlmRuntime` + 注册的 `PiAiAdapter` + 真实 Codex SSE mock 断言三种形态——有系统提示词 → `instructions` 携带它；无系统提示词且有 tools → 无 `instructions` 字段；无系统提示词且无 tools → 无 `instructions` 字段。打补丁前恰好两个省略用例失败，捕获的请求体里能看到那句话；打补丁后 3/3 通过。`llm-pi-ai` 全量测试通过（26 个文件、537 个测试，含既有补丁行为用例）；typecheck、文档门、lint 与 README 双语补充（与另外两条补丁说明并列）通过。

两点如实的范围说明：(1) 你的版本是 `0.2.2-rc.1`；当前 master 的主循环请求在压缩后仍保留受保护的表面头部系统消息，因此无系统提示词的状态更窄（无系统提示词的会话、压缩后头部重建的窗口）——补丁让这个兜底句处处不再存在，凡能到达该序列化器的触发都无法再经它泄漏。(2) 我们没有证实你观察到的复述经由这个序列化器：你命名的路由（`deepseek-account/deepseek-flash`、`workbuddy/deepseek-v4.1-flash`、`trae/deepseek-v4.1-flash`）不是已确认的 Codex Responses 路由，且我们的证据止于本地请求体级 mock。补丁移除的是这句英文唯一已知的硬编码处；升级后若复述仍在，其余来源需要另行报告。
