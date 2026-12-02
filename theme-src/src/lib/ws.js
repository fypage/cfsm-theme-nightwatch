import { wsUrl } from './base.js'

/**
 * 单个实时通道。
 * - 样本先在内存里合并，最多每 1000ms 触发一次渲染（不是轮询，只是节流）
 * - 断线指数退避，最多 8 次
 * - 支持 frontend_ws_timeout_minutes：到点主动断开并回调，由用户决定是否继续
 */
export function createChannel(opts) {
  const {
    base, scope, getIds, onBatch, onStatus,
    timeoutMinutes = 0, onTimeout = null
  } = opts

  let ws = null
  let attempt = 0
  let stopped = false
  let flushTimer = null
  let timeoutTimer = null
  let pingTimer = null
  let retryTimer = null
  const pending = new Map()

  function status(s) {
    if (onStatus) onStatus(s)
  }

  function flush() {
    flushTimer = null
    if (!pending.size) return
    const batch = new Map(pending)
    pending.clear()
    onBatch(batch)
  }

  function queue(serverId, data) {
    if (!data) return
    const cur = pending.get(serverId) || {}
    for (const k in data) {
      if (data[k] !== undefined) cur[k] = data[k]
    }
    pending.set(serverId, cur)
    if (!flushTimer) flushTimer = setTimeout(flush, 1000)
  }

  function connect() {
    if (stopped) return
    let url
    try {
      url = wsUrl(base, scope)
    } catch (e) {
      status('error')
      return
    }
    status(attempt === 0 ? 'connecting' : 'reconnecting')
    let socket
    try {
      socket = new WebSocket(url)
    } catch (e) {
      scheduleRetry()
      return
    }
    ws = socket

    socket.onopen = () => {
      attempt = 0
      status('open')
      if (scope === 'all') {
        const ids = typeof getIds === 'function' ? getIds() : []
        if (ids && ids.length) {
          socket.send(JSON.stringify({ type: 'subscribe', scope: 'all', ids }))
        }
      }
      pingTimer = setInterval(() => {
        if (socket.readyState === 1) socket.send(JSON.stringify({ type: 'ping', ts: Date.now() }))
      }, 45000)
      if (timeoutMinutes > 0) {
        timeoutTimer = setTimeout(() => {
          const cb = onTimeout
          close(true)
          status('expired')
          if (cb) cb()
        }, timeoutMinutes * 60000)
      }
    }

    socket.onmessage = (ev) => {
      let msg
      try { msg = JSON.parse(ev.data) } catch { return }
      if (!msg || msg.type !== 'batchUpdate') return
      for (const u of msg.updates || []) {
        for (const s of u.samples || []) {
          queue(u.serverId, s.data || s.payload || s.metrics)
        }
      }
    }

    socket.onerror = () => { status('error') }

    socket.onclose = () => {
      cleanup()
      if (stopped) return
      status('closed')
      scheduleRetry()
    }
  }

  function cleanup() {
    if (pingTimer) { clearInterval(pingTimer); pingTimer = null }
    if (timeoutTimer) { clearTimeout(timeoutTimer); timeoutTimer = null }
  }

  function scheduleRetry() {
    if (stopped) return
    attempt += 1
    if (attempt > 8) { status('failed'); return }
    const delay = Math.min(30000, 1000 * Math.pow(2, attempt - 1))
    status('retry')
    retryTimer = setTimeout(() => {
      retryTimer = null
      connect()
    }, delay)
  }

  function close(byUser = false) {
    if (byUser) stopped = true
    if (retryTimer) { clearTimeout(retryTimer); retryTimer = null }
    cleanup()
    if (flushTimer) { clearTimeout(flushTimer); flushTimer = null }
    if (ws) {
      ws.onclose = null
      ws.onmessage = null
      ws.onerror = null
      try { ws.close() } catch {}
      ws = null
    }
  }

  // 页面重新可见时从零开始，调用者先补一次 REST
  function restart() {
    stopped = false
    attempt = 0
    connect()
  }

  connect()

  return {
    close,
    restart,
    stop() { close(true) }
  }
}
