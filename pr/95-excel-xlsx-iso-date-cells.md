## Motivation

上游 Discussion #14520 报告：`date1904` 工作簿在侧栏表格预览里日期整体早 4 年，并给出根因（`xlsx-archive.ts:174` 对 `t="d"` 单元格减 1462）与修复方向。按当前 upstream `master` `841f76d3c5` 复核，该报告的数值序列号半边**不成立**：ExcelJS 会按工作簿纪元把数值日期序列号换算成 `Date`，因此 1904 工作簿里的序列号 `44871` 正确显示为 `2026-11-07`（被引用的 `xlsx-archive.ts:174` 在当前 master 上不存在）。但同一对比里确实存在一处真实缺陷，且方向与报告相反：ISO 8601 日期单元格（`t="d"`，openpyxl 等写入器会产出）被 ExcelJS 4.4.0 当作数字解析，再按工作簿纪元换算，于是 `2026-11-07` 显示为 1900 工作簿的 `1905-07-18`、1904 工作簿的 `1909-07-19`——恰好是报告者看到的「1909-07-19 = 序列号 2026 在 1904 纪元下的值」。本 PR 修复这处真实缺陷：在预览副本里把每个 ISO 日期单元格改写为其日期在工作簿自身纪元下的序列号，让 ExcelJS 走与数值单元格完全相同的路径。

Refs #14520

## Changes

**Interface changes**:

None。`XlsxPreviewArchive` 与新增的 `xlsx-dates.ts` 都是包内部模块；包的公开入口（`apply`/`Config`/注入面）不变。

**Behavior changes**:

- XLSX 预览副本在解析前，把每个 `t="d"`（ISO 8601）日期单元格的值改写为该日期在工作簿自身日期系统（1900 或 1904）下的序列号；改写发生在内存副本里，源文件字节与未改动的部件原样保留。
- 日期系统从包关系解析出的工作簿部件读取（`workbookPr/@date1904`）；工作表关系按 OPC 的 ASCII 大小写等价匹配，日期单元格支持 XML 命名空间前缀。
- ISO 值支持仅日期、墙钟时间、小数秒、时区后缀（按字面墙钟读取，因为序列号本身不带时区）以及写入器常见的 CDATA 包裹；带公式的日期单元格缓存结果同样被改写。
- 无法读作日期的 `t="d"` 值（如 `2026-02-30`、非 ISO 文本、空值）使预览以 `invalid` 失败，而不是显示一个文件从未声明的日期。
- 包根 `_rels/.rels` 此前不被关系遍历匹配（正则要求文件名至少一个字符），现在也会解析；因此缺少工作簿关系的包在副本阶段即以 `invalid` 失败，与 ExcelJS 自身的 `Expected one workbook relationship` 结果一致。
- 数值日期序列号、XLS、CSV/TSV 的行为不变。
- README（中英对照）补充说明日期单元格的两种写法与副本改写。

**Module responsibilities and dependencies**:

| 包 | 职责 | 本 PR 的变化 |
|---|---|---|
| `dsh-client-ui-sidebar-documentpreview` | 侧栏文档预览：XLSX/XLS/CSV/TSV 解析为 FortuneSheet 只读视图 | 改动：XLSX 预览副本新增 ISO 日期单元格改写与日期系统读取 |

依赖边：

- 无新增、无删除
- 反向边：无

## Testing

**Test design**:

| 场景 | 改动前 | 改动后 | 覆盖测试 |
|---|---|---|---|
| 1900/1904 工作簿中同一日期的数值序列号与 ISO 单元格 | 序列号正确，ISO 单元格显示编造的年份（1905-07-18 / 1909-07-19） | 两者都显示 `2026-11-07` | `reads one date from a serial and from an ISO cell in a %s workbook` |
| ISO 值带时间、小数秒、时区后缀或 CDATA 包裹 | 同上，且小数秒被静默丢弃 | 与等价数值序列号逐位一致，时区后缀按墙钟读取 | `reads an ISO cell that carries a time, a fraction, an offset, or a CDATA wrapper` |
| 字符串值里出现字面的 `<c t="d">` 元素 | —（改写不得误伤） | 字面文本原样显示，其后的 ISO 单元格仍正确 | `leaves a literal cell element inside a string value and reads the cells after it` |
| `t="d"` 单元格没有 `<v>` | — | 保持为空，其余单元格不受影响 | `leaves an ISO date cell that carries no value` |
| ISO 值不可读（`2026-02-30`、`1999-13-01`、非日期文本、空串） | 显示编造日期 | 预览以 `invalid` 失败 | `rejects an ISO date cell that states %o` |
| 工作表部件为 UTF-16LE/BE、带或不带 BOM | — | 与 UTF-8 结果完全一致 | `reads ISO date cells from %s worksheet parts` |
| 自闭合单元格紧邻 ISO 单元格 | —（正则配对不得错位） | ISO 单元格仍被改写 | `dateWorkbook` 的 A1 自闭合单元格 + 各用例 |
| 包关系中没有工作簿部件 | ExcelJS 报 `Expected one workbook relationship` | 副本阶段即报 `Missing XLSX workbook part`，同为 `invalid` | `rejects a package whose relationships name no workbook` |
| 既有 XLSX/XML/OPC 用例 | 通过 | 继续通过，且无 `t="d"` 的部件字节不变 | `excel-xml`、`excel-opc`、`excel-opening`、`excel-drawings`、`excel-convert`、`excel-formats` 等 |

**Test entries**（本地运行，分支 `fix/excel-xlsx-iso-date-cells`，基于 upstream `master` `841f76d3c5`；无 CI 证据——上游不接受外部 PR，分支在 fork）：

- 较早版本 `4f7b96a958`：`TMPDIR=<repo>/.artifacts/tmp NODE_OPTIONS='--max-old-space-size=4096' pnpm exec vitest run packages/client/ui-sidebar-documentpreview --maxWorkers=2`，60 个测试文件、659 个测试通过。本机 `/tmp` 空间不足，故使用上述临时目录。
- 后续边界修正 `22ea5fec04`：7 个 Excel 测试文件共 140 项通过、两个修改模块的语句/分支/函数/行覆盖率均 100%；随后增强命名空间端到端断言并单独复跑 `excel-epoch.client.spec.ts`，17 项通过。推送钩子的 5 项 typecheck 通过。
- 覆盖率（仅改动的两个模块）：`pnpm exec vitest run <上述 7 个 excel 规格> --coverage --coverage.include='.../xlsx-dates.ts' --coverage.include='.../xlsx-archive.ts' --maxWorkers=2`：语句、分支、函数、行均 100%。
- 负向对照：把 `xlsx-archive.ts` 的改写调用临时替换为不改写后运行 `pnpm exec vitest run packages/client/ui-sidebar-documentpreview/tests/excel-epoch.client.spec.ts --maxWorkers=2`，11 个用例中 9 个如期失败，首个失败显示 `m: '1905-07-18'`（期望 `m: '2026-11-07'`）；随后恢复修复并复跑通过。
- `pnpm exec oxlint packages/client/ui-sidebar-documentpreview/src/client/excel packages/client/ui-sidebar-documentpreview/tests/excel-epoch.client.spec.ts packages/client/ui-sidebar-documentpreview/tests/excel-xml.client.spec.ts` 与 `git diff --check` 通过。
- `pnpm run test:docs`：21 项文档门禁全部通过（含翻译配对，`README.i18n.yaml` 已用 `--write` 重录）。
- `pnpm run typecheck`：5 项门禁全部通过（编码改写去掉 Node 专用 `Buffer` 后复跑）。
- 包构建：`NODE_OPTIONS='--max-old-space-size=4096' pnpm --filter @deepseek-ai/dsh-client-ui-sidebar-documentpreview bundle` 成功；产物中不再有本模块引入的 Node 专用 API（`Buffer`/`swap16` 已改为纯 `Uint8Array` 编码，浏览器 Worker 可用）。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 复核 #14520 后判定其数值序列号根因在当前 master 不成立，转而确认并修复 ISO 日期单元格这一真实缺陷 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选择在预览副本里把 ISO 单元格改写为工作簿纪元序列号，而非改 ExcelJS 或在转换层猜测格式 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 新增 11 个用例覆盖两种纪元、时间/小数秒/时区/CDATA、自闭合与字面单元格、不可读值与 UTF-16，并以停用改写做负向对照 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成关系遍历扩展、ISO 解析与纪元换算、编码保留重写、双语 README 与全部本地验证 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
