import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import LlmRuntime from '@deepseek-ai/dsh-llm'
import * as LlmPiAi from '../src/index.ts'
import { assemble } from './assemble.ts'
import { closeMockServers, mockServer, textEvents } from './mock-server.ts'

afterEach(async () => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  await closeMockServers()
})

async function gateway(url: string, streamIdleTimeoutMs: number): Promise<Context> {
  vi.stubEnv('SSE_TEST_KEY', 'test-key')
  const ctx = new Context()
  onTestFinished(() => ctx.fiber.dispose())
  await ctx.plugin(LlmRuntime)
  await ctx.plugin(LlmPiAi, { providers: { gateway: {
    apiKeyEnv: 'SSE_TEST_KEY',
    api: 'openai-completions',
    baseURL: url,
    models: [{ id: 'test-model' }],
    streamIdleTimeoutMs,
  } } })
  return ctx
}

it('counts SSE comment keepalives as stream activity', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  let controller!: ReadableStreamDefaultController<Uint8Array>
  let closed = false
  const body = new ReadableStream<Uint8Array>({
    start(value) { controller = value },
    cancel() { closed = true },
  })
  const fetchStarted = Promise.withResolvers<undefined>()
  vi.stubGlobal('fetch', vi.fn(async () => {
    fetchStarted.resolve(undefined)
    return new Response(body, { headers: { 'content-type': 'text/event-stream' } })
  }))
  const ctx = await gateway('http://provider.invalid', 200)
  const pending = assemble(ctx, { provider: 'gateway', model: 'test-model', messages: [] })
  void pending.catch(() => {})
  await fetchStarted.promise

  const encoder = new TextEncoder()
  const enqueue = (text: string): void => {
    if (!closed) controller.enqueue(encoder.encode(text))
  }
  enqueue(`data: ${textEvents[0]}\n\n`)
  for (let index = 0; index < 8; index++) {
    await vi.advanceTimersByTimeAsync(40)
    enqueue(': keepalive\n\n')
  }
  enqueue(`data: ${textEvents[1]}\n\n`)
  enqueue(`data: ${textEvents[2]}\n\n`)
  enqueue(`data: ${textEvents[3]}\n\n`)
  if (!closed) controller.close()

  const result = await pending
  expect(result.finish).toEqual({ kind: 'stop' })
  expect(result.message.content).toEqual([{ type: 'text', text: 'hello' }])
})

it('skips event-only SSE keepalive frames without parsing empty JSON', async () => {
  const server = await mockServer([{ events: [
    textEvents[0]!,
    { raw: 'event: keepalive\n\n' },
    textEvents[1]!,
    textEvents[2]!,
    textEvents[3]!,
  ] }])
  const ctx = await gateway(server.url, 1_000)

  const result = await assemble(ctx, { provider: 'gateway', model: 'test-model', messages: [] })

  expect(result.finish).toEqual({ kind: 'stop' })
  expect(result.message.content).toEqual([{ type: 'text', text: 'hello' }])
})
