# #14509 — a manually stopped turn no longer bricks the Session (draft, unpublished)

Status: the one-line takeover claim was published upstream (discussioncomment-19983924); no substantive reply has been published, because the permission classifier denies substantive technical comments on upstream discussions. This reply stays an unpublished draft until the user authorizes posting for #14509 specifically.

## English

We took this (claim above) and landed the serializer-side skip you diagnosed, on branch `fix/llm-deepseek-thinking-only-assistant-message` (based on upstream `master` `841f76d3c5`).

`serialize()` already skipped user and assistant messages whose converted content was empty, but an interrupted turn that persisted only a `reasoning` block converted to a lone `{type:'thinking'}` block, so the guard's `content.length === 0` check never fired and the request carried an assistant message with no visible content — which Messages rejects wholesale, bricking every later turn. The fix adds one guard beside the existing one: an assistant message with neither `text` nor `tool_use` blocks is skipped whole. Your traced chain matches what we found; the skip sits before the in-history system-update flush, mirroring the existing empty-message ordering, and it cannot orphan a `tool_result` because such a turn made no tool call.

Two notes on blast radius:

- Retained turns are untouched: thinking beside text or beside a tool call (with signatures) still serializes verbatim, and the surrounding user messages merge under the existing same-role rule.
- Your 12 bricked v4 sessions need no migration: the durable Session content is unchanged, so the next request after upgrading simply omits the thinking-only turn and succeeds.

Evidence: `packages/llm/llm-deepseek` passes 818 tests across 34 files, with `src/serialize.ts` at 100% statement, branch, function, and line coverage (105/105, 121/121, 19/19, 77/77). New cases cover the thinking-only omission (including the reasoning + empty-text shape), retained thinking+text and thinking+tool_use turns, and the system-update ordering at the omitted message; a negative control (guard removed) fails the three omission cases. Typecheck (5/5) and doc-sync (43/43) pass, and the package README pair documents the new skip rule.

## 中文

我们已接手（见上方声明），并在分支 `fix/llm-deepseek-thinking-only-assistant-message`（基于 upstream `master` `841f76d3c5`）上落地了你诊断出的序列化侧跳过。

`serialize()` 此前只跳过转换后内容为空的 user/assistant 消息，而只在任何输出之前被中断的轮次只持久化了一个 `reasoning` 块，它转换成单独的 `{type:'thinking'}` 块，守卫的 `content.length === 0` 判断不会命中，请求里就出现了没有可见内容的 assistant 消息——Messages 会拒绝整个请求，此后每一轮都失败。修复在既有守卫旁新增一条：既无 `text` 也无 `tool_use` 块的 assistant 消息整条跳过。你追踪的链路与我们的结论一致；跳过位于 in-history system-update flush 之前，与空消息跳过的既有顺序相同，也不会孤儿化任何 `tool_result`，因为这样的轮次没有发出工具调用。

关于影响面的两点说明：

- 被保留的轮次不受影响：thinking 伴随文本或工具调用（含签名）仍逐字序列化，前后 user 消息按既有同角色规则合并。
- 你那 12 个被砖的 v4 会话无需迁移：持久化的 Session 内容未变，升级后的下一次请求会直接省略 thinking-only 轮次并成功。

证据：`packages/llm/llm-deepseek` 34 个测试文件、818 个测试全部通过，`src/serialize.ts` 语句、分支、函数、行覆盖率均为 100%（105/105、121/121、19/19、77/77）。新增用例覆盖 thinking-only 省略（含 reasoning+空文本形态）、保留的 thinking+文本与 thinking+工具调用轮次、以及被省略消息处的 system-update 顺序；负向对照（移除守卫）使三个省略用例失败。typecheck（5/5）与 doc-sync（43/43）通过，包 README 双语已记录新的跳过规则。
