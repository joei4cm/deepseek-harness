---
kind: upgrade-guide
description: "Turn 失败保留 HarnessError 错误码并拒绝已退役的 plugin 消息来源。"
---

# 更新 turn 错误处理和插件消息来源

[English](guide.md) | 中文

## 变更

此前，非 LLM 的 `HarnessError` 在 `turn/end` 错误中报告 `UNKNOWN`。loop 现在报告其自身错误码。来源 kind 为 `plugin` 的消息会在 Session 事件提交前被拒绝；若因此结束 turn，错误码为 `INVALID_MESSAGE_SOURCE`。

## 迁移

1. 更新消费 `turn/end` 错误码的程序，使其既能处理原始 `HarnessError` 错误码，也能处理 `UNKNOWN`。
2. 更新发出 `{ kind: 'plugin', plugin: '<name>' }` 的插件，声明并发出生产者专属的来源 kind，例如将 `{ kind: 'plugin:<name>' }` 中的名称替换为实际生产者名称。
3. 使用更新后的插件运行一个 turn，确认消息被接受，且 turn 未以 `INVALID_MESSAGE_SOURCE` 结束。
