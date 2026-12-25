import type { KeyboardEvent } from 'react'
import type { Chapter } from './view'

export const PANEL_ID = 'chapter'

/** Tabs of a record. Arrow keys move between them, as in any tab list. */
export function Chapters({
  chapters,
  current,
  onChoose,
}: {
  chapters: Chapter[]
  current: string | undefined
  onChoose: (id: string) => void
}) {
  const move = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const i = (chapters.findIndex((c) => c.id === current) + step + chapters.length) % chapters.length
    const next = chapters[i]
    if (!next) return
    onChoose(next.id)
    e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[i]?.focus()
  }
  return (
    <div
      role="tablist"
      aria-label="Chapitres de la fiche"
      onKeyDown={move}
      className="flex gap-x-5 border-b border-rule"
    >
      {chapters.map((c) => (
        <button
          key={c.id}
          type="button"
          role="tab"
          aria-selected={c.id === current}
          aria-controls={PANEL_ID}
          tabIndex={c.id === current ? 0 : -1}
          onClick={() => onChoose(c.id)}
          className="chapter"
        >
          {c.label}
          {c.count !== undefined && (
            <span className="ml-1.5 font-normal text-soft tabular-nums">{c.count}</span>
          )}
        </button>
      ))}
    </div>
  )
}
