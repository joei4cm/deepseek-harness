/** Real-service composition: an approval-policy switch must not read as active Desktop work. */

import { Context } from '@deepseek-ai/cordis'
import { mountAgentLoopTestDependencies, mountAgentLoopTestHarness } from '@deepseek-ai/dsh-agent-loop-testkit'
import { brandString } from '@deepseek-ai/dsh-brand'
import LocalJobRegistry from '@deepseek-ai/dsh-jobs-local'
import type { SessionId } from '@deepseek-ai/dsh-session'
import ApprovalService from '@deepseek-ai/dsh-user-approval'
import { expect, it, onTestFinished } from 'vitest'
import { installDesktopQuitInspection } from '../src/quit-inspection.ts'
import { installDesktopUpdateTaskControl } from '../src/update-tasks.ts'

it('reports no active work for an idle session that only holds an approval-policy notice', async () => {
  const ctx = new Context()
  onTestFinished(() => ctx.fiber.dispose())
  await mountAgentLoopTestDependencies(ctx)
  await mountAgentLoopTestHarness(ctx)
  await ctx.plugin(LocalJobRegistry)
  await ctx.plugin(ApprovalService)
  const { agent } = await ctx.agents.create({ sessionId: brandString<SessionId>('quit-approval') })
  ctx.approval.setPolicy(agent, 'never')

  expect(agent.inbox.nextStep.map(message => message.source.kind)).toEqual(['user-approval'])
  expect(await installDesktopQuitInspection(ctx)()).toEqual({ activeTasks: false, scheduledTasks: false })
  expect(await installDesktopUpdateTaskControl(ctx)('inspect')).toBe(false)
})
