/** The web composition declares which dist directories are content-addressed. */
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { bindUrlHost, type WebServer } from '@deepseek-ai/dsh-host-webserver'
import { apply, Config, internals } from '../src/index.ts'

const mounted = vi.hoisted(() => [] as unknown[][])

vi.mock('@deepseek-ai/dsh-host-frontend-static', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@deepseek-ai/dsh-host-frontend-static')>()
  // The real config schema still validates what the bundle passes; the apply
  // body is replaced so the mount is observable without a webserver.
  return {
    name: actual.name,
    Config: actual.Config,
    inject: [],
    apply: (...args: unknown[]) => { mounted.push(args) },
  }
})

/** Web carrier without a network listener; the frontend mount is what this case observes. */
function fakeHttpServer(): WebServer {
  const server: Pick<WebServer, 'host' | 'port' | 'protocol' | 'getOrigin' | 'registerFallback' | 'renderIndex'> = {
    host: '127.0.0.1', port: 4567, protocol: 'http:',
    getOrigin() { return `${this.protocol}//${bindUrlHost(this.host) ?? ''}:${String(this.port)}` },
    registerFallback: () => () => {},
    renderIndex: (html: string) => html,
  }
  return server as WebServer
}

describe('web-app dist ownership', () => {
  it('mounts the frontend server with the content-addressed directories of the frontend build', async () => {
    const originalResolve = internals.resolveDistIndex
    internals.resolveDistIndex = () => '/dist/index.html'
    const ctx = new Context()
    onTestFinished(async () => {
      internals.resolveDistIndex = originalResolve
      await ctx.fiber.dispose()
    })
    ctx.provide('webServer', fakeHttpServer())
    apply(ctx, new Config({ printUrl: false, openBrowser: false, surfaceContext: false }))
    await vi.waitFor(() => { expect(mounted.length).toBeGreaterThan(0) })
    // `apps/web/vite.config.ts` names every file under `assets/` after its
    // content, so a browser may keep those files for a year; `preview/` keeps
    // revalidating because its packed VFS image has a fixed name.
    expect(mounted.at(-1)?.[1]).toMatchObject({ immutableDirectories: ['assets'] })
  })
})
