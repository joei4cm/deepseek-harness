# #14511 — A workspace rename silently becomes an empty duplicate（第一项）(draft, unpublished)

Status: the one-line takeover claim on #14511 was **denied by the local permission classifier** (it now requires explicit per-discussion user authorization naming #14511), so neither the claim nor this reply has been published. This draft stays unpublished until the user authorizes posting for #14511 specifically.

## English

We took item 1 of this report and landed the fix on branch `fix/workspace-missing-directory-session-create` (based on upstream `master` `841f76d3c5`).

Your diagnosis was exact: `createAgent` in `dsh-api-session-controller` ends every new-Session path with `mkdir(cwd, { recursive: true })`, so a `session.create` naming a Workspace whose directory was renamed or deleted away silently rebuilt an empty directory at the old path — an empty twin with a working-looking Session walled inside it.

`SessionCommandController.create()` now checks the Workspace's own live `status()` (the Workspace package's uncached directory probe) after resolving the registration and before any Agent creation. A missing directory fails the request with a new typed error `session/workspace-directory-missing` whose message and details name the missing path; no directory is created. The Workspace record itself is not mutated, so moving the directory back still recovers it. Creation with an explicit `cwd` or the default directory keeps the existing directory-ensuring behavior.

Evidence: a new host spec boots a real `WorkspaceRegistry` over a real directory and uses the real Agent controller: the existing-directory case still creates and attaches, and the removed-directory case rejects with the new code, names the path, and leaves `existsSync` false. Removing the guard as a negative control reproduces your exact observation — the request fails for an unrelated reason and the empty directory exists again (the twin). The full `session-controller` suite passes (53 files, 1173 tests) with 100% coverage on the changed source; typecheck, doc gates, lint, and the bilingual README update (both languages now document the rejection) pass. Items 2 (Ungrouped membership) and 3 (re-pointing the default Workspace) of your report are not addressed by this branch.

## 中文

我们接手了本报告的第一项，并在分支 `fix/workspace-missing-directory-session-create`（基于 upstream `master` `841f76d3c5`）上落地了修复。

你的诊断是准确的：`dsh-api-session-controller` 的 `createAgent` 在所有新建 Session 路径的末尾执行 `mkdir(cwd, { recursive: true })`，因此在系统里把工作区目录改名或删除后，指明该工作区的 `session.create` 仍会在旧路径静默重建出一个空目录——一个「空孪生」，Session 看似正常地运行在里面，实际被墙在空目录中。

`SessionCommandController.create()` 现在在解析出工作区注册之后、进入任何 Agent 创建之前，先调用工作区自带的活检测 `status()`（Workspace 包的无缓存目录检查）。目录缺失时请求以新的类型化错误 `session/workspace-directory-missing` 失败，错误信息与 details 都指明缺失的路径；不创建任何目录。工作区记录本身不改动，把目录改回原名仍可恢复。显式 `cwd` 或默认目录的创建保持原有的目录保障行为。

证据：新增 host spec 用真实的 `WorkspaceRegistry` 与真实目录、真实 Agent 控制器验证——目录存在时照常创建并挂接；目录被删除后以新错误码拒绝、信息含路径、且 `existsSync` 保持 false。作为负向对照移除守卫后，正好复现你观察到的现象：请求因无关原因失败，而空目录重新出现（空孪生）。`session-controller` 全量测试通过（53 个文件、1173 个测试），改动源文件覆盖率 100%；typecheck、文档门、lint 与 README 双语更新（两种语言均已写明该拒绝行为）通过。你报告的第二项（Ungrouped 归属）与第三项（默认工作区改指向）不在本分支范围内。
