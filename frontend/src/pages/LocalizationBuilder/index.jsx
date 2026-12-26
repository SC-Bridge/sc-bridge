import { useState, useEffect, useCallback, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  useLocalizationConfig,
  saveLocalizationConfig,
  useLocalizationShipOrder,
  saveLocalizationShipOrder,
  useFleet,
  useShips,
  useStatus,
  useRsiAccounts,
} from '../../hooks/useAPI'
import AccountFilter from '../../components/AccountFilter'
import useAccountFilter from '../../hooks/useAccountFilter'
import PageHeader from '../../ui/PageHeader'
import Tabs from '../../ui/Tabs'
import Button from '../../ui/Button'
import LoadingState from '../../ui/LoadingState'
import ErrorState from '../../ui/ErrorState'
import { CATEGORY_FIELDS } from './constants'
import { fileSummary, hasAnythingOn } from './localizationFacts'
import FleetOrderSection from './FleetOrderSection'
import ItemLabelsSection from './ItemLabelsSection'
import EnhancementsSection from './EnhancementsSection'
import PreviewDownloadSection from './PreviewDownloadSection'
import KeyBrowserSection from './KeyBrowserSection'
import CommunityPacksTab from './CommunityPacksTab'
import WhatsChangedBanner from './WhatsChangedBanner'
import YourFile from './YourFile'

// The page's sections, as tabs kept in ?section (fleet has no param).
const SECTIONS = [
  { id: 'fleet', label: 'Ship order' },
  { id: 'labels', label: 'Item labels' },
  { id: 'enhancements', label: 'Enhancements' },
  { id: 'packs', label: 'Community packs' },
  { id: 'keys', label: 'Find a string' },
  { id: 'preview', label: 'Preview and install' },
]

// ── Main Page ───────────────────────────────────────────────────────

export default function LocalizationBuilder() {
  const { data: serverConfig, loading: configLoading, error: configError, refetch: refetchConfig } = useLocalizationConfig()
  const { data: appStatus } = useStatus()
  const { data: rsiAccountsData } = useRsiAccounts({ skip: !appStatus?.features?.multiAccount })
  const rsiAccounts = rsiAccountsData?.accounts
  const accountFilter = useAccountFilter(rsiAccounts)
  // One account selected: edit its order. Several: show the merged order read-only.
  const orderReadOnly = accountFilter.active && accountFilter.selectedIds.size > 1
  const orderAccountId = accountFilter.active && accountFilter.selectedIds.size === 1
    ? [...accountFilter.selectedIds][0]
    : undefined
  const orderQuery = orderReadOnly
    ? `?accounts=${accountFilter.apiParam}`
    : orderAccountId ? `?account=${orderAccountId}` : ''
  // The order query the current orderedShips list was loaded for. A save is only
  // allowed when it matches the query now selected (useAPI keeps old data while a
  // new path loads), and only after the user changed the list themselves.
  const [loadedQuery, setLoadedQuery] = useState(null)
  const [orderDirty, setOrderDirty] = useState(false)
  const accountsQuery = accountFilter.active ? `?accounts=${accountFilter.apiParam}` : ''
  const { data: shipOrder, loading: orderLoading, error: orderError, refetch: refetchOrder } = useLocalizationShipOrder(orderQuery)
  const appliedOrderRef = useRef(null)
  const orderQueryRef = useRef(orderQuery)
  orderQueryRef.current = orderQuery
  const { data: fleet } = useFleet()
  const { data: allShips } = useShips()
  const [searchParams, setSearchParams] = useSearchParams()
  const [localConfig, setLocalConfig] = useState(null)
  const [orderedShips, setOrderedShips] = useState([])
  const [saving, setSaving] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [notification, setNotification] = useState(null)
  const [dirty, setDirty] = useState(false)
  const [shipSearch, setShipSearch] = useState('')
  const [overlayPacks, setOverlayPacks] = useState([])
  const [packsLoading, setPacksLoading] = useState(true)
  const [packsError, setPacksError] = useState(false)
  const [packsToken, setPacksToken] = useState(0)

  const section = searchParams.get('section') || 'fleet'
  const config = localConfig || serverConfig || {}

  const setSection = useCallback((s) => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev)
      if (s === 'fleet') next.delete('section')
      else next.set('section', s)
      return next
    }, { replace: true })
  }, [setSearchParams])

  // ── Init ship order (from saved only) ─────────────────────────────
  useEffect(() => {
    if (orderLoading) return
    // Apply each response once. A failed fetch leaves the previous path's data in
    // place and re-runs this effect; that data does not belong to the new query.
    if (!shipOrder?.items || orderError || appliedOrderRef.current === shipOrder) return
    appliedOrderRef.current = shipOrder
    setOrderedShips(shipOrder.items.map(item => ({
      vehicleId: item.vehicle_id,
      vehicleName: item.vehicle_name,
      customLabel: item.custom_label,
      sortPosition: item.sort_position,
    })))
    setLoadedQuery(orderQueryRef.current)
    setOrderDirty(false)
  }, [shipOrder, orderLoading, orderError])

  // ── Load active community overlay packs ───────────────────────────
  useEffect(() => {
    let cancelled = false
    setPacksLoading(true)
    setPacksError(false)
    fetch('/api/localization/overlay-packs', { credentials: 'same-origin' })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json()
      })
      .then((d) => { if (!cancelled) setOverlayPacks(d.packs || []) })
      .catch((e) => {
        if (cancelled) return
        console.error('Community packs did not load', e)
        setPacksError(true)
      })
      .finally(() => { if (!cancelled) setPacksLoading(false) })
    return () => { cancelled = true }
  }, [packsToken])

  // ── Message under Your file ───────────────────────────────────────
  const messageTimer = useRef(null)
  const showNotification = useCallback((text, variant = 'info') => {
    setNotification({ text, ok: variant !== 'error' })
    clearTimeout(messageTimer.current)
    messageTimer.current = setTimeout(() => setNotification(null), 6000)
  }, [])
  useEffect(() => () => clearTimeout(messageTimer.current), [])

  // ── Config helpers ────────────────────────────────────────────────
  const updateConfig = (patch) => {
    setLocalConfig(prev => ({ ...(prev || serverConfig || {}), ...patch }))
    setDirty(true)
  }

  // Toggle a community pack on/off (persisted with the rest of config on Save).
  const togglePack = (name) => {
    const current = config.enabledPacks || []
    const next = current.includes(name)
      ? current.filter(n => n !== name)
      : [...current, name]
    updateConfig({ enabledPacks: next })
  }

  // Assign (or clear, when packName is '') a pack for a string category.
  const setCategoryPack = (catId, packName) => {
    const next = { ...(config.categoryPacks || {}) }
    if (packName) next[catId] = packName
    else delete next[catId]
    updateConfig({ categoryPacks: next })
  }

  const getCatFormat = (dbKey) => {
    const formats = config.categoryFormats || {}
    if (formats[dbKey]) return formats[dbKey]
    return { fields: [...(CATEGORY_FIELDS[dbKey] || [])], format: config.labelFormat || 'suffix' }
  }

  const updateCatFormat = (dbKey, fmt) => {
    const formats = { ...(config.categoryFormats || {}), [dbKey]: fmt }
    updateConfig({ categoryFormats: formats })
  }

  // ── Ship order helpers ────────────────────────────────────────────
  const renumber = (list) => list.map((s, i) => ({ ...s, sortPosition: i + 1 }))

  const handleShipReorder = useCallback((newList) => {
    setOrderedShips(renumber(newList))
    setOrderDirty(true)
    setDirty(true)
  }, [])

  const canSaveOrder = !!config.asopEnabled && orderDirty && !orderReadOnly && loadedQuery === orderQuery

  // Changing the account replaces the order list, so unsaved order edits are
  // confirmed away first.
  const guardAccountChange = (change) => {
    if (orderDirty) {
      if (!window.confirm('Discard unsaved ship order changes?')) return
      setOrderDirty(false)
    }
    change()
  }
  const guardedFilter = {
    ...accountFilter,
    toggle: (id) => guardAccountChange(() => accountFilter.toggle(id)),
    selectAll: () => guardAccountChange(() => accountFilter.selectAll()),
  }

  const removeShip = (idx) => {
    setOrderedShips(renumber(orderedShips.filter((_, i) => i !== idx)))
    setOrderDirty(true)
    setDirty(true)
  }

  const addShip = (vehicle) => {
    if (orderedShips.some(s => s.vehicleId === vehicle.id)) return
    setOrderedShips(renumber([...orderedShips, {
      vehicleId: vehicle.id,
      vehicleName: vehicle.name,
      customLabel: null,
      sortPosition: 0,
    }]))
    setShipSearch('')
    setOrderDirty(true)
    setDirty(true)
  }

  const addFromFleet = (fleetEntry) => {
    if (orderedShips.some(s => s.vehicleId === fleetEntry.vehicle_id)) return
    setOrderedShips(renumber([...orderedShips, {
      vehicleId: fleetEntry.vehicle_id,
      vehicleName: fleetEntry.vehicle_name,
      customLabel: fleetEntry.custom_name || null,
      sortPosition: 0,
    }]))
    setOrderDirty(true)
    setDirty(true)
  }

  // ── Save all ──────────────────────────────────────────────────────
  const handleSave = async () => {
    setSaving(true)
    try {
      await saveLocalizationConfig(config)
      if (canSaveOrder) {
        await saveLocalizationShipOrder(
          orderedShips.map(s => ({
            vehicleId: s.vehicleId,
            sortPosition: s.sortPosition,
            customLabel: s.customLabel || null,
          })),
          orderAccountId,
        )
        setOrderDirty(false)
        refetchOrder()
      }
      refetchConfig()
      setLocalConfig(null)
      setDirty(false)
      showNotification('Settings saved', 'success')
    } catch (e) {
      showNotification(`Your changes didn’t save: ${e.message}`, 'error')
    } finally {
      setSaving(false)
    }
  }

  // ── Download ──────────────────────────────────────────────────────
  const handleDownload = async () => {
    // Auto-save before downloading if dirty
    if (dirty) {
      try {
        await saveLocalizationConfig(config)
        if (canSaveOrder) {
          await saveLocalizationShipOrder(
            orderedShips.map(s => ({
              vehicleId: s.vehicleId,
              sortPosition: s.sortPosition,
              customLabel: s.customLabel || null,
            })),
            orderAccountId,
          )
          setOrderDirty(false)
        }
      } catch (e) {
        showNotification(`Your changes didn’t save, so nothing downloaded: ${e.message}`, 'error')
        return
      }
    }

    setDownloading(true)
    try {
      const res = await fetch(`/api/localization/download${accountsQuery}`, { credentials: 'same-origin' })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || 'The download didn’t finish. Try again.')
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'global.ini'
      a.click()
      URL.revokeObjectURL(url)
      showNotification('Downloaded global.ini', 'success')
    } catch (e) {
      showNotification(e.message, 'error')
    } finally {
      setDownloading(false)
    }
  }

  const canDownload = hasAnythingOn(config)

  if (configLoading && !serverConfig) return <LoadingState label="Loading your settings" />
  if (configError && !serverConfig) {
    return <ErrorState title="Your localization settings didn’t load" onRetry={() => refetchConfig?.()} />
  }

  const content = {
    fleet: (
      <div className="space-y-4">
        {orderError && (
          <p role="alert" className="text-base text-ink">
            Couldn't load your ship order. Reload the page before editing it.
          </p>
        )}
        <FleetOrderSection
          config={config}
          orderedShips={orderedShips}
          allShips={allShips}
          fleet={fleet}
          shipSearch={shipSearch}
          setShipSearch={setShipSearch}
          onToggle={(v) => updateConfig({ asopEnabled: v })}
          onReorder={handleShipReorder}
          onRemove={removeShip}
          onAdd={addShip}
          onAddFromFleet={addFromFleet}
          readOnly={orderReadOnly}
        />
      </div>
    ),
    labels: (
      <ItemLabelsSection
        config={config}
        onUpdateConfig={updateConfig}
        getCatFormat={getCatFormat}
        onUpdateCatFormat={updateCatFormat}
      />
    ),
    enhancements: <EnhancementsSection config={config} onUpdateConfig={updateConfig} />,
    packs: (
      <CommunityPacksTab
        packs={overlayPacks}
        packsLoading={packsLoading}
        packsError={packsError}
        onRetryPacks={() => setPacksToken((t) => t + 1)}
        enabledPacks={config.enabledPacks || []}
        onTogglePack={togglePack}
        categoryPacks={config.categoryPacks || {}}
        onSetCategoryPack={setCategoryPack}
      />
    ),
    keys: <KeyBrowserSection />,
    preview: <PreviewDownloadSection accountsQuery={accountsQuery} />,
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Localization builder"
        description="Build your own global.ini, the file Star Citizen reads its text from: your ships in your order at the ASOP terminal, labels on item names, and community packs."
      />

      <YourFile
        lines={fileSummary(config, orderedShips.length, overlayPacks)}
        canDownload={canDownload}
        downloading={downloading}
        onDownload={handleDownload}
        dirty={dirty}
        saving={saving}
        onSave={handleSave}
        message={notification}
      />

      <WhatsChangedBanner />

      <AccountFilter accounts={rsiAccounts} filter={guardedFilter} />

      <Tabs
        label="Sections"
        value={SECTIONS.some((t) => t.id === section) ? section : 'fleet'}
        onChange={setSection}
        tabs={SECTIONS.map((t) => ({ ...t, content: content[t.id] }))}
      />

      {dirty && (
        <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-end gap-3 border-t border-line bg-surface-page px-4 py-3">
          <p className="text-base text-ink-muted">You have changes that aren’t saved.</p>
          <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</Button>
        </div>
      )}
    </div>
  )
}
