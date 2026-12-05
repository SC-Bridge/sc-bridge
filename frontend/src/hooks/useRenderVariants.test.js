import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useRenderVariants } from './useRenderVariants'

const responses = vi.hoisted(() => ({ status: null }))
const MODEL = { manifest: 'abcdef0123456789', bytesStock: 1000 }

vi.mock('./useAPI', () => ({
  useAPI: (path) =>
    path === '/status'
      ? { data: responses.status, loading: false, error: null }
      : { data: { variants: [{ variant: '', hash: 'h0' }], model: MODEL }, loading: false, error: null },
}))

describe('useRenderVariants', () => {
  beforeEach(() => {
    responses.status = null
  })

  it('returns the model where model3d is on', () => {
    responses.status = { features: { model3d: true } }
    const { result } = renderHook(() => useRenderVariants('vehicle', 'x'))
    expect(result.current.model).toEqual(MODEL)
    expect(result.current.variants).toHaveLength(1)
  })

  it('returns no model where model3d is off', () => {
    responses.status = { features: { model3d: false } }
    const { result } = renderHook(() => useRenderVariants('vehicle', 'x'))
    expect(result.current.model).toBeNull()
  })

  it('returns no model before the status has loaded', () => {
    const { result } = renderHook(() => useRenderVariants('vehicle', 'x'))
    expect(result.current.model).toBeNull()
  })
})
