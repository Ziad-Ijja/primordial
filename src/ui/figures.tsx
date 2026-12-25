import type { Region } from '../data/eras'
import credits from '../data/generated/silhouettes.json'
import { latitude, million } from './format'

interface Credit {
  ratio: number
  kin: string | null
  author: string | null
  licence: string | null
  page: string | null
}
export const CREDITS: Record<string, Credit> = credits

export const licenceName = (url: string) => {
  if (url.includes('/zero/')) return 'CC0'
  if (url.includes('/mark/')) return 'domaine public'
  const [, kind, version] = url.match(/licenses\/([\w-]+)\/([\d.]+)/) ?? []
  return `CC ${kind?.toUpperCase()} ${version}`
}

/** Silhouette of a genus, or nothing when no free and honest image exists. */
export function Silhouette({ genus, className }: { genus: string; className?: string }) {
  if (!CREDITS[genus]) return <span className={className} />
  const image = `url(${import.meta.env.BASE_URL}life/${genus.toLowerCase()}.svg)`
  return <span className={`silhouette ${className}`} style={{ '--image': image } as React.CSSProperties} />
}

/** 1 unit = 100 km, so that every shape drawn with the same `span` is at the same scale. */
export function Shape({ region, span, className }: { region: Region; span?: number; className?: string }) {
  const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = region.silhouette.box
  const size = span ?? Math.max(x1 - x0, y1 - y0) + 2
  const height = span ?? y1 - y0 + 2
  const width = span ?? Math.max(x1 - x0 + 2, size * 0.6)
  return (
    <svg
      viewBox={`${(x0 + x1 - width) / 2} ${(y0 + y1 - height) / 2} ${width} ${height}`}
      className={className}
      aria-hidden="true"
    >
      <path d={region.silhouette.shelf} fill="currentColor" opacity={0.3} />
      <path d={region.silhouette.land} fill="currentColor" fillRule="evenodd" />
    </svg>
  )
}

/** Equal Earth map without the empty oceans at both ends. */
const WORLD_BOX = '-150 -86 312 172'

/** Present-day map with the lands that the ancient continent became. Equal areas everywhere. */
export function TodayMap({ world, region, label }: { world: string; region: Region; label: string }) {
  return (
    <svg viewBox={WORLD_BOX} role="img" aria-label={label} className="w-full">
      <path d={world} fill="currentColor" fillRule="evenodd" opacity={0.2} />
      <path d={region.today.path} fill="currentColor" fillRule="evenodd" />
    </svg>
  )
}

/** Area by latitude, north at the top, like the globe beside it. */
export function LatitudeChart({ region }: { region: Region }) {
  const bands = region.latitudeBands
  const top = Math.max(...bands)
  return (
    <div>
      <div className="relative ml-20">
        <ol className="flex flex-col-reverse gap-0.5">
          {bands.map((area, i) => {
            const from = i * 10 - 90
            const text = `De ${latitude(from)} à ${latitude(from + 10)} : ${area ? million(area) : 'aucune terre'}`
            return (
              <li key={from} title={text} className="h-1.5 hover:bg-wash">
                <span className="sr-only">{text}</span>
                <span
                  className="block h-full rounded-r-xs bg-ink"
                  style={{ width: `${(100 * area) / top}%`, minWidth: area ? 2 : 0 }}
                />
              </li>
            )
          })}
        </ol>
        {([90, 0, -90] as const).map((lat) => (
          <span
            key={lat}
            aria-hidden="true"
            className="absolute right-full mr-2.5 -translate-y-1/2 text-sm whitespace-nowrap text-soft"
            style={{ top: `${50 - lat / 1.8}%` }}
          >
            {lat === 0 ? 'Équateur' : lat > 0 ? 'Pôle Nord' : 'Pôle Sud'}
          </span>
        ))}
        <span className="absolute inset-x-0 top-1/2 h-px bg-ink opacity-50" aria-hidden="true" />
      </div>
    </div>
  )
}
