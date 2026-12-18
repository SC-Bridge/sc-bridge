import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Search } from 'lucide-react'
import Button from './Button'
import IconButton from './IconButton'
import Pill from './Pill'
import Tabs from './Tabs'
import Segmented from './Segmented'
import SearchField from './SearchField'
import Select from './Select'
import Checkbox from './Checkbox'
import Toggle from './Toggle'

// Kit controls (UX overhaul plan 07). jsdom cannot measure layout, so the
// touch-target and focus-ring checks look for the classes that provide them.

const KIT_FILES = [
  'Button', 'IconButton', 'Pill', 'Tabs', 'Segmented', 'SearchField', 'Select', 'Checkbox', 'Toggle',
].map((n) => `src/ui/${n}.jsx`)

const FOCUS_RING = 'focus-visible:ring-2'
const TOUCH = /\bmin-h-11\b|\bh-11\b/

describe('kit controls are in the style guard list', () => {
  const listed = JSON.parse(readFileSync(resolve(process.cwd(), 'src/ui/rebuilt-files.json'), 'utf8'))
  for (const file of KIT_FILES) {
    it(`${file} is listed`, () => expect(listed).toContain(file))
  }
})

describe('Button', () => {
  it('is a type="button" by default and runs onClick', async () => {
    const onClick = vi.fn()
    render(<Button onClick={onClick}>Save changes</Button>)
    const btn = screen.getByRole('button', { name: 'Save changes' })
    expect(btn).toHaveAttribute('type', 'button')
    await userEvent.click(btn)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it.each(['primary', 'secondary', 'quiet'])('%s has a focus ring and a 44 px target', (variant) => {
    render(<Button variant={variant}>Go</Button>)
    const btn = screen.getByRole('button', { name: 'Go' })
    expect(btn.className).toContain(FOCUS_RING)
    expect(btn.className).toMatch(TOUCH)
  })

  it('does not run onClick when disabled', async () => {
    const onClick = vi.fn()
    render(<Button disabled onClick={onClick}>Go</Button>)
    await userEvent.click(screen.getByRole('button', { name: 'Go' }))
    expect(onClick).not.toHaveBeenCalled()
  })
})

describe('IconButton', () => {
  it('takes its accessible name from label and hides the icon', () => {
    render(<IconButton label="Search" icon={Search} />)
    const btn = screen.getByRole('button', { name: 'Search' })
    expect(btn.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(btn.className).toContain(FOCUS_RING)
    expect(btn.className).toMatch(TOUCH)
  })
})

describe('Pill', () => {
  it('reports its selected state with aria-pressed', async () => {
    function Demo() {
      const [on, setOn] = useState(false)
      return <Pill selected={on} onClick={() => setOn(!on)}>Legendary</Pill>
    }
    render(<Demo />)
    const pill = screen.getByRole('button', { name: 'Legendary' })
    expect(pill).toHaveAttribute('aria-pressed', 'false')
    pill.focus()
    await userEvent.keyboard(' ')
    expect(pill).toHaveAttribute('aria-pressed', 'true')
    expect(pill.className).toContain(FOCUS_RING)
    expect(pill.className).toMatch(TOUCH)
  })
})

const TABS = [
  { id: 'stats', label: 'Stats', content: 'Stats panel' },
  { id: 'loadout', label: 'Loadout', content: 'Loadout panel' },
  { id: 'paints', label: 'Paints', content: 'Paints panel' },
]

function TabsDemo() {
  const [value, setValue] = useState('stats')
  return <Tabs label="Ship view" tabs={TABS} value={value} onChange={setValue} />
}

describe('Tabs (WAI-ARIA tabs pattern)', () => {
  it('has a labelled tablist, tabs and a panel labelled by its tab', () => {
    render(<TabsDemo />)
    expect(screen.getByRole('tablist', { name: 'Ship view' })).toBeInTheDocument()
    const tab = screen.getByRole('tab', { name: 'Stats' })
    expect(tab).toHaveAttribute('aria-selected', 'true')
    const panel = screen.getByRole('tabpanel', { name: 'Stats' })
    expect(panel).toHaveTextContent('Stats panel')
    expect(tab).toHaveAttribute('aria-controls', panel.id)
    expect(tab.className).toContain(FOCUS_RING)
    expect(tab.className).toMatch(TOUCH)
  })

  it('scrolls the tab row sideways only, never up and down', () => {
    // Overflow-x auto makes overflow-y auto too, and the tabs overlap the
    // row's bottom line by a pixel, which drew a scrollbar beside the tabs.
    render(<TabsDemo />)
    const list = screen.getByRole('tablist', { name: 'Ship view' })
    expect(list.className).toContain('overflow-x-auto')
    expect(list.className).toContain('overflow-y-hidden')
  })

  it('keeps only the selected tab in the Tab order', () => {
    render(<TabsDemo />)
    expect(screen.getByRole('tab', { name: 'Stats' })).toHaveAttribute('tabindex', '0')
    expect(screen.getByRole('tab', { name: 'Loadout' })).toHaveAttribute('tabindex', '-1')
  })

  it('moves and selects with the arrow keys, wrapping, and Home and End', async () => {
    render(<TabsDemo />)
    screen.getByRole('tab', { name: 'Stats' }).focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Loadout' })).toHaveFocus()
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Loadout panel')
    await userEvent.keyboard('{ArrowRight}{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Stats' })).toHaveFocus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(screen.getByRole('tab', { name: 'Paints' })).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{Home}')
    expect(screen.getByRole('tab', { name: 'Stats' })).toHaveFocus()
    await userEvent.keyboard('{End}')
    expect(screen.getByRole('tab', { name: 'Paints' })).toHaveFocus()
  })

  it('selects a tab on click', async () => {
    render(<TabsDemo />)
    await userEvent.click(screen.getByRole('tab', { name: 'Paints' }))
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Paints panel')
  })
})

const OPTIONS = [
  { value: 'grid', label: 'Grid' },
  { value: 'list', label: 'List' },
  { value: 'table', label: 'Table' },
]

function SegmentedDemo() {
  const [value, setValue] = useState('grid')
  return <Segmented label="Layout" options={OPTIONS} value={value} onChange={setValue} />
}

describe('Segmented (WAI-ARIA radio group pattern)', () => {
  it('is a labelled radio group with one checked radio in the Tab order', () => {
    render(<SegmentedDemo />)
    expect(screen.getByRole('radiogroup', { name: 'Layout' })).toBeInTheDocument()
    const grid = screen.getByRole('radio', { name: 'Grid' })
    expect(grid).toHaveAttribute('aria-checked', 'true')
    expect(grid).toHaveAttribute('tabindex', '0')
    expect(screen.getByRole('radio', { name: 'List' })).toHaveAttribute('tabindex', '-1')
    expect(grid.className).toContain(FOCUS_RING)
    expect(grid.className).toMatch(TOUCH)
  })

  it('moves and checks with all four arrow keys, wrapping', async () => {
    render(<SegmentedDemo />)
    screen.getByRole('radio', { name: 'Grid' }).focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(screen.getByRole('radio', { name: 'List' })).toHaveFocus()
    expect(screen.getByRole('radio', { name: 'List' })).toHaveAttribute('aria-checked', 'true')
    await userEvent.keyboard('{ArrowRight}{ArrowRight}')
    expect(screen.getByRole('radio', { name: 'Grid' })).toHaveAttribute('aria-checked', 'true')
    await userEvent.keyboard('{ArrowUp}')
    expect(screen.getByRole('radio', { name: 'Table' })).toHaveFocus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(screen.getByRole('radio', { name: 'List' })).toHaveAttribute('aria-checked', 'true')
  })

  it('checks an option on click', async () => {
    render(<SegmentedDemo />)
    await userEvent.click(screen.getByRole('radio', { name: 'Table' }))
    expect(screen.getByRole('radio', { name: 'Table' })).toHaveAttribute('aria-checked', 'true')
  })
})

function SearchDemo() {
  const [q, setQ] = useState('')
  return <SearchField label="Search items" value={q} onChange={setQ} />
}

describe('SearchField', () => {
  it('is a labelled search box', async () => {
    render(<SearchDemo />)
    const box = screen.getByRole('searchbox', { name: 'Search items' })
    await userEvent.type(box, 'karna')
    expect(box).toHaveValue('karna')
    expect(box.className).toContain(FOCUS_RING)
    expect(box.className).toMatch(TOUCH)
  })

  it('offers a clear button only when there is text, and clearing returns focus', async () => {
    render(<SearchDemo />)
    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull()
    const box = screen.getByRole('searchbox')
    await userEvent.type(box, 'karna')
    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(box).toHaveValue('')
    expect(box).toHaveFocus()
  })

  it('clears on Escape', async () => {
    render(<SearchDemo />)
    const box = screen.getByRole('searchbox')
    await userEvent.type(box, 'karna{Escape}')
    expect(box).toHaveValue('')
  })

  it('runs a caller key handler first, which can keep Escape from clearing', async () => {
    const seen = []
    function Owned() {
      const [q, setQ] = useState('')
      return (
        <SearchField
          label="Search items"
          value={q}
          onChange={setQ}
          onKeyDown={(e) => {
            seen.push(e.key)
            if (e.key === 'Escape' && seen.filter((k) => k === 'Escape').length === 1) e.preventDefault()
          }}
        />
      )
    }
    render(<Owned />)
    const box = screen.getByRole('searchbox')
    await userEvent.type(box, 'karna{Escape}')
    expect(box).toHaveValue('karna')
    await userEvent.keyboard('{Escape}')
    expect(box).toHaveValue('')
    expect(seen.at(-1)).toBe('Escape')
  })
})

describe('Select', () => {
  it('is a native labelled select', async () => {
    function Demo() {
      const [v, setV] = useState('name')
      return (
        <Select label="Sort by" value={v} onChange={setV}
          options={[{ value: 'name', label: 'Name' }, { value: 'price', label: 'Price' }]} />
      )
    }
    render(<Demo />)
    const select = screen.getByRole('combobox', { name: 'Sort by' })
    expect(select.tagName).toBe('SELECT')
    await userEvent.selectOptions(select, 'price')
    expect(select).toHaveValue('price')
    expect(select.className).toContain(FOCUS_RING)
    expect(select.className).toMatch(TOUCH)
  })
})

describe('Checkbox', () => {
  it('is a native labelled checkbox with a 44 px row', async () => {
    function Demo() {
      const [on, setOn] = useState(false)
      return <Checkbox label="Owned only" checked={on} onChange={setOn} />
    }
    render(<Demo />)
    const box = screen.getByRole('checkbox', { name: 'Owned only' })
    box.focus()
    await userEvent.keyboard(' ')
    expect(box).toBeChecked()
    expect(box.className).toContain(FOCUS_RING)
    expect(box.closest('label').className).toMatch(TOUCH)
  })
})

describe('Toggle', () => {
  it('is a switch that flips with Space and Enter', async () => {
    function Demo() {
      const [on, setOn] = useState(false)
      return <Toggle label="Show hidden items" checked={on} onChange={setOn} />
    }
    render(<Demo />)
    const sw = screen.getByRole('switch', { name: 'Show hidden items' })
    expect(sw).toHaveAttribute('aria-checked', 'false')
    sw.focus()
    await userEvent.keyboard(' ')
    expect(sw).toHaveAttribute('aria-checked', 'true')
    await userEvent.keyboard('{Enter}')
    expect(sw).toHaveAttribute('aria-checked', 'false')
    expect(sw.className).toContain(FOCUS_RING)
    expect(sw.className).toMatch(TOUCH)
  })

  // The button centres its text, so a thumb with no left edge set starts in
  // the middle of the track and, when on, slides past its end.
  it.each([false, true])('pins the thumb to the left of the track (checked=%s)', (checked) => {
    render(<Toggle label="Show hidden items" checked={checked} onChange={() => {}} />)
    const thumb = screen.getByRole('switch').firstElementChild.firstElementChild
    expect(thumb.className).toMatch(/(^|\s)left-0(\s|$)/)
  })
})
