// What a save or a request said: read out as a status, or as an alert when it
// failed. result is { kind: 'ok' | 'error', text } or null.
export function Message({ result }) {
  if (!result) return null
  return (
    <p role={result.kind === 'error' ? 'alert' : 'status'} className="max-w-prose text-base text-ink">
      {result.text}
    </p>
  )
}

export const ok = (text) => ({ kind: 'ok', text })
export const failed = (err, fallback) => ({ kind: 'error', text: err?.message || fallback })
