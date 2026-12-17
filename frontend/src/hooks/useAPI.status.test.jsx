import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { useShip } from './useAPI'

// A page needs to tell "this does not exist" (404) from "the request failed",
// so a failed request keeps its HTTP status beside the message.

afterEach(() => vi.unstubAllGlobals())

function stubFetch(status, body) {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    statusText: 'x',
    json: () => Promise.resolve(body),
  })))
}

describe('useAPI error status', () => {
  it('keeps 404 for a missing ship', async () => {
    stubFetch(404, { error: 'Not found' })
    const { result } = renderHook(() => useShip('no-such-ship-a'))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.error).toBe('Not found')
    expect(result.current.errorStatus).toBe(404)
  })

  it('keeps a server error apart from a missing ship', async () => {
    stubFetch(500, { error: 'Internal Server Error' })
    const { result } = renderHook(() => useShip('no-such-ship-b'))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.errorStatus).toBe(500)
  })

  it('has no status when the request works', async () => {
    stubFetch(200, { slug: 'ok' })
    const { result } = renderHook(() => useShip('ok-ship'))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.errorStatus).toBeNull()
  })
})
