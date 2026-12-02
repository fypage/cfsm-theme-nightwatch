<template>
  <section class="detail">
    <router-link to="/" class="back">← 返回总览</router-link>

    <div v-if="!server" class="empty">
      <p>{{ error || '读取服务器信息…' }}</p>
    </div>

    <template v-else>
      <header class="hero">
        <div class="hero-main">
          <div class="hero-title">
            <img v-if="flag" class="flag lg" :src="'/flags/' + flag + '.svg'" :alt="server.region" @error="$event.target.style.display='none'" />
            <div>
              <h2>{{ server.name }}</h2>
              <p class="hero-sub">
                <span v-if="server.server_group">{{ server.server_group }}</span>
                <span v-if="server.os">{{ server.os }}</span>
                <span v-if="server.arch">{{ server.arch }}</span>
                <span v-if="server.kernel_version" class="mono">{{ server.kernel_version }}</span>
              </p>
            </div>
          </div>
          <span class="state big" :class="online ? 'on' : 'off'">{{ online ? '在线' : '离线' }}</span>
        </div>

        <div class="hero-meta">
          <span v-if="server.ip_v4 === '1'" class="pill">IPv4</span>
          <span v-if="server.ip_v6 === '1'" class="pill">IPv6</span>
          <span class="pill">Agent {{ server.agent_version || '—' }}</span>
          <span class="pill">上报 {{ relTime(server.last_updated) }}</span>
          <span v-for="t in tags" :key="t" class="pill tag">{{ t }}</span>
          <span v-if="expireText" class="pill">{{ expireText }}</span>
        </div>
      </header>

      <div class="tiles">
        <div class="tile">
          <span class="tile-label">CPU</span>
          <p class="tile-value">{{ cpu.toFixed(1) }}<i>%</i></p>
          <div class="bar"><i :style="{ width: cpu + '%', background: tone(cpu) }"></i></div>
          <span class="tile-sub">{{ server.cpu_cores || '—' }} 核 · {{ shortCpuInfo }}</span>
        </div>

        <div class="tile">
          <span class="tile-label">内存</span>
          <p class="tile-value">{{ ramPct.toFixed(1) }}<i>%</i></p>
          <div class="bar"><i :style="{ width: ramPct + '%', background: tone(ramPct) }"></i></div>
          <span class="tile-sub">{{ mb(server.ram_used) }} / {{ mb(server.ram_total) }}<template v-if="swapTotal"> · Swap {{ swapPct.toFixed(0) }}%</template></span>
        </div>

        <div class="tile">
          <span class="tile-label">磁盘</span>
          <p class="tile-value">{{ diskPct.toFixed(1) }}<i>%</i></p>
          <div class="bar"><i :style="{ width: diskPct + '%', background: tone(diskPct) }"></i></div>
          <span class="tile-sub">{{ gb(server.disk_used) }} / {{ gb(server.disk_total) }}</span>
        </div>

        <div class="tile">
          <span class="tile-label">网络</span>
          <p class="tile-value small">
            <span class="dn">↓{{ speed(server.net_in_speed) }}</span>
            <span class="up">↑{{ speed(server.net_out_speed) }}</span>
          </p>
          <p class="tile-sub line2">累计 ↓{{ bytes(server.net_rx) }} · ↑{{ bytes(server.net_tx) }}</p>
        </div>

        <div class="tile">
          <span class="tile-label">负载 / 连接</span>
          <p class="tile-value small">{{ loadText }}</p>
          <p class="tile-sub line2">TCP {{ server.tcp_conn ?? '—' }} · UDP {{ server.udp_conn ?? '—' }} · 进程 {{ server.processes ?? '—' }}</p>
        </div>

        <div class="tile">
          <span class="tile-label">运行时间</span>
          <p class="tile-value small">{{ uptime(server.boot_time) }}</p>
          <p class="tile-sub line2">月流量 ↓{{ bytes(server.net_rx_monthly) }} · ↑{{ bytes(server.net_tx_monthly) }}</p>
        </div>
      </div>

      <div v-if="pings.length" class="ping-row">
        <div v-for="p in pings" :key="p.key" class="ping-cell" :class="p.state">
          <span class="ping-label">{{ p.label }}</span>
          <b>{{ p.text }}</b>
          <span class="ping-loss">丢包 {{ p.loss }}</span>
        </div>
      </div>

      <section class="charts">
        <div class="chart-head">
          <h3>历史曲线</h3>
          <div class="ranges">
            <button v-for="r in ranges" :key="r.hours" class="chip sm" :class="{ on: hours === r.hours }" @click="changeRange(r.hours)">
              {{ r.label }}
            </button>
          </div>
        </div>
        <p v-if="rangeNote" class="range-note">{{ rangeNote }}</p>

        <div class="chart-block">
          <div class="block-head"><span class="block-title">负载</span><span class="block-note">CPU / 内存占比</span></div>
          <LineChart :points="chartPoints" :series="loadSeries" :height="170" />
        </div>

        <div class="chart-block">
          <div class="block-head"><span class="block-title">网络</span><span class="block-note">上下行速率</span></div>
          <LineChart :points="chartPoints" :series="netSeries" :height="150" />
        </div>

        <div v-if="hasPingHistory" class="chart-block">
          <div class="block-head"><span class="block-title">延时</span><span class="block-note">探测延迟（毫秒）</span></div>
          <LineChart :points="chartPoints" :series="pingSeries" :height="150" />
        </div>

        <div v-if="diskIo" class="chart-block">
          <div class="block-head"><span class="block-title">磁盘 IO</span><span class="block-note">读 / 写吞吐</span></div>
          <div class="io-grid">
            <div class="io-cell"><span>读</span><b>{{ speed(diskIo.read_bps) }}</b></div>
            <div class="io-cell"><span>写</span><b>{{ speed(diskIo.write_bps) }}</b></div>
            <div class="io-cell"><span>IOPS</span><b>{{ Math.round(diskIo.read_iops || 0) }} / {{ Math.round(diskIo.write_iops || 0) }}</b></div>
            <div class="io-cell"><span>await</span><b>{{ (diskIo.await_ms ?? 0).toFixed(2) }} ms</b></div>
            <div class="io-cell"><span>占用</span><b>{{ (diskIo.util ?? 0).toFixed(1) }}%</b></div>
          </div>
        </div>

        <div v-if="gpus.length" class="chart-block">
          <div class="block-head"><span class="block-title">GPU</span><span class="block-note">设备占用</span></div>
          <div class="gpu-list">
            <div v-for="g in gpus" :key="g.id" class="gpu-cell">
              <span>{{ g.name }}</span>
              <b>{{ g.info }}<i>%</i></b>
            </div>
          </div>
        </div>
      </section>

      <div v-if="paused" class="pause-bar">
        <span>实时推送已按站点设置暂停，是否继续接收？</span>
        <div class="pause-actions">
          <button class="btn small" @click="resume">继续</button>
          <button class="btn ghost small" @click="paused = false">保持静态</button>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import LineChart from '../components/LineChart.vue'
import { state, boot } from '../lib/store.js'
import { getJSON } from '../lib/http.js'
import { createChannel } from '../lib/ws.js'
import { bytes, speed, mb, pct, uptime, relTime, isOnline, pingText, lossText, pingState } from '../lib/format.js'

const props = defineProps({ id: { type: String, required: true } })

const server = ref(null)
const history = ref([])
const hours = ref(0.167)
const rangeNote = ref('')
const paused = ref(false)
const error = ref('')
let channel = null
let hiddenHandler = null

const ranges = [
  { hours: 0.167, label: '10分' },
  { hours: 0.5, label: '30分' },
  { hours: 1, label: '1时' },
  { hours: 6, label: '6时' },
  { hours: 24, label: '24时' },
  { hours: 168, label: '7天' }
]

const online = computed(() => (server.value ? isOnline(server.value) : false))
const cpu = computed(() => Number(server.value && server.value.cpu) || 0)
const ramPct = computed(() => pct(server.value && server.value.ram_used, server.value && server.value.ram_total))
const diskPct = computed(() => pct(server.value && server.value.disk_used, server.value && server.value.disk_total))
const swapTotal = computed(() => Number(server.value && server.value.swap_total) || 0)
const swapPct = computed(() => pct(server.value && server.value.swap_used, swapTotal.value))
const flag = computed(() => {
  const r = ((server.value && server.value.region) || '').toLowerCase()
  return r.length === 2 ? r : ''
})
const tags = computed(() => String((server.value && server.value.tags) || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 3))
const shortCpuInfo = computed(() => {
  const info = String((server.value && server.value.cpu_info) || '')
  return info ? info.replace(/\s+/g, ' ').slice(0, 26) : '—'
})
const loadText = computed(() => String((server.value && server.value.load_avg) || '—').replace(/\s+/g, ' / '))
const expireText = computed(() => {
  const d = server.value && server.value.expire_date
  return d ? '到期 ' + d : ''
})
const diskIo = computed(() => {
  if (!server.value) return null
  const live = server.value.disk
  if (live && Object.keys(live).length) return live
  for (let i = history.value.length - 1; i >= 0; i--) {
    const d = history.value[i].disk
    if (d && Object.keys(d).length) return d
  }
  return null
})
const gpus = computed(() => {
  if (!server.value) return []
  let g = server.value.gpu_info
  if (typeof g === 'string') {
    try { g = JSON.parse(g) } catch { g = [] }
  }
  return Array.isArray(g) ? g.filter((x) => x && x.name) : []
})

const pings = computed(() => {
  const c = state.config || {}
  const s = server.value
  if (!s) return []
  const defs = [
    { key: 'ct', label: c.custom_ct_name || '电信' },
    { key: 'cu', label: c.custom_cu_name || '联通' },
    { key: 'cm', label: c.custom_cm_name || '移动' },
    { key: 'bd', label: c.custom_bd_name || 'BGP' }
  ]
  const out = []
  for (const d of defs) {
    const st = pingState(s['ping_' + d.key])
    if (st === 'absent') continue
    out.push({
      key: d.key,
      label: d.label,
      state: st,
      text: pingText(s['ping_' + d.key]),
      loss: lossText(s['loss_' + d.key])
    })
  }
  return out
})

const chartPoints = computed(() => {
  const total = Number(server.value && server.value.ram_total) || 0
  return history.value.map((r) => {
    const ram = total ? pct(r.ram_used, total) : (typeof r.ram === 'number' ? r.ram : null)
    return {
      timestamp: Number(r.timestamp),
      cpu: typeof r.cpu === 'number' ? r.cpu : null,
      ram,
      netIn: typeof r.net_in_speed === 'number' ? r.net_in_speed : null,
      netOut: typeof r.net_out_speed === 'number' ? r.net_out_speed : null,
      ct: numOrNull(r.ping_ct),
      cu: numOrNull(r.ping_cu),
      cm: numOrNull(r.ping_cm),
      bd: numOrNull(r.ping_bd)
    }
  })
})

function numOrNull(v) {
  if (v === false || v === undefined || v === null || v === '') return null
  const n = Number(v)
  return isFinite(n) ? n : null
}

function color(prop, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(prop).trim()
  return v || fallback
}

const loadSeries = computed(() => [
  { key: 'cpu', name: 'CPU', color: color('--accent', '#46c9a2'), max: 100, fmt: (v) => v.toFixed(1) + '%' },
  { key: 'ram', name: '内存', color: color('--spark-2', '#e0b45a'), fmt: (v) => v.toFixed(1) + '%' }
])

const netSeries = computed(() => [
  { key: 'netIn', name: '下行', color: color('--net-down', '#6fb2ff'), fmt: (v) => speed(v), axis: (v) => speed(v).replace('/s', '') },
  { key: 'netOut', name: '上行', color: color('--net-up', '#f2a65a'), fmt: (v) => speed(v), axis: (v) => speed(v).replace('/s', '') }
])

const hasPingHistory = computed(() => chartPoints.value.some((p) => p.ct !== null || p.cu !== null || p.cm !== null))
const pingSeries = computed(() => {
  const c = state.config || {}
  return [
    { key: 'ct', name: c.custom_ct_name || '电信', color: color('--spark-1', '#5ad1a8'), fmt: (v) => Math.round(v) + ' ms' },
    { key: 'cu', name: c.custom_cu_name || '联通', color: color('--spark-2', '#e0b45a'), fmt: (v) => Math.round(v) + ' ms' },
    { key: 'cm', name: c.custom_cm_name || '移动', color: color('--spark-3', '#8ba0ef'), fmt: (v) => Math.round(v) + ' ms' }
  ]
})

function tone(v) {
  if (v >= 90) return 'var(--danger)'
  if (v >= 75) return 'var(--warn)'
  return 'var(--accent)'
}
function gb(v) {
  const n = Number(v) || 0
  return n >= 1024 ? (n / 1024).toFixed(1) + ' GB' : n.toFixed(0) + ' MB'
}

function baseOf() {
  const hit = state.servers.find((s) => s.id === props.id && s._base)
  return hit ? hit._base : state.bases[0]
}

async function loadServer() {
  const base = baseOf()
  try {
    server.value = await getJSON(base, '/api/server?id=' + encodeURIComponent(props.id))
  } catch (e) {
    error.value = e.message === 'unauthorized' ? '需要登录后查看' : (e.message || '读取失败')
  }
}

async function loadHistory(h) {
  const base = baseOf()
  rangeNote.value = ''
  try {
    const rows = await getJSON(base, `/api/history/all?id=${encodeURIComponent(props.id)}&hours=${h}`)
    history.value = Array.isArray(rows) ? rows : []
  } catch (e) {
    history.value = []
    if (e.status === 401) {
      rangeNote.value = '未登录时只能查看 24 小时以内的历史，请到后台登录后重试。'
      hours.value = 0.167
    } else if (/databaseUpgradeRequired/.test(e.message)) {
      rangeNote.value = '数据库需要升级，历史数据暂不可用。'
    } else {
      rangeNote.value = e.message || '历史数据读取失败'
    }
  }
}

async function changeRange(h) {
  if (hours.value === h) return
  hours.value = h
  await loadHistory(h)
}

function startChannel() {
  if (channel) channel.stop()
  channel = createChannel({
    instance: props.id,
    base: baseOf(),
    scope: props.id,
    timeoutMinutes: Number(state.config && state.config.frontend_ws_timeout_minutes) || 0,
    onBatch: (map) => {
      const patch = map.get(props.id)
      if (!patch || !server.value) return
      for (const k in patch) if (patch[k] !== undefined) server.value[k] = patch[k]
      state.live = 'open'
    },
    onStatus: (s) => { state.live = s },
    onTimeout: () => { paused.value = true }
  })
}

async function resume() {
  paused.value = false
  await loadServer()
  startChannel()
}

onMounted(async () => {
  await boot()
  await loadServer()
  await loadHistory(hours.value)
  startChannel()
  hiddenHandler = () => {
    if (document.hidden) {
      if (channel) channel.stop()
      state.live = 'idle'
    } else {
      loadServer().then(() => { if (!paused.value) startChannel() })
    }
  }
  document.addEventListener('visibilitychange', hiddenHandler)
})

watch(() => props.id, async () => {
  await loadServer()
  await loadHistory(hours.value)
  startChannel()
})

onBeforeUnmount(() => {
  if (channel) channel.stop()
  if (hiddenHandler) document.removeEventListener('visibilitychange', hiddenHandler)
})
</script>
