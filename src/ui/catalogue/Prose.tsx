import { useShallow } from 'zustand/react/shallow'
import { format } from '../../route'
import { useStore } from '../../store'
import { words } from './words'

/** A text whose scientific words lead to their notice, and the names of places and genera to their record. */
export function Prose({ children }: { children: string }) {
  const here = useStore(useShallow((s) => ({ era: s.era, region: s.region, taxon: s.taxon, term: s.term })))
  const open = useStore((s) => s.open)
  return words(children, here).map((w, i) => {
    if (typeof w === 'string') return w
    const to = { ...here, term: null, ...(w.elsewhere ? { region: null, taxon: null } : {}), ...w.to }
    return (
      <a
        // biome-ignore lint/suspicious/noArrayIndexKey: the parts of a text never change places
        key={i}
        href={format(to)}
        data-key={w.to.term ?? undefined}
        title={w.elsewhere && `${w.text}, au ${w.elsewhere}`}
        onClick={(e) => {
          // A click with a modifier opens a tab, as any link does.
          if (e.ctrlKey || e.metaKey || e.shiftKey) return
          e.preventDefault()
          open(w.to)
        }}
        className={`word ${w.genus ? 'italic' : ''}`}
      >
        {w.text}
      </a>
    )
  })
}
