---
kind: upgrade-guide
description: "Session.append now rejects an assistant/message or assistant/attempt whose payload lacks the turn, step, and stream a restored Session reads."
---

# An assistant settlement is refused at append time

English | [中文](guide.zh.md)

## Change

In 0.2.3-alpha.3, `Session.append` accepted an `assistant/message` or `assistant/attempt` event whose payload omitted `turn`, `step`, or `stream`, and the durable log kept the row. The restore path refuses such a row, so the session could be written but not reopened: the failure appeared at the next open as `seed assistant/message at index N has invalid settlement fields`.

The append path now applies the same rule before the event enters the log, and both paths share one implementation of it. A rejected event never reaches the log or the persistence queue, so the producer learns at the append call instead of at the next session open.

Affected: producers that append an assistant settlement without those three fields — a plugin written against the JavaScript API, or any producer that casts its payload. A settlement that carries `turn`, `step`, and `stream` is unaffected, and the TypeScript event map already required them.

## Migration

1. Append the settlement fields: `turn` and `step` as non-negative safe integers, and `stream` as the array of the timed stream records the model produced.
2. Confirm the append succeeds: the call returns the committed event with its sequence number, while a payload the rule refuses throws `session event "assistant/message" at seq N has invalid settlement fields`.
