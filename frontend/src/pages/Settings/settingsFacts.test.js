import { describe, it, expect, vi } from 'vitest'
import { FONT_CHOICES, stealthExample, timeIn, zoneGroups, zoneName, providerName } from './settingsFacts'

describe('settings rules', () => {
  it('gives every font a sample line in that font', () => {
    expect(FONT_CHOICES.map((f) => f.value)).toEqual(['default', 'lexend', 'atkinson', 'opendyslexic'])
    expect(FONT_CHOICES[1].previewStyle.fontFamily).toBe('"Lexend"')
  })

  it('says what stealth mode shows', () => {
    expect(stealthExample(10)).toBe('A $1,000 ship shows as $100.')
    expect(stealthExample(90)).toBe('A $1,000 ship shows as $900.')
  })

  it('groups zones by region, places A to Z, with Other last', () => {
    const groups = zoneGroups(['Pacific/Auckland', 'UTC', 'America/Argentina/Buenos_Aires', 'Pacific/Apia', 'America/New_York'])
    expect(groups.map((g) => g.label)).toEqual(['America', 'Pacific', 'Other'])
    expect(groups[0].options).toEqual([
      { value: 'America/Argentina/Buenos_Aires', label: 'Argentina, Buenos Aires' },
      { value: 'America/New_York', label: 'New York' },
    ])
    expect(groups[1].options.map((o) => o.label)).toEqual(['Apia', 'Auckland'])
    expect(groups[2].options).toEqual([{ value: 'UTC', label: 'UTC' }])
  })

  it('keeps the saved zone even when the browser list lacks it', () => {
    const groups = zoneGroups(['Pacific/Auckland'], 'Etc/GMT+5')
    expect(groups.find((g) => g.label === 'Etc').options).toEqual([{ value: 'Etc/GMT+5', label: 'GMT+5' }])
  })

  it('tells the time in a zone in words', () => {
    const now = new Date('2026-12-26T23:37:00Z')
    expect(timeIn('Pacific/Auckland', now)).toBe('27 Dec 2026, 12:37 pm')
    expect(timeIn('UTC', now)).toBe('26 Dec 2026, 11:37 pm')
  })

  it('returns no time for a zone Intl does not know, and logs it', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(timeIn('Mars/Olympus')).toBeNull()
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('names zones and providers', () => {
    expect(zoneName('Pacific/Auckland')).toBe('Auckland (Pacific)')
    expect(zoneName('UTC')).toBe('UTC')
    expect(providerName('openai')).toBe('ChatGPT')
  })
})
