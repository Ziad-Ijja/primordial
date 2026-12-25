import { expect, it } from 'vitest'
import { format, parse } from '../route'

it('round-trips every depth of the sheet', () => {
  for (const hash of [
    '#permian',
    '#permian/gondwana',
    '#permian/Dimetrodon',
    '#permian/gondwana/Eurydesma',
    '#permian/pangee',
    '#permian/gondwana/Eurydesma/bivalves',
  ])
    expect(format(parse(hash) ?? { era: 'cambrian', region: null, taxon: null, term: null })).toBe(hash)
})

it('ignores what does not exist in that era', () => {
  expect(parse('#silurian')).toBeNull()
  expect(parse('#cambrian/laurussia/Dimetrodon')).toEqual({
    era: 'cambrian',
    region: null,
    taxon: null,
    term: null,
  })
})
