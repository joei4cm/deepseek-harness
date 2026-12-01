## Motivation

空闲会话收到审批策略或计划任务的上下文通知后，Desktop 退出和更新检查会误报正在进行的工作。Refs #13203, #14694（这两项为 Discussion）。

## Changes

**Interface changes**：无。

**Behavior changes**：退出和更新检查将待执行的下一轮、用户的下一步消息、运行中的 agent 和运行或停止中的后台任务视为活动工作；仅包含非用户下一步上下文通知的空闲会话不再触发活动任务提示。计划提醒仍由单独的检查报告。

**Module responsibilities and dependencies**：无。

**GUI evidence**：尚未嵌入 GIF。本机的 Electron 窗口探针因 SUID sandbox helper 配置不满足要求而中止，实际 Desktop 退出流程尚未运行；须在具备可用 Electron 运行环境的机器上按本 PR 的分支构建补录并附加。设计或产品评审待完成。

## Testing

**Test design**：

| 场景 | 修改前 | 修改后 | 覆盖 |
|---|---|---|---|
| 空闲会话含审批或计划通知 | 误报活动任务 | 不报活动任务 | 退出和更新测试的通知用例 |
| 真实审批服务切换策略后留下的通知 | 误报活动任务 | 不报活动任务 | 组合用例：真实审批、agent 与任务注册表 |
| 运行中的 agent、待执行轮次、用户下一步消息或活动后台任务 | 报告活动任务 | 继续报告 | 退出和更新测试的活动工作用例 |
| 已武装计划提醒 | 单独报告提醒 | 保持单独报告 | 退出检查测试 |

**Test entries**：

- 本地：`NODE_OPTIONS="--max-old-space-size=4096" pnpm exec vitest run apps/desktop-host/tests/quit-inspection-approval.spec.ts apps/desktop-host/tests/quit-inspection.spec.ts apps/desktop/tests/host-update-tasks.spec.ts --maxWorkers=2`：26 项通过。
  <details><summary>Proof</summary>

  三个测试文件通过；暂时恢复旧判定后，四项通知回归用例失败，组合用例报告 `activeTasks` 为 `true`，随后恢复修复。
  </details>
- 本地：`pnpm exec tsx scripts/run-oxlint.ts` 加五个改动文件路径：通过。
- 本地：`pnpm run build:artifacts` 和其后的 `pnpm run build:check`：通过。
- 本地：`pnpm run hygiene`：28 项通过，1 项失败。失败的是 `vendor rescope`，它报告 `apps/web/tests/input-plugin-extensions.e2e.ts` 与 `docs/upgrade-guide/v0.2.3-alpha.2/apply-patch-default-on/` 下的文档仍含改名前的包名；本 PR 未改动这些文件。
- 本地：`pnpm run doc-sync`：通过。
- 本地：`git diff --check`：通过。

CI、实际 Desktop 应用验证、GUI GIF 和设计或产品评审尚未完成。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 100% | AI 定位通知与活动工作混淆。 |
| design 方案设计 | auto 模型自主 | 100% | AI 按消息来源区分下一步上下文与用户输入。 |
| testing 验收测试 | auto 模型自主 | 100% | AI 选择退出、更新、真实服务组合及修复前对照场景。 |
| implementation 技术实现 | auto 模型自主 | 100% | AI 完成共享判定、测试修改与真实服务组合用例。 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理评审意见。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
