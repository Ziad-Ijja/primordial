import { useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { useStore } from '../store'

/**
 * Decides when the globe is drawn. Left alone, three.js redraws at the rate of the screen, up to 240 times
 * a second, even when nothing changes. Here: about 60 images a second while something moves, about 35 for the
 * slow rotation, and none at all the rest of the time.
 */

/** Shortest time between two images, in ms. Below one refresh of a 60 Hz screen, so that none is skipped there. */
const MOVING = 11
const TURNING = 24

let until = 0
/** A wake during a very long image still gets its next one. */
let asked = false
let start = () => {}

/** Asks for smooth drawing during the next moments. Call it for any change that shows on the globe. */
export function wake(ms = 1500) {
  until = Math.max(until, performance.now() + ms)
  asked = true
  start()
}

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

/** The slow rotation stops as soon as the visitor takes an interest in a place. */
export const turning = () => {
  const s = useStore.getState()
  return s.rotate && !reducedMotion && !s.taxon && !s.region && !s.hovered
}

/** Share of the full resolution. A computer that cannot keep up goes down one step at a time. */
const STEPS = [1, 0.8, 0.65]
/** Above this many ms between two images, the globe feels heavy. */
const SLOW = 26
/** Judged over this many images, or this many ms on a computer too slow to draw them in that time. */
const SAMPLE = 45
const PATIENCE = 2500
/** Times in a row before the resolution goes down, since it never comes back up: loading alone must not do it. */
const STRIKES = 3

/** Whether the time between recent images is too long; null while there is not enough to tell. */
export function tooSlow(gaps: number[]) {
  const total = gaps.reduce((a, b) => a + b, 0)
  if (gaps.length < SAMPLE && (gaps.length < 5 || total < PATIENCE)) return null
  // The median ignores the few long images due to loading.
  return ([...gaps].sort((a, b) => a - b)[gaps.length >> 1] as number) > SLOW
}

/** More pixels than this cost a lot and hardly show. */
const MAX_PIXELS = 5e6

export function resolution(width: number, height: number, step: number) {
  const full = Math.min(devicePixelRatio, 2, Math.max(1, Math.sqrt(MAX_PIXELS / (width * height || 1))))
  return full * (STEPS[step] as number)
}

export function Pace({ step, onSlow }: { step: number; onSlow: () => void }) {
  const advance = useThree((s) => s.advance)
  const size = useThree((s) => s.size)
  const slow = useRef(onSlow)
  slow.current = onSlow

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new size or resolution clears the canvas
  useEffect(() => wake(), [size, step])

  useEffect(() => {
    let raf = 0
    let last = 0
    let clock = 0
    let gaps: number[] = []
    let resumed = true
    let strikes = 0
    const tick = (now: number) => {
      const moving = asked || now < until
      if (!moving && !turning()) {
        raf = 0
        resumed = true
        return
      }
      raf = requestAnimationFrame(tick)
      const gap = now - last
      if (gap < (moving ? MOVING : TURNING)) return
      last = now
      asked = false
      // Animations carry on where they stopped instead of jumping over the pause.
      clock += Math.min(gap, 50) / 1000
      advance(clock)
      // The first gap after a pause is the pause itself.
      if (moving && !resumed) gaps.push(gap)
      else gaps = []
      resumed = false
      const slowed = tooSlow(gaps)
      if (slowed === null) return
      gaps = []
      strikes = slowed ? strikes + 1 : 0
      if (strikes === STRIKES && step < STEPS.length - 1) slow.current()
    }
    start = () => {
      raf ||= requestAnimationFrame(tick)
    }
    start()
    const stop = useStore.subscribe(() => wake())
    return () => {
      stop()
      start = () => {}
      cancelAnimationFrame(raf)
    }
  }, [advance, step])
  return null
}
