import { beforeEach, describe, expect, it, vi } from 'vitest'

const nativeRealpath = vi.hoisted(() => vi.fn())
const stat = vi.hoisted(() => vi.fn())
const callbackRealpath = vi.hoisted(() => vi.fn())

vi.mock('node:fs/promises', () => ({ realpath: nativeRealpath, stat }))
vi.mock('node:fs', () => ({ realpath: callbackRealpath }))

import { realpathNormalize } from '../src/paths.ts'

type RealpathCallback = (error: NodeJS.ErrnoException | null, resolved: string) => void

function enoent(path: string): NodeJS.ErrnoException {
  return Object.assign(new Error(`ENOENT: no such file or directory, realpath '${path}'`), {
    code: 'ENOENT',
    path,
  })
}

describe('realpathNormalize', () => {
  beforeEach(() => {
    nativeRealpath.mockReset()
    stat.mockReset()
    callbackRealpath.mockReset()
  })

  it('uses the native realpath result when it resolves', async () => {
    nativeRealpath.mockResolvedValue('/native/workspace')

    await expect(realpathNormalize('/tmp/workspace')).resolves.toBe('/native/workspace')
    expect(nativeRealpath).toHaveBeenCalledWith('/tmp/workspace')
    expect(stat).not.toHaveBeenCalled()
    expect(callbackRealpath).not.toHaveBeenCalled()
  })

  it('falls back to the callback link walk when native realpath reports ENOENT for an existing path', async () => {
    nativeRealpath.mockRejectedValue(enoent('/tmp/workspace'))
    stat.mockResolvedValue({})
    callbackRealpath.mockImplementation((_path: string, callback: RealpathCallback) => {
      callback(null, '/resolved/workspace')
    })

    await expect(realpathNormalize('/tmp/workspace')).resolves.toBe('/resolved/workspace')
    expect(stat).toHaveBeenCalledWith('/tmp/workspace')
    expect(callbackRealpath).toHaveBeenCalledWith('/tmp/workspace', expect.any(Function))
  })

  it('keeps the native ENOENT when the path does not exist', async () => {
    const error = enoent('/tmp/missing')
    nativeRealpath.mockRejectedValue(error)
    stat.mockRejectedValue(enoent('/tmp/missing'))

    await expect(realpathNormalize('/tmp/missing')).rejects.toBe(error)
    expect(callbackRealpath).not.toHaveBeenCalled()
  })

  it('does not fall back for non-ENOENT realpath failures', async () => {
    const error = Object.assign(new Error('denied'), { code: 'EACCES' })
    nativeRealpath.mockRejectedValue(error)

    await expect(realpathNormalize('/tmp/workspace')).rejects.toBe(error)
    expect(stat).not.toHaveBeenCalled()
    expect(callbackRealpath).not.toHaveBeenCalled()
  })
})
