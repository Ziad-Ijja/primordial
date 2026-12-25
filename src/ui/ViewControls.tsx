import { useStore } from '../store'
import { fr } from './format'

const LAYERS = [
  ['labels', 'Noms'],
  ['clouds', 'Nuages'],
  ['coasts', 'Côtes actuelles'],
  ['graticule', 'Méridiens'],
  ['rotate', 'Rotation'],
] as const

export function ViewControls() {
  const s = useStore()
  const depth = -s.seaLevel
  return (
    <div className="relative z-20 lg:absolute lg:top-5 lg:right-5 lg:w-37">
      <fieldset
        className="flex gap-px overflow-x-auto lg:flex-col lg:items-stretch"
        aria-label="Couches affichées sur le globe"
      >
        {LAYERS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            className="layer shrink-0 text-left max-lg:grow"
            aria-pressed={s[key]}
            onClick={() => s.set({ [key]: !s[key] })}
          >
            {label}
          </button>
        ))}
      </fieldset>
      <label className="flex items-center gap-3 bg-panel px-3.5 py-2 font-medium lg:mt-3 lg:flex-col lg:gap-2 lg:py-3">
        <span className="whitespace-nowrap">Vider l’océan</span>
        <input
          type="range"
          min={0}
          max={5000}
          step={20}
          value={depth}
          onChange={(e) => s.set({ seaLevel: -Number(e.target.value) })}
          aria-valuetext={`${depth} mètres sous le niveau de l’époque`}
          className="min-w-0 grow lg:h-40 lg:w-6 lg:[writing-mode:vertical-lr]"
        />
        <output className="w-16 text-center text-sm tabular-nums">
          {depth === 0 ? 'plein' : `−${fr(depth)}\u00a0m`}
        </output>
      </label>
    </div>
  )
}
