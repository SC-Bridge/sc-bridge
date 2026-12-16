import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import Button from './Button'
import Checkbox from './Checkbox'
import Select from './Select'
import PageHeader from './PageHeader'
import FilterBar from './FilterBar'
import Breadcrumb from './Breadcrumb'
import EmptyState from './EmptyState'
import LoadingState from './LoadingState'
import ErrorState from './ErrorState'

// Kit page structure and states (UX overhaul plan 09). jsdom applies no
// media queries, so the phone / desktop split is checked on its classes: the
// agreed breakpoint is md (768 px), the same as Sheet.

const read = (p) => readFileSync(resolve(process.cwd(), p), 'utf8')
const FILES = ['PageHeader', 'FilterBar', 'Breadcrumb', 'EmptyState', 'LoadingState', 'ErrorState'].map(
  (n) => `src/ui/${n}.jsx`,
)

describe('page structure files are in the style guard list', () => {
  const listed = JSON.parse(read('src/ui/rebuilt-files.json'))
  it.each(FILES)('%s is listed', (file) => expect(listed).toContain(file))
})

describe('PageHeader', () => {
  it('shows the heading, one sentence and the actions', () => {
    render(
      <PageHeader
        title="Ships"
        description="Every flyable ship in the current patch."
        actions={<Button>Compare</Button>}
      />,
    )
    const header = screen.getByRole('banner')
    expect(within(header).getByRole('heading', { level: 1, name: 'Ships' })).toBeInTheDocument()
    expect(within(header).getByText('Every flyable ship in the current patch.')).toBeInTheDocument()
    expect(within(header).getByRole('button', { name: 'Compare' })).toBeInTheDocument()
  })

  it('has no eyebrow: the heading is the first text in the header', () => {
    render(<PageHeader title="Ships" description="Every flyable ship." />)
    const header = screen.getByRole('banner')
    expect(header.textContent.startsWith('Ships')).toBe(true)
  })

  it('leaves out the sentence and actions when not given', () => {
    render(<PageHeader title="Ships" />)
    expect(screen.getByRole('banner').querySelectorAll('p')).toHaveLength(0)
  })
})

describe('FilterBar', () => {
  function Harness({ activeCount = 0 }) {
    return (
      <FilterBar
        activeCount={activeCount}
        filters={<Checkbox label="Owned only" checked={false} onChange={() => {}} />}
        sort={
          <Select
            label="Sort by"
            value="name"
            onChange={() => {}}
            options={[{ value: 'name', label: 'Name' }, { value: 'price', label: 'Price' }]}
          />
        }
      />
    )
  }

  it('lays out filters on the left and sort on the right from md up', () => {
    const { container } = render(<Harness />)
    const desktop = container.querySelector('[data-filterbar="desktop"]')
    expect(desktop.className).toMatch(/(^|\s)hidden(\s|$)/)
    expect(desktop.className).toMatch(/(^|\s)md:flex(\s|$)/)
    expect(desktop.className).toMatch(/(^|\s)justify-between(\s|$)/)
    const [left, right] = desktop.children
    expect(within(left).getByRole('checkbox', { name: 'Owned only' })).toBeInTheDocument()
    expect(within(right).getByRole('combobox', { name: 'Sort by' })).toBeInTheDocument()
  })

  it('shows one Filters button below md', () => {
    const { container } = render(<Harness />)
    const phone = container.querySelector('[data-filterbar="phone"]')
    expect(phone.className).toMatch(/(^|\s)md:hidden(\s|$)/)
    expect(within(phone).getAllByRole('button')).toHaveLength(1)
    expect(within(phone).getByRole('button', { name: 'Filters' })).toBeInTheDocument()
  })

  it('shows how many filters are set on the button', () => {
    const { container } = render(<Harness activeCount={2} />)
    const phone = container.querySelector('[data-filterbar="phone"]')
    const btn = within(phone).getByRole('button', { name: 'Filters, 2 set' })
    expect(btn).toHaveTextContent('2')
  })

  it('opens the filters and sort in a sheet', async () => {
    const user = userEvent.setup()
    const { container } = render(<Harness activeCount={1} />)
    await user.click(within(container.querySelector('[data-filterbar="phone"]')).getByRole('button'))
    const sheet = screen.getByRole('dialog', { name: 'Filters' })
    expect(within(sheet).getByRole('checkbox', { name: 'Owned only' })).toBeInTheDocument()
    expect(within(sheet).getByRole('combobox', { name: 'Sort by' })).toBeInTheDocument()
  })
})

describe('Breadcrumb', () => {
  const items = [
    { label: 'Reference', to: '/reference' },
    { label: 'Ships', to: '/ships' },
    { label: 'Carrack' },
  ]

  it('links every level but the last and marks the last as the current page', () => {
    render(<MemoryRouter><Breadcrumb items={items} /></MemoryRouter>)
    const nav = screen.getByRole('navigation', { name: 'Breadcrumb' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
      ['Reference', '/reference'],
      ['Ships', '/ships'],
    ])
    const current = within(nav).getByText('Carrack')
    expect(current).toHaveAttribute('aria-current', 'page')
    expect(current.tagName).not.toBe('A')
  })

  it('is an ordered list', () => {
    render(<MemoryRouter><Breadcrumb items={items} /></MemoryRouter>)
    expect(within(screen.getByRole('navigation')).getAllByRole('listitem')).toHaveLength(3)
  })
})

describe('EmptyState', () => {
  it('says what is empty and offers one next action', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(
      <EmptyState
        title="No ships in your fleet yet"
        description="Import your hangar to see your ships here."
        action={<Button onClick={onClick}>Import hangar</Button>}
      />,
    )
    expect(screen.getByRole('heading', { name: 'No ships in your fleet yet' })).toBeInTheDocument()
    expect(screen.getByText('Import your hangar to see your ships here.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Import hangar' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})

describe('LoadingState', () => {
  it.each(['list', 'grid', 'detail'])('draws a %s skeleton and announces loading', (shape) => {
    render(<LoadingState shape={shape} label="Loading ships" />)
    const status = screen.getByRole('status')
    expect(status).toHaveAttribute('data-shape', shape)
    expect(status).toHaveTextContent('Loading ships')
    expect(status.querySelectorAll('[data-skeleton]').length).toBeGreaterThan(0)
  })

  it('draws different skeletons for different shapes', () => {
    const html = (shape) => render(<LoadingState shape={shape} />).container.innerHTML
    const list = html('list')
    const grid = html('grid')
    const detail = html('detail')
    expect(new Set([list, grid, detail]).size).toBe(3)
  })

  it('falls back to a list and logs an unknown shape', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    render(<LoadingState shape="table" />)
    expect(screen.getByRole('status')).toHaveAttribute('data-shape', 'list')
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('only animates behind motion-safe', () => {
    const classes = read('src/ui/LoadingState.jsx').match(/[\w:[\]=-]*animate-[\w-]*/g) || []
    expect(classes.length).toBeGreaterThan(0)
    for (const c of classes) expect(c).toMatch(/^motion-safe:/)
  })
})

describe('ErrorState', () => {
  it('says what failed and retries', async () => {
    const user = userEvent.setup()
    const onRetry = vi.fn()
    render(<ErrorState title="Couldn't load ships" description="Check your connection." onRetry={onRetry} />)
    const alert = screen.getByRole('alert')
    expect(within(alert).getByRole('heading', { name: "Couldn't load ships" })).toBeInTheDocument()
    expect(alert).toHaveTextContent('Check your connection.')
    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })
})
