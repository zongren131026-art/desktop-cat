const api = window.petAPI
const petEl = document.getElementById('pet')
const bubbleEl = document.getElementById('bubble')

const IMG = {
  idle: document.querySelector('.layer.idle'),
  eat: document.querySelector('.layer.eat'),
  happy: document.querySelector('.layer.happy'),
  sleep: document.querySelector('.layer.sleep'),
  walk: document.querySelector('.layer.walk'),
  drag: document.querySelector('.layer.drag'),
}

const MASK_SIZE = 96
const MASKS = {}

const S = {
  name: 'idle',
  hunger: 80,
  mood: 60,
  lastActive: Date.now(),
}

let token = 0
let dragging = false
let dragMoved = false
let dragPointerId = null
let dragStartX = 0
let dragStartY = 0
let pendingPoint = null
let rafId = 0
let bubbleTimer = 0
let ignoring = true
let walking = false
let walkTimer = 0

const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v))
const pick = (list) => list[Math.floor(Math.random() * list.length)]

/* ---------- 合成音效 ---------- */

const Sound = (() => {
  let ctx = null
  let muted = localStorage.getItem('cat-muted') === '1'

  function ensure() {
    if (muted) return null
    if (!ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext
      if (!Ctor) return null
      ctx = new Ctor()
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    return ctx
  }

  function envelope(gainNode, t, peak, dur, attack = 0.015) {
    const g = gainNode.gain
    g.setValueAtTime(0.0001, t)
    g.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack)
    g.exponentialRampToValueAtTime(0.0001, t + dur)
  }

  function meow() {
    const c = ensure()
    if (!c) return
    const t = c.currentTime
    const osc = c.createOscillator()
    const filter = c.createBiquadFilter()
    const gain = c.createGain()

    osc.type = 'sawtooth'
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(1500, t)
    filter.Q.value = 5

    osc.frequency.setValueAtTime(520, t)
    osc.frequency.linearRampToValueAtTime(900, t + 0.1)
    osc.frequency.linearRampToValueAtTime(430, t + 0.38)

    envelope(gain, t, 0.055, 0.42)
    osc.connect(filter).connect(gain).connect(c.destination)
    osc.start(t)
    osc.stop(t + 0.45)
  }

  function mrrp() {
    const c = ensure()
    if (!c) return
    const t = c.currentTime
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(640, t)
    osc.frequency.linearRampToValueAtTime(760, t + 0.06)
    osc.frequency.linearRampToValueAtTime(480, t + 0.18)
    envelope(gain, t, 0.05, 0.2, 0.01)
    osc.connect(gain).connect(c.destination)
    osc.start(t)
    osc.stop(t + 0.22)
  }

  function purr() {
    const c = ensure()
    if (!c) return
    const dur = 1.3
    const t = c.currentTime

    const buffer = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

    const noise = c.createBufferSource()
    noise.buffer = buffer

    const lowpass = c.createBiquadFilter()
    lowpass.type = 'lowpass'
    lowpass.frequency.value = 420

    const amp = c.createGain()
    amp.gain.value = 0.45

    const lfo = c.createOscillator()
    const lfoGain = c.createGain()
    lfo.frequency.value = 24
    lfoGain.gain.value = 0.45
    lfo.connect(lfoGain).connect(amp.gain)

    const out = c.createGain()
    envelope(out, t, 0.045, dur, 0.1)

    noise.connect(lowpass).connect(amp).connect(out).connect(c.destination)
    noise.start(t)
    noise.stop(t + dur)
    lfo.start(t)
    lfo.stop(t + dur)
  }

  function crunch() {
    const c = ensure()
    if (!c) return
    const start = c.currentTime
    for (let i = 0; i < 4; i++) {
      const dur = 0.06
      const t = start + i * 0.11 + Math.random() * 0.03
      const buffer = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate)
      const data = buffer.getChannelData(0)
      for (let j = 0; j < data.length; j++) {
        data[j] = (Math.random() * 2 - 1) * (1 - j / data.length)
      }
      const src = c.createBufferSource()
      src.buffer = buffer
      const hp = c.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = 900
      const gain = c.createGain()
      envelope(gain, t, 0.05, dur, 0.005)
      src.connect(hp).connect(gain).connect(c.destination)
      src.start(t)
      src.stop(t + dur)
    }
  }

  function chirp() {
    const c = ensure()
    if (!c) return
    const t = c.currentTime
    ;[[880, 0], [1180, 0.09]].forEach(([freq, delay]) => {
      const osc = c.createOscillator()
      const gain = c.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(freq, t + delay)
      osc.frequency.exponentialRampToValueAtTime(freq * 1.25, t + delay + 0.07)
      envelope(gain, t + delay, 0.045, 0.1, 0.008)
      osc.connect(gain).connect(c.destination)
      osc.start(t + delay)
      osc.stop(t + delay + 0.12)
    })
  }

  function sleepTone() {
    const c = ensure()
    if (!c) return
    const t = c.currentTime
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(520, t)
    osc.frequency.exponentialRampToValueAtTime(300, t + 0.5)
    envelope(gain, t, 0.04, 0.55, 0.05)
    osc.connect(gain).connect(c.destination)
    osc.start(t)
    osc.stop(t + 0.6)
  }

  function toggleMute() {
    muted = !muted
    localStorage.setItem('cat-muted', muted ? '1' : '0')
    return muted
  }

  return {
    unlock: ensure,
    meow,
    mrrp,
    purr,
    crunch,
    chirp,
    sleepTone,
    toggleMute,
    isMuted: () => muted,
  }
})()

/* ---------- 状态持久化 ---------- */

function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem('cat-state') || 'null')
    if (!saved) return
    const minutes = Math.max(0, (Date.now() - (saved.savedAt || Date.now())) / 60000)
    S.hunger = clamp(saved.hunger - minutes * 0.9)
    S.mood = clamp(saved.mood - minutes * 0.3)
  } catch {
    /* 存档坏了就用默认值 */
  }
}

function persist() {
  try {
    localStorage.setItem('cat-state', JSON.stringify({
      hunger: S.hunger,
      mood: S.mood,
      savedAt: Date.now(),
    }))
  } catch {
    /* ignore */
  }
}

/* ---------- 状态切换 ---------- */

function setState(name) {
  token++
  S.name = name
  petEl.className = `state-${name}`
  document.body.dataset.state = name
}

function tempState(name, ms, next = 'idle') {
  const my = ++token
  S.name = name
  petEl.className = `state-${name}`
  document.body.dataset.state = name
  setTimeout(() => {
    if (my === token) setState(next)
  }, ms)
}

function say(text, ms = 2200) {
  bubbleEl.textContent = text
  bubbleEl.classList.add('show')
  clearTimeout(bubbleTimer)
  bubbleTimer = setTimeout(() => bubbleEl.classList.remove('show'), ms)
}

/* ---------- 漫游 ---------- */

function scheduleWalk(delay) {
  clearTimeout(walkTimer)
  const wait = delay ?? (30000 + Math.random() * 40000)
  walkTimer = setTimeout(tryWalk, wait)
}

function tryWalk() {
  if (S.name !== 'idle' || S.hunger < 20) {
    scheduleWalk()
    return
  }
  startWalk()
}

function startWalk() {
  if (walking || S.name !== 'idle') return
  walking = true
  const dir = Math.random() < 0.5 ? -1 : 1
  setState('walk')
  petEl.classList.toggle('flip', dir < 0)
  api.walk(dir)
}

function stopWalk() {
  if (!walking) return
  walking = false
  api.walkStop()
  petEl.classList.remove('flip')
  if (S.name === 'walk') setState('idle')
  scheduleWalk()
}

api.onWalkEnd(() => {
  if (!walking) return
  walking = false
  petEl.classList.remove('flip')
  if (S.name === 'walk') setState('idle')
  scheduleWalk()
})

/* ---------- 互动 ---------- */

function feed() {
  if (walking) stopWalk()
  const wasSleeping = S.name === 'sleep'
  S.hunger = clamp(S.hunger + 35)
  S.mood = clamp(S.mood + 10)
  S.lastActive = Date.now()
  persist()

  Sound.crunch()
  say(pick(['好好吃～', '喵呜～', '再来一碗']))
  const my = ++token
  S.name = 'eat'
  petEl.className = 'state-eat'
  document.body.dataset.state = 'eat'

  setTimeout(() => {
    if (my !== token) return
    Sound.chirp()
    const my2 = ++token
    S.name = 'happy'
    petEl.className = 'state-happy'
    document.body.dataset.state = 'happy'
    setTimeout(() => {
      if (my2 === token) setState('idle')
    }, 1400)
  }, wasSleeping ? 2200 : 4200)
}

function pet() {
  if (walking) stopWalk()
  S.lastActive = Date.now()

  if (S.name === 'sleep') {
    setState('idle')
    Sound.meow()
    say('喵？')
    return
  }

  S.mood = clamp(S.mood + 6)
  persist()
  if (Math.random() < 0.55) Sound.meow()
  else Sound.purr()
  say(pick(['喵～', '呼噜呼噜…', '再摸一下嘛']))
  tempState('happy', 2200)
}

function toggleSleep() {
  if (walking) stopWalk()
  S.lastActive = Date.now()
  if (S.name === 'sleep') {
    setState('idle')
    Sound.meow()
    say('醒了～')
  } else {
    setState('sleep')
    Sound.sleepTone()
    say('晚安…')
  }
}

api.onAction((name) => {
  if (name === 'feed') feed()
  else if (name === 'pet') pet()
  else if (name === 'toggle-sleep') toggleSleep()
  else if (name === 'toggle-mute') {
    const muted = Sound.toggleMute()
    say(muted ? '已静音' : '声音开啦')
  }
})

/* ---------- 点击穿透：按像素判断鼠标是否真的在猫身上 ---------- */

function buildMask(img) {
  const canvas = document.createElement('canvas')
  canvas.width = MASK_SIZE
  canvas.height = MASK_SIZE
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(img, 0, 0, MASK_SIZE, MASK_SIZE)
  return ctx.getImageData(0, 0, MASK_SIZE, MASK_SIZE).data
}

async function buildMasks() {
  await Promise.all(Object.values(IMG).map((img) => img.decode().catch(() => {})))
  for (const [name, img] of Object.entries(IMG)) {
    try {
      MASKS[name] = buildMask(img)
    } catch {
      /* 某张图取不到就退回矩形判断 */
    }
  }
}

function hitTest(clientX, clientY) {
  const rect = petEl.getBoundingClientRect()
  if (
    clientX < rect.left || clientX >= rect.right ||
    clientY < rect.top || clientY >= rect.bottom
  ) return false

  const mask = MASKS[S.name]
  if (!mask) return true

  let mx = Math.min(MASK_SIZE - 1, Math.floor(((clientX - rect.left) / rect.width) * MASK_SIZE))
  const my = Math.min(MASK_SIZE - 1, Math.floor(((clientY - rect.top) / rect.height) * MASK_SIZE))
  if (petEl.classList.contains('flip')) mx = MASK_SIZE - 1 - mx
  return mask[(my * MASK_SIZE + mx) * 4 + 3] > 24
}

function setIgnore(next) {
  if (next === ignoring) return
  ignoring = next
  api.setIgnore(next)
}

window.addEventListener('mousemove', (event) => {
  if (dragging) return
  setIgnore(!hitTest(event.clientX, event.clientY))
}, { passive: true })

document.addEventListener('mouseleave', () => {
  if (!dragging) setIgnore(true)
})

window.addEventListener('pointerdown', () => Sound.unlock(), { passive: true })

/* ---------- 拖动 ---------- */

petEl.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return
  if (!hitTest(event.clientX, event.clientY)) return

  if (walking) stopWalk()
  dragging = true
  dragMoved = false
  dragPointerId = event.pointerId
  dragStartX = event.screenX
  dragStartY = event.screenY

  try {
    petEl.setPointerCapture(event.pointerId)
  } catch {
    /* ignore */
  }

  api.dragStart({ x: event.screenX, y: event.screenY })
  event.preventDefault()
})

window.addEventListener('pointermove', (event) => {
  if (!dragging || event.pointerId !== dragPointerId) return

  if (!dragMoved) {
    const dx = event.screenX - dragStartX
    const dy = event.screenY - dragStartY
    if (Math.hypot(dx, dy) > 4) {
      dragMoved = true
      setState('drag')
      Sound.mrrp()
    }
  }
  if (!dragMoved) return

  pendingPoint = { x: event.screenX, y: event.screenY }
  if (!rafId) {
    rafId = requestAnimationFrame(() => {
      rafId = 0
      if (pendingPoint) {
        api.dragMove(pendingPoint)
        pendingPoint = null
      }
    })
  }
})

function endDrag(event) {
  if (!dragging) return
  if (event && event.pointerId !== undefined && event.pointerId !== dragPointerId) return

  const wasDrag = dragMoved
  dragging = false
  dragMoved = false
  dragPointerId = null

  api.dragEnd()
  S.lastActive = Date.now()
  if (wasDrag) setState('idle')
  else pet()
}

window.addEventListener('pointerup', endDrag)
window.addEventListener('pointercancel', endDrag)
window.addEventListener('blur', () => {
  if (dragging) endDrag()
})

/* ---------- 右键菜单 ---------- */

window.addEventListener('contextmenu', (event) => {
  event.preventDefault()
  if (!hitTest(event.clientX, event.clientY)) return
  if (walking) stopWalk()
  api.openMenu()
})

window.addEventListener('dragstart', (event) => event.preventDefault())

/* ---------- 定时行为 ---------- */

setInterval(() => {
  const asleep = S.name === 'sleep'
  S.hunger = clamp(S.hunger - (asleep ? 0.05 : 0.3))
  S.mood = clamp(S.mood - 0.08)
  if (!asleep && S.name !== 'walk' && S.hunger < 28 && Math.random() < 0.5) {
    say('喵…有点饿了', 2600)
  }
}, 20000)

setInterval(() => {
  if (S.name === 'idle' && Date.now() - S.lastActive > 3 * 60000) {
    setState('sleep')
  }
}, 15000)

setInterval(persist, 15000)
window.addEventListener('beforeunload', persist)

/* ---------- 启动 ---------- */

restore()
setState('idle')
buildMasks()
scheduleWalk(20000 + Math.random() * 20000)
