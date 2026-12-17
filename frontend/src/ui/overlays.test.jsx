import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createRef, useState } from 'react'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { User } from 'lucide-react'
import Button from './Button'
import IconButton from './IconButton'
import Menu from './Menu'
import Dialog from './Dialog'
import Sheet from './Sheet'

// Kit overlays (UX overhaul plan 08). Radix primitives give the behaviour,
// every class is ours. jsdom has no layout or media queries, so the phone /
// desktop placement and the reduced-motion rule are checked on the classes.

const read = (p) => readFileSync(resolve(process.cwd(), p), 'utf8')
const OVERLAY_FILES = ['Menu', 'Dialog', 'Sheet'].map((n) => `src/ui/${n}.jsx`)

describe('overlay library', () => {
  const pkg = JSON.parse(read('package.json'))

  it.each(['@radix-ui/react-dialog', '@radix-ui/react-dropdown-menu'])('%s is a dependency', (name) => {
    expect(pkg.dependencies[name]).toBeDefined()
  })

  it.each(OVERLAY_FILES)('%s imports no stylesheet from the library', (file) => {
    expect(read(file)).not.toMatch(/@radix-ui\/[^'"]*\.css/)
  })

  it.each(OVERLAY_FILES)('%s is in the style guard list', (file) => {
    expect(JSON.parse(read('src/ui/rebuilt-files.json'))).toContain(file)
  })
})

describe('reduced motion', () => {
  // Every animation or transform transition must sit behind motion-safe:, so
  // a player with reduced motion set gets no movement at all.
  it.each(OVERLAY_FILES)('%s only animates behind motion-safe', (file) => {
    const classes = read(file).match(/[\w:[\]=-]*(?:animate-|transition-transform)[\w-]*/g) || []
    expect(classes.length).toBeGreaterThan(0)
    for (const c of classes) expect(c).toMatch(/^motion-safe:/)
  })
})

describe('triggers forward refs (focus return needs them)', () => {
  it('Button forwards its ref to the button', () => {
    const ref = createRef()
    render(<Button ref={ref}>Go</Button>)
    expect(ref.current).toBe(screen.getByRole('button', { name: 'Go' }))
  })

  it('IconButton forwards its ref to the button', () => {
    const ref = createRef()
    render(<IconButton ref={ref} label="Account" icon={User} />)
    expect(ref.current).toBe(screen.getByRole('button', { name: 'Account' }))
  })
})

async function tabsStayInside(user, container, presses = 6) {
  for (let i = 0; i < presses; i++) {
    await user.tab()
    expect(container.contains(document.activeElement)).toBe(true)
  }
}

describe.each([
  ['Dialog', Dialog],
  ['Sheet', Sheet],
])('%s', (_name, Overlay) => {
  function Harness() {
    return (
      <>
        <button type="button">Before</button>
        <Overlay
          title="Filters"
          description="Narrow the list."
          trigger={<Button>Open filters</Button>}
        >
          <input aria-label="Maker" />
          <Button>Apply</Button>
        </Overlay>
        <button type="button">After</button>
      </>
    )
  }

  it('opens from its trigger with the title as its name', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open filters' }))
    const dialog = screen.getByRole('dialog', { name: 'Filters' })
    expect(dialog).toHaveAccessibleDescription('Narrow the list.')
    expect(dialog.contains(document.activeElement)).toBe(true)
  })

  it('keeps focus inside while open', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open filters' }))
    await tabsStayInside(user, screen.getByRole('dialog'))
  })

  it('closes on Escape and returns focus to the trigger', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const trigger = screen.getByRole('button', { name: 'Open filters' })
    await user.click(trigger)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('closes from its Close button and returns focus to the trigger', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const trigger = screen.getByRole('button', { name: 'Open filters' })
    await user.click(trigger)
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('can be controlled with open and onOpenChange', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    render(
      <Overlay open onOpenChange={onOpenChange} title="Filters">
        <p>Body</p>
      </Overlay>,
    )
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})

describe('Sheet placement', () => {
  it('slides from the bottom on phones and from the side on desktop', async () => {
    const user = userEvent.setup()
    render(<Sheet title="Menu" trigger={<Button>Open menu</Button>}><p>Areas</p></Sheet>)
    await user.click(screen.getByRole('button', { name: 'Open menu' }))
    const cls = screen.getByRole('dialog').className
    // Phone: full width, anchored to the bottom edge.
    expect(cls).toMatch(/(^|\s)inset-x-0(\s|$)/)
    expect(cls).toMatch(/(^|\s)bottom-0(\s|$)/)
    expect(cls).toMatch(/motion-safe:data-\[state=open\]:animate-sheet-up/)
    // Desktop: full height, anchored to the right edge.
    expect(cls).toMatch(/(^|\s)md:inset-y-0(\s|$)/)
    expect(cls).toMatch(/(^|\s)md:right-0(\s|$)/)
    expect(cls).toMatch(/(^|\s)md:left-auto(\s|$)/)
    expect(cls).toMatch(/motion-safe:md:data-\[state=open\]:animate-sheet-in/)
  })

  it('defines the slide keyframes it uses', () => {
    const config = read('tailwind.config.js')
    for (const name of ['sheet-up', 'sheet-down', 'sheet-in', 'sheet-out']) {
      expect(config).toContain(`'${name}':`)
    }
  })
})

describe('Menu', () => {
  function Harness({ onSelect = () => {} }) {
    return (
      <Menu
        trigger={<IconButton label="Account" icon={User} />}
        items={[
          { id: 'settings', label: 'Settings', onSelect },
          { id: 'signout', label: 'Sign out', onSelect },
        ]}
      />
    )
  }

  it('opens from the keyboard and focuses the first item', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    screen.getByRole('button', { name: 'Account' }).focus()
    await user.keyboard('{Enter}')
    const menu = screen.getByRole('menu', { name: 'Account' })
    expect(within(menu).getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Settings', 'Sign out'])
    expect(within(menu).getByRole('menuitem', { name: 'Settings' })).toHaveFocus()
  })

  it('moves between items with the arrow keys and keeps focus inside', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    screen.getByRole('button', { name: 'Account' }).focus()
    await user.keyboard('{Enter}')
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitem', { name: 'Sign out' })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('menu').contains(document.activeElement)).toBe(true)
  })

  it('closes on Escape and returns focus to the trigger', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const trigger = screen.getByRole('button', { name: 'Account' })
    trigger.focus()
    await user.keyboard('{Enter}')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('runs onSelect for the chosen item, closes and returns focus', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<Harness onSelect={onSelect} />)
    const trigger = screen.getByRole('button', { name: 'Account' })
    trigger.focus()
    await user.keyboard('{Enter}')
    await user.keyboard('{ArrowDown}{Enter}')
    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('gives every item a 44 px target', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    screen.getByRole('button', { name: 'Account' }).focus()
    await user.keyboard('{Enter}')
    for (const item of screen.getAllByRole('menuitem')) expect(item.className).toMatch(/\bmin-h-11\b/)
  })
})

// Plan 18: the loadout pickers open from outside the dialog, with no trigger.
describe.each([['Dialog', Dialog], ['Sheet', Sheet]])('%s opened without a trigger', (_, Overlay) => {
  function Harness() {
    const [open, setOpen] = useState(false)
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>Open it</button>
        {open && <Overlay title="Picker" open onOpenChange={setOpen}>Body</Overlay>}
      </>
    )
  }

  it('puts focus back on the control that opened it when it closes', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open it' }))
    expect(screen.getByRole('dialog', { name: 'Picker' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Open it' })).toHaveFocus())
  })
})
