import { describe, it, expect, vi } from 'vitest'
import { lineUpNumbers } from './showroomNumbers'

const ship = (key, numbers) => ({ key, numbers })

describe('lineUpNumbers', () => {
  it('gives every item the same slots in the same order, a missing one reading None', () => {
    const out = lineUpNumbers([
      ship('carrack', [{ label: 'Size', value: 'Large' }, { label: 'Cargo', value: '456', unit: 'SCU' }, { label: 'Pledge', value: '$600' }]),
      ship('gladius', [{ label: 'Size', value: 'Small' }, { label: 'Pledge', value: '$90' }]),
    ])
    expect(out[0].numbers.map((x) => x.label)).toEqual(['Size', 'Cargo', 'Pledge'])
    expect(out[1].numbers).toEqual([
      { label: 'Size', value: 'Small' },
      { label: 'Cargo', value: 'None' },
      { label: 'Pledge', value: '$90' },
    ])
  })

  it('keeps everything else on each item', () => {
    const [one] = lineUpNumbers([{ key: 'a', name: 'A', to: '/a', numbers: [{ label: 'Items', value: '9' }] }])
    expect(one).toMatchObject({ key: 'a', name: 'A', to: '/a' })
  })

  it('puts labels that stand for one another in one slot', () => {
    const out = lineUpNumbers(
      [
        ship('a', [{ label: 'Size', value: 'Small' }, { label: 'Pledge', value: '$90' }]),
        ship('b', [{ label: 'Size', value: 'Large' }, { label: 'In game', value: '1,250,000', unit: 'aUEC' }]),
        ship('c', [{ label: 'Size', value: 'Medium' }]),
      ],
      { alike: [['Pledge', 'In game']] },
    )
    expect(out.map((s) => s.numbers.length)).toEqual([2, 2, 2])
    expect(out[1].numbers[1]).toEqual({ label: 'In game', value: '1,250,000', unit: 'aUEC' })
    expect(out[2].numbers[1]).toEqual({ label: 'Pledge', value: 'None' })
  })

  it('lines items up within their own group when the list mixes kinds', () => {
    const out = lineUpNumbers(
      [
        { key: 'w1', kind: 'weapon', numbers: [{ label: 'DPS', value: '100' }, { label: 'Range', value: '50' }] },
        { key: 'w2', kind: 'weapon', numbers: [{ label: 'Range', value: '80' }] },
        { key: 'a1', kind: 'armour', numbers: [{ label: 'Physical', value: '20%' }] },
      ],
      { groupOf: (i) => i.kind },
    )
    expect(out[1].numbers).toEqual([{ label: 'DPS', value: 'None' }, { label: 'Range', value: '80' }])
    expect(out[2].numbers).toEqual([{ label: 'Physical', value: '20%' }])
  })

  it('keeps the order the items give, a label first seen later going after the ones before it', () => {
    const out = lineUpNumbers([
      ship('a', [{ label: 'Size', value: '1' }, { label: 'Pledge', value: '$1' }]),
      ship('b', [{ label: 'Size', value: '2' }, { label: 'Crew', value: '3' }, { label: 'Pledge', value: '$2' }]),
    ])
    expect(out[0].numbers.map((x) => x.label)).toEqual(['Size', 'Crew', 'Pledge'])
  })

  it('leaves items with no numbers alone when none in the group have any', () => {
    expect(lineUpNumbers([{ key: 'g', numbers: [] }])[0].numbers).toEqual([])
  })

  it('takes a larger slot limit for rows of facts that show more than four', () => {
    const five = ['A', 'B', 'C', 'D', 'E']
    const out = lineUpNumbers([ship('x', five.map((label) => ({ label, value: '1' }))), ship('y', [])], { max: 6 })
    expect(out[1].numbers.map((x) => x.value)).toEqual(['None', 'None', 'None', 'None', 'None'])
  })

  it('logs and leaves a group as it is when lining it up would need more than four slots', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const many = ['A', 'B', 'C', 'D', 'E'].map((label, i) => ship(String(i), [{ label, value: '1' }]))
    const out = lineUpNumbers(many, { where: 'Test' })
    expect(out.map((s) => s.numbers.length)).toEqual([1, 1, 1, 1, 1])
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })
})
