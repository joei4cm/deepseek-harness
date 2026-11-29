/** A pre-step message naming the retired `plugin` source ends the turn with its stable code. */
import { afterEach, describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as JsonlSessionPersistence from '@deepseek-ai/dsh-session-persistence-jsonl'
import * as CheckpointPolicy from '@deepseek-ai/dsh-session-checkpoint-policy'
import * as NativeToolRegistry from '@deepseek-ai/dsh-tool-registry-native'
import AgentRegistry, { type Agent } from '@deepseek-ai/dsh-agent'
import AgentLoop from '@deepseek-ai/dsh-agent-loop'
import { installModelSelection } from '@deepseek-ai/dsh-agent'
import { brandString } from '@deepseek-ai/dsh-brand'
import LlmRuntime, { createUserMessage, type MessageId, type MessageSource, type UserMessage } from '@deepseek-ai/dsh-llm'
import { HarnessError } from '@deepseek-ai/dsh-error'
import SessionStore, { type SessionId } from '@deepseek-ai/dsh-session'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import { MockAdapter, textResponse } from './mock-adapter.ts'

/**
 * A legacy producer's own declaration of the retired wrapper: the V3 plugin
 * kind, re-declared the way a plugin that has not migrated would still see it.
 */
declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    plugin: { kind: 'plugin'; plugin: string }
    'plugin:highres-vision': { kind: 'plugin:highres-vision' }
  }
}

const fixtures: { ctx: Context; root?: string }[] = []
afterEach(async () => {
  for (const { ctx, root } of fixtures.splice(0)) {
    try { await ctx.fiber.dispose() } finally { if (root) await rm(root, { recursive: true, force: true }) }
  }
})

async function harness(persistent = false) {
  const ctx = new Context()
  const fixture: { ctx: Context; root?: string } = { ctx }
  fixtures.push(fixture)
  if (persistent) fixture.root = await mkdtemp(join(tmpdir(), 'dsh-source-turn-'))
  await ctx.plugin(LlmRuntime)
  await ctx.plugin(SessionStore)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(SystemPrompt, { personaPrefix: '', personaSuffix: '' })
  await ctx.plugin(ToolRuntime)
  await ctx.plugin(NativeToolRegistry)
  await ctx.plugin(AgentRegistry)
  if (fixture.root) {
    await ctx.plugin(JsonlSessionPersistence, { root: fixture.root, compression: 'none' })
    await ctx.plugin(CheckpointPolicy)
  }
  await ctx.plugin(AgentLoop, { agents: [] })
  ctx.llm.registerAdapter(['capable'], new MockAdapter(Array.from({ length: 4 }, () => textResponse('ok'))))
  const agent = await ctx.agentLoop.create(brandString<SessionId>('source-turn'), { provider: 'capable', model: 'model' })
  installModelSelection(agent.ctx)
  return { ctx, agent }
}

async function send(agent: Agent, text: string) {
  agent.followup(createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'user' } }))
  await agent.whenIdle()
}

describe('retired plugin message source in a turn', () => {
  it('ends the turn with the validation code and commits no wrapper message', async () => {
    const h = await harness()
    const retired: MessageSource = { kind: 'plugin', plugin: 'highres-vision' }
    const injected: UserMessage = {
      id: brandString<MessageId>('injected'),
      role: 'user',
      content: [{ type: 'text', text: 'high-resolution reminder' }],
      source: retired,
    }
    h.ctx.on('agent/pre-step', async (_payload, next) => {
      const decision = await next()
      return decision.kind === 'enter' ? { ...decision, messages: [...decision.messages, injected] } : decision
    })
    await send(h.agent, 'hello')
    const events = h.agent.session.snapshotEvents()
    const turnEnd = events.find(event => event.type === 'turn/end')
    const reason = turnEnd?.data.reason
    expect(reason).toMatchObject({ kind: 'error', error: { code: 'INVALID_MESSAGE_SOURCE' } })
    if (reason?.kind === 'error') expect(reason.error.message).toContain('source kind "plugin" is retired')
    expect(events.filter(event => event.type === 'turn/end')).toHaveLength(1)
    expect(h.agent.session.deriveMessages().some(message => message.source.kind === 'plugin')).toBe(false)
  })

  it('flushes and reopens the failed turn without the invalid message', async () => {
    const h = await harness(true)
    const injected: UserMessage = {
      id: brandString<MessageId>('injected-durable'), role: 'user',
      content: [{ type: 'text', text: 'reminder' }], source: { kind: 'plugin', plugin: 'legacy' },
    }
    h.ctx.on('agent/pre-step', async (_payload, next) => {
      const decision = await next()
      return decision.kind === 'enter' ? { ...decision, messages: [...decision.messages, injected] } : decision
    })
    await send(h.agent, 'hello')
    await h.ctx.sessions.flush(h.agent.session)
    const handle = await h.ctx.sessionPersistence.open(h.agent.session.id, 'read')
    try {
      const { events } = await handle.read()
      expect(events.find(event => event.type === 'turn/end')?.data.reason)
        .toMatchObject({ kind: 'error', error: { code: 'INVALID_MESSAGE_SOURCE' } })
      expect(JSON.stringify(events)).not.toContain('injected-durable')
    } finally {
      await handle.close()
    }
  })

  it('keeps a producer-owned kind flowing through the same boundary', async () => {
    const h = await harness()
    const injected: UserMessage = {
      id: brandString<MessageId>('owned'),
      role: 'user',
      content: [{ type: 'text', text: 'producer-owned reminder' }],
      source: { kind: 'plugin:highres-vision' },
    }
    h.ctx.on('agent/pre-step', async (_payload, next) => {
      const decision = await next()
      return decision.kind === 'enter' ? { ...decision, messages: [...decision.messages, injected] } : decision
    })
    await send(h.agent, 'hello')
    expect(h.agent.session.deriveMessages().some(message => message.source.kind === 'plugin:highres-vision')).toBe(true)
    expect(h.agent.session.snapshotEvents().some(event => event.type === 'turn/end'
      && event.data.reason.kind === 'error')).toBe(false)
  })

  it('preserves another HarnessError code in the turn ending', async () => {
    const h = await harness()
    h.ctx.on('agent/pre-step', async () => {
      throw new HarnessError('middleware exploded', 'MIDDLEWARE_EXPLODED')
    })
    await send(h.agent, 'hello')
    const reason = h.agent.session.snapshotEvents().find(event => event.type === 'turn/end')?.data.reason
    expect(reason).toMatchObject({ kind: 'error', error: { code: 'MIDDLEWARE_EXPLODED', message: 'middleware exploded' } })
  })
})
