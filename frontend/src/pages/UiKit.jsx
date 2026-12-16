import { useState } from 'react'
import { LogOut, Settings, SlidersHorizontal, User } from 'lucide-react'
import Button from '../ui/Button'
import IconButton from '../ui/IconButton'
import Pill from '../ui/Pill'
import Tabs from '../ui/Tabs'
import Segmented from '../ui/Segmented'
import SearchField from '../ui/SearchField'
import Select from '../ui/Select'
import Checkbox from '../ui/Checkbox'
import Toggle from '../ui/Toggle'
import Menu from '../ui/Menu'
import Dialog from '../ui/Dialog'
import Sheet from '../ui/Sheet'

// Staff preview of the Showroom kit (UX overhaul plan 07): every component,
// dark and light side by side. Admin-only route: /ui-kit.

const RARITIES = ['Common', 'Rare', 'Legendary']

function Section({ title, children }) {
  return (
    <div className="space-y-3">
      <h3 className="text-sm text-ink-muted">{title}</h3>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  )
}

function KitPanel({ theme, title }) {
  const [rarity, setRarity] = useState(['Legendary'])
  const [tab, setTab] = useState('stats')
  const [layout, setLayout] = useState('grid')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('name')
  const [owned, setOwned] = useState(false)
  const [hidden, setHidden] = useState(true)
  // Overlays render inside the panel so they keep its theme.
  const [panel, setPanel] = useState(null)

  const togglePill = (r) => setRarity((cur) => (cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r]))

  return (
    <section
      ref={setPanel}
      data-theme={theme}
      aria-label={title}
      className="space-y-8 rounded-xl border border-line bg-surface-page p-6 text-ink"
    >
      <h2 className="font-wide text-xl font-semibold">{title}</h2>

      <Section title="Button">
        <Button variant="primary">Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="quiet">Quiet</Button>
        <Button variant="secondary" disabled>Disabled</Button>
      </Section>

      <Section title="IconButton">
        <IconButton label="Open filters" icon={SlidersHorizontal} />
      </Section>

      <Section title="Pill">
        {RARITIES.map((r) => (
          <Pill key={r} selected={rarity.includes(r)} onClick={() => togglePill(r)}>{r}</Pill>
        ))}
      </Section>

      <Section title="Tabs">
        <Tabs
          className="w-full"
          label="Ship view"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'stats', label: 'Stats', content: <p className="text-base">Speed, shields and cargo.</p> },
            { id: 'loadout', label: 'Loadout', content: <p className="text-base">Weapons and components.</p> },
            { id: 'paints', label: 'Paints', content: <p className="text-base">Every paint for this hull.</p> },
          ]}
        />
      </Section>

      <Section title="Segmented">
        <Segmented
          label="Layout"
          value={layout}
          onChange={setLayout}
          options={[
            { value: 'grid', label: 'Grid' },
            { value: 'list', label: 'List' },
            { value: 'table', label: 'Table' },
          ]}
        />
      </Section>

      <Section title="SearchField">
        <SearchField className="w-full" label="Search items" value={query} onChange={setQuery} />
      </Section>

      <Section title="Select">
        <Select
          label="Sort by"
          value={sort}
          onChange={setSort}
          options={[
            { value: 'name', label: 'Name' },
            { value: 'price', label: 'Price' },
            { value: 'size', label: 'Size' },
          ]}
        />
      </Section>

      <Section title="Checkbox">
        <Checkbox label="Owned only" checked={owned} onChange={setOwned} />
      </Section>

      <Section title="Toggle">
        <Toggle label="Show hidden items" checked={hidden} onChange={setHidden} />
      </Section>

      <Section title="Overlays">
        <Menu
          container={panel}
          trigger={<IconButton label="Account" icon={User} />}
          items={[
            { id: 'settings', label: 'Settings', icon: Settings, onSelect: () => {} },
            { id: 'signout', label: 'Sign out', icon: LogOut, onSelect: () => {} },
          ]}
        />
        <Dialog
          container={panel}
          title="Remove this ship?"
          description="It leaves your fleet. Your pledge history stays."
          trigger={<Button variant="secondary">Open dialog</Button>}
        >
          <div className="flex justify-end gap-3">
            <Button variant="quiet">Cancel</Button>
            <Button>Remove ship</Button>
          </div>
        </Dialog>
        <Sheet
          container={panel}
          title="Filters"
          description="Narrow the ship list."
          trigger={<Button variant="secondary">Open sheet</Button>}
        >
          <div className="flex flex-col items-start gap-4">
            <Checkbox label="Owned only" checked={owned} onChange={setOwned} />
            <Toggle label="Show hidden items" checked={hidden} onChange={setHidden} />
          </div>
        </Sheet>
      </Section>
    </section>
  )
}

export default function UiKit() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="font-wide text-3xl font-semibold">Component kit</h1>
        <p className="text-base">Every Showroom control in both themes. Use the keyboard to check focus and arrow-key behaviour.</p>
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <KitPanel theme="dark" title="Dark theme" />
        <KitPanel theme="light" title="Light theme" />
      </div>
    </div>
  )
}
