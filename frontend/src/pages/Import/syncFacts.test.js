import { describe, it, expect, vi } from 'vitest'
import { syncDate, lastSyncLine, syncedSummary, fileSize, hangarXplorPreview, chfFileName } from './syncFacts'

describe('syncDate', () => {
  it('reads a SQLite time as UTC and writes the day and time', () => {
    const out = syncDate('2026-12-20 10:00:00')
    expect(out).toMatch(/Dec 2026, \d{1,2}:\d{2} (am|pm)$/)
  })

  it('gives null for no time, and logs an unreadable one', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(syncDate(null)).toBeNull()
    expect(syncDate('not a date')).toBeNull()
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })
})

describe('lastSyncLine', () => {
  const now = Date.parse('2026-12-26T10:00:00Z')

  it('says when and how long ago', () => {
    expect(lastSyncLine('2026-12-20 10:00:00', now).age).toBe('6 days ago')
    expect(lastSyncLine('2026-12-26 08:00:00', now).age).toBe('today')
  })

  it('is null when there has been no sync', () => {
    expect(lastSyncLine(null, now)).toBeNull()
  })
})

describe('syncedSummary', () => {
  it('joins the counts in words and leaves out zeros', () => {
    expect(syncedSummary({ fleet_count: 32, buyback_count: 7, has_profile: true })).toBe('32 ships, 7 buy-back pledges and your RSI profile')
    expect(syncedSummary({ fleet_count: 1, buyback_count: 0, has_profile: false })).toBe('1 ship')
    expect(syncedSummary({ fleet_count: 0, buyback_count: 1, has_profile: true })).toBe('1 buy-back pledge and your RSI profile')
    expect(syncedSummary({ fleet_count: 0, buyback_count: 0, has_profile: false })).toBe('')
    expect(syncedSummary(null)).toBe('')
  })
})

describe('fileSize', () => {
  it('writes KB and MB, and null for nothing', () => {
    expect(fileSize(4300)).toBe('4.2 KB')
    expect(fileSize(3 * 1024 * 1024)).toBe('3.0 MB')
    expect(fileSize(0)).toBeNull()
    expect(fileSize(undefined)).toBeNull()
    expect(fileSize(NaN)).toBeNull()
  })
})

describe('hangarXplorPreview', () => {
  it('counts ships, lifetime insurance and warbond', () => {
    const data = [
      { name: 'Arrow', lti: true, warbond: false },
      { ship_code: 'AEGS_Gladius', lti: false, warbond: true },
      { pledge_id: 9, lti: true, warbond: true },
    ]
    expect(hangarXplorPreview(data)).toEqual({ total: 3, lti: 2, nonLti: 1, warbond: 2 })
  })

  it('refuses a file that is not an export', () => {
    expect(() => hangarXplorPreview({ ships: [] })).toThrow(/not a HangarXplor export/)
    expect(() => hangarXplorPreview([{ foo: 1 }])).toThrow(/No ships/)
  })
})

describe('chfFileName', () => {
  it('keeps letters, digits, _ and -', () => {
    expect(chfFileName('Captain Vance!')).toBe('Captain_Vance_.chf')
    expect(chfFileName('')).toBe('character.chf')
  })
})
