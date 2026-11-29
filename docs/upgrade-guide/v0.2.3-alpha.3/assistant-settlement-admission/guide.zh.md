---
kind: upgrade-guide
description: "Session.append 现在拒绝缺少 turn、step 与 stream 这三个被恢复的 Session 所读取的字段的 assistant/message 或 assistant/attempt 载荷。"
---

# 助手结算在追加时即被拒绝

[English](guide.md) | 中文

## 变更

在 0.2.3-alpha.3 中，`Session.append` 会接受缺少 `turn`、`step` 或 `stream` 的 `assistant/message` 或 `assistant/attempt` 事件载荷，并把该行留在持久日志里。恢复路径拒绝这样的行，因此会话写得进去却打不开：故障出现在下次打开时，报 `seed assistant/message at index N has invalid settlement fields`。

现在追加路径在事件进入日志之前应用同一条规则，两条路径共用同一份实现。被拒的事件不会进入日志或持久化队列，生产者在追加调用处就能得到失败，而不是等到下次打开会话。

受影响的是那些追加助手结算却不带这三个字段的生产者——面向 JavaScript API 编写的插件，或任何对载荷做过类型断言的生产者。携带 `turn`、`step` 与 `stream` 的结算不受影响，而 TypeScript 事件映射本来就要求这三个字段。

## 迁移

1. 补上结算字段：`turn` 与 `step` 是不为负的安全整数，`stream` 是模型产生的那串带时间戳的流记录数组。
2. 确认追加成功：调用返回带序号的已提交事件；而被该规则拒绝的载荷会抛出 `session event "assistant/message" at seq N has invalid settlement fields`。
