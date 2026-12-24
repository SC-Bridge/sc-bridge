import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown } from 'lucide-react'
import { usePreferences, setPreferences } from '../hooks/useAPI'
import Button from '../ui/Button'
import Checkbox from '../ui/Checkbox'
import { focusRing } from '../ui/focusRing'

/**
 * Share My Fleet: a compact panel above the Fleet list (restyled on the
 * Showroom tokens in UX overhaul plan 41).
 *
 * Replaces the previous Account-page section. Lives next to the per-ship
 * Public visibility chips so users don't have to bounce between pages to
 * understand the full sharing surface.
 *
 * Requires a verified RSI handle (manual or extension). Without one we
 * collapse to a one-line hint pointing back to Account.
 */
export default function ShareFleetBanner() {
  const { data: prefs, loading: prefsLoading, refetch: refetchPrefs } = usePreferences()
  const [verifiedHandle, setVerifiedHandle] = useState(null)
  const [rsiLoading, setRsiLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/account/rsi-profile', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return
        const handle =
          data?.profile?.verified_handle ||
          (data?.verification?.verified ? data?.verification?.verified_handle : null) ||
          null
        const isVerified = data?.verification?.verified
        setVerifiedHandle(isVerified ? handle : null)
        setRsiLoading(false)
      })
      .catch(() => {
        if (cancelled) return
        setRsiLoading(false)
      })
    return () => { cancelled = true }
  }, [])

  const enabled = prefs?.publicFleetShare === 'true'
  const loading = prefsLoading || rsiLoading
  const shareUrl = verifiedHandle
    ? `${window.location.origin}/u/${encodeURIComponent(verifiedHandle)}/fleet`
    : null

  // Auto-expand when sharing is enabled — users want to see the link.
  useEffect(() => { if (enabled) setExpanded(true) }, [enabled])

  async function toggle() {
    if (!verifiedHandle || saving) return
    const next = !enabled
    setSaving(true)
    setError(null)
    try {
      await setPreferences({ publicFleetShare: next ? 'true' : null })
      await refetchPrefs()
    } catch (err) {
      console.error('[fleet] saving the share setting failed', err)
      setError("The setting didn't save. Try again.")
    } finally {
      setSaving(false)
    }
  }

  function copyLink() {
    if (!shareUrl) return
    navigator.clipboard.writeText(shareUrl)
      .then(() => {
        setCopyError(false)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      })
      .catch(() => {
        setCopyError(true)
        setTimeout(() => setCopyError(false), 3000)
      })
  }

  if (loading) return null

  // No verified handle: one quiet line instead of a panel.
  if (!verifiedHandle) {
    return (
      <p className="rounded-xl border border-line bg-surface-card p-4 text-base text-ink-muted">
        Verify your RSI handle in{' '}
        <Link to="/account#section-rsi" className={`rounded text-ink underline ${focusRing}`}>Account</Link>
        {' '}to share your fleet publicly.
      </p>
    )
  }

  return (
    <div className="rounded-xl border border-line bg-surface-card">
      <button
        type="button"
        onClick={() => setExpanded((x) => !x)}
        className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-ink hover:bg-surface-raised ${focusRing}`}
        aria-expanded={expanded}
      >
        <span className="font-semibold">Share My Fleet</span>
        {enabled && <span className="rounded-full bg-accent px-2 text-sm font-semibold text-surface-page">ON</span>}
        <span className="ml-auto text-sm text-ink-muted">{enabled ? 'Link active' : 'Off'}</span>
        <ChevronDown aria-hidden="true" className={`h-5 w-5 text-ink-muted transition-transform motion-reduce:transition-none ${expanded ? 'rotate-180' : ''}`} />
      </button>

      {expanded && (
        <div className="space-y-4 border-t border-line px-4 pb-4 pt-3">
          <p className="max-w-prose text-base text-ink-muted">
            Publish a read-only page listing every ship in your fleet. Pledge prices and ship
            values are never shared. Each ship's org visibility is separate: it only controls
            what your org's roster shows.
          </p>

          {error && <p role="alert" className="text-base text-ink">{error}</p>}

          <div className="flex flex-wrap items-center gap-3">
            <Checkbox label="Enable public fleet link" checked={enabled} onChange={toggle} disabled={saving} />
            {saving && <span role="status" className="text-sm text-ink-muted">Saving…</span>}
          </div>

          {enabled && shareUrl && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-surface-raised p-3">
              <code data-code className="min-w-0 flex-1 truncate font-mono text-sm text-ink">{shareUrl}</code>
              <Button variant="secondary" onClick={copyLink} title="Copy link">
                {copyError ? 'Failed' : copied ? 'Copied' : 'Copy'}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
