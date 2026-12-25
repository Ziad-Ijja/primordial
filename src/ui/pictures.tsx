import { useEffect, useRef } from 'react'
import pictures from '../data/generated/pictures.json'

/** Free image from Wikimedia Commons, chosen one by one in pipeline/pictures.py. */
export interface Picture {
  file: string
  width: number
  height: number
  /**
   * A fossil is evidence; a reconstruction is an interpretation, and always announced as one. A scene goes
   * further: it imagines the surroundings and the behaviour.
   */
  kind: 'fossil' | 'reconstruction' | 'scene'
  /** Latin names stand between asterisks. */
  caption: string
  /** Not the genus itself: a relative, or a specimen named no further than the group. */
  group: boolean
  /** Drawn on white: shown whole, on the paper itself. */
  cutout: boolean
  author: string
  licence: string
  licenceUrl: string | null
  page: string
}
export const PICTURES = pictures as unknown as Record<string, Picture[]>

/** The picture that stands for a genus. Scenes never do: the subject may be small, or one among others. */
export const portrait = (genus: string) => PICTURES[genus]?.find((p) => p.kind !== 'scene')

export const KIND = { fossil: 'Fossile', reconstruction: 'Reconstitution', scene: 'Vue d’artiste' }

const url = (file: string, small?: boolean) =>
  `${import.meta.env.BASE_URL}life/photos/${small ? 'small/' : ''}${file}`

/**
 * Fills its frame; the whole image is in the viewer. Tall ones keep their upper part, where the head is.
 * `large` takes the full file, at its own proportions if no frame is given.
 */
export function Thumb({
  picture: p,
  large,
  className,
}: {
  picture: Picture
  large?: boolean
  className?: string
}) {
  const fit = p.cutout ? 'object-contain mix-blend-multiply' : 'bg-plate object-cover'
  return (
    <img
      src={url(p.file, !large)}
      width={p.width}
      height={p.height}
      alt=""
      loading="lazy"
      decoding="async"
      className={`${fit} ${p.height > p.width ? 'object-[50%_20%]' : ''} ${className}`}
    />
  )
}

/** The whole image, never cropped. */
export function Whole({ picture: p, className }: { picture: Picture; className?: string }) {
  return (
    <img
      src={url(p.file)}
      width={p.width}
      height={p.height}
      alt={`${KIND[p.kind]} : ${p.caption.replaceAll('*', '')}`}
      className={`block h-auto w-auto max-w-full ${p.cutout ? 'mix-blend-multiply' : 'bg-plate'} ${className}`}
    />
  )
}

/** What is seen, evidence or interpretation, with Latin names in italics. */
export function Label({ picture: p }: { picture: Picture }) {
  return (
    <>
      <span className="font-semibold text-sage">{KIND[p.kind]}.</span>{' '}
      {p.caption
        .split('*')
        // biome-ignore lint/suspicious/noArrayIndexKey: the parts of a caption never move
        .map((part, i) => (i % 2 ? <i key={i}>{part}</i> : part))}
    </>
  )
}

export function Caption({ picture: p }: { picture: Picture }) {
  return (
    <>
      <Label picture={p} />.{' '}
      <a href={p.page} target="_blank" rel="noreferrer" className="link">
        {p.author}
      </a>
      ,{' '}
      {p.licenceUrl ? (
        <a href={p.licenceUrl} target="_blank" rel="noreferrer" className="link">
          {p.licence}
        </a>
      ) : (
        p.licence
      )}
    </>
  )
}

/** One image at a time, whole, with its caption and credit. Arrow keys go from one to the next. */
export function Viewer({
  pictures,
  at,
  onMove,
  onClose,
}: {
  pictures: Picture[]
  at: number
  onMove: (to: number) => void
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
    close.current?.focus()
  }, [])
  const p = pictures[at]
  if (!p) return null
  const step = (by: number) => onMove((at + by + pictures.length) % pictures.length)
  const several = pictures.length > 1
  return (
    <dialog
      ref={dialog}
      aria-label="Galerie"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
      onKeyDown={(e) => {
        const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
        if (by && several) step(by)
      }}
      className="paper m-auto max-h-[94svh] w-fit max-w-[min(64rem,calc(100%-2rem))]"
    >
      <Whole key={p.file} picture={p} className="mx-auto max-h-[72svh]" />
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3 px-5 py-4 text-sm">
        <p className="max-w-[34rem] grow basis-60 text-pretty">
          <Caption picture={p} />
        </p>
        <div className="flex items-center gap-4">
          {several && (
            <>
              <button type="button" onClick={() => step(-1)} className="link min-h-9">
                Précédente
              </button>
              <span className="text-soft tabular-nums">
                {at + 1} sur {pictures.length}
              </span>
              <button type="button" onClick={() => step(1)} className="link min-h-9">
                Suivante
              </button>
            </>
          )}
          <button
            ref={close}
            type="button"
            onClick={() => dialog.current?.close()}
            className="border border-ink px-4 py-1.5 hover:bg-wash"
          >
            Fermer
          </button>
        </div>
      </div>
    </dialog>
  )
}
