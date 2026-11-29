# #14527 — fork 丢失默认 reasoningEffort（草稿，未发布）

Status: takeover claim and reply are NOT published. This draft waits for explicit per-discussion authorization naming #14527.

Scope: this reply covers only the fork path that drops the default `reasoningEffort`. The proposed merge semantics for `saveSelection`, the GUI selector write-back, and the diagnosable-error request are not addressed here.

## English

We traced the report against current `master` (`841f76d3c5`) and landed one fix on branch `fix/fork-default-reasoning-effort`.

On master, the GUI model selector already resolves and forwards `reasoningEffort` (`packages/client/ui-model-selection` → `selectModel` → `saveSelection`), and `apps/web/tests/model-menu-observer.e2e.ts` asserts that picking an effort row persists it, so the "selector save drops the effort" observation does not reproduce through the model menu on this revision; it was reported against 0.2.2-rc.5. `initializeDefaultModel` also carries the account model's default effort.

The remaining in-repository gap is Session fork. `SessionCommandController.fork` built the child's `agentOptions` from only `provider` and `model` of the default selection, while every other Agent creation path forwards the complete selection. When the forked source Session has no recorded `model/selection` or `request/header` event, the child falls back to those options and silently loses the configured effort; an endpoint that requires an explicit effort then rejects the first request. The fork now passes the complete default selection, matching the other creation paths. Sources that already recorded a selection are unaffected, because recorded choices take precedence over Agent options.

Evidence: a new `sessions.fork` spec forks a source with no recorded selection and asserts the child's `model.current()` carries the default effort; it fails on the pre-fix source with exactly that field missing and passes with the fix. The fork and model-selection specs pass (4 files, 77 tests), lint and whitespace checks pass, and the pre-push typecheck and run-gates aggregate pass. There is no CI on this branch because upstream accepts no external pull requests; the change is on our fork.

We did not change `saveSelection`'s replace semantics: omitting `reasoningEffort` removing the field is documented and pinned by tests, and turning it into a merge would keep a stale effort across a route change. We also did not add a provider-specific diagnostic for endpoints that require an explicit effort.

## 中文

我们对照当前 `master`（`841f76d3c5`）核对了报告，并在分支 `fix/fork-default-reasoning-effort` 上落地了一处修复。

在 master 上，GUI 模型选择器已经会解析并转发 `reasoningEffort`（`packages/client/ui-model-selection` → `selectModel` → `saveSelection`），且 `apps/web/tests/model-menu-observer.e2e.ts` 断言选择思考挡位后会持久化，因此"选择器保存丢失挡位"这一现象在该版本的模型菜单路径上无法复现；报告针对的是 0.2.2-rc.5。`initializeDefaultModel` 同样会携带账号模型的默认挡位。

仓库内剩余的缺口是 Session fork。`SessionCommandController.fork` 只用默认选择的 `provider` 和 `model` 构造子 Agent 的 `agentOptions`，而其余 Agent 创建路径都转发完整选择。当被 fork 的源 Session 没有记录过 `model/selection` 或 `request/header` 事件时，子 Session 会回退到这些 options，从而静默丢失配置的挡位；要求显式挡位的端点随后会拒绝首条请求。现在 fork 传入完整的默认选择，与其他创建路径一致。已记录选择的源 Session 不受影响，因为记录值优先于 Agent options。

证据：新增 `sessions.fork` 用例 fork 一个没有记录选择的源 Session，并断言子 Session 的 `model.current()` 携带默认挡位；在改动前源码上该用例如期只缺这一字段而失败，修复后通过。fork 与模型选择相关 spec 通过（4 个文件、77 个测试），lint 与空白检查通过，推送钩子的 typecheck 与 run-gates 聚合检查通过。该分支没有 CI，因为上游不接受外部 PR；改动在我们的 fork 上。

我们没有改动 `saveSelection` 的整体替换语义：省略 `reasoningEffort` 即移除该字段是文档化并有测试钉住的行为，改成合并语义会在切换路由时保留过期挡位。我们也没有为"端点要求显式挡位"增加针对特定提供商的诊断提示。
