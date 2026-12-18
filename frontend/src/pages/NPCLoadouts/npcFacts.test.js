import { describe, it, expect } from 'vitest'
import { isHiddenItem, itemName, loadoutItems, loadoutTitle, factionRows, categoryLabel } from './npcFacts'

const ARMS = {
  id: 2, item_name: 'vgl_armor_light_arms_01_01_14', tag: 'Char_Armor_Arms', slot: 'Armor_Arms',
  resolved_name: 'TrueDef-Pro Arms Black/Gold/Silver', manufacturer_name: 'VGL', loot_uuid: 'arms-uuid',
  render: { hash: 'h1', width: 10, height: 10, view: 'worn_male' },
}
const UNDERSUIT = { id: 1, item_name: 'basl_undersuit_01_01_01', tag: 'Char_Armor_Undersuit', slot: 'Armor_Undersuit', resolved_name: 'basl undersuit 01 01 01', loot_uuid: null }
const HELMET = { id: 3, item_name: 'cds_helmet', slot: 'Armor_Helmet', resolved_name: 'Paladin Helmet', manufacturer_name: 'CDS', loot_uuid: 'helm' }
const RIFLE = { id: 4, item_name: 'behr_rifle_01', slot: 'wep_stocked_2', resolved_name: 'P4-AR Rifle', loot_uuid: 'rifle' }
const BODY = { id: 5, item_name: 'm_body_01', tag: 'Char_Body', slot: 'Body', resolved_name: 'Body' }
const PLACEHOLDER = { id: 6, item_name: 'thing_01', slot: 'magazine_attach_3', resolved_name: '<= PLACEHOLDER =>', loot_uuid: 'x' }

describe('items', () => {
  it('hides body parts', () => {
    expect(isHiddenItem(BODY)).toBe(true)
    expect(isHiddenItem(ARMS)).toBe(false)
  })

  it('uses the game name, or a readable one when the data has only the internal name', () => {
    expect(itemName(ARMS)).toBe('TrueDef-Pro Arms Black/Gold/Silver')
    expect(itemName(UNDERSUIT)).toBe('Basl Undersuit')
    expect(itemName(PLACEHOLDER)).toBe('Thing 01')
  })

  it('lists a loadout head to toe, then what it carries, linking items to their pages', () => {
    const items = loadoutItems({ items: [UNDERSUIT, RIFLE, BODY, ARMS, HELMET, PLACEHOLDER] })
    expect(items.map((i) => [i.slot, i.name])).toEqual([
      ['Helmet', 'Paladin Helmet'],
      ['Arms', 'TrueDef-Pro Arms Black/Gold/Silver'],
      ['Undersuit', 'Basl Undersuit'],
      ['Weapon', 'P4-AR Rifle'],
      ['Magazine', 'Thing 01'],
    ])
    expect(items.map((i) => i.to)).toEqual(['/loot/helm/detail', '/loot/arms-uuid/detail', null, '/loot/rifle/detail', null])
    expect(items[1].render).toEqual(ARMS.render)
  })

  it('names the other slot keys the data uses', () => {
    const keys = ['backpack', 'magAttach_2', 'wep_sidearm', 'grenade_attach_1']
    const items = keys.map((slot, i) => ({ id: i, item_name: 'x_' + i, slot, resolved_name: 'Thing ' + i }))
    expect(loadoutItems({ items }).map((i) => i.slot)).toEqual(['Backpack', 'Sidearm', 'Magazine', 'Grenade'])
  })

  it('names a slot it does not know from its key', () => {
    expect(loadoutItems({ items: [{ item_name: 'x_thing', slot: 'magic_pocket', resolved_name: 'Ration' }] })[0].slot).toBe('Magic pocket')
  })
})

describe('factions and categories', () => {
  const FACTIONS = [
    { code: 'advocacy', name: 'Advocacy', loadout_count: 2, item_count: 7 },
    { code: 'asd', name: 'Associated Science and Development', loadout_count: 1, item_count: 1 },
  ]

  it('lists factions with their counts, filtered by name', () => {
    expect(factionRows(FACTIONS)).toEqual([
      { key: 'advocacy', label: 'Advocacy', to: '/npc-loadouts?faction=advocacy', detail: '2 loadouts, 7 items' },
      { key: 'asd', label: 'Associated Science and Development', to: '/npc-loadouts?faction=asd', detail: '1 loadout, 1 item' },
    ])
    expect(factionRows(FACTIONS, 'science').map((r) => r.key)).toEqual(['asd'])
  })

  it('titles a loadout without the data\'s assortment prefix', () => {
    expect(loadoutTitle('SLoadoutAssortment.Headhunter_Guard_Heavy_01')).toBe('Headhunter Guard Heavy #01')
    expect(loadoutTitle('AdvocacyAgent_01')).toBe('Advocacy Agent #01')
  })

  it('names known loadout categories and leaves out unknown', () => {
    expect(categoryLabel('armor')).toBe('Armoured')
    expect(categoryLabel('unknown')).toBe(null)
  })
})
