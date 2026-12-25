import { useStore } from '../store'
import { fr } from './format'
import { Icon } from './icons'

/** Commands of the globe by purpose. `short` is for phones, where all of them stand on one line. */
const GROUPS = [
  {
    name: 'Repères géographiques',
    layers: [
      { key: 'labels', label: 'Noms des lieux', short: 'Noms' },
      { key: 'graticule', label: 'Méridiens et parallèles', short: 'Méridiens' },
      { key: 'coasts', label: 'Côtes actuelles', short: 'Côtes' },
    ],
  },
  {
    name: 'Rendu du globe',
    layers: [
      { key: 'clouds', label: 'Nuages simulés', short: 'Nuages' },
      { key: 'rotate', label: 'Rotation automatique', short: 'Rotation' },
    ],
  },
] as const

const DEEPEST = 5000

const metres = (depth: number) => `${depth ? '−' : ''}${fr(depth)}\u00a0m`

function SeaLevel() {
  const depth = Math.abs(useStore((s) => s.seaLevel))
  const set = useStore((s) => s.set)
  return (
    <label className="flex items-center gap-3 px-5 pt-1 pb-2 text-[0.8125rem] text-dim lg:flex-col lg:items-end lg:gap-2.5 lg:p-0 lg:pr-2">
      <span className="whitespace-nowrap text-bone">Niveau marin</span>
      <span className="relative grow lg:h-[min(9rem,22svh)] lg:grow-0">
        <input
          type="range"
          min={0}
          max={DEEPEST}
          step={20}
          value={depth}
          onChange={(e) => set({ seaLevel: -Number(e.target.value) })}
          aria-valuetext={`${depth} mètres sous le niveau de l’époque`}
          className="gauge block max-lg:w-full"
        />
        {[0, DEEPEST].map((m) => (
          <span
            key={m}
            aria-hidden="true"
            className="absolute right-full mr-1.5 hidden -translate-y-1/2 text-xs whitespace-nowrap tabular-nums lg:block"
            style={{ top: m ? 'calc(100% - 2px)' : 2 }}
          >
            {metres(m)}
          </span>
        ))}
      </span>
      <output
        className={`min-w-16 text-right whitespace-nowrap text-bone tabular-nums ${depth ? '' : 'lg:invisible'}`}
      >
        {metres(depth)}
      </output>
    </label>
  )
}

export function ViewControls() {
  const s = useStore()
  return (
    <div className="relative z-20 bg-void lg:absolute lg:top-0 lg:right-0 lg:flex lg:flex-col lg:items-end lg:gap-6 lg:p-4 lg:pl-3">
      <div className="rail flex lg:flex-col">
        {GROUPS.map((g, i) => (
          <fieldset
            key={g.name}
            aria-label={g.name}
            className={`flex lg:flex-col ${i ? 'grow-2 lg:mt-1.5 lg:border-t lg:border-bone/25 lg:pt-1.5' : 'grow-3'}`}
          >
            {g.layers.map(({ key, label, short }) => (
              <button
                key={key}
                type="button"
                className="layer"
                aria-label={label}
                aria-pressed={s[key]}
                onClick={() => s.set({ [key]: !s[key] })}
              >
                <span className="layer-icon">
                  <Icon name={key} />
                </span>
                <span className="layer-name max-lg:hidden">{label}</span>
                <span className="lg:hidden">{short}</span>
              </button>
            ))}
          </fieldset>
        ))}
      </div>
      <SeaLevel />
    </div>
  )
}
