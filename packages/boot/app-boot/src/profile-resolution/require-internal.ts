/** Read Node internal modules through the access path available to this process. */

import { createRequire } from 'node:module'

/**
 * Read one Node internal module, preferring a runtime started with `--expose-internals`.
 * @param moduleId - internal module identifier to load
 * @returns the internal module exports
 */
export function requireInternal(moduleId: string): unknown {
  const require = createRequire(import.meta.url)
  if (process.execArgv.includes('--expose-internals')) {
    try {
      return require(moduleId)
    } catch {
      // Some runtimes accept the flag while keeping the requested internal module private.
    }
  }
  const addon = require('node-addon-require-builtin') as { requireBuiltin(moduleId: string): unknown }
  return addon.requireBuiltin(moduleId)
}
