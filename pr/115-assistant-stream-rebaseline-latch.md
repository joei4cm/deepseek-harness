## Motivation

Assistant 流的已知 attempt 出现 chunk 索引缺口时，后续帧会反复请求重建 follow。Refs #14729（Discussion；该报告还有其他性能问题，本改动只处理这一处）。

## Changes

**Interface changes**：无。

**Behavior changes**：首次 chunk 索引错配仍请求 rebaseline，同时清除活跃 attempt；替换 baseline 到达前，该 attempt 的后续 chunk 和 end 帧被忽略。替换 baseline 后恢复正常接收。同步更新中英文包文档。

**Module responsibilities and dependencies**：无。

**GUI evidence**：未嵌入 GIF；尚未在真实应用中构造索引错配并录制。实际界面效果和设计或产品评审尚未验证。

## Testing

**Test design**：

| 场景 | 修改前 | 修改后 | 覆盖 |
|---|---|---|---|
| 已知 attempt 的 chunk 索引首次错配 | 请求 rebaseline | 请求 rebaseline，清除活跃 attempt | `assistant-stream.client.spec.ts` |
| 错配后的 1,000 条同 attempt chunk | 每条请求 rebaseline | 全部忽略 | 同上；旧实现复测失败 |
| 替换 baseline 后收到下一条连续 chunk | 正常接收 | 正常接收 | 同上 |
| 正常结算、未知 attempt 与其他错配 | 现有处理 | 保持现有处理 | 包内现有测试 |

**性能证据**：上述一次确定性测试中，首次错配后的 1,000 条帧产生的 rebaseline 决策由 1,000 次降为 0 次。此为决策次数，不是实际 follow 重开次数；尚未测量端到端耗时、峰值或稳态内存。

**Test entries**：

- 本地：session-controller 相关测试 303 项及包级测试 1,172 项通过；新回归用例在旧实现上失败。
  <details><summary>Proof</summary>

  回归用例检查首次错配、1,000 条后续帧、end 帧和替换 baseline 后的连续帧；旧实现未通过后续帧应被忽略的断言。
  </details>
- 本地：改动源文件覆盖率的语句、分支、函数及行均为 100%。
- 本地：`pnpm run doc-sync` 43/43，`pnpm run build:artifacts` 8/8，随后 `pnpm run build:check` 2/2；推送钩子增量类型检查 5/5。
- 本地：改动文件 Oxlint 和 `git diff --check` 通过。

CI、端到端性能测量、真实界面验证和设计或产品评审尚未完成。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 100% | AI 定位重复 rebaseline 并限定修复范围。 |
| design 方案设计 | auto 模型自主 | 100% | AI 选择在索引错配时清除活跃 attempt。 |
| testing 验收测试 | auto 模型自主 | 100% | AI 选择后续帧、替换 baseline 和旧实现对照。 |
| implementation 技术实现 | auto 模型自主 | 100% | AI 完成代码、回归测试与双语文档。 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理评审意见。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
