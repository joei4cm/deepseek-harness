## Motivation

Linux 上「打开方式」分裂按钮的主按钮可能显示一个应用却启动另一个：主按钮在首选应用恰为 Host 标记的默认应用时发送裸 `default` 打开请求，而标签来自 gio 的 MIME 判定、裸打开经 xdg-open 的 `file --mime-type` 判定，两者对 Markdown 等类型结论不同（按钮显示「Open in Zed」却启动 Mousepad）。见 [Discussion #14660](https://github.com/deepseek-ai/deepseek-harness/discussions/14660)。

## Changes

**Interface changes** None.

**Behavior changes** 文件目标的主按钮点击现在总是携带显式应用 id（与菜单项一致），标签与实际启动的应用始终一致；目录目标保持发送 `default`（其消费者把两种操作映射到同一目标，且 `application` 操作会附带偏好记录，不能改变）。上下文菜单的「默认应用打开」项不受影响，仍按用户显式选择走系统关联。

**Module responsibilities and dependencies** None.

**Existing test behavior** 三处既有断言要求主按钮发送裸 default（`openPath`/`onAction` 的 application 参数为 `undefined`）。现在断言显式应用 id——这正是本修复的行为变化：按钮标签点名的应用就是实际启动的应用。

**GUI demonstration** 未嵌入 GIF：渲染结果不变（按钮外观与菜单完全一致），差异在 Host 侧应用解析；已由请求参数断言覆盖。设计或产品评审待进行。

## Testing

**Test design**

| 场景 | 修改前 | 修改后 | 覆盖 |
|---|---|---|---|
| 主按钮点击，首选应用 = Host 默认标记 | 发送裸 `default`（application=undefined），标签与启动可不一致 | 发送显式 application id，标签与启动一致 | `open-path-action`、`file-route-action`、`browser-plugin` 既有用例更新断言 |
| 主按钮点击，首选应用 ≠ 默认标记 | 已发送显式 id | 不变 | `open-path-action` 既有用例 |
| 目录目标主按钮 | 发送 `default` | 不变 | `open-in-app-action` 既有用例 |
| 无注册应用 | reveal | 不变 | `open-path-action` 既有用例 |
| 菜单选择应用 / reveal | 显式 id / reveal | 不变 | 既有用例 |

**Test entries**

- 本地 `pnpm exec vitest run packages/client/ui-open-in-app --maxWorkers=2`，11 个文件 124 项通过。
- 本地 `pnpm exec vitest run packages/client/ui-open-in-app --coverage --coverage.include='packages/client/ui-open-in-app/src/**'`，包内源码逐文件 100%。
- 负向对照：未改断言时新行为下 5 个既有用例失败（收到显式 id 而非 `undefined`），更新断言后全部通过。
- 本地 `pnpm exec oxlint`（改动文件）与 `git diff --check` 通过。

<details><summary>Proof</summary>

`ui-open-in-app`：`124 passed`，覆盖率 `100%`（语句 446/446、分支 290/290、函数 149/149、行 356/356）。

</details>

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|:--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 核对报告者给出的双 MIME 判定链路与本仓库源码。 |
| design 方案设计 | auto 模型自主 | 90% | Agent 采纳「文件主按钮始终显式指定应用」，目录与上下文菜单保持不变。 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 更新三处既有断言并做负向对照。 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 实现一处分支条件修改与注释。 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理评审评论。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
