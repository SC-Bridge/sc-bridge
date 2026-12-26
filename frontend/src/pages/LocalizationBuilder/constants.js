// ── Category definitions ────────────────────────────────────────────

export const LABEL_CATEGORIES = [
  { key: 'labelsVehicleComponents', dbKey: 'vehicle_components', label: 'Ship components', noun: 'ship components', desc: 'Power plants, coolers, shields, quantum drives, turrets' },
  { key: 'labelsFpsWeapons', dbKey: 'fps_weapons', label: 'FPS weapons', noun: 'FPS weapons', desc: 'Rifles, pistols, SMGs, shotguns, sniper rifles' },
  { key: 'labelsFpsArmour', dbKey: 'fps_armour', label: 'FPS armour', noun: 'FPS armour', desc: 'Torso, legs, arms, undersuits, backpacks' },
  { key: 'labelsFpsHelmets', dbKey: 'fps_helmets', label: 'Helmets', noun: 'helmets', desc: 'All helmet types' },
  { key: 'labelsFpsAttachments', dbKey: 'fps_attachments', label: 'Weapon attachments', noun: 'weapon attachments', desc: 'Sights, barrels, underbarrel' },
  { key: 'labelsFpsUtilities', dbKey: 'fps_utilities', label: 'Utilities', noun: 'utilities', desc: 'Gadgets, medical, multitool' },
  { key: 'labelsConsumables', dbKey: 'consumables', label: 'Consumables', noun: 'consumables', desc: 'Food, drinks, medical supplies' },
  { key: 'labelsShipMissiles', dbKey: 'ship_missiles', label: 'Ship missiles', noun: 'ship missiles', desc: 'Missiles and torpedoes' },
]

// Only fields with meaningful, varied data per category
export const CATEGORY_FIELDS = {
  vehicle_components: ['manufacturer', 'size', 'grade', 'subType', 'componentClass'],
  fps_weapons: ['manufacturer', 'size', 'subType'],
  fps_armour: ['manufacturer', 'subType'],
  fps_helmets: ['manufacturer', 'grade', 'subType'],
  fps_attachments: ['manufacturer', 'subType'],
  fps_utilities: ['manufacturer', 'subType'],
  consumables: ['manufacturer', 'subType'],
  ship_missiles: ['seeker', 'manufacturer', 'size', 'subType'],
}

export const FIELD_LABELS = {
  manufacturer: 'Manufacturer',
  size: 'Size',
  grade: 'Grade',
  subType: 'Type',
  seeker: 'Seeker',
  componentClass: 'Class',
}

export const EXAMPLE_DATA = {
  vehicle_components: { name: 'FullStop', manufacturer: 'GODI', size: 2, grade: 'C', subType: 'Cooler', componentClass: 'Military' },
  fps_weapons: { name: 'Demeco LMG', manufacturer: 'KRIG', size: 2, grade: null, subType: 'LMG' },
  fps_armour: { name: 'Morozov Core', manufacturer: 'AEGS', size: null, grade: null, subType: 'Torso' },
  fps_helmets: { name: 'Calva Helmet', manufacturer: 'AEGS', size: null, grade: 'A', subType: 'Heavy' },
  fps_attachments: { name: '4x Scope', manufacturer: 'KBAR', size: null, grade: null, subType: 'Sight' },
  fps_utilities: { name: 'ParaMed', manufacturer: 'CRUS', size: null, grade: null, subType: 'Medical' },
  consumables: { name: "Big Benny's", manufacturer: null, size: null, grade: null, subType: 'Food' },
  ship_missiles: { name: 'Dominator II', manufacturer: 'THRT', size: 3, grade: null, subType: null, seeker: 'EM' },
}

// Key categories for per-category pack assignment (mirror of KEY_CATEGORIES
// in src/lib/localization.ts).
export const KEY_CATEGORIES = [
  { id: 'ship_names', label: 'Ship names' },
  { id: 'items', label: 'Items and gear' },
  { id: 'commodities', label: 'Commodities' },
  { id: 'journal', label: 'Journal and guides' },
  { id: 'ui', label: 'UI' },
  { id: 'other', label: 'Other' },
]

export function buildPreviewLabel(dbKey, fields, format) {
  const data = EXAMPLE_DATA[dbKey]
  if (!data) return '\u2014'
  const parts = []
  for (const field of fields) {
    if (field === 'manufacturer' && data.manufacturer) parts.push(data.manufacturer)
    if (field === 'size' && data.size != null) parts.push(`S${data.size}`)
    if (field === 'grade' && data.grade) parts.push(`Gr.${data.grade}`)
    if (field === 'subType' && data.subType) parts.push(data.subType)
    if (field === 'seeker' && data.seeker) parts.push(data.seeker)
    if (field === 'componentClass' && data.componentClass) parts.push(data.componentClass)
  }
  const tag = parts.join(' | ')
  if (!tag) return data.name
  return format === 'prefix' ? `[${tag}] ${data.name}` : `${data.name} [${tag}]`
}

// String changes built from SC Bridge's own data, each switched on by one
// config key.
export const ENHANCEMENTS = [
  {
    configKey: 'enhanceContrabandWarnings',
    label: 'Contraband warnings',
    desc: 'Puts [!] in front of illegal drugs and counterfeit goods, so contraband stands out in cargo and shop screens.',
    example: 'WiDoW becomes [!] WiDoW',
    count: '20 commodities',
  },
  {
    configKey: 'enhanceMaterialNames',
    label: 'Shorter material names',
    desc: 'Shortens long mining material names in cargo, inventory and scanning screens.',
    example: 'Hephaestanite Raw becomes Heph Raw',
    count: '15+ materials',
  },
  {
    configKey: 'enhanceBlueprintPools',
    label: 'Blueprint pools',
    desc: 'Marks contracts that award blueprints with [BP] and their reputation in the title, and lists the blueprints each one can drop in its description, pool by pool.',
    example: 'Your Best Shot [10 Rep] [BP], Potential Blueprints: R97 Shotgun, Monde Arms',
    count: '320+ contracts',
  },
  {
    configKey: 'enhanceContractRep',
    label: 'Contract reputation',
    desc: 'Shows the reputation a contract awards: [N Rep] in the title and a Reputation Awarded line in the description. A range is shown when it changes with difficulty.',
    example: 'Need Resource for Research [100 Rep]',
    count: '400+ contracts',
  },
]
