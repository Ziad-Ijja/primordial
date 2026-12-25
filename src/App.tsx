import { Component, lazy, type ReactNode, Suspense, useEffect } from 'react'
import { eraById } from './data/eras'
import { REGION_TEXTS } from './data/regions'
import { LabelLayer, Tooltip } from './globe/dom'
import { useStore } from './store'
import { Sheet } from './ui/Sheet'
import { Timeline } from './ui/Timeline'
import { ViewControls } from './ui/ViewControls'

const Globe = lazy(() => import('./globe/Globe'))

class GlobeBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return <Notice>Ce navigateur ne peut pas afficher le globe : il faut WebGPU ou WebGL 2.</Notice>
  }
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <p
      role="status"
      className="absolute top-1/2 left-1/2 max-w-xs -translate-1/2 bg-bone px-4 py-2 text-center font-medium text-black lg:left-[calc(50%+var(--sheet)/2)]"
    >
      {children}
    </p>
  )
}

export function App() {
  const id = useStore((s) => s.era)
  const region = useStore((s) => s.region)
  const taxon = useStore((s) => s.taxon)
  const shown = useStore((s) => s.shown)
  const error = useStore((s) => s.error)
  const era = eraById(id)
  useEffect(() => {
    const name = taxon ?? (region && REGION_TEXTS[id][region]?.name)
    document.title = [name, era.name, 'Primordial'].filter(Boolean).join(', ')
  }, [id, era, region, taxon])

  return (
    <div
      style={{ '--era': era.color, '--stage': era.stageColor, '--ink': era.ink } as React.CSSProperties}
      className="flex min-h-full flex-col lg:relative lg:block lg:h-full lg:overflow-hidden"
    >
      <Timeline />
      <main className="sticky top-14 z-10 h-[46svh] shrink-0 touch-none bg-void lg:absolute lg:inset-0 lg:z-0 lg:h-auto">
        <GlobeBoundary>
          <Suspense>
            <Globe />
          </Suspense>
          <LabelLayer />
          <Tooltip />
        </GlobeBoundary>
        {error ? <Notice>{error}</Notice> : shown !== id && <Notice>Chargement du globe…</Notice>}
      </main>
      <ViewControls />
      <Sheet />
    </div>
  )
}
