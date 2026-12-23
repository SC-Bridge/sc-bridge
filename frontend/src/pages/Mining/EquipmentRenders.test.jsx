// The equipment detail page's render. The list's tile render is tested in
// Mining.test.jsx (UX overhaul plan 35 replaced the cards).
import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import EquipmentDetail from './EquipmentDetail'

const RENDER = { hash: 'm1m1m1m1m1m1m1m1', width: 1024, height: 768, view: 'iso' }

vi.mock('../../hooks/useAPI', () => ({
  useMining: () => ({
    data: {
      lasers: [{ id: 7, name: 'Arbor MH1', size: 1, render: RENDER, render_variants_kind: 'vehicle_component', render_item_key: 'mining_laser_grin_arbor_s1', render_variant: '' }],
      modules: [{ id: 3, name: 'Brandt Module', type: 'active', render: null }],
      gadgets: [],
    },
    loading: false, error: null, refetch: () => {},
  }),
}))

function renderDetail(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/mining/:type/:id" element={<EquipmentDetail />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('EquipmentDetail render', () => {
  it('shows the large render in the header', () => {
    renderDetail('/mining/laser/7')
    expect(screen.getByAltText('Arbor MH1').getAttribute('src')).toBe('https://renders.scbridge.app/m1m1m1m1m1m1m1m1/2048.webp')
  })

  it('shows no image for equipment without a render', () => {
    renderDetail('/mining/module/3')
    expect(screen.queryByAltText('Brandt Module')).toBeNull()
  })
})
