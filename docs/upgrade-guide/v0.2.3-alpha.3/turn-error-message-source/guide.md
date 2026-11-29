---
kind: upgrade-guide
description: "Turn failures preserve HarnessError codes and reject the retired plugin message source."
---

# Update turn error handling and plugin message sources

English | [中文](guide.zh.md)

## Change

Previously, a non-LLM `HarnessError` reported `UNKNOWN` in a `turn/end` error. The loop now reports its own code. A message with source kind `plugin` is rejected before its Session event commits and reports `INVALID_MESSAGE_SOURCE` when it ends a turn.

## Migration

1. Update consumers of `turn/end` error codes to handle the originating `HarnessError` code as well as `UNKNOWN`.
2. Update plugins that emit `{ kind: 'plugin', plugin: '<name>' }` to declare and emit a producer-owned source kind, such as `{ kind: 'plugin:<name>' }` with the actual producer name.
3. Run a turn using the updated plugin and confirm its messages are accepted and the turn does not end with `INVALID_MESSAGE_SOURCE`.
