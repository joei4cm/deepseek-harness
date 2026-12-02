## Motivation

Desktop 完全退出后丢失主窗口尺寸、位置和最大化状态，下次启动总是回到默认值。Refs #14715（Discussion）。

## Changes

**Interface changes**：新增本机缓存文件 `userData/desktop/window-state.json`，不修改 Host 设置、Remote API 或插件接口。

**Behavior changes**：主窗口在缩放、移动及最大化状态变化后延迟保存正常边界，关闭时立即保存。启动时恢复有效状态，将边界夹取到匹配显示器的工作区和窗口最小尺寸内；状态缺失或无效时使用默认 1280 × 820。全屏或最小化期间不覆盖正常边界。读取或写入失败会记录日志，不阻断当前窗口。同步更新中英文 README。

**Module responsibilities and dependencies**：无。`apps/desktop` 在自己的 Electron 主进程内读取、校验和保存窗口状态；复用 `dsh-atomic-write`，不新增 workspace 包依赖。

**GUI evidence**：未嵌入 GIF。隔离环境中的真实 Electron 应用已按预置状态恢复到 80, 60, 1100 × 760，并完成一次 1280 × 860 的缩放；后续完整重启持久化录制被自动审批拦截，尚未取得可证明“调整后重启仍恢复”的 GIF。设计或产品评审待完成。

## Testing

**Test design**：

| 场景 | 修改前 | 修改后 | 覆盖 |
|---|---|---|---|
| 有效几何与最大化状态 | 使用默认窗口 | 恢复边界并最大化 | main startup 恢复用例 |
| 无效状态 | 使用默认窗口 | 使用默认窗口 | 状态单测与 main startup 无效状态用例 |
| 离屏或过小边界 | 不适用 | 夹取到工作区并满足最小尺寸 | `window-state.spec.ts` |
| 保存失败 | 不适用 | 不抛出，记录警告 | 状态单测 |

**Test entries**：

- 本地：`NODE_OPTIONS="--max-old-space-size=4096" pnpm exec vitest run apps/desktop/tests/window-state.spec.ts apps/desktop/tests/main-startup.spec.ts --coverage --coverage.include='apps/desktop/src/window-state.ts' --maxWorkers=2`：197 项通过；`window-state.ts` 语句、分支、函数、行覆盖率均为 100%。
  <details><summary>Proof</summary>

  暂时禁用保存状态读取后，主窗口恢复用例按预期失败，窗口回到 1280 × 820；随后恢复实现。
  </details>
- 本地：`pnpm run build:artifacts` 8/8，随后 `pnpm run build:check` 2/2；推送钩子增量类型检查 5/5。
- 本地：`pnpm run doc-sync` 43/43。
- 本地：改动文件 Oxlint 和 `git diff --check` 通过。

CI、完整重启持久化 GIF 和设计或产品评审尚未完成。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 100% | AI 将报告限定为主窗口几何持久化。 |
| design 方案设计 | auto 模型自主 | 100% | AI 选择独立缓存文件、正常边界和显示器夹取。 |
| testing 验收测试 | auto 模型自主 | 100% | AI 选择恢复、无效状态、夹取和写入失败场景。 |
| implementation 技术实现 | auto 模型自主 | 100% | AI 完成实现、测试、双语文档和本地应用尝试。 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理评审意见。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
