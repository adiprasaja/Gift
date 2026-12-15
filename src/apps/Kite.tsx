import { useEffect, useRef, useState } from 'react'
import { snd } from '../audio'
import { useGame, KITE0 } from '../store'
import { gameNow } from '../settings'
import { earnExtra } from '../stickers'
import { festAdd } from '../festival'
import { earnBonus } from '../econ'
import { dayKey } from '../rng'

// C7 — Layang-layang Dek Bintang (Fase 4). Arah Galih: tanpa hukuman.
//  tahan = TARIK senar: layangan naik (sudut naik, senar sedikit memendek), senar makin tegang
//  lepas = ULUR senar: senar memanjang, layangan melayang ikut angin, tegang mereda
//  Terlalu tegang → layangan turun pelan ke pasir, langsung bisa diterbangkan lagi. Hati kertas yang sudah
//  terkumpul TIDAK hilang. Tidak ada waktu: terbang sampai pemain menekan "selesai".
// Hadiah: 10 ✿ (kantong bonus) tiap 4 hati kertas (maks 3 per hari), motif layangan (dipakai layangan Dek Bintang di pantai).

const W = 480
const H = 270
const AX = 92 // pegangan senar (tangan pemain)
const AY = 228
const GROUND = 236

export interface Motif {
  id: string
  name: string
  need: number // total hati kertas untuk membuka
  c: [string, string, string] // badan, belahan, ekor
}
export const MOTIFS: Motif[] = [
  { id: 'klasik', name: 'Klasik', need: 0, c: ['#ff6b6b', '#ffd166', '#ff8fab'] },
  { id: 'pelangi', name: 'Pelangi', need: 6, c: ['#8fd3ff', '#ffb3c7', '#b8f2c9'] },
  { id: 'ikan', name: 'Ikan Koi', need: 15, c: ['#ff9b5c', '#fff1d6', '#ff6b6b'] },
  { id: 'bintang', name: 'Bintang Malam', need: 30, c: ['#5a5fb0', '#ffe08a', '#c9c2ff'] },
]
export const motifOf = (id: string) => MOTIFS.find((m) => m.id === id) ?? MOTIFS[0]

type Mode = 'intro' | 'fly' | 'down' | 'end'
interface Heart {
  x: number
  y: number
  t: number
  gold: boolean
  got: number // >0: sedang beranimasi terkumpul
}
interface State {
  mode: Mode
  t: number
  th: number // sudut elevasi (rad)
  L: number // panjang senar
  T: number // tegang 0..1
  hold: boolean
  aim: number // arah kemudi dari posisi jari (-1..1)
  x: number
  y: number
  fall: number // detik sejak mulai turun
  hearts: Heart[]
  got: number // hati kertas terbang ini
  gust: number // sisa detik hembusan
  nextGust: number
  falls: number
  pop: { x: number; y: number; t: number }[]
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a)
function spawnHeart(): Heart {
  // hanya di tempat yang bisa dijangkau senar (sudut 22°-74°, panjang 90-225)
  const a = rnd(0.38, 1.29)
  const r = rnd(95, 222)
  return { x: AX + Math.cos(a) * r, y: AY - Math.sin(a) * r, t: rnd(0, 6), gold: Math.random() < 0.12, got: 0 }
}
// angin: kekuatan 0..1 berubah pelan + hembusan sesekali (terlihat dari garis-garis angin)
function windAt(t: number, gust: number) {
  return Math.min(1, Math.max(0.12, 0.5 + 0.28 * Math.sin(t * 0.23) + 0.14 * Math.sin(t * 0.71 + 1.3) + (gust > 0 ? 0.3 : 0)))
}

export default function Kite({ onClose }: { onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const kite = useGame((g) => g.kite ?? KITE0)
  const [mode, setMode] = useState<Mode>('intro')
  const [result, setResult] = useState<{ got: number; coins: number; motif: Motif | null; sticker: boolean } | null>(null)
  const st = useRef<State>({ mode: 'intro', t: 0, th: 0.5, L: 120, T: 0, hold: false, aim: 0, x: 0, y: 0, fall: 0, hearts: [spawnHeart(), spawnHeart(), spawnHeart(), spawnHeart()], got: 0, gust: 0, nextGust: 6, falls: 0, pop: [] })
  if (import.meta.env.DEV || import.meta.env.VITE_HOOKS === '1') Object.assign(window, { __kite: st.current })
  const go = (m: Mode) => {
    st.current.mode = m
    setMode(m)
  }
  const motif = motifOf(kite.motif)

  useEffect(() => {
    const cv = canvas.current!
    const c = cv.getContext('2d')!
    const dpr = Math.min(devicePixelRatio, 2)
    cv.width = W * dpr
    cv.height = H * dpr
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    let last = gameNow()
    let raf = 0
    let clock = 0
    const frame = () => {
      raf = requestAnimationFrame(frame)
      const now = gameNow()
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
      last = now
      clock += dt
      const s = st.current
      step(s, dt, clock)
      draw(c, s, clock, motifOf(useGame.getState().kite?.motif ?? 'klasik'))
    }
    frame()
    return () => cancelAnimationFrame(raf)
  }, [])

  function step(s: State, dt: number, clock: number) {
    s.t += dt
    s.gust -= dt
    if (s.t > s.nextGust) {
      s.gust = rnd(1.6, 2.6)
      s.nextGust = s.t + rnd(6, 10)
    }
    const w = windAt(clock, s.gust)
    for (const h of s.hearts) {
      h.t += dt
      if (h.got > 0) h.got += dt
      else h.x += w * 4 * dt * Math.sin(h.t * 0.4)
    }
    s.hearts = s.hearts.filter((h) => h.got < 0.6)
    while (s.hearts.length < 4) s.hearts.push(spawnHeart())
    s.pop = s.pop.filter((p) => (p.t += dt) < 0.8)
    if (s.mode === 'fly') {
      if (s.hold) {
        // tarik: naik, senar sedikit memendek, tegang naik (lebih cepat saat angin kencang)
        s.th += (0.55 + w * 0.5) * dt
        s.L -= 26 * dt
        s.T += (0.16 + 0.42 * w) * dt
      } else {
        // ulur: senar memanjang, sudut mendekati keseimbangan angin, tegang mereda
        s.L += 38 * dt
        const eq = 0.3 + w * 0.55
        s.th += (eq - s.th) * (1 - Math.exp(-0.9 * dt))
        s.T -= 0.34 * dt
      }
      // kemudi halus dari posisi jari: condong kiri/kanan
      s.th += s.aim * 0.35 * dt
      s.th = Math.min(1.36, Math.max(0.2, s.th))
      s.L = Math.min(228, Math.max(70, s.L))
      s.T = Math.max(0, s.T)
      const sway = Math.sin(clock * 1.7) * 3 * (0.5 + w)
      s.x = AX + Math.cos(s.th) * s.L + sway
      s.y = AY - Math.sin(s.th) * s.L + Math.cos(clock * 2.3) * 2
      for (const h of s.hearts) {
        if (h.got === 0 && Math.hypot(h.x - s.x, h.y - s.y) < 17) {
          h.got = 0.001
          s.got += h.gold ? 2 : 1
          s.pop.push({ x: h.x, y: h.y, t: 0 })
          snd.pop()
          if (s.got % 5 === 0) snd.sparkle()
        }
      }
      if (s.T >= 1) {
        // terlalu tegang: turun pelan, tanpa kehilangan apa pun
        s.fall = 0
        s.falls++
        s.hold = false
        go('down')
        snd.whoosh()
      }
    } else if (s.mode === 'down') {
      s.fall += dt
      s.T = Math.max(0, s.T - 0.6 * dt)
      const k = Math.min(1, s.fall / 2.2)
      s.x += (Math.sin(s.fall * 5) * 18 + 10) * dt
      s.y += (GROUND - 10 - s.y) * (1 - Math.exp(-1.6 * dt)) + k * 2 * dt
    } else if (s.mode === 'intro') {
      s.x = AX + Math.cos(0.4) * 70
      s.y = GROUND - 8
    }
  }

  const launch = () => {
    const s = st.current
    s.th = 0.45
    s.L = 100
    s.T = 0
    s.hold = false
    go('fly')
    snd.whoosh()
  }
  const finish = () => {
    const s = st.current
    const g = useGame.getState()
    const k = g.kite ?? KITE0
    const today = dayKey()
    const dayCoins = k.day === today ? k.dayCoins : 0
    const coins = Math.max(0, Math.min(3 - dayCoins, Math.floor(s.got / 4)))
    const total = k.total + s.got
    const newMotif = MOTIFS.find((m) => m.need > k.total && m.need <= total) ?? null
    useGame.setState({ kite: { ...k, total, best: Math.max(k.best, s.got), day: today, dayCoins: dayCoins + coins, plays: k.plays + 1 } })
    const pay = coins ? earnBonus(coins * 10) : 0 // kantong bonus: 10 ✿ per 4 hati kertas (maks 3× per hari)
    const sticker = s.got >= 12 && earnExtra('layang12', true)
    if (s.got >= 3) festAdd('layang')
    setResult({ got: s.got, coins: pay, motif: newMotif, sticker })
    go('end')
    snd.fanfare()
  }
  const press = (on: boolean, e?: React.PointerEvent) => {
    const s = st.current
    if (s.mode === 'down' && on) return launch()
    if (s.mode !== 'fly') return
    s.hold = on
    if (on && e) {
      const r = (e.target as HTMLElement).getBoundingClientRect()
      const fx = (e.clientX - r.left) / r.width
      s.aim = fx < 0.33 ? 0.6 : fx > 0.75 ? -0.6 : 0 // kiri = condong naik, kanan = condong melandai
    }
    if (!on) s.aim = 0
  }
  // keyboard: spasi = tarik
  useEffect(() => {
    const dn = (e: KeyboardEvent) => e.code === 'Space' && (e.preventDefault(), press(true))
    const up = (e: KeyboardEvent) => e.code === 'Space' && press(false)
    addEventListener('keydown', dn)
    addEventListener('keyup', up)
    return () => {
      removeEventListener('keydown', dn)
      removeEventListener('keyup', up)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const s = st.current
  const unlocked = MOTIFS.filter((m) => m.need <= kite.total)
  return (
    <div className="fish kite">
      <div className="fish-hud">
        <span>hati kertas {s.got}</span>
        <span className="fish-status">{mode === 'fly' ? 'tahan = tarik · lepas = ulur' : mode === 'down' ? 'layangan turun pelan… ketuk untuk terbangkan lagi' : 'layang-layang Dek Bintang'}</span>
        {mode === 'fly' || mode === 'down' ? (
          <button className="fish-book-btn" onClick={finish}>
            selesai
          </button>
        ) : (
          <span />
        )}
      </div>
      <canvas
        ref={canvas}
        className="fish-canvas"
        style={{ aspectRatio: `${W} / ${H}` }}
        onPointerDown={(e) => {
          e.preventDefault()
          ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
          press(true, e)
        }}
        onPointerUp={() => press(false)}
        onPointerCancel={() => press(false)}
      />
      {mode === 'intro' && (
        <div className="fish-card">
          <b>Layang-layang Dek Bintang</b>
          <ol className="fish-steps">
            <li>
              <b>tahan</b> untuk menarik senar: layangan naik, senar makin tegang
            </li>
            <li>
              <b>lepas</b> untuk mengulur: layangan melayang ikut angin
            </li>
            <li>ambil hati kertas di langit. kalau terlalu tegang, layangan turun pelan — terbangkan lagi saja</li>
          </ol>
          <MotifRow unlocked={unlocked} cur={motif.id} total={kite.total} />
          <button className="px-btn primary" onClick={launch}>
            terbangkan
          </button>
        </div>
      )}
      {mode === 'end' && result && (
        <div className="fish-card">
          <b>{result.got ? `${result.got} hati kertas!` : 'terbang santai'}</b>
          <p>
            {result.coins ? `Dek Bintang membagi hadiahnya: +${result.coins} ✿` : result.got >= 4 ? 'terbangnya cantik! Dek Bintang ikut senang.' : 'kumpulkan 4 hati kertas, Dek Bintang suka membagi kelopak'}
          </p>
          {result.motif && <p className="fish-gift">motif baru terbuka: {result.motif.name}!</p>}
          {result.sticker && <p className="fish-gift">stiker baru: Layang Tinggi 🪁</p>}
          <MotifRow unlocked={unlocked} cur={motif.id} total={kite.total} />
          <div className="kite-row">
            <button className="px-btn" onClick={onClose}>
              tutup
            </button>
            <button
              className="px-btn primary"
              onClick={() => {
                st.current.got = 0
                setResult(null)
                launch()
              }}
            >
              terbang lagi
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function MotifRow({ unlocked, cur, total }: { unlocked: Motif[]; cur: string; total: number }) {
  const next = MOTIFS.find((m) => m.need > total)
  return (
    <div className="kite-motifs" role="group" aria-label="motif layangan">
      {unlocked.map((m) => (
        <button
          key={m.id}
          className={cur === m.id ? 'on' : ''}
          aria-pressed={cur === m.id}
          onClick={() => {
            const g = useGame.getState()
            useGame.setState({ kite: { ...(g.kite ?? KITE0), motif: m.id } })
            snd.pop()
          }}
        >
          <i style={{ background: `linear-gradient(135deg, ${m.c[0]} 50%, ${m.c[1]} 50%)` }} />
          {m.name}
        </button>
      ))}
      {next && <small>motif berikutnya: {next.name} ({total}/{next.need} hati kertas)</small>}
    </div>
  )
}

// ---------------------------------------------------------------------------
// gambar (gaya kartun lembut, sama dengan mini game lain)

function heartPath(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.beginPath()
  c.moveTo(x, y + r * 0.9)
  c.bezierCurveTo(x - r * 1.4, y - r * 0.1, x - r * 0.7, y - r * 1.2, x, y - r * 0.45)
  c.bezierCurveTo(x + r * 0.7, y - r * 1.2, x + r * 1.4, y - r * 0.1, x, y + r * 0.9)
  c.closePath()
}

function draw(c: CanvasRenderingContext2D, s: State, clock: number, m: Motif) {
  const w = windAt(clock, s.gust)
  // langit sore pantai
  const sky = c.createLinearGradient(0, 0, 0, 200)
  sky.addColorStop(0, '#9fd8ff')
  sky.addColorStop(1, '#ffeef2')
  c.fillStyle = sky
  c.fillRect(0, 0, W, H)
  c.fillStyle = 'rgba(255,240,190,.95)'
  c.beginPath()
  c.arc(410, 46, 16, 0, Math.PI * 2)
  c.fill()
  // awan
  c.fillStyle = 'rgba(255,255,255,.9)'
  for (let i = 0; i < 4; i++) {
    const x = ((i * 150 + clock * (4 + w * 10 + i)) % (W + 120)) - 60
    const y = 30 + i * 22
    c.beginPath()
    c.ellipse(x, y, 26, 8, 0, 0, Math.PI * 2)
    c.ellipse(x + 16, y - 5, 15, 7, 0, 0, Math.PI * 2)
    c.fill()
  }
  // garis angin (lebih banyak saat hembusan)
  c.strokeStyle = `rgba(255,255,255,${0.35 + (s.gust > 0 ? 0.35 : 0)})`
  c.lineWidth = 1.5
  c.lineCap = 'round'
  const n = s.gust > 0 ? 9 : 4
  for (let i = 0; i < n; i++) {
    const y = 40 + ((i * 37) % 150)
    const x = ((i * 97 + clock * (60 + w * 120)) % (W + 80)) - 40
    c.beginPath()
    c.moveTo(x, y)
    c.quadraticCurveTo(x + 14, y - 3, x + 28 + w * 16, y)
    c.stroke()
  }
  // laut & pasir
  c.fillStyle = '#7fd3ea'
  c.fillRect(0, 196, W, 26)
  c.fillStyle = 'rgba(255,255,255,.7)'
  for (let i = 0; i < 6; i++) c.fillRect(((i * 90 + clock * 12) % (W + 40)) - 20, 204 + (i % 3) * 5, 22, 2)
  c.fillStyle = '#f6e4b8'
  c.beginPath()
  c.moveTo(0, 222)
  for (let x = 0; x <= W; x += 24) c.lineTo(x, 220 + Math.sin(x * 0.04) * 2)
  c.lineTo(W, H)
  c.lineTo(0, H)
  c.fill()
  // hati kertas
  for (const h of s.hearts) {
    const k = h.got > 0 ? 1 + h.got * 1.6 : 1
    const a = h.got > 0 ? Math.max(0, 1 - h.got / 0.6) : 1
    const bob = Math.sin(h.t * 1.8) * 3
    c.globalAlpha = a
    heartPath(c, h.x, h.y + bob, 8 * k)
    c.fillStyle = h.gold ? '#ffd166' : '#ff8fab'
    c.fill()
    c.strokeStyle = h.gold ? '#c99a2e' : '#e0607e'
    c.lineWidth = 1.5
    c.stroke()
    c.globalAlpha = 1
  }
  for (const p of s.pop) {
    c.strokeStyle = `rgba(255,143,171,${1 - p.t / 0.8})`
    c.lineWidth = 2
    c.beginPath()
    c.arc(p.x, p.y, 8 + p.t * 30, 0, Math.PI * 2)
    c.stroke()
  }
  // pemain & Dek Bintang
  const person = (x: number, top: string, h: number) => {
    c.fillStyle = top
    c.beginPath()
    c.roundRect(x - 6, GROUND - h, 12, h * 0.55, 4)
    c.fill()
    c.fillStyle = '#f2c9a8'
    c.beginPath()
    c.arc(x, GROUND - h - 5, 6, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#3b2a22'
    c.beginPath()
    c.arc(x, GROUND - h - 7, 6, Math.PI, Math.PI * 2)
    c.fill()
    c.fillStyle = '#4a78a0'
    c.fillRect(x - 5, GROUND - h * 0.45, 4, h * 0.45)
    c.fillRect(x + 1, GROUND - h * 0.45, 4, h * 0.45)
  }
  person(AX - 6, '#fbd3df', 26)
  person(AX - 28, '#f2b05a', 20)
  // senar: melengkung kalau kendur, lurus kalau tegang
  const sag = (1 - Math.min(1, s.T * 1.2)) * 26
  const tc = s.T > 0.75 ? '#ff7b7b' : s.T > 0.45 ? '#ffb347' : 'rgba(255,255,255,.95)'
  c.strokeStyle = tc
  c.lineWidth = 1.4
  c.beginPath()
  c.moveTo(AX, AY)
  c.quadraticCurveTo((AX + s.x) / 2, (AY + s.y) / 2 + sag, s.x, s.y + 6)
  c.stroke()
  // layangan (belah ketupat + ekor pita)
  const tilt = s.mode === 'down' ? Math.sin(s.fall * 6) * 0.6 : Math.sin(clock * 1.6) * 0.12 - (s.hold ? 0.1 : 0)
  c.save()
  c.translate(s.x, s.y)
  c.rotate(tilt)
  c.strokeStyle = m.c[2]
  c.lineWidth = 2
  c.beginPath()
  c.moveTo(0, 16)
  for (let i = 1; i <= 6; i++) c.lineTo(Math.sin(clock * 5 + i) * 4 - i * 2 * w, 16 + i * 6)
  c.stroke()
  for (let i = 1; i <= 3; i++) {
    c.fillStyle = i % 2 ? m.c[1] : m.c[0]
    c.beginPath()
    c.ellipse(Math.sin(clock * 5 + i * 2) * 4 - i * 4 * w, 16 + i * 12, 3.5, 2, 0.6, 0, Math.PI * 2)
    c.fill()
  }
  c.fillStyle = m.c[0]
  c.beginPath()
  c.moveTo(0, -18)
  c.lineTo(13, 0)
  c.lineTo(0, 16)
  c.lineTo(-13, 0)
  c.closePath()
  c.fill()
  c.fillStyle = m.c[1]
  c.beginPath()
  c.moveTo(0, -18)
  c.lineTo(13, 0)
  c.lineTo(0, 0)
  c.closePath()
  c.fill()
  c.beginPath()
  c.moveTo(0, 16)
  c.lineTo(-13, 0)
  c.lineTo(0, 0)
  c.closePath()
  c.fill()
  c.strokeStyle = 'rgba(90,58,40,.65)'
  c.lineWidth = 1
  c.beginPath()
  c.moveTo(0, -18)
  c.lineTo(0, 16)
  c.moveTo(-13, 0)
  c.lineTo(13, 0)
  c.stroke()
  c.restore()
  // meteran tegang (bukan waktu): hijau → jingga → merah muda
  const bx = 14
  const by = 252
  c.fillStyle = 'rgba(255,255,255,.75)'
  c.beginPath()
  c.roundRect(bx - 2, by - 2, 104, 10, 5)
  c.fill()
  c.fillStyle = s.T > 0.75 ? '#ff7b7b' : s.T > 0.45 ? '#ffb347' : '#7ad68c'
  c.beginPath()
  c.roundRect(bx, by, Math.max(4, 100 * Math.min(1, s.T)), 6, 3)
  c.fill()
  c.fillStyle = '#5a3a28'
  c.font = '700 9px system-ui, sans-serif'
  c.fillText('tegang senar', bx + 108, by + 6)
  // arah & kekuatan angin
  c.fillText('angin', 14, 18)
  c.fillStyle = '#5d8fc4'
  c.beginPath()
  c.roundRect(46, 11, 10 + w * 50, 6, 3)
  c.fill()
}
