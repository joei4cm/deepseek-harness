# #14503 — shared type aliases for repeated subtrees in `tools:sdk` (draft, unpublished)

Status: the one-line takeover claim was published upstream (discussioncomment-19984963); no substantive reply has been published, because the permission classifier denies substantive technical comments on upstream discussions. This reply stays an unpublished draft until the user authorizes posting for #14503 specifically.

## English

We took this (claim above) and landed the first half of your report on branch `fix/ptc-tools-sdk-shared-type-aliases` (based on upstream `master` `841f76d3c5`).

Your measurement was right about the cause: the generator inlines every tool's parameters and output schema in full, so a subtree that several tools share is copied once per occurrence. For the schedule roster that is the `TASK_SCHEMA` union with its seven branches — every branch carries the full `TASK_PROPERTIES` set, and `TARGET_SCHEMA` sits inside it — and it is the reason `ToolOutputMap` holds 81.5% of the section.

What we implemented is your optimization A, the lossless one: a subtree that several tools share is declared once as a `type SharedN` alias and named where it occurs. A subtree qualifies when it is aliasable (a `oneOf` node, or an object with at least one property), occurs at least twice across the rendered parameters and outputs, and renders at least 200 characters. The generated text becomes

```ts
type Shared1 = Shared2 | Shared4 | Shared5 | Shared6 | Shared7 | Shared8 | Shared9
type Shared3 = { kind: "session"; sessionId: string; } | { … } | { … }
```

with `schedule_create: Shared1;` in place of the copied union. The alias name follows first-occurrence order, so the text stays deterministic for a given tool set.

Two properties keep it lossless rather than merely smaller. First, the equivalence test between two subtrees is their canonical JSON text — keys sorted, but a property map keeps its order — so only subtrees that render the same members in the same order share an alias, and every occurrence keeps the type it had before. Second, no two aliases can reference each other: an alias body names another alias only where its own subtree carries that alias's content, and two finite subtrees cannot carry each other's content, so the emitted declarations are never recursive.

On the recorded schedule roster the section goes from 26,194 to 10,108 characters (−61%). End to end, the four recorded web prompts that carry the PTC SDK each shrink by 16,748 characters: `ptc-round` 58,781 → 42,033, `ptc-round-scoped` 58,654 → 41,906, `official-subagent-bundle` 60,172 → 43,424, `optional-string-editor` 61,628 → 44,880. Expanding the aliases back in those refreshed prompts reproduces the previous `ToolArgsMap` and `ToolOutputMap` member text exactly; the only difference is that an array item that used to read `({ … } | { … })[]` now reads `Shared4[]`, which is the same type.

One bound worth knowing: a subtree larger than 512 nodes is not searched for sharing. Without that bound, a deeply nested schema makes the canonical-key computation quadratic — the existing 5,000-level union case in our tests went from rendering in milliseconds to timing out — so the bound is what keeps the search linear in the schema.

Your optimization B, extracting the common fields of a `oneOf` into a shared object, is not in this change: it changes the generated types rather than only their layout, so it needs its own review. We would rather land A on its own and discuss B separately.

Evidence: `packages/core/tool-registry-ptc` passes 245 tests across 4 files, with `src/ts-types.ts` at 100% statement, branch, function, and line coverage (264/264, 146/146, 34/34, 230/230). The new cases cover the alias threshold from both sides, nested aliases, naming order, determinism, and the degradation path for a schema the unified boundary rejects; a negative control that raises the threshold until nothing is aliased fails exactly those alias cases. Typecheck (5/5) and doc-sync (43/43) pass; the package README's "What the model sees" paragraph states the alias behavior in both languages.

## 中文

我们已接手（见上方声明），并在分支 `fix/ptc-tools-sdk-shared-type-aliases`（基于 upstream `master` `841f76d3c5`）上落地了报告的前半部分。

你对成因的测量是准确的：生成器把每个工具的参数与输出 schema 完整内联展开，因此多个工具共用的一棵子树会被逐份复制。在 schedule 这组工具上，就是那个 7 分支的 `TASK_SCHEMA` 联合类型——每个分支都带着完整的 `TASK_PROPERTIES` 集合，`TARGET_SCHEMA` 又嵌在其中——这也是 `ToolOutputMap` 占整段 81.5% 的原因。

我们实现的是你的优化 A，也就是无损的那一半：多个工具共用的子树声明为一个 `type SharedN` 别名，在出现处引用。参与提取的子树需满足：可别名（`oneOf` 节点，或至少有一个属性的 object 节点）、在渲染出的参数与输出中出现至少两次、按缩进 0 渲染后不少于 200 个字符。生成的文本变成

```ts
type Shared1 = Shared2 | Shared4 | Shared5 | Shared6 | Shared7 | Shared8 | Shared9
type Shared3 = { kind: "session"; sessionId: string; } | { … } | { … }
```

原来整段复制的联合类型变成 `schedule_create: Shared1;`。别名按首次出现顺序命名，因此同一套工具的文本仍然确定。

有两点保证它是无损缩小，而不只是变小。第一，两棵子树是否相同，判定依据是它们的规范化 JSON 文本——键名排序，但属性表保留原顺序——所以只有渲染出相同成员、且成员顺序相同的子树才共用别名，每个出现位置拿到的类型与改动前一致。第二，两个别名不可能互相引用：别名体只在自身子树含有对方内容时才引用对方，而两棵有限子树不可能各自含有对方的内容，因此生成的声明绝不会递归。

在录制的 schedule 工具组上，该段从 26,194 字符降到 10,108 字符（−61%）。端到端看，四个带 PTC SDK 的录制 web 提示词各减少 16,748 字符：`ptc-round` 58,781 → 42,033，`ptc-round-scoped` 58,654 → 41,906，`official-subagent-bundle` 60,172 → 43,424，`optional-string-editor` 61,628 → 44,880。把刷新后提示词里的别名展开回去，`ToolArgsMap` 与 `ToolOutputMap` 的成员文本与改动前逐字一致；唯一差别是数组项原先写作 `({ … } | { … })[]`，现在写作 `Shared4[]`，类型相同。

有一条边界值得说明：节点数超过 512 的子树不参与共享搜索。没有这条边界，深层嵌套 schema 会让规范化键的计算退化为平方级——我们测试里那个 5,000 层联合类型的用例从毫秒级变成超时——因此这条边界正是搜索保持线性的原因。

你的优化 B（把 `oneOf` 的公共字段抽成共用对象）不在本次改动内：它改变的是生成的类型本身，而不只是排布，因此需要单独评审。我们更愿意先把 A 单独落地，B 另开讨论。

证据：`packages/core/tool-registry-ptc` 4 个测试文件、245 个测试全部通过，`src/ts-types.ts` 语句、分支、函数、行覆盖率均为 100%（264/264、146/146、34/34、230/230）。新增用例覆盖别名阈值的两侧、嵌套别名、命名顺序、确定性，以及统一 schema 边界拒绝时的降级路径；把阈值提高到不再产生别名的负向对照，恰好让这些别名用例失败。typecheck（5/5）与 doc-sync（43/43）通过；包 README 的「模型看到什么」段落已用双语说明别名行为。
