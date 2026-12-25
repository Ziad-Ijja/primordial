import { beforeAll, expect, it, vi } from 'vitest'

let store: typeof import('../store').useStore
let follow = () => {}
const entries: { state: unknown; hash: string }[] = [{ state: null, hash: '#permian' }]

/** A browser history reduced to what the store uses. */
const show = () => {
  const { state, hash } = entries[entries.length - 1] ?? { state: null, hash: '' }
  vi.stubGlobal('location', { hash })
  vi.stubGlobal('history', {
    state,
    pushState: (next: unknown, _: string, to: string) => {
      entries.push({ state: next, hash: to })
      show()
    },
  })
}

beforeAll(async () => {
  show()
  vi.stubGlobal('addEventListener', (_: string, f: () => void) => {
    follow = f
  })
  store = (await import('../store')).useStore
})

it('remembers the record that led to this one, and forgets it when going back', () => {
  const { open } = store.getState()
  expect(store.getState().from).toBeNull()

  open({ region: 'gondwana' })
  open({ era: 'cambrian', region: 'baltica' })
  expect(store.getState()).toMatchObject({
    era: 'cambrian',
    region: 'baltica',
    from: { era: 'permian', region: 'gondwana' },
    returning: false,
  })

  entries.pop()
  show()
  follow()
  expect(store.getState()).toMatchObject({
    era: 'permian',
    region: 'gondwana',
    from: { era: 'permian', region: null },
    returning: true,
  })
})
