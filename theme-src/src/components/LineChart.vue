<template>
  <div class="chart">
    <div v-if="!hasData" class="chart-empty">暂无历史数据</div>
    <canvas v-else ref="cv" class="chart-canvas"></canvas>
    <div v-if="hasData" class="chart-legend">
      <span v-for="s in visibleSeries" :key="s.key" class="legend-item">
        <i :style="{ background: s.color }"></i>{{ s.name }}
        <b>{{ lastText(s) }}</b>
      </span>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({
  points: { type: Array, default: () => [] },
  series: { type: Array, default: () => [] }, // [{key, name, color, unit, max}]
  height: { type: Number, default: 190 }
})

const cv = ref(null)
let scheduled = false

const visibleSeries = computed(() => props.series.filter((s) => props.points.some((p) => typeof p[s.key] === 'number')))
const hasData = computed(() => visibleSeries.value.length > 0 && props.points.length > 1)

function lastText(s) {
  for (let i = props.points.length - 1; i >= 0; i--) {
    const v = props.points[i][s.key]
    if (typeof v === 'number' && isFinite(v)) {
      if (s.fmt) return s.fmt(v)
      const digits = v >= 100 ? 0 : 1
      return v.toFixed(digits) + (s.unit || '')
    }
  }
  return '—'
}

function draw() {
  if (scheduled) return
  scheduled = true
  requestAnimationFrame(() => { scheduled = false; paint() })
}

function paint() {
  const el = cv.value
  if (!el || !hasData.value) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = el.clientWidth || 600
  const h = props.height
  const dw = Math.round(w * dpr), dh = Math.round(h * dpr)
  if (el.width !== dw) el.width = dw
  if (el.height !== dh) el.height = dh
  if (el.style.height !== h + 'px') el.style.height = h + 'px'
  const ctx = el.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)

  const styles = getComputedStyle(document.documentElement)
  const lineColor = styles.getPropertyValue('--line').trim() || 'rgba(255,255,255,.1)'
  const muted = styles.getPropertyValue('--muted').trim() || '#889'
  const padL = 34, padR = 8, padT = 10, padB = 18
  const iw = Math.max(10, w - padL - padR)
  const ih = Math.max(10, h - padT - padB)

  const series = visibleSeries.value
  let max = 0
  for (const s of series) for (const p of props.points) {
    const v = p[s.key]
    if (typeof v === 'number' && isFinite(v) && v > max) max = v
  }
  const fixed = series.length === 1 && series[0].max
  if (fixed) max = series[0].max
  if (max <= 0) max = 1
  max *= 1.15

  // 横向参考线
  ctx.strokeStyle = lineColor
  ctx.lineWidth = 1
  ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.fillStyle = muted
  for (let i = 0; i <= 3; i++) {
    const y = padT + (ih / 3) * i
    ctx.beginPath()
    ctx.moveTo(padL, y)
    ctx.lineTo(padL + iw, y)
    ctx.stroke()
    const val = max - (max / 3) * i
    ctx.fillText(fmtAxis(val, series[0]), 2, y + 3)
  }

  const n = props.points.length
  const xOf = (i) => padL + (n <= 1 ? 0 : (i / (n - 1)) * iw)
  const yOf = (v) => padT + ih - Math.max(0, Math.min(1, v / max)) * ih

  for (const s of series) {
    ctx.beginPath()
    let started = false
    props.points.forEach((p, i) => {
      const v = p[s.key]
      if (typeof v !== 'number' || !isFinite(v)) { started = false; return }
      const x = xOf(i), y = yOf(v)
      if (!started) { ctx.moveTo(x, y); started = true } else ctx.lineTo(x, y)
    })
    ctx.strokeStyle = s.color
    ctx.lineWidth = 1.8
    ctx.lineJoin = 'round'
    ctx.stroke()

    // 渐变填充（单序列时）
    if (series.length === 1) {
      ctx.lineTo(xOf(n - 1), padT + ih)
      ctx.lineTo(xOf(0), padT + ih)
      ctx.closePath()
      const g = ctx.createLinearGradient(0, padT, 0, padT + ih)
      g.addColorStop(0, s.color + '33')
      g.addColorStop(1, s.color + '00')
      ctx.fillStyle = g
      ctx.fill()
    }
  }

  // 时间刻度
  ctx.fillStyle = muted
  const ticks = [0, Math.floor(n / 2), n - 1]
  ticks.forEach((idx, k) => {
    const t = props.points[idx] && props.points[idx].timestamp
    if (!t) return
    const d = new Date(Number(t))
    const label = d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0')
    const x = xOf(idx)
    ctx.textAlign = k === 0 ? 'left' : k === ticks.length - 1 ? 'right' : 'center'
    ctx.fillText(label, x, h - 4)
  })
  ctx.textAlign = 'left'
}

function fmtAxis(v, s) {
  if (s && s.axis) return s.axis(v)
  if (v >= 1000) return (v / 1000).toFixed(1) + 'k'
  return v >= 10 ? Math.round(v).toString() : v.toFixed(1)
}

watch(() => [props.points, props.series], draw, { deep: true })

onMounted(() => {
  draw()
  window.addEventListener('resize', draw)
})

onBeforeUnmount(() => window.removeEventListener('resize', draw))
</script>
