// Tiles and rows show at most four key numbers; more is a page bug, so the
// extra ones are dropped and logged.
export const MAX_KEY_NUMBERS = 4

// Cards in one list line their numbers up: every card shows the same key
// numbers in the same order, and a number a card lacks keeps its slot and
// reads "None". Call this on a list of tiles or rows ({ numbers, ... }) just
// before rendering it (ui/rebuiltFiles.test.js checks that pages do).
// alike: label groups that stand for one another and share a slot (a ship's
// "Pledge" or "In game" price); the slot's first label names an empty one.
// groupOf: for a list that mixes kinds (weapons and armour), each kind is
// lined up on its own. A group that would need more than max slots (four, as
// tiles and rows show; rows of facts may allow more) is left as it is and
// logged.
export function lineUpNumbers(items, { alike = [], groupOf = () => '', where = 'List', max = MAX_KEY_NUMBERS } = {}) {
  const slotOf = new Map(alike.flatMap((labels) => labels.map((l) => [l, labels[0]])))
  const slot = (label) => slotOf.get(label) ?? label
  const groups = new Map()
  for (const item of items) {
    const g = groupOf(item)
    if (!groups.has(g)) groups.set(g, [])
    groups.get(g).push(item)
  }
  const slotsFor = new Map()
  for (const [g, members] of groups) {
    const order = []
    for (const { numbers = [] } of members) {
      let after = -1
      for (const { label } of numbers) {
        const s = slot(label)
        let at = order.indexOf(s)
        if (at === -1) {
          order.splice(after + 1, 0, s)
          at = after + 1
        }
        after = at
      }
    }
    if (order.length > max) {
      console.warn(`${where}: lining up needs ${order.length} number slots (${order.join(', ')}), left as given`)
      continue
    }
    slotsFor.set(g, order)
  }
  return items.map((item) => {
    const order = slotsFor.get(groupOf(item))
    if (!order) return item
    const numbers = item.numbers || []
    return { ...item, numbers: order.map((s) => numbers.find((x) => slot(x.label) === s) ?? { label: s, value: 'None' }) }
  })
}

export function firstKeyNumbers(numbers = [], where) {
  if (numbers.length > MAX_KEY_NUMBERS) {
    console.warn(`${where}: ${numbers.length} key numbers given, showing the first ${MAX_KEY_NUMBERS}`)
  }
  return numbers.slice(0, MAX_KEY_NUMBERS)
}
