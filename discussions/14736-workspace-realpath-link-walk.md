<!-- Status: draft, not published. Target: Discussion #14736. Check for new comments before any authorized publication. -->

# 认领草稿（未发布）

我们接手。

# 中文回复草稿（未发布）

感谢详细报告和补丁。我们确认了关键点：`fs.promises.realpath` 与 `fs.realpath.native()` 同语义，底层走原生 final-path 查询；而 `fs.realpath` 回调是 JavaScript 链接遍历（`lstat`/`readlink`），不依赖 `GetFinalPathNameByHandleW`，正好覆盖 RaiDrive/Dokan 这类重定向卷。

分支没有采用词法 `resolve` 兜底，而是保留原生 `realpath` 优先：只有当它返回 `ENOENT` 且 `stat` 确认路径仍存在时，才回退到 `fs.realpath` 回调遍历。这样普通卷上的规范拼写、符号链接解析和已有 Workspace 记录不变；路径不存在仍抛出原始 `ENOENT`，非 `ENOENT` 失败不回退。新增 `paths.spec.ts` 覆盖原生成功、存在路径回退、缺失路径与非 `ENOENT` 四类；回退用例在修改前按预期失败。Workspace 包 89 项测试通过，构建 10/10、类型检查 5/5，推送前 typecheck 再次通过。

边界：本机没有 RaiDrive/Dokan 卷，未做真实 Windows 卷复现或 GUI 录制；Windows 平台矩阵与真实卷验证交由 CI/后续验证。分支：https://github.com/joei4cm/deepseek-harness/tree/fix/workspace-realpath-callback

# English reply draft (unpublished)

Thank you for the detailed report and patch. We confirmed the key point: `fs.promises.realpath` has the same semantics as `fs.realpath.native()` and uses the native final-path query, while the `fs.realpath` callback is JavaScript's link walk (`lstat`/`readlink`) and does not depend on `GetFinalPathNameByHandleW`, which covers redirector volumes such as RaiDrive/Dokan.

The branch does not use the lexical `resolve` fallback. It keeps native `realpath` first and only falls back to the `fs.realpath` callback walk when native realpath returns `ENOENT` and `stat` confirms the path still exists. That preserves the canonical spelling, symlink resolution, and existing Workspace records on normal volumes; a missing path still throws the original `ENOENT`, and non-`ENOENT` failures do not fall back. The new `paths.spec.ts` covers native success, fallback for an existing path, missing path, and non-`ENOENT` failure; the fallback case fails before the change. The workspace package passes 89 tests, build passes 10/10, typecheck passes 5/5, and typecheck passes again before push.

Boundary: this machine has no RaiDrive/Dokan volume, so there is no real Windows-volume reproduction or GUI recording; the Windows matrix and real-volume verification are left to CI/follow-up. Branch: https://github.com/joei4cm/deepseek-harness/tree/fix/workspace-realpath-callback
