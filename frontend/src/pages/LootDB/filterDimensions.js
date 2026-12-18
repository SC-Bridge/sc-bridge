// The sub-type filters each Item Finder category offers, in sentence case.
// Each dimension defines: URL key, item field to match, display label, and value labels.
// multiValue: true means the field is comma-separated (match ANY token).
// numeric: true means values are auto-derived from data, sorted numerically.

export const FILTER_DIMENSIONS = {
  weapon: [
    {
      key: 'weapon_type',
      field: 'weapon_class',
      label: 'Type',
      values: {
        'Assault Rifle': 'Assault rifle', SMG: 'SMG', LMG: 'LMG', Sniper: 'Sniper',
        Shotgun: 'Shotgun', Pistol: 'Pistol', Launcher: 'Launcher', 'Multi-Tool': 'Multi-Tool',
      },
    },
    {
      key: 'fire_mode',
      field: 'weapon_fire_modes',
      label: 'Fire mode',
      multiValue: true,
      values: { Single: 'Single', Rapid: 'Full auto', Burst: 'Burst', Beam: 'Beam', Charge: 'Charge' },
    },
  ],
  armour: [
    {
      key: 'piece',
      field: 'type',
      label: 'Piece',
      values: {
        Char_Armor_Helmet: 'Helmets', Char_Armor_Torso: 'Core', Char_Armor_Arms: 'Arms',
        Char_Armor_Legs: 'Legs', Char_Armor_Backpack: 'Backpacks', Char_Armor_Undersuit: 'Undersuits',
      },
    },
    {
      key: 'weight',
      field: 'armour_weight',
      label: 'Weight',
      values: { Light: 'Light', Medium: 'Medium', Heavy: 'Heavy' },
    },
  ],
  ship_component: [
    {
      key: 'comp_type',
      field: 'type',
      label: 'Type',
      values: {
        PowerPlant: 'Power plants', Cooler: 'Coolers', Shield: 'Shields',
        QuantumDrive: 'Quantum drives', Radar: 'Radars', MiningModifier: 'Mining modules',
        TractorBeam: 'Tractor beams',
      },
    },
    { key: 'size', field: 'comp_size', label: 'Size', numeric: true },
    {
      key: 'grade',
      field: 'comp_grade',
      label: 'Grade',
      values: { A: 'A', B: 'B', C: 'C', D: 'D' },
    },
    {
      key: 'comp_class',
      field: 'component_class',
      label: 'Class',
      values: { Military: 'Military', Stealth: 'Stealth', Industrial: 'Industrial', Civilian: 'Civilian', Competition: 'Competition' },
    },
  ],
  ship_weapon: [
    { key: 'size', field: 'comp_size', label: 'Size', numeric: true },
    {
      key: 'damage_type',
      field: 'damage_type',
      label: 'Damage type',
      values: { Physical: 'Physical', Energy: 'Energy', Distortion: 'Distortion' },
    },
  ],
  missile: [
    {
      key: 'tracking',
      field: 'tracking_signal',
      label: 'Tracking',
      values: { Infrared: 'Infrared', Electromagnetic: 'Electromagnetic', CrossSection: 'Cross-section' },
    },
  ],
  attachment: [
    {
      key: 'attach_type',
      field: 'sub_type',
      label: 'Type',
      values: { IronSight: 'Sights', Barrel: 'Barrels', BottomAttachment: 'Underbarrels', Utility: 'Utility', Magazine: 'Magazines' },
    },
  ],
  clothing: [
    {
      key: 'slot',
      field: 'type',
      label: 'Slot',
      values: {
        Char_Clothing_Hat: 'Hats', Char_Clothing_Torso_0: 'Shirts', Char_Clothing_Torso_1: 'Jackets',
        Char_Clothing_Legs: 'Pants', Char_Clothing_Feet: 'Boots', Char_Clothing_Hands: 'Gloves',
        Char_Accessory_Eyes: 'Eyewear',
      },
    },
  ],
}
