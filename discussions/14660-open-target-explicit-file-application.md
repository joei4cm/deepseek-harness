# Discussion #14660 reply draft

## English

Confirmed and fixed on the client side. The split button's main half sent a bare `default` open whenever the preferred application was also the Host's default marker — so the label came from one MIME detector (gio's shared-mime-info globs) while the launch came from another (xdg-open's `file --mime-type`), and they disagree for types like Markdown. The primary click for a file now always carries the explicit application id, the same thing the menu already sent, so the label and the launch always agree. Directory targets are unchanged: their consumer maps both operations to the same target, and the explicit form would also record a preference it should not. The context menu's "open with default association" item is untouched — that is an explicit user choice of the OS association. Verified by updating the three specs that asserted the bare-default payload; the package's 124 tests pass with per-file 100% coverage. [Discussion #14660](https://github.com/deepseek-ai/deepseek-harness/discussions/14660)

## 中文

已确认并在客户端修复。分裂按钮的主按钮在首选应用恰为 Host 默认标记时发送裸 `default` 打开请求——标签来自一个 MIME 判定（gio 的 shared-mime-info glob），启动来自另一个（xdg-open 的 `file --mime-type`），两者对 Markdown 等类型结论不同。文件目标的主按钮现在总是携带显式应用 id，与菜单项一致，标签和启动始终吻合。目录目标不变：其消费者把两种操作映射到同一目标，且显式形式还会附带一次不应发生的偏好记录。上下文菜单的「默认应用打开」项不受影响——那是用户显式选择系统关联。验证：更新了三处断言裸 default 载荷的既有用例，包内 124 项测试通过、逐文件覆盖率 100%。[Discussion #14660](https://github.com/deepseek-ai/deepseek-harness/discussions/14660)
