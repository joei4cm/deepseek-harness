## Motivation

ACP 会话打开后，凭据或模型目录变化可能不会触发配置更新，客户端继续显示旧的模型选项。参考 [Discussion #14600](https://github.com/deepseek-ai/deepseek-harness/discussions/14600)。

## Changes

**Interface changes:** ACP 通过现有 `config_option_update` 通知发布更新，没有新增协议方法或配置项。

**Behavior changes:** 凭据服务拓扑变化、凭据引用变化或模型目录更新时，已打开的 ACP 会话重新计算并发布配置选项；更新双语说明和生成的事件目录。

**Module responsibilities and dependencies**

| 包 | 职责 | 本次变化 |
|---|---|---|
| `dsh-acp` | 通过 ACP 管理会话及其配置 | 监听目录变化并刷新会话配置 |
| `dsh-credentials` | 提供凭据服务与变化事件 | 不变；提供事件类型 |

依赖边：新增 `dsh-acp → dsh-credentials`（可选 peer，源代码仅作类型导入）；`dsh-credentials` 不依赖 `dsh-acp`，无反向边。

## Testing

**Test design**

| 场景 | 修改前 | 修改后 | 覆盖 |
|---|---|---|---|
| 凭据服务事件 | 不发布配置更新 | 发布含模型选项的更新 | `bridge.spec.ts` |
| 凭据引用变化 | 不发布配置更新 | 发布含模型选项的更新 | 同上 |
| 模型目录更新 | 不发布配置更新 | 发布含模型选项的更新 | 同上 |

**Test entries:**

- 本地：`pnpm exec vitest run packages/acp/acp/tests/bridge.spec.ts -t 'republishes complete config options' --maxWorkers=2`：3 项通过；移除新增监听器的负向对照中 3 项均失败。
- 本地：ACP 包测试，11 个文件、158 项通过。
- 本地：`pnpm run lint`、`pnpm run constraints` 均通过；`pnpm run doc-sync` 43 项通过。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 定位目录变化事件与会话更新之间的缺口。 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选择复用现有会话配置刷新机制。 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 选择三类事件并设计负向对照。 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 实现监听、测试与文档。 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理评审评论。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
