import { useAPI } from './useAPI'

// Every published render variant of one item, from GET /api/renders/:kind/:itemKey, and its 3D
// model ({ manifest, bytesStock }) where the `model3d` feature is on; otherwise model is null.
export function useRenderVariants(kind, itemKey) {
  const skip = !kind || !itemKey
  const path = `/renders/${encodeURIComponent(kind || '')}/${encodeURIComponent(itemKey || '')}`
  const { data, loading, error } = useAPI(path, { skip })
  const { data: status } = useAPI('/status', { skip })
  const model = status?.features?.model3d ? (data?.model ?? null) : null
  return { variants: data?.variants ?? [], model, loading, error }
}
