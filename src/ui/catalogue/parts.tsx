import type { ReactNode } from 'react'

/**
 * What qualifies the text above it: a debate, a doubt, a value that is modelled rather than measured. The
 * kind of reservation is always named in the margin, so that it cannot be mistaken for an established fact.
 */
export function Remark({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="note" className="mt-5 grid grid-cols-[5.5rem_1fr] gap-x-4 border-t border-rule pt-2.5 text-sm">
      <p className="font-semibold text-sage">{label}</p>
      <p className="text-pretty text-soft">{children}</p>
    </div>
  )
}

/** Sites to go further. They open beside the atlas, which keeps its place. */
export function References({ links }: { links: { name: string; url: string }[] }) {
  if (!links.length) return null
  return (
    <div className="mt-6 grid grid-cols-[5.5rem_1fr] gap-x-4 border-t border-rule pt-2.5 text-sm">
      <p className="font-semibold text-sage">Références</p>
      <ul className="space-y-1">
        {links.map((l) => (
          <li key={l.url}>
            <a href={l.url} target="_blank" rel="noreferrer" className="link">
              {l.name}
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Facts({ children }: { children: ReactNode }) {
  return <dl className="mt-3">{children}</dl>
}

export function Fact({ name, value, note }: { name: string; value: ReactNode; note?: string }) {
  return (
    <div className="grid grid-cols-[auto_1fr] gap-x-4 border-t border-rule py-2">
      <dt className="text-soft">{name}</dt>
      <dd className="text-right font-medium tabular-nums">{value}</dd>
      {note && <dd className="col-span-2 text-[0.8125rem] text-soft">{note}</dd>}
    </div>
  )
}

/** Share of the widest bar, or of the whole. */
export function Bar({ percent }: { percent: number }) {
  return (
    <span className="h-1.5 bg-wash">
      <span className="block h-full min-w-0.5 bg-sage" style={{ width: `${percent}%` }} />
    </span>
  )
}

/** Columns shared by every list with bars: name, bar, number. */
export const BAR_ROW = 'grid grid-cols-[1fr_6.5rem_2.75rem] items-center gap-x-3'
