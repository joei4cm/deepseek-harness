## Motivation

上游 Discussion #14508 报告：`dsh-deepseek-chat-import` 的 `streamEntries` 对超过 `maxEntryBytes` 的条目继续解压——`file.ondata` 里超限字节只计数不保留，但 fflate 的 `UnzipInflate` 会把条目剩余部分全部解压完，条目直到 `final` 才被 `sizeFailure` 拒绝。前置检查 `entrySizeError` 信任中央目录声明的大小，而声明值由压缩包控制。报告者的复现：8,339 字节、声明 1 字节的 ZIP 在 16 KiB 条目上限下膨胀到 8 MiB 才被拒绝；生产上限（256 MiB `maxEntryBytes`、`maxUploadBytes` 上传约束）下，恶意压缩包可让 Host 以约千倍于上传体积的 CPU 代价长时间忙于解压。

Refs #14508

## Changes

**Interface changes**:

None。无公开 API、配置键、事件或持久化格式变化。

**Behavior changes**:

- `streamEntries` 不再把 deflated 条目交给 fflate 的 `UnzipInflate` 整块解压，而是注册一个按原样转发压缩字节的解码器（`RawDeflateEntry`，仅 8 号方法），由扫描过程自己以 4 KiB 输入步长解压。条目产出一旦超过 `maxEntryBytes` 或其声明大小，解码器即被丢弃，剩余压缩字节只被消费、不再解压，条目照常经 `reject` 报告为超限/多产出。扫描仍遍历所有条目，后续条目照常交付。
- 条目级别的解压工作量由此从「条目实际膨胀大小」（无上限，仅受上传体积 × 压缩比约束）收敛为「上限或声明大小 + 一个 4 KiB 步长的最大膨胀（约 4 MiB）」。
- 行为披露：既超限又损坏的条目现在报告大小失败（更早可证实），而不是解压撞上损坏处后报告 cannot be decompressed；损坏先于超限出现时仍报告解压失败。这是报告错误的优先级变化，不是新错误。
- stored（0 号方法）条目与其他路径行为不变；`read()` 按名读取路径不变（其行为已在包 README 已知限制中记载）。
- 包 README 双语的「同步解压」已知限制条目改写为新的有界语义；`ExportArchive.stream` 与 `streamEntries` 的 JSDoc 契约同步更新。

**Module responsibilities and dependencies**:

None。未新增或删除包，未增删工作区包之间的运行时依赖，未转移包职责。

## Testing

**Test design**:

行为修复（资源上限），验证目标是新守卫的判定、相邻行为不变与错误优先级：

| 场景 | 改动前 | 改动后 | 覆盖测试 |
|---|---|---|---|
| 条目声明 16 字节、解压远超上限，损坏位于后续步长 | 解压撞上损坏，报告 `cannot be decompressed` | 在上限处停止解压，报告 `yields more than the N-byte entry limit`；之后的条目照常交付 | `stops inflating a bomb before its damaged tail and keeps streaming after it` |
| 超限但无损坏的条目 / 超过声明大小的条目 | 拒绝（消息同） | 拒绝（消息同），不再解压剩余部分 | 既有 `stops accumulating…` 两例（注释更新为步长语义） |
| 正常 deflated / stored / 空 / stored 空条目 | 交付 | 交付（不变） | 既有交付用例 + `delivers an empty entry as no bytes` 扩展 stored 空条目 |
| 条目解压流被截断（本地头声明偏大） | `cannot be decompressed` | 同（经收尾 push 的错误路径报告） | `reports an entry whose deflate stream is truncated` |
| 未知压缩方法条目 | 整包 `unreadable-archive` | 同（不变） | `rejects an archive whose entry uses an unknown compression method` |
| 损坏位于条目开头 | `cannot be decompressed` | 同 | 既有 damaged 两例 |

负向对照：把同一「晚期损坏 + 少报大小」的压缩包 fixture 送入改动前（upstream `master`）的 `streamEntries`，master 报告 `cannot be decompressed`（即它解压进了损坏处），修复后报告大小失败——证明新用例在 master 上失败、在修复后通过，即解压确实提前停止。

**Test entries**（本地运行，基于 upstream `master` `841f76d3c5`）:

- `pnpm exec vitest run packages/experimental/deepseek-chat-import --maxWorkers=2 --coverage --coverage.include='packages/experimental/deepseek-chat-import/src/archive.ts'`：9 个测试文件、148 个测试全部通过；`src/archive.ts` 语句/分支/函数/行覆盖率均为 100%（136/136、56/56、24/24、119/119）。
- 负向对照：`git show HEAD:…/archive.ts` 提取 master 版本，以同一 fixture 运行其 `stream()`，确认报告 `cannot be decompressed`（本地脚本，未入库）。
- 其他验证：`pnpm exec oxlint packages/experimental/deepseek-chat-import/src/archive.ts tests/archive.host.spec.ts tests/helpers/zip.ts` 通过；`git diff --check` 通过；`pnpm run typecheck` 通过（5/5）；`pnpm run doc-sync` 通过（43/43）；`pnpm run verify-translation-pairing --write packages/experimental/deepseek-chat-import/README.md` 重录配对。

快照波及面说明：本改动不触及工具 schema、系统提示或会话回放投影；deepseek-chat-import 的浏览器快照场景录制的是正常导入流程，错误路径行为仅对谎报大小或损坏的压缩包变化，因此无需快照更新（包内 9 个测试文件含客户端规格全部通过）。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 核对 #14508 报告并确认 `streamEntries` 的解压工作量无上限、fflate 同步 `UnzipInflate` 无中途终止点 |
| design 方案设计 | auto 模型自主 | 95% | Agent 决定注册原样转发解码器并由扫描自解压（4 KiB 步长、超限即弃），以 spiking 验证 fflate 契约后采用，否决整包中止方案（会误报后续会话） |
| testing 验收测试 | auto 模型自主 | 95% | Agent 以「晚期损坏炸弹」构造确定性回归用例并做 master 负向对照 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成解码器、步长解压、错误优先级、覆盖补齐与 README 双语更新 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
