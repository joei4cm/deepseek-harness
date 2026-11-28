## Motivation

上游 Discussion #14503 报告：PTC mode 的 `tools:sdk` 代码生成器把每个工具的参数与输出 schema 逐字内联展开，同一棵子树在多个工具之间被完整复制多次。报告者在 schedule 工具上测得：4 个 schedule 工具的 `tools:sdk` 段落长 24,325 字符，其中 81.5% 落在 `ToolOutputMap`；根因是 schedule 工具的 `TASK_SCHEMA`（7 个 `oneOf` 分支）× 4 个工具 = 28 份 `TASK_PROPERTIES` 拷贝，`TARGET_SCHEMA` 更是被复制了 84 份。生成的提示词随工具数量线性膨胀，直接抬高每次请求的 token 成本。

Refs #14503

## Changes

**Interface changes**:

None。无公开 API、配置键、事件、提示词段名或持久化格式变化；`jsonSchemaToTs()` 的签名与输出逐字节不变。

**Behavior changes**:

- `renderToolsSdk()` 现在把多个工具共用的一棵子树提取为一个 `type SharedN` 别名：别名声明在代码块内 `type JsonValue = …` 之后、`declare class Image` 之前，出现该子树的位置改为引用别名。别名按首次出现顺序命名为 `Shared1`、`Shared2`……
- 选取规则：可别名的子树（`oneOf` 节点，或至少含一个属性的 object 节点）在整套工具的参数与输出中出现至少两次，且按缩进 0 渲染后不少于 200 个字符，才被提取。低于阈值的重复子树仍就地内联。
- 子树的等价判定使用其规范化 JSON 文本（键名排序，但属性表保留原有顺序），因此只有内容与成员顺序都相同的子树才会共用别名，每个出现位置拿到的类型与改动前一致。
- 节点数超过 512 的子树不参与别名搜索，使深层嵌套 schema 的搜索不会退化为平方级。
- `read_image` 的输出仍渲染为 `Image` 类，不参与别名统计；`cua` 的输出仍以前缀 `Image | ` 渲染。
- 包 README 双语的「模型看到什么」段落各补一句，说明共用子树成为 `Shared1` 类型别名。

**Module responsibilities and dependencies**:

None。未新增或删除包，未增删工作区包之间的运行时依赖，未转移包职责。

## Testing

**Test design**:

行为变化（提示词文本），验证目标是别名选取规则、别名与内联类型的等价性、以及确定性：

| 场景 | 改动前 | 改动后 | 覆盖测试 |
|---|---|---|---|
| 两个工具共享一棵渲染 ≥200 字符的子树 | 子树在两处完整内联 | 声明一次 `type Shared1 = …`，两处引用 `Shared1` | `declares a repeated subtree once and names it where it occurs` |
| 两个工具共享一棵渲染 <200 字符的子树 | 子树内联 | 子树仍内联，不产生别名 | `keeps a repeated subtree below the size threshold inline` |
| 别名展开后的类型文本 | 每处内联子树文本 | 与改动前逐字相同（除数组项括号，引用别名后不再需要） | `keeps the aliased type equivalent to the inline type`、`expands the aliases in the four refreshed prompts` |
| 多棵不同子树、输入顺序颠倒 | 无别名 | `Shared1`、`Shared2` 按首次出现顺序命名，输出逐字节一致 | `names aliases in first-occurrence order and stays deterministic` |
| 共享子树内部还含一棵共享子树 | 两层都内联 | 外层别名体引用内层别名（`inner: Shared2;`） | `nests one alias inside another` |
| 参数或输出 schema 不被统一 schema 边界接受 | 渲染为 `unknown` | 仍渲染为 `unknown`，且不进入别名统计 | `degrades a schema the unified boundary rejects`、`reads an object and an array that declare no members` |
| 5000 层嵌套的 `oneOf` 输出 | 渲染成功 | 渲染成功，搜索不超时 | `ptc.spec.ts` 的 `projects deeply nested output schemas into the PTC mode SDK without structured-clone recursion` |

负向对照：把共享别名阈值从 200 改为 100000000（等于关闭别名）后，`declares a repeated subtree once and names it where it occurs`、`names aliases in first-occurrence order and stays deterministic`、`nests one alias inside another` 三个新用例失败；改回阈值后全部通过——证明新用例确实在检测别名行为本身。

**Test entries**（本地运行，基于 upstream `master` `841f76d3c5`）:

- `pnpm exec vitest run packages/core/tool-registry-ptc/tests --maxWorkers=2 --coverage --coverage.include='packages/core/tool-registry-ptc/src/ts-types.ts'`：4 个测试文件、245 个测试全部通过；`src/ts-types.ts` 语句/分支/函数/行覆盖率均为 100%（264/264、146/146、34/34、230/230）。
- 负向对照：临时把 `SHARED_ALIAS_MIN_CHARS` 改为 100000000 重跑 `ts-types.spec.ts`，3 个别名用例失败（见上表），随后恢复常量。
- 等价性核对（本地脚本，未入库）：把四个刷新后提示词里的 `SharedN` 全部展开回正文，`ToolArgsMap` 与 `ToolOutputMap` 的成员文本与改动前逐字相同（`ptc-round` 的 31 个参数成员、31 个输出成员全部一致）；唯一差异是数组项原本写作 `({ … } | { … })[]`，改为别名引用后写作 `Shared4[]`，两者类型相同。
- 快照重录与回放：`pnpm run build:artifacts` 后 `DSH_SNAPSHOT=refresh pnpm exec vitest run --config vitest.web.config.ts apps/web/tests/ptc-round.e2e.ts apps/web/tests/official-subagent-bundle.e2e.ts apps/web/tests/standalone-string-editor.e2e.ts`，随后 `DSH_SNAPSHOT=refresh pnpm run test:snapshot snapshots/sdk/sdk.snapshot.ts` 与 `snapshots/session/headless.snapshot.ts`；再以默认模式重跑同样的三个 web 场景，21 个测试全部通过。
- 尺寸测量（提示词正文字符数）：
  - `snapshots/web/ptc-round`：58,781 → 42,033（−16,748，−28.5%）
  - `snapshots/web/ptc-round-scoped`：58,654 → 41,906（−16,748，−28.5%）
  - `snapshots/web/official-subagent-bundle`：60,172 → 43,424（−16,748，−27.8%）
  - `snapshots/web/optional-string-editor`：61,628 → 44,880（−16,748，−27.1%）
  - 仅 schedule 四个工具的 `tools:sdk` 段落（本地脚本，未入库）：26,194 → 10,108 字符（−61%）。
  - 30 个重录的提示词固定值合计减少 117,856 个字符。
- 其他验证：`pnpm exec oxlint packages/core/tool-registry-ptc/src/ts-types.ts packages/core/tool-registry-ptc/tests/ts-types.spec.ts` 通过；`git diff --check` 通过；`pnpm run typecheck` 通过（5/5）；`pnpm run doc-sync` 通过（43/43）；`pnpm run verify-translation-pairing --write packages/core/tool-registry-ptc/README.md` 重录配对。

快照波及面说明：本改动只影响 `tools:sdk` 段落的文本，不改工具 schema 本身。带 `system-prompt.expected.md` 固定值且正文含 `tools:sdk` 的 30 个快照目录（`snapshots/web` 4 个、`snapshots/sdk` 4 个、`snapshots/session` 22 个）全部重录；其余快照不含该段落，不受影响。回放时录制日志里的 `{{system}}` 占位符按实时提示词替换，录制输入无需改动。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 核对 #14503 报告的复制来源（`TASK_SCHEMA` 7 分支 × 4 工具），确认问题出在生成器逐字内联展开子树 |
| design 方案设计 | auto 模型自主 | 95% | Agent 决定以内容键（规范化 JSON）而非节点身份判定共用子树，并设定 200 字符与 512 节点两道阈值；明确只落地报告中的优化 A，优化 B（`oneOf` 公共字段抽取）另行评估 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 设计别名选取、嵌套别名、阈值内外、确定性与降级用例，并以关闭别名的阈值做负向对照 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成结构键、选取与循环证明、渲染替换、别名声明、README 双语更新与快照重录 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
