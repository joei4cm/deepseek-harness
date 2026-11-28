# #14508 — bounded inflation stops a lying archive entry early (draft, unpublished)

Status: the one-line takeover claim was published upstream (discussioncomment-19984853); no substantive reply has been published, because the permission classifier denies substantive technical comments on upstream discussions. This reply stays an unpublished draft until the user authorizes posting for #14508 specifically.

## English

We took this (claim above) and landed the work bound on branch `fix/deepseek-chat-import-bounded-inflation` (based on upstream `master` `841f76d3c5`).

Your analysis was exact: the early check trusts the central directory's declared sizes, and once a selected entry's data is handed to fflate's `UnzipInflate`, there is no point where the pass can stop the work — bytes past `maxEntryBytes` are counted but the decoder keeps inflating until the entry ends. The sync `UnzipInflate` has no terminate, and the `Unzip` reader keeps feeding the declared compressed bytes to the active decoder, so per-entry mid-stream termination is not reachable through fflate's public API.

The fix takes your first suggested shape, one level down: `streamEntries` registers a decoder that forwards one deflated entry's compressed bytes unchanged, and inflates them itself in 4 KiB input steps. Once an entry has yielded more than `maxEntryBytes` or the size it declares, the decoder is dropped; the entry's remaining compressed bytes are consumed without further inflation and the entry is reported through `reject` exactly as before. Per-entry work is now bounded to the limit (or the declared size) plus one step's maximum expansion (~4 MiB at deflate's ceiling ratio), instead of the entry's full inflated size. The pass still visits every entry and keeps streaming after a rejected one — we did not take the abort-the-pass alternative, because the importer would then report later conversations as missing from the export.

One behavior note, deliberate: an entry that is both oversized and damaged now reports the size failure — which is provable as soon as the limit is crossed — instead of decoding into the damage and reporting `cannot be decompressed`. Damage that appears before the limit is crossed is still reported as decompression failure. The per-archive total-inflated-bytes budget from your report is not included; with the per-entry bound, total work is the sum of accepted entries' bounded work, which is the work a legitimate archive of that shape requires anyway.

Evidence: `packages/experimental/deepseek-chat-import` passes 148 tests across 9 files, with `src/archive.ts` at 100% statement, branch, function, and line coverage (136/136, 56/56, 24/24, 119/119). The deterministic regression case is your scenario sharpened: a bomb that declares 16 bytes, inflates past the limit inside its first steps, and carries damage in a later step — upstream `master` reports `cannot be decompressed` (it inflated all the way into the damage), the fix reports the entry limit, which is how we know the inflation actually stopped early. Typecheck (5/5) and doc-sync (43/43) pass; the package README's "Synchronous inflation" limitation entry now states the bounded semantics in both languages.

## 中文

我们已接手（见上方声明），并在分支 `fix/deepseek-chat-import-bounded-inflation`（基于 upstream `master` `841f76d3c5`）上落成了工作量约束。

你的分析完全准确：前置检查信任中央目录声明的大小，而条目数据一旦交给 fflate 的 `UnzipInflate`，扫描就没有任何可以停手的时机——超过 `maxEntryBytes` 的字节只被计数，解码器却会解压到条目结束。同步 `UnzipInflate` 没有 terminate，`Unzip` 读取器也会把声明数量的压缩字节持续喂给活跃解码器，所以按条目中途终止在 fflate 公开 API 里做不到。

修复采用你建议的第一个方向，只是下移了一层：`streamEntries` 注册一个把 deflated 条目压缩字节原样转发的解码器，由扫描自己以 4 KiB 输入步长解压。条目产出一旦超过 `maxEntryBytes` 或其声明大小，解码器即被丢弃；剩余压缩字节只消费、不再解压，条目照旧经 `reject` 报告。每条目的解压工作量由此约束到上限（或声明大小）加一个步长的最大膨胀（deflate 上限比率下约 4 MiB），而不是条目的完整膨胀大小。扫描仍遍历所有条目，被拒绝条目之后的条目照常交付——我们没有采用中止整次扫描的备选方案，因为导入器会把后续会话误报为「导出中没有该文件」。

一个有意的行为说明：既超限又损坏的条目现在报告大小失败（越过上限即可证实），而不是解压撞上损坏后报告 `cannot be decompressed`；损坏先于超限出现时仍报告解压失败。你报告里提到的按压缩包总解压字节预算未包含在本次改动内；有了按条目约束，总工作量是各被接受条目有界工作量之和，也就是同等规模合法压缩包本来就要做的工作。

证据：`packages/experimental/deepseek-chat-import` 9 个测试文件、148 个测试全部通过，`src/archive.ts` 语句、分支、函数、行覆盖率均为 100%（136/136、56/56、24/24、119/119）。确定性回归用例是你的场景加强版：声明 16 字节、在最初几步就越过上限、损坏位于后续步长的炸弹——upstream `master` 报告 `cannot be decompressed`（它一路解压进了损坏处），修复后报告条目上限，以此证明解压确实提前停止。typecheck（5/5）与 doc-sync（43/43）通过；包 README 的「同步解压」已知限制条目已用双语改写为有界语义。
