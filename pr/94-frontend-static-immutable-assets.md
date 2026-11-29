## Motivation

上游 Discussion #14513 指出：`dsh-host-frontend-static` 对所有非 index 文件发送 `cache-control: no-cache` 加弱 ETag，虽然正确，但每次加载都要为每个已哈希资源付出一轮条件请求；对高延迟路径（例如经隧道访问的手机）这是首屏后的主要往返成本。Vite 构建在 `assets/` 下输出的文件名已带内容哈希，URL 内容在该部署内不会变化，可以安全长缓存。

Refs #14513

## Changes

**Interface changes**:

- `@deepseek-ai/dsh-host-frontend-static` 新增可选配置 `immutableDirectories`：dist 相对目录列表，其中文件被视为内容寻址，响应 `cache-control: public, max-age=31536000, immutable`。缺省为空，既有配置与既有部署行为不变。

**Behavior changes**:

- `dsh-host-frontend-static` 对位于 `immutableDirectories` 目录内的文件，用 `public, max-age=31536000, immutable` 取代 `no-cache`；ETag 与 `If-None-Match` 的 304 语义不变，其余文件（index、dist 根文件、其他目录）仍为 `no-cache`。
- `dsh-web-app` 挂载 `frontend-static` 时传入前端构建的内容寻址目录 `assets`。
- `dsh-web-frontend`（`apps/web`）的品牌字体许可证文件改为按内容哈希命名，使 `assets/` 目录内所有文件都内容寻址。
- 不改变事件格式、SDK 或 Session 数据；不改动 `preview/` 的缓存策略——该目录包含固定名 `vfs-image.tar.gz`，不能整目录长缓存。

**Module responsibilities and dependencies**:

| 包 | 职责 | 本 PR 的变化 |
|---|---|---|
| `dsh-host-frontend-static` | 占据 webserver 回退席位，服务已构建前端 dist | 改动：新增 `immutableDirectories` 配置，并按目录选择缓存头 |
| `dsh-web-app` | Web 运行时组合：dist 服务、广告 URL、启动交接 | 改动：挂载 `frontend-static` 时传入 `assets` 内容寻址目录 |
| `dsh-web-frontend` | 前端构建产物（`apps/web`） | 改动：品牌字体许可证资源改为内容哈希命名 |

依赖边：

- 无新增、无删除
- 反向边：无

## Testing

**Test design**:

| 场景 | 改动前 | 改动后 | 覆盖测试 |
|---|---|---|---|
| 请求已配置内容寻址目录内文件 | `cache-control: no-cache` | `public, max-age=31536000, immutable`，ETag 不变 | `keeps a content-addressed directory in the browser for a year` |
| 请求该目录内嵌套文件 | `no-cache` | `immutable` | 同上 |
| 带 `If-None-Match` 的条件请求 | 304 + `no-cache` | 304 + `immutable`，ETag 不变 | 同上 |
| 请求目录外文件 / 仅前缀同名目录 | `no-cache` | 仍为 `no-cache` | 同上 |
| web-app 组合挂载 frontend-static | 未传该配置 | 传入 `assets` | `mounts the frontend server with the content-addressed directories of the frontend build` |
| 既有 frontend-static / web-app 用例 | 通过 | 继续通过 | `lets browsers revalidate every file except the index`、`web-app runtime glue` 等 |

**Test entries**（本地运行，分支 `fix/frontend-static-immutable-assets`，基于 upstream `master` `841f76d3c5`；无 CI 证据——上游不接受外部 PR，分支在 fork）：

- `NODE_OPTIONS='--max-old-space-size=4096' pnpm exec vitest run packages/host/frontend-static/tests/frontend-static.spec.ts packages/bundle/web-app/tests/frontend-static-mount.spec.ts packages/bundle/web-app/tests/web-app.spec.ts --maxWorkers=2`：3 个测试文件、31 个测试全部通过。
- 其他 `FrontendStatic` 消费者回归：`NODE_OPTIONS='--max-old-space-size=4096' pnpm exec vitest run packages/client/remote-connection/tests/root-page.host.spec.ts packages/api/gateway/tests/operator-connect.host.spec.ts --maxWorkers=2`：2 个文件、25 个测试通过。
- 负向对照：临时将 `serveStatic` 的缓存头固定为 `no-cache` 后运行 frontend-static 用例，新用例如期失败（`AssertionError: expected 'no-cache' to be 'public, max-age=31536000, immutable'`），随后恢复。
- `pnpm exec oxlint apps/web/vite.config.ts packages/bundle/web-app/src/index.ts packages/bundle/web-app/tests/frontend-static-mount.spec.ts packages/host/frontend-static/src/index.ts packages/host/frontend-static/tests/frontend-static.spec.ts` 与 `git diff --check` 通过。
- `pnpm run test:docs`：21 项文档门禁全部通过。
- `pnpm run typecheck`：5 项门禁全部通过。
- 前端构建：`NODE_OPTIONS='--max-old-space-size=4096' pnpm --filter @deepseek-ai/dsh-web-frontend run build` 成功（3.62s），产物中 `assets/` 全部为内容哈希名（含 `assets/fonts/Montserrat-OFL-hh1kIpco.txt`）。未运行 `build:preview`，因此未观察 `dist/preview/vfs-image.tar.gz`；该固定名文件正是 `preview/` 不纳入 `immutableDirectories` 的原因。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 从 #14513 的建议中只取 `assets/` 长缓存一项，并确认 `preview/` 与 index 不在范围内 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选择配置驱动的内容寻址目录，而非路径猜测或改预览镜像命名 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 新增目录缓存、组合挂载与既有回归用例，并以负向对照验证头部断言 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成配置、缓存头、web-app 挂载、许可证资源哈希与双语文档 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
