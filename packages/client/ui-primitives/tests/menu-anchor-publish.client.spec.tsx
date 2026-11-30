// @vitest-environment jsdom
/** A portalled menu publishes its anchor element only when the element changes. */
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { Profiler, useSyncExternalStore } from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { Menu } from '../src/client/Menu.tsx'

afterEach(cleanup)

/**
 * Counts the commits a portalled menu makes while a store notifies it.
 *
 * A menu republishes its anchor after every commit, because an external ref
 * can attach late or swap its element without changing identity. Publishing
 * the same element again queues a state update React cannot always absorb —
 * each such update adds a commit of its own — so a page of menus commits
 * several times per store notification. The commit count is the only
 * observable of that difference, because the published element is not
 * rendered anywhere.
 */
async function countCommits(open: boolean): Promise<number> {
  const anchor = document.createElement('button')
  document.body.append(anchor)
  const anchorRef = { current: anchor }
  const store = createSnapshotStore({ value: 0 })
  let commits = 0
  function Fixture() {
    const { value } = useSyncExternalStore(
      onChange => store.subscribe(onChange),
      () => store.getSnapshot(),
    )
    return <Profiler id="menu" onRender={() => { commits++ }}>
      <Menu open={open} portal anchorRef={anchorRef} anchor={<button>{value}</button>}
        onClose={() => {}} items={[{ id: 'copy', label: 'Copy' }]} />
    </Profiler>
  }
  render(<Fixture />)
  // The first notification settles the mount: an open menu publishes its
  // anchor then, and that publication is the update under test.
  await act(async () => { store.set({ value: 1 }) })
  commits = 0
  for (let value = 2; value <= 6; value++) {
    await act(async () => { store.set({ value }) })
  }
  return commits
}

it('commits once per store notification while a closed portal menu republishes the same anchor', async () => {
  expect(await countCommits(false)).toBe(5)
})

it('commits once per store notification while an open portal menu republishes the same anchor', async () => {
  expect(await countCommits(true)).toBe(5)
  expect(screen.queryByRole('menu')).not.toBeNull()
})
