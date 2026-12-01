# Discussion #14674 reply draft

## English

Your diagnosis is right, and the profile you quoted is the one in the tree. `--ro-bind / /` makes the whole tree visible and `--tmpfs /tmp` then replaces the temp root with an empty tmpfs, so an installation mounted under `/tmp/.mount_<name><random>/` disappears inside the sandbox even though it exists and is executable on the host. The PTC runtime worker confines its own node executable, so in a packaged build every confined command fails before it runs anything.

The fix takes your first option and keeps the isolation of an empty `/tmp` for everything else:

- The bwrap profile appends one `--ro-bind <entry> <entry>` after `--tmpfs /tmp`, where `<entry>` is the directory directly under the temp root that holds the host runtime. For an AppImage that is `/tmp/.mount_<name><random>`, so the runtime stays visible read-only and the confined command can exec it.
- The entry is derived from the runtime path itself (`process.execPath` by default), so nothing new is configured and a runtime that lives outside the temp root — an extracted AppImage, or an installation under `/opt` — leaves the profile exactly as it was.
- `read-only` and `danger-full-access` are unchanged: the first never masked the temp root, the second does not use bwrap.

Scope notes: only the host runtime's own entry stays visible, so other programs under the temp root remain hidden — that limit is now stated in the provider README. Seatbelt and Landlock grant the host temp areas and need no equivalent change. Verification covers the profile argument sequence for runtime-inside, runtime-outside and read-only, the entry-name resolution, the provider's Linux argv, and a real bwrap process executing a runtime placed under `/tmp`; a negative control confirmed the new bind is load-bearing. [Discussion #14674](https://github.com/deepseek-ai/deepseek-harness/discussions/14674)

## 中文

你的诊断是对的，你引用的 profile 也正是仓库里的实现。`--ro-bind / /` 让整棵树可见，随后的 `--tmpfs /tmp` 又把临时根目录换成空的 tmpfs，因此挂载在 `/tmp/.mount_<name><random>/` 下的安装目录在沙箱内消失，尽管它在宿主上存在且可执行。PTC runtime worker 会把自己那个 node 可执行文件纳入受限执行，所以在打包形态下每条受限命令都在真正开始运行之前就失败。

修复采纳你的第一个方案，同时保留「空 `/tmp`」对其余内容的隔离：

- bwrap profile 在 `--tmpfs /tmp` 之后追加一条 `--ro-bind <条目> <条目>`，其中 `<条目>` 是临时根目录下直接包含宿主运行时的那个目录。对 AppImage 而言就是 `/tmp/.mount_<name><random>`，于是运行时保持只读可见，受限命令可以执行它。
- 该条目由运行时路径本身推导（默认取 `process.execPath`），不需要新增任何配置；运行时不位于临时根目录下时（解包运行的 AppImage，或装在 `/opt` 下的安装目录），profile 与改动前完全一致。
- `read-only` 与 `danger-full-access` 不变：前者本就不遮蔽临时根目录，后者不使用 bwrap。

范围说明：只有宿主运行时所属的那一个条目保持可见，临时根目录下的其他程序仍然不可见——该限制已写入提供方 README。Seatbelt 与 Landlock 都授予宿主临时区域，不需要等价改动。验证覆盖运行时位于临时根目录内、之外以及只读模式下的 profile 参数序列，条目名解析，提供方在 Linux 上的 argv，以及在真实 bwrap 进程中执行位于 `/tmp` 下的运行时；负向对照确认新增的绑定是承重项。[Discussion #14674](https://github.com/deepseek-ai/deepseek-harness/discussions/14674)
