# Discussion #14600 reply draft — unpublished

## English

We prepared a change on [`fix/acp-model-catalog-refresh`](https://github.com/joei4cm/deepseek-harness/tree/fix/acp-model-catalog-refresh). Existing ACP sessions refresh their configuration options when the credentials service changes, a credential reference changes, or the provider model catalog announces an update. The existing adapter update listener continues to refresh them.

Three focused tests check that each new event produces a configuration update containing a model option; the tests fail when the new listeners are removed. The ACP package suite passed 158 tests. The [staged description](https://github.com/joei4cm/deepseek-harness/blob/pr-descriptions/pr/103-acp-model-catalog-refresh.md) has the verification details. This evidence does not include an end-to-end test against a real provider.

## 中文

我们在 [`fix/acp-model-catalog-refresh`](https://github.com/joei4cm/deepseek-harness/tree/fix/acp-model-catalog-refresh) 准备了修改。凭据服务变化、凭据引用变化或提供方模型目录发出更新时，已打开的 ACP 会话会刷新配置选项；原有的 adapter 更新监听仍然生效。

三个针对性测试检查新增事件分别触发包含模型选项的配置更新；移除新增监听器后，这三个测试均失败。ACP 包测试通过 158 项。[待提交的变更说明](https://github.com/joei4cm/deepseek-harness/blob/pr-descriptions/pr/103-acp-model-catalog-refresh.md)列出了验证细节；目前没有真实提供方端到端测试证据。
