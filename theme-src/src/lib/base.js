// 解析运行时 apiBase：meta 标签优先，多个地址逗号分隔，缺省同源
export function resolveBases() {
  const meta = document.querySelector('meta[name="apiBase"]')
  const raw = (meta && meta.content ? meta.content : '').trim()
  const list = raw
    ? raw.split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean)
    : []
  return list.length ? Array.from(new Set(list)) : [location.origin]
}

export function wsUrl(base, scope) {
  const u = new URL(base)
  u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:'
  u.pathname = '/api/ws'
  u.search = ''
  u.searchParams.set('subscribe', scope)
  // 跨域时浏览器无法带 Authorization Header，退回查询参数
  if (u.host !== location.host) {
    const token = localStorage.getItem('jwt_token')
    if (token) u.searchParams.set('token', token)
  }
  return u.toString()
}
