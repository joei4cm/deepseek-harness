/**
 * @deepseek-ai/dsh-host-frontend-static — SPA dist server over the webserver
 * fallback seat: a webserver resource serving the built frontend directory
 * with explicit index entry points. A readable index renders at the dist root
 * and configured index path; missing paths return 404, traversal outside the
 * dist root is 403, unknown extensions ship as octet-stream, and non-GET/HEAD
 * is 405. An HTTP index request first passes Connection's browser
 * authentication and renders for its admitted Peer; an in-process read renders
 * for the Peer its caller admitted. Both renders go through the webserver's
 * index render (structured injection rows, then raw taps). Non-index assets
 * stay public; every file other than the index carries a weak ETag with
 * `cache-control: no-cache` and answers a matching `If-None-Match` with 304,
 * while the index carries no cache headers. A file in a configured
 * content-addressed directory carries `cache-control: public, max-age=31536000,
 * immutable` instead, because its name changes with its content. The dist
 * location and the content-addressed directories are workspace knowledge of the
 * composing application, so `distIndex` is typically supplied through a `!!js`
 * expression, never hardcoded by a deployment.
 * @module @deepseek-ai/dsh-host-frontend-static
 */

import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { dirname, extname, join, normalize, relative, resolve, sep } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type { PeerScope } from '@deepseek-ai/dsh-client-connection'
import type {} from '@deepseek-ai/dsh-host-webserver'

/** Stable Cordis plugin name. */
export const name = 'frontend-static'

/** Services required before the authenticated fallback seat can be claimed. */
export const inject = ['webServer', 'connection']

/** Plugin config: the dist anchor. */
export interface Config {
  /** Absolute path of index.html inside the dist root. */
  distIndex: string
  /**
   * Dist-relative directories whose files are content-addressed, so a browser
   * may keep one for a year without asking the server again. A directory
   * belongs here only when its file names change with their content.
   */
  immutableDirectories?: string[]
}

export const Config: z<Config> = z.object({
  distIndex: z.string().required(),
  immutableDirectories: z.array(z.string()).default([]),
})

const HTML_MIME = 'text/html; charset=utf-8'

const MIME: Record<string, string> = {
  '.html': HTML_MIME,
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  // Launchers require an image Content-Type for the install icons.
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.map': 'application/json',
  '.webmanifest': 'application/manifest+json',
  // The packed VFS image. Served as its own bytes, never as a Content-Encoding:
  // the worker inflates the body itself, and a transport-level encoding would
  // leave it inflating an already-decoded archive.
  '.gz': 'application/gzip',
}

const STATIC_MISS_CODES: ReadonlySet<string | undefined> = new Set([
  'ENOENT',
  'EISDIR',
  'ENOTDIR',
])

/** A Response body that is `bytes` itself, without the copy a buffer body gets. */
function bytesBody(bytes: Uint8Array): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes)
      controller.close()
    },
  })
}

/** Cache header for a file a browser may keep without revalidating. */
const IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable'

/** Cache header for a file a browser revalidates on every use. */
const REVALIDATE_CACHE_CONTROL = 'no-cache'

/**
 * Whether a dist file belongs to a configured content-addressed directory.
 * @param target - absolute path of the served file.
 * @param distRoot - absolute dist root directory.
 * @param immutableDirectories - dist-relative directory names.
 * @returns True when the file sits in one of those directories.
 */
function isImmutableFile(target: string, distRoot: string, immutableDirectories: readonly string[]): boolean {
  if (immutableDirectories.length === 0) return false
  const path = relative(distRoot, target).split(sep).join('/')
  return immutableDirectories.some((directory) => {
    const name = directory.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
    return name !== '' && (path === name || path.startsWith(`${name}/`))
  })
}

/**
 * Answer one GET or HEAD dist request; the webserver answers any other method
 * with 405 before a resource runs. A malformed percent-escape or a filesystem
 * failure other than a missing or non-file target rejects.
 * @param request - the request; only its method and URL path are read.
 * @param distRoot - absolute dist root directory (resolved by the caller).
 * @param distIndex - absolute path of index.html inside distRoot.
 * @param immutableDirectories - dist-relative directories whose files are
 * content-addressed; their responses may be cached for a year.
 * @param renderIndex - present for index requests to turn the raw index.html
 * into the served document; omitted for ordinary static files.
 * @returns the dist response; a HEAD response carries the GET status and
 * headers without a body. A file other than the index carries
 * `cache-control: no-cache` and a weak ETag from a SHA-1 of its bytes, and a
 * request whose `If-None-Match` equals that ETag receives an empty 304.
 */
async function serveStatic(
  request: Request, distRoot: string, distIndex: string,
  immutableDirectories: readonly string[],
  renderIndex?: (html: string) => string,
): Promise<Response> {
  const target = resolve(normalize(join(distRoot, decodeURIComponent(new URL(request.url).pathname))))
  // Traversal rejection: the target must be distRoot itself (`/`) or stay under
  // it. `sep`, not '/': resolve() emits backslash paths on Windows, where a '/'
  // suffix would reject every legitimate subpath as traversal.
  if (target !== distRoot && !target.startsWith(distRoot + sep)) return new Response(null, { status: 403 })
  let body: string | Uint8Array<ArrayBuffer>
  let headers: Record<string, string>
  try {
    if (renderIndex !== undefined) {
      const html = await readFile(distIndex, 'utf8')
      request.signal.throwIfAborted()
      body = renderIndex(html)
      headers = { 'content-type': HTML_MIME }
    } else {
      body = await readFile(target)
      // Weak: gzip changes the transferred bytes.
      const cacheControl = isImmutableFile(target, distRoot, immutableDirectories)
        ? IMMUTABLE_CACHE_CONTROL
        : REVALIDATE_CACHE_CONTROL
      const cache = { 'cache-control': cacheControl, etag: `W/"${createHash('sha1').update(body).digest('base64url')}"` }
      if (request.headers.get('if-none-match') === cache.etag) return new Response(null, { status: 304, headers: cache })
      headers = { 'content-type': MIME[extname(target)] ?? 'application/octet-stream', ...cache }
    }
  } catch (error) {
    // Only absent or non-file targets are 404; other filesystem failures reach
    // the caller, which the webserver answers with 400 over HTTP.
    if (!STATIC_MISS_CODES.has((error as NodeJS.ErrnoException).code)) throw error
    return new Response(null, { status: 404 })
  }
  if (request.method === 'HEAD') return new Response(null, { status: 200, headers })
  return new Response(typeof body === 'string' ? body : bytesBody(body), { status: 200, headers })
}

/**
 * Claim the webserver fallback seat with a resource serving the dist.
 * @param ctx - plugin context carrying the webServer and connection services.
 * @param config - validated {@link Config}.
 */
export function apply(ctx: Context, config: Config): void {
  const distIndex = config.distIndex
  const distRoot = dirname(distIndex)
  const immutableDirectories = config.immutableDirectories ?? []
  ctx.effect(() => ctx.webServer.registerFallback({
    auth: (request) => {
      const target = resolve(normalize(join(distRoot, decodeURIComponent(request.url.pathname))))
      return target === distRoot || target === distIndex ? 'required' : 'anonymous'
    },
    resource: (request, peer) => {
      request.signal.throwIfAborted()
      const target = resolve(normalize(join(distRoot, decodeURIComponent(new URL(request.url).pathname))))
      if (target !== distRoot && target !== distIndex) return serveStatic(request, distRoot, distIndex, immutableDirectories)
      // WebServer admits every index request before invoking this resource.
      const pagePeer = peer as PeerScope
      const render = (html: string): string => {
        request.signal.throwIfAborted()
        pagePeer.signal.throwIfAborted()
        return ctx.webServer.renderIndex(html, pagePeer)
          .replace(/<head(?:\s[^>]*)?>/i, open => `${open}<base href="./">`)
      }
      return serveStatic(request, distRoot, distIndex, immutableDirectories, render)
    },
  }), 'frontend-static: fallback seat')
}
