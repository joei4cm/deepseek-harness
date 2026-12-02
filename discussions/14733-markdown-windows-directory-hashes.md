<!-- Status: draft, not published. Target: Discussion #14733. Check for new comments before any authorized publication. -->

# 认领草稿（未发布）

我们接手。

# 中文回复草稿（未发布）

感谢报告。复现确认问题发生在 Markdown 文件链接解析器：它从首个 `#` 开始截断路径，因此 `X:\#foo\#bar\lessons\0005.html` 被解析成目录 `X:\`，预览随后提示不是普通文件。文件树使用组件编码地址，因此不受影响。

分支将 Windows 反斜杠路径的片段识别限制在最后一个路径分隔符之后：目录段中的字面 `#` 保留，文件名后的 `#L<n>`、普通 `#heading` 片段和既有行号解析继续有效。三个渲染回归用例在修复前均得到 `X:\`，修复后同文件 110 项测试通过；`test:gui` 通过 15,147 项（2 项跳过），构建 10/10、类型检查 5/5，推送前类型检查再次通过。分支：
https://github.com/joei4cm/deepseek-harness/tree/fix/markdown-windows-hash-directories

边界：本机没有真实 Windows Desktop 环境，尚未录制 GUI GIF 或验证 Windows 平台矩阵；该验证交由 CI。PR 描述已准备，但按本仓库现有流程先留在 fork 分支，未创建上游 PR。

# English reply draft (unpublished)

Thank you for the report. We reproduced the issue in the Markdown file-link parser: it truncates at the first `#`, so `X:\#foo\#bar\lessons\0005.html` becomes the directory `X:\`, which the preview then rejects as not a regular file. The file tree uses component-encoded addresses and is unaffected.

The branch limits fragment detection for Windows backslash paths to text after the last path separator. Literal `#` characters in directory segments are preserved, while trailing `#L<n>`, ordinary `#heading` fragments, and existing line-suffix parsing continue to work. All three rendering regressions returned `X:\` before the fix; after it, all 110 tests in the file pass. `test:gui` passed 15,147 tests (2 skipped), build passed 10/10, and typecheck passed 5/5, with typecheck passing again before push. Branch:
https://github.com/joei4cm/deepseek-harness/tree/fix/markdown-windows-hash-directories

Boundary: this machine has no real Windows Desktop environment, so no GUI GIF or Windows platform-matrix verification was performed locally; CI owns that coverage. A PR description is prepared, but it remains on the fork branch under this repository's current no-upstream-PR workflow.
