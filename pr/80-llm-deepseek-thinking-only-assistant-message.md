## Motivation

上游 Discussion #14509 报告：一次手动停止可以把 Session 永久「烧砖」。中断发生在任何文本或工具调用之前时，`agent` 持久化的该轮 assistant 消息只含一个 `reasoning` 块；`serialize()` 把它映射为单独的 `{type:'thinking'}` 块，既有的空内容守卫（`content.length === 0`）不会跳过它，于是请求里出现一条没有可见内容的 assistant 消息。Messages API 以 `messages.N: all messages must have non-empty content` 拒绝**整个请求**，此后该 Session 的每一轮都以同一错误失败（报告者本机有 12 个 v4 会话被砖）。

Refs #14509

## Changes

**Interface changes**:

None。无公开 API、配置键、事件或持久化格式变化。

**Behavior changes**:

- `serialize()` 在既有的空内容守卫之后新增一条守卫：assistant 消息若既无 `text` 也无 `tool_use` 块（等价于只剩 thinking 块），整条跳过。跳过发生在 `flushSystemUpdates()` 之前，与空消息跳过的既有顺序一致；跳过不会孤儿化任何 `tool_result`，因为这样的轮次没有发出工具调用。
- 被跳过轮次前后的 user 消息按既有同角色合并规则拼接；被保留的 thinking+text、thinking+tool_use 轮次（含签名）行为不变。
- 既有两处用「单独 thinking 消息」作最小载体的 replay 校验用例改为携带文本块：其被测对象（replay 校验、外来历史转换）不变，被修正的只是「thinking-only 消息可交付」这一附带期望——那正是本 PR 修复的缺陷。
- 包 README 双语更新跳过行为的契约描述（摘要段与开发段各一处），并重录配对记录。

**Module responsibilities and dependencies**:

None。未新增或删除包，未增删工作区包之间的运行时依赖，未转移包职责。

## Testing

**Test design**:

纯行为修复（缺陷修复），验证目标是新守卫的判定与相邻行为不变：

| 场景 | 改动前 | 改动后 | 覆盖测试 |
|---|---|---|---|
| assistant 轮次只剩 thinking 块（手动停止于任何输出之前） | 请求含 `content:[{type:'thinking'}]` 的 assistant 消息，Messages 拒绝整个请求 | 该轮次被省略，前后 user 消息合并，请求可发送；历史对象不被修改 | `omits an assistant turn left with only thinking blocks`（两种形态：仅 reasoning；reasoning+空文本） |
| thinking + 文本 / thinking + 工具调用 的中断轮次 | 保留 | 保留（含 tool_use 配对），不变 | `keeps thinking beside text or tool calls from an interrupted turn` |
| in-history 模型下，被省略轮次处的 system update | — | 不在该轮 flush，顺延到下一条保留 assistant，与空消息跳过一致 | `does not flush a system update at an omitted thinking-only assistant message` |
| replay 状态校验 / 外来历史转换 | 以 lone-thinking 消息为载体并期望其可交付 | 载体携带文本块，被测对象不变 | `preserves own signed thinking…`、`degrades unusable replay state with a diagnostic`（fixture 修正） |

负向对照：临时移除新守卫后，前三个新用例中的三个 omit/flush 用例失败（保留对照用例按预期仍通过），恢复守卫后全部通过。

**Test entries**（本地运行，基于 upstream `master` `841f76d3c5`）:

- `pnpm exec vitest run packages/llm/llm-deepseek --maxWorkers=2 --coverage --coverage.include='packages/llm/llm-deepseek/src/serialize.ts'`：34 个测试文件、818 个测试全部通过；`src/serialize.ts` 语句/分支/函数/行覆盖率均为 100%（105/105、121/121、19/19、77/77）。该包其余源文件（`file-id.ts`、`replay.ts`）的本地门限缺口是既有现象，其覆盖来自 CI 全量套件，与本改动无关。
- 其他验证：`pnpm exec oxlint packages/llm/llm-deepseek/src/serialize.ts packages/llm/llm-deepseek/tests/serialize.spec.ts` 通过；`git diff --check` 通过；`pnpm run typecheck` 通过（5/5）；`pnpm run doc-sync` 通过（43/43）；`pnpm run verify-translation-pairing --write packages/llm/llm-deepseek/README.md` 重录配对。

本改动不触及工具 schema、系统提示或会话回放投影，无快照波及面（SDK/headless 侧车与浏览器场景均不受 provider 适配器内部逻辑影响）。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 核对 #14509 报告并确认既有守卫只判 `content.length === 0`，thinking-only 轮次漏过 |
| design 方案设计 | auto 模型自主 | 95% | Agent 决定在消息级（`flushSystemUpdates()` 之前）增加「无 text 且无 tool_use 则跳过」守卫，与空消息跳过同序 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 设计 omit/保留/flush 三组用例并做移除守卫的负向对照 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成守卫、JSDoc、用例、两处 replay 用例载体修正与 README 双语更新 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
