import { Component, lazy, type ReactNode, Suspense, useEffect } from 'react'
import { eraById } from './data/eras'
import { LabelLayer } from './globe/labels'
import { useStore } from './store'
import { EraPanel } from './ui/EraPanel'
import { SpeciesPanel } from './ui/SpeciesPanel'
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
      className="absolute top-1/2 left-1/2 max-w-xs -translate-1/2 rounded bg-black/70 px-4 py-2 text-center"
    >
      {children}
    </p>
  )
}

export function App() {
  const era = useStore((s) => s.era)
  const shown = useStore((s) => s.shown)
  const error = useStore((s) => s.error)
  useEffect(() => {
    document.title = `${eraById(era).name} · Primordial`
  }, [era])

  return (
    <div
      style={{ '--era': eraById(era).color } as React.CSSProperties}
      className="flex min-h-full flex-col lg:relative lg:block lg:h-full lg:overflow-hidden"
    >
      <main className="sticky top-0 z-10 h-[52svh] shrink-0 touch-none bg-void lg:absolute lg:z-auto lg:inset-0 lg:h-auto">
        <GlobeBoundary>
          <Suspense>
            <Globe />
          </Suspense>
          <LabelLayer />
          <div className="frame" aria-hidden="true" />
        </GlobeBoundary>
        {error ? <Notice>{error}</Notice> : shown !== era && <Notice>Chargement du globe…</Notice>}
      </main>
      <div className="order-first lg:absolute lg:inset-x-0 lg:bottom-0">
        <Timeline />
      </div>
      <EraPanel />
      <SpeciesPanel />
      <ViewControls />
    </div>
  )
}
