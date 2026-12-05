export async function api(path, options) {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('agent_token') || ''}` },
    ...options,
  })
  const data = await res.json().catch(() => ({}))
  if (res.status === 401) {
    localStorage.removeItem('agent_token')
    window.dispatchEvent(new Event('agent-logout'))
  }
  if (!res.ok) {
    const d = data.detail
    throw new Error(typeof d === 'string' ? d : `Request failed (${res.status})`)
  }
  return data
}

export function sessionId(reset = false) {
  let id = localStorage.getItem('session_id')
  if (!id || reset) {
    id = crypto.randomUUID()
    localStorage.setItem('session_id', id)
  }
  return id
}
