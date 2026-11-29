/** Retired V3 `plugin` message-source wrapper refused at the append and seed boundary. */
import { describe, expect, it } from 'vitest'
import { brandString } from '@deepseek-ai/dsh-brand'
import { createUserMessage, type MessageId, type MessageSource, type UserMessage } from '@deepseek-ai/dsh-llm'
import { Session, SessionMessageSourceError, type SessionEvent, type SessionId } from '@deepseek-ai/dsh-session'
import { validateSessionEventData } from '../src/surface.ts'

/**
 * A legacy producer's own declaration of the retired wrapper: the V3 plugin
 * kind, re-declared the way a plugin that has not migrated would still see it.
 */
declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    plugin: { kind: 'plugin'; plugin: string }
  }
}

const retired: MessageSource = { kind: 'plugin', plugin: 'highres-vision' }
const id = brandString<MessageId>('m1')
const content: UserMessage['content'] = [{ type: 'text', text: 'look at this' }]
const retiredMessage: UserMessage = { id, role: 'user', content, source: retired }

/** One declared message slot the retired wrapper can reach, as broad JSON the validator narrows. */
type AdmittedSlot = { readonly type: string; readonly data: unknown }

describe('retired plugin message source admission', () => {
  it('refuses the wrapper on a user/message append before the log changes', () => {
    const session = Session.create(brandString<SessionId>('source-user'))
    const append = (): SessionEvent => session.append('user/message', retiredMessage, { surfaceOp: 'append' })
    expect(append).toThrow(SessionMessageSourceError)
    expect(append).toThrow(expect.objectContaining({ code: 'INVALID_MESSAGE_SOURCE' }))
    expect(append).toThrow(/session event "user\/message" at seq 0 .* source kind "plugin" is retired/)
    expect(session.seq).toBe(0)
    expect(session.surface.nodes).toEqual([])
  })

  it.each<AdmittedSlot>([
    { type: 'user/message', data: retiredMessage },
    { type: 'system/message', data: { turn: 0, step: 0, message: { id, role: 'system', content, source: retired } } },
    { type: 'developer/message', data: { turn: 0, step: 0, message: { id, role: 'developer', content, source: retired } } },
    { type: 'assistant/message', data: { turn: 0, step: 0, message: { id, role: 'assistant', content, source: retired } } },
    { type: 'tool/result', data: { message: { id, role: 'tool', content, source: retired, toolCallId: 'c1' } } },
    { type: 'agent/inbox/spliced', data: { target: 'next-step', start: 0, inserted: [retiredMessage] } },
    { type: 'session/title-llm-request', data: { messages: [retiredMessage] } },
  ])('refuses the wrapper in the declared message slot of $type', (slot) => {
    const validate = (): void => {
      validateSessionEventData(slot as Pick<SessionEvent, 'type' | 'data'>, `session event "${slot.type}"`)
    }
    expect(validate).toThrow(SessionMessageSourceError)
    expect(validate).toThrow(/source kind "plugin" is retired/)
  })

  it.each([
    ['agent/inbox/spliced', { target: 'next-step', start: 0, inserted: 'retired' }],
    ['session/title-llm-request', { messages: 'retired' }],
  ] as const)('leaves %s with a non-array message slot to its own validation', (type, data) => {
    expect(() => { validateSessionEventData({ type, data }, `session event "${type}"`) }).not.toThrow()
  })

  it('admits producer-owned kinds, unknown kinds, and unrelated plugin fields', () => {
    const producerOwned: UserMessage = { ...retiredMessage, source: { kind: 'plugin:highres-vision' } }
    expect(() => { validateSessionEventData({ type: 'user/message', data: producerOwned }, 'session event "user/message"') }).not.toThrow()
    expect(() => {
      validateSessionEventData(
        { type: 'session/title-llm-request', data: { messages: [producerOwned] } },
        'session event "session/title-llm-request"',
      )
    }).not.toThrow()
    expect(() => {
      validateSessionEventData(
        { type: 'model/selection', data: { plugin: 'unrelated scalar field' } },
        'session event "model/selection"',
      )
    }).not.toThrow()
    const session = Session.create(brandString<SessionId>('source-owned'))
    session.append('user/message', producerOwned, { surfaceOp: 'append' })
    expect(session.seq).toBe(1)
    expect(session.deriveMessages()).toEqual([producerOwned])
  })

  it('keeps the normal user kind admitted', () => {
    const session = Session.create(brandString<SessionId>('source-plain'))
    session.append('user/message', createUserMessage({ content, source: { kind: 'user' } }), { surfaceOp: 'append' })
    expect(session.seq).toBe(1)
  })
})
