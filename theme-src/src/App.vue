<template>
  <div class="shell">
    <header class="topbar">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true"></span>
        <div class="brand-text">
          <h1>{{ title }}</h1>
          <p class="brand-sub">{{ subtitle }}</p>
        </div>
      </div>
      <div class="topbar-actions">
        <span class="live-pill" :class="liveClass" :title="liveHint">
          <i></i>{{ liveLabel }}
        </span>
        <button class="icon-btn" type="button" aria-label="外观设置" @click="drawer = !drawer">
          <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
            <path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" fill="none" stroke="currentColor" stroke-width="1.5"/>
            <path d="M19.4 13.5a7.7 7.7 0 0 0 0-3l2-1.5-2-3.4-2.3 1a7.6 7.6 0 0 0-2.6-1.5L14 2.5h-4l-.5 2.6c-1 .3-1.8.8-2.6 1.5l-2.3-1-2 3.4 2 1.5a7.7 7.7 0 0 0 0 3l-2 1.5 2 3.4 2.3-1c.8.7 1.6 1.2 2.6 1.5l.5 2.6h4l.5-2.6c1-.3 1.8-.8 2.6-1.5l2.3 1 2-3.4-2-1.5Z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>
          </svg>
        </button>
      </div>
    </header>

    <main class="main">
      <div v-if="state.error && !state.loaded" class="fatal">
        <p class="fatal-title">无法连接监控后端</p>
        <p class="fatal-msg">{{ state.error }}</p>
        <button class="btn" type="button" @click="retry">重试</button>
      </div>
      <router-view v-else />
    </main>

    <footer class="footer">
      <a class="footer-link" :href="'https://github.com/huilang-me/CF-Server-Monitor/'" target="_blank" rel="noopener" :title="'v' + (state.config?.version || '')">
        Powered by CF Server Monitor
      </a>
      <span class="footer-dot">·</span>
      <span class="footer-meta">夜航主题 v1.0</span>
      <a v-if="!loggedIn" class="footer-link footer-admin" href="/admin#/admin">登录 / 后台</a>
    </footer>

    <div v-if="needTurnstile" class="ts-gate">
      <div class="ts-card">
        <h2>先过一道人机验证</h2>
        <p>站点开启了 Turnstile，通过后即可查看实时数据。</p>
        <div id="ts-slot" class="ts-slot"></div>
        <button v-if="tsFailed" class="btn" type="button" @click="initTurnstile(true)">重新加载验证</button>
      </div>
    </div>

    <transition name="drawer">
      <aside v-if="drawer" class="drawer" @click.self="drawer = false">
        <div class="drawer-panel">
          <div class="drawer-head">
            <h2>外观</h2>
            <button class="icon-btn" type="button" aria-label="关闭" @click="drawer = false">✕</button>
          </div>

          <div class="field">
            <span class="field-label">配色</span>
            <div class="seg">
              <button :class="{ on: state.theme.palette === 'night' }" @click="pick({ palette: 'night' })">夜航</button>
              <button :class="{ on: state.theme.palette === 'paper' }" @click="pick({ palette: 'paper' })">纸白</button>
            </div>
          </div>

          <div class="field">
            <span class="field-label">点缀色</span>
            <div class="swatches">
              <button class="sw sw-jade" :class="{ on: state.theme.accent === 'jade' }" @click="pick({ accent: 'jade' })" aria-label="青玉"></button>
              <button class="sw sw-amber" :class="{ on: state.theme.accent === 'amber' }" @click="pick({ accent: 'amber' })" aria-label="琥珀"></button>
              <button class="sw sw-iris" :class="{ on: state.theme.accent === 'iris' }" @click="pick({ accent: 'iris' })" aria-label="青黛"></button>
            </div>
          </div>

          <div class="field">
            <span class="field-label">首页布局</span>
            <div class="seg">
              <button :class="{ on: state.theme.view === 'cards' }" @click="pick({ view: 'cards' })">卡片</button>
              <button :class="{ on: state.theme.view === 'list' }" @click="pick({ view: 'list' })">列表</button>
            </div>
          </div>

          <div class="field">
            <span class="field-label">密度</span>
            <div class="seg">
              <button :class="{ on: state.theme.density === 'normal' }" @click="pick({ density: 'normal' })">舒展</button>
              <button :class="{ on: state.theme.density === 'compact' }" @click="pick({ density: 'compact' })">紧凑</button>
            </div>
          </div>

          <label class="field row">
            <span class="field-label">三网延时小图</span>
            <input type="checkbox" :checked="state.theme.sparks" @change="pick({ sparks: $event.target.checked })" />
          </label>

          <p class="drawer-note" :class="{ bad: saveState === 'error' }">{{ saveHint }}</p>
        </div>
      </aside>
    </transition>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { state, boot, saveTheme, loadServers, refreshConfig } from './lib/store.js'
import { setTurnstileToken } from './lib/http.js'

const tsFailed = ref(false)
let tsWidget = null

const needTurnstile = computed(() => {
  const c = state.config
  if (!c) return false
  if (c.turnstile_enabled !== true) return false
  if (c.verified) return false
  if (localStorage.getItem('cfsm_turnstile_verified')) return false
  return true
})

function loadTsScript() {
  return new Promise((resolve, reject) => {
    if (window.turnstile) return resolve()
    const id = 'cf-turnstile-script'
    if (document.getElementById(id)) {
      const t = setInterval(() => {
        if (window.turnstile) { clearInterval(t); resolve() }
      }, 200)
      setTimeout(() => { clearInterval(t); reject(new Error('turnstileTimeout')) }, 12000)
      return
    }
    const s = document.createElement('script')
    s.id = id
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    s.async = true
    s.defer = true
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('turnstileLoadFailed'))
    document.head.appendChild(s)
  })
}

async function initTurnstile(force = false) {
  const siteKey = state.config && state.config.turnstile_site_key
  if (!siteKey) return
  tsFailed.value = false
  try {
    await loadTsScript()
    await nextTick()
    if (tsWidget !== null && window.turnstile && force) {
      try { window.turnstile.remove(tsWidget) } catch {}
      tsWidget = null
    }
    if (tsWidget !== null) return
    tsWidget = window.turnstile.render('#ts-slot', {
      sitekey: siteKey,
      theme: document.documentElement.dataset.palette === 'paper' ? 'light' : 'dark',
      callback: async (token) => {
        setTurnstileToken(token)
        await refreshConfig()
        tsWidget = null
        await loadServers()
      }
    })
  } catch (e) {
    tsFailed.value = true
  }
}

watch(needTurnstile, (v) => { if (v) nextTick(() => initTurnstile()) })

const drawer = ref(false)
const saveState = ref('idle')
const saveHint = computed(() => {
  if (saveState.value === 'saved') return '已保存到站点（所有设备同步）'
  if (saveState.value === 'local') return '未登录：设置只在本机生效'
  if (saveState.value === 'error') return '保存失败，设置仅本机生效'
  return '外观设置会存进站点主题配置'
})
const loggedIn = computed(() => !!localStorage.getItem('jwt_token'))

const title = computed(() => (state.config && state.config.site_title) || 'Server Monitor')
const subtitle = computed(() => {
  const t = state.config && state.config.version
  return t ? '观测台 · ' + t : '观测台'
})

const liveLabel = computed(() => {
  switch (state.live) {
    case 'open': return '实时'
    case 'connecting': return '连接中'
    case 'reconnecting': return '重连'
    case 'retry': return '重连中'
    case 'failed': return '已断开'
    case 'expired': return '已暂停'
    case 'closed': return '离线'
    default: return '待机'
  }
})
const liveClass = computed(() => 'live-' + state.live)
const liveHint = computed(() => 'WebSocket 实时通道状态：' + liveLabel.value)

async function pick(patch) {
  saveState.value = 'idle'
  const r = await saveTheme(patch)
  saveState.value = r.ok ? 'saved' : (r.reason === 'local' ? 'local' : 'error')
}

async function retry() {
  state.error = ''
  await boot()
  await loadServers()
}

onMounted(async () => {
  await boot()
  if (needTurnstile.value) initTurnstile()
})
</script>
