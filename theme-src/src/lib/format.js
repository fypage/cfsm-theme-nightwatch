const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']

export function bytes(n, digits = 1) {
  const v = Number(n)
  if (!isFinite(v) || v <= 0) return '0 B'
  const i = Math.min(UNITS.length - 1, Math.floor(Math.log(v) / Math.log(1024)))
  const val = v / Math.pow(1024, i)
  return (i === 0 ? val.toFixed(0) : val.toFixed(digits)) + ' ' + UNITS[i]
}

export function speed(n) {
  const v = Number(n)
  if (!isFinite(v) || v <= 0) return '0 B/s'
  return bytes(v, 1) + '/s'
}

export function mb(n) {
  const v = Number(n)
  if (!isFinite(v) || v <= 0) return '0 MB'
  return v >= 1024 ? (v / 1024).toFixed(1) + ' GB' : v.toFixed(0) + ' MB'
}

export function pct(used, total) {
  const u = Number(used), t = Number(total)
  if (!isFinite(u) || !isFinite(t) || t <= 0) return 0
  return Math.max(0, Math.min(100, (u / t) * 100))
}

export function uptime(bootTime) {
  const b = Number(bootTime)
  if (!isFinite(b) || b <= 0) return '—'
  const diff = Date.now() - (b > 1e12 ? b : b * 1000)
  if (diff <= 0) return '—'
  const d = Math.floor(diff / 86400000)
  const h = Math.floor((diff % 86400000) / 3600000)
  const m = Math.floor((diff % 3600000) / 60000)
  if (d > 0) return `${d}天 ${h}小时`
  if (h > 0) return `${h}小时 ${m}分`
  return `${m}分`
}

export function relTime(ts) {
  const t = Number(ts)
  if (!isFinite(t) || t <= 0) return '从未'
  const diff = Date.now() - t
  if (diff < 0) return '刚刚'
  const s = Math.floor(diff / 1000)
  if (s < 60) return s + ' 秒前'
  const m = Math.floor(s / 60)
  if (m < 60) return m + ' 分钟前'
  const h = Math.floor(m / 60)
  if (h < 24) return h + ' 小时前'
  return Math.floor(h / 24) + ' 天前'
}

export function minutes(m) {
  if (!m) return '未设置'
  return m + ' 分钟'
}

// 三态：false/undefined = 未配置（不显示）；null = 超时；0 是有效值
export function pingState(v) {
  if (v === false || v === undefined || v === '') return 'absent'
  if (v === null) return 'timeout'
  const n = Number(v)
  if (!isFinite(n)) return 'absent'
  return 'value'
}

export function pingText(v) {
  const s = pingState(v)
  if (s === 'absent') return '—'
  if (s === 'timeout') return '超时'
  return Math.round(Number(v)) + ' ms'
}

export function lossText(v) {
  const s = pingState(v)
  if (s === 'absent') return '—'
  if (s === 'timeout') return '超时'
  return Number(v).toFixed(Number(v) % 1 === 0 ? 0 : 1) + '%'
}

export function isOnline(server) {
  const ts = Number(server && (server.last_updated || server.timestamp))
  return isFinite(ts) && ts > 0 && Date.now() - ts < 5 * 60 * 1000
}

export function clampNumber(v) {
  const n = Number(v)
  return isFinite(n) ? n : 0
}
