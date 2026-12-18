import PageHeader from '../../ui/PageHeader'
import LoadoutContainer from './LoadoutContainer'

// /fps-loadout: the player's whole kit in one view, with the craft bench
// beside it and the totals below. Behind the fpsLoadout flag (App.jsx).
export default function FpsLoadout() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="FPS loadout"
        description="Put together a kit, tune each piece on the craft bench, and see what it adds up to."
      />
      <p className="rounded-lg border border-line bg-surface-card px-4 py-3 text-sm text-ink-muted">
        This page is still being built. Its layout and numbers may change.
      </p>
      <LoadoutContainer />
    </div>
  )
}
