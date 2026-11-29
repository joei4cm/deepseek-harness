# #14513 — hashed assets 长缓存（草稿，未发布）

Status: takeover claim and reply are NOT published. This draft waits for explicit per-discussion authorization naming #14513.

Scope: this reply covers only the hashed-asset caching suggestion. It does not change the rendered index, the dist root files, or the `preview/` directory, whose packed VFS image keeps a fixed name and therefore cannot be cached immutably.

## English

We took the caching suggestion and landed it on branch `fix/frontend-static-immutable-assets`, based on upstream `master` `841f76d3c5`.

`dsh-host-frontend-static` sent `cache-control: no-cache` plus a weak ETag for every non-index file. That stays correct, and it stays the default, but a content-addressed file does not need a conditional request on every load: its name changes when its content changes, so the server can tell the browser to keep it for a year. The plugin now accepts an optional `immutableDirectories` config and answers a file in one of those directories with `cache-control: public, max-age=31536000, immutable` instead of `no-cache`. The ETag and the empty 304 are unchanged, and every file outside the configured directories keeps revalidating. `dsh-web-app` passes the frontend build's `assets` directory; the default stays empty, so another deployment is unaffected until it declares its own content-addressed directories.

Two boundaries are deliberate. The rendered index and the dist root files keep no cache headers, because the index is rendered per Peer. `preview/` is not configured, because that directory also carries `dist/preview/vfs-image.tar.gz` under a fixed name; marking the whole directory immutable would keep a stale packed image after a rebuild.

We also made one build-output change so the claim holds for the whole directory: `apps/web` emitted `assets/fonts/Montserrat-OFL.txt` under a fixed name, which would have been the one file in `assets/` that could change content without changing its name. The brand-font license asset now carries a content hash like every other file there, and a frontend build shows every `assets/` file content-named.

Evidence: the new real-composition case asserts the immutable header for a configured file and a nested file, asserts the 304 keeps the same policy and ETag, and asserts that a file outside the directory — including one whose directory merely starts with the configured name — keeps `no-cache`. A second case pins the `assets` value the web-app bundle passes. Both new cases pass, the surrounding frontend-static and web-app suites pass (31 tests), the other `FrontendStatic` consumers pass (25 tests), the documentation gates pass, and the repository typecheck passes. As a negative control, forcing the header back to `no-cache` fails the new case exactly on the immutable assertion. There is no CI on this branch because upstream accepts no external pull requests; the change is on our fork.

## 中文

我们接手了该缓存建议，并在分支 `fix/frontend-static-immutable-assets`（基于 upstream `master` `841f76d3c5`）上落地。

`dsh-host-frontend-static` 此前对所有非 index 文件发送 `cache-control: no-cache` 加弱 ETag。这一默认行为保持不变且依然正确，但内容寻址文件不需要每次加载都做条件请求：文件名随内容变化，服务端可以直接让浏览器保留一年。该插件现在接受可选配置 `immutableDirectories`，对位于这些目录内的文件以 `cache-control: public, max-age=31536000, immutable` 取代 `no-cache`。ETag 与空 304 不变，配置目录之外的文件仍逐次重新验证。`dsh-web-app` 传入前端构建的 `assets` 目录；默认仍为空，因此其他部署在自己声明内容寻址目录前不受影响。

两条边界是刻意保留的：渲染出的 index 与 dist 根文件仍不带缓存头，因为 index 是按 Peer 渲染的；`preview/` 未纳入配置，因为该目录还包含固定名的 `dist/preview/vfs-image.tar.gz`，整目录标记 immutable 会在重新构建后保留过期的打包镜像。

为了让该结论对整个目录成立，我们同时改了一处构建产物：`apps/web` 此前以固定名 `assets/fonts/Montserrat-OFL.txt` 输出品牌字体许可证，它会是 `assets/` 里唯一一个内容变化而名字不变的文件。该许可证资源现在与目录内其他文件一样带内容哈希，前端构建显示 `assets/` 下全部文件均为内容寻址命名。

证据：新增真实组合用例断言已配置文件与其嵌套文件得到 immutable 头，断言 304 仍带相同策略与 ETag，并断言目录外文件——包括仅前缀同名的目录——仍为 `no-cache`；另一用例固定 web-app 组合传入的 `assets`。两个新用例通过，周边 frontend-static 与 web-app 套件通过（31 个测试），其他 `FrontendStatic` 消费者通过（25 个测试），文档门禁通过，仓库 typecheck 通过。作为负向对照，把缓存头强制改回 `no-cache` 会使新用例恰好在 immutable 断言上失败。该分支没有 CI，因为上游不接受外部 PR；改动在我们的 fork 上。
