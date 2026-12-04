## Motivation

有效的 SSE 注释保活帧无法重置流空闲计时器，而仅含 event 的帧会触发空 JSON 解析错误，导致健康的流中断。Refs #14866（Discussion）。

## Changes

**Interface changes**：无。

**Behavior changes**：对支持自定义 fetch 的 pi-ai 路由，收到 SSE 响应体字节时重置流空闲计时器，包括注释保活帧；OpenAI SDK 的 CJS 和 ESM SSE 解析器跳过空 data 帧。Google 等不支持自定义 fetch 的路由仍按解析后的事件计时。双语文档说明适用范围。

**Module responsibilities and dependencies**：无 workspace 包或运行时依赖边的增删，也没有跨包移动职责；修改适配器、OpenAI SDK 依赖补丁和测试。

## Testing

**Test design**：

| 场景 | 修改前 | 修改后 | 覆盖测试 |
|---|---|---|---|
| 事件之间持续收到 SSE 注释 | 空闲计时器超时 | 字节活动重置计时器，流正常完成 | `counts SSE comment keepalives as stream activity` |
| OpenAI 兼容流中仅含 event 的帧 | 空字符串解析 JSON 失败 | 跳过空 data 帧，流正常完成 | `skips event-only SSE keepalive frames without parsing empty JSON` |

**Test entries**（本地）：

- 新增回归在修复前分别得到 `TIMEOUT` 和 `PI_AI_ERROR`；去掉 fetch 包装后注释保活回归再次得到 `TIMEOUT`。
- `pnpm exec vitest run packages/llm/llm-pi-ai/tests/sse-keepalive.spec.ts`：2/2 通过。
- `pnpm exec vitest run packages/llm/llm-pi-ai --maxWorkers=2`：26 个文件、536 项通过；此前一次运行的 mock 脚本耗尽失败，在单独运行和完整重跑时通过。
- `pnpm run test:docs`：21/21 通过；`pnpm run doc-sync`：43/43 通过；推送前增量 typecheck：5/5 通过。
- 没有调用真实提供方 API；完整覆盖率、跨平台矩阵及构建检查待 CI。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 定位空闲计时与空数据解析两个原因 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选择在支持 fetch 的路由观察字节并修补 SSE 解析 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 设计模拟时钟、原始帧和反向验证 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 修改适配器、依赖补丁、测试与文档 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
