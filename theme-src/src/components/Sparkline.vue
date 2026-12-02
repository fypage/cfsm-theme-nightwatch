<template>
  <canvas ref="cv" class="spark"></canvas>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({
  series: { type: Array, default: () => [] }, // [{ values: [num|null], color: '#..' }]
  height: { type: Number, default: 42 }
})

const cv = ref(null)
let scheduled = false

function draw() {
  if (scheduled) return
  scheduled = true
  requestAnimationFrame(() => { scheduled = false; paint() })
}

function paint() {
  const el = cv.value
  if (!el) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = el.clientWidth || 240
  const h = props.height
  const dw = Math.round(w * dpr), dh = Math.round(h * dpr)
  if (el.width !== dw) el.width = dw
  if (el.height !== dh) el.height = dh
  if (el.style.height !== h + 'px') el.style.height = h + 'px'
  const ctx = el.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)

  const all = []
  for (const s of props.series) for (const v of s.values) if (typeof v === 'number' && isFinite(v)) all.push(v)
  if (!all.length) return
  let min = Math.min(...all)
  let max = Math.max(...all)
  if (max - min < 1) { max = min + 1 }
  const pad = 3
  const xOf = (i, n) => (n <= 1 ? 0 : (i / (n - 1)) * w)
  const yOf = (v) => h - pad - ((v - min) / (max - min)) * (h - pad * 2)

  for (const s of props.series) {
    const vals = s.values || []
    ctx.beginPath()
    let started = false
    vals.forEach((v, i) => {
      if (typeof v !== 'number' || !isFinite(v)) { started = false; return }
      const x = xOf(i, vals.length)
      const y = yOf(v)
      if (!started) { ctx.moveTo(x, y); started = true } else ctx.lineTo(x, y)
    })
    ctx.strokeStyle = s.color
    ctx.lineWidth = 1.4
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.stroke()
  }
}

watch(() => props.series, draw, { deep: true })

onMounted(() => {
  draw()
  window.addEventListener('resize', draw)
})

onBeforeUnmount(() => window.removeEventListener('resize', draw))
</script>
