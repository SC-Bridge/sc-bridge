import KeyNumbers from '../../ui/KeyNumbers'
import Button from '../../ui/Button'
import Dialog from '../../ui/Dialog'

// A signed-in player's collection at a glance, and the shopping list for
// their wishlist: where to go for the items on it (UX overhaul plan 21).
// shoppingList: buildShoppingList's { source: { label, locations } }.
export default function YourCollection({ collected, total, wishlisted, shoppingList }) {
  const groups = Object.entries(shoppingList || {})
  return (
    <section aria-label="Your collection" className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-line bg-surface-card p-4">
      <KeyNumbers
        items={[
          { label: 'Collected', value: collected.toLocaleString('en-US'), unit: `of ${total.toLocaleString('en-US')}` },
          { label: 'On your wishlist', value: wishlisted.toLocaleString('en-US') },
        ]}
      />
      {groups.length > 0 && (
        <Dialog title="Shopping list" description="Where to find the items on your wishlist." wide sheetOnPhone trigger={<Button variant="secondary">Shopping list</Button>}>
          <div className="space-y-6">
            {groups.map(([key, { label, locations }]) => {
              const places = Object.entries(locations).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
              return (
                <section key={key} aria-labelledby={`shopping-${key}`} className="space-y-2">
                  <h3 id={`shopping-${key}`} className="font-wide text-lg font-semibold text-ink">{label}</h3>
                  <ul className="grid gap-x-6 sm:grid-cols-2">
                    {places.map(([place, items]) => {
                      const count = new Set(items).size
                      return (
                        <li key={place} className="flex items-baseline justify-between gap-3 border-t border-line py-2 text-base">
                          <span className="min-w-0 break-words text-ink">{place}</span>
                          <span className="shrink-0 text-sm text-ink-muted">{count === 1 ? '1 item' : `${count} items`}</span>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              )
            })}
          </div>
        </Dialog>
      )}
    </section>
  )
}
