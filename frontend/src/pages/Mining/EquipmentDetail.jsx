// /mining/:type/:id on the Showroom kit (UX overhaul plan 36): one mining
// laser, module or gadget, with its render, numbers and what it does to a rock.
import { useParams } from 'react-router-dom'
import Breadcrumb from '../../ui/Breadcrumb'
import DetailLayout from '../../ui/DetailLayout'
import FactList from '../../ui/FactList'
import LinkList from '../../ui/LinkList'
import { Section, WithMining, NotFound } from './MiningDetailParts'
import { findEquipment, equipmentPage } from './miningPages'

function Equipment({ data, type, id }) {
  const item = findEquipment(data, type, id)
  if (!item) return <NotFound what="equipment" to="/mining?tab=equipment" all="See every piece of equipment" />
  const page = equipmentPage(type, item)
  return (
    <div className="space-y-10">
      <Breadcrumb
        items={[
          { label: 'Mining', to: '/mining' },
          { label: 'Equipment', to: `/mining?tab=equipment&type=${type}` },
          { label: page.name },
        ]}
      />
      <section aria-label="Equipment summary">
        <DetailLayout src={page.src} fit="contain" stage={Boolean(page.src)} name={page.name} maker={page.maker} numbers={page.numbers}>
          <FactList items={page.facts} />
        </DetailLayout>
      </section>

      <Section id="equipment-modifiers" title="What it does to the rock">
        {page.modifiers.length > 0 ? (
          <LinkList label="Modifiers" items={page.modifiers} />
        ) : (
          <p className="text-base text-ink-muted">This {page.kind.toLowerCase()} changes nothing about the rock.</p>
        )}
      </Section>
    </div>
  )
}

export default function EquipmentDetail() {
  const { type, id } = useParams()
  return <WithMining>{(data) => <Equipment data={data} type={type} id={id} />}</WithMining>
}
