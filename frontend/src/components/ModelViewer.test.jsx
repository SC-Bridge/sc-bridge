import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import ModelViewer from './ModelViewer'

// The three.js side needs WebGL; the component's own behaviour is what is tested here.
const view = vi.hoisted(() => ({ setVariant: vi.fn(), setView: vi.fn(), dispose: vi.fn(), ready: Promise.resolve() }))
const createModelView = vi.hoisted(() => vi.fn())
vi.mock('../lib/model/view', () => ({ createModelView }))

function pointer(coarse) {
  window.matchMedia = vi.fn().mockImplementation((q) => ({ matches: coarse && q === '(pointer: coarse)', media: q }))
}

const MB = 1_000_000

describe('ModelViewer', () => {
  const original = window.matchMedia
  beforeEach(() => {
    createModelView.mockReset().mockReturnValue(view)
    view.setVariant.mockClear()
    view.setView.mockClear()
    view.dispose.mockClear()
  })
  afterEach(() => {
    window.matchMedia = original
  })

  it('loads at once on a fine pointer, whatever the size', () => {
    pointer(false)
    render(<ModelViewer manifest="m1" bytesStock={200 * MB} kind="vehicle" variant="" />)
    expect(createModelView).toHaveBeenCalledTimes(1)
    expect(createModelView.mock.calls[0][1]).toMatchObject({ manifestId: 'm1', kind: 'vehicle', variant: '' })
  })

  it('on a phone, loads a model of 50 MB or less at once', () => {
    pointer(true)
    render(<ModelViewer manifest="m1" bytesStock={50 * MB} kind="vehicle" variant="" />)
    expect(createModelView).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: 'Load 3D' })).toBeNull()
  })

  it('on a phone, shows the size and a Load 3D button before downloading a model over 50 MB', () => {
    pointer(true)
    render(<ModelViewer manifest="m1" bytesStock={123.4 * MB} kind="vehicle" variant="" />)
    expect(createModelView).not.toHaveBeenCalled()
    expect(screen.getByText(/123\.4 MB/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Load 3D' }))
    expect(createModelView).toHaveBeenCalledTimes(1)
  })

  it('passes a newly selected variant to the view without reloading it', () => {
    pointer(false)
    const { rerender } = render(<ModelViewer manifest="m1" bytesStock={MB} kind="vehicle" variant="" />)
    rerender(<ModelViewer manifest="m1" bytesStock={MB} kind="vehicle" variant="paint_x" />)
    expect(view.setVariant).toHaveBeenLastCalledWith('paint_x')
    expect(createModelView).toHaveBeenCalledTimes(1)
  })

  it('opens at the camera of the picture shown, iso when none is given', () => {
    pointer(false)
    render(<ModelViewer manifest="m1" bytesStock={MB} kind="vehicle" variant="" view="side" />)
    expect(createModelView.mock.calls[0][1]).toMatchObject({ view: 'side' })
    render(<ModelViewer manifest="m2" bytesStock={MB} kind="vehicle" variant="" />)
    expect(createModelView.mock.calls[1][1]).toMatchObject({ view: 'iso' })
  })

  it('moves the camera to a newly selected picture view without reloading', () => {
    pointer(false)
    const { rerender } = render(<ModelViewer manifest="m1" bytesStock={MB} kind="vehicle" variant="" view="iso" />)
    rerender(<ModelViewer manifest="m1" bytesStock={MB} kind="vehicle" variant="" view="side" />)
    expect(view.setView).toHaveBeenLastCalledWith('side')
    expect(createModelView).toHaveBeenCalledTimes(1)
  })

  it('disposes the view when it closes', () => {
    pointer(false)
    const { unmount } = render(<ModelViewer manifest="m1" bytesStock={MB} kind="vehicle" variant="" />)
    unmount()
    expect(view.dispose).toHaveBeenCalled()
  })

  it('reports a lost WebGL context to its owner', () => {
    pointer(false)
    const onUnavailable = vi.fn()
    render(<ModelViewer manifest="m1" bytesStock={MB} kind="vehicle" variant="" onUnavailable={onUnavailable} />)
    createModelView.mock.calls[0][1].onLost()
    expect(onUnavailable).toHaveBeenCalled()
  })
})
