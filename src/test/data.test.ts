import { describe, expect, it } from 'vitest'
import { ERAS } from '../data/eras'
import { TAXA } from '../data/taxa'
import { TIMESCALE } from '../data/timescale'

describe.each(ERAS)('$id', (era) => {
  it('has a fossil record for every genus sheet, and no orphan record', () => {
    expect(TAXA[era.id].map((t) => t.genus).sort()).toEqual(Object.keys(era.data.fossils).sort())
    for (const f of Object.values(era.data.fossils)) {
      expect(f.sites.length).toBeGreaterThan(0)
      expect(f.sites.reduce((n, s) => n + s.n, 0)).toBe(f.occurrences)
    }
  })

  it('places everything on the globe', () => {
    const points = [
      ...era.data.continents,
      ...era.seas,
      era.view,
      ...Object.values(era.data.fossils).flatMap((f) => f.sites),
    ]
    for (const p of points) {
      expect(Math.abs(p.lon)).toBeLessThanOrEqual(180)
      expect(Math.abs(p.lat)).toBeLessThanOrEqual(90)
    }
  })

  it('maps an age that belongs to its period', () => {
    const i = TIMESCALE.findIndex((p) => 'era' in p && p.era === era.id)
    expect(era.data.mapMa).toBeLessThan(TIMESCALE[i]?.from ?? 0)
    expect(era.data.mapMa).toBeGreaterThan(TIMESCALE[i + 1]?.from ?? 0)
  })

  it('keeps atmospheric values ordered and plausible', () => {
    const { low, median, high } = era.data.o2Percent
    expect(low).toBeLessThan(median)
    expect(median).toBeLessThan(high)
    expect(era.data.climate.gmstC).toBeGreaterThan(5)
    expect(era.data.climate.gmstC).toBeLessThan(35)
  })
})
