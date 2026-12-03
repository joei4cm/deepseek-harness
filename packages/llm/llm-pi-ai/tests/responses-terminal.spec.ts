import { afterEach, describe, expect, it } from 'vitest'
import type { Model } from '@earendil-works/pi-ai'
import { stream as streamResponses } from '@earendil-works/pi-ai/api/openai-responses'
import { BlockAssembler } from '@deepseek-ai/dsh-llm'
import { toStreamChunks } from '../src/stream.ts'
import { normalizeContext } from '@earendil-works/pi-ai/utils/transcript'
import { closeMockServers, mockServer } from './mock-server.ts'

afterEach(closeMockServers)

const context = normalizeContext({ messages: [{ role: 'user', content: 'hi', timestamp: 0 }] })

function model(baseUrl: string): Model<'openai-responses'> {
  return {
    id: 'm', name: 'm', api: 'openai-responses', provider: 'test', baseUrl, reasoning: false, input: ['text'],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, contextWindow: 8192, maxTokens: 1024,
  }
}

async function assemble(terminal: Record<string, unknown>): Promise<BlockAssembler> {
  const server = await mockServer([{ events: [
    '{"type":"response.created","response":{"id":"resp_1"}}',
    JSON.stringify({ type: 'response.output_item.added', output_index: 0, item: {
      type: 'message', id: 'msg_1', role: 'assistant', content: [],
    } }),
    JSON.stringify({ type: 'response.output_text.delta', output_index: 0, item_id: 'msg_1', delta: 'partial' }),
    JSON.stringify(terminal),
  ] }])
  const assembler = new BlockAssembler()
  for await (const chunk of toStreamChunks(streamResponses(model(server.url), context, { apiKey: 'local-mock-key' }))) {
    assembler.push(chunk)
  }
  return assembler
}

describe('Responses terminal events', () => {
  it('maps an incomplete response without status to max-tokens and keeps its partial text', async () => {
    const assembler = await assemble({
      type: 'response.incomplete',
      response: { id: 'resp_1', incomplete_details: { reason: 'max_output_tokens' }, output: [] },
    })

    expect(assembler.finish).toEqual({ kind: 'max-tokens' })
    expect(assembler.blocks()).toEqual([{ type: 'text', text: 'partial' }])
  })

  it('maps an incomplete response without status and a non-length reason to an error', async () => {
    const assembler = await assemble({
      type: 'response.incomplete',
      response: { id: 'resp_1', incomplete_details: { reason: 'content_filter' }, output: [] },
    })

    expect(assembler.finish).toEqual({
      kind: 'error',
      failure: { message: 'Response incomplete: content_filter', code: 'PI_AI_ERROR' },
    })
    expect(assembler.blocks()).toEqual([{ type: 'text', text: 'partial' }])
  })

  it('keeps a completed response without status as a normal stop', async () => {
    const assembler = await assemble({
      type: 'response.completed',
      response: { id: 'resp_1', output: [] },
    })

    expect(assembler.finish).toEqual({ kind: 'stop' })
    expect(assembler.blocks()).toEqual([{ type: 'text', text: 'partial' }])
  })
})
