/** Desktop main-window geometry persisted independently of Host settings. */
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { writeFileAtomic } from '@deepseek-ai/dsh-atomic-write'
import { z } from 'zod'

const integer = z.number().int()
const boundsSchema = z.object({
  x: integer,
  y: integer,
  width: integer.positive(),
  height: integer.positive(),
})
const stateSchema = z.object({ bounds: boundsSchema, maximized: z.boolean() })

/** A normal window rectangle in Electron's desktop coordinate units. */
export type WindowBounds = z.infer<typeof boundsSchema>
/** Geometry restored at startup; the maximized flag is applied after creation. */
export type DesktopWindowState = z.infer<typeof stateSchema>

/** A display area that can contain restored geometry. */
export interface WindowDisplay {
  readonly workArea: WindowBounds
}

function windowStatePath(userData: string): string {
  return join(userData, 'desktop', 'window-state.json')
}

/**
 * Read saved geometry, falling back to the default when the file is absent or invalid.
 * @param userData - Electron userData directory.
 * @returns Validated geometry, or undefined without a usable saved state.
 */
export function readDesktopWindowState(userData: string): DesktopWindowState | undefined {
  try {
    const result = stateSchema.safeParse(JSON.parse(readFileSync(windowStatePath(userData), 'utf8')))
    return result.success ? result.data : undefined
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.warn('desktop window state: using default geometry because the saved state could not be read', error)
    }
    return undefined
  }
}

/**
 * Save normal geometry, replacing the previous state without affecting Host settings.
 * @param userData - Electron userData directory.
 * @param state - Normal bounds and the current maximized flag.
 */
export async function writeDesktopWindowState(userData: string, state: DesktopWindowState): Promise<void> {
  try {
    const directory = join(userData, 'desktop')
    mkdirSync(directory, { recursive: true, mode: 0o700 })
    await writeFileAtomic(windowStatePath(userData), `${JSON.stringify(state)}\n`, { mode: 0o600 })
  } catch (error) {
    console.warn('desktop window state: geometry could not be saved for the next startup', error)
  }
}

/**
 * Keep restored geometry inside the matching display's work area and above minimum dimensions.
 * @param bounds - Saved normal bounds.
 * @param display - Display selected by Electron for the saved rectangle.
 * @param minimum - Minimum normal width and height.
 * @returns Bounds that remain visible and satisfy the window minimum.
 */
export function restoreWindowBounds(
  bounds: WindowBounds,
  display: WindowDisplay,
  minimum: { readonly width: number; readonly height: number },
): WindowBounds {
  const width = Math.max(minimum.width, Math.min(bounds.width, display.workArea.width))
  const height = Math.max(minimum.height, Math.min(bounds.height, display.workArea.height))
  const maxX = display.workArea.x + display.workArea.width - width
  const maxY = display.workArea.y + display.workArea.height - height
  return {
    x: Math.max(display.workArea.x, Math.min(bounds.x, maxX)),
    y: Math.max(display.workArea.y, Math.min(bounds.y, maxY)),
    width,
    height,
  }
}
