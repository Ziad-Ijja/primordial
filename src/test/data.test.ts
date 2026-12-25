import { describe, expect, it } from 'vitest'
import { ERAS } from '../data/eras'
import silhouettes from '../data/generated/silhouettes.json'
import { REGION_TEXTS } from '../data/regions'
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
      ...era.data.regions.flatMap((r) => [r.label, r.centre]).map(([lon = 999, lat = 999]) => ({ lon, lat })),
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

  it('describes every continent, and only those', () => {
    const ids = era.data.regions.map((r) => r.id)
    expect(Object.keys(REGION_TEXTS[era.id]).sort()).toEqual([...ids].sort())
    for (const f of Object.values(era.data.fossils))
      for (const s of f.sites) if (s.region) expect(ids).toContain(s.region)
  })

  it('measures continents consistently', () => {
    const land = era.data.regions.reduce((n, r) => n + r.landMkm2, 0)
    // The Earth is 510 million km²; a little land may lie too far from any plate.
    expect(land / 5.1).toBeGreaterThan(era.data.climate.landPercent - 1.5)
    expect(land / 5.1).toBeLessThan(era.data.climate.landPercent + 1.5)
    for (const r of era.data.regions) {
      const area = r.drowned ? r.landMkm2 + r.shelfMkm2 : r.landMkm2
      expect(Math.abs(r.latitudeBands.reduce((n, a) => n + a, 0) - area)).toBeLessThan(0.1)
      expect(r.climate.coldestMonthC).toBeLessThanOrEqual(r.climate.meanC)
      expect(r.climate.warmestMonthC).toBeGreaterThanOrEqual(r.climate.meanC)
      expect(r.latitudes[0]).toBeLessThan(r.latitudes[1] ?? -99)
      for (const share of [r.today.parts, r.today.countries]) {
        expect(share.length).toBeGreaterThan(0)
        expect(share.reduce((n, c) => n + c.percent, 0)).toBeLessThanOrEqual(100.5)
      }
    }
  })

  it('dates its fossils within the window announced on the sheets', () => {
    const [from = 0, to = 0] = era.data.fossilsMa
    expect(era.fossilAges).toBe(`${Math.round(from)} à ${Math.round(to)} Ma`)
    for (const f of Object.values(era.data.fossils))
      for (const s of f.sites) {
        expect(s.ageMa[0]).toBeGreaterThan(to)
        expect(s.ageMa[1]).toBeLessThan(from)
      }
  })
})

it('keeps plants out of the Cambrian', () => {
  expect(TAXA.cambrian.filter((t) => t.kind === 'plant')).toEqual([])
  const cambrian = ERAS.find((e) => e.id === 'cambrian')
  expect(cambrian?.data.regions.flatMap((r) => r.record.plants)).toEqual([])
})

it('credits every borrowed silhouette, all under a licence that allows reuse', () => {
  const genera = Object.values(TAXA).flatMap((l) => l.map((t) => t.genus))
  for (const [genus, c] of Object.entries(silhouettes)) {
    expect(genera).toContain(genus)
    if (c.page) expect(c.licence).toMatch(/creativecommons\.org\/(licenses\/by(-sa)?|publicdomain)\//)
  }
})
