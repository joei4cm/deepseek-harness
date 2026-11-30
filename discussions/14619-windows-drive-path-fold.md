# Discussion #14619 reply draft — unpublished

## English

We prepared a fix on [`fix/windows-drive-path-fold`](https://github.com/joei4cm/deepseek-harness/tree/fix/windows-drive-path-fold). On a Windows host, the local filesystem reads `/D:/repo/file.ts` as `D:/repo/file.ts`; desktop opening applies the same normalization before resolving the path. POSIX hosts keep the literal spelling.

Focused tests and the build pass on Linux with an injected Windows platform. We have not yet verified the behavior end to end on Windows. The [staged change description](https://github.com/joei4cm/deepseek-harness/blob/pr-descriptions/pr/101-windows-drive-path-fold.md) contains the test details.

## 中文

我们在 [`fix/windows-drive-path-fold`](https://github.com/joei4cm/deepseek-harness/tree/fix/windows-drive-path-fold) 准备了修复：Windows 主机上的本地文件系统将 `/D:/repo/file.ts` 按 `D:/repo/file.ts` 读取；桌面打开也在解析前做同样的处理。POSIX 主机保留路径的原始写法。

针对性测试和构建在 Linux 上通过，测试通过注入平台模拟 Windows；尚未在真实 Windows 环境完成端到端验证。[待提交的变更说明](https://github.com/joei4cm/deepseek-harness/blob/pr-descriptions/pr/101-windows-drive-path-fold.md)列出了测试细节。
