import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readDesktopWindowState, restoreWindowBounds, writeDesktopWindowState } from '../src/window-state.ts'

const roots: string[] = []
function userData(): string {
  const root = mkdtempSync(join(tmpdir(), 'dsh-window-state-'))
  roots.push(root)
  return root
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
  vi.restoreAllMocks()
})

describe('Desktop window state', () => {
  it('round-trips normal bounds and the maximized flag', async () => {
    const root = userData()
    const state = { bounds: { x: 120, y: 80, width: 1600, height: 1000 }, maximized: true }
    expect(readDesktopWindowState(root)).toBeUndefined()
    await writeDesktopWindowState(root, state)
    expect(readDesktopWindowState(root)).toEqual(state)
    expect(JSON.parse(readFileSync(join(root, 'desktop', 'window-state.json'), 'utf8'))).toEqual(state)
  })

  it.each([
    '{',
    JSON.stringify({ bounds: { x: 0, y: 0, width: 0, height: 700 }, maximized: false }),
    JSON.stringify({ bounds: { x: 0, y: 0, width: 800, height: 700 }, maximized: 'yes' }),
  ])('ignores invalid saved state', (raw) => {
    const root = userData()
    mkdirSync(join(root, 'desktop'))
    writeFileSync(join(root, 'desktop', 'window-state.json'), raw)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(readDesktopWindowState(root)).toBeUndefined()
  })

  it('keeps the current window usable when saving fails', async () => {
    const root = userData()
    const file = join(root, 'not-a-directory')
    writeFileSync(file, 'file')
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await expect(writeDesktopWindowState(file, {
      bounds: { x: 0, y: 0, width: 800, height: 700 }, maximized: false,
    })).resolves.toBeUndefined()
    expect(console.warn).toHaveBeenCalledOnce()
  })

  it('clamps offscreen geometry and enforces minimum dimensions', () => {
    expect(restoreWindowBounds(
      { x: 3000, y: -2000, width: 2400, height: 1400 },
      { workArea: { x: 0, y: 0, width: 1920, height: 1080 } },
      { width: 520, height: 600 },
    )).toEqual({ x: 0, y: 0, width: 1920, height: 1080 })
    expect(restoreWindowBounds(
      { x: -3000, y: -2000, width: 100, height: 100 },
      { workArea: { x: -1920, y: -100, width: 1920, height: 1080 } },
      { width: 520, height: 600 },
    )).toEqual({ x: -1920, y: -100, width: 520, height: 600 })
  })
})
