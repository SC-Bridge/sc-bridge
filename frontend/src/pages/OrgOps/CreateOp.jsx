import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { createOp, shareOpLink, useOpTypes } from '../../hooks/useAPI'
import Button from '../../ui/Button'
import TextField from '../../ui/TextField'
import TextArea from '../../ui/TextArea'
import Select from '../../ui/Select'
import Checkbox from '../../ui/Checkbox'

// The New op form on the org profile's Ops tab (UX overhaul plan 51). The org's
// members see every op. "Make a join link now" asks for the 24-hour link
// straight after the op is made (Gavin's call): the old Org / Private / Public
// choice was never sent to the API, so it did nothing.

const NAME_MAX = 200
const DESCRIPTION_MAX = 2000

export default function CreateOp({ slug, onClose }) {
  const navigate = useNavigate()
  const { data: typeData, error: typeError } = useOpTypes(slug)
  const [name, setName] = useState('')
  const [opType, setOpType] = useState('')
  const [description, setDescription] = useState('')
  const [shareNow, setShareNow] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const types = (typeData?.types || []).map((t) => ({ value: t.key, label: t.label }))

  useEffect(() => {
    const first = typeData?.types?.[0]?.key
    if (!opType && first) setOpType(first)
  }, [opType, typeData])

  useEffect(() => {
    if (typeError) console.error('Org ops: op types did not load', typeError)
  }, [typeError])

  async function submit(e) {
    e.preventDefault()
    if (!name.trim() || !opType) return
    setSaving(true)
    setError('')
    let made
    try {
      made = await createOp(slug, { name: name.trim(), op_type: opType, description: description.trim() || null })
    } catch (err) {
      console.error('Org ops: setting up the op failed', err)
      setError(err.message ? `The op wasn't set up: ${err.message}` : "The op wasn't set up. Try again.")
      setSaving(false)
      return
    }
    if (shareNow) {
      try {
        await shareOpLink(slug, made.id)
      } catch (err) {
        console.error('Org ops: the join link was not made', err)
      }
    }
    navigate(`/orgs/${slug}/ops/${made.id}`)
  }

  return (
    <form onSubmit={submit} noValidate aria-labelledby="new-op" className="max-w-2xl space-y-5 rounded-2xl border border-line bg-surface-card p-5">
      <div className="space-y-1">
        <h2 id="new-op" className="font-wide text-lg font-semibold text-ink">New op</h2>
        <p className="text-base text-ink-muted">Every member of the org can see it and join. You lead it.</p>
      </div>
      <TextField label="Name" value={name} onChange={setName} maxLength={NAME_MAX} placeholder="Friday night mining" required />
      {typeError
        ? <p role="alert" className="text-base text-ink">The kinds of op didn't load, so the op can't be set up. Reload the page to try again.</p>
        : <Select label="Kind of op" value={opType} onChange={setOpType} options={types} disabled={types.length === 0} />}
      <TextArea label="What's the plan? (optional)" value={description} onChange={setDescription} maxLength={DESCRIPTION_MAX} rows={4} placeholder="Where you're headed and when to meet" />
      <div>
        <Checkbox label="Make a join link now" checked={shareNow} onChange={setShareNow} />
        <p className="text-sm text-ink-muted">Anyone with the link can see the op and join it for 24 hours, and joining makes them a member of the org.</p>
      </div>
      {error && <p role="alert" className="rounded-lg border border-line px-3 py-2 text-base text-ink">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={saving || !name.trim() || !opType}>{saving ? 'Setting up…' : 'Set up the op'}</Button>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
      </div>
    </form>
  )
}
