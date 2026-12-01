/** Internal module access prefers an exposed runtime and keeps the addon fallback. */

import { afterEach, describe, expect, it, vi } from 'vitest'
import { requireInternal } from '../src/profile-resolution/require-internal.ts'

const harness = vi.hoisted(() => ({ require: vi.fn() }))

vi.mock('node:module', () => ({
  createRequire: () => harness.require,
}))

const originalExecArgv = process.execArgv

afterEach(() => {
  process.execArgv = originalExecArgv
  harness.require.mockReset()
})

describe('requireInternal', { concurrent: false }, () => {
  it('uses the addon when internals are not exposed', () => {
    process.execArgv = []
    const internal = { marker: 'internal' }
    const requireBuiltin = vi.fn(() => internal)
    harness.require.mockReturnValue({ requireBuiltin })

    expect(requireInternal('internal/test')).toBe(internal)
    expect(harness.require).toHaveBeenCalledExactlyOnceWith('node-addon-require-builtin')
    expect(requireBuiltin).toHaveBeenCalledExactlyOnceWith('internal/test')
  })

  it('requires the internal module directly when internals are exposed', () => {
    process.execArgv = ['--expose-internals']
    const internal = { marker: 'exposed' }
    harness.require.mockReturnValue(internal)

    expect(requireInternal('internal/test')).toBe(internal)
    expect(harness.require).toHaveBeenCalledExactlyOnceWith('internal/test')
  })

  it('falls back to the addon when an exposed runtime still rejects the internal module', () => {
    process.execArgv = ['--expose-internals']
    const internal = { marker: 'addon' }
    const requireBuiltin = vi.fn(() => internal)
    harness.require.mockImplementation((id: string) => {
      if (id === 'internal/test') throw new Error('not exposed')
      return { requireBuiltin }
    })

    expect(requireInternal('internal/test')).toBe(internal)
    expect(harness.require.mock.calls).toEqual([['internal/test'], ['node-addon-require-builtin']])
    expect(requireBuiltin).toHaveBeenCalledExactlyOnceWith('internal/test')
  })

  it('preserves the addon failure when no internal module is reachable', () => {
    process.execArgv = []
    const failure = new Error('unsupported runtime')
    harness.require.mockReturnValue({ requireBuiltin: () => { throw failure } })

    expect(() => requireInternal('internal/test')).toThrow(failure)
  })
})
