## Motivation

上游 Discussion #14565 报告：`JsonRpcLineTransport.close()` 只摘除输入监听并拒绝挂起的出站请求；此时仍在 `await` 处理器中的入站请求，其结果（或 `-32603` 错误）会在 `close()` 返回之后才写入输出流。类文档允许流的所有者在 `close()` 返回后结束输出流，因此这次迟到写入会以 `ERR_STREAM_WRITE_AFTER_END` 落在输出流上。

按当前 upstream `master` `841f76d3c5` 复核属实，且存在一个必须同时满足的约束：`dsh-sdk-jsonrpc-server` 的优雅停机契约要求 dispose 期间仍在途的请求把回复送达（`plugin-apply.spec.ts` 的「reports the signal that preceded runtime shutdown to a pending session/wait」用例断言 `harness.dispose()` 之后仍能收到 `session/wait` 的错误回复）。因此修复不能简单地在 `close()` 时丢弃在途回复——正确语义是「先让欠下的回复写完，再封口」。本 PR 把 `close()` 改为返回 Promise：detach + failPending 仍同步生效，在途入站 handler 的回复写完后才封口，此后传输不再写入任何内容。

Refs #14565

## Changes

**Interface changes**:

`JsonRpcLineTransport.close()` 签名从 `void` 变为 `Promise<void>`（返回的 Promise 永不 reject，幂等——重复调用返回同一个 drain 任务）。`flush()` 在 close 封口后直接 resolve（此时没有可等待的写入）。其余公开 API 不变。

**Behavior changes**:

- `close()` 的 detach 输入监听、拒绝挂起出站请求仍然同步发生；新增：等待所有在途入站请求 handler 的回复（结果帧或 `-32603` 错误帧）写完后才封口。在途集合为空时整个 close 仍是同步完成的。
- 封口后 `write()` 变为 no-op：`notify()`、迟到 handler 回复、`flush()` 的屏障写都不会再触碰输出流——这正是报告期望的「close() 之后传输不再写入」。
- 在途回复在 drain 期间保持可写：server shutdown 期间 `session/wait` 的错误回复照常送达（回归测试钉住）。
- 调用方适配：`dsh-sdk-jsonrpc-server` 的 effect 清理改为 `await transport.close()`（在 fiber 报告卸载完成前完成封口）；`dsh-sdk-client` 三处与 `dsh-subagent-codex` wire 一处改为 `void ...close()`（fire-and-forget，close 不 reject）；相关测试同步加 `void`/`await`。
- README（中英对照）两处 `close()` 契约描述同步更新。

**Module responsibilities and dependencies**:

| 包 | 职责 | 本 PR 的变化 |
|---|---|---|
| `dsh-sdk-protocol` | 行分隔 JSON-RPC 2.0 传输 | 改动：close 变为 drain-then-seal 的异步封口 |
| `dsh-sdk-jsonrpc-server` | SDK stdio 服务插件 | 适配：dispose 时 await close |
| `dsh-sdk-client` | 拉起并驱动运行时子进程的客户端 | 适配：三处 close 调用加 void |
| `dsh-subagent-codex` | Codex wire 传输封装 | 适配：close 调用加 void |

依赖边不变；无新增依赖。

**Compatibility and migration**: `close()` 的 Promise 永不 reject，对忽略返回值的既有调用方向后兼容（行为差异仅在「在途回复现在会被等待并送达，然后才封口」，这正是修复目标）。需要自行结束输出流的所有者应 `await close()`——README 与 JSDoc 已写明。

**How to validate this change**: 负对照先行——把 `src/transport.ts` 换回 `origin/master`，「封口后不再写入」用例失败（notify 在 close 后仍真实写出一帧）；恢复后全绿。

## Testing

- `pnpm exec vitest run packages/sdk packages/subagent/subagent-codex` —— 28 文件 / 579 用例全过；新增 3 个用例：在途 handler 的正常回复在 close resolve 前送达且帧内容正确、在途 handler 的 `-32603` 错误回复同样送达、封口后 notify/flush 均不再写入且 close 幂等。
- 覆盖率（`--coverage.include` 限定本包 src，跨 packages/sdk 全量跑）：语句/分支/函数/行 100%。
- `pnpm run lint` —— 0 错误；`pnpm run typecheck` —— 5 门全过；`pnpm run test:docs` —— 21 门全过（翻译配对重录）。
- `plugin-apply.spec.ts` 的 shutdown 用例（dispose 后仍收 `session/wait` 错误回复）在最终实现下通过——它是本次设计的关键约束，第一版「close 即丢弃在途回复」的实现曾使其超时失败，已据此改为 drain-then-seal。
- 快照判断：传输层封口时机不改变任何模型可见内容，无需新快照。

## AI Usage

由 Claude Code 辅助实现：缺陷复核、与 server shutdown 契约的冲突发现（第一版实现被既有用例证伪后改为 drain-then-seal）、测试与文档编写。

🤖 Generated with [Claude Code](https://claude.com/claude-code)
