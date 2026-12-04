/** A hand-declared route can speak the Gemini API protocol. */

import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { AttachmentStore, type AttachmentId, type ImageAttachmentLimits, type ImageAttachmentRef, type ImageVariantId, type RequestImageAttachment, type SaveImageAttachment, type StoredImageAttachment } from '@deepseek-ai/dsh-attachment'
import { brandString } from '@deepseek-ai/dsh-brand'
import LlmRuntime, { createMessage } from '@deepseek-ai/dsh-llm'
import * as PiAi from '../src/index.ts'
import { assemble } from './assemble.ts'
import { closeMockServers, mockServer } from './mock-server.ts'

afterEach(async () => {
  await closeMockServers()
  vi.unstubAllEnvs()
})

/** One complete Gemini stream reply carrying `parts`. */
function reply(parts: Record<string, unknown>[]): { events: string[] } {
  return { events: [JSON.stringify({
    candidates: [{ content: { role: 'model', parts }, finishReason: 'STOP', index: 0 }],
    usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 1, totalTokenCount: 4 },
  })] }
}

const IMAGE_REF: ImageAttachmentRef = {
  attachmentId: brandString<AttachmentId>(`sha256:${'a'.repeat(64)}`),
  mediaType: 'image/png',
  bytes: 3,
  width: 1,
  height: 1,
}

class RequestImageStore extends AttachmentStore {
  readonly imageLimits: ImageAttachmentLimits = {
    maxImageBytes: 3,
    maxImagesPerMessage: 1,
    maxMessageImageBytes: 3,
    maxImagePixels: 1,
    maxImageDimension: 1,
    mediaTypes: ['image/png'],
  }

  validateImage(_input: SaveImageAttachment): Promise<void> {
    return Promise.reject(new Error('not used'))
  }

  saveImage(_input: SaveImageAttachment): Promise<ImageAttachmentRef> {
    return Promise.reject(new Error('not used'))
  }

  readImage(ref: ImageAttachmentRef): Promise<StoredImageAttachment> {
    return Promise.resolve({ ref, data: Uint8Array.of(1, 2, 3) })
  }

  override readImageRequest(value: ImageAttachmentRef): Promise<RequestImageAttachment> {
    return Promise.resolve({
      variantId: brandString<ImageVariantId>(`sha256:${'b'.repeat(64)}`),
      attachment: value,
      data: Uint8Array.of(1, 2, 3),
      mediaType: value.mediaType,
      bytes: value.bytes,
      width: value.width,
      height: value.height,
      depth: 'uchar',
      space: 'srgb',
      hasAlpha: true,
    })
  }
}

async function gateway(url: string, modelId = 'gemini-test'): Promise<Context> {
  vi.stubEnv('GEMINI_GATEWAY_KEY', 'gemini-key')
  const ctx = new Context()
  onTestFinished(() => ctx.fiber.dispose())
  await ctx.plugin(LlmRuntime)
  await ctx.plugin(PiAi, { providers: { 'gemini-gateway': {
    apiKeyEnv: 'GEMINI_GATEWAY_KEY',
    api: 'google-generative-ai',
    baseURL: `${url}/v1beta`,
    models: [{ id: modelId, input: ['text', 'image'] }],
  } } })
  return ctx
}

it('streams a hand-declared Gemini route from its configured endpoint', async () => {
  const server = await mockServer([reply([{ text: 'hello' }])])
  const ctx = await gateway(server.url)

  const result = await assemble(ctx, {
    provider: 'gemini-gateway',
    model: 'gemini-test',
    messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }],
  })

  expect(result.finish).toEqual({ kind: 'stop' })
  expect(result.message.content).toEqual([{ type: 'text', text: 'hello' }])
  expect(server.paths).toEqual(['/v1beta/models/gemini-test:streamGenerateContent?alt=sse'])
  expect(server.headers[0]?.['x-goog-api-key']).toBe('gemini-key')
})

it('batches parallel Gemini function responses before legacy tool-result image turns', async () => {
  const model = 'gemini-2.5-flash'
  const server = await mockServer([
    reply([
      { functionCall: { name: 'read_image', args: { path: 'plot.png' } } },
      { functionCall: { name: 'read', args: { path: 'notes.txt' } } },
    ]),
    reply([{ text: 'done' }]),
  ])
  const ctx = await gateway(server.url, model)
  await ctx.plugin(RequestImageStore)
  const tools = [
    { name: 'read_image', description: 'Read an image', parameters: { type: 'object', properties: { path: { type: 'string' } } } },
    { name: 'read', description: 'Read a file', parameters: { type: 'object', properties: { path: { type: 'string' } } } },
  ]
  const user = { role: 'user' as const, content: [{ type: 'text' as const, text: 'read both files' }] }
  const calls = await assemble(ctx, { provider: 'gemini-gateway', model, tools, messages: [user] })
  const toolCalls = calls.message.content.filter(block => block.type === 'tool-call')
  expect(toolCalls).toHaveLength(2)
  const imageCall = toolCalls.find(block => block.type === 'tool-call' && block.name === 'read_image')
  const textCall = toolCalls.find(block => block.type === 'tool-call' && block.name === 'read')
  if (imageCall?.type !== 'tool-call' || textCall?.type !== 'tool-call') throw new Error('expected both parallel tool calls')

  const answer = await assemble(ctx, {
    provider: 'gemini-gateway',
    model,
    tools,
    messages: [
      user,
      calls.message,
      createMessage({
        role: 'tool', source: { kind: 'tool', callId: imageCall.id }, toolCallId: imageCall.id,
        content: [
          { type: 'text', text: 'image read complete' },
          { type: 'image', attachment: IMAGE_REF },
        ],
      }),
      createMessage({
        role: 'tool', source: { kind: 'tool', callId: textCall.id }, toolCallId: textCall.id,
        content: [{ type: 'text', text: 'notes read complete' }],
      }),
    ],
  })
  expect(answer.finish).toEqual({ kind: 'stop' })

  const request = server.requests[1]
  if (typeof request !== 'object' || request === null || !('contents' in request) || !Array.isArray(request.contents)) {
    throw new Error('expected the follow-up Gemini request to contain contents')
  }
  const contents = request.contents.map((item: unknown) => {
    if (typeof item !== 'object' || item === null || !('role' in item) || typeof item.role !== 'string') {
      throw new Error('expected every Gemini content to have a role')
    }
    return 'parts' in item && Array.isArray(item.parts)
      ? { role: item.role, parts: item.parts }
      : { role: item.role }
  })
  expect(contents.map(item => item.role)).toEqual(['user', 'model', 'user', 'user'])
  expect(contents[2]?.parts).toMatchObject([
    { functionResponse: { name: 'read_image', response: { output: expect.stringContaining('image read complete') } } },
    { functionResponse: { name: 'read', response: { output: 'notes read complete' } } },
  ])
  expect(contents[3]?.parts).toEqual([
    { text: 'Tool result image:' },
    { inlineData: { mimeType: 'image/png', data: 'AQID' } },
  ])
})

it('returns a Gemini function call and replays it with its result', async () => {
  const server = await mockServer([
    reply([{ functionCall: { name: 'count', args: { value: 2 } }, thoughtSignature: 'c2ln' }]),
    reply([{ text: 'two' }]),
  ])
  const ctx = await gateway(server.url)
  const tools = [{ name: 'count', description: 'Count', parameters: { type: 'object', properties: { value: { type: 'number' } } } }]
  const user = { role: 'user' as const, content: [{ type: 'text' as const, text: 'count' }] }

  const call = await assemble(ctx, { provider: 'gemini-gateway', model: 'gemini-test', tools, messages: [user] })
  const [block] = call.message.content
  if (block?.type !== 'tool-call') throw new Error('expected a tool call')
  expect(call.finish).toEqual({ kind: 'tool-calls' })
  expect(block).toMatchObject({ name: 'count', arguments: '{"value":2}' })
  expect(server.requests[0]).toMatchObject({ tools: [{ functionDeclarations: [{ name: 'count' }] }] })

  const answer = await assemble(ctx, {
    provider: 'gemini-gateway',
    model: 'gemini-test',
    tools,
    messages: [user, call.message, createMessage({
      role: 'tool', source: { kind: 'tool', callId: block.id }, toolCallId: block.id, content: [{ type: 'text', text: '2' }],
    })],
  })
  expect(answer.message.content).toEqual([{ type: 'text', text: 'two' }])
  expect(server.requests[1]).toMatchObject({ contents: [
    { role: 'user' },
    { role: 'model', parts: [{ functionCall: { name: 'count', args: { value: 2 } }, thoughtSignature: 'c2ln' }] },
    { role: 'user', parts: [{ functionResponse: { name: 'count' } }] },
  ] })
})
