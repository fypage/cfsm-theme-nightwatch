<template>
  <section class="dash">
    <div class="summary">
      <div class="sum-cell">
        <span class="sum-label">在线 / 总数</span>
        <p class="sum-value"><b class="ok">{{ totals.online }}</b><i>/</i>{{ totals.total }}</p>
        <span class="sum-note">{{ totals.offline ? totals.offline + ' 台离线' : '全部在线' }}</span>
      </div>
      <div class="sum-cell">
        <span class="sum-label">实时吞吐</span>
        <p class="sum-value small">
          <span class="dn">↓{{ speed(totals.speedIn) }}</span>
          <span class="up">↑{{ speed(totals.speedOut) }}</span>
        </p>
        <span class="sum-note">全站合计</span>
      </div>
      <div class="sum-cell">
        <span class="sum-label">累计流量</span>
        <p class="sum-value small">
          <span class="dn">↓{{ bytes(totals.netIn) }}</span>
          <span class="up">↑{{ bytes(totals.netOut) }}</span>
        </p>
        <span class="sum-note">运行时累计</span>
      </div>
      <div class="sum-cell sum-updated">
        <span class="sum-label">数据时间</span>
        <p class="sum-value small">{{ state.updatedAt ? relTime(state.updatedAt) : '—' }}</p>
        <span class="sum-note">{{ paused ? '实时已暂停' : 'WebSocket 推送' }}</span>
      </div>
    </div>

    <div v-if="paused" class="pause-bar">
      <span>实时推送已按站点设置暂停，是否继续接收？</span>
      <div class="pause-actions">
        <button class="btn small" @click="resume">继续</button>
        <button class="btn ghost small" @click="paused = false">保持静态</button>
      </div>
    </div>

    <div class="toolbar">
      <div class="filters">
        <button class="chip" :class="{ on: region === 'ALL' }" @click="region = 'ALL'">全部 {{ servers.length }}</button>
        <button v-for="r in regionList" :key="r" class="chip" :class="{ on: region === r }" @click="region = r">
          {{ r }} {{ state.regionStats[r] }}
        </button>
      </div>
      <div class="tools">
        <label class="search">
          <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="m16 16 4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
          <input v-model="q" type="search" placeholder="搜索名称 / 分组 / 标签" />
        </label>
        <div class="seg view-seg">
          <button :class="{ on: state.theme.view === 'cards' }" @click="setView('cards')">卡片</button>
          <button :class="{ on: state.theme.view === 'list' }" @click="setView('list')">列表</button>
        </div>
      </div>
    </div>

    <div v-if="!state.loaded" class="skeleton-grid">
      <div v-for="i in 3" :key="i" class="skeleton"></div>
    </div>

    <div v-else-if="!filtered.length" class="empty">
      <p>{{ servers.length ? '没有匹配的服务器' : '还没有接入任何服务器' }}</p>
      <p class="empty-note">{{ servers.length ? '换个关键词或地区试试' : '到后台添加服务器，按提示在主机上运行安装命令' }}</p>
    </div>

    <div v-else-if="state.theme.view === 'list'" class="list">
      <div class="list-head">
        <span>服务器</span><span>状态</span><span>CPU</span><span>内存</span><span>磁盘</span><span>网络</span><span>运行</span>
      </div>
      <router-link v-for="s in filtered" :key="s.id + s._base" :to="'/server/' + s.id" class="list-row">
        <span class="lr-name">
          <img v-if="flagOf(s)" class="flag sm" :src="'/flags/' + flagOf(s) + '.svg'" :alt="s.region" @error="$event.target.style.display='none'" />
          <b>{{ s.name }}</b>
          <em>{{ s.server_group }}</em>
        </span>
        <span><i class="state" :class="isOnline(s) ? 'on' : 'off'">{{ isOnline(s) ? '在线' : '离线' }}</i></span>
        <span class="num" data-k="CPU">{{ (Number(s.cpu) || 0).toFixed(0) }}%</span>
        <span class="num" data-k="内存">{{ pct(s.ram_used, s.ram_total).toFixed(0) }}%</span>
        <span class="num" data-k="磁盘">{{ pct(s.disk_used, s.disk_total).toFixed(0) }}%</span>
        <span class="num small" data-k="网络">↓{{ speed(s.net_in_speed) }} ↑{{ speed(s.net_out_speed) }}</span>
        <span class="num small" data-k="运行">{{ uptime(s.boot_time) }}</span>
      </router-link>
    </div>

    <div v-else class="grid">
      <ServerCard v-for="s in filtered" :key="s.id + s._base" :server="s" />
    </div>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import ServerCard from '../components/ServerCard.vue'
import { state, loadServers, applyBatch, totals, saveTheme, boot } from '../lib/store.js'
import { createChannel } from '../lib/ws.js'
import { bytes, speed, pct, uptime, relTime, isOnline } from '../lib/format.js'

const q = ref('')
const region = ref('ALL')
const paused = ref(false)
let channels = []
let hiddenHandler = null

const servers = computed(() => state.servers)
const regionList = computed(() => Object.keys(state.regionStats || {}).filter((r) => r && r !== 'unknown').sort())
const filtered = computed(() => {
  const kw = q.value.trim().toLowerCase()
  return servers.value.filter((s) => {
    if (region.value !== 'ALL' && s.region !== region.value) return false
    if (!kw) return true
    return [s.name, s.server_group, s.tags, s.os].filter(Boolean).join(' ').toLowerCase().includes(kw)
  })
})

function flagOf(s) {
  const r = (s.region || '').toLowerCase()
  return r.length === 2 ? r : ''
}

async function setView(v) {
  await saveTheme({ view: v })
}

// 多站点时每个后端一条独立连接，各自只订阅自己的服务器 ID
function startChannel() {
  stopChannels()
  const timeoutMinutes = Number(state.config && state.config.frontend_ws_timeout_minutes) || 0
  const statuses = new Map()
  channels = state.bases.map((base, i) => createChannel({
    base,
    scope: 'all',
    getIds: () => state.servers.filter((s) => s._base === base).map((s) => s.id),
    timeoutMinutes,
    onBatch: (map) => applyBatch(map),
    onStatus: (s) => {
      statuses.set(i, s)
      const all = [...statuses.values()]
      state.live = all.includes('open') ? 'open' : (all[all.length - 1] || 'idle')
    },
    onTimeout: () => { paused.value = true }
  }))
}

function stopChannels() {
  for (const c of channels) c.stop()
  channels = []
}

async function resume() {
  paused.value = false
  await loadServers()
  startChannel()
}

onMounted(async () => {
  await boot()
  await loadServers()
  startChannel()
  hiddenHandler = () => {
    if (document.hidden) {
      stopChannels()
      state.live = 'idle'
    } else {
      loadServers().then(() => {
        if (!paused.value) startChannel()
      })
    }
  }
  document.addEventListener('visibilitychange', hiddenHandler)
})

onBeforeUnmount(() => {
  stopChannels()
  if (hiddenHandler) document.removeEventListener('visibilitychange', hiddenHandler)
})
</script>
