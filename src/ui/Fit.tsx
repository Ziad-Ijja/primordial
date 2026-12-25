import { useLayoutEffect, useRef } from 'react'

const MAX_PX = 104
const MIN_PX = 40

/** One line of text stretched to its column, first with the width axis of the typeface, then with its size. */
export function Fit({ children }: { children: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    const box = el?.parentElement
    if (!el || !box || !children) return
    const stretch = () => {
      const room = box.clientWidth
      const size = Math.min(MAX_PX, Math.max(MIN_PX, (room / children.length) * 1.75))
      el.style.fontSize = `${size}px`
      let [low, high] = [62, 125]
      for (let i = 0; i < 6; i++) {
        const mid = (low + high) / 2
        el.style.fontStretch = `${mid}%`
        if (el.offsetWidth > room) high = mid
        else low = mid
      }
      el.style.fontStretch = `${low}%`
      if (el.offsetWidth > room) el.style.fontSize = `${(size * room) / el.offsetWidth}px`
    }
    stretch()
    document.fonts.ready.then(stretch)
    const watch = new ResizeObserver(stretch)
    watch.observe(box)
    return () => watch.disconnect()
  }, [children])
  return (
    <span
      ref={ref}
      className="inline-block leading-[0.95] font-extrabold tracking-[-0.015em] whitespace-nowrap"
    >
      {children}
    </span>
  )
}
