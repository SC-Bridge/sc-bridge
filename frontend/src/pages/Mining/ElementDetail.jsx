// /mining/element/:id on the Showroom kit (UX overhaul plan 36): one element,
// its mining numbers, the places it is found and the rock types it is in.
import { useParams, Link } from 'react-router-dom'
import Breadcrumb from '../../ui/Breadcrumb'
import DetailLayout from '../../ui/DetailLayout'
import FactList from '../../ui/FactList'
import LinkList from '../../ui/LinkList'
import DataTable from '../../ui/DataTable'
import { Section, WithMining, NotFound, link } from './MiningDetailParts'
import { findElement, elementPage } from './miningPages'

const ROCK_COLUMNS = [
  { key: 'name', label: 'Rock type' },
  { key: 'kind', label: 'Kind' },
  { key: 'share', label: 'Share of the rock', align: 'right' },
  { key: 'chance', label: 'Chance it is there', align: 'right' },
]

function Element({ data, id }) {
  const el = findElement(data, id)
  if (!el) return <NotFound what="element" to="/mining?tab=ores" all="See every element" />
  const page = elementPage(data, el)
  return (
    <div className="space-y-10">
      <Breadcrumb items={[{ label: 'Mining', to: '/mining' }, { label: 'Elements', to: '/mining?tab=ores' }, { label: page.name }]} />
      <section aria-label="Element summary">
        <DetailLayout stage={false} name={page.name} maker={page.maker} numbers={page.numbers}>
          <FactList items={page.facts} />
        </DetailLayout>
      </section>

      <Section id="element-places" title="Where to find it">
        {page.places.length > 0 ? (
          <LinkList label="Places with this element" items={page.places} initial={20} />
        ) : (
          <p className="text-base text-ink-muted">The game data names no place with this element.</p>
        )}
      </Section>

      {page.rocks.length > 0 && (
        <Section id="element-rocks" title="Rock types it is in">
          <p className="max-w-prose text-base text-ink-muted">
            How much of each rock is this element, and how often a rock of that type has it at all.
          </p>
          <DataTable label="Rock types with this element" columns={ROCK_COLUMNS} rows={page.rocks} />
        </Section>
      )}

      <p className="text-base text-ink-muted">
        To see whether your loadout can crack a rock, use the <Link to="/mining?tab=calculator" className={link}>Rock calculator</Link>.
      </p>
    </div>
  )
}

export default function ElementDetail() {
  const { id } = useParams()
  return <WithMining>{(data) => <Element data={data} id={id} />}</WithMining>
}
