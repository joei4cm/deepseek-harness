## Motivation

Windows 上模型给出的 `/D:/repo/file.ts` 被解释为错误路径，文件预览和桌面打开因此失败。参考 [Discussion #14619](https://github.com/deepseek-ai/deepseek-harness/discussions/14619)。

## Changes

**Interface changes:** None。

**Behavior changes:** Windows 本地文件系统在解析和查询路径时，将带多余前导斜杠的盘符路径按对应盘符读取；桌面打开在自身解析前也做相同处理。POSIX 路径保持原样。更新双语 README 和生成的配置目录行号。

**Module responsibilities and dependencies:** None。没有新增包或运行时依赖。

**GUI demonstration:** 未嵌入 GIF；尚未在真实 Windows 环境运行端到端演示。

## Testing

**Test design**

| 场景 | 修改前 | 修改后 | 覆盖 |
|---|---|---|---|
| Windows `/D:/repo/file.ts` | 解析为错误的当前盘路径 | 读取 `D:/repo/file.ts` | `fs-local/tests/drive-path.spec.ts` |
| 桌面打开同一路径 | 验证未通过 | 以 `D:\\repo\\file.txt` 交给打开器 | `session-open-workspace-path.host.spec.ts` |
| POSIX 同名路径 | 保留字面路径 | 保留字面路径 | `fs-local/tests/drive-path.spec.ts` |

**Test entries:**

- 本地：`pnpm exec vitest run packages/fs/fs-local/tests/drive-path.spec.ts packages/api/session-controller/tests/drive-path.spec.ts packages/api/session-controller/tests/session-open-workspace-path.host.spec.ts --maxWorkers=2`：27 项通过。Windows 行为通过注入平台模拟，未在真实 Windows 上执行。
- 本地：`pnpm run build`：10 项检查通过。
- 本地：`pnpm run verify-tool-catalog`、`pnpm run verify-config-catalog`：通过。
- 本地：`pnpm run doc-sync`：43 项检查通过。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 跟踪路径解析和桌面打开入口。 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选择本地文件系统和桌面打开入口处理路径。 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 设计平台注入、文件解析与打开测试。 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 实现代码及文档。 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理评审评论。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
