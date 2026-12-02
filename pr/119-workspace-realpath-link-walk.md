## Motivation

Windows 重定向卷（RaiDrive / Dokan 等）上目录存在且可读写，但 `fs.promises.realpath` 使用的原生 final-path 查询会对这些卷返回 `ENOENT`，导致无法创建或解析 Workspace。Refs #14736（Discussion）。

## Changes

**Interface changes**：无。

**Behavior changes**：`realpathNormalize` 仍优先使用 `fs.promises.realpath`（与 `fs.realpath.native()` 同语义），保证普通卷上的规范拼写不变；仅当它返回 `ENOENT` 且 `stat` 确认路径仍存在时，回退到 `fs.realpath` 回调的链接遍历（`lstat`/`readlink`），以覆盖拒绝原生 final-path 查询的文件系统。路径不存在仍抛出原始 `ENOENT`，非 `ENOENT` 失败不回退。

**Module responsibilities and dependencies**：无。`dsh-workspace` 的路径规范化保持原有归属，不新增 workspace 包依赖。

**GUI evidence**：未嵌入 GIF。本次改动是 Host 侧路径解析行为，不涉及 GUI 组件；用户可见结果由 Workspace 单元/集成测试与 Windows 平台矩阵覆盖。

## Testing

**Test design**：

| 场景 | 修改前 | 修改后 | 覆盖 |
|---|---|---|---|
| 原生 `realpath` 正常解析 | 返回原生规范路径 | 不变，不触发回退 | `packages/workspace/workspace/tests/paths.spec.ts` |
| 原生 `realpath` 报 `ENOENT` 但 `stat` 确认路径存在 | 直接拒绝，无法创建 Workspace | 回退到 `fs.realpath` 链接遍历并返回解析路径 | 同一 spec 的回退用例 |
| 路径不存在 | 抛出原始 `ENOENT` | 不变，仍抛出原始 `ENOENT`，不调用回退 | 同一 spec 的缺失路径用例 |
| `realpath` 报非 `ENOENT`（如 `EACCES`） | 直接拒绝 | 不变，不 `stat`、不回退 | 同一 spec 的非 `ENOENT` 用例 |
| Workspace 注册表/会话头路径行为 | 既有行为 | 不变 | `packages/workspace/workspace/tests/workspace.spec.ts` |

**Test entries**：

- 本地：`NODE_OPTIONS='--max-old-space-size=4096' pnpm vitest run packages/workspace/workspace/tests --maxWorkers=2`：2 个文件、89 项通过。将 `paths.ts` 恢复为修改前版本后，回退用例按预期失败（原生 `ENOENT` 直接抛出）。
- 本地：`NODE_OPTIONS='--max-old-space-size=4096' pnpm run build`：10/10 门禁通过。
- 本地：`NODE_OPTIONS='--max-old-space-size=4096' pnpm run typecheck`：5/5 通过；分支推送前 lefthook 再次执行 typecheck 通过。
- 本机没有 RaiDrive/Dokan 虚拟卷，未做真实 Windows 卷复现；Windows 平台矩阵与真实卷验证由 CI/后续验证覆盖。

真实 Windows 虚拟卷验证、上游 CI 与评审尚未完成。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 100% | AI 将报告定位到 `fs.promises.realpath` 的原生 final-path 查询在重定向卷上误报 `ENOENT`。 |
| design 方案设计 | auto 模型自主 | 100% | AI 选择原生 `realpath` 优先、`ENOENT` 且路径存在时回退到 `fs.realpath` 回调链接遍历，而不是词法 `resolve`。 |
| testing 验收测试 | auto 模型自主 | 100% | AI 选择原生成功、存在路径回退、缺失路径与非 `ENOENT` 四类单测及 Workspace 套件。 |
| implementation 技术实现 | auto 模型自主 | 100% | AI 完成 `paths.ts`、单测、本地验证与 fork 分支推送。 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理评审意见。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
