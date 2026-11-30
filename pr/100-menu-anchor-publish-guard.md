## Motivation

上游 Discussion #14605 报告：`packages/client/ui-primitives/src/client/Menu.tsx` 中发布外置锚点的 `useEffect` 没有依赖数组，且每次运行都无条件写 state——关闭的 portal Menu 写 `setExternalAnchor(null)`，打开的写 `setExternalAnchor(element)`。会话里的每一行都带着一个关闭的 portal Menu，于是流式渲染的每次提交都会为每个菜单排入一次状态更新。React 19 在无法就地吸收同值更新时，这些更新各自成为一次嵌套更新，累计超过 50 次后抛出 React error #185（"Maximum update depth exceeded"），订阅方的更新被丢弃，行停留在进行中状态。

按当前 upstream `master` `841f76d3c5` 复核属实：`Menu.tsx` 的锚点 effect 确实无依赖数组且无条件写 state；React 19 的 `#185` 确实由 `getRootForUpdatedFiber` 在嵌套更新计数超过 50 时抛出，而该计数在每次「提交后仍留下 Sync/InputContinuous/Default 更新」的提交上递增。本 PR 让锚点 effect 只在发布出去的元素确实变化时写 state。

Refs #14605

## Changes

**Interface changes**:

None.

**Behavior changes**:

- 锚点 effect 只在发布出去的元素与当前发布的元素不同时才写 state：关闭时 `externalAnchor` 已为 `null` 则不再写，打开时锚点元素未变则不再写。
- 菜单的定位与可见性行为不变：外置 ref 在同一次提交后才接上、或在不改变 ref 身份的情况下换了元素时，锚点仍会在下一次提交被重新发布，菜单仍相对它定位；`anchor-name` 属性的设置与清理、随元素变化的重新定位都不受影响。
- 性能：一页菜单在一次 store 通知下的提交次数下降。仓库自带的 client store 订阅（`useSyncExternalStore`，同步重渲染）下实测，5 次通知：关闭的 portal Menu 从 7 次提交降到 5 次，打开的 portal Menu 从 8 次提交降到 5 次。

**Module responsibilities and dependencies**:

None. 本 PR 不新增/删除包，不新增/删除工作区包之间的运行时依赖，也不移动任何包的职责。

**How to validate this change**: 负对照先行——把 `packages/client/ui-primitives/src/client/Menu.tsx` 换回 `origin/master` 的版本，两个新增用例失败（关闭菜单 7 次提交、打开菜单 8 次提交，期望均为 5 次）；恢复后全绿。

## Testing

**Test design**（行为变化，场景 × 改动前 × 改动后 × 覆盖用例）：

| 场景 | 改动前 | 改动后 | 覆盖用例 |
|---|---|---|---|
| 关闭的 portal Menu，锚点元素不变，5 次 store 通知 | 7 次提交 | 5 次提交 | `menu-anchor-publish.client.spec.tsx` → `commits once per store notification while a closed portal menu republishes the same anchor` |
| 打开的 portal Menu，锚点元素不变，5 次 store 通知 | 8 次提交 | 5 次提交 | `menu-anchor-publish.client.spec.tsx` → `commits once per store notification while an open portal menu republishes the same anchor`（同时断言 portal 列表仍然渲染） |

被发布的锚点元素不渲染到任何 DOM 上，提交次数是这一差异唯一的可观测量，因此用例用 `Profiler` 统计提交次数，用 `useSyncExternalStore` 订阅仓库自己的 client store 来复现「store 通知同步重渲染菜单」这一路径。

**Test entries**:

- `npx vitest run packages/client/ui-primitives` —— 95 文件 / 2137 用例全过；其中新增 `tests/menu-anchor-publish.client.spec.tsx` 两个用例。
- `npx vitest run packages/client/ui-primitives/tests/menu-anchor-publish.client.spec.tsx` —— 2 用例全过。
- 负对照：把 `Menu.tsx` 换回 `origin/master` 后重跑上面这条命令 —— 2 用例失败，报错为 `expected 7 to be 5` 与 `expected 8 to be 5`。
- `pnpm run test:gui` —— 855 文件 / 15148 用例（15145 通过、2 跳过、1 失败）。失败的是 `packages/client/ui-sidebar-documentpreview/tests/document-preview-license-bundle.client.spec.ts`：它会调用 pnpm 准备 license bundle，在 `origin/master` 源码上同样失败，与本 PR 无关。
- `pnpm run lint` —— 0 错误；`pnpm run typecheck` —— 全过。
- 快照判断：菜单渲染结果不变（state 的值相同，只是不再重复写），无需新快照；本 PR 不改变任何模型可见内容。

## AI Usage

由 Claude Code 辅助实现：缺陷复核（对照 react-dom 19.3.1 源码确认 #185 的抛出点与嵌套更新计数规则）、修复方案与回归用例设计、测试与文档编写。

🤖 Generated with [Claude Code](https://claude.com/claude-code)
