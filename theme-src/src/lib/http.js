const JWT_KEY = 'jwt_token'
const TS_KEY = 'cfsm_turnstile_verified'

export function getToken() {
  return localStorage.getItem(JWT_KEY) || ''
}

let turnstileToken = ''

export function setTurnstileToken(t) {
  turnstileToken = t || ''
  if (turnstileToken) localStorage.removeItem(TS_KEY)
}

export function authHeaders(extra = {}) {
  const h = { ...extra }
  const token = getToken()
  if (token) h.Authorization = 'Bearer ' + token
  const verified = localStorage.getItem(TS_KEY)
  if (verified) h['X-Turnstile-Verified'] = verified
  else if (turnstileToken) h['X-Turnstile-Token'] = turnstileToken
  return h
}

export function gotoAdmin() {
  // 主题不实现登录页，统一交给内置后台
  if (!location.hash.startsWith('#/admin')) location.href = '/admin#/admin'
}

async function parse(res) {
  const text = await res.text()
  let body = null
  try { body = text ? JSON.parse(text) : null } catch { body = text }
  return body
}

export async function getJSON(base, path) {
  const res = await fetch(base + path, { headers: authHeaders(), cache: 'no-store' })
  if (res.status === 401) {
    localStorage.removeItem(JWT_KEY)
    gotoAdmin()
    throw new Error('unauthorized')
  }
  if (res.status === 403) {
    localStorage.removeItem(TS_KEY)
    throw new Error('turnstileRequired')
  }
  const body = await parse(res)
  if (!res.ok) {
    const msg = (body && (body.error || body.message)) || 'HTTP ' + res.status
    const err = new Error(msg)
    err.status = res.status
    throw err
  }
  return body
}

export async function postJSON(base, path, payload) {
  const res = await fetch(base + path, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload)
  })
  if (res.status === 401) {
    localStorage.removeItem(JWT_KEY)
    gotoAdmin()
    throw new Error('unauthorized')
  }
  const body = await parse(res)
  if (!res.ok) throw new Error((body && (body.error || body.message)) || 'HTTP ' + res.status)
  return body
}

// 缓存 Turnstile 验证凭证，避免反复人机验证
export function rememberTurnstile(cfg) {
  if (cfg && cfg.turnstile_verified) localStorage.setItem(TS_KEY, cfg.turnstile_verified)
}
