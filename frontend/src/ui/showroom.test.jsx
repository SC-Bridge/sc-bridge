import { vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Stage from './Stage'
import KeyNumbers from './KeyNumbers'
import Tile from './Tile'
import ListRow from './ListRow'
import DetailLayout from './DetailLayout'

// Kit Showroom pieces (UX overhaul plan 10). jsdom has no layout, so the
// desktop / phone split and the floor gradient are checked on classes and CSS.

const read = (p) => readFileSync(resolve(process.cwd(), p), 'utf8')
const IMG = 'https://renders.scbridge.app/abc/512.webp'
const NUMBERS = [
  { label: 'Cargo', value: '456', unit: 'SCU' },
  { label: 'Crew', value: '4' },
  { label: 'Speed', value: '1,150', unit: 'm/s' },
  { label: 'Price', value: '$600' },
]
const inRouter = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>)

describe('studio floor', () => {
  const css = read('src/index.css')
  const rule = css.match(/\.studio-floor\s*{([^}]*)}/)

  it('is defined from the theme tokens', () => {
    expect(rule).not.toBeNull()
    expect(rule[1]).toContain('var(--bg-floor)')
    expect(rule[1]).toContain('radial-gradient')
    expect(rule[1]).not.toMatch(/#[0-9a-f]{3,8}\b/i)
  })

  it('has no hard edge: no two colour stops share a position', () => {
    for (const gradient of rule[1].match(/(?:linear|radial)-gradient\((?:[^()]|\([^()]*\))*\)/g)) {
      const positions = [...gradient.matchAll(/\s(\d+(?:\.\d+)?)%\s*[,)]/g)].map((m) => Number(m[1]))
      expect(new Set(positions).size).toBe(positions.length)
    }
  })
})

describe('Stage', () => {
  it('draws the render on the studio floor, named by the object', () => {
    const { container } = render(<Stage src={IMG} name="Carrack" />)
    expect(container.firstChild.className).toMatch(/\bstudio-floor\b/)
    expect(screen.getByRole('img', { name: 'Carrack' })).toHaveAttribute('src', IMG)
  })

  it('shows the name on the floor when the render fails to load', () => {
    render(<Stage src={IMG} name="Carrack" />)
    fireEvent.error(screen.getByRole('img'))
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByText('Carrack')).toBeInTheDocument()
  })

  it('shows the name and logs when there is no render', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    render(<Stage name="Carrack" />)
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByText('Carrack')).toBeInTheDocument()
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('loads lazily unless it is the priority render', () => {
    const { rerender } = render(<Stage src={IMG} name="Carrack" />)
    expect(screen.getByRole('img')).toHaveAttribute('loading', 'lazy')
    rerender(<Stage src={IMG} name="Carrack" priority />)
    expect(screen.getByRole('img')).toHaveAttribute('loading', 'eager')
  })

  it('gives the image the stage size so lazy loading can see it before it loads', () => {
    render(<Stage src={IMG} name="Carrack" />)
    expect(screen.getByRole('img').className).toMatch(/(^|\s)h-full(\s|$)/)
    expect(screen.getByRole('img').className).toMatch(/(^|\s)w-full(\s|$)/)
  })

  // A loaded image's own (square) shape would otherwise set the grid row's
  // height: it overflowed the 4:3 stage and the ship sat low, clipped at the
  // bottom. The image is held in a box pinned to the stage's inner edges.
  it('shows the whole render, uncropped, with fit="contain"', () => {
    render(<Stage src={IMG} name="Aviator glasses" fit="contain" />)
    const img = screen.getByRole('img')
    expect(img.className).toMatch(/(^|\s)object-contain(\s|$)/)
    expect(img.className).not.toMatch(/object-cover/)
  })

  it('holds the image inside the stage, so a loaded render stays centred', () => {
    const { container } = render(<Stage src={IMG} name="Carrack" />)
    expect(container.firstChild.className).toMatch(/(^|\s)relative(\s|$)/)
    const box = screen.getByRole('img').parentElement
    expect(box).not.toBe(container.firstChild)
    expect(box.className).toMatch(/(^|\s)absolute(\s|$)/)
    expect(box.className).toMatch(/(^|\s)inset-4(\s|$)/)
  })

  // Renders are square with the ship across the full width and empty space
  // above and below. Gavin wants the ship at stage width: fill the stage and
  // crop that empty space evenly, rather than shrink the ship to fit.
  it('fills the stage width, cropping the empty space above and below evenly', () => {
    render(<Stage src={IMG} name="Carrack" />)
    const cls = screen.getByRole('img').className
    expect(cls).toMatch(/(^|\s)object-cover(\s|$)/)
    expect(cls).not.toMatch(/(^|\s)object-contain(\s|$)/)
  })

  // Most ship renders are wider than the 4:3 detail stage, so cover would cut
  // off both ends of the ship. fit="width" keeps the ship at stage width:
  // a tall render is cropped evenly top and bottom, a wide one is not cut.
  it('fits the render to the stage width with fit="width"', () => {
    render(<Stage src={IMG} name="Carrack" fit="width" />)
    const cls = screen.getByRole('img').className
    expect(cls).toMatch(/(^|\s)w-full(\s|$)/)
    expect(cls).toMatch(/(^|\s)h-auto(\s|$)/)
    expect(cls).not.toMatch(/object-(cover|contain)/)
  })

  // A long one-word name ("Headhunters") in the wide face is wider than a
  // 360 px phone at the desktop size: it steps down there and may wrap.
  it('keeps a long detail title inside a phone screen', () => {
    render(<DetailLayout src={IMG} name="Investigation" />)
    const cls = screen.getByRole('heading', { level: 1 }).className
    expect(cls).toMatch(/(^|\s)text-2xl(\s|$)/)
    expect(cls).toMatch(/(^|\s)sm:text-3xl(\s|$)/)
    expect(cls).toMatch(/(^|\s)break-words(\s|$)/)
  })

  it('fits the detail stage to its width', () => {
    render(<DetailLayout src={IMG} name="Carrack" />)
    expect(screen.getByRole('img', { name: 'Carrack' }).className).toMatch(/(^|\s)h-auto(\s|$)/)
  })

  // A compact stage is about 2:1 inside its padding: filling the width there
  // would cut the top and bottom off most ships, so it shows the whole render.
  it('shows the whole render on a compact stage', () => {
    render(<Stage src={IMG} name="Carrack" compact />)
    const cls = screen.getByRole('img').className
    expect(cls).toMatch(/(^|\s)object-contain(\s|$)/)
    expect(cls).not.toMatch(/(^|\s)object-cover(\s|$)/)
  })

  it('sets the fallback name small on a compact stage', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    render(<Stage name="Ship with no render" compact />)
    expect(screen.getByText('Ship with no render').className).toMatch(/(^|\s)text-sm(\s|$)/)
    console.warn.mockRestore()
  })

  it('tries again when a new render is given after a failure', () => {
    const { rerender } = render(<Stage src={IMG} name="Carrack" />)
    fireEvent.error(screen.getByRole('img'))
    rerender(<Stage src="https://renders.scbridge.app/def/512.webp" name="Carrack" />)
    expect(screen.getByRole('img', { name: 'Carrack' })).toBeInTheDocument()
  })
})

describe('KeyNumbers', () => {
  it('pairs each number with its label in a description list', () => {
    render(<KeyNumbers items={NUMBERS} />)
    const list = document.querySelector('dl')
    expect(list).not.toBeNull()
    const terms = [...list.querySelectorAll('dt')].map((d) => d.textContent)
    const values = [...list.querySelectorAll('dd')].map((d) => d.textContent)
    expect(terms).toEqual(['Cargo', 'Crew', 'Speed', 'Price'])
    expect(values).toEqual(['456 SCU', '4', '1,150 m/s', '$600'])
  })

  it('sets the number large and the label small', () => {
    render(<KeyNumbers items={NUMBERS.slice(0, 1)} />)
    const list = document.querySelector('dl')
    expect(list.querySelector('dd').className).toMatch(/\btext-(xl|2xl|3xl)\b/)
    expect(list.querySelector('dt').className).toMatch(/\btext-sm\b/)
  })

  it('leaves out numbers it cannot show, and logs them', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    render(
      <KeyNumbers
        items={[
          { label: 'Cargo', value: '456' },
          { label: 'Crew', value: undefined },
          { label: 'Speed', value: null },
          { label: 'Mass', value: Number.NaN },
        ]}
      />,
    )
    expect(document.querySelector('dl').querySelectorAll('dd')).toHaveLength(1)
    expect(screen.queryByText(/undefined|NaN|null/)).not.toBeInTheDocument()
    expect(warn).toHaveBeenCalledTimes(3)
    warn.mockRestore()
  })
})

describe('Tile', () => {
  it('is one link showing the render, name, maker and key numbers', () => {
    inRouter(<Tile to="/ships/carrack" src={IMG} name="Carrack" maker="Anvil Aerospace" numbers={NUMBERS} />)
    const link = screen.getByRole('link')
    expect(link).toHaveAttribute('href', '/ships/carrack')
    expect(within(link).getByRole('img', { name: 'Carrack' })).toBeInTheDocument()
    expect(within(link).getByText('Carrack', { selector: 'h3' })).toBeInTheDocument()
    expect(within(link).getByText('Anvil Aerospace')).toBeInTheDocument()
    expect(link.querySelectorAll('dd')).toHaveLength(4)
  })

  it('shows at most four key numbers', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    inRouter(
      <Tile to="/ships/carrack" src={IMG} name="Carrack" maker="Anvil" numbers={[...NUMBERS, { label: 'Mass', value: '1' }]} />,
    )
    expect(screen.getByRole('link').querySelectorAll('dd')).toHaveLength(4)
    warn.mockRestore()
  })

  it('passes its fit to the stage', () => {
    inRouter(<Tile to="/loot/u1/detail" src={IMG} name="Aviator glasses" fit="contain" />)
    expect(screen.getByRole('img').className).toMatch(/(^|\s)object-contain(\s|$)/)
  })

  it('shows a note under the maker when given one', () => {
    inRouter(<Tile to="/loot/u1/detail" src={IMG} name="Arrowhead" maker="Klaus & Werner" note="Found in shops" />)
    expect(within(screen.getByRole('link')).getByText('Found in shops').className).toContain('text-sm')
  })

  it('leaves the stage out for things that have no render, without logging', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    inRouter(<Tile to="/poi/Kareah" stage={false} name="Kareah" maker="Named location" numbers={[{ label: 'Items', value: '9' }]} />)
    const link = screen.getByRole('link')
    expect(link.querySelector('.studio-floor')).toBeNull()
    expect(within(link).getByRole('heading', { name: 'Kareah' })).toBeInTheDocument()
    expect(link.querySelectorAll('dd')).toHaveLength(1)
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })
})

// Cards side by side line their numbers up, whatever the length of the name
// or note above them: a tile fills its grid cell and its key numbers sit at
// its foot; in rows each key number is a fixed-width column, right-aligned,
// so a short value ("128") and a long one ("5,901") end in the same place.
describe('Key numbers line up across tiles and rows', () => {
  const ONE = [{ label: 'Items', value: '128' }]

  it('a tile fills its cell and keeps its key numbers at its foot', () => {
    inRouter(<Tile to="/poi/a" stage={false} name="Floating Islands (Orison)" maker="Named location" note="Finds up to rare" numbers={ONE} />)
    const link = screen.getByRole('link')
    expect(link.className).toMatch(/(^|\s)h-full(\s|$)/)
    expect(link.className).toMatch(/(^|\s)flex-col(\s|$)/)
    expect(link.querySelector('dl').className).toMatch(/(^|\s)mt-auto(\s|$)/)
  })

  it('a tile sets its key numbers on a two-column grid, so long and short values wrap the same', () => {
    inRouter(<Tile to="/ships/a" src={IMG} name="Carrack" numbers={NUMBERS} />)
    const dl = screen.getByRole('link').querySelector('dl')
    expect(dl.className).toMatch(/(^|\s)grid(\s|$)/)
    expect(dl.className).toMatch(/(^|\s)grid-cols-2(\s|$)/)
  })

  it('in a row each key number is a fixed-width column, right-aligned from sm up', () => {
    inRouter(<ListRow to="/poi/a" stage={false} name="Battaglia" maker="Named location" numbers={[...ONE, { label: 'Shops', value: '3' }]} />)
    const cells = screen.getByRole('link').querySelectorAll('dl > div')
    expect(cells).toHaveLength(2)
    for (const cell of cells) {
      expect(cell.className).toMatch(/(^|\s)sm:w-28(\s|$)/)
      expect(cell.className).toMatch(/(^|\s)sm:items-end(\s|$)/)
      expect(cell.className).toMatch(/(^|\s)sm:text-right(\s|$)/)
    }
    expect(screen.getByRole('link').querySelector('dl').className).toMatch(/(^|\s)sm:ml-auto(\s|$)/)
  })

  it('a key number value uses figures of one width', () => {
    inRouter(<ListRow to="/poi/a" stage={false} name="Battaglia" numbers={ONE} />)
    expect(screen.getByText('128').className).toMatch(/(^|\s)tabular-nums(\s|$)/)
  })

  it('a row value stays on one line in a column that widens from lg up, so rows keep one height', () => {
    inRouter(<ListRow to="/poi/a" stage={false} name="Battaglia" numbers={ONE} />)
    expect(screen.getByText('128').className).toMatch(/(^|\s)whitespace-nowrap(\s|$)/)
    expect(screen.getByRole('link').querySelector('dl > div').className).toMatch(/(^|\s)lg:w-36(\s|$)/)
  })
})

describe('ListRow', () => {
  it('leaves the stage out for things that have no render', () => {
    inRouter(<ListRow to="/poi/Kareah" stage={false} name="Kareah" maker="Named location" />)
    expect(screen.getByRole('link').querySelector('.studio-floor')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Kareah' })).toBeInTheDocument()
  })

  it('shows a note under the maker when given one', () => {
    inRouter(<ListRow to="/loot/u1/detail" src={IMG} name="Arrowhead" maker="Klaus & Werner" note="Found in shops" />)
    expect(within(screen.getByRole('link')).getByText('Found in shops').className).toContain('text-sm')
  })

  it('is one link holding the same facts in a row', () => {
    inRouter(<ListRow to="/ships/carrack" src={IMG} name="Carrack" maker="Anvil Aerospace" numbers={NUMBERS} />)
    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(1)
    const row = links[0]
    expect(row).toHaveAttribute('href', '/ships/carrack')
    expect(within(row).getByRole('img', { name: 'Carrack' })).toBeInTheDocument()
    expect(within(row).getByText('Anvil Aerospace')).toBeInTheDocument()
    expect(row.querySelectorAll('dd')).toHaveLength(4)
    expect(row.className).toMatch(/\bmin-h-11\b|\bmin-h-16\b|\bmin-h-20\b/)
  })

  it('keeps room for the name: numbers wrap below rather than squeeze it', () => {
    inRouter(<ListRow to="/ships/carrack" src={IMG} name="Carrack" maker="Anvil" numbers={NUMBERS} />)
    const nameBlock = screen.getByRole('heading', { name: 'Carrack' }).parentElement
    expect(nameBlock.className).toMatch(/min-w-\[/)
    expect(screen.getByRole('link').className).toMatch(/(^|\s)flex-wrap(\s|$)/)
  })
})

describe('DetailLayout', () => {
  function Detail() {
    return (
      <DetailLayout src={IMG} name="Carrack" maker="Anvil Aerospace" numbers={NUMBERS}>
        <p>Long-range exploration ship.</p>
      </DetailLayout>
    )
  }

  it('names the page and shows the maker, key numbers and extra facts', () => {
    render(<Detail />)
    expect(screen.getByRole('heading', { level: 1, name: 'Carrack' })).toBeInTheDocument()
    expect(screen.getByText('Anvil Aerospace')).toBeInTheDocument()
    expect(document.querySelector('dl').querySelectorAll('dd')).toHaveLength(4)
    expect(screen.getByText('Long-range exploration ship.')).toBeInTheDocument()
  })

  it('puts the stage first, then the facts', () => {
    const { container } = render(<Detail />)
    const [first, second] = container.firstChild.children
    expect(within(first).getByRole('img', { name: 'Carrack' })).toBeInTheDocument()
    expect(within(second).getByRole('heading', { level: 1 })).toBeInTheDocument()
  })

  it('stacks on phones and sits side by side from md up', () => {
    const { container } = render(<Detail />)
    const cls = container.firstChild.className
    expect(cls).toMatch(/(^|\s)grid(\s|$)/)
    expect(cls).toMatch(/(^|\s)md:grid-cols-/)
    expect(cls).not.toMatch(/(^|\s)grid-cols-(?!1\b)/)
  })

  it('leaves the stage out for things that have no render, and the facts take the full width', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { container } = render(
      <DetailLayout stage={false} name="Orison" maker="Landing zone" numbers={[{ label: 'Shops', value: '32' }]}>
        <p>Floating platforms above Crusader.</p>
      </DetailLayout>,
    )
    expect(container.querySelector('.studio-floor')).toBeNull()
    expect(container.firstChild.className).not.toMatch(/md:grid-cols-/)
    expect(screen.getByRole('heading', { level: 1, name: 'Orison' })).toBeInTheDocument()
    expect(screen.getByText('Floating platforms above Crusader.')).toBeInTheDocument()
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it('caps the stage height so the name and numbers fit on a 900 px screen', () => {
    render(<Detail />)
    const stage = screen.getByRole('img', { name: 'Carrack' }).closest('.studio-floor')
    expect(stage.className).toMatch(/max-h-\[/)
  })

  it('loads the stage render at once: it is the main image above the fold', () => {
    render(<Detail />)
    expect(screen.getByRole('img', { name: 'Carrack' })).toHaveAttribute('loading', 'eager')
  })

  it('opens a larger view from the stage when it has onOpen', () => {
    const onOpen = vi.fn()
    render(<DetailLayout src={IMG} name="Carrack" onOpen={onOpen} openLabel="Open large view" />)
    fireEvent.click(screen.getByRole('button', { name: 'Open large view' }))
    expect(onOpen).toHaveBeenCalled()
  })

  it('can show the whole render, for square item renders', () => {
    render(<DetailLayout src={IMG} name="Helmet" fit="contain" />)
    expect(screen.getByRole('img', { name: 'Helmet' }).className).toMatch(/(^|\s)object-contain(\s|$)/)
  })

  it('has no stage button without onOpen', () => {
    render(<Detail />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})
