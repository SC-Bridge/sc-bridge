import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAIAnalysisHistory, deleteAIAnalysis, useStatus, useRsiAccounts } from '../hooks/useAPI'
import useTimezone from '../hooks/useTimezone'
import { analysingLabel } from '../lib/accounts'
import Disclosure from '../ui/Disclosure'
import Button from '../ui/Button'
import Markdown from '../ui/Markdown'
import EmptyState from '../ui/EmptyState'
import ErrorState from '../ui/ErrorState'
import LoadingState from '../ui/LoadingState'
import LinkButton from '../ui/LinkButton'
import ConfirmDelete from './Insights/ConfirmDelete'
import { analysisDate, analysisFacts } from './Insights/insightsFacts'

// The History tab of Insights (/analysis/history, UX overhaul plan 45): every
// saved AI analysis, newest first, each opening to its text. ?id=N opens that
// one (the old page's links keep working).

export default function AnalysisHistory() {
  const { timezone } = useTimezone()
  const { data, loading, error, refetch } = useAIAnalysisHistory()
  const { data: status } = useStatus()
  const multiAccount = !!status?.features?.multiAccount
  const { data: rsiAccountsData } = useRsiAccounts({ skip: !multiAccount })
  const showAccounts = multiAccount && (rsiAccountsData?.accounts?.length ?? 0) >= 2
  const [searchParams, setSearchParams] = useSearchParams()
  const openId = searchParams.get('id') ? Number(searchParams.get('id')) : null
  const [confirming, setConfirming] = useState(null)
  const [deleteError, setDeleteError] = useState(null)

  const handleDelete = async () => {
    const id = confirming
    setConfirming(null)
    setDeleteError(null)
    try {
      await deleteAIAnalysis(id)
      await refetch()
      if (openId === id) setSearchParams((prev) => { prev.delete('id'); return prev }, { replace: true })
    } catch (err) {
      setDeleteError(err.message || 'The analysis was not deleted.')
    }
  }

  if (loading) return <LoadingState label="Loading past analyses" />
  if (error) {
    return <ErrorState title="Past analyses didn't load" description="Check your connection and try again." onRetry={refetch} />
  }

  const history = data?.history || []
  if (history.length === 0) {
    return (
      <EmptyState
        title="No analyses yet"
        description="Each AI analysis you generate is saved here, so you can look back at it later."
        action={<LinkButton to="/analysis" variant="primary">Generate an analysis</LinkButton>}
      />
    )
  }

  return (
    <div className="space-y-4">
      <p className="text-base text-ink-muted">{`${history.length.toLocaleString('en-US')} saved ${history.length === 1 ? 'analysis' : 'analyses'}, newest first.`}</p>
      {deleteError && <p role="alert" className="text-base text-ink">{`The analysis wasn't deleted: ${deleteError}`}</p>}
      <ul aria-label="Past analyses" className="space-y-3">
        {history.map((item) => {
          const facts = analysisFacts({ ...item, created_at: null }, timezone)
          const detail = [facts, showAccounts && analysingLabel(item.accounts)].filter(Boolean).join('. ')
          return (
            <li key={item.id}>
              <Disclosure summary={analysisDate(item.created_at, timezone) || 'Date not known'} detail={detail} defaultOpen={openId === item.id}>
                <div className="space-y-4">
                  <Markdown>{item.analysis}</Markdown>
                  <Button variant="secondary" onClick={() => setConfirming(item.id)}>Delete this analysis</Button>
                </div>
              </Disclosure>
            </li>
          )
        })}
      </ul>
      <ConfirmDelete
        open={confirming !== null}
        onOpenChange={(o) => { if (!o) setConfirming(null) }}
        title="Delete this analysis?"
        onConfirm={handleDelete}
      />
    </div>
  )
}
