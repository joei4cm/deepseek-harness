/**
 * Internal platform-profile builders for the local sandbox provider.
 *
 * @module @deepseek-ai/dsh-sandbox-local/profiles
 */

import { grantArgs as landlockGrantArgs } from '@deepseek-ai/node-addon-system/landlock-run'
import { workspaceWritableRoots, writableRoots } from '@deepseek-ai/dsh-sandbox'
import type { SandboxPolicy } from '@deepseek-ai/dsh-sandbox'

/**
 * The temp root the bwrap profile replaces with an ephemeral tmpfs.
 *
 * The profile spells the root literally, so the masked tree is this exact
 * path whatever `os.tmpdir()` reports.
 */
const MASKED_TEMP_ROOT = '/tmp'

/**
 * The masked temp root's entry that holds one path.
 *
 * An installation can live under the temp root — an AppImage mounts its
 * image there — so replacing the root with a tmpfs hides the host's own
 * runtime from the confined command.
 * @param path - absolute path to inspect.
 * @returns the entry path to keep visible, or undefined when the path is not under the masked root.
 */
export function maskedTempRootEntry(path: string): string | undefined {
  if (!path.startsWith(`${MASKED_TEMP_ROOT}/`)) return undefined
  const entry = path.slice(MASKED_TEMP_ROOT.length + 1).split('/')[0]
  return entry === '' ? undefined : `${MASKED_TEMP_ROOT}/${entry}`
}

/**
 * Build the bwrap profile arguments for one file-effect policy.
 * @param policy - file-effect policy to express as bwrap mounts.
 * @param runtimePath - the host runtime a confined command may have to exec;
 *   its entry under the masked temp root stays visible read-only.
 * @returns profile arguments before the trailing separator and command argv.
 */
export function bwrapProfileArgs(policy: SandboxPolicy, runtimePath: string = process.execPath): string[] {
  const args = ['--ro-bind', '/', '/', '--dev', '/dev', '--unshare-pid', '--proc', '/proc', '--die-with-parent']
  if (policy.mode === 'workspace-write') {
    args.push('--tmpfs', MASKED_TEMP_ROOT)
    for (const root of workspaceWritableRoots(policy)) args.push('--bind', root, root)
    // The masked root hides the host's own installation when it lives there,
    // and a confined command then cannot exec the runtime it was given.
    const runtime = maskedTempRootEntry(runtimePath)
    if (runtime !== undefined) args.push('--ro-bind', runtime, runtime)
  }
  return args
}

/**
 * Build the Landlock launcher grants for one file-effect policy.
 * @param policy - file-effect policy to express as Landlock allow-list grants.
 * @returns launcher grant arguments before the trailing separator and command argv.
 */
export function landlockProfileArgs(policy: SandboxPolicy): string[] {
  const readWrite = ['/dev/null']
  if (policy.mode === 'workspace-write') {
    readWrite.push('/tmp', ...workspaceWritableRoots(policy))
  }
  return landlockGrantArgs({ readOnly: ['/'], readWrite })
}

/** Quote one path as an SBPL string literal. */
function sbplString(path: string): string {
  return `"${path.replaceAll('\\', String.raw`\\`).replaceAll('"', String.raw`\"`)}"`
}

/**
 * Build the sandbox-exec arguments and SBPL profile for one policy. The
 * workspace-owned writable roots (workspace plus explicit extra directories)
 * come from the shared {@link writableRoots} helper (canonical, deduplicated)
 * so the Seatbelt grant and the in-process fs fence
 * (`@deepseek-ai/dsh-fs-sandbox`) can never drift apart; the helper adds the
 * documented Seatbelt temp areas.
 * @param policy - file-effect policy to express as an SBPL profile.
 * @returns sandbox-exec arguments before the trailing separator and command argv.
 */
export function seatbeltProfileArgs(policy: SandboxPolicy): string[] {
  const forms = ['(version 1)', '(allow default)', '(deny file-write*)', `(allow file-write* (literal ${sbplString('/dev/null')}))`]
  const roots = writableRoots(policy)
  if (roots.length > 0) {
    forms.push(`(allow file-write* ${roots.map(root => `(subpath ${sbplString(root)})`).join(' ')})`)
  }
  return ['-p', forms.join(' ')]
}
