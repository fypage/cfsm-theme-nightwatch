<template>
  <router-link :to="'/server/' + server.id" class="card" :class="{ offline: !online }">
    <header class="card-head">
      <div class="card-id">
        <img v-if="flag && flagOk" class="flag" :src="'/flags/' + flag + '.svg'" :alt="flag" loading="lazy" @error="flagOk = false" />
        <span v-if="!flag || !flagOk" class="flag-fallback">{{ regionCode }}</span>
        <div class="card-title">
          <h3>{{ server.name }}</h3>
          <p class="card-group">
            <span v-if="server.server_group">{{ server.server_group }}</span>
            <span v-if="tags.length" class="tag-row">
              <em v-for="t in tags" :key="t">{{ t }}</em>
            </span>
          </p>
        </div>
      </div>
      <span class="state" :class="online ? 'on' : 'off'">{{ online ? '在线' : '离线' }}</span>
    </header>

    <div class="meters">
      <div class="meter">
        <div class="meter-top"><span>CPU</span><b>{{ cpu.toFixed(0) }}<i>%</i></b></div>
        <div class="bar"><i :style="{ width: cpu + '%', background: tone(cpu) }"></i></div>
        <div class="meter-sub">{{ cores }} 核 · 负载 {{ load1 }}</div>
      </div>
      <div class="meter">
        <div class="meter-top"><span>内存</span><b>{{ ramPct.toFixed(0) }}<i>%</i></b></div>
        <div class="bar"><i :style="{ width: ramPct + '%', background: tone(ramPct) }"></i></div>
        <div class="meter-sub">{{ mb(server.ram_used) }} / {{ mb(server.ram_total) }}</div>
      </div>
      <div class="meter">
        <div class="meter-top"><span>磁盘</span><b>{{ diskPct.toFixed(0) }}<i>%</i></b></div>
        <div class="bar"><i :style="{ width: diskPct + '%', background: tone(diskPct) }"></i></div>
        <div class="meter-sub">{{ diskText }}</div>
      </div>
    </div>

    <div class="card-foot">
      <div class="foot-item wide">
        <span class="foot-label">实时</span>
        <span class="foot-value">
          <i class="arrow up">↑</i>{{ speed(server.net_out_speed) }}
          <i class="arrow down">↓</i>{{ speed(server.net_in_speed) }}
        </span>
      </div>
      <div class="foot-item">
        <span class="foot-label">累计</span>
        <span class="foot-value">↓{{ bytes(server.net_rx) }} ↑{{ bytes(server.net_tx) }}</span>
      </div>
      <div class="foot-item">
        <span class="foot-label">运行</span>
        <span class="foot-value">{{ uptime(server.boot_time) }}</span>
      </div>
    </div>

    <div v-if="spark && sparkHasData" class="spark-wrap">
      <div class="spark-head">
        <span class="foot-label">三网延时</span>
        <span class="spark-legend">
          <em v-for="n in sparkNames" :key="n.key"><i :style="{ background: n.color }"></i>{{ n.label }}</em>
        </span>
      </div>
      <Sparkline :series="spark" :height="38" />
    </div>

    <div class="card-hint">
      <span>{{ online ? '最近上报 ' + relTime(server.last_updated) : '离线 · 最后上报 ' + relTime(server.last_updated) }}</span>
      <span class="card-go">详情 →</span>
    </div>
  </router-link>
</template>

<script setup>
import { computed, ref } from 'vue'
import Sparkline from './Sparkline.vue'
import { bytes, speed, mb, pct, uptime, relTime, isOnline } from '../lib/format.js'
import { state } from '../lib/store.js'

const props = defineProps({ server: { type: Object, required: true } })

const flagOk = ref(true)
const online = computed(() => isOnline(props.server))
const cpu = computed(() => Number(props.server.cpu) || 0)
const ramPct = computed(() => pct(props.server.ram_used, props.server.ram_total))
const diskPct = computed(() => pct(props.server.disk_used, props.server.disk_total))
const cores = computed(() => props.server.cpu_cores || (props.server.cpu_info ? '—' : '—'))
const load1 = computed(() => String(props.server.load_avg || '0 0 0').split(/\s+/)[0] || '0')
const regionCode = computed(() => (props.server.region || '').slice(0, 2).toUpperCase() || '··')
const flag = computed(() => {
  const r = (props.server.region || '').toLowerCase()
  return r && r.length === 2 ? r : ''
})
const tags = computed(() => String(props.server.tags || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 3))
const diskText = computed(() => {
  const t = Number(props.server.disk_total), u = Number(props.server.disk_used)
  if (!t) return '—'
  const f = (v) => (v >= 1024 ? (v / 1024).toFixed(1) + 'G' : v.toFixed(0) + 'M')
  return f(u) + ' / ' + f(t)
})

function tone(v) {
  if (v >= 90) return 'var(--danger)'
  if (v >= 75) return 'var(--warn)'
  return 'var(--accent)'
}

function cssVar(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return v || fallback
}

const sparkNames = computed(() => {
  const c = state.config || {}
  return [
    { key: 'ct', label: c.custom_ct_name || '电信', color: cssVar('--spark-1', '#5ad1a8') },
    { key: 'cu', label: c.custom_cu_name || '联通', color: cssVar('--spark-2', '#e0b45a') },
    { key: 'cm', label: c.custom_cm_name || '移动', color: cssVar('--spark-3', '#8ba0ef') }
  ]
})

// 三网小图只读 /api/servers 自带的窗口数组，绝不逐台拉历史
const sparkHasData = computed(() => {
  const s = spark.value
  return !!s && s.some((x) => x.values.some((v) => typeof v === 'number'))
})

const spark = computed(() => {
  if (!state.theme.sparks) return null
  if (!state.sysConfig || state.sysConfig.show_three_net_details !== true) return null
  const arr = props.server.ping
  if (!Array.isArray(arr) || arr.length < 2) return null
  // 三态：整段窗口根本没带 ct/cu/cm 字段 = 未取样，按规则不展示；
  // 字段存在但为 null 才是「超时」，可以画成断点
  const hasKey = arr.some((p) => ('ct' in p) || ('cu' in p) || ('cm' in p))
  if (!hasKey) return null
  const pick = (k) => arr.map((p) => {
    const v = p[k]
    if (v === false || v === undefined || v === null) return null
    const n = Number(v)
    return isFinite(n) ? n : null
  })
  return sparkNames.value.map((n) => ({ values: pick(n.key), color: n.color }))
})
</script>
