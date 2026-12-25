import { beforeAll, expect, test, vi } from 'vitest'

let tooSlow: typeof import('../globe/pace').tooSlow
beforeAll(async () => {
  // The module reads the address and the motion preference of the browser as it loads.
  vi.stubGlobal('location', { hash: '' })
  vi.stubGlobal('history', { state: null })
  vi.stubGlobal('addEventListener', () => {})
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  tooSlow = (await import('../globe/pace')).tooSlow
})

const gaps = (n: number, ms: number) => Array<number>(n).fill(ms)

test('a smooth globe keeps its resolution', () => {
  expect(tooSlow(gaps(45, 17))).toBe(false)
  expect(tooSlow([...gaps(41, 17), ...gaps(4, 900)])).toBe(false)
})

test('a heavy globe is noticed, even at one image a second', () => {
  expect(tooSlow(gaps(45, 34))).toBe(true)
  expect(tooSlow(gaps(5, 1000))).toBe(true)
})

test('a few images are not enough to tell', () => {
  expect(tooSlow(gaps(4, 1000))).toBeNull()
  expect(tooSlow(gaps(20, 17))).toBeNull()
})
