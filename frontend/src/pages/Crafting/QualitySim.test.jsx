import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import QualitySim from './QualitySim'

const api = vi.hoisted(() => ({
  user: { data: { items: [] }, loading: false, refetch: vi.fn() },
  userArg: [],
  createBlueprintBuild: vi.fn(),
  updateBlueprintBuild: vi.fn(),
  deleteBlueprintBuild: vi.fn(),
  session: { data: null },
}))

vi.mock('../../hooks/useAPI', () => ({
  useUserBlueprints: (on) => { api.userArg.push(on); return api.user },
  createBlueprintBuild: (...a) => api.createBlueprintBuild(...a),
  updateBlueprintBuild: (...a) => api.updateBlueprintBuild(...a),
  deleteBlueprintBuild: (...a) => api.deleteBlueprintBuild(...a),
}))
vi.mock('../../lib/auth-client', () => ({ useSession: () => api.session }))

const mod = (key, name, start, end) => ({ key, name, start_quality: 0, end_quality: 1000, modifier_at_start: start, modifier_at_end: end })

const RIFLE = {
  id: 1,
  uuid: 'u-rifle',
  name: 'P4-AR Rifle',
  type: 'weapons',
  base_stats: { damage: 10, rounds_per_minute: 600, dps: 100, effective_range: 50, damage_type: 'Physical' },
  slots: [
    { name: 'Barrel', resource_name: 'Iron', slot_type: 'resource', modifiers: [mod('weapon_damage', 'Damage', 1, 1.5)] },
    { name: 'Precision Parts', resource_name: 'Hadanite', slot_type: 'item', item_class: 'harvestable_mineral_1h_hadanite', modifiers: [mod('weapon_recoil_kick', 'Recoil Kick', 1, 0.6)] },
  ],
}

function renderSim(props = {}) {
  return render(<MemoryRouter><QualitySim blueprint={RIFLE} {...props} /></MemoryRouter>)
}

beforeEach(() => {
  api.user = { data: { items: [] }, loading: false, refetch: vi.fn() }
  api.userArg = []
  api.session = { data: null }
  api.createBlueprintBuild.mockReset().mockResolvedValue({ id: 70 })
  api.updateBlueprintBuild.mockReset().mockResolvedValue({ ok: true })
  api.deleteBlueprintBuild.mockReset().mockResolvedValue({ ok: true })
})

const signIn = () => { api.session = { data: { user: { id: 'u1' } } } }

describe('QualitySim sliders', () => {
  it('has one keyboard slider per material, each showing its quality as text', () => {
    renderSim()
    const sliders = screen.getAllByRole('slider')
    expect(sliders).toHaveLength(2)
    expect(screen.getByRole('slider', { name: 'Quality, Barrel' })).toHaveAttribute('aria-valuetext', '500')
    expect(screen.getByRole('slider', { name: 'Quality, Precision Parts' })).toBeInTheDocument()
    expect(screen.getByText('Iron')).toBeInTheDocument()
    expect(screen.getByText('Hadanite')).toBeInTheDocument()
  })

  it('marks a material you harvest by hand, in words', () => {
    renderSim()
    const parts = screen.getByRole('group', { name: 'Precision Parts' })
    expect(within(parts).getByText('Mineral')).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Barrel' })).queryByText('Mineral')).toBeNull()
  })

  it('updates the results as a slider moves by keyboard', () => {
    renderSim()
    const table = screen.getByRole('table', { name: 'What crafting changes' })
    const damage = within(table).getByRole('rowheader', { name: /^Damage/ }).closest('tr')
    expect(damage).toHaveTextContent('12.5')
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Quality, Barrel' }), { key: 'End' })
    expect(damage).toHaveTextContent('15')
    expect(damage).toHaveTextContent('50% more damage')
  })

  it('lists the stats crafting does not change', () => {
    renderSim()
    const fixed = screen.getByRole('region', { name: 'Not changed by crafting' })
    expect(within(fixed).getByText('50 m')).toBeInTheDocument()
    expect(within(fixed).getByText('Physical')).toBeInTheDocument()
  })

  it('starts fresh when the blueprint changes', () => {
    function Wrapper({ blueprint }) {
      return <MemoryRouter><QualitySim key={blueprint.id} blueprint={blueprint} /></MemoryRouter>
    }
    const { rerender } = render(<Wrapper blueprint={RIFLE} />)
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Quality, Barrel' }), { key: 'End' })
    expect(screen.getByRole('slider', { name: 'Quality, Barrel' })).toHaveAttribute('aria-valuenow', '1000')
    rerender(<Wrapper blueprint={{ ...RIFLE, id: 2 }} />)
    expect(screen.getByRole('slider', { name: 'Quality, Barrel' })).toHaveAttribute('aria-valuenow', '500')
  })

  it('says so when material quality changes nothing', () => {
    renderSim({ blueprint: { ...RIFLE, slots: [{ name: 'Frame', resource_name: 'Iron', modifiers: [] }] } })
    expect(screen.getByText("Material quality doesn't change this blueprint's stats.")).toBeInTheDocument()
  })

  it('shows a plain line when there is nothing to simulate', () => {
    renderSim({ blueprint: { ...RIFLE, slots: [] } })
    expect(screen.getByText('This blueprint lists no materials, so there is nothing to simulate.')).toBeInTheDocument()
    expect(screen.queryByRole('slider')).toBeNull()
  })
})

describe('QualitySim saving builds', () => {
  it('asks a signed-out player to sign in, and fetches nothing for them', () => {
    renderSim()
    expect(screen.getByRole('link', { name: 'Sign in to save builds' })).toHaveAttribute('href', '/login')
    expect(screen.queryByRole('textbox', { name: 'Build name' })).toBeNull()
    expect(api.userArg.every((on) => on === false)).toBe(true)
  })

  it('saves a new build with its name and qualities', async () => {
    signIn()
    renderSim()
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Quality, Barrel' }), { key: 'End' })
    fireEvent.change(screen.getByRole('textbox', { name: 'Build name' }), { target: { value: 'Full send' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save build' }))
    await waitFor(() => expect(api.createBlueprintBuild).toHaveBeenCalledWith({ blueprintUuid: 'u-rifle', name: 'Full send', qualityConfig: { 0: 1000, 1: 500 } }))
    expect(await screen.findByRole('status')).toHaveTextContent('Saved Full send.')
    expect(api.user.refetch).toHaveBeenCalled()
  })

  it('asks for a name before saving', () => {
    signIn()
    renderSim()
    fireEvent.click(screen.getByRole('button', { name: 'Save build' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Give the build a name first.')
    expect(api.createBlueprintBuild).not.toHaveBeenCalled()
  })

  it('says when a save fails', async () => {
    signIn()
    api.createBlueprintBuild.mockRejectedValue(new Error('500'))
    renderSim()
    fireEvent.change(screen.getByRole('textbox', { name: 'Build name' }), { target: { value: 'X' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save build' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("The build didn't save. Try again.")
  })

  describe('with saved builds', () => {
    beforeEach(() => {
      signIn()
      api.user = {
        loading: false,
        refetch: vi.fn(),
        data: { items: [{ blueprint_uuid: 'u-rifle', builds: [
          { id: 7, name: 'Full send', quality_config: { 0: 1000, 1: 1000 } },
          { id: 9, name: 'Cheap', quality_config: { 0: 100, 1: 100 } },
        ] }] },
      }
    })

    it('opens the build named in the address', () => {
      renderSim({ initialBuildId: 9 })
      expect(screen.getByRole('combobox', { name: 'Build' })).toHaveValue('9')
      expect(screen.getByRole('slider', { name: 'Quality, Barrel' })).toHaveAttribute('aria-valuenow', '100')
      expect(screen.getByRole('textbox', { name: 'Build name' })).toHaveValue('Cheap')
    })

    it('switches builds, and starts a new one', () => {
      renderSim()
      const pick = screen.getByRole('combobox', { name: 'Build' })
      expect(pick).toHaveValue('7')
      fireEvent.change(pick, { target: { value: '9' } })
      expect(screen.getByRole('slider', { name: 'Quality, Barrel' })).toHaveAttribute('aria-valuenow', '100')
      fireEvent.change(pick, { target: { value: 'new' } })
      expect(screen.getByRole('slider', { name: 'Quality, Barrel' })).toHaveAttribute('aria-valuenow', '500')
      expect(screen.getByRole('textbox', { name: 'Build name' })).toHaveValue('')
      expect(screen.getByRole('button', { name: 'Save build' })).toBeInTheDocument()
    })

    it('updates the open build', async () => {
      renderSim()
      fireEvent.keyDown(screen.getByRole('slider', { name: 'Quality, Barrel' }), { key: 'Home' })
      fireEvent.click(screen.getByRole('button', { name: 'Update build' }))
      await waitFor(() => expect(api.updateBlueprintBuild).toHaveBeenCalledWith(7, { name: 'Full send', qualityConfig: { 0: 0, 1: 1000 } }))
    })

    it('saves a copy as a new build', async () => {
      renderSim()
      fireEvent.click(screen.getByRole('button', { name: 'Save as a new build' }))
      expect(screen.getByRole('textbox', { name: 'Build name' })).toHaveValue('Full send (copy)')
      fireEvent.click(screen.getByRole('button', { name: 'Save build' }))
      await waitFor(() => expect(api.createBlueprintBuild).toHaveBeenCalledWith({ blueprintUuid: 'u-rifle', name: 'Full send (copy)', qualityConfig: { 0: 1000, 1: 1000 } }))
    })

    it('deletes the open build after asking', async () => {
      renderSim()
      fireEvent.click(screen.getByRole('button', { name: 'Delete Full send' }))
      const dialog = screen.getByRole('dialog', { name: 'Delete Full send?' })
      fireEvent.click(within(dialog).getByRole('button', { name: 'Delete build' }))
      await waitFor(() => expect(api.deleteBlueprintBuild).toHaveBeenCalledWith(7))
      expect(api.user.refetch).toHaveBeenCalled()
    })
  })
})
