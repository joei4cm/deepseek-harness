## Motivation

Google Generative Language 拒绝无效 API key 时返回 HTTP 400 和结构化 `reason: API_KEY_INVALID`，而 pi-ai 适配器把含 400 的错误统一分类为 `INVALID_REQUEST`，导致认证失败被显示为请求参数错误。Refs #14824（Discussion）。

## Changes

**Interface changes**：无。没有新增或移除公开导出、配置键、环境变量、插件注册值或持久化格式。

**Behavior changes**：`classifyPiAiError()` 在通用 400 规则之前，将有效状态为 HTTP 400 且错误文本包含 JSON reason 字段 `"reason":"API_KEY_INVALID"` 的失败分类为 `AUTH`。该判断要求 400 状态，因此以 5xx 开头、仅在响应体中转述该标记的网关错误仍分类为 `SERVER`。`AUTH` 与 `INVALID_REQUEST` 均为不重试失败，重试次数不变。双语包 README 记录这一分类例外。

**Module responsibilities and dependencies**：无。只修改 `dsh-llm-pi-ai` 的终端错误分类、回归测试和双语 README；没有新增或移除 workspace 包、运行时依赖边或跨包职责。

**Existing test behavior**：既有测试描述的行为未改变。新增用例覆盖 Google 的 400 无效密钥响应、带空白的 JSON reason、普通 400、转述该标记的网关 500，以及缺少结构化 reason 的错误。

**GUI evidence**：无界面布局变化，未嵌入 GIF。错误分类结果由现有错误展示层消费；验证覆盖真实 pi-ai Google 协议适配器到 mock server 的请求路径。

## Testing

**Test design**：

| 场景 | 修改前 | 修改后 | 覆盖测试 |
|---|---|---|---|
| Google HTTP 400，body 含 `"reason":"API_KEY_INVALID"` | `INVALID_REQUEST` | `AUTH` | `classifies Google invalid-key HTTP 400 responses as AUTH`；`a Google 400 invalid key` |
| 带空白的 JSON reason 字段 | `INVALID_REQUEST` | `AUTH` | `a Google 400 invalid key with padded JSON` |
| 普通 HTTP 400 请求错误 | `INVALID_REQUEST` | 不变 | `a generic 400 request error`；既有 400 用例 |
| 网关 HTTP 500 转述无效密钥标记 | `SERVER` | 不变 | `a gateway 500 quoting an invalid key`；既有前导状态用例 |
| 非结构化文本提到 `API_KEY_INVALID`，或只有 API key 错误措辞 | `INVALID_REQUEST` | 不变 | `a non-JSON 400 quoting an invalid key`；`an unstructured API key error` |

**Test entries**（本地运行，分支 `fix/pi-ai-google-invalid-key-auth`，基于 upstream `master` `841f76d3c5`；分支已推送到 fork，上游不接受外部 PR，因此没有上游 CI）：

- 反向验证：临时恢复 upstream `stream.ts` 后运行新增测试，3 项按预期失败，均得到 `INVALID_REQUEST` 而非 `AUTH`；4 项控制用例仍通过。恢复修复后全部通过。
- `pnpm exec vitest run packages/llm/llm-pi-ai/tests/convert.spec.ts packages/llm/llm-pi-ai/tests/adapter.spec.ts`：2 个文件、161 项全部通过。
- `pnpm exec vitest run packages/llm/llm-pi-ai --maxWorkers=2`：25 个文件、541 项全部通过。
- `pnpm run test:docs`：21/21 门禁通过；双语 README 配对 sidecar 已重录。
- 资源约束通知前已启动的 `NODE_OPTIONS="--max-old-space-size=8192" pnpm run build` 完成：10/10 门禁通过。此后未再启动全量构建。
- 提交推送：pre-commit 的 lint、空白和翻译配对检查通过；pre-push 增量 typecheck 5/5 通过。

完整测试矩阵、覆盖率与平台验证交由 CI；本地未运行真实 Google API 请求。

## AI Usage

<!-- ai-declaration:start -->
[![AI-DECLARATION: auto](https://img.shields.io/badge/䷼%20AI--DECLARATION-auto-ede9fe?labelColor=ede9fe)](https://ai-declaration.md)

**AI declaration** ([v0.1.2](https://ai-declaration.md/en/0.1.2)): `auto`
<!-- ai-declaration:end -->

| 阶段 | 级别 | AI 参与度 | 决策记录 |
|:--|:--|--:|:--|
| breakdown 问题拆解 | auto 模型自主 | 95% | Agent 追踪终端错误分类，确认 Google 的 400 无效密钥响应进入通用请求错误分支 |
| design 方案设计 | auto 模型自主 | 95% | Agent 选定要求 400 状态与结构化 reason 同时成立，保留网关 5xx 的现有分类 |
| testing 验收测试 | auto 模型自主 | 95% | Agent 覆盖真实适配器路径与分类控制用例，并用 upstream 源码做反向验证 |
| implementation 技术实现 | auto 模型自主 | 95% | Agent 完成分类规则、回归测试、双语 README 与 fork 分支提交推送 |
| review 评审处理 | n/a 暂不适用 | — | 尚未处理任何评审意见。 |

🤖 Generated with [Claude Code](https://claude.com/claude-code)
