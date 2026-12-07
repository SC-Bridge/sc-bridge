import { useState } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import RenderViewer from './RenderViewer'

const VARIANTS = [
  { variant: '', view: 'front', hash: 'h0', width: 2048, height: 1024, name: null },
  { variant: 'paint_x', view: 'front', hash: 'h1', width: 2048, height: 1024, name: 'Paint X' },
  { variant: 'paint_y', view: 'front', hash: 'h1', width: 2048, height: 1024, name: 'Paint Y' },
]

// A ship publishes an iso and a side picture of each paint: same variant, different view.
const SHIP_VIEWS = [
  { variant: '', view: 'iso', hash: 'a0', width: 2048, height: 1536, name: null },
  { variant: '', view: 'side', hash: 'a1', width: 2048, height: 640, name: null },
  { variant: 'paint_x', view: 'iso', hash: 'b0', width: 2048, height: 1536, name: 'Paint X' },
  { variant: 'paint_x', view: 'side', hash: 'b1', width: 2048, height: 640, name: 'Paint X' },
]
const state = vi.hoisted(() => ({ variants: null }))

vi.mock('../hooks/useRenderVariants', () => ({
  useRenderVariants: () => ({ variants: state.variants ?? VARIANTS, loading: false, error: null }),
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

describe('RenderViewer', () => {
  it('floats the render on a blurred page: the backdrop blurs and the panel has no solid fill', () => {
    setup()
    expect(screen.getByTestId('render-backdrop').className).toMatch(/\bbackdrop-blur/)
    expect(screen.getByRole('dialog').className).not.toMatch(/\bbg-sc-darker\b/)
  })

  it('renders into document.body so a blurred or transformed card cannot clip it', () => {
    // .panel uses backdrop-filter, which makes a card the containing block for a
    // position:fixed child: the full-screen overlay would be boxed inside the card.
    const { container } = render(
      <MemoryRouter>
        <div className="panel">
          <RenderViewer kind="vehicle" itemKey="x" title="Ship X" onClose={vi.fn()} />
        </div>
      </MemoryRouter>,
    )
    const backdrop = screen.getByTestId('render-backdrop')
    expect(container.contains(backdrop)).toBe(false)
    expect(backdrop.parentElement).toBe(document.body)
  })

  it('removes ?render= when it is closed', () => {
    const onClose = setup('/ships/x?render=paint_x')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.getByTestId('search').textContent).toBe('')
    expect(onClose).toHaveBeenCalled()
  })

  it('does not navigate back when it unmounts because the route changed', () => {
    function Page() {
      const [open, setOpen] = useState(true)
      const navigate = useNavigate()
      return (
        <>
          {open && <RenderViewer kind="vehicle" itemKey="x" title="Ship X" onClose={() => setOpen(false)} />}
          <button onClick={() => { setOpen(false); navigate('/elsewhere') }}>go</button>
        </>
      )
    }
    function Path() {
      return <div data-testid="path">{useLocation().pathname}</div>
    }
    render(
      <MemoryRouter initialEntries={['/ships/x?render=paint_x']}>
        <Page />
        <Path />
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByText('go'))
    expect(screen.getByTestId('path').textContent).toBe('/elsewhere')
  })

  it('leaves a page layout ?view= alone', () => {
    render(
      <MemoryRouter initialEntries={['/p?view=grid']}>
        <RenderViewer kind="vehicle" itemKey="x" title="Ship X" onClose={vi.fn()} />
        <Search />
      </MemoryRouter>,
    )
    fireEvent.keyDown(document, { key: 'ArrowRight' })
    expect(screen.getByTestId('search').textContent).toBe('?view=grid&render=paint_x')
  })

  it('renders one thumbnail per distinct hash inside an aria-modal dialog', () => {
    setup()
    const dialog = screen.getByRole('dialog')
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(screen.getAllByRole('button', { name: /^Show / })).toHaveLength(2)
  })

  it('ArrowRight selects the next variant and syncs ?render=', () => {
    setup()
    expect(screen.getByTestId('caption').textContent).toBe('Ship X')
    fireEvent.keyDown(document, { key: 'ArrowRight' })
    expect(screen.getByTestId('caption').textContent).toBe('Paint X')
    expect(screen.getByTestId('search').textContent).toBe('?render=paint_x')
  })

  it('Escape calls onClose', () => {
    const onClose = setup()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalled()
  })

  it('opens on the variant named in ?render=', () => {
    setup('/ships/x?render=paint_x')
    expect(screen.getByTestId('caption').textContent).toBe('Paint X')
    expect(screen.getByRole('dialog').querySelector('img').getAttribute('src')).toBe(
      'https://renders.scbridge.app/h1/2048.webp',
    )
  })

  it('closes on backdrop click but not on dialog content click', () => {
    const onClose = setup()
    fireEvent.click(screen.getByTestId('caption'))
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('render-backdrop'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('selects the shown image for a ?render= variant that was deduped by hash', () => {
    setup('/ships/x?render=paint_y')
    const src = screen.getByRole('dialog').querySelector('img').getAttribute('src')
    expect(src).toBe('https://renders.scbridge.app/h1/2048.webp')
  })

  it('falls back to the first variant for an unknown ?render=', () => {
    setup('/ships/x?render=nope')
    expect(screen.getByTestId('caption').textContent).toBe('Ship X')
    expect(screen.getByRole('dialog').querySelector('img').getAttribute('src')).toBe(
      'https://renders.scbridge.app/h0/2048.webp',
    )
  })

  it('falls back to the 512 render, then a placeholder, when the main image fails', () => {
    setup()
    const main = () => screen.getByRole('dialog').querySelector('img[width]')
    fireEvent.error(main())
    expect(main().getAttribute('src')).toBe('https://renders.scbridge.app/h0/512.webp')
    fireEvent.error(main())
    expect(main()).toBeNull()
    expect(screen.getByText('Image unavailable')).toBeInTheDocument()
    // Changing variant resets the failure state
    fireEvent.keyDown(document, { key: 'ArrowRight' })
    expect(main().getAttribute('src')).toBe('https://renders.scbridge.app/h1/2048.webp')
  })

  describe('pictures of one paint from more than one view', () => {
    const mainSrc = () => screen.getByRole('dialog').querySelector('img[width]').getAttribute('src')
    beforeEach(() => {
      state.variants = SHIP_VIEWS
    })
    afterEach(() => {
      state.variants = null
    })

    it('shows the side picture when its thumbnail is picked, and names the view in the link', () => {
      setup()
      fireEvent.click(screen.getAllByRole('button', { name: /^Show / })[1])
      expect(mainSrc()).toBe('https://renders.scbridge.app/a1/2048.webp')
      expect(screen.getAllByRole('button', { name: /^Show / })[1].getAttribute('aria-current')).toBe('true')
      expect(screen.getByTestId('search').textContent).toBe('?render=&render_view=side')
    })

    it('steps through both views of each paint with the arrow keys', () => {
      setup()
      fireEvent.keyDown(document, { key: 'ArrowRight' })
      expect(mainSrc()).toBe('https://renders.scbridge.app/a1/2048.webp')
      fireEvent.keyDown(document, { key: 'ArrowRight' })
      expect(mainSrc()).toBe('https://renders.scbridge.app/b0/2048.webp')
      expect(screen.getByTestId('search').textContent).toBe('?render=paint_x')
    })

    it('opens on the view named in the link', () => {
      setup('/ships/x?render=paint_x&render_view=side')
      expect(mainSrc()).toBe('https://renders.scbridge.app/b1/2048.webp')
    })

    it('removes render_view when it is closed', () => {
      setup('/ships/x?render=paint_x&render_view=side')
      fireEvent.keyDown(document, { key: 'Escape' })
      expect(screen.getByTestId('search').textContent).toBe('')
    })
  })

  it('only sets aria-current on the selected thumbnail', () => {
    setup()
    const thumbs = screen.getAllByRole('button', { name: /^Show / })
    expect(thumbs[0].getAttribute('aria-current')).toBe('true')
    expect(thumbs[1].hasAttribute('aria-current')).toBe(false)
  })
})
