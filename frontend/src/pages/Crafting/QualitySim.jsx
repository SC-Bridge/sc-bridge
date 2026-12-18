import { useEffect, useId, useMemo, useState } from 'react'
import { useUserBlueprints, createBlueprintBuild, updateBlueprintBuild, deleteBlueprintBuild } from '../../hooks/useAPI'
import { useSession } from '../../lib/auth-client'
import Button from '../../ui/Button'
import Dialog from '../../ui/Dialog'
import FactList from '../../ui/FactList'
import LinkButton from '../../ui/LinkButton'
import Select from '../../ui/Select'
import TextField from '../../ui/TextField'
import QualitySlider from './QualitySlider'
import { fixedFacts, qualityDefaults, simRows } from './simFacts'

// The quality simulator for one blueprint (UX overhaul plan 25): a slider per
// material, what that does to each stat, and for a signed-in player named
// builds to save and reopen. Used on the blueprint page's Quality sim tab and
// on /crafting/sim.

const TONE = { better: 'font-semibold text-accent', worse: 'text-ink', same: 'text-ink-muted' }

function withConfig(slots, config) {
  const next = qualityDefaults(slots)
  for (const [k, v] of Object.entries(config || {})) {
    if (Number.isFinite(Number(v))) next[k] = Number(v)
  }
  return next
}

function Section({ title, children }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h3 id={id} className="text-base font-semibold text-ink">{title}</h3>
      {children}
    </section>
  )
}

export default function QualitySim({ blueprint, initialBuildId = null }) {
  const slots = blueprint.slots || []
  const { data: session } = useSession()
  const signedIn = !!session?.user
  const userBp = useUserBlueprints(signedIn)

  const savedRow = useMemo(
    () => (blueprint.uuid ? (userBp.data?.items || []).find((r) => r.blueprint_uuid === blueprint.uuid) : null) || null,
    [userBp.data, blueprint.uuid],
  )
  const builds = savedRow?.builds || []

  // buildId: the saved build the editor is on, or null for a new one.
  const [buildId, setBuildId] = useState(null)
  const [qualities, setQualities] = useState(() => qualityDefaults(slots))
  const [name, setName] = useState('')
  const [hydrated, setHydrated] = useState(false)
  const [status, setStatus] = useState(null)
  const [problem, setProblem] = useState(null)
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  // First arrival: open the build in the address, else the first build, else
  // a single setting saved before builds existed.
  useEffect(() => {
    if (hydrated || !savedRow) return
    const target = initialBuildId ? builds.find((b) => b.id === initialBuildId) : builds[0]
    if (target) {
      setBuildId(target.id)
      setName(target.name || '')
      setQualities(withConfig(slots, target.quality_config))
    } else if (savedRow.quality_config) {
      setQualities(withConfig(slots, savedRow.quality_config))
      if (savedRow.nickname) setName(savedRow.nickname)
    }
    setHydrated(true)
  }, [savedRow, builds, hydrated, initialBuildId, slots])

  const rows = useMemo(() => simRows(blueprint, qualities), [blueprint, qualities])
  const fixed = fixedFacts(blueprint.base_stats)

  if (slots.length === 0) {
    return <p className="text-base text-ink-muted">This blueprint lists no materials, so there is nothing to simulate.</p>
  }

  const changesNothing = !slots.some((s) => s.modifiers?.length > 0)
  const current = builds.find((b) => b.id === buildId) || null

  function pickBuild(value) {
    setStatus(null)
    setProblem(null)
    const build = builds.find((b) => String(b.id) === value)
    setBuildId(build ? build.id : null)
    setName(build ? build.name || '' : '')
    setQualities(withConfig(slots, build?.quality_config))
  }

  async function save() {
    setStatus(null)
    setProblem(null)
    const trimmed = name.trim()
    if (!trimmed) {
      setProblem('Give the build a name first.')
      return
    }
    setSaving(true)
    try {
      if (buildId) {
        await updateBlueprintBuild(buildId, { name: trimmed, qualityConfig: qualities })
      } else {
        const result = await createBlueprintBuild({ blueprintUuid: blueprint.uuid, name: trimmed, qualityConfig: qualities })
        if (result?.id) setBuildId(result.id)
      }
      setStatus(`Saved ${trimmed}.`)
      await userBp.refetch?.()
    } catch {
      setProblem("The build didn't save. Try again.")
    } finally {
      setSaving(false)
    }
  }

  function saveAsNew() {
    setStatus(null)
    setProblem(null)
    setBuildId(null)
    setName((n) => (n ? `${n} (copy)` : ''))
  }

  async function remove() {
    setConfirmDelete(false)
    setStatus(null)
    setProblem(null)
    try {
      await deleteBlueprintBuild(buildId)
      setBuildId(null)
      setName('')
      setQualities(qualityDefaults(slots))
      await userBp.refetch?.()
    } catch {
      setProblem("The build wasn't deleted. Try again.")
    }
  }

  return (
    <div className="space-y-8">
      {changesNothing && (
        <p className="rounded-xl border border-line bg-surface-card p-4 text-base text-ink">
          Material quality doesn't change this blueprint's stats.
        </p>
      )}

      <Section title="Material quality">
        <p className="text-sm text-ink-muted">
          Quality runs from 0 to 1,000. Use the arrow keys for steps of 1, Page Up and Page Down for steps of 50.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {slots.map((slot, i) => (
            <QualitySlider
              key={i}
              slot={slot}
              value={qualities[i] ?? 0}
              onChange={(v) => setQualities((prev) => ({ ...prev, [i]: v }))}
            />
          ))}
        </div>
      </Section>

      {signedIn ? (
        <Section title="Your builds">
          <div className="flex flex-wrap items-end gap-3">
            {builds.length > 0 && (
              <Select
                label="Build"
                value={buildId ? String(buildId) : 'new'}
                onChange={pickBuild}
                options={[...builds.map((b) => ({ value: String(b.id), label: b.name })), { value: 'new', label: 'New build' }]}
                className="w-full sm:w-56"
              />
            )}
            <TextField
              label="Build name"
              value={name}
              onChange={setName}
              maxLength={100}
              placeholder="Max DPS, Stealth, Cheap"
              onKeyDown={(e) => { if (e.key === 'Enter') save() }}
              className="w-full sm:w-72"
            />
            <Button onClick={save} disabled={saving}>{buildId ? 'Update build' : 'Save build'}</Button>
            {current && (
              <>
                <Button variant="secondary" onClick={saveAsNew}>Save as a new build</Button>
                <Dialog
                  title={`Delete ${current.name}?`}
                  description="The build and its quality settings go for good."
                  open={confirmDelete}
                  onOpenChange={setConfirmDelete}
                  trigger={(
                    <Button variant="quiet">
                      <span aria-hidden="true">Delete</span>
                      <span className="sr-only">Delete {current.name}</span>
                    </Button>
                  )}
                >
                  <div className="flex flex-wrap justify-end gap-3">
                    <Button variant="secondary" onClick={() => setConfirmDelete(false)}>Keep it</Button>
                    <Button onClick={remove}>Delete build</Button>
                  </div>
                </Dialog>
              </>
            )}
          </div>
          {status && <p role="status" className="text-base text-ink">{status}</p>}
          {problem && <p role="alert" className="text-base text-ink">{problem}</p>}
        </Section>
      ) : (
        <div>
          <LinkButton to="/login" variant="secondary">Sign in to save builds</LinkButton>
        </div>
      )}

      {rows.length > 0 && <Results rows={rows} />}

      {fixed.length > 0 && (
        <section aria-label="Not changed by crafting" className="space-y-3">
          <h3 className="text-base font-semibold text-ink">Not changed by crafting</h3>
          <FactList items={fixed} />
        </section>
      )}
    </div>
  )
}

function Results({ rows }) {
  const id = useId()
  return (
    <section className="space-y-3">
      <h3 id={id} className="text-base font-semibold text-ink">What crafting changes</h3>
      <table aria-labelledby={id} className="w-full text-base">
        <thead>
          <tr className="border-b border-line text-left text-sm text-ink-muted">
            <th scope="col" className="py-2 pr-3 font-normal">Stat</th>
            <th scope="col" className="py-2 pr-3 font-normal">Base</th>
            <th scope="col" className="py-2 pr-3 font-normal">Crafted</th>
            <th scope="col" className="py-2 font-normal">Change</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-line align-top last:border-0">
              <th scope="row" className="py-3 pr-3 text-left font-normal">
                <span className="block text-ink">{r.label}</span>
                {r.description && <span className="block text-sm text-ink-muted">{r.description}</span>}
              </th>
              <td className="py-3 pr-3 tabular-nums text-ink-muted">{r.base}</td>
              <td className={`py-3 pr-3 tabular-nums ${TONE[r.tone]}`}>{r.crafted}</td>
              <td className={`py-3 ${TONE[r.tone]}`}>{r.change}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
