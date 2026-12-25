import { eraById } from '../data/eras'
import { ERATHEMS, TIMESCALE } from '../data/timescale'
import { useStore } from '../store'
import { fr } from './format'

const START = TIMESCALE[0].from

/** Share of the width on phones: the mapped periods need room for a finger, the others only keep their place. */
const NARROW = { mapped: 24, other: 1.5 }

const PERIODS = TIMESCALE.map((p, i) => ({
  ...p,
  to: TIMESCALE[i + 1]?.from ?? 0,
  id: 'era' in p ? p.era : null,
}))
type Period = (typeof PERIODS)[number]

const SCALE = ERATHEMS.map((e, i) => {
  const to = ERATHEMS[i + 1]?.from ?? 0
  return { ...e, to, periods: PERIODS.filter((p) => p.from <= e.from && p.from > to) }
})

const narrow = (p: Period) => (p.id ? NARROW.mapped : NARROW.other)

const share = (time: number, onPhone: number) =>
  ({ '--time': time, '--narrow': onPhone }) as React.CSSProperties

function PeriodCell({ period: p }: { period: Period }) {
  const era = useStore((s) => s.era)
  const open = useStore((s) => s.open)
  const range = `${p.name}, ${fr(p.from, 1)} à ${fr(p.to, 1)}\u00a0Ma`
  const content = (
    <>
      <span
        className={`period-band whole h-8 leading-8 lg:h-6 lg:text-[0.8125rem] lg:leading-6 ${p.id ? '' : 'max-lg:text-transparent'}`}
      >
        <span>{p.name}</span>
      </span>
      <span
        className={`period-date whole h-5 text-xs leading-5 text-soft tabular-nums ${p.id ? '' : 'max-lg:invisible'}`}
      >
        <span>{fr(p.from, 1)}</span>
        <span>Ma</span>
      </span>
    </>
  )
  const { id } = p
  const style = { '--ics': p.color } as React.CSSProperties
  if (!id)
    return (
      <div className="period" style={style} title={`${range}. Pas encore de globe pour cette période.`}>
        {content}
      </div>
    )
  return (
    <button
      type="button"
      className="period"
      style={style}
      title={range}
      aria-current={id === era ? 'true' : undefined}
      onClick={() => open({ era: id, region: null, taxon: null })}
    >
      {content}
    </button>
  )
}

/** The Phanerozoic to scale: eras, periods, and the exact age of the globe on screen. Mapped periods are buttons. */
export function Timeline() {
  const { mapMa } = eraById(useStore((s) => s.era)).data
  return (
    <nav
      aria-label="Échelle des temps géologiques"
      className="paper sticky top-0 z-30 border-b border-rule lg:absolute lg:inset-x-0 lg:top-auto lg:bottom-0 lg:h-(--timeline) lg:border-t lg:border-b-0"
    >
      <ol className="flex">
        {SCALE.map((e, i) => (
          <li
            key={e.name}
            className={`span ${i ? 'border-l border-ink' : ''}`}
            style={share(
              e.from - e.to,
              e.periods.reduce((n, p) => n + narrow(p), 0),
            )}
          >
            <span className="hidden h-[1.0625rem] justify-center font-serif text-sm leading-[1.0625rem] lg:flex">
              {e.name}
            </span>
            <ol className="flex">
              {e.periods.map((p, k) => (
                <li
                  key={p.name}
                  className={`span ${k ? 'border-l border-earth/50' : ''}`}
                  style={share(p.from - p.to, narrow(p))}
                >
                  <PeriodCell period={p} />
                </li>
              ))}
            </ol>
          </li>
        ))}
      </ol>
      <p
        className="pointer-events-none absolute top-0 hidden h-[1.0625rem] border-l-2 border-ink pl-1.5 text-xs leading-[1.0625rem] font-semibold whitespace-nowrap tabular-nums transition-[left] duration-500 motion-reduce:transition-none lg:block"
        style={{ left: `${(100 * (START - mapMa)) / START}%` }}
      >
        Globe à {fr(mapMa)}&nbsp;Ma
      </p>
    </nav>
  )
}
