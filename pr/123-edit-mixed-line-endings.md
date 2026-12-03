## Motivation

`dsh-fs-local` 的编辑路径把文件内容归一化为 LF 后，写回时只按「首次 4 KiB 采样的多数行尾」统一还原：混合 CRLF/LF 文件中未被编辑的行也会被改写行尾（报告中的 4 行文件编辑第 2 行后从 80 字节缩为 78 字节）。Refs #14793（Discussion）。

## Changes

**Interface changes**：`fsio.ts` 内部（经 `./src/*` 导出、仓库内无外部消费方）的 `readForEdit` 返回类型从 `{ content, lineEndings }` 变为 `EditSource { content, lineEndings, lineBreaks }`，新增导出类型 `LineBreak`；`restoreLineEndings` 签名改为 `(source, content, diffOptions?)`。`dsh-fs-local` 新增运行时依赖 `diff@^9.0.0`（`tool-fs` 已在使用同版本）。公开服务接口 `ctx.fs` 的 `editText`/`patchText`/`moveFile` 签名与结果字段不变。

**Behavior changes**：编辑、补丁、移动写回时逐行还原行尾——未改动的行保留其原始终止符（`\n`、`\r\n` 或末尾无终止符）；改动区内的新增行依次继承「被替换行的行尾 → 前一行已确定的行尾 → 全文件多数行尾」。行对齐先剥离公共首尾，再对中段用 `diffArrays` 求最小编辑脚本；对齐耗时超过 250 ms 时退化为中段位置配对（行尾仍按同一规则分配，不会丢行）。多数行尾的判定从「前 4 KiB 采样」改为全文件计数（平局仍取 LF），只影响新增行的兜底风格。统一行尾文件的行为与之前完全一致；`before`/`after` 结果字段仍是 LF 规范化文本，diff 展示不受影响。

**Module responsibilities and dependencies**：仅 `dsh-fs-local` 变化：`src/fsio.ts` 负责读入时记录逐行终止符与写回时按行对齐还原，`src/index.ts` 三个变更入口改为传入整个 `EditSource`；新增对外部包 `diff` 的运行时依赖（非 workspace 包，无反向边）。

**GUI evidence**：无界面变化，未嵌入 GIF。本改动是文件系统后端的字节级保真修复，用户可见结果由包级测试覆盖。

## Testing

**Test design**：

| 场景 | 修改前 | 修改后 | 覆盖 |
|---|---|---|---|
| 混合行尾文件编辑中间行（报告用例） | 少数行尾被改写为多数风格，未触碰行字节变化 | 未触碰行逐字节保留 | `filesystem.spec.ts` 新增 `preserves each untouched line ending in a mixed-ending file`；`fsio.spec.ts` 新增 `keeps every untouched line ending in a mixed-ending file` |
| CRLF 为主的混合文件中编辑 LF 行 | 该行被写成 CRLF | 该行保持 LF（继承被替换行行尾） | `fsio.spec.ts` 新增 `keeps the minority LF ending on an edited line of a CRLF-dominant file` |
| 统一 CRLF 文件插入新行 | 新行 CRLF | 不变（继承前一行/多数风格） | `fsio.spec.ts` 新增 `gives an inserted line the surrounding style in a uniform file` |
| `replaceAll` 跨多个区块 | 所有行尾统一化 | 每个区块独立继承各自被替换行的行尾，中间未改行不受影响 | `fsio.spec.ts` 新增 `preserves per-region endings across a replaceAll edit` |
| 文件末尾无换行 / 编辑新增末尾换行 | 由全局还原隐式决定 | 保留「无终止符」，编辑显式添加的终止符生效 | `fsio.spec.ts` 新增 `preserves a missing trailing newline and honors one the edit adds` |
| 行内孤立 `\r`（非 `\r\n` 一部分） | 作为文本保留 | 不变，仍作为文本保留 | `fsio.spec.ts` 新增 `keeps lone carriage returns inside line text` |
| 行对齐超时（`maxEditLength`/`timeout` 使 `diffArrays` 返回 `undefined`） | 无此路径 | 中段按位置配对，首尾公共行仍保留原行尾 | `fsio.spec.ts` 新增 `restores endings positionally when the line alignment gives up`（`maxEditLength: 0` 确定性触发） |
| 空文件 | — | 正常读写 | `fsio.spec.ts` 新增 `handles an empty file` |
| 统一 CRLF 往返、二进制/非法 UTF-8 拒绝、中止语义 | 原样 | 不变 | 既有 `readForEdit + restoreLineEndings` 与 `editText`/`patchText`/`moveFile` 用例全部保持通过 |

**Test entries**：

- 本地：`NODE_OPTIONS='--max-old-space-size=4096' pnpm vitest run packages/fs/fs-local --maxWorkers=2`：5 个文件、223 项通过、4 项跳过（平台相关）。
- 本地回归证明：将 `src/fsio.ts`、`src/index.ts`、`package.json` 暂存后运行新增的 `filesystem.spec.ts` 集成用例，按预期失败——实际写出 `alpha\nBETA\ngamma\ndelta\n`（未触碰的 `\r\n` 被改写为 `\n`），恢复修复后三个文件均通过。
- 本地：`pnpm vitest run packages/fs/fs-local --coverage --coverage.include='.../fsio.ts' --coverage.include='.../index.ts'`：语句/分支/函数/行均 100%。
- 本地：`pnpm exec tsc -b packages/fs/fs-local`：通过；推送时 lefthook 预推 typecheck 通过。
- 本地：`pnpm run test:docs`：21/21 门禁通过；README 双语已同步，配对 sidecar 用 `verify-translation-pairing --write` 重录。

上游 CI 与评审尚未完成。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 100% | AI 核实根因：4 KiB 采样的单一风格检测 + 全局还原，并确认 `editText`/`patchText`/`moveFile` 共用同一读写路径。 |
| design 方案设计 | auto 模型自主 | 100% | AI 选择逐行终止符保留 + `diffArrays` 行对齐 + 首尾剥离与超时降级，新增行按「被替换行→前一行→多数风格」继承。 |
| testing 验收测试 | auto 模型自主 | 100% | AI 覆盖报告用例、少数风格编辑行、插入继承、replaceAll 多区块、末尾换行、有界 `\r`、对齐超时降级与空文件。 |
| implementation 技术实现 | auto 模型自主 | 100% | AI 完成实现、新增 `diff` 依赖、测试、README 双语更新与 fork 分支推送。 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理评审意见。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
