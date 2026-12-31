import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

// The rule: cards in a list line their numbers up. Every card in a list of
// tiles or rows shows the same key numbers in the same order, in fixed places,
// and a number a card lacks keeps its slot and reads "None"
// (lineUpNumbers in showroomNumbers.js; Tile and ListRow fix the places). So a
// page that renders Tile or ListRow must line its list up, or be named here
// with the reason it need not.

const root = process.cwd()
const SOURCE = /\.(jsx?|tsx?)$/
const SKIP = /\.test\.|^src\/test\/|^src\/ui\//

const EXEMPT = {
  'src/pages/Careers/index.jsx': 'ship tiles carry no numbers',
  'src/pages/Dashboard/index.jsx': 'fleet tiles carry no numbers',
  'src/pages/Missions/MissionDetail.jsx': 'its blueprint reward tiles have none; the numbers it builds are for its DetailLayout',
  'src/pages/PaintBrowser.jsx': 'paint tiles and rows carry no numbers',
  'src/pages/PaintDetail.jsx': 'ship rows carry no numbers',
  'src/pages/ShipDetail/PaintsTab.jsx': 'paint tiles and rows carry no numbers',
  'src/pages/LootDB/ItemEntry.jsx': 'one item; its list (LootDB/index.jsx) lines the numbers up and passes them in',
  'src/pages/Crafting/BlueprintEntry.jsx': 'one blueprint; its list (Crafting/Blueprints.jsx) lines the numbers up and passes them in',
}

function sourceFiles(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full))
    else if (SOURCE.test(name)) out.push(relative(root, full).replace(/\\/g, '/'))
  }
  return out
}

const read = (p) => readFileSync(resolve(root, p), 'utf8')
const files = sourceFiles(resolve(root, 'src')).filter((f) => !SKIP.test(f))
const rendersCards = (src) => /from '(\.\.\/)+ui\/(Tile|ListRow)'/.test(src)

describe('lists of tiles and rows line their numbers up', () => {
  it('finds the pages that render tiles or rows', () => {
    const users = files.filter((f) => rendersCards(read(f)))
    expect(users).toContain('src/pages/POI/index.jsx')
    expect(users).toContain('src/pages/ShipDB.jsx')
  })

  it('every page that renders tiles or rows calls lineUpNumbers, or is named with its reason', () => {
    const missing = files.filter((f) => !EXEMPT[f] && rendersCards(read(f)) && !/lineUpNumbers\(/.test(read(f)))
    expect(missing).toEqual([])
  })

  it('every named page still exists and still renders tiles or rows', () => {
    for (const f of Object.keys(EXEMPT)) expect(rendersCards(read(f))).toBe(true)
  })

  it('a page named for carrying no numbers gives its tiles and rows none', () => {
    const quiet = Object.keys(EXEMPT).filter((f) => EXEMPT[f].includes('carry no numbers'))
    expect(quiet.filter((f) => /\bnumbers[=:]/.test(read(f)))).toEqual([])
  })
})
