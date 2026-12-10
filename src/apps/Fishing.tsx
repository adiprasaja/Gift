import { useEffect, useRef, useState } from 'react'
import { earn } from '../stickers'
import { setIntensity, snd } from '../audio'
import { useGame } from '../store'
import { gameNow } from '../settings'

// Mancing bareng Kakek Laut.
//  1. tahan → meteran tenaga naik-turun, lepas → kail terlempar (makin jauh, ikannya makin besar)
//  2. ikan di bawah air melihat umpan, mendekat, menggigit-gigit dulu (jangan ketuk!)
//  3. pelampung tenggelam "!" → ketuk cepat
//  4. tarik-ulur: tahan untuk menggulung, lepas saat ikan meronta supaya senar tidak putus
// Cerita: Si Emas (ikan legenda) membawa gulungan film di siripnya. Dia baru mau makan
// umpan udang spesial dari Kakek, yang diberikan setelah dua tangkapan pemanasan.

const W = 480
const H = 270
const WY = 96 // permukaan air
const FLOOR = 250
const TIP: [number, number] = [132, 30] // ujung joran saat diam

type Mode = 'intro' | 'aim' | 'charge' | 'fly' | 'sink' | 'wait' | 'bite' | 'fight' | 'caught' | 'miss'
type SpId = 'teri' | 'badut' | 'buntal' | 'kakap' | 'bot' | 'emas'
interface Sp {
  id: SpId
  name: string
  color: string
  belly: string
  zone: [number, number]
  depth: [number, number]
  size: number
  str: number // kekuatan meronta
  cm: [number, number]
  note: string
}
const SPECIES: Sp[] = [
  { id: 'teri', name: 'Ikan Teri', color: '#9fc9e6', belly: '#e6f4ff', zone: [150, 300], depth: [118, 170], size: 0.6, str: 0.55, cm: [5, 9], note: 'kecil tapi lincah. kesukaan Choco.' },
  { id: 'badut', name: 'Ikan Badut', color: '#ff8a3d', belly: '#fff3e6', zone: [210, 380], depth: [140, 210], size: 0.8, str: 0.8, cm: [8, 13], note: 'oranye bergaris putih, kayak Choco versi laut.' },
  { id: 'buntal', name: 'Ikan Buntal', color: '#e9cf7a', belly: '#fff6d8', zone: [190, 430], depth: [180, 236], size: 0.9, str: 0.7, cm: [12, 20], note: 'kalau kaget langsung menggembung. lucu!' },
  { id: 'kakap', name: 'Kakap Merah', color: '#e0505e', belly: '#ffd9dc', zone: [320, 470], depth: [160, 235], size: 1.15, str: 1.05, cm: [30, 48], note: 'tangkapan besar! kakek sampai tepuk tangan.' },
  { id: 'bot', name: 'Sepatu Bot', color: '#7a5236', belly: '#5a3a22', zone: [236, 266], depth: [242, 242], size: 0.9, str: 0.15, cm: [38, 38], note: 'hah? siapa yang buang sepatu ke laut…' },
  { id: 'emas', name: 'Si Emas', color: '#ffc93c', belly: '#fff1b8', zone: [380, 470], depth: [140, 220], size: 1.5, str: 1.35, cm: [72, 80], note: 'ikan legenda desa. ada gulungan film nyangkut di siripnya!' },
]
const spOf = (id: SpId) => SPECIES.find((s) => s.id === id)!

const BOOK_KEY = 'gift-fishbook'
const BITE_WINDOW = 1.8 // detik untuk mengetuk setelah tanda "!"
function readBook(): Partial<Record<SpId, number>> {
  try {
    return JSON.parse(localStorage.getItem(BOOK_KEY) || '{}')
  } catch {
    return {}
  }
}
function saveCatch(id: SpId, cm: number) {
  const b = readBook()
  const isNew = !(id in b)
  b[id] = Math.max(b[id] ?? 0, cm)
  try {
    localStorage.setItem(BOOK_KEY, JSON.stringify(b))
  } catch {
    // tidak wajib
  }
  return isNew
}

interface Fish {
  sp: Sp
  x: number
  y: number
  vx: number
  ty: number
  flee: number
  puff: number
}
interface State {
  mode: Mode
  t: number
  power: number
  hx: number
  hy: number
  hdepth: number
  fish: Fish[]
  hunter: Fish | null
  nibbles: number
  nextNibble: number
  dip: number
  biteWin: number
  warned: boolean // ketukan terlalu cepat sudah diperingatkan (per lemparan)
  hold: boolean
  d: number // jarak ikan (1 = di kail, 0 = sampai dermaga)
  tension: number
  fstate: 'calm' | 'warn' | 'pull'
  ftimer: number
  caught: number
  special: boolean // umpan udang spesial
  last: { sp: Sp; cm: number; isNew: boolean } | null
  why: string
  hint: string
  splash: { x: number; y: number; t: number }[]
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a)

function spawn(): Fish[] {
  const plan: [SpId, number][] = [
    ['teri', 3],
    ['badut', 2],
    ['buntal', 1],
    ['kakap', 2],
    ['bot', 1],
    ['emas', 1],
  ]
  const out: Fish[] = []
  for (const [id, n] of plan) {
    const sp = spOf(id)
    for (let i = 0; i < n; i++) {
      const y = rnd(...sp.depth)
      out.push({ sp, x: rnd(...sp.zone), y, ty: y, vx: id === 'bot' ? 0 : (Math.random() < 0.5 ? -1 : 1) * rnd(8, 18), flee: 0, puff: 0 })
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// gambar

function drawFish(c: CanvasRenderingContext2D, f: { sp: Sp; puff?: number }, x: number, y: number, dir: number, t: number, s = 1) {
  const sp = f.sp
  c.save()
  c.translate(x, y)
  c.scale(dir < 0 ? -s : s, s)
  if (sp.id === 'bot') {
    c.fillStyle = sp.color
    c.fillRect(-6, -14, 10, 17)
    c.fillRect(-6, -1, 18, 8)
    c.fillStyle = sp.belly
    c.fillRect(-6, 5, 18, 2)
    c.fillRect(-6, -14, 10, 2)
    c.restore()
    return
  }
  const k = sp.size
  const puff = sp.id === 'buntal' ? (f.puff ?? 0) : 0
  const L = 12 * k
  const R = 6 * k * (1 + puff * 0.9)
  const wag = Math.sin(t * 10) * 3 * k
  // ekor
  c.fillStyle = sp.id === 'emas' ? '#ff9f1c' : sp.color
  c.beginPath()
  c.moveTo(-L + 2, 0)
  c.lineTo(-L - 7 * k, -5 * k + wag)
  c.lineTo(-L - 7 * k, 5 * k + wag)
  c.closePath()
  c.fill()
  // badan
  if (sp.id === 'emas') {
    const g = c.createLinearGradient(0, -R, 0, R)
    g.addColorStop(0, '#ffe27a')
    g.addColorStop(0.5, '#ffc93c')
    g.addColorStop(1, '#e89a1c')
    c.fillStyle = g
  } else c.fillStyle = sp.color
  c.beginPath()
  c.ellipse(0, 0, L, R, 0, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = sp.belly
  c.beginPath()
  c.ellipse(1, R * 0.35, L * 0.75, R * 0.45, 0, 0, Math.PI * 2)
  c.fill()
  if (sp.id === 'badut') {
    c.fillStyle = '#fff'
    for (const sx of [-4, 4]) c.fillRect(sx * k - 1.5, -R * 0.9, 3 * k, R * 1.8)
  }
  if (sp.id === 'buntal' && puff > 0.3) {
    c.fillStyle = '#b8964a'
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      c.fillRect(Math.cos(a) * (L + 1) - 1, Math.sin(a) * (R + 1) - 1, 2, 2)
    }
  }
  // sirip atas
  c.fillStyle = sp.id === 'emas' ? '#ff9f1c' : sp.color
  c.beginPath()
  c.moveTo(-3 * k, -R + 1)
  c.lineTo(3 * k, -R - 5 * k)
  c.lineTo(6 * k, -R + 2)
  c.fill()
  // mata
  const e = Math.max(0.8, k * 0.8)
  c.fillStyle = '#fff'
  c.beginPath()
  c.arc(L * 0.55, -R * 0.2, 2.6 * e, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = '#2b1d1a'
  c.beginPath()
  c.arc(L * 0.6, -R * 0.2, 1.4 * e, 0, Math.PI * 2)
  c.fill()
  if (sp.id === 'emas') {
    // gulungan film nyangkut di sirip + kilau
    c.fillStyle = '#3a3a44'
    c.beginPath()
    c.arc(1 * k, -R - 4 * k, 4.5, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#c9ccd6'
    c.fillRect(1 * k - 1, -R - 4 * k - 1, 2, 2)
    const tw = (Math.sin(t * 5) + 1) / 2
    c.fillStyle = `rgba(255,255,255,${0.4 + tw * 0.6})`
    c.fillRect(L * 0.1, -R * 0.6, 2, 2)
    c.fillRect(-L * 0.4, R * 0.1, 2, 2)
  }
  c.restore()
}

function drawScene(c: CanvasRenderingContext2D, s: State, clock: number) {
  // langit
  const sky = c.createLinearGradient(0, 0, 0, WY)
  sky.addColorStop(0, '#8fd0ff')
  sky.addColorStop(1, '#ffe9f0')
  c.fillStyle = sky
  c.fillRect(0, 0, W, WY)
  c.fillStyle = 'rgba(255,236,170,.9)'
  c.beginPath()
  c.arc(420, 30, 14, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = 'rgba(255,255,255,.85)'
  for (let i = 0; i < 3; i++) {
    const x = ((i * 170 + clock * (5 + i * 2)) % (W + 80)) - 40
    const y = 18 + i * 14
    c.beginPath()
    c.ellipse(x, y, 20, 6, 0, 0, Math.PI * 2)
    c.ellipse(x + 12, y - 4, 12, 6, 0, 0, Math.PI * 2)
    c.fill()
  }
  // pulau jauh
  c.fillStyle = '#8acb5c'
  c.beginPath()
  c.ellipse(330, WY, 50, 11, 0, Math.PI, 0)
  c.fill()
  c.fillStyle = '#6fae49'
  c.beginPath()
  c.ellipse(345, WY - 9, 7, 12, 0, 0, Math.PI * 2)
  c.fill()
  // air: makin dalam makin gelap
  const sea = c.createLinearGradient(0, WY, 0, H)
  sea.addColorStop(0, '#6fd0e6')
  sea.addColorStop(0.5, '#3e9cc4')
  sea.addColorStop(1, '#2a6c9c')
  c.fillStyle = sea
  c.fillRect(0, WY, W, H - WY)
  // sinar matahari menembus air
  c.fillStyle = 'rgba(255,255,255,.06)'
  for (let i = 0; i < 5; i++) {
    const x = 160 + i * 70 + Math.sin(clock * 0.6 + i) * 10
    c.beginPath()
    c.moveTo(x, WY)
    c.lineTo(x + 18, WY)
    c.lineTo(x - 20, FLOOR)
    c.lineTo(x - 50, FLOOR)
    c.fill()
  }
  // dasar pasir + batu + rumput laut
  c.fillStyle = '#e8d29a'
  c.beginPath()
  c.moveTo(0, FLOOR)
  for (let x = 0; x <= W; x += 20) c.lineTo(x, FLOOR + Math.sin(x * 0.05) * 3)
  c.lineTo(W, H)
  c.lineTo(0, H)
  c.fill()
  c.fillStyle = '#7d8c99'
  c.beginPath()
  c.ellipse(200, FLOOR + 2, 16, 8, 0, Math.PI, 0)
  c.fill()
  c.beginPath()
  c.ellipse(430, FLOOR + 2, 22, 10, 0, Math.PI, 0)
  c.fill()
  c.strokeStyle = '#4caf6a'
  c.lineWidth = 3
  for (const [x, h] of [
    [170, 30],
    [178, 22],
    [300, 34],
    [310, 26],
    [455, 28],
  ]) {
    c.beginPath()
    c.moveTo(x, FLOOR)
    c.quadraticCurveTo(x + Math.sin(clock * 1.5 + x) * 6, FLOOR - h / 2, x + Math.sin(clock * 1.2 + x) * 4, FLOOR - h)
    c.stroke()
  }
  // gelembung
  c.fillStyle = 'rgba(255,255,255,.45)'
  for (let i = 0; i < 9; i++) {
    const x = (i * 53 + 130) % W
    const y = FLOOR - ((clock * (12 + i * 2) + i * 30) % (FLOOR - WY))
    c.fillRect(x + Math.sin(clock * 2 + i) * 2, y, 2, 2)
  }
  for (const f of s.fish) drawFish(c, f, f.x, f.y, f.vx === 0 ? 1 : f.vx, clock + f.x, 1)
  // permukaan berombak
  c.fillStyle = 'rgba(255,255,255,.7)'
  for (let x = 0; x < W; x += 6) c.fillRect(x, WY - 1 + Math.sin(x * 0.08 + clock * 2.4) * 1.4, 4, 2)
  c.fillStyle = 'rgba(255,255,255,.35)'
  for (let i = 0; i < 10; i++) c.fillRect(((i * 61 + clock * 10) % (W + 30)) - 15, WY + 8 + ((i * 23) % 40), 12, 2)
  // dermaga
  c.fillStyle = '#8a5a3b'
  for (const x of [10, 48, 86]) c.fillRect(x, 84, 6, FLOOR - 84)
  c.fillStyle = '#b98252'
  c.fillRect(0, 80, 104, 9)
  c.fillStyle = '#9a6a42'
  for (let x = 0; x < 104; x += 13) c.fillRect(x, 80, 1, 9)
  // ember (berisi tangkapan)
  c.fillStyle = '#5d8fc4'
  c.fillRect(4, 68, 12, 12)
  c.fillStyle = '#7fb0e0'
  c.fillRect(3, 66, 14, 3)
  if (s.caught > 0) {
    c.fillStyle = '#ff8a3d'
    c.fillRect(7, 63, 3, 4)
    if (s.caught > 1) c.fillRect(11, 62, 3, 5)
  }
  // Kakek duduk (topi kuning)
  c.fillStyle = '#4f7fa8'
  c.fillRect(22, 62, 16, 18)
  c.fillStyle = '#5c5248'
  c.fillRect(34, 76, 10, 5)
  c.fillRect(40, 80, 4, 12)
  c.fillStyle = '#d9a77f'
  c.beginPath()
  c.arc(30, 54, 9, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = '#e8e2d8'
  c.fillRect(23, 58, 14, 4)
  c.fillStyle = '#f2c14e'
  c.fillRect(17, 45, 26, 4)
  c.fillRect(23, 38, 14, 8)
  c.fillStyle = '#2b1d1a'
  c.fillRect(32, 52, 2, 2)
  // adek kecil berdiri memegang joran
  const lean = s.mode === 'charge' ? -3 - s.power * 3 : s.mode === 'fight' ? 2 + s.tension * 2 : 0
  c.save()
  c.translate(76 + lean, 0)
  c.fillStyle = '#fff'
  c.fillRect(-5, 76, 4, 4)
  c.fillRect(2, 76, 4, 4)
  c.fillStyle = '#f6b9c8'
  c.beginPath()
  c.moveTo(-8, 76)
  c.lineTo(9, 76)
  c.lineTo(5, 58)
  c.lineTo(-4, 58)
  c.fill()
  c.fillStyle = '#fbe3e8'
  c.fillRect(-4, 56, 9, 8)
  c.fillStyle = '#4a2c20'
  c.beginPath()
  c.arc(0, 47, 10, 0, Math.PI * 2)
  c.fill()
  c.fillRect(-10, 46, 4, 14)
  c.fillStyle = '#f6d2b8'
  c.beginPath()
  c.arc(1.5, 49, 7.5, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = '#4a2c20'
  c.fillRect(-6, 40, 14, 4)
  c.fillStyle = '#2b1d1a'
  c.fillRect(4, 48, 2, 2)
  c.fillStyle = 'rgba(255,120,150,.5)'
  c.fillRect(4, 52, 3, 2)
  c.restore()
}

// ujung joran: ditarik ke belakang saat ancang-ancang, melengkung saat menarik ikan
function tipOf(s: State): [number, number] {
  if (s.mode === 'charge') return [TIP[0] - 30 - s.power * 30, TIP[1] - 6]
  if (s.mode === 'fight') {
    const bend = 8 + s.tension * 22
    return [TIP[0] + bend * 0.6, TIP[1] + bend]
  }
  return TIP
}

// ---------------------------------------------------------------------------

export default function Fishing({ story, onDone }: { story: boolean; onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [mode, setMode] = useState<Mode>('intro')
  const [, setTick] = useState(0)
  const [book, setBook] = useState(false)
  const st = useRef<State>({
    mode: 'intro',
    t: 0,
    power: 0,
    hx: 0,
    hy: 0,
    hdepth: 0,
    fish: spawn(),
    hunter: null,
    nibbles: 0,
    nextNibble: 0,
    dip: 0,
    biteWin: 1.8,
    warned: false,
    hold: false,
    d: 1,
    tension: 0,
    fstate: 'calm',
    ftimer: 0,
    caught: 0,
    special: !story,
    last: null,
    why: '',
    hint: '',
    splash: [],
  })

  // hanya di mode dev: bot tes bisa membaca/mengatur keadaan permainan
  if (import.meta.env.DEV) Object.assign(window, { __fish: st.current })
  const go = (m: Mode) => {
    st.current.mode = m
    st.current.t = 0
    setMode(m)
  }

  const scare = (f: Fish) => {
    f.flee = 1.6
    f.vx = (f.x > st.current.hx ? 1 : -1) * 70
    if (f.sp.id === 'buntal') f.puff = 1
  }
  const pickHunter = () => {
    const s = st.current
    const near = s.fish.filter((f) => {
      if (f.flee > 0) return false
      if (f.sp.id === 'emas' && !s.special) return false
      if (f.sp.id === 'bot') return Math.abs(f.x - s.hx) < 30 && s.hdepth > 200
      return Math.abs(f.x - s.hx) < 120 && s.hx >= f.sp.zone[0] - 40 && s.hx <= f.sp.zone[1] + 40
    })
    if (!near.length) return null
    // Si Emas paling lapar kalau sudah ada umpan udang dan kailnya cukup jauh
    const emas = near.find((f) => f.sp.id === 'emas')
    if (emas && s.hx > 360) return emas
    const boot = near.find((f) => f.sp.id === 'bot')
    if (boot && Math.random() < 0.6) return boot
    const fish = near.filter((f) => f.sp.id !== 'bot')
    if (!fish.length) return null
    fish.sort((a, b) => Math.hypot(a.x - s.hx, a.y - s.hy) - Math.hypot(b.x - s.hx, b.y - s.hy))
    return fish[Math.random() < 0.7 ? 0 : Math.min(1, fish.length - 1)]
  }

  // tanda "!": bunyi + getar 100 ms, jendela ketuk 1,8 detik
  const biteNow = (s: typeof st.current) => {
    snd.bite()
    try {
      navigator.vibrate?.(100)
    } catch {
      // getar tidak wajib
    }
    s.biteWin = BITE_WINDOW
    go('bite')
  }
  const press = (down: boolean) => {
    const s = st.current
    s.hold = down
    if (down) {
      if (s.mode === 'aim') {
        s.power = 0
        go('charge')
      } else if (s.mode === 'bite') {
        snd.reel()
        s.d = 1
        s.tension = 0.15
        s.fstate = 'calm'
        s.ftimer = rnd(0.9, 1.6)
        go('fight')
      } else if (s.mode === 'wait' && s.hunter && s.nibbles > 0) {
        if (!s.warned) {
          // ketukan terlalu cepat pertama: hanya peringatan, ikannya tetap di sana
          s.warned = true
          snd.pop()
          s.hint = 'eits, belum! tunggu sampai muncul tanda "!" ya'
        } else {
          // berikutnya: ikannya kaget dan pergi, tapi kail tetap di air (ikan lain datang)
          snd.bad()
          scare(s.hunter)
          s.hunter = null
          s.t = 0
          s.hint = 'ikannya kaget. tunggu tanda "!" dulu, baru ketuk'
        }
      }
    } else if (s.mode === 'charge') {
      s.hx = 150 + s.power * 315
      s.hdepth = rnd(130, 240)
      s.hint = ''
      snd.whoosh()
      go('fly')
    }
  }

  const resetCast = () => {
    const s = st.current
    s.warned = false
    s.hunter = null
    s.nibbles = 0
    s.dip = 0
    s.hold = false
    s.splash = []
    s.fish.forEach((f) => {
      f.flee = 0
      f.puff = 0
    })
    if (s.fish.filter((f) => f.sp.id !== 'bot').length < 6) s.fish = spawn()
    go('aim')
  }

  useEffect(() => {
    const c = canvas.current!.getContext('2d')!
    const dpr = Math.min(devicePixelRatio, 2)
    canvas.current!.width = W * dpr
    canvas.current!.height = H * dpr
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    ;(c as CanvasRenderingContext2D & { fontVariantLigatures?: string }).fontVariantLigatures = 'none'
    let raf = 0
    let last = gameNow()
    let clock = 0
    let shown = ''

    const step = (dt: number) => {
      const s = st.current
      s.t += dt
      // ikan berenang di zonanya
      for (const f of s.fish) {
        if (f === s.hunter && (s.mode === 'wait' || s.mode === 'bite' || s.mode === 'fight')) continue
        if (f.vx === 0) continue
        f.flee = Math.max(0, f.flee - dt)
        f.puff = Math.max(0, f.puff - dt * 0.4)
        f.x += f.vx * dt
        f.y += (f.ty - f.y) * dt * 0.8
        if (f.flee <= 0) {
          if (f.x < f.sp.zone[0]) f.vx = Math.abs(f.vx)
          if (f.x > f.sp.zone[1]) f.vx = -Math.abs(f.vx)
          if (Math.abs(f.vx) > 20) f.vx *= 1 - dt * 1.5
          if (Math.random() < dt * 0.3) f.ty = rnd(...f.sp.depth)
        }
      }
      if (s.mode === 'charge') s.power = 0.5 - 0.5 * Math.cos(s.t * 2.6)
      if (s.mode === 'fly' && s.t > 0.55) {
        snd.splash()
        s.splash.push({ x: s.hx, y: WY, t: 0 })
        s.hy = WY + 4
        go('sink')
      }
      if (s.mode === 'sink') {
        s.hy = Math.min(s.hdepth, s.hy + dt * 90)
        if (s.hy >= s.hdepth) {
          s.hunter = pickHunter()
          s.nibbles = 0
          s.nextNibble = rnd(0.5, 1.1)
          if (!s.hunter)
            s.hint =
              s.hx > 360 && !s.special
                ? 'Si Emas cuma melirik… dia mau umpan udang spesial'
                : s.hx < 200
                  ? 'di pinggir sepi. coba lempar lebih jauh'
                  : 'belum ada yang lewat. tunggu sebentar…'
          go('wait')
        }
      }
      if (s.mode === 'wait') {
        const h = s.hunter
        if (!h) {
          if (s.t > 2.5) {
            s.hunter = pickHunter()
            s.nibbles = 0
            s.t = 0
            if (s.hunter) s.hint = ''
            else if (s.hx > 360 && !s.special) {
              snd.bad()
              s.why = 'Si Emas tidak mau umpan biasa. tangkap dua ikan dulu, nanti kakek kasih umpan udang.'
              go('miss')
            }
          }
        } else if (h.sp.id === 'bot') {
          if (s.t > 1.4) {
            biteNow(s)
          }
        } else {
          const gx = s.hx + (h.x < s.hx ? -10 : 10) * h.sp.size
          const dx = gx - h.x
          const dy = s.hy - h.y
          const dist = Math.hypot(dx, dy)
          if (dist > 3) {
            const v = h.sp.id === 'emas' ? 28 : 36
            h.x += (dx / dist) * Math.min(dist, v * dt)
            h.y += (dy / dist) * Math.min(dist, v * dt)
            if (Math.abs(dx) > 1) h.vx = dx > 0 ? 10 : -10
          } else {
            h.vx = s.hx > h.x ? 10 : -10
            s.nextNibble -= dt
            if (s.nextNibble <= 0) {
              const total = h.sp.id === 'emas' ? 3 : 1 + Math.floor(Math.random() * 3)
              if (s.nibbles < total) {
                s.nibbles++
                s.dip = 0.18
                snd.pop()
                h.x += h.vx > 0 ? 3 : -3
                s.nextNibble = rnd(0.6, 1.2)
              } else biteNow(s)
            } else if (s.dip <= 0) {
              // mundur sedikit di antara gigitan
              h.x -= (h.vx > 0 ? 1 : -1) * dt * 6
            }
          }
        }
      }
      s.dip = Math.max(0, s.dip - dt)
      if (s.mode === 'bite' && s.t > s.biteWin) {
        snd.bad()
        s.why = s.hunter?.sp.id === 'bot' ? 'kailnya lepas dari… sesuatu.' : 'umpannya dicuri. ketuk begitu tanda "!" muncul'
        if (s.hunter && s.hunter.sp.id !== 'bot') scare(s.hunter)
        go('miss')
      }
      if (s.mode !== 'fight') setIntensity(s.mode === 'bite' ? 0.4 : 0.12)
      if (s.mode === 'fight') {
        const h = s.hunter!
        const sp = h.sp
        s.ftimer -= dt
        if (s.ftimer <= 0) {
          if (s.fstate === 'calm') {
            s.fstate = 'warn'
            s.ftimer = 0.5
          } else if (s.fstate === 'warn') {
            s.fstate = 'pull'
            s.ftimer = rnd(0.6, 1.1) * (0.8 + sp.str * 0.3)
            snd.splash()
          } else {
            s.fstate = 'calm'
            s.ftimer = rnd(1.2, 2.2) / (0.8 + sp.str * 0.3)
          }
        }
        if (sp.id === 'bot') s.fstate = 'calm'
        const pull = s.fstate === 'pull'
        if (s.hold) {
          s.d -= (pull ? 0.04 : 0.24 / Math.sqrt(sp.size)) * dt
          s.tension += (pull ? 0.95 * sp.str : 0.16) * dt
        } else {
          s.tension -= 0.6 * dt
          s.d += (pull ? 0.1 * sp.str : 0.015) * dt
        }
        s.tension = Math.max(0, s.tension)
        setIntensity(0.35 + s.tension * 0.65)
        if (s.hold && Math.random() < dt * 7) snd.reel()
        // ikan ditarik ke arah dermaga
        const tx = 108 + (s.hx - 108) * s.d
        const ty = WY + 8 + (s.hdepth - WY - 8) * Math.min(1, s.d)
        const shake = pull ? Math.sin(s.t * 40) * 4 : Math.sin(s.t * 6) * 1.5
        h.x = tx + shake
        h.y = ty + (pull ? Math.cos(s.t * 33) * 3 : 0)
        h.vx = pull ? (Math.sin(s.t * 9) > 0 ? 10 : -10) : -10
        if (sp.id === 'buntal' && pull) h.puff = 1
        if (pull && h.y < WY + 22 && Math.random() < dt * 10) s.splash.push({ x: h.x, y: WY, t: 0 })
        if (s.tension >= 1) {
          snd.bad()
          s.why = 'senarnya putus! lepaskan saat ikannya meronta (tanda "!!" merah)'
          scare(h)
          go('miss')
        } else if (s.d >= 1.3) {
          snd.bad()
          s.why = 'ikannya kabur jauh. gulung terus saat dia tenang, ya'
          scare(h)
          go('miss')
        } else if (s.d <= 0) {
          const cm = Math.round(rnd(...sp.cm))
          const isNew = saveCatch(sp.id, cm)
          s.last = { sp, cm, isNew }
          s.fish = s.fish.filter((f) => f !== h)
          s.hunter = null
          s.hold = false
          if (sp.id !== 'bot') {
            s.caught++
            useGame.getState().addTreat(1)
            const fish = useGame.getState().stats.fish + 1
            useGame.getState().stat({ fish })
            if (fish >= 10) earn('fish10')
          }
          snd.splash()
          setTimeout(() => (sp.id === 'emas' || isNew ? snd.fanfare() : snd.good()), 220)
          go('caught')
        }
      }
      s.splash = s.splash.filter((p) => (p.t += dt) < 0.6)
    }

    const frame = (now: number) => {
      const real = Math.min((now - last) / 1000, 0.4)
      last = now
      clock += real
      // langkah kecil supaya fisika tetap stabil walau fps rendah
      const n = Math.max(1, Math.ceil(real / 0.03))
      for (let i = 0; i < n; i++) step(real / n)
      const s = st.current
      const key = `${s.fstate}|${!!s.hunter}|${s.hint}`
      if (key !== shown) {
        shown = key
        setTick((x) => x + 1)
      }
      drawScene(c, s, clock)
      const [tx, ty] = tipOf(s)
      // joran
      c.strokeStyle = '#5a3a22'
      c.lineWidth = 3
      c.beginPath()
      c.moveTo(86, 64)
      c.quadraticCurveTo((86 + tx) / 2 - 4, (64 + ty) / 2 - 8 + (s.mode === 'fight' ? s.tension * 10 : 0), tx, ty)
      c.stroke()
      // senar, pelampung, kail
      let bx = 0
      let by = 0
      if (s.mode === 'fly') {
        const k = Math.min(1, s.t / 0.55)
        bx = tx + (s.hx - tx) * k
        by = ty + (WY - ty) * k - Math.sin(k * Math.PI) * 60
      } else if (s.mode === 'sink' || s.mode === 'wait' || s.mode === 'bite' || s.mode === 'fight') {
        bx = s.mode === 'fight' && s.hunter ? s.hunter.x : s.hx
        by = WY
      }
      if (bx) {
        const tense = s.mode === 'fight' ? s.tension : 0
        c.strokeStyle = tense > 0.75 ? '#ff5b6e' : tense > 0.45 ? '#ffd166' : 'rgba(255,255,255,.9)'
        c.lineWidth = 1
        c.beginPath()
        c.moveTo(tx, ty)
        c.quadraticCurveTo((tx + bx) / 2, Math.max(ty, by) + 20 * (1 - tense), bx, by - 4)
        c.stroke()
        if (s.mode !== 'fly') {
          const hy = s.mode === 'fight' && s.hunter ? s.hunter.y : s.hy
          c.strokeStyle = 'rgba(255,255,255,.5)'
          c.beginPath()
          c.moveTo(bx, by + 4)
          c.lineTo(bx, hy)
          c.stroke()
          if (s.mode !== 'fight') {
            c.strokeStyle = '#c9ccd6'
            c.lineWidth = 1.5
            c.beginPath()
            c.arc(bx - 2, hy, 3, 0, Math.PI)
            c.stroke()
            c.fillStyle = s.special ? '#ff8fa3' : '#c98a5a'
            c.fillRect(bx - 6, hy - 1, 3, 3)
          }
        }
        if (s.mode !== 'fight') {
          const sinkY = s.mode === 'bite' ? 7 + Math.sin(s.t * 30) * 2 : s.dip > 0 ? 3 : Math.sin(clock * 2.5) * 1.2
          const fy = by + sinkY
          c.fillStyle = '#ffffff'
          c.fillRect(bx - 4, fy - 9, 8, 6)
          c.fillStyle = '#e0324b'
          c.fillRect(bx - 4, fy - 3, 8, 6)
          c.strokeStyle = 'rgba(255,255,255,.6)'
          c.lineWidth = 1
          const r = ((clock * 14) % 18) + 6
          c.beginPath()
          c.ellipse(bx, by + 4, r, r * 0.3, 0, 0, Math.PI * 2)
          c.stroke()
          if (s.mode === 'bite') {
            c.fillStyle = '#ffd166'
            c.strokeStyle = '#3b2a4a'
            c.lineWidth = 3
            c.font = '700 34px "Baloo 2", system-ui, sans-serif'
            c.textAlign = 'center'
            c.strokeText('!', bx, fy - 16)
            c.fillText('!', bx, fy - 16)
          }
        }
      }
      // cipratan
      for (const p of s.splash) {
        c.fillStyle = `rgba(255,255,255,${1 - p.t / 0.6})`
        for (let i = -2; i <= 2; i++) c.fillRect(p.x + i * 5 * (1 + p.t * 2), p.y - Math.sin((p.t / 0.6) * Math.PI) * (10 - Math.abs(i) * 2), 3, 3)
      }
      c.font = '700 10px "Baloo 2", system-ui, sans-serif'
      // meteran tenaga
      if (s.mode === 'charge') {
        c.fillStyle = 'rgba(36,26,69,.8)'
        c.fillRect(140, 108, 160, 16)
        const g = c.createLinearGradient(142, 0, 298, 0)
        g.addColorStop(0, '#7ad68c')
        g.addColorStop(0.6, '#ffd166')
        g.addColorStop(1, '#ff6b8a')
        c.fillStyle = g
        c.fillRect(142, 110, 156 * s.power, 12)
        c.fillStyle = '#fff'
        c.font = '700 11px "Baloo 2", system-ui, sans-serif'
        c.textAlign = 'left'
        c.fillText(s.power > 0.8 ? 'jauh sekali!' : s.power > 0.5 ? 'jauh' : 'dekat', 146, 104)
        c.fillStyle = 'rgba(255,255,255,.8)'
        c.fillRect(150 + s.power * 315 - 1, WY - 8, 2, 8)
      }
      // tarik-ulur: bilah tegangan + jarak
      if (s.mode === 'fight') {
        c.fillStyle = 'rgba(36,26,69,.82)'
        c.fillRect(150, 8, 200, 38)
        c.fillStyle = '#fff'
        c.textAlign = 'left'
        c.fillText('tegangan senar', 156, 19)
        c.textAlign = 'right'
        c.fillText(`jarak ${Math.max(0, Math.round(s.d * 100))}%`, 344, 19)
        c.fillStyle = 'rgba(255,255,255,.15)'
        c.fillRect(156, 23, 188, 8)
        c.fillStyle = 'rgba(255,91,110,.45)'
        c.fillRect(156 + 188 * 0.75, 23, 188 * 0.25, 8)
        c.fillStyle = s.tension > 0.75 ? '#ff5b6e' : s.tension > 0.45 ? '#ffd166' : '#7ad68c'
        c.fillRect(156, 23, 188 * Math.min(1, s.tension), 8)
        c.fillStyle = 'rgba(255,255,255,.15)'
        c.fillRect(156, 36, 188, 4)
        c.fillStyle = '#8fd3ff'
        c.fillRect(156, 36, 188 * Math.max(0, Math.min(1, 1 - s.d)), 4)
        const h = s.hunter
        if (h && s.fstate !== 'calm') {
          c.fillStyle = s.fstate === 'pull' ? '#ff5b6e' : '#ffd166'
          c.strokeStyle = '#3b2a4a'
          c.lineWidth = 3
          c.font = '700 22px "Baloo 2", system-ui, sans-serif'
          c.textAlign = 'center'
          const tag = s.fstate === 'pull' ? '!!' : '!'
          c.strokeText(tag, h.x, h.y - 14)
          c.fillText(tag, h.x, h.y - 14)
        }
      }
      if (s.mode === 'caught' && s.last) {
        c.fillStyle = 'rgba(255,248,236,.94)'
        c.fillRect(150, 14, 180, 104)
        c.strokeStyle = '#3b2a4a'
        c.lineWidth = 3
        c.strokeRect(150, 14, 180, 104)
        c.fillStyle = 'rgba(255,209,102,.35)'
        c.beginPath()
        c.arc(240, 66, 36 + Math.sin(clock * 3) * 3, 0, Math.PI * 2)
        c.fill()
        const id = s.last.sp.id
        const big = id === 'emas' ? 1.5 : id === 'bot' ? 2.4 : 2.6 / Math.max(1, s.last.sp.size)
        drawFish(c, { sp: s.last.sp }, 240, 68 + Math.sin(clock * 4) * 3, 1, clock, big)
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    const kd = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault()
        if (!e.repeat) press(true)
      }
    }
    const ku = (e: KeyboardEvent) => e.code === 'Space' && press(false)
    window.addEventListener('keydown', kd)
    window.addEventListener('keyup', ku)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('keydown', kd)
      window.removeEventListener('keyup', ku)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const s = st.current
  const last = s.last
  const gotEmas = last?.sp.id === 'emas'
  const giveBait = story && !s.special && s.caught >= 2
  const status =
    mode === 'aim'
      ? 'tahan, lalu lepas untuk melempar'
      : mode === 'charge'
        ? 'lepas!'
        : mode === 'wait' || mode === 'sink'
          ? s.hint || (s.hunter ? 'ada yang mendekat… jangan ketuk dulu' : 'tunggu…')
          : mode === 'bite'
            ? 'SEKARANG! ketuk!'
            : mode === 'fight'
              ? s.fstate === 'pull'
                ? 'dia meronta! LEPAS!'
                : s.fstate === 'warn'
                  ? 'awas, mau meronta…'
                  : 'tahan untuk menggulung'
              : ''
  const bk = readBook()
  return (
    <div className="fish">
      <div className="fish-hud">
        <span>
          {story ? (s.special ? 'target: Si Emas ★' : `pemanasan ${Math.min(s.caught, 2)}/2`) : `buku ikan ${Object.keys(bk).length}/${SPECIES.length}`}
          {s.special && story && <i className="fish-bait"> · umpan udang</i>}
        </span>
        <span className={'fish-status' + (mode === 'bite' || s.fstate === 'pull' ? ' hot' : '')}>{status}</span>
        <button className="fish-book-btn" onClick={() => setBook(true)}>
          buku ikan
        </button>
      </div>
      <canvas
        ref={canvas}
        className="fish-canvas"
        style={{ aspectRatio: `${W} / ${H}` }}
        onPointerDown={(e) => {
          e.preventDefault()
          ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
          press(true)
        }}
        onPointerUp={() => press(false)}
        onPointerCancel={() => press(false)}
      />
      {mode === 'intro' && (
        <div className="fish-card">
          <b>Mancing bareng Kakek</b>
          <ol className="fish-steps">
            <li>
              <b>tahan</b> lalu <b>lepas</b> untuk melempar. makin jauh, ikannya makin besar
            </li>
            <li>ikan menggigit-gigit dulu. tunggu tanda "!", baru ketuk</li>
            <li>
              <b>tahan</b> untuk menggulung, <b>lepas</b> saat ikan meronta "!!" supaya senar tidak putus
            </li>
          </ol>
          {story && <p>Si Emas berenang jauh di tengah laut. pemanasan dulu: tangkap dua ikan.</p>}
          <button className="px-btn primary" onClick={() => go('aim')}>
            mulai mancing
          </button>
        </div>
      )}
      {mode === 'miss' && (
        <div className="fish-card low">
          <b>Coba lagi, kamu pasti bisa!</b>
          <p>{s.why}</p>
          <button className="px-btn primary" autoFocus onClick={resetCast}>
            lempar lagi
          </button>
        </div>
      )}
      {mode === 'caught' && last && (
        <div className="fish-card low">
          <b>
            dapat {last.sp.name}!{last.isNew && <i className="fish-new">baru!</i>}
          </b>
          <p>
            {last.sp.id !== 'bot' && <>{last.cm} cm · </>}
            {last.sp.note}
          </p>
          {last.sp.id !== 'bot' && <p className="fish-treat">+1 camilan kucing untuk Choco & Cotton</p>}
          {giveBait && <p className="fish-gift">Kakek memberimu umpan udang spesial. lempar sejauh-jauhnya ke tempat Si Emas!</p>}
          {story && gotEmas ? (
            <button className="px-btn primary" onClick={onDone}>
              tunjukkan ke Kakek ♥
            </button>
          ) : (
            <button
              className="px-btn primary"
              onClick={() => {
                if (giveBait) s.special = true
                resetCast()
              }}
            >
              {giveBait ? 'pasang umpan udang' : 'lempar lagi'}
            </button>
          )}
        </div>
      )}
      {book && (
        <div className="fish-bookpage" role="dialog" aria-label="buku ikan">
          <div className="fish-bookhead">
            <b>Buku Ikan</b>
            <button className="px-btn primary" onClick={() => setBook(false)}>
              tutup
            </button>
          </div>
          <div className="fish-bookgrid">
            {SPECIES.map((sp) => (
              <div key={sp.id} className={'fish-entry' + (sp.id in bk ? '' : ' unknown')}>
                <FishIcon sp={sp} known={sp.id in bk} />
                <b>{sp.id in bk ? sp.name : '???'}</b>
                <span>{sp.id in bk ? (sp.id === 'bot' ? 'ketemu' : `terbesar ${bk[sp.id]} cm`) : 'belum ditemukan'}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function FishIcon({ sp, known }: { sp: Sp; known: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!.getContext('2d')!
    c.clearRect(0, 0, 80, 48)
    drawFish(c, { sp }, 40, 26, 1, 0, sp.id === 'emas' ? 1.5 : sp.id === 'bot' ? 1.6 : 1.9 / Math.max(1, sp.size))
    if (!known) {
      // siluet untuk yang belum ditemukan
      c.globalCompositeOperation = 'source-in'
      c.fillStyle = 'rgba(59,42,74,.35)'
      c.fillRect(0, 0, 80, 48)
      c.globalCompositeOperation = 'source-over'
    }
  }, [sp, known])
  return <canvas ref={ref} width={80} height={48} className="fish-icon" />
}
