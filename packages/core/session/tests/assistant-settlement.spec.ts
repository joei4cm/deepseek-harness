import { describe, expect, it } from 'vitest'
import { brandString } from '@deepseek-ai/dsh-brand'
import { createMessage } from '@deepseek-ai/dsh-llm'
import {
  SESSION_FORMAT_VERSION,
  Session,
  SessionLogOffset,
  type SessionEvent,
  type SessionEventMap,
  type SessionId,
} from '@deepseek-ai/dsh-session'

/** One assistant message the restore path accepts. */
function assistantMessage() {
  return createMessage({
    role: 'assistant',
    content: [{ type: 'text', text: 'settled' }],
    source: { kind: 'model', provider: 'mock', model: 'mock' },
  })
}

/**
 * An assistant settlement payload with the named field removed.
 *
 * The event map requires the field, so the payload is fabricated through JSON the way a
 * producer outside this repository's types would deliver it.
 */
function withoutField(field: 'turn' | 'step' | 'stream'): SessionEventMap['assistant/message'] {
  const payload: Record<string, unknown> = {
    turn: 1,
    step: 1,
    message: assistantMessage(),
    stream: [],
  }
  const kept = Object.fromEntries(Object.entries(payload).filter(([key]) => key !== field))
  return JSON.parse(JSON.stringify(kept)) as SessionEventMap['assistant/message']
}

describe('assistant settlement admission', () => {
  it('rejects an assistant/message without settlement fields before the log changes', () => {
    const session = Session.create(brandString<SessionId>('assistant-settlement-message'))
    expect(() => session.append('assistant/message', withoutField('stream'), { surfaceOp: 'append' }))
      .toThrow(/invalid settlement fields/)
    expect(session.seq).toBe(0)
    expect(session.surface.nodes).toEqual([])
  })

  it('rejects an assistant/attempt without settlement fields before the log changes', () => {
    const session = Session.create(brandString<SessionId>('assistant-settlement-attempt'))
    const data = JSON.parse(JSON.stringify({ turn: 1, step: 1 })) as SessionEventMap['assistant/attempt']
    expect(() => session.append('assistant/attempt', data)).toThrow(/invalid settlement fields/)
    expect(session.seq).toBe(0)
  })

  it('rejects a settlement whose turn or step is not a non-negative safe integer', () => {
    const session = Session.create(brandString<SessionId>('assistant-settlement-turn'))
    // Negative zero never reaches this path: the append snapshot is JSON, which has no -0.
    for (const turn of [-1, 1.5]) {
      expect(() => session.append('assistant/message', { turn, step: 1, message: assistantMessage(), stream: [] }, { surfaceOp: 'append' }))
        .toThrow(/invalid settlement fields/)
    }
    // A string turn arrives from a producer outside this repository's types.
    const raw = JSON.stringify({ turn: '1', step: 1, message: assistantMessage(), stream: [] })
    const stringTurn = JSON.parse(raw) as SessionEventMap['assistant/message']
    expect(() => session.append('assistant/message', stringTurn, { surfaceOp: 'append' }))
      .toThrow(/invalid settlement fields/)
    expect(session.seq).toBe(0)
  })

  it('accepts a complete settlement', () => {
    const session = Session.create(brandString<SessionId>('assistant-settlement-complete'))
    const event = session.append('assistant/message', {
      turn: 1,
      step: 1,
      message: assistantMessage(),
      stream: [],
    }, { surfaceOp: 'append' })
    expect(event.seq).toBe(0)
    expect(session.seq).toBe(1)
  })

  it('applies the rule the restore path applies, so a written log stays openable', () => {
    const id = brandString<SessionId>('assistant-settlement-restore')
    const header = {
      version: SESSION_FORMAT_VERSION,
      id,
      createdAt: 1,
      isSeeded: false,
      delegationDepth: 0,
    } as const
    const event = JSON.parse(JSON.stringify({
      type: 'assistant/message',
      seq: 0,
      time: 1,
      data: { turn: 1, step: 1, message: assistantMessage(), stream: [] },
      surfaceOp: 'append',
    })) as SessionEvent
    delete (event.data as Record<string, unknown>)['stream']
    // The restore path rejects the event, so the append path must reject it too: a row the
    // restore path refuses would otherwise reach the durable log and fail only on reopen.
    expect(() => Session.fromRestore(id, [event], header, SessionLogOffset(0), 'detached'))
      .toThrow(/invalid settlement fields/)
    const session = Session.create(id)
    expect(() => session.append('assistant/message', event.data as SessionEventMap['assistant/message'], { surfaceOp: 'append' }))
      .toThrow(/invalid settlement fields/)
  })
})
