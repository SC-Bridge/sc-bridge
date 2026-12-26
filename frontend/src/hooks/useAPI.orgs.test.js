import { describe, it, expect, vi, afterEach } from 'vitest'
import { deleteOrg } from './useAPI'

// The /api/* guard returns 411 for a mutation without Content-Length, and a
// browser adds Content-Length to a DELETE only when it has a body.

afterEach(() => vi.unstubAllGlobals())

describe('deleteOrg', () => {
  it('sends a JSON body so the browser sends Content-Length', async () => {
    const fetch = vi.fn(() => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ ok: true }) }))
    vi.stubGlobal('fetch', fetch)
    await deleteOrg('nerdz-fleet')
    const [url, opts] = fetch.mock.calls[0]
    expect(url).toMatch(/\/orgs\/nerdz-fleet$/)
    expect(opts.method).toBe('DELETE')
    expect(opts.body).toBe('{}')
  })
})
