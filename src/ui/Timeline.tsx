import { eraById } from '../data/eras'
import { TIMESCALE } from '../data/timescale'
import { useStore } from '../store'

const START = TIMESCALE[0].from

/** The Phanerozoic to scale. The three reconstructed periods are buttons, the rest gives context. */
export function Timeline() {
  const era = useStore((s) => s.era)
  const goTo = useStore((s) => s.goTo)
  return (
    <nav aria-label="Échelle des temps géologiques" className="px-5 pt-4 pb-3 lg:px-8 lg:pb-5">
      <ol className="flex h-13 items-end gap-px">
        {TIMESCALE.map((p, i) => {
          const to = TIMESCALE[i + 1]?.from ?? 0
          const id = 'era' in p ? p.era : null
          const active = id === era
          return (
            <li
              key={p.name}
              style={{ flexGrow: ((p.from - to) / START) * 100, flexBasis: 0 }}
              className={id ? 'min-w-20 lg:min-w-0' : 'min-w-0'}
            >
              {id ? (
                <button
                  type="button"
                  aria-current={active ? 'true' : undefined}
                  onClick={() => goTo(id)}
                  className="group flex w-full flex-col justify-end text-left"
                >
                  <span
                    className={`truncate pb-1 max-sm:text-sm ${active ? 'font-medium text-white' : 'text-bone/80 group-hover:text-white'}`}
                  >
                    {p.name}
                  </span>
                  <span
                    className={`block transition-[height] duration-300 ${active ? 'h-5' : 'h-3 group-hover:h-4'}`}
                    style={{ background: eraById(id).color }}
                  />
                </button>
              ) : (
                <>
                  <span className="block truncate pb-1 text-sm text-ash/70 max-lg:invisible">
                    {p.from - to > 24 ? p.name : '\u00a0'}
                  </span>
                  <span className="block h-1.5 opacity-35" style={{ background: p.color }} />
                </>
              )}
            </li>
          )
        })}
      </ol>
      <p className="mt-1.5 flex justify-between text-sm text-ash">
        <span>539 millions d’années</span>
        <span>Aujourd’hui</span>
      </p>
    </nav>
  )
}
