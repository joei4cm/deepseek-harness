# #14471 — 压缩后回复正文开头出现 "You are a helpful assistant."（instructions 兜底值泄漏）(draft, unpublished)

Status: per the tightened permission policy, the takeover claim on #14471 needs explicit user authorization naming this discussion, so neither the claim nor this reply has been posted. The fix is on fork branch `fix/pi-ai-codex-instructions-fallback` (PR row 87).

## English

We took this report and landed the fix on branch `fix/pi-ai-codex-instructions-fallback` (based on upstream `master` `841f76d3c5`).

Your localization was exact: the only hardcoded occurrence of that sentence is the Codex Responses serializer in `@earendil-works/pi-ai` — `instructions: instructions || "You are a helpful assistant."` — and it fires whenever the request carries no system prompt. We reproduced your observation directly at the wire level: driving the real adapter against a local Codex SSE server with a system-prompt-less request, the captured request body contains `"instructions":"You are a helpful assistant."`. That sentence is a model-visible input no session event records, which is exactly the kind of input the harness's model-visible-⟺-logged rule forbids, and your turn statistics show models echo it into reply text.

The fix extends the existing `patches/@earendil-works__pi-ai@1.3.0.patch` (which already carries the streamed-JSON and Gemini thought-signature corrections): a request with a system prompt still sends it as `instructions`; a request without one omits the field entirely instead of substituting the hardcoded English sentence. The Responses API treats `instructions` as optional, so nothing else changes on the wire.

Evidence: a new spec drives the real `LlmRuntime` + registered `PiAiAdapter` + real Codex SSE mock and asserts the three shapes — system prompt → `instructions` carries it; no system prompt with tools → no `instructions` field; no system prompt without tools → no `instructions` field. Before the patch, exactly the two omission cases fail with your sentence visible in the captured body; after it, 3/3 pass. The full `llm-pi-ai` suite passes (26 files, 537 tests) alongside the existing patch-behavior specs; typecheck, doc gates, lint, and the bilingual README note (documented beside the other two patch bullets) pass.

Two honest scopes: (1) your build is `0.2.2-rc.1`; on current master the main-loop request keeps the protected surface-head system message through compaction, so the no-system-prompt state is narrower there (system-prompt-less sessions and the head-rebuild window after compaction) — the patch removes the leak for every reachable trigger because the fallback no longer exists. (2) The reporter-suspected echo mechanism is the model restating the `instructions` text; removing the fallback removes the source either way.

## 中文

我们接手了本报告，并在分支 `fix/pi-ai-codex-instructions-fallback`（基于 upstream `master` `841f76d3c5`）上落地了修复。

你的定位是准确的：这句英文的唯一硬编码处就是 `@earendil-works/pi-ai` 的 Codex Responses 序列化器——`instructions: instructions || "You are a helpful assistant."`——在请求没有携带系统提示词时生效。我们在请求体层直接复现了你的观察：用真实适配器对接本地 Codex SSE mock server 发送一个无系统提示词的请求，捕获到的请求体里就有 `"instructions":"You are a helpful assistant."`。这句话是任何会话事件都不曾记录的模型可见输入，正是 harness「Model-visible ⟺ logged」规则禁止的那类输入，而你的回合统计表明模型会把它复述进正文。

修法扩展了既有的 `patches/@earendil-works__pi-ai@1.3.0.patch`（它已经带着流式 JSON 与 Gemini 思考签名两处修正）：带系统提示词的请求照常把它作为 `instructions` 发送；没有系统提示词的请求整个省略该字段，不再替换为硬编码英文句。Responses API 的 `instructions` 是可选字段，线上行为此外无变化。

证据：新增 spec 用真实 `LlmRuntime` + 注册的 `PiAiAdapter` + 真实 Codex SSE mock 断言三种形态——有系统提示词 → `instructions` 携带它；无系统提示词且有 tools → 无 `instructions` 字段；无系统提示词且无 tools → 无 `instructions` 字段。打补丁前恰好两个省略用例失败，捕获的请求体里能看到那句话；打补丁后 3/3 通过。`llm-pi-ai` 全量测试通过（26 个文件、537 个测试，含既有补丁行为用例）；typecheck、文档门、lint 与 README 双语补充（与另外两条补丁说明并列）通过。

两点如实的范围说明：(1) 你的版本是 `0.2.2-rc.1`；当前 master 的主循环请求在压缩后仍保留受保护的表面头部系统消息，因此无系统提示词的状态更窄（无系统提示词的会话、压缩后头部重建的窗口）——补丁对每个可达触发都消除泄漏，因为兜底句不再存在。(2) 你怀疑的复述机制是模型重述 `instructions` 文本；无论机制细节如何，移除兜底即移除了来源。
