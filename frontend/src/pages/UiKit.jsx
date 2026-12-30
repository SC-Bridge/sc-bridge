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
import PageHeader from '../ui/PageHeader'
import FilterBar from '../ui/FilterBar'
import Breadcrumb from '../ui/Breadcrumb'
import EmptyState from '../ui/EmptyState'
import LoadingState from '../ui/LoadingState'
import ErrorState from '../ui/ErrorState'
import Tile from '../ui/Tile'
import { lineUpNumbers } from '../ui/showroomNumbers'
import ListRow from '../ui/ListRow'
import DetailLayout from '../ui/DetailLayout'
import { renderUrl } from '../lib/renders'

// Staff preview of the Showroom kit (UX overhaul plan 07): every component,
// dark and light side by side. Admin-only route: /ui-kit.

const RARITIES = ['Common', 'Rare', 'Legendary']

// Real ships from the public ship list; the third has no render on purpose,
// to show the name on the floor.
const SHIPS = [
  {
    slug: 'anvl-carrack', name: 'Carrack', maker: 'Anvil Aerospace', hash: '1b6da639191cac92',
    numbers: [
      { label: 'Cargo', value: '456', unit: 'SCU' },
      { label: 'Crew', value: '6' },
      { label: 'Speed', value: '140', unit: 'm/s' },
      { label: 'Pledge', value: '$600' },
    ],
  },
  {
    slug: 'drak-cutlass-black', name: 'Cutlass Black', maker: 'Drake Interplanetary', hash: 'de47405afc5c9d9a',
    numbers: [
      { label: 'Cargo', value: '46', unit: 'SCU' },
      { label: 'Crew', value: '3' },
      { label: 'Speed', value: '217', unit: 'm/s' },
      { label: 'Pledge', value: '$110' },
    ],
  },
  {
    slug: 'no-render', name: 'Ship with no render', maker: 'Kit example',
    numbers: [{ label: 'Cargo', value: '0', unit: 'SCU' }],
  },
]
const shipSrc = (ship, size) => (ship.hash ? renderUrl({ hash: ship.hash }, size) : null)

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
  const [ready, setReady] = useState(false)
  const [order, setOrder] = useState('name')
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

      <div className="space-y-3">
        <h3 className="text-sm text-ink-muted">Page structure</h3>
        <div className="space-y-4 rounded-lg border border-line p-4">
          <Breadcrumb items={[{ label: 'Reference', to: '/ships' }, { label: 'Ships', to: '/ships' }, { label: 'Carrack' }]} />
          <PageHeader
            title="Ships"
            description="Every flyable ship in the current patch."
            actions={<Button variant="secondary">Compare</Button>}
          />
          <FilterBar
            container={panel}
            activeCount={ready ? 1 : 0}
            filters={<Checkbox label="Flight ready only" checked={ready} onChange={setReady} />}
            sort={
              <Select
                label="Order by"
                value={order}
                onChange={setOrder}
                options={[
                  { value: 'name', label: 'Name' },
                  { value: 'price', label: 'Price' },
                ]}
              />
            }
          />
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="text-sm text-ink-muted">States</h3>
        <EmptyState
          title="No ships in your fleet yet"
          description="Import your hangar to see your ships here."
          action={<Button>Import hangar</Button>}
        />
        <ErrorState title="Couldn't load ships" description="Check your connection and try again." onRetry={() => {}} />
        <LoadingState shape="list" label="Loading ships" />
        <LoadingState shape="grid" label="Loading ships" />
        <LoadingState shape="detail" label="Loading ship" />
      </div>

      <div className="space-y-3">
        <h3 className="text-sm text-ink-muted">Showroom</h3>
        <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
          {lineUpNumbers(SHIPS).map((ship) => (
            <Tile key={ship.slug} to="/ui-kit" src={shipSrc(ship, 512)} name={ship.name} maker={ship.maker} numbers={ship.numbers} />
          ))}
        </div>
        <div className="space-y-2">
          {lineUpNumbers(SHIPS).map((ship) => (
            <ListRow key={ship.slug} to="/ui-kit" src={shipSrc(ship, 512)} name={ship.name} maker={ship.maker} numbers={ship.numbers} />
          ))}
        </div>
        <DetailLayout src={shipSrc(SHIPS[0], 2048)} name={SHIPS[0].name} maker={SHIPS[0].maker} numbers={SHIPS[0].numbers}>
          <p className="max-w-prose text-base text-ink-muted">Long-range exploration ship with a hangar, a drone bay and room for six.</p>
        </DetailLayout>
      </div>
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
