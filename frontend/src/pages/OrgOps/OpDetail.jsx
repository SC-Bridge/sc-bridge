import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  completeOp, joinOp, leaveOp, logOpEarning, markOpPaid, setOpStatus, shareOpLink, useOrgOp,
} from '../../hooks/useAPI'
import { useSession } from '../../lib/auth-client'
import PageHeader from '../../ui/PageHeader'
import Breadcrumb from '../../ui/Breadcrumb'
import Button from '../../ui/Button'
import LinkButton from '../../ui/LinkButton'
import Dialog from '../../ui/Dialog'
import TextField from '../../ui/TextField'
import Tag from '../../ui/Tag'
import Stage from '../../ui/Stage'
import FactList from '../../ui/FactList'
import EmptyState from '../../ui/EmptyState'
import ErrorState from '../../ui/ErrorState'
import LoadingState from '../../ui/LoadingState'
import { focusRing } from '../../ui/focusRing'
import RateCrewDialog from './RateCrewDialog'
import {
  crewRows, earningsSummary, isOpen, joinLink, linkExpired, opPermissions, parseAmount, payoutRows,
  shipRows, statusWord, timeFacts, when,
} from './opFacts'

// /orgs/:slug/ops/:opId (UX overhaul plan 51): one op. Who is on it, their
// ships, the take and the pay, with the actions the player may take. The old
// page crashed on every load (a hook after its early returns).

function Section({ id, title, aside, children }) {
  return (
    <section aria-labelledby={id} className="space-y-3 rounded-2xl border border-line bg-surface-card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={id} className="font-wide text-lg font-semibold text-ink">{title}</h2>
        {aside && <p className="text-base font-semibold tabular-nums text-ink">{aside}</p>}
      </div>
      {children}
    </section>
  )
}

function Avatar({ name, image }) {
  if (image) return <img src={image} alt="" className="size-10 shrink-0 rounded-full border border-line object-cover" />
  return (
    <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface-raised text-base text-ink-muted">
      {name[0].toUpperCase()}
    </span>
  )
}

function Confirm({ open, onOpenChange, title, description, confirmLabel, keepLabel, onConfirm }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} sheetOnPhone title={title} description={description}>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <Button variant="secondary" onClick={() => onOpenChange(false)}>{keepLabel}</Button>
        <Button onClick={() => { onOpenChange(false); onConfirm() }}>{confirmLabel}</Button>
      </div>
    </Dialog>
  )
}

function JoinLinkPanel({ code, expiresAt }) {
  const [copied, setCopied] = useState('')
  const link = joinLink(code)
  const expired = linkExpired(expiresAt)
  const until = when(expiresAt)

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      setCopied('Link copied.')
    } catch (err) {
      console.error('Org ops: copying the join link failed', err)
      setCopied('Copy failed. Select the link and copy it.')
    }
  }

  return (
    <div className="space-y-3 rounded-2xl border border-line bg-surface-card p-5">
      <TextField label="Join link" value={link} onChange={() => {}} readOnly onFocus={(e) => e.target.select()} />
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" onClick={copy}>Copy link</Button>
        {copied && <span role="status" className="text-sm text-ink">{copied}</span>}
      </div>
      <p className="text-sm text-ink-muted">
        {expired
          ? 'This link has run out. Make a new link to share the op again.'
          : `Anyone with the link can see the op and join it${until ? ` until ${until}` : ''}. Joining makes them a member of the org.`}
      </p>
    </div>
  )
}

function LogEarning({ onLog, busy }) {
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [shown, setShown] = useState(false)
  const value = parseAmount(amount)

  async function submit(e) {
    e.preventDefault()
    setShown(true)
    if (!value) return
    const ok = await onLog(value, note.trim())
    if (ok) {
      setAmount('')
      setNote('')
      setShown(false)
      setOpen(false)
    }
  }

  if (!open) return <Button variant="secondary" onClick={() => setOpen(true)}>Log what you made</Button>
  const error = shown && !value ? 'Type a whole number of aUEC, 1 or more.' : null
  return (
    <form onSubmit={submit} noValidate className="space-y-3 border-t border-line pt-4">
      <div className="space-y-1">
        <TextField
          label="Amount"
          unit="aUEC"
          inputMode="numeric"
          value={amount}
          onChange={setAmount}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'earning-error' : undefined}
        />
        {error && <p id="earning-error" className="text-sm text-ink">{error}</p>}
      </div>
      <TextField label="Note (optional)" value={note} onChange={setNote} maxLength={500} placeholder="Sold at CRU-L1" />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={busy}>Log it</Button>
        <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </form>
  )
}

export default function OpDetail() {
  const { slug, opId } = useParams()
  const { data: session } = useSession()
  const { data, loading, error, errorStatus, refetch } = useOrgOp(slug, opId)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [rating, setRating] = useState(null)

  useEffect(() => {
    if (error && errorStatus !== 404) console.error('Org op did not load', error)
  }, [error, errorStatus])

  useEffect(() => {
    if (!data?.op?.name) return undefined
    const before = document.title
    document.title = `${data.op.name} · SC Bridge`
    return () => { document.title = before }
  }, [data])

  if (loading && !data) return <LoadingState label="Loading the op" />
  if (errorStatus === 404) {
    return (
      <EmptyState
        title="No such op"
        description="It doesn't exist, or you're not a member of its org."
        action={<LinkButton to={`/orgs/${slug}?tab=ops`}>See the org's ops</LinkButton>}
      />
    )
  }
  if (error) return <ErrorState title="The op didn't load" description="Check your connection and try again." onRetry={refetch} />
  if (!data?.op) return null

  const { op } = data
  const userId = session?.user?.id
  const can = opPermissions(data, userId)
  const crew = crewRows(data.participants, userId)
  const ships = shipRows(data.ships)
  const take = earningsSummary(data.earnings)
  const payouts = payoutRows(data.payouts)
  const times = timeFacts(op)
  const onCrew = crew.filter((c) => !c.left).length
  const open = isOpen(op.status)

  async function run(action, done) {
    setBusy(true)
    setResult(null)
    try {
      await action()
      setResult({ kind: 'ok', text: done })
      refetch()
      return true
    } catch (err) {
      console.error('Org ops: an op action failed', err)
      setResult({ kind: 'error', text: err.message ? `That didn't work: ${err.message}` : "That didn't work. Try again." })
      return false
    } finally {
      setBusy(false)
    }
  }

  const share = () => run(() => shareOpLink(slug, opId), op.join_code ? 'New join link made. The old one no longer works.' : 'Join link made.')

  return (
    <div className="space-y-8">
      <Breadcrumb items={[{ label: 'Your orgs', to: '/orgs' }, { label: 'Ops', to: `/orgs/${slug}?tab=ops` }, { label: op.name }]} />
      <PageHeader
        title={op.name}
        description={[op.op_type_label, op.creator_name && `led by ${op.creator_name}`].filter(Boolean).join(', ')}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Tag strong>{statusWord(op.status)}</Tag>
        {can.isParticipant && <p className="text-base text-ink-muted">You're on this op.</p>}
      </div>
      {op.description && <p className="max-w-prose whitespace-pre-line text-base text-ink">{op.description}</p>}

      <div className="flex flex-wrap gap-3">
        {can.canJoin && <Button onClick={() => run(() => joinOp(slug, opId), "You're on the op.")} disabled={busy}>Join the op</Button>}
        {can.canStart && <Button onClick={() => run(() => setOpStatus(slug, opId, 'active'), 'The op is under way.')} disabled={busy}>Start the op</Button>}
        {can.canComplete && <Button onClick={() => run(() => completeOp(slug, opId), 'The op is finished and the pay is split.')} disabled={busy}>Finish and split the pay</Button>}
        {can.canShare && (
          <Button variant="secondary" onClick={() => (op.join_code ? setConfirm('relink') : setConfirm('share'))} disabled={busy}>
            {op.join_code ? 'Make a new join link' : 'Share a join link'}
          </Button>
        )}
        {can.canLeave && <Button variant="secondary" onClick={() => run(() => leaveOp(slug, opId), "You've left the op.")} disabled={busy}>Leave the op</Button>}
        {can.canCancel && <Button variant="secondary" onClick={() => setConfirm('cancel')} disabled={busy}>Cancel the op</Button>}
      </div>
      {result && (
        <p role={result.kind === 'error' ? 'alert' : 'status'} className="rounded-lg border border-line px-3 py-2 text-base text-ink">{result.text}</p>
      )}

      {can.canManage && op.join_code && <JoinLinkPanel code={op.join_code} expiresAt={op.join_code_expires_at} />}

      <div className="grid gap-6 lg:grid-cols-2">
        <Section id="op-crew" title="Crew" aside={`${onCrew} on the op`}>
          <ul aria-label="Crew" className="divide-y divide-line">
            {crew.map((c) => (
              <li key={c.key} className="flex flex-wrap items-center gap-3 py-3">
                <Avatar name={c.name} image={c.image} />
                <div className="min-w-0 flex-1">
                  <p className="break-words text-base text-ink">{c.name}{c.isYou ? ' (you)' : ''}</p>
                  <p className="text-sm text-ink-muted">{c.left ? `Left ${c.left}` : c.role}</p>
                </div>
                {can.canRate && !c.isYou && !c.left && (
                  <Button variant="secondary" onClick={() => setRating({ userId: c.userId, name: c.name })}>Rate {c.name}</Button>
                )}
              </li>
            ))}
          </ul>
        </Section>

        <Section id="op-ships" title="Ships" aside={ships.length ? String(ships.length) : null}>
          {ships.length === 0
            ? <p className="text-base text-ink-muted">{open ? 'No ships on the op yet.' : 'No ships were on the op.'}</p>
            : (
              <ul aria-label="Ships" className="divide-y divide-line">
                {ships.map((s) => (
                  <li key={s.key} className="flex items-center gap-3 py-3">
                    <Stage src={s.render} name={s.name} compact className="h-14 w-20 shrink-0 rounded-lg p-1" />
                    <div className="min-w-0 flex-1">
                      {s.slug
                        ? <Link to={`/ships/${s.slug}`} className={`break-words text-base text-ink underline-offset-4 hover:underline ${focusRing}`}>{s.name}</Link>
                        : <p className="break-words text-base text-ink">{s.name}</p>}
                      {s.ship && <p className="text-sm text-ink-muted">{s.ship}</p>}
                      {s.detail && <p className="text-sm text-ink-muted">{s.detail}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
        </Section>

        <Section id="op-take" title="The take" aside={take.total}>
          {take.rows.length === 0
            ? <p className="text-base text-ink-muted">{open ? 'Nothing logged yet.' : 'Nothing was logged.'}</p>
            : (
              <ul aria-label="What the crew made" className="divide-y divide-line">
                {take.rows.map((e) => (
                  <li key={e.key} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
                    <div className="min-w-0">
                      <p className="text-base text-ink">{e.who}</p>
                      {e.note && <p className="break-words text-sm text-ink-muted">{e.note}</p>}
                    </div>
                    <p className="text-base tabular-nums text-ink">{e.amount}</p>
                  </li>
                ))}
              </ul>
            )}
          {can.canLogEarning && <LogEarning busy={busy} onLog={(amount, note) => run(() => logOpEarning(slug, opId, amount, note), 'Logged.')} />}
        </Section>

        {payouts.length > 0 && (
          <Section id="op-pay" title="Pay">
            <ul aria-label="Pay" className="divide-y divide-line">
              {payouts.map((p) => (
                <li key={p.key} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-base text-ink">{p.name}</p>
                    <p className="text-sm text-ink-muted">{p.paid ? 'Paid' : 'Not paid yet'}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <p className="text-base tabular-nums text-ink">{p.amount}</p>
                    {!p.paid && can.canManage && (
                      <Button variant="secondary" onClick={() => run(() => markOpPaid(slug, opId, p.userId), `${p.name} is marked paid.`)} disabled={busy}>Mark paid</Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>

      <FactList title="When" items={times} />

      <Confirm
        open={confirm === 'share' || confirm === 'relink'}
        onOpenChange={(o) => { if (!o) setConfirm(null) }}
        title={confirm === 'relink' ? 'Make a new join link?' : 'Share a join link?'}
        description={confirm === 'relink'
          ? 'The link you shared stops working straight away. The new one works for 24 hours.'
          : 'Anyone with the link can see this op and join it for the next 24 hours, and joining makes them a member of the org.'}
        confirmLabel={confirm === 'relink' ? 'Make a new link' : 'Make the link'}
        keepLabel="Not now"
        onConfirm={share}
      />
      <Confirm
        open={confirm === 'cancel'}
        onOpenChange={(o) => { if (!o) setConfirm(null) }}
        title={`Cancel ${op.name}?`}
        description="The op stops for everyone on it. It stays in the org's list as cancelled."
        confirmLabel="Cancel the op"
        keepLabel="Keep the op"
        onConfirm={() => run(() => setOpStatus(slug, opId, 'cancelled'), 'The op is cancelled.')}
      />
      {rating && (
        <RateCrewDialog
          slug={slug}
          opId={opId}
          person={rating}
          onClose={() => setRating(null)}
          onRated={(text) => { setRating(null); setResult({ kind: 'ok', text }); refetch() }}
        />
      )}
    </div>
  )
}
