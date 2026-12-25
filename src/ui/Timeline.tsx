import { eraById } from '../data/eras'
import { TIMESCALE } from '../data/timescale'
import { useStore } from '../store'
import { fr } from './format'

const START = TIMESCALE[0].from

/** The Phanerozoic to scale, in the colours of the official chart. The three mapped periods are buttons. */
export function Timeline() {
  const era = useStore((s) => s.era)
  const open = useStore((s) => s.open)
  return (
    <nav
      aria-label="Échelle des temps géologiques"
      className="sticky top-0 z-30 bg-void lg:absolute lg:inset-x-0 lg:top-auto lg:bottom-0"
    >
      <ol className="flex h-14 gap-px lg:h-(--timeline)">
        {TIMESCALE.map((p, i) => {
          const to = TIMESCALE[i + 1]?.from ?? 0
          const id = 'era' in p ? p.era : null
          const wide = p.from - to > 40
          const share = { flexGrow: ((p.from - to) / START) * 100, flexBasis: 0 }
          if (!id)
            return (
              <li
                key={p.name}
                style={{ ...share, background: `color-mix(in oklab, ${p.color} 34%, #0b0c0e)` }}
                title={`${p.name}, à partir de ${fr(p.from, 1)} millions d’années`}
                className="flex min-w-0 flex-col justify-between overflow-hidden px-2.5 py-2 text-sm max-xl:[font-stretch:75%] text-bone/85 max-lg:grow-[1.5]! max-lg:p-0"
              >
                <span className={`truncate max-lg:hidden ${wide ? '' : 'lg:invisible'}`}>{p.name}</span>
                <span className={`text-bone/65 tabular-nums max-lg:hidden ${wide ? '' : 'lg:invisible'}`}>
                  {fr(p.from)}
                </span>
              </li>
            )
          const e = eraById(id)
          const active = id === era
          return (
            <li key={p.name} style={share} className="relative min-w-0 max-lg:grow-[24]!">
              <button
                type="button"
                aria-current={active ? 'true' : undefined}
                onClick={() => open({ era: id, region: null, taxon: null })}
                style={{ background: p.color, color: e.ink }}
                className={`absolute inset-x-0 bottom-0 flex flex-col justify-between px-2.5 py-2 text-left transition-[top] duration-200 focus-visible:z-10 focus-visible:outline-sun motion-reduce:transition-none ${active ? 'top-0 lg:-top-4' : 'top-0 hover:lg:-top-1.5'}`}
              >
                <span
                  className={`truncate max-lg:text-[0.9375rem] max-xl:[font-stretch:70%] ${active ? 'font-extrabold xl:text-lg' : 'font-semibold'}`}
                >
                  {p.name}
                </span>
                <span className="text-sm tabular-nums max-lg:hidden">{fr(p.from)}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
