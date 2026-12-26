import { useCallback, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useOrgOps } from '../../hooks/useAPI'
import Button from '../../ui/Button'
import Segmented from '../../ui/Segmented'
import LinkList from '../../ui/LinkList'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import { STATUS_FILTERS, opRows, readStatusFilter } from './opFacts'

// The org profile's Ops tab (UX overhaul plan 51): the org's ops, newest
// first, filtered by ?opStatus, each linking to its op page.
export default function OrgOpsList({ slug, onCreateOp }) {
  const [params, setParams] = useSearchParams()
  const status = readStatusFilter(params.get('opStatus') || '')
  const { data, loading, error, refetch } = useOrgOps(slug, status || undefined)

  const setStatus = useCallback((value) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set('tab', 'ops')
      if (value) next.set('opStatus', value)
      else next.delete('opStatus')
      return next
    }, { replace: true })
  }, [setParams])

  useEffect(() => {
    if (error) console.error('Org ops did not load', error)
  }, [error])

  const rows = opRows(data?.ops).map((r) => ({
    key: r.key,
    label: r.name,
    to: `/orgs/${slug}/ops/${r.to}`,
    detail: r.created ? `${r.detail}. Set up ${r.created}` : r.detail,
    value: r.status,
  }))
  const filterName = STATUS_FILTERS.find((f) => f.value === status)?.label

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Show ops" options={STATUS_FILTERS} value={status} onChange={setStatus} />
        {onCreateOp && <Button onClick={onCreateOp}>New op</Button>}
      </div>
      {loading && !data && <LoadingState label="Loading the ops" />}
      {error && <ErrorState title="The ops didn't load" description="Check your connection and try again." onRetry={refetch} />}
      {!error && data && rows.length === 0 && (
        <EmptyState
          title={status ? `No ops that are ${filterName.toLowerCase()}` : 'No ops yet'}
          description={status ? 'Show all ops to see the rest.' : 'An op gathers the crew, their ships and the take for one run, then splits the pay.'}
          action={status
            ? <Button variant="secondary" onClick={() => setStatus('')}>Show all ops</Button>
            : onCreateOp && <Button onClick={onCreateOp}>Set up the first op</Button>}
        />
      )}
      {!error && <LinkList label="Ops" items={rows} />}
    </div>
  )
}
