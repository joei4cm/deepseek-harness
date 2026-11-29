# #14520 — XLSX ISO date cells (draft, unpublished)

Status: takeover claim and reply are NOT published. This draft waits for explicit per-discussion authorization naming #14520.

Scope: the reported numeric-serial shift was not reproduced on upstream `master` `841f76d3c5`; this branch addresses the independently reproduced ISO date cell failure.

## English

On upstream `master` `841f76d3c5`, a 1904 workbook with numeric date serial `44871` displays `2026-11-07` correctly. The cited `xlsx-archive.ts:174` is not present on that revision, so we could not confirm the proposed cause.

We did reproduce a related failure in the opposite direction: ExcelJS 4.4.0 reads an ISO date cell (`t="d"`) beginning with `2026` as numeric serial 2026. A date-formatted cell then displays `1905-07-18` in a 1900 workbook or `1909-07-19` in a 1904 workbook.

Fork branch `fix/excel-xlsx-iso-date-cells` restates these ISO values in the in-memory preview copy as serials in the workbook's date system before ExcelJS reads them. It leaves the source file unchanged and rejects the tested unreadable date values. The added tests cover both epochs, time and fractional seconds, offsets interpreted as wall-clock time, CDATA, and UTF-16 worksheet parts.

Local verification passed: 659 package tests, documentation gates, typecheck, lint, and the package bundle. Disabling the restatement made 9 of the 11 new tests fail. There is no upstream PR or CI result for the fork branch.

## 中文

在 upstream `master` `841f76d3c5` 上，1904 工作簿中的数值日期序列号 `44871` 正确显示为 `2026-11-07`。该版本不存在报告引用的 `xlsx-archive.ts:174`，因此无法确认所述根因。

我们复现了另一处相关问题，方向与报告相反：ExcelJS 4.4.0 将以 `2026` 开头的 ISO 日期单元格（`t="d"`）读成数值序列号 2026；日期格式单元格随之在 1900 工作簿显示为 `1905-07-18`，在 1904 工作簿显示为 `1909-07-19`。

Fork 分支 `fix/excel-xlsx-iso-date-cells` 在 ExcelJS 读取之前，将内存预览副本中的 ISO 日期改写为工作簿日期系统对应的序列号；源文件不变，测试覆盖的不可读取日期会被拒绝。新增测试覆盖两种纪元、时间和小数秒、按字面墙钟解释的时区偏移、CDATA 与 UTF-16 工作表部件。

本地验证通过：包内 659 个测试、文档门禁、typecheck、lint 和包构建。停用改写后，11 个新增用例中有 9 个失败。该 fork 分支没有上游 PR 或 CI 结果。
