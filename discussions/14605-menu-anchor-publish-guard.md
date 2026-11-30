# #14605 — ui-primitives Menu：无依赖数组的锚点 effect 每次渲染都写 state（草稿，未发布）

Status: 认领评论已发布（2026-12-01）：https://github.com/deepseek-ai/deepseek-harness/discussions/14605#discussioncomment-20032445 ；本回复草稿未发布。

Scope: 本回复只覆盖 `packages/client/ui-primitives/src/client/Menu.tsx` 中外置锚点的发布路径：锚点元素不变时不再重复写 state。它不改变菜单的定位、可见性、焦点与键盘行为，也不涉及 React 版本、宿主应用的 store 实现或其他包的同类写法。

---

## English

**What we confirmed.** Your root-cause analysis holds, and the mechanism you describe matches React 19's source:

- The anchor effect in `Menu.tsx` has no dependency array and writes state on every run — `setExternalAnchor(null)` for a closed portal menu, `setExternalAnchor(element)` for an open one.
- The hint you quoted is React 19's own text for this pattern: *"This can happen when a component calls setState inside useEffect, but useEffect either doesn't have a dependency array, or one of the dependencies changes on every render."*
- Error #185 is thrown from `getRootForUpdatedFiber` once the nested-update counter passes 50, and React 19 increments that counter on every commit that leaves a Sync, InputContinuous, or Default update pending — the counting rule you described. We read the same code in react-dom 19.3.1.
- Your search matched ours. Scanning every dependency-less `useEffect`/`useLayoutEffect` under `packages/**` for an unconditional state setter leaves exactly one hit: `Menu.tsx`.

**What the fix does.** The effect writes the published element only when it differs from the published one:

```tsx
if (!open || !portal || anchorRef === undefined) {
  if (externalAnchor !== null) setExternalAnchor(null)
  return
}
const element = anchorRef.current
if (element !== externalAnchor) setExternalAnchor(element)
```

Everything after it is unchanged: the `anchor-name` property is still set on the element and restored on cleanup, and the element is still published when an external ref attaches later in the same commit or swaps its element, so a menu still positions itself against the anchor it was given.

**Verification.** We did not reproduce #185 itself — that needs your host app and a real streaming turn — so we measured what causes it: the commits a menu makes while a store notifies it. The fixture subscribes through `useSyncExternalStore` over this repository's own client store, which re-renders the menu synchronously, and counts the commits with a `Profiler`:

| menu | 5 store notifications, before | after |
|---|---|---|
| closed portal menu | 7 commits | 5 commits |
| open portal menu | 8 commits | 5 commits |

Both new specs fail against the pre-fix source with exactly those numbers and pass with the fix. `packages/client/ui-primitives` is green (95 files / 2137 tests), the GUI suite is green apart from one pre-existing failure in an unrelated package (a license-bundle spec that shells out to pnpm), and lint and typecheck pass.

One nuance worth stating, because it explains the ratio in your measurement: React absorbs a same-value `setState` without scheduling a commit while the fiber is idle, so the redundant write costs an extra commit only when the update cannot be absorbed — during a stream, that is most of the time. That is also why the fix removes commits rather than a multiple of them.

**Limit of this evidence.** Fork-only work: upstream takes reports here, not pull requests. The measurement is in jsdom on React 19.3.1, not in your application. We removed the extra commits the redundant write causes — the mechanism behind your error — but we did not reproduce #185 or the dropped session-controller updates here, and we did not run your host app.

---

## 中文

**已确认的事实。** 你的根因分析属实，你描述的机制也与 React 19 的源码一致：

- `Menu.tsx` 里的锚点 effect 没有依赖数组，每次运行都写 state——关闭的 portal Menu 写 `setExternalAnchor(null)`，打开的写 `setExternalAnchor(element)`。
- 你引用的那句提示正是 React 19 为这一模式给出的原文：*「This can happen when a component calls setState inside useEffect, but useEffect either doesn't have a dependency array, or one of the dependencies changes on every render.」*
- 错误 #185 由 `getRootForUpdatedFiber` 抛出：嵌套更新计数超过 50 即抛出；而 React 19 在每次「提交后仍留下 Sync/InputContinuous/Default 更新」的提交上把该计数加一——正是你描述的计数规则。我们在 react-dom 19.3.1 里读到的就是这段代码。
- 你的搜索与我们的一致：把 `packages/**` 下所有无依赖数组的 `useEffect`/`useLayoutEffect` 扫一遍、找出其中无条件调用 state setter 的写法，只剩 `Menu.tsx` 一处。

**修法。** effect 只在发布出去的元素与当前发布的元素不同时才写 state：

```tsx
if (!open || !portal || anchorRef === undefined) {
  if (externalAnchor !== null) setExternalAnchor(null)
  return
}
const element = anchorRef.current
if (element !== externalAnchor) setExternalAnchor(element)
```

其后的部分不变：元素上的 `anchor-name` 仍然照常设置并在清理时还原；外置 ref 在同一次提交后才接上、或换了一个元素时，锚点仍然会被重新发布，菜单仍然相对它给定的锚点定位。

**验证。** 我们没有复现 #185 本身——那需要你的宿主应用和一次真实的流式回合——因此改为测量导致它的东西：store 通知到来时菜单产生的提交次数。夹具通过 `useSyncExternalStore` 订阅本仓库自己的 client store（它会同步重渲染菜单），并用 `Profiler` 统计提交次数：

| 菜单 | 5 次 store 通知，改动前 | 改动后 |
|---|---|---|
| 关闭的 portal Menu | 7 次提交 | 5 次提交 |
| 打开的 portal Menu | 8 次提交 | 5 次提交 |

两个新增用例在修复前的源码上正是以这组数字失败，在修复后通过。`packages/client/ui-primitives` 全绿（95 文件 / 2137 用例）；GUI 套件除一个无关包里的既有失败（一个会调用 pnpm 的 license-bundle 用例）外全绿；lint 与 typecheck 通过。

有一点值得说明，因为它解释了你测量里的比例：React 在 fiber 空闲时会就地吸收同值的 `setState`，不额外排一次提交，所以这次重复写只有在更新无法被吸收时才会多出一次提交——而在流式过程中，这基本是常态。这也是为什么本修复消除的是「多出来的提交」，而不是它的若干倍。

**证据边界。** 仅 fork 工作：上游在此收报告而非 PR。测量在 jsdom + React 19.3.1 上完成，不是在你的应用里。我们消除的是这次重复写所导致的多余提交——也就是你那个错误的成因——但并未在此复现 #185 或被丢弃的 session-controller 更新，也没有运行你的宿主应用。
