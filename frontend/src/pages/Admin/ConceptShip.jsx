import { useState, useEffect } from 'react'
import Section from '../Settings/Section'
import Button from '../../ui/Button'
import TextField from '../../ui/TextField'
import TextArea from '../../ui/TextArea'
import Select from '../../ui/Select'
import { Message, ok, failed } from '../Account/accountParts'
import { adminRequest } from './adminApi'
import { conceptSlug, makerOptions } from './adminFacts'

const EMPTY = { name: '', slug: '', focus: '', classification: '', description: '', pledgeUrl: '', imageUrl: '' }

// Add a ship CIG sells before it is in the game files. The row has no
// class_name and is pledgeable; the nightly RSI sync fills in the pledge link,
// price and pictures once the ship is on RSI's ship matrix.
export default function ConceptShip() {
  const [makers, setMakers] = useState(null)
  const [makerError, setMakerError] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const [makerId, setMakerId] = useState('')
  const [slugEdited, setSlugEdited] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))

  useEffect(() => {
    adminRequest('/api/admin/manufacturers')
      .then((d) => setMakers(Array.isArray(d) ? d : []))
      .catch(() => { setMakers([]); setMakerError(true) })
  }, [])

  // The slug follows the name and maker until it is edited by hand.
  useEffect(() => {
    if (slugEdited || !form.name || !makerId || !makers) return
    const maker = makers.find((m) => String(m.id) === makerId)
    if (maker) setForm((f) => ({ ...f, slug: conceptSlug(f.name, maker) }))
  }, [form.name, makerId, makers, slugEdited])

  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setResult(null)
    try {
      const data = await adminRequest('/api/admin/vehicles/concept', {
        method: 'POST',
        body: {
          name: form.name,
          slug: form.slug || undefined,
          manufacturer_id: Number(makerId),
          focus: form.focus || undefined,
          classification: form.classification || undefined,
          description: form.description || undefined,
          pledge_url: form.pledgeUrl || undefined,
          image_url: form.imageUrl || undefined,
        },
      })
      setResult(ok(`Added ${data.vehicle.name} (${data.vehicle.slug}).`))
      setForm(EMPTY)
      setSlugEdited(false)
    } catch (err) {
      setResult(failed(err, 'The ship wasn’t added.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section
      id="admin-concept-ship"
      title="Add a concept ship"
      description="For a ship CIG sells before it is in the game files. The nightly RSI sync fills in its pledge link, price and pictures once it is on RSI’s ship matrix."
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Name" required value={form.name} onChange={set('name')} placeholder="Aegis Odin" />
          <Select
            label="Maker"
            required
            value={makerId}
            onChange={setMakerId}
            options={[{ value: '', label: makerError ? 'The makers didn’t load' : 'Choose a maker' }, ...makerOptions(makers)]}
          />
          <TextField
            label="Slug (made from the name; change it if needed)"
            value={form.slug}
            onChange={(v) => { setForm((f) => ({ ...f, slug: v })); setSlugEdited(true) }}
            placeholder="aegs-odin"
            className="sm:col-span-2"
          />
          <TextField label="Focus" value={form.focus} onChange={set('focus')} placeholder="Combat" />
          <TextField label="Classification" value={form.classification} onChange={set('classification')} placeholder="Multi-Role" />
          <TextArea label="Description" value={form.description} onChange={set('description')} rows={2} className="sm:col-span-2" />
          <TextField label="Pledge link" type="url" value={form.pledgeUrl} onChange={set('pledgeUrl')} placeholder="https://robertsspaceindustries.com/pledge/ships/…" />
          <TextField label="Picture link" type="url" value={form.imageUrl} onChange={set('imageUrl')} placeholder="https://…" />
        </div>
        <Button type="submit" disabled={busy || !form.name || !makerId}>{busy ? 'Adding…' : 'Add the ship'}</Button>
        <Message result={result} />
      </form>
    </Section>
  )
}
