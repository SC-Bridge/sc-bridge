// /law on the Showroom kit (UX overhaul plan 39). Replaces the old card page
// (it had no tests). Infractions and jurisdictions open in place; a
// jurisdiction shows only what it changes; triggers read in words.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import {
  triggerWords, formatHours, formatSeconds, infractionGroups, infractionFacts,
  jurisdictionRows, overrideText,
} from './lawFacts'

const inf = (id, name, severity, extra = {}) => ({
  id, name, severity, description: `${name} described.`, triggers_json: null,
  lifetime: 168, cool_off_time: null, escalated_fine_multiplier: null, felony_merits: -1, ...extra,
})
const DATA = {
  infractions: [
    inf(1, 'Homicide', 'felony', { triggers_json: '["KillActor"]', felony_merits: 5000 }),
    inf(2, 'Battery (First Degree)', 'felony', { triggers_json: '["KnockoutActor", "HighBDL"]', cool_off_time: 45, escalated_fine_multiplier: 320 }),
    inf(3, 'Trespassing (First Degree)', 'misdemeanor', { triggers_json: '["State_Trespassing"]', escalated_fine_multiplier: 320 }),
    inf(4, 'Trespassing (First Degree)', 'misdemeanor', { triggers_json: '["Trespassing"]', escalated_fine_multiplier: 160 }),
    inf(5, 'Insurance Fraud', 'misdemeanor', { triggers_json: 'not json' }),
  ],
  jurisdictions: [
    { id: 10, uuid: 'uee', name: 'UEE', base_fine: 125, is_prison: 0, max_stolen_goods_scu: 1, parent_uuid: null, respects_parent_laws: 1 },
    { id: 11, uuid: 'kles', name: 'Klescher Rehabilitation', base_fine: 125, is_prison: 1, max_stolen_goods_scu: 1, parent_uuid: 'uee', respects_parent_laws: 1 },
    { id: 12, uuid: 'ung', name: 'Ungoverned', base_fine: 0, is_prison: 0, max_stolen_goods_scu: 1, parent_uuid: null, respects_parent_laws: 0 },
  ],
  overrides: [
    { id: 1, jurisdiction_id: 11, infraction_id: 2, overrides_json: '{"escalatedPaymentFineMultiplier": 1280.0}', jurisdiction_name: 'Klescher Rehabilitation', infraction_name: 'Battery (First Degree)' },
  ],
}

const state = {}
const refetch = vi.fn()
vi.mock('../../hooks/useAPI', () => ({
  useAPI: () => ({ data: null, loading: false, error: null, refetch, ...state.law }),
}))

import LawSystem from './index'

function Where() {
  const loc = useLocation()
  return <p data-testid="where">{loc.pathname}{loc.search}</p>
}
function setup(url = '/law') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/law" element={<LawSystem />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}
const where = () => screen.getByTestId('where').textContent
function open(name) {
  const summary = screen.getByText(name, { selector: 'summary *' })
  const details = summary.closest('details')
  details.open = true
  fireEvent(details, new Event('toggle'))
  return details
}

beforeEach(() => {
  state.law = { data: DATA }
  refetch.mockClear()
})

describe('lawFacts', () => {
  it('turns trigger codes into words', () => {
    expect(triggerWords('["State_WeaponDrawn", "KillActor"]')).toEqual(['Weapon drawn', 'Kill actor'])
    expect(triggerWords('["HighBDLUnconscious", "RemoveItemFromCargoGrid"]')).toEqual(['High BDL unconscious', 'Remove item from cargo grid'])
    expect(triggerWords('["GreenZonePropertyDamage"]')).toEqual(['Green zone property damage'])
  })

  it('reads no triggers from missing or broken JSON, and logs the broken one', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(triggerWords(null)).toEqual([])
    expect(triggerWords('not json')).toEqual([])
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })

  it('says times in words', () => {
    expect(formatHours(168)).toBe('7 days')
    expect(formatHours(30)).toBe('1 day 6 hours')
    expect(formatHours(1)).toBe('1 hour')
    expect(formatHours(null)).toBeNull()
    expect(formatSeconds(45)).toBe('45 seconds')
    expect(formatSeconds(900)).toBe('15 minutes')
    expect(formatSeconds(90)).toBe('1 minute 30 seconds')
    expect(formatSeconds(3660)).toBe('1 hour 1 minute')
    expect(formatSeconds(0)).toBeNull()
  })

  it('groups felonies then misdemeanors by name, searching name, description and triggers', () => {
    const groups = infractionGroups(DATA, '')
    expect(groups.map((g) => [g.title, g.rows.map((r) => r.name)])).toEqual([
      ['Felonies', ['Battery (First Degree)', 'Homicide']],
      ['Misdemeanors', ['Insurance Fraud', 'Trespassing (First Degree)', 'Trespassing (First Degree)']],
    ])
    expect(infractionGroups(DATA, 'kill actor').flatMap((g) => g.rows.map((r) => r.name))).toEqual(['Homicide'])
    expect(infractionGroups(DATA, 'insurance').map((g) => g.title)).toEqual(['Misdemeanors'])
  })

  it('tells repeated names apart by their triggers and escalated fine; a unique name has no line', () => {
    const tres = infractionGroups(DATA, 'trespassing')[0].rows
    expect(tres.map((r) => r.detail)).toEqual([
      'Triggered by trespassing, escalated fine ×320',
      'Triggered by trespassing, escalated fine ×160',
    ])
    expect(infractionGroups(DATA, 'homicide')[0].rows[0].detail).toBeUndefined()
  })

  it('lists an infraction’s facts in words, leaving out what it does not have', () => {
    const [battery] = infractionGroups(DATA, 'battery')[0].rows
    expect(infractionFacts(battery.raw)).toEqual([
      { label: 'Felony merits to clear it', value: null },
      { label: 'Stays on your record for', value: '7 days' },
      { label: 'Cool-off before it can happen again', value: '45 seconds' },
      { label: 'Escalated fine', value: '×320' },
    ])
    const homicide = DATA.infractions[0]
    expect(infractionFacts(homicide)[0]).toEqual({ label: 'Felony merits to clear it', value: '5,000' })
  })

  it('reads a jurisdiction change in words', () => {
    expect(overrideText('{"escalatedPaymentFineMultiplier": 1280.0}')).toBe('escalated fine ×1,280')
    expect(overrideText('{"fine": 500}')).toBe('fine 500 aUEC')
    expect(overrideText('{"felonyMerits": 3000, "demeritPoints": 2}')).toBe('felony merits 3,000, demerit points 2')
    expect(overrideText('{}')).toBe('enforced its own way')
  })

  it('gives each jurisdiction its facts and only its changes', () => {
    const rows = jurisdictionRows(DATA, '')
    expect(rows.map((r) => r.name)).toEqual(['Klescher Rehabilitation', 'UEE', 'Ungoverned'])
    const [kles, uee, ung] = rows
    expect(kles.detail).toBe('Prison')
    expect(kles.facts).toEqual([
      { label: 'Base fine', value: '125 aUEC' },
      { label: 'Most stolen goods you can carry', value: '1 SCU' },
      { label: 'Prison', value: 'Yes' },
      { label: 'Follows the laws of', value: 'UEE' },
    ])
    expect(kles.changes).toEqual([{ key: 1, name: 'Battery (First Degree)', text: 'escalated fine ×1,280' }])
    expect(uee.changes).toEqual([])
    expect(ung.facts.find((f) => f.label === 'Base fine').value).toBeNull()
    expect(jurisdictionRows(DATA, 'uee').map((r) => r.name)).toEqual(['UEE'])
  })
})

describe('LawSystem', () => {
  it('shows loading while the data loads', () => {
    state.law = { data: null, loading: true }
    setup()
    expect(screen.getByText('Loading the law system')).toBeInTheDocument()
  })

  it('shows an error with a retry, not a blank page', () => {
    state.law = { data: null, error: 'boom' }
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    setup()
    expect(screen.getByText("The law system didn't load")).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(refetch).toHaveBeenCalled()
    err.mockRestore()
  })

  it('lists infractions by default in two headed groups', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1, name: 'Law system' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Infractions', selected: true })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Felonies (2)' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Misdemeanors (3)' })).toBeInTheDocument()
    expect(screen.getByText('5 infractions')).toBeInTheDocument()
  })

  it('opens an infraction to its description, facts, triggers and jurisdiction changes', () => {
    setup()
    const details = open('Battery (First Degree)')
    const body = within(details)
    expect(body.getByText('Battery (First Degree) described.')).toBeInTheDocument()
    expect(body.getByText('45 seconds')).toBeInTheDocument()
    expect(body.getByText('×320')).toBeInTheDocument()
    expect(body.getByText('Knockout actor, High BDL')).toBeInTheDocument()
    expect(body.getByText('Klescher Rehabilitation: escalated fine ×1,280')).toBeInTheDocument()
  })

  it('searches in the address, and says so when nothing matches', () => {
    setup()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search infractions' }), { target: { value: 'zzz' } })
    expect(where()).toBe('/law?search=zzz')
    expect(screen.getByText('No infraction matches')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear the search' }))
    expect(where()).toBe('/law')
  })

  it('switches to jurisdictions in ?tab, keeping the search', () => {
    setup('/law?search=u')
    fireEvent.click(screen.getByRole('tab', { name: 'Jurisdictions' }))
    expect(where()).toBe('/law?tab=jurisdictions&search=u')
  })

  it('opens a jurisdiction to its facts and only what it changes', () => {
    setup('/law?tab=jurisdictions')
    const kles = within(open('Klescher Rehabilitation'))
    expect(kles.getByText('125 aUEC')).toBeInTheDocument()
    expect(kles.getByText('Battery (First Degree): escalated fine ×1,280')).toBeInTheDocument()
    expect(kles.getByText('Every other infraction applies as standard.')).toBeInTheDocument()
    const uee = within(open('UEE'))
    expect(uee.getByText('Every infraction applies as standard.')).toBeInTheDocument()
    expect(uee.queryByText(/Homicide/)).not.toBeInTheDocument()
  })
})
