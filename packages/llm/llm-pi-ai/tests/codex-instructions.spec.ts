/** Codex Responses `instructions` handling through the real adapter and pi-ai serializer. */
import { afterEach, describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import LlmRuntime, { createMessage, createUserMessage, type GenerateOptions, type ToolSchema } from '@deepseek-ai/dsh-llm'
import * as LlmPiAi from '@deepseek-ai/dsh-llm-pi-ai'
import { resolveProfiles } from '../src/config.ts'
import { memoryAuth } from './auth-double.ts'
import { assemble } from './assemble.ts'
import { closeMockServers, mockServer } from './mock-server.ts'

const baseline: ToolSchema = { name: 'read', description: 'Read a file', parameters: { type: 'object', properties: {} } }
const system = (text: string) => createMessage({ role: 'system', source: { kind: 'system-prompt' }, content: [{ type: 'text', text }] })
const user = (text: string) => createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text }] })

/** One complete Codex SSE text response. */
const textItem = { type: 'message', id: 'message_instructions', role: 'assistant', content: [{ type: 'output_text', text: 'ok', annotations: [] }] }
const codexTextEvents = [
  '{"type":"response.created","response":{"id":"response_instructions"}}',
  JSON.stringify({ type: 'response.output_item.added', output_index: 0, item: textItem }),
  JSON.stringify({ type: 'response.output_item.done', output_index: 0, item: textItem }),
  JSON.stringify({ type: 'response.completed', response: {
    id: 'response_instructions', status: 'completed', output: [textItem], usage: { input_tokens: 3, output_tokens: 1, total_tokens: 4 },
  } }),
]

afterEach(closeMockServers)

// Codex extracts an account id from the token before contacting the mock server.
const payload = Buffer.from(JSON.stringify({ 'https://api.openai.com/auth': { chatgpt_account_id: 'fixture-account' } })).toString('base64url')
const codexToken = `e30.${payload}.fixture`

/** Send one request through the runtime's registered pi-ai adapter and return the captured wire bodies. */
async function wireBodies(options: Omit<GenerateOptions, 'provider' | 'model'>): Promise<unknown[]> {
  const server = await mockServer([{ events: codexTextEvents }])
  const ctx = new Context()
  const runtime = ctx.plugin(LlmRuntime)
  try {
    await runtime
    // The serializer requires an API key even though the local server does not authenticate.
    const adapter = new LlmPiAi.PiAiAdapter({
      profiles: () => resolveProfiles({ 'openai-codex': { baseURL: server.url, apiKeyEnv: 'PI_CODEX_INSTRUCTIONS_TEST_KEY', transport: 'sse' } }),
      resolveApiKey: () => Promise.resolve(codexToken),
      auth: memoryAuth(),
    })
    const dispose = ctx.llm.registerAdapter(['openai-codex'], adapter)
    try {
      await assemble(ctx, { provider: 'openai-codex', model: 'gpt-5.5', ...options })
      return server.requests
    } finally { dispose() }
  } finally { await runtime.dispose() }
}

describe('Codex Responses instructions (patched pi-ai)', () => {
  it('sends the request system prompt as instructions', async () => {
    const requests = await wireBodies({ messages: [system('You are the fixture operator.'), user('hi')], tools: [baseline] })
    expect(requests).toHaveLength(1)
    expect(requests[0]).toMatchObject({ instructions: 'You are the fixture operator.' })
  })

  it.each([
    ['with tools declared', { tools: [baseline] } satisfies Partial<GenerateOptions>],
    ['without tools declared', {} satisfies Partial<GenerateOptions>],
  ])('omits instructions when the request carries no system prompt %s', async (_label, extra) => {
    const requests = await wireBodies({ messages: [user('hi')], ...extra })
    expect(requests).toHaveLength(1)
    expect(JSON.stringify(requests[0])).not.toContain('You are a helpful assistant.')
    expect(requests[0]).not.toHaveProperty('instructions')
  })
})
