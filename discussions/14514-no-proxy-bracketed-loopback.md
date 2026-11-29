# #14514 — NO_PROXY loopback injection writes "[::1]", crashing Python httpx（draft, unpublished）

Status: the one-line takeover claim on #14514 needs explicit per-discussion user authorization naming #14514, so neither the claim nor this reply has been published. This draft stays unpublished until the user authorizes posting for #14514 specifically.

## English

We took this report and landed the fix on branch `fix/no-proxy-bracketed-loopback` (based on upstream `master` `841f76d3c5`).

Your diagnosis was exact, and we reproduced both halves of it locally: with `NO_PROXY=localhost,127.0.0.1,::1,[::1]`, Python httpx 0.29.0 raises `InvalidURL: Invalid port: ':1]'` while it constructs `httpx.Client()`, so an httpx-based MCP server never starts; with the bare `::1` the client constructs normally. The injected loopback list is now `['localhost', '127.0.0.1', '::1']` — the bracketed spelling is gone, as you suggested.

One measured trade-off, because your client matrix is the right place to see it: Node's environment-proxy support compares the request hostname literally, and a URL keeps the brackets around an IPv6 literal, so only `[::1]` exempts that target. On Node 24.22.3 we measured a child fetching `http://[::1]:…/` reaching the proxy with the bare entry and connecting directly with the bracketed one. One published string cannot satisfy httpx and Node at once, and the bracketed entry is the one that stops a child from starting, so the bare entry is published: a Node child that requests an IPv6 loopback literal now routes that request through the proxy. Requests to `localhost` and `127.0.0.1` still bypass in every reader. If you need the IPv6 loopback path direct, export your own `NO_PROXY` with `[::1]` — the harness keeps the entries you wrote and adds its own beside them.

Everything else is unchanged: the harness's own routing bypasses loopback by host, not by list entry, and a `NO_PROXY` you exported keeps its own entries, bracketed or not.

Evidence: the http-proxy and subprocess suites pass (5 files, 103 tests) with 100% coverage on the changed source; the published list's contents are asserted directly, including that it never gains a bracketed entry again; typecheck, the documentation gates, lint, the bilingual README update and a new upgrade guide all pass. There is no CI on this branch — upstream accepts no external pull requests, so the change lives on our fork.

## 中文

我们接手了这份报告，并在分支 `fix/no-proxy-bracketed-loopback`（基于 upstream `master` `841f76d3c5`）上落地了修复。

你的诊断是准确的，本地复现了两半：在 `NO_PROXY=localhost,127.0.0.1,::1,[::1]` 下，Python httpx 0.29.0 在构造 `httpx.Client()` 时抛出 `InvalidURL: Invalid port: ':1]'`，基于 httpx 的 MCP server 因此起不来；改成裸写 `::1` 后客户端正常构造。注入的 loopback 列表现在是 `['localhost', '127.0.0.1', '::1']`——按你的建议去掉了带方括号的写法。

有一处经过实测的取舍，你的客户端矩阵正好能看出它：Node 的环境代理支持按字面比较请求主机名，而 URL 里的 IPv6 字面量保留方括号，因此只有 `[::1]` 能豁免该目标。在 Node 24.22.3 上实测，请求 `http://[::1]:…/` 的子进程在列表只有裸写条目时会走到代理，在列表带方括号条目时则直连。一条下发的字符串无法同时满足 httpx 与 Node，而带方括号的条目恰恰会让子进程根本起不来，因此下发裸写条目：请求 IPv6 回环字面量的 Node 子进程现在会把该请求送进代理。请求 `localhost` 与 `127.0.0.1` 的流量在所有读取方那里依旧直连。如果你需要 IPv6 回环这条路径直连，自行导出带 `[::1]` 的 `NO_PROXY` 即可——Harness 会保留你写下的条目，并在其后补上自己的条目。

其余行为不变：Harness 自己的路由按主机而不是按列表条目绕过回环；你导出的 `NO_PROXY` 原样保留，是否带方括号都一样。

证据：http-proxy 与 subprocess 的测试全部通过（5 个文件、103 个测试），改动源文件覆盖率 100%；下发的列表内容被直接断言，包括它不会再次长出带方括号的条目；typecheck、文档门禁、lint、README 双语更新与新增的升级指南均通过。该分支没有 CI——上游不接受外部 PR，改动在我们的 fork 上。
