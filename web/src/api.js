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

// POST that reads an NDJSON stream, calling onEvent for each line as it arrives.
export async function stream(path, body, onEvent) {
  const res = await fetch(`/api${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  if (!res.ok) {
    const d = (await res.json().catch(() => ({}))).detail
    throw new Error(typeof d === 'string' ? d : `Request failed (${res.status})`)
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buf = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buf += value
    const parts = buf.split('\n')
    buf = parts.pop()
    for (const line of parts) if (line.trim()) onEvent(JSON.parse(line))
  }
}
