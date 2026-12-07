import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import RenderViewer from './RenderViewer'

const VARIANTS = [
  { variant: '', view: 'front', hash: 'h0', width: 2048, height: 1024, name: null },
  { variant: 'paint_x', view: 'front', hash: 'h1', width: 2048, height: 1024, name: 'Paint X' },
]
const MODEL = { manifest: 'abcdef0123456789', bytesStock: 10_000_000 }

const state = vi.hoisted(() => ({ model: null }))

vi.mock('../hooks/useRenderVariants', () => ({
  useRenderVariants: () => ({ variants: VARIANTS, model: state.model, loading: false, error: null }),
}))
const hasWebGL2 = vi.hoisted(() => vi.fn())
vi.mock('../lib/webgl', () => ({ hasWebGL2 }))
// useRenderVariants gives a model only where model3d is on (useRenderVariants.test.js).
// The real viewer needs WebGL; this stands in for the lazy chunk. That the chunk is
// never fetched without 3D is checked on the production build, not here.
vi.mock('./ModelViewer', () => ({
  default: ({ manifest, variant, view, onUnavailable }) => (
    <div data-testid="model-viewer" data-manifest={manifest} data-variant={variant} data-view={view}>
      <button type="button" onClick={onUnavailable}>lose context</button>
    </div>
  ),
}))

function Search() {
  return <div data-testid="search">{useLocation().search}</div>
}

function setup(entry = '/ships/x', onClose = vi.fn()) {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <RenderViewer kind="vehicle" itemKey="x" title="Ship X" onClose={onClose} />
      <Search />
    </MemoryRouter>,
  )
  return onClose
}

const params = () => new URLSearchParams(screen.getByTestId('search').textContent)
// The large picture, not the thumbnails in the strip.
const mainPicture = () => screen.getAllByRole('img').find((img) => img.getAttribute('src')?.endsWith('/2048.webp'))

describe('RenderViewer 3D toggle', () => {
  beforeEach(() => {
    state.model = MODEL
    hasWebGL2.mockReset().mockReturnValue(true)
  })

  it('shows a 3D toggle when the item has a model', () => {
    setup()
    expect(screen.getByRole('button', { name: '3D' })).toBeInTheDocument()
  })

  it('shows no toggle when the item has no model', () => {
    state.model = null
    setup()
    expect(screen.queryByRole('button', { name: '3D' })).toBeNull()
  })

  it('opens the model in the selected paint and adds render3d=1 beside render=', async () => {
    setup('/ships/x?render=paint_x')
    fireEvent.click(screen.getByRole('button', { name: '3D' }))
    const viewer = await screen.findByTestId('model-viewer')
    expect(viewer.dataset.manifest).toBe(MODEL.manifest)
    expect(viewer.dataset.variant).toBe('paint_x')
    expect(params().get('render')).toBe('paint_x')
    expect(params().get('render3d')).toBe('1')
    expect(screen.getByRole('button', { name: '3D' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('opens straight into 3D in that paint from a link with render= and render3d=1', async () => {
    setup('/ships/x?render=paint_x&render3d=1')
    const viewer = await screen.findByTestId('model-viewer')
    expect(viewer.dataset.variant).toBe('paint_x')
  })

  it('opens the model at the view of the picture it replaces', async () => {
    setup('/ships/x?render=paint_x&render3d=1')
    const viewer = await screen.findByTestId('model-viewer')
    expect(viewer.dataset.view).toBe('front')
  })

  it('passes a newly selected variant to the open model', async () => {
    setup('/ships/x?render3d=1')
    await screen.findByTestId('model-viewer')
    fireEvent.keyDown(document, { key: 'ArrowRight' })
    expect(screen.getByTestId('model-viewer').dataset.variant).toBe('paint_x')
  })

  it('leaving 3D removes render3d and shows the picture again', async () => {
    setup('/ships/x?render=paint_x&render3d=1')
    await screen.findByTestId('model-viewer')
    fireEvent.click(screen.getByRole('button', { name: '3D' }))
    expect(screen.queryByTestId('model-viewer')).toBeNull()
    expect(mainPicture()).toBeInTheDocument()
    expect(params().has('render3d')).toBe(false)
    expect(params().get('render')).toBe('paint_x')
  })

  it('Escape closes the viewer and removes render3d', async () => {
    const onClose = setup('/ships/x?render=paint_x&render3d=1')
    await screen.findByTestId('model-viewer')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalled()
    expect(screen.getByTestId('search').textContent).toBe('')
  })

  it('without WebGL2 keeps the picture and says so', () => {
    hasWebGL2.mockReturnValue(false)
    setup()
    fireEvent.click(screen.getByRole('button', { name: '3D' }))
    expect(screen.getByText("3D isn't available in this browser")).toBeInTheDocument()
    expect(mainPicture()).toBeInTheDocument()
    expect(screen.queryByTestId('model-viewer')).toBeNull()
    expect(params().has('render3d')).toBe(false)
  })

  it('a render3d link without WebGL2 shows the picture and the message', () => {
    hasWebGL2.mockReturnValue(false)
    setup('/ships/x?render3d=1')
    expect(screen.getByText("3D isn't available in this browser")).toBeInTheDocument()
    expect(screen.queryByTestId('model-viewer')).toBeNull()
    expect(params().has('render3d')).toBe(false)
  })

  it('a lost WebGL context returns to the picture with the message', async () => {
    setup('/ships/x?render3d=1')
    await screen.findByTestId('model-viewer')
    fireEvent.click(screen.getByRole('button', { name: 'lose context' }))
    expect(screen.queryByTestId('model-viewer')).toBeNull()
    expect(screen.getByText("3D isn't available in this browser")).toBeInTheDocument()
    expect(params().has('render3d')).toBe(false)
  })
})
