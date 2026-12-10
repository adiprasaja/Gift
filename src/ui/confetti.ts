// Konfeti kertas + pita + hati di atas semua layar (kanvas DOM, tanpa three.js).
// confetti({ x, y }) — x,y dalam 0..1 layar. Kanvas dibuat saat perlu dan dibuang setelah sepi.

type Kind = 'paper' | 'ribbon' | 'heart' | 'star'
interface P {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  vr: number
  tilt: number
  vt: number
  w: number
  h: number
  c: string
  k: Kind
  life: number
  max: number
}

const COLORS = ['#ff8fab', '#ffc857', '#bfe6ff', '#b8f2c9', '#ffffff', '#d64550', '#c7a6ff', '#ffdf8f']
let cv: HTMLCanvasElement | null = null
let cx: CanvasRenderingContext2D | null = null
let parts: P[] = []
let raf = 0
let last = 0

function ensure() {
  if (cv) return
  cv = document.createElement('canvas')
  cv.className = 'confetti-layer'
  Object.assign(cv.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '90' })
  document.body.appendChild(cv)
  cx = cv.getContext('2d')
  resize()
  window.addEventListener('resize', resize)
}
function resize() {
  if (!cv) return
  const d = Math.min(2, window.devicePixelRatio || 1)
  cv.width = innerWidth * d
  cv.height = innerHeight * d
  cx?.setTransform(d, 0, 0, d, 0, 0)
}
function drop() {
  cancelAnimationFrame(raf)
  raf = 0
  window.removeEventListener('resize', resize)
  cv?.remove()
  cv = null
  cx = null
}

function heart(c: CanvasRenderingContext2D, s: number) {
  c.beginPath()
  c.moveTo(0, s * 0.35)
  c.bezierCurveTo(-s, -s * 0.3, -s * 0.45, -s, 0, -s * 0.45)
  c.bezierCurveTo(s * 0.45, -s, s, -s * 0.3, 0, s * 0.35)
  c.fill()
}
function star(c: CanvasRenderingContext2D, s: number) {
  c.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const r = i % 2 ? s * 0.38 : s
    c.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  c.fill()
}

function frame(t: number) {
  raf = requestAnimationFrame(frame)
  const dt = Math.min(0.05, (t - (last || t)) / 1000)
  last = t
  const c = cx!
  c.clearRect(0, 0, innerWidth, innerHeight)
  const W = innerWidth
  const H = innerHeight
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]
    p.life += dt
    // gravitasi + hambatan udara; kertas melayang bergoyang
    const flutter = p.k === 'paper' || p.k === 'ribbon' ? Math.cos(p.tilt) : 0.6
    p.vy += (p.k === 'heart' ? 260 : 520) * dt
    p.vx *= 1 - 1.6 * dt
    p.vy *= 1 - (p.k === 'heart' ? 2.4 : 1.8) * dt
    p.x += (p.vx + Math.sin(p.tilt * 0.7) * 30) * dt
    p.y += p.vy * dt * (0.55 + 0.45 * Math.abs(flutter))
    p.r += p.vr * dt
    p.tilt += p.vt * dt
    const fade = Math.min(1, (p.max - p.life) / 0.6)
    if (p.life > p.max || p.y > H + 40 || p.x < -60 || p.x > W + 60) {
      parts.splice(i, 1)
      continue
    }
    c.save()
    c.globalAlpha = Math.max(0, fade)
    c.translate(p.x, p.y)
    c.rotate(p.r)
    c.fillStyle = p.c
    if (p.k === 'paper') {
      c.scale(1, Math.cos(p.tilt))
      c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h)
    } else if (p.k === 'ribbon') {
      c.scale(Math.cos(p.tilt * 0.6), 1)
      c.beginPath()
      c.moveTo(-p.w / 2, -p.h / 2)
      c.quadraticCurveTo(p.w, 0, -p.w / 2, p.h / 2)
      c.lineWidth = 3
      c.strokeStyle = p.c
      c.stroke()
    } else if (p.k === 'heart') heart(c, p.w)
    else star(c, p.w)
    c.restore()
  }
  if (!parts.length) drop()
}

export interface ConfettiOpts {
  x?: number
  y?: number
  n?: number
  spread?: number // radian
  power?: number
  up?: boolean // menyembur ke atas (default) atau jatuh dari atas
  kinds?: Kind[]
  colors?: string[]
}

export function confetti(o: ConfettiOpts = {}) {
  if (typeof window === 'undefined') return
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  ensure()
  const n = Math.round((o.n ?? 90) * (reduce ? 0.3 : 1))
  const kinds = o.kinds ?? ['paper', 'paper', 'paper', 'ribbon', 'heart', 'star']
  const colors = o.colors ?? COLORS
  const X = (o.x ?? 0.5) * innerWidth
  const Y = (o.y ?? 0.5) * innerHeight
  const spread = o.spread ?? Math.PI * 0.9
  const power = (o.power ?? 1) * Math.min(innerWidth, innerHeight) * 1.9
  for (let i = 0; i < n; i++) {
    const k = kinds[Math.floor(Math.random() * kinds.length)]
    let vx: number
    let vy: number
    let x = X
    let y = Y
    if (o.up === false) {
      // hujan dari atas layar
      x = Math.random() * innerWidth
      y = -20 - Math.random() * innerHeight * 0.4
      vx = (Math.random() - 0.5) * 120
      vy = 60 + Math.random() * 120
    } else {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * spread
      const v = power * (0.45 + Math.random() * 0.65)
      vx = Math.cos(a) * v
      vy = Math.sin(a) * v
    }
    const size = k === 'heart' ? 7 + Math.random() * 5 : k === 'star' ? 5 + Math.random() * 4 : 6 + Math.random() * 6
    parts.push({
      x,
      y,
      vx,
      vy,
      r: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 10,
      tilt: Math.random() * Math.PI * 2,
      vt: 6 + Math.random() * 8,
      w: size,
      h: size * (k === 'paper' ? 0.6 : 2.2),
      c: k === 'heart' ? (Math.random() < 0.7 ? '#ff6f91' : '#ff9fb5') : colors[Math.floor(Math.random() * colors.length)],
      k,
      life: 0,
      max: 2.6 + Math.random() * 1.6,
    })
  }
  if (!raf) {
    last = 0
    raf = requestAnimationFrame(frame)
  }
}

/** bersihkan segera (mis. pindah layar) */
export function clearConfetti() {
  parts = []
}
