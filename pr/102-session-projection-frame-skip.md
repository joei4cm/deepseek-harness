## Motivation

Windows 桌面端侧栏会话行每秒重渲染约 166 次，渲染进程长期占用 117–157% 的一个核，而 DOM 输出完全相同。参考 [Discussion #14528](https://github.com/deepseek-ai/deepseek-harness/discussions/14528) 与 [Discussion #14344](https://github.com/deepseek-ai/deepseek-harness/discussions/14344)。

## Changes

**Interface changes:** None。

**Behavior changes:** Client 在处理 control 帧时，先判断该帧携带的每个 projection key 是否都已持有不低于该帧 sequence 的 sequenced 值；是则该帧不改变任何投影值，Client 也不再为其重建会话列表。较新的帧、包含尚未建立 sequenced 行的 key 的帧，以及 cached 行都照旧生效。更新双语 README。

本 PR 只处理「帧未改变任何值」这一类无效发布；帧确实带来新值时的整表重建与行标识重建不在本 PR 范围内。

**Module responsibilities and dependencies:** None。没有新增包或运行时依赖。

## Testing

**Test design**

| 场景 | 修改前 | 修改后 | 覆盖 |
|---|---|---|---|
| 帧携带的 key 已有不低于该帧 sequence 的 sequenced 值 | 仍重建列表 | 不重建列表 | `projection-store.client.spec.ts` |
| 同 sequence 的较新值 | 重建列表 | 重建列表 | 同上 |
| 帧携带尚未建立 sequenced 行的 key | 重建列表 | 重建列表 | 同上 |
| 序列号更低的重放帧 | 重建列表 | 不重建列表 | 同上 |

**Test entries:**

- 本地：`pnpm exec vitest run packages/api/session-controller/tests/projection-store.client.spec.ts`：22 项通过。
- 负向对照：还原 `projection-store.ts` 与 `manager.ts` 到 `origin/master` 后，新回归用例失败（列表在陈旧帧后仍被重建），恢复后重新通过。
- 本地：`pnpm exec vitest run packages/api/session-controller`：52 个文件、1172 项通过。
- 本地：`pnpm run lint`：通过。
- 本地：`pnpm run typecheck`：5 项检查通过。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 定位 control 帧与列表重建的调用链。 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选择在投影存储上判定陈旧帧。 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 设计陈旧帧、较新帧与未知 key 的对照用例。 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 实现代码及文档。 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理评审评论。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
