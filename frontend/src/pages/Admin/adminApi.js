// Requests for the admin pages. A change (POST, PUT, PATCH, DELETE) always
// sends a JSON body, {} when it has nothing to say: the /api/* guard refuses a
// change without Content-Length (411), and a browser sends none for a DELETE
// with no body. Before plan 57 three admin deletes failed that way.
// A refused request throws with the server's own error when it gave one.
export async function adminRequest(path, { method = 'GET', body } = {}) {
  const init = { method, credentials: 'same-origin' }
  if (method !== 'GET') {
    init.headers = { 'Content-Type': 'application/json' }
    init.body = JSON.stringify(body ?? {})
  }
  const res = await fetch(path, init)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data?.error || `The server answered ${res.status}`)
  return data
}
