import { useEffect, useMemo, useState } from 'react'
import { usePatches, usePreferences, setPreferences } from '../../hooks/useAPI'
import useFontPreference from '../../hooks/useFontPreference'
import useTimezone from '../../hooks/useTimezone'
import usePrivacyMode from '../../hooks/usePrivacyMode'
import { derivePreviewOptions } from '../../lib/previewChannel'
import PageHeader from '../../ui/PageHeader'
import RadioList from '../../ui/RadioList'
import Select from '../../ui/Select'
import Slider from '../../ui/Slider'
import Button from '../../ui/Button'
import AiKeys from './AiKeys'
import Section from './Section'
import { FONT_CHOICES, PRIVACY_CHOICES, stealthExample, timeIn, zoneGroups, zoneName } from './settingsFacts'

// /settings (UX overhaul plan 52). North star: a player changes a setting and
// sees it take effect at once. Font, privacy and time zone apply as they are
// picked (the hooks save them to the account); a preview channel reloads the
// page so every page's data switches.

const ALL_ZONES = Intl.supportedValuesOf('timeZone')
const DEVICE_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone

function PreviewChannel() {
  const { data: patches, error: patchesError } = usePatches()
  const { data: preferences, refetch } = usePreferences()
  const [result, setResult] = useState(null)

  useEffect(() => {
    if (patchesError) console.error('Settings: game versions did not load', patchesError)
  }, [patchesError])

  const previews = useMemo(() => derivePreviewOptions(patches), [patches])
  const active = preferences?.adminPreviewPatch || null
  // A preview the player picked that has since ended (purged, or LIVE caught
  // up): keep the section so they can get back to LIVE.
  const ended = active && !previews.some((o) => o.key === active) ? active : null
  if (previews.length === 0 && !ended) return null

  const options = [
    { value: null, label: 'LIVE', description: 'The released patch' },
    ...previews.map((o) => ({ value: o.key, label: o.label, description: o.desc })),
  ]

  async function choose(key) {
    setResult(null)
    try {
      await setPreferences({ adminPreviewPatch: key })
      await refetch()
      setResult({ kind: 'ok', text: `Showing ${key ? options.find((o) => o.value === key).label : 'LIVE'} data. Reloading the page…` })
      setTimeout(() => window.location.reload(), 300)
    } catch (err) {
      console.error('Settings: switching game data failed', err)
      setResult({ kind: 'error', text: err.message ? `Not switched: ${err.message}` : 'Not switched. Try again.' })
    }
  }

  return (
    <Section
      id="settings-preview"
      title="Preview Channel"
      description="Which patch’s game data the site shows. A preview shows ships, items and blueprints from CIG’s test servers before they go live, and may change before release."
    >
      {ended && (
        <p role="alert" className="rounded-lg border border-line px-3 py-2 text-base text-ink">
          The preview you were using ({ended}) has ended: its data is gone or the patch is now live. Switch to LIVE.
        </p>
      )}
      <RadioList legend="Game data to show" hideLegend name="preview-channel" options={options} value={ended ? undefined : active} onChange={choose} />
      {active && !ended && <p className="text-base text-ink-muted">You’re seeing preview data. Some of it may be unfinished.</p>}
      {result && <p role={result.kind === 'error' ? 'alert' : 'status'} className="text-base text-ink">{result.text}</p>}
    </Section>
  )
}

export default function Settings() {
  const { fontPreference, setFontPreference } = useFontPreference()
  const { timezone, setTimezone } = useTimezone()
  const { mode, stealthPercent, setStealthPercent, setMode } = usePrivacyMode()
  const groups = useMemo(() => zoneGroups(ALL_ZONES, timezone), [timezone])
  const now = timeIn(timezone)

  return (
    <div className="space-y-8">
      <PageHeader title="Settings" description="How the site looks for you, privacy while streaming, your time zone and keys for AI analysis. Changes apply as you make them." />

      <PreviewChannel />

      <Section id="settings-display" title="Display" description="The typeface for the whole site. Some are made to be easier to read with dyslexia.">
        <RadioList legend="Font" hideLegend name="font-preference" options={FONT_CHOICES} value={fontPreference} onChange={setFontPreference} />
      </Section>

      <Section id="settings-privacy" title="Privacy" description="How dollar values show, for streaming or sharing your screen.">
        <RadioList legend="Dollar values" hideLegend name="privacy-mode" options={PRIVACY_CHOICES} value={mode} onChange={setMode} />
        {mode === 'stealth' && (
          <div className="max-w-md space-y-2">
            <Slider
              label="Share of the real value to show"
              visibleLabel="Share of the real value to show"
              value={stealthPercent}
              onChange={(v) => setStealthPercent(v)}
              min={1}
              max={90}
              bigStep={10}
              format={(n) => `${n}%`}
            />
            <p className="text-base text-ink-muted">{stealthExample(stealthPercent)}</p>
          </div>
        )}
      </Section>

      <Section id="settings-time" title="Time zone" description="Dates and times across the site show in this zone.">
        <div className="flex flex-wrap items-end gap-3">
          <Select label="Your time zone" value={timezone} onChange={setTimezone} options={groups} className="w-full max-w-sm" />
          {DEVICE_ZONE && DEVICE_ZONE !== timezone && (
            <Button variant="secondary" onClick={() => setTimezone(DEVICE_ZONE)}>Use this device’s zone ({zoneName(DEVICE_ZONE)})</Button>
          )}
        </div>
        {now && <p className="text-base text-ink">{`The time there now: ${now}`}</p>}
      </Section>

      <AiKeys />
    </div>
  )
}
