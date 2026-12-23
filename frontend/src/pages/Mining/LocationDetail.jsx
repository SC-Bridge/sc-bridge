// /mining/location/:id on the Showroom kit (UX overhaul plan 36): one place,
// the elements found there, its rocks by how they are mined and the quality
// spread of each kind of rock (matched by name, see miningPages.js).
import { useParams, Link } from 'react-router-dom'
import Breadcrumb from '../../ui/Breadcrumb'
import DetailLayout from '../../ui/DetailLayout'
import LinkList from '../../ui/LinkList'
import DataTable from '../../ui/DataTable'
import ShareBars from '../../ui/ShareBars'
import { Section, WithMining, NotFound, link } from './MiningDetailParts'
import { findLocation, locationPage } from './miningPages'

const ROCK_COLUMNS = [
  { key: 'name', label: 'Rock type' },
  { key: 'rarity', label: 'Rarity' },
  { key: 'chance', label: 'Share of these rocks here', align: 'right' },
  { key: 'cluster', label: 'Chance of a cluster', align: 'right' },
]
// Columns a group shows only when one of its rocks has a value (hand and
// vehicle rocks have no rarity tier).
const OPTIONAL = ['rarity', 'cluster']
const columnsFor = (rows) => ROCK_COLUMNS.filter((c) => !OPTIONAL.includes(c.key) || rows.some((r) => r[c.key]))

function Place({ data, id }) {
  const loc = findLocation(data, id)
  if (!loc) return <NotFound what="place" to="/mining?tab=locations" all="See every place" />
  const page = locationPage(data, loc)
  return (
    <div className="space-y-10">
      <Breadcrumb items={[{ label: 'Mining', to: '/mining' }, { label: 'Places', to: '/mining?tab=locations' }, { label: page.name }]} />
      <section aria-label="Place summary">
        <DetailLayout stage={false} name={page.name} maker={page.maker} numbers={page.numbers} />
      </section>

      <Section id="place-elements" title="Elements found here">
        {page.elements.length > 0 ? (
          <LinkList label="Elements found here" items={page.elements} initial={20} />
        ) : (
          <p className="text-base text-ink-muted">The game data names no elements for the rocks here.</p>
        )}
      </Section>

      {page.groups.length > 0 && (
        <Section id="place-rocks" title="Rocks">
          <p className="max-w-prose text-base text-ink-muted">
            Each kind of mining finds its own rocks. The share is how often a rock of that kind here is this type.
          </p>
          {page.groups.map((g) => (
            <div key={g.key} className="space-y-3">
              <h3 className="text-lg font-semibold text-ink">{g.title}</h3>
              <DataTable label={`${g.title} rocks`} columns={columnsFor(g.rows)} rows={g.rows} />
            </div>
          ))}
        </Section>
      )}

      {page.quality.length > 0 && (
        <Section id="place-quality" title="Quality">
          <p className="max-w-prose text-base text-ink-muted">
            How the quality of what you mine here is spread, from 0 to 1,000, for each kind of rock.
          </p>
          <div className="grid gap-8 md:grid-cols-2">
            {page.quality.map((q) => (
              <div key={q.key} className="space-y-3">
                <h3 className="text-lg font-semibold text-ink">{q.title}</h3>
                <p className="text-base text-ink-muted">{q.detail}</p>
                <ShareBars label={`Quality of ${q.title.toLowerCase()}`} items={q.bands} />
              </div>
            ))}
          </div>
        </Section>
      )}

      <p className="text-base text-ink-muted">
        To see which laser and modules crack a rock here, use the <Link to="/mining?tab=calculator" className={link}>Rock calculator</Link>.
      </p>
    </div>
  )
}

export default function LocationDetail() {
  const { id } = useParams()
  return <WithMining>{(data) => <Place data={data} id={id} />}</WithMining>
}
