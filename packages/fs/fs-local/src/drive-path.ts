/**
 * Drive-path spelling for a path that reached the Host from a caller.
 * @module @deepseek-ai/dsh-fs-local/drive-path
 */

/**
 * Read a drive path that arrived with a stray leading slash as the drive path
 * it names. A model that answers `/D:/repo/file.ts` means `D:/repo/file.ts`; the
 * leading slash makes a Windows Host read the path as a directory named `D:` on
 * the current drive, so the file is never found. NTFS forbids `:` in a file
 * name, so a drive letter under a bare `/` root can never be a literal path.
 * @param path - Path as the caller spelled it.
 * @param platform - Host platform that reads the path.
 * @returns The drive spelling on a Windows Host, otherwise the path unchanged.
 */
export function normalizeDrivePath(path: string, platform: NodeJS.Platform = process.platform): string {
  if (platform !== 'win32') return path
  return /^\/[A-Za-z]:[\\/]/u.test(path) ? path.slice(1) : path
}
