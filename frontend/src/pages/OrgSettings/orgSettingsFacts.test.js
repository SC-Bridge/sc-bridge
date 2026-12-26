import { describe, it, expect } from 'vitest'
import { canManage, formErrors, formFrom, isChanged, linkError, nextSyncAt, payloadFrom } from './orgSettingsFacts'

const ORG = { description: 'We fly.', homepage: 'https://example.com', discord: null, twitch: undefined, youtube: '' }

describe('the form', () => {
  it('starts from the org, empty where it has nothing', () => {
    expect(formFrom(ORG)).toEqual({ description: 'We fly.', homepage: 'https://example.com', discord: '', twitch: '', youtube: '' })
  })

  it('sends trimmed values and null for an emptied box', () => {
    expect(payloadFrom({ description: '  Hi  ', homepage: '', discord: ' https://discord.gg/x ', twitch: '', youtube: '' }))
      .toEqual({ description: 'Hi', homepage: null, discord: 'https://discord.gg/x', twitch: null, youtube: null })
  })

  it('knows when nothing has changed, spaces aside', () => {
    expect(isChanged({ ...formFrom(ORG), description: 'We fly. ' }, ORG)).toBe(false)
    expect(isChanged({ ...formFrom(ORG), homepage: '' }, ORG)).toBe(true)
  })
})

describe('links', () => {
  it('takes an empty box or a web address', () => {
    expect(linkError('')).toBeNull()
    expect(linkError('https://discord.gg/x')).toBeNull()
  })

  it('says what is wrong in words', () => {
    expect(linkError('discord.gg/x')).toBe('Start the address with https://')
    expect(linkError('https://')).toBe('This is not a web address.')
    expect(linkError(`https://example.com/${'a'.repeat(200)}`)).toBe('Keep it under 200 characters.')
  })

  it('collects every field that is wrong', () => {
    expect(formErrors({ description: '', homepage: 'x', discord: '', twitch: 'twitch.tv/me', youtube: '' }))
      .toEqual({ homepage: 'Start the address with https://', twitch: 'Start the address with https://' })
  })
})

describe('sync cooldown', () => {
  const now = Date.parse('2026-12-27T10:00:00Z')

  it('waits an hour after the last sync (D1 time is UTC)', () => {
    expect(nextSyncAt('2026-12-27 09:30:00', now)).toEqual(new Date('2026-12-27T10:30:00Z'))
  })

  it('allows a sync after the hour, or with no sync yet', () => {
    expect(nextSyncAt('2026-12-27 08:59:00', now)).toBeNull()
    expect(nextSyncAt(null, now)).toBeNull()
  })
})

describe('who manages', () => {
  it('is the owner and admins', () => {
    expect(canManage('owner')).toBe(true)
    expect(canManage('admin')).toBe(true)
    expect(canManage('member')).toBe(false)
  })
})
