## Motivation

上游 Discussion #14514 报告：DSH 在 `$DSH_HOME/.env` 配了代理时，会把 loopback 条目注入下发给子进程的 `NO_PROXY`，其中包含带方括号的 `[::1]`。Python httpx 把该条目解析成主机 `:` 端口 `1]`，`httpx.Client()` 在构造客户端时抛 `InvalidURL: Invalid port: ':1]'`——不需要真的用到代理，只要环境里有代理变量，任何使用 httpx 的子进程（MCP server，例如 DashScope 的 `SyncTransport`）就起不来。报告方给出的客户端矩阵与建议是：curl/requests/urllib3 只匹配裸写的 `::1`，httpx 遇方括号崩溃，Node 的 URL 解析需要方括号写法；建议去掉 `[::1]`、保留裸写的 `::1`。

Refs #14514

## Changes

**Interface changes**:

- 无新增导出的符号或配置键；下发给子进程的 `NO_PROXY` 值改变（下述 Behavior changes）。

**Behavior changes**:

- `dsh-http-proxy` 注入的 loopback 列表由 `['localhost', '127.0.0.1', '::1', '[::1]']` 改为 `['localhost', '127.0.0.1', '::1']`。裸写的 `::1` 是 curl、urllib3、requests 与 httpx 都能匹配的写法；带方括号的写法在这几个读取方那里匹配不到任何主机，还会让 httpx 在构造客户端时直接失败。
- 用户自己导出的 `NO_PROXY` 条目原样保留，包括 `[::1]`；本包自己的匹配器两种写法都接受，因此用户写的 `[::1]` 依然豁免该主机。Harness 自身的出站路由不变——它按主机而不是按列表条目绕过回环。
- **取舍（明确记录）**：Node 的环境代理支持按字面比较请求主机名，而 URL 里的 IPv6 字面量保留方括号，因此只有 `[::1]` 能豁免该目标。一条下发的字符串无法同时满足 httpx 与 Node 两个读取方，而带方括号的条目会让子进程根本起不来，故下发裸写条目。后果是：请求 `http://[::1]:…/` 的 Node 子进程现在会把该请求送进代理（请求 `localhost`、`127.0.0.1` 的流量在所有读取方那里依旧直连）。需要该路径直连的用户自行导出带 `[::1]` 的 `NO_PROXY`，Harness 会保留该条目。
- 文档：`dsh-http-proxy` README 双语更新（说明只下发裸写写法及其原因）；新增升级指南 `docs/upgrade-guide/v0.2.3-alpha.3/no-proxy-loopback-spelling/`（英/中），记录该值变化与 Node 取舍；新增 Agent Note `2026-11-29-published-no-proxy-loopback-spelling`（英/中），并把先前的出站代理策略 Note 中已过时的「列表同时携带两种写法」更新为当前事实并交叉链接。

**Module responsibilities and dependencies**:

| 包 | 职责 | 本 PR 的变化 |
|---|---|---|
| `dsh-http-proxy` | 解析出站代理策略、安装全局调度器、给子进程下发环境 | 改动：注入给子进程的 loopback 列表不再包含带方括号的 `[::1]` |
| `dsh-subprocess` | 启动子进程并构造其环境 | 不变，被依赖（子进程环境的断言随下发的值更新） |

依赖边：

- 无新增、无删除。`dsh-http-proxy` 与 `dsh-subprocess` 的运行时依赖均未变化
- 反向边：无

## Testing

**Test design**:

| 场景 | 改动前 | 改动后 | 覆盖测试 |
|---|---|---|---|
| 无用户 `NO_PROXY` 时下发的列表 | `localhost,127.0.0.1,::1,[::1]` | `localhost,127.0.0.1,::1` | `policy.spec.ts`：`injects the bare ::1 but never the bracketed spelling, which strict readers cannot parse` |
| 用户 `NO_PROXY=example.com` | `example.com,localhost,127.0.0.1,::1,[::1]` | `example.com,localhost,127.0.0.1,::1` | `policy.spec.ts`：`reads both schemes and merges loopback into the bypass list` |
| 用户已写 `localhost, 127.0.0.1` | 不重复注入 | `localhost,127.0.0.1,::1` | `policy.spec.ts`：`does not repeat a loopback entry the user already listed` |
| 用户自己写 `[::1]` | 保留 | 保留并追加裸写条目：`[::1],localhost,127.0.0.1,::1` | `policy.spec.ts`：`keeps a bracketed entry the user wrote, without injecting one itself` |
| 本包自己的匹配器 | 两种写法都豁免 | 不变 | `policy.spec.ts`：`bypasses a bracketed IPv6 form as well`（未改动） |
| 子进程收到的 `NO_PROXY` | 含 `[::1]` | `localhost,127.0.0.1,::1` | `subprocess/tests/egress.spec.ts`：`keeps a proxy the user set for another tool, and fills only a scheme they never named` |
| 安装到子进程环境的两处下发布局 | 含 `[::1]` | 裸写 | `http-proxy/tests/install.spec.ts`（两种大小写各一处断言） |

**Test entries**（本地运行，分支 `fix/no-proxy-bracketed-loopback` `77d1ee9b14`，基于 upstream `master` `841f76d3c5`；无 CI 证据——上游不接受外部 PR，分支在 fork）：

- `pnpm exec vitest run packages/util/http-proxy/tests packages/subprocess/subprocess/tests/egress.spec.ts --maxWorkers=2`：5 个测试文件、103 个测试全部通过。
- 覆盖率：`pnpm exec vitest run packages/util/http-proxy/tests --coverage --coverage.include='packages/util/http-proxy/src/**/*.ts' --maxWorkers=2`：98 个测试通过，改动源文件 `policy.ts` 覆盖率 100%（201 语句 / 124 分支 / 36 函数 / 168 行）。
- 外部实测（在本机运行真实工具，不使用 mock）：
  - Python httpx 0.29.0（uv venv）：`NO_PROXY='localhost,127.0.0.1,::1,[::1]'` 时 `httpx.Client()` 抛 `InvalidURL: Invalid port: ':1]'`；改为裸写 `::1` 后客户端正常构造。
  - Node 24.22.3 的环境代理矩阵（本地假代理 + `127.0.0.1` 与 `[::1]` 两个目标）：无 `NO_PROXY` 时两个目标都进入代理；`localhost,127.0.0.1` 时 v4 直连、v6 仍进代理；追加裸写 `::1` 后 v6 仍进代理；追加 `[::1]` 后 v6 直连。结论：Node 按字面比较带方括号的主机名，这正是本 PR 记录取舍的依据。
- `pnpm run doc-sync` 43/43（三个与本 PR 无关的本地未跟踪构建目录临时移出后复验，已原样恢复）；`pnpm run verify-upgrade-guides` 通过；`pnpm run verify-agent-note-format` 513 个 Note 全部合规；`pnpm run verify-agent-note-classification` 通过；`pnpm run verify-md-links` 3025 个文件通过；`pnpm run verify-doc-budgets` 通过；`verify-translation-pairing --write` 重录 http-proxy README、升级指南、新旧两个 Note 共四对配对，复验一致。
- `pnpm exec oxlint <改动文件>` 通过；`git diff --check` 通过；`pnpm run typecheck` 通过（推送钩子执行：host 聚合与 client 聚合检查共 5 项通过，推送成功）。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 复核 #14514 的失败链：注入 `[::1]` → httpx 解析成非法端口 → `Client()` 构造失败 → 子进程无法启动 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选定只下发裸写 `::1`；实测 Node 需方括号写法后，判定一条字符串无法同时满足两个读取方，并保留用户自写条目的退路 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 设计列表内容断言矩阵，并用真实 httpx 与真实 Node 24.22.3 环境代理矩阵实测取舍 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成常量与 JSDoc、测试断言、双语 README、升级指南、新旧 Agent Note 与配对重录 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
