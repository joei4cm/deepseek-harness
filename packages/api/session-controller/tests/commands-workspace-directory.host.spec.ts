/**
 * A Session created in a Workspace whose directory is gone must fail loudly:
 * the Agent creation path ensures the project directory exists, so a missing
 * Workspace directory would otherwise leave an empty directory behind that
 * path and a Session walled inside it.
 */
import { Context } from '@deepseek-ai/cordis'
import AgentRegistry from '@deepseek-ai/dsh-agent'
import type { Agent } from '@deepseek-ai/dsh-agent'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import SessionStore, { type SessionId } from '@deepseek-ai/dsh-session'
import Storage from '@deepseek-ai/dsh-storage'
import { DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import TypertRegistry from '@deepseek-ai/dsh-typert-registry'
import WorkspaceRegistry from '@deepseek-ai/dsh-workspace'
import type { Workspace } from '@deepseek-ai/dsh-workspace/types'
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ApiSessionAgentController,
  type ApiSessionCreateRequest,
  type ApiSessionCreated,
} from '../src/agent.ts'
import { SessionCommandController } from '../src/commands.ts'
import { installSessionReadTestServices } from './test-remote.ts'
import { MemoryStorageBackend } from '../../../storage/storage-domain/tests/helpers/memory-backend.ts'
import { brandString } from '@deepseek-ai/dsh-brand'

const roots: Context[] = []

/** Workspace roots created per test, removed after their context settles. */
const tempDirs: string[] = []

afterEach(async () => {
  await Promise.all(roots.splice(0).map(ctx => ctx.fiber.dispose()))
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

async function harness(): Promise<{
  ctx: Context
  agents: ApiSessionAgentController
  workspace: Workspace
  workspaceDirectory: string
}> {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'dsh-workspace-directory-')))
  tempDirs.push(root)
  const workspaceDirectory = join(root, 'workspace')
  mkdirSync(workspaceDirectory)
  const ctx = new Context()
  roots.push(ctx)
  await ctx.plugin(TypertRegistry)
  await ctx.plugin(SessionStore)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(AgentRegistry)
  await ctx.plugin(Storage)
  ctx.storage.backend.register('memory', new MemoryStorageBackend())
  const storageDomain = new DomainFacility(ctx, { backend: 'memory', routes: {} })
  ctx.storage.mount('domain', storageDomain)
  ctx.provide('storageDomain', storageDomain)
  ctx.provide('sessionPersistence', { list: () => Promise.resolve([]) } as never)
  await ctx.plugin(WorkspaceRegistry)
  ctx.provide('agentDefaultModel', {
    currentSelection: () => ({ provider: 'fixture', model: 'fixture-model' }),
    saveSelection: () => Promise.resolve(),
  } as never)
  await installSessionReadTestServices(ctx)
  const agents = new ApiSessionAgentController(ctx)
  agents.initialize()
  const workspace = await ctx.workspaceRegistry.create(workspaceDirectory)
  return { ctx, agents, workspace, workspaceDirectory }
}

/** A creation outcome that publishes `sessionId` in `cwd` as a stand-in Agent. */
function publishedSession(ctx: Context, sessionId: SessionId) {
  return (request: ApiSessionCreateRequest): Promise<ApiSessionCreated> => {
    const session = ctx.sessions.create(sessionId, { meta: { cwd: request.cwd } })
    return Promise.resolve({
      agent: { id: session.id, session, status: 'idle', ctx } as Agent,
      agentPreset: undefined,
    })
  }
}

describe('Session creation in a Workspace', () => {
  it('creates a Session while the Workspace directory exists', async () => {
    const { ctx, agents, workspace } = await harness()
    const sessionId = brandString<SessionId>('session-in-workspace')
    const createSession = vi.spyOn(agents, 'createSession')
      .mockImplementation(publishedSession(ctx, sessionId))
    const controller = new SessionCommandController(ctx, agents, '/default')

    const created = await controller.create({ workspaceId: workspace.id })

    expect(created).toEqual({ sessionId })
    expect(createSession).toHaveBeenCalledWith(expect.objectContaining({ cwd: workspace.path }))
    expect(workspace.sessionIds).toContain(sessionId)
  })

  it('rejects a Session whose Workspace directory is gone and leaves no directory behind', async () => {
    const { ctx, agents, workspace, workspaceDirectory } = await harness()
    rmSync(workspaceDirectory, { recursive: true })
    const controller = new SessionCommandController(ctx, agents, '/default')

    await expect(controller.create({ workspaceId: workspace.id })).rejects.toMatchObject({
      code: 'session/workspace-directory-missing',
    })
    await expect(controller.create({ workspaceId: workspace.id })).rejects.toThrow(workspaceDirectory)
    expect(existsSync(workspaceDirectory)).toBe(false)
  })
})
