/**
 * The local backend reads a Windows drive path that carries a stray leading
 * slash as the drive path it names, so a path a model spelled that way reaches
 * the file it means.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve, win32 } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { LocalFileSystem } from '../src/index.ts'
import { normalizeDrivePath } from '../src/drive-path.ts'

let dir: string
let ctx: Context
let fiber: Awaited<ReturnType<Context['plugin']>>

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'dsh-fs-drive-path-'))
  ctx = new Context()
  fiber = await ctx.plugin(LocalFileSystem, { cwd: dir })
})
afterEach(async () => {
  await fiber.dispose()
  await rm(dir, { recursive: true, force: true })
})

describe('normalizeDrivePath', () => {
  it('reads a drive path that carries a stray leading slash as the drive path it names', () => {
    expect(normalizeDrivePath('/D:/repo/file.ts', 'win32')).toBe('D:/repo/file.ts')
    expect(normalizeDrivePath('/d:\\repo\\file.ts', 'win32')).toBe('d:\\repo\\file.ts')
  })

  it('keeps a path that already names its drive, and one that names no drive', () => {
    expect(normalizeDrivePath('D:/repo/file.ts', 'win32')).toBe('D:/repo/file.ts')
    expect(normalizeDrivePath('/repo/file.ts', 'win32')).toBe('/repo/file.ts')
    expect(normalizeDrivePath('/D:', 'win32')).toBe('/D:')
    expect(normalizeDrivePath('', 'win32')).toBe('')
  })

  it('keeps every spelling on a POSIX Host', () => {
    expect(normalizeDrivePath('/D:/repo/file.ts', 'linux')).toBe('/D:/repo/file.ts')
    expect(normalizeDrivePath('/D:/repo/file.ts', 'darwin')).toBe('/D:/repo/file.ts')
  })
})

describe('LocalFileSystem path spelling', () => {
  it('resolves a drive path that carries a stray leading slash as the drive path it names', async () => {
    const fs = ctx.fs as LocalFileSystem
    fs.internals.platform = 'win32'
    const target = await fs.resolve('/D:/repo/file.ts')
    const expected = process.platform === 'win32'
      ? win32.resolve(dir, 'D:/repo/file.ts')
      : resolve(dir, 'D:/repo/file.ts')
    expect(target.displayPath).toBe(expected)
  })

  it.skipIf(process.platform === 'win32')('keeps the literal spelling on a POSIX Host', async () => {
    const fs = ctx.fs as LocalFileSystem
    const target = await fs.resolve('/D:/repo/file.ts')
    expect(target.displayPath).toBe('/D:/repo/file.ts')
  })

  it.runIf(process.platform !== 'win32')('stats a drive path that carries a stray leading slash as the drive path it names', async () => {
    await mkdir(join(dir, 'D:', 'repo'), { recursive: true })
    await writeFile(join(dir, 'D:', 'repo', 'file.ts'), 'content')
    const fs = ctx.fs as LocalFileSystem
    expect(await fs.lstat('/D:/repo/file.ts')).toBeUndefined()
    fs.internals.platform = 'win32'
    expect(await fs.lstat('/D:/repo/file.ts')).toMatchObject({ type: 'file' })
  })
})
