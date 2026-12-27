// Requests the Account page makes to /api/account. Each throws an Error with
// the server's message (or the fallback) when the request fails.
async function call(url, { method = 'GET', body, form, fallback = 'That didn’t work. Try again.' } = {}) {
  const opts = { method, credentials: 'include' }
  if (form) opts.body = form
  else if (body !== undefined) {
    opts.headers = { 'Content-Type': 'application/json' }
    opts.body = JSON.stringify(body)
  }
  const resp = await fetch(url, opts)
  const data = await resp.json().catch(() => ({}))
  if (!resp.ok) throw new Error(data.error || data.message || fallback)
  return data
}

export const getProviders = () => call('/api/account/providers', { fallback: 'Your sign-in methods didn’t load.' })
export const getRsiProfile = () => call('/api/account/rsi-profile', { fallback: 'Your RSI profile didn’t load.' })
export const getAvatarInfo = () => call('/api/account/avatar-info', { fallback: 'Your picture didn’t load.' })

export const syncRsiProfile = (handle) => call('/api/account/rsi-sync', { method: 'POST', body: { handle }, fallback: 'The RSI sync failed.' })
export const makeVerifyKey = (handle) => call('/api/account/rsi-verify/generate', { method: 'POST', body: { handle }, fallback: 'The key wasn’t made.' })
// An empty body: the /api/* guard refuses a POST without Content-Length.
export const checkVerifyKey = () => call('/api/account/rsi-verify/check', { method: 'POST', body: {}, fallback: 'The check failed.' })

export const setAvatarSource = (source) => call('/api/account/avatar', { method: 'PATCH', body: { source }, fallback: 'The picture wasn’t changed.' })
export const removeAvatar = () => call('/api/account/avatar', { method: 'DELETE', body: {}, fallback: 'The picture wasn’t removed.' })
export const setGravatarOptOut = (optOut) => call('/api/account/gravatar-opt-out', { method: 'PATCH', body: { optOut }, fallback: 'That setting wasn’t saved.' })

export const unlinkProvider = (providerId) => call('/api/account/unlink-provider', { method: 'POST', body: { providerId }, fallback: 'That sign-in method wasn’t unlinked.' })
export const emailExport = () => call('/api/account/export-email', { method: 'POST', body: {}, fallback: 'The email wasn’t sent.' })
export const setPassword = (newPassword) => call('/api/account/set-password', { method: 'POST', body: { newPassword }, fallback: 'Your password wasn’t set.' })

// Better Auth's client answers { data, error } instead of throwing, so a
// refused change (a wrong password) looked like success on the old page.
// This throws the error's message (or the fallback) and returns the data.
export async function authCall(promise, fallback) {
  const result = await promise
  if (result?.error) throw new Error(result.error.message || fallback)
  return result?.data
}
export const deleteAccount = () => call('/api/account', { method: 'DELETE', body: { confirmation: 'DELETE' }, fallback: 'Your account wasn’t deleted.' })

// Shrink a picture to at most 512 px on its long side, as WebP.
function resizeAvatar(file) {
  return new Promise((resolve, reject) => {
    const MAX = 512
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const scale = Math.min(1, MAX / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('That picture couldn’t be read.'))), 'image/webp', 0.85)
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That picture couldn’t be read.')) }
    img.src = url
  })
}

export async function uploadAvatar(file) {
  const blob = await resizeAvatar(file)
  const form = new FormData()
  form.append('avatar', blob, 'avatar.webp')
  return call('/api/account/avatar/upload', { method: 'POST', form, fallback: 'The picture wasn’t uploaded.' })
}

// Download every piece of the player's data as a JSON file.
export async function downloadExport() {
  const resp = await fetch('/api/account/export', { credentials: 'include' })
  if (!resp.ok) throw new Error('Your data wasn’t exported. Try again.')
  const blob = await resp.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = resp.headers.get('Content-Disposition')?.split('filename=')[1]?.replace(/"/g, '') || 'scbridge-data-export.json'
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
