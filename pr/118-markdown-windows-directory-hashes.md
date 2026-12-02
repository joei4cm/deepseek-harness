## Motivation

Windows Markdown 文件链接的目录名包含 `#` 时，解析器把首个 `#` 当作片段起点，导致打开的路径被截断（例如 `X:\#foo\#bar\lessons\0005.html` 只剩 `X:\`）。Refs #14733（Discussion）。

## Changes

**Interface changes**：无。

**Behavior changes**：对 Windows 反斜杠路径，只有位于最后一个路径分隔符之后的 `#` 才按 Markdown 片段处理；目录段中的字面 `#` 保留。普通相对路径和非 Windows 路径的既有解析规则不变。

**Module responsibilities and dependencies**：无。`ui-primitives` 的 Markdown 文件链接解析与其测试保持原有归属，不新增 workspace 包依赖。

**GUI evidence**：未嵌入 GIF。用户可见行为由客户端解析器测试覆盖；真实 Windows 桌面应用录制待完成。

## Testing

**Test design**：

| 场景 | 修改前 | 修改后 | 覆盖 |
|---|---|---|---|
| Windows 反斜杠路径的目录段含多个 `#` | 路径截断为 `X:\`，预览提示不是普通文件 | 保留完整文件路径并打开文件 | `packages/client/ui-primitives/tests/markdown-file-links.client.spec.tsx` 新增渲染回归 |
| 同一路径末尾带 `#L4` | 无法到达目标文件 | 保留路径并选择第 4 行 | 同一回归用例 |
| 同一路径末尾带 `#heading` | 路径被截断 | 保留路径，不误选行 | 同一回归用例 |
| 既有文件链接、URL、片段、百分号编码及行号语义 | 既有行为 | 不变 | 既有 107 项同文件测试 |

**Test entries**：

- 本地：`NODE_OPTIONS='--max-old-space-size=4096' pnpm vitest run packages/client/ui-primitives/tests/markdown-file-links.client.spec.tsx --maxWorkers=2`：110 项通过；新增 3 项在实现前均失败，失败值均为 `X:\`。
- 本地：`NODE_OPTIONS='--max-old-space-size=4096' pnpm run test:gui --maxWorkers=2`：854 个文件、15,147 项通过，2 项跳过。
- 本地：`NODE_OPTIONS='--max-old-space-size=4096' pnpm run build`：10/10 门禁通过；`pnpm run typecheck`：5/5 通过。
- 分支推送前由 lefthook 再次执行 `pnpm run typecheck`：5/5 通过。
- 尚未在真实 Windows Desktop 上复现或录制 GIF；Windows 平台矩阵由 CI 覆盖。

真实 Windows 应用验证、GUI GIF、上游 CI 与评审尚未完成。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 100% | AI 将报告定位到 Markdown 文件链接解析对首个 `#` 的无条件截断。 |
| design 方案设计 | auto 模型自主 | 100% | AI 选择仅对 Windows 反斜杠路径限制片段搜索起点，保留目录段中的 `#`。 |
| testing 验收测试 | auto 模型自主 | 100% | AI 选择现有渲染回归、GUI 套件、构建与类型检查。 |
| implementation 技术实现 | auto 模型自主 | 100% | AI 完成解析器、测试、验证与 fork 分支推送。 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理评审意见。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
