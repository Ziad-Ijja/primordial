import { useStore } from '../store'

const TOGGLES = [
  ['clouds', 'Nuages'],
  ['labels', 'Noms'],
  ['graticule', 'Méridiens'],
  ['rotate', 'Rotation'],
] as const

export function ViewControls() {
  const s = useStore()
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-1 px-5 py-4 lg:absolute lg:bottom-27 lg:left-1/2 lg:-translate-x-1/2 lg:flex-nowrap lg:rounded-full lg:bg-black/70 lg:px-6 lg:py-1.5">
      {TOGGLES.map(([key, label]) => (
        <button
          key={key}
          type="button"
          className="toggle"
          aria-pressed={s[key]}
          onClick={() => s.set({ [key]: !s[key] })}
        >
          {label}
        </button>
      ))}
      <label className="flex items-center gap-3 whitespace-nowrap">
        Vider les océans
        <input
          type="range"
          min={0}
          max={5000}
          step={20}
          value={-s.seaLevel}
          onChange={(e) => s.set({ seaLevel: -Number(e.target.value) })}
          aria-valuetext={`${-s.seaLevel} mètres sous le niveau de l’époque`}
          className="w-32"
        />
        <output className="w-16 text-right text-ash tabular-nums">
          {s.seaLevel === 0 ? '0 m' : `−${(-s.seaLevel).toLocaleString('fr-FR')} m`}
        </output>
      </label>
    </div>
  )
}
