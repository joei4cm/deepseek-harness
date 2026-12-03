<!-- Status: draft, not published. Target: Discussion #14793. Check for new comments before any authorized publication. -->

# 认领草稿（未发布）

我们接手。

# 中文回复草稿（未发布）

感谢报告，根因定位准确：`detectLineEndings` 只对前 4 KiB 采样取一个多数行尾，`restoreLineEndings` 再把它统一印到所有行上，因此混合行尾文件中未触碰的行也会被改写。我们按「逐行保留」落地了修复。

**改动**（`packages/fs/fs-local/src/fsio.ts`）：`readForEdit` 现在为每一行记录原始终止符（`\n`、`\r\n` 或末尾无终止符），`restoreLineEndings` 把编辑前后的 LF 规范化文本按行对齐后写回——先剥离公共首尾行，再对中段用 `diffArrays` 求最小编辑脚本；对齐耗时超过 250 ms 时退化为中段位置配对。规则：未改动的行保留其原始终止符；改动区内的新增行依次继承「被替换行的行尾 → 前一行已确定的行尾 → 全文件多数行尾」。`editText`、`patchText`、`moveFile` 共用此路径；多数行尾判定顺带从 4 KiB 采样改为全文件计数（只影响新增行的兜底风格）。统一行尾文件行为与之前完全一致，`before`/`after` 结果字段仍是 LF 规范化文本。

**与报告建议的差异**：行对齐没有手写 diff，而是复用仓库已有的 `diff` 包（`tool-fs` 同版本）；超时降级保证病态输入不会卡住写入。

**验证**：
- `fs-local` 包 5 个文件 223 项通过；新增用例覆盖报告用例（混合行尾编辑中间行后未触碰行逐字节保留）、少数风格行被编辑时保持原行尾、插入行继承周围风格、`replaceAll` 多区块独立还原、末尾无换行保留/新增、行内孤立 `\r`、对齐超时降级与空文件。
- 回归证明：暂存修复前代码后，新增的 `editText` 集成用例按预期失败（实际写出全 LF，未触碰的 `\r\n` 被改写）；恢复后全部通过。
- `fsio.ts`/`index.ts` 覆盖率 100%；`tsc -b` 与推送前 typecheck 通过；`test:docs` 21/21。
- 边界：无 GUI 变化故无 GIF；上游 CI 与评审尚未完成。分支：https://github.com/joei4cm/deepseek-harness/tree/fix/edit-mixed-line-endings

# English reply draft (unpublished)

Thank you for the report — the root cause is exactly right: `detectLineEndings` samples only the first 4 KiB for a single dominant style, and `restoreLineEndings` then stamps that style on every line, so untouched lines in a mixed-ending file get rewritten. We landed the fix as per-line preservation.

**Change** (`packages/fs/fs-local/src/fsio.ts`): `readForEdit` now records each line's original terminator (`\n`, `\r\n`, or none at EOF), and `restoreLineEndings` aligns the LF-normalized before/after texts by line before writing back — common head/tail lines are peeled first, then `diffArrays` computes a minimal edit script for the middle; if alignment exceeds 250 ms it degrades to positional pairing inside the changed middle. The rules: unchanged lines keep their exact original terminator; an inserted line inside a change region inherits the ending of the line it replaces, then the previously emitted line's, then the file's dominant style. `editText`, `patchText`, and `moveFile` share this path; the dominant style is now counted over the whole file instead of a 4 KiB sample (it only affects the fallback style for inserted lines). Uniform-ending files behave exactly as before, and the `before`/`after` result fields remain LF-normalized text.

**Difference from the report's suggestion**: the line alignment reuses the repository's existing `diff` package (same version `tool-fs` already uses) rather than a bespoke mechanism, and the timeout bound keeps pathological inputs from stalling the write.

**Verification**:
- The `fs-local` package passes 5 files and 223 tests; new cases cover the reported repro (untouched lines byte-preserved after editing a middle line of a mixed-ending file), an edited minority-style line keeping its own ending, inserted lines inheriting surrounding style, `replaceAll` change regions restoring independently, missing-trailing-newline preservation and addition, lone `\r` inside line text, the alignment-timeout fallback, and the empty file.
- Regression proof: with the fix stashed, the new `editText` integration case fails as expected (the file is written all-LF, rewriting untouched `\r\n`s); all pass with the fix restored.
- `fsio.ts`/`index.ts` coverage is 100%; `tsc -b` and the pre-push typecheck pass; `test:docs` 21/21.
- Boundary: no GUI change, so no GIF; upstream CI and review are still pending. Branch: https://github.com/joei4cm/deepseek-harness/tree/fix/edit-mixed-line-endings
