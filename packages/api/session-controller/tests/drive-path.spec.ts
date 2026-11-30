import { describe, expect, it } from 'vitest'
import { normalizeDrivePath } from '../src/drive-path.ts'

describe('normalizeDrivePath', () => {
  it('reads a drive path that carries a stray leading slash as the drive path it names', () => {
    expect(normalizeDrivePath('/D:/repo/file.ts', 'win32')).toBe('D:/repo/file.ts')
    expect(normalizeDrivePath('/d:\\repo\\file.ts', 'win32')).toBe('d:\\repo\\file.ts')
  })

  it('keeps a path that already names its drive', () => {
    expect(normalizeDrivePath('D:/repo/file.ts', 'win32')).toBe('D:/repo/file.ts')
    expect(normalizeDrivePath('D:\\repo\\file.ts', 'win32')).toBe('D:\\repo\\file.ts')
  })

  it('keeps a path that names no drive', () => {
    expect(normalizeDrivePath('/repo/file.ts', 'win32')).toBe('/repo/file.ts')
    expect(normalizeDrivePath('/D:', 'win32')).toBe('/D:')
    expect(normalizeDrivePath('/D:repo', 'win32')).toBe('/D:repo')
    expect(normalizeDrivePath('', 'win32')).toBe('')
  })

  it('keeps every spelling on a POSIX Host', () => {
    expect(normalizeDrivePath('/D:/repo/file.ts', 'linux')).toBe('/D:/repo/file.ts')
    expect(normalizeDrivePath('/D:/repo/file.ts', 'darwin')).toBe('/D:/repo/file.ts')
  })
})
