import { reactive, computed } from 'vue'
import { resolveBases } from './base.js'
import { getJSON, postJSON, rememberTurnstile } from './http.js'
import { isOnline } from './format.js'

export const THEME_DEFAULTS = {
  view: 'cards',      // cards | list
  palette: 'night',   // night | paper
  density: 'normal',  // normal | compact
  sparks: true,       // 首页三网小图
  accent: 'jade'      // jade | amber | iris
}

export const state = reactive({
  bases: [],
  config: null,
  theme: { ...THEME_DEFAULTS },
  servers: [],
  stats: null,
  sysConfig: {},
  regionStats: {},
  loaded: false,
  loading: false,
  error: '',
  live: 'idle',
  updatedAt: 0
})

let booted = false

export async function boot() {
  if (booted) return state.config
  booted = true
  state.bases = resolveBases()
  try {
    const cfg = await getJSON(state.bases[0], '/api/config')
    state.config = cfg
    rememberTurnstile(cfg)
    if (cfg && cfg.theme_options && typeof cfg.theme_options === 'object' && !Array.isArray(cfg.theme_options)) {
      state.theme = { ...THEME_DEFAULTS, ...cfg.theme_options }
    }
    applyPalette()
    if (cfg && cfg.site_title) document.title = cfg.site_title
  } catch (e) {
    state.error = friendly(e)
    booted = false
  }
  return state.config
}

export async function refreshConfig() {
  try {
    const cfg = await getJSON(state.bases[0], '/api/config')
    state.config = cfg
    rememberTurnstile(cfg)
    if (cfg && cfg.site_title) document.title = cfg.site_title
    if (cfg && cfg.theme_options && typeof cfg.theme_options === 'object' && !Array.isArray(cfg.theme_options)) {
      state.theme = { ...THEME_DEFAULTS, ...cfg.theme_options }
      applyPalette()
    }
    return cfg
  } catch (e) {
    state.error = friendly(e)
    return null
  }
}

export function friendly(e) {
  const m = String((e && e.message) || e || '')
  if (m === 'unauthorized') return '需要登录后查看'
  if (m === 'turnstileRequired') return '人机验证已失效，请重新登录后台'
  if (m === 'databaseUpgradeRequired') return '数据库需要升级'
  return m || '加载失败'
}

export async function loadServers() {
  if (state.loading) return
  state.loading = true
  state.error = ''
  try {
    const results = await Promise.allSettled(state.bases.map((b) => getJSON(b, '/api/servers')))
    const servers = []
    let stats = null
    let sysConfig = null
    const regions = {}
    results.forEach((r, i) => {
      if (r.status !== 'fulfilled' || !r.value) return
      const data = r.value
      const base = state.bases[i]
      for (const s of data.servers || []) servers.push({ ...s, _base: base })
      if (data.stats) {
        if (!stats) stats = { ...data.stats }
        else {
          for (const k of ['total', 'online', 'offline', 'globalSpeedIn', 'globalSpeedOut', 'globalNetTx', 'globalNetRx']) {
            stats[k] = (stats[k] || 0) + (data.stats[k] || 0)
          }
        }
      }
      if (data.sysConfig) sysConfig = { ...(sysConfig || {}), ...data.sysConfig }
      for (const k in data.regionStats || {}) regions[k] = (regions[k] || 0) + data.regionStats[k]
    })
    servers.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
    state.servers = servers
    state.stats = stats
    state.sysConfig = sysConfig || {}
    state.regionStats = regions
    state.loaded = true
    state.updatedAt = Date.now()
  } catch (e) {
    state.error = friendly(e)
  } finally {
    state.loading = false
  }
}

// 增量合并：只覆盖出现的字段，缺失字段保留旧值
export function applyBatch(map) {
  if (!map || !map.size) return
  for (const s of state.servers) {
    const patch = map.get(s.id)
    if (!patch) continue
    for (const k in patch) {
      if (patch[k] !== undefined) s[k] = patch[k]
    }
    if (!s.last_updated && patch.timestamp) s.last_updated = patch.timestamp
  }
  state.updatedAt = Date.now()
}

export const totals = computed(() => {
  const list = state.servers.filter((s) => s.is_hidden !== '1')
  if (state.bases.length === 1 && state.stats) {
    return {
      total: state.stats.total || 0,
      online: state.stats.online || 0,
      offline: state.stats.offline || 0,
      speedIn: state.stats.globalSpeedIn || 0,
      speedOut: state.stats.globalSpeedOut || 0,
      netIn: state.stats.globalNetRx || 0,
      netOut: state.stats.globalNetTx || 0
    }
  }
  let online = 0, speedIn = 0, speedOut = 0, netIn = 0, netOut = 0
  for (const s of list) {
    if (isOnline(s)) online++
    speedIn += Number(s.net_in_speed) || 0
    speedOut += Number(s.net_out_speed) || 0
    netIn += Number(s.net_rx) || 0
    netOut += Number(s.net_tx) || 0
  }
  return { total: list.length, online, offline: list.length - online, speedIn, speedOut, netIn, netOut }
})

export function applyPalette() {
  const p = state.theme.palette === 'paper' ? 'paper' : 'night'
  const a = ['jade', 'amber', 'iris'].includes(state.theme.accent) ? state.theme.accent : 'jade'
  document.documentElement.dataset.palette = p
  document.documentElement.dataset.accent = a
  document.documentElement.dataset.density = state.theme.density === 'compact' ? 'compact' : 'normal'
}

export async function saveTheme(patch) {
  state.theme = { ...state.theme, ...patch }
  applyPalette()
  const token = localStorage.getItem('jwt_token')
  if (!token) return { ok: false, reason: 'local' }
  try {
    await postJSON(state.bases[0], '/api/theme_options', { theme_options: { ...state.theme } })
    return { ok: true }
  } catch (e) {
    return { ok: false, reason: friendly(e) }
  }
}

export function findServer(id) {
  return state.servers.find((s) => s.id === id) || null
}
