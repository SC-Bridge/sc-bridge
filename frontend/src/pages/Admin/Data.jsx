import ConceptShip from './ConceptShip'
import ImageCaptures from './ImageCaptures'
import ItemMedia from './ItemMedia'

// The Data tab: concept ships, captured pictures and the item picture library.
export default function AdminData() {
  return (
    <div className="space-y-6">
      <ConceptShip />
      <ImageCaptures />
      <ItemMedia />
    </div>
  )
}
