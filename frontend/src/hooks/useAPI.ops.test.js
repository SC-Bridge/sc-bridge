import { describe, it, expect, vi, afterEach } from 'vitest'
import { joinOpByCode, markOpPaid, setOpStatus } from './useAPI'

// The /api/* guard returns 411 for a mutation without Content-Length, and a
// browser adds none to a body-less PATCH, so op actions always send a body.

afterEach(() => vi.unstubAllGlobals())

function stub() {
  const fetch = vi.fn(() => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ ok: true }) }))
  vi.stubGlobal('fetch', fetch)
  return fetch
}

describe('op actions', () => {
  it('marks a payout paid with a JSON body', async () => {
    const fetch = stub()
    await markOpPaid('nerdz-fleet', 7, 'u2')
    const [url, opts] = fetch.mock.calls[0]
    expect(url).toMatch(/\/orgs\/nerdz-fleet\/ops\/7\/payouts\/u2$/)
    expect(opts).toMatchObject({ method: 'PATCH', body: '{}' })
  })

  it('sends the new status', async () => {
    const fetch = stub()
    await setOpStatus('nerdz-fleet', 7, 'cancelled')
    expect(fetch.mock.calls[0][1]).toMatchObject({ method: 'PATCH', body: '{"status":"cancelled"}' })
  })

  it('joins by code with a body', async () => {
    const fetch = stub()
    await joinOpByCode('HALO7Q')
    const [url, opts] = fetch.mock.calls[0]
    expect(url).toMatch(/\/ops\/join\/HALO7Q$/)
    expect(opts).toMatchObject({ method: 'POST', body: '{}' })
  })
})
