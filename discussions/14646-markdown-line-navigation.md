# Discussion #14646 reply draft

## English

The chat link already passes the line number to the sidebar. The Markdown preview acknowledged it without scrolling because it had no source-line anchors. The local fix maps source lines to rendered blocks and loads subsequent pages when the target lies beyond the first page. A link to a line inside a paragraph lands on that paragraph. Line numbers include any leading YAML frontmatter. [Discussion #14646](https://github.com/deepseek-ai/deepseek-harness/discussions/14646)

## 中文

聊天中的链接已将行号传给侧边栏。Markdown 预览缺少源码行锚点，因此收到导航后没有滚动。本地修复将源码行映射到渲染块。目标行在后续页时，预览会继续加载。链接指向段落中的一行时，预览会定位到该段落，文件开头的 YAML frontmatter 也计入行号。[Discussion #14646](https://github.com/deepseek-ai/deepseek-harness/discussions/14646)
