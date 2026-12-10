import { useEffect, useRef, useState } from 'react'
import { StarRating } from '../ui/StarRating'
import { snd } from '../audio'
import type { CakeDesign, CakeTop } from '../store'
import { gameNow } from '../settings'

// Dapur Pak Roti: masak dari nol.
//   bahan  → pilih bahan sesuai resep (awas bahan iseng: cabai, garam, kopi)
//   kocok  → putar-putar adonan di mangkuk
//   oven / wajan / cetak → keluarkan tepat waktu, balik pancake, cetak cookies
//   hias   → pilih krim, taruh topping di mana saja
//   hasil  → bintang + komentar
// Cerita: kue ulang tahun "pesanan rahasia" (sebenarnya pesanan Galih). Desainnya disimpan
// dan muncul di meja ruang nonton.

type IngId = 'tepung' | 'telur' | 'gula' | 'susu' | 'mentega' | 'cokelat' | 'madu' | 'garam' | 'cabai' | 'kopi'
// mangkuk gula berisi gula batu (emoji 🍬 itu permen, bukan gula)
function SugarBowl() {
  return (
    <svg className="ing-svg" viewBox="0 0 32 32" width="1em" height="1em" aria-hidden>
      <rect x="9" y="6" width="6.5" height="6.5" rx="1.2" fill="#fff" stroke="#c9b9a6" strokeWidth="1" />
      <rect x="15.5" y="8" width="6.5" height="6.5" rx="1.2" fill="#fff" stroke="#c9b9a6" strokeWidth="1" />
      <rect x="12" y="11" width="6.5" height="6.5" rx="1.2" fill="#fffaf0" stroke="#c9b9a6" strokeWidth="1" />
      <path d="M4 15h24c0 7-5.5 12-12 12S4 22 4 15z" fill="#8ecae6" stroke="#3e6e86" strokeWidth="1.4" />
      <path d="M7 18.5h18" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" opacity="0.7" />
    </svg>
  )
}
const ING: Record<IngId, { name: string; icon: React.ReactNode; oops?: string }> = {
  tepung: { name: 'Tepung', icon: '🌾' },
  telur: { name: 'Telur', icon: '🥚' },
  gula: { name: 'Gula', icon: <SugarBowl /> },
  susu: { name: 'Susu', icon: '🥛' },
  mentega: { name: 'Mentega', icon: '🧈' },
  cokelat: { name: 'Cokelat', icon: '🍫' },
  madu: { name: 'Madu', icon: '🍯' },
  garam: { name: 'Garam', icon: '🧂', oops: 'garam? kuenya jadi asin, dong!' },
  cabai: { name: 'Cabai', icon: '🌶️', oops: 'cabai?! nanti kuenya pedas!' },
  kopi: { name: 'Kopi', icon: '☕', oops: 'itu kopinya Pak Roti, hehe' },
}
const PANTRY: IngId[] = ['tepung', 'cabai', 'telur', 'gula', 'kopi', 'susu', 'mentega', 'garam', 'cokelat', 'madu']

export type TopKind = 'stroberi' | 'krim' | 'cokelat' | 'taburan' | 'lilin' | 'hati' | 'blueberry'
const TOPS: Record<TopKind, { name: string; shape: string; color: string }> = {
  stroberi: { name: 'Stroberi', shape: 'berry', color: '#e0324b' },
  krim: { name: 'Krim', shape: 'swirl', color: '#fffaf2' },
  cokelat: { name: 'Cokelat', shape: 'chip', color: '#7a4a33' },
  blueberry: { name: 'Blueberry', shape: 'blue', color: '#4d5fb3' },
  hati: { name: 'Hati', shape: 'heart', color: '#ff6b8a' },
  taburan: { name: 'Taburan', shape: 'sprinkle', color: '#ffd166' },
  lilin: { name: 'Lilin', shape: 'candle', color: '#8ecae6' },
}

type Base = 'cake' | 'pancake' | 'cookie'
type Station = 'bahan' | 'kocok' | 'oven' | 'susun' | 'wajan' | 'cetak' | 'hias'
interface Frost {
  id: string
  name: string
  color: string
}
interface Recipe {
  id: string
  name: string
  blurb: string
  base: Base
  ing: Partial<Record<IngId, number>>
  steps: Station[]
  frosts: Frost[]
  tops: TopKind[]
  order: { who: string; text: string; frost?: string; need: Partial<Record<TopKind, number>> }
}
const RECIPES: Recipe[] = [
  {
    id: 'bolu',
    name: 'Bolu Ulang Tahun',
    blurb: 'bolu lembut dua tingkat',
    base: 'cake',
    ing: { tepung: 2, telur: 2, gula: 1, susu: 1 },
    steps: ['bahan', 'kocok', 'oven', 'susun', 'hias'],
    frosts: [
      { id: 'vanila', name: 'Vanila', color: '#fff6e8' },
      { id: 'stroberi', name: 'Stroberi', color: '#ffb3c7' },
      { id: 'cokelat', name: 'Ganache', color: '#7a4a33' },
      { id: 'matcha', name: 'Matcha', color: '#b5d99c' },
    ],
    tops: ['stroberi', 'krim', 'blueberry', 'hati', 'cokelat', 'taburan', 'lilin'],
    order: { who: 'pesanan rahasia', text: 'hias secantik mungkin. jangan lupa lilinnya!', need: { lilin: 1 } },
  },
  {
    id: 'pancake',
    name: 'Pancake Madu',
    blurb: 'tumpukan pancake empuk',
    base: 'pancake',
    ing: { tepung: 1, telur: 1, susu: 2, mentega: 1 },
    steps: ['bahan', 'kocok', 'wajan', 'hias'],
    frosts: [
      { id: 'madu', name: 'Madu', color: '#f2b84b' },
      { id: 'cokelat', name: 'Saus Cokelat', color: '#7a4a33' },
      { id: 'krim', name: 'Krim', color: '#fff6e8' },
    ],
    tops: ['stroberi', 'blueberry', 'krim', 'cokelat', 'taburan', 'hati'],
    order: { who: 'Dek Rara', text: 'pancake siram madu, pakai 3 stroberi', frost: 'madu', need: { stroberi: 3 } },
  },
  {
    id: 'cookies',
    name: 'Cookies Cokelat',
    blurb: 'cookies renyah aneka bentuk',
    base: 'cookie',
    ing: { tepung: 2, mentega: 1, gula: 1, cokelat: 2 },
    steps: ['bahan', 'kocok', 'cetak', 'oven', 'hias'],
    frosts: [
      { id: 'polos', name: 'Polos', color: '#e0ae72' },
      { id: 'pink', name: 'Icing Pink', color: '#ffb3c7' },
      { id: 'biru', name: 'Icing Biru', color: '#a9d8ff' },
      { id: 'putih', name: 'Icing Putih', color: '#fff6e8' },
    ],
    tops: ['hati', 'taburan', 'cokelat', 'blueberry', 'stroberi'],
    order: { who: 'Mas Bima', text: 'cookies icing pink, kasih hati', frost: 'pink', need: { hati: 2 } },
  },
]
const STEP_NAME: Record<Station, string> = { bahan: 'bahan', kocok: 'kocok', oven: 'panggang', susun: 'susun', wajan: 'wajan', cetak: 'cetak', hias: 'hias' }
// bahan yang harus ditimbang dulu (per takaran resep)
const WEIGH: Partial<Record<IngId, { per: number; unit: string }>> = {
  tepung: { per: 100, unit: 'g' },
  gula: { per: 50, unit: 'g' },
  susu: { per: 100, unit: 'ml' },
}
const POUR_OK = 0.15 // zona hijau lebar: ±15% dari target
const POUR_RATE = 50 // satuan per detik, tetap (tanpa percepatan)
const KOCOK_TAPS = 13
type Cutter = 'hati' | 'bintang' | 'bulat'
interface Cut {
  s: Cutter
  x: number
  y: number
}

const lerpHex = (a: string, b: string, t: number) => {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16))
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16))
  return (
    '#' +
    pa
      .map((v, i) =>
        Math.round(v + (pb[i] - v) * Math.max(0, Math.min(1, t)))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}
// warna adonan saat dipanggang: pucat → keemasan → gosong
const bakeColor = (t: number) => (t < 0.68 ? lerpHex('#fbeac2', '#e9a94b', t / 0.68) : lerpHex('#e9a94b', '#4a2c1c', (t - 0.68) / 0.32))
const grade = (t: number, z: [number, number]) => (t >= z[0] && t <= z[1] ? 3 : t >= z[0] - 0.08 && t <= z[1] + 0.08 ? 2 : 1)

export function Topping({ k, style }: { k: string; style?: React.CSSProperties }) {
  const t = TOPS[k as TopKind] ?? TOPS.stroberi
  return <i className={`top top-${t.shape}`} style={{ '--c': t.color, ...style } as React.CSSProperties} aria-hidden />
}

// cincin kemajuan (kocok)
function Ring({ v }: { v: number }) {
  const C = 2 * Math.PI * 26
  return (
    <svg className="kit-ring" viewBox="0 0 64 64" width="72" height="72" aria-label={`kemajuan ${Math.round(v * 100)}%`}>
      <circle cx="32" cy="32" r="26" fill="none" stroke="rgba(62,39,35,.15)" strokeWidth="8" />
      <circle cx="32" cy="32" r="26" fill="none" stroke="#c1666b" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${C * v} ${C}`} transform="rotate(-90 32 32)" />
      <text x="32" y="37" textAnchor="middle" fontSize="15" fontWeight="800" fill="#3e2723">
        {Math.round(v * 100)}%
      </text>
    </svg>
  )
}

// Tampilan kue jadi (dipakai saat menghias dan di kartu hasil)
function Product({
  r,
  frost,
  tops,
  cuts,
  baked = 0.7,
  onPlace,
  ghost,
}: {
  r: Recipe
  frost: string | null
  tops: CakeTop[]
  cuts: Cut[]
  baked?: number
  onPlace?: (x: number, y: number) => void
  ghost?: string
}) {
  const sponge = bakeColor(baked)
  // pratinjau hiasan yang dipilih mengikuti jari/kursor sebelum ditaruh
  const [hover, setHover] = useState<[number, number] | null>(null)
  const track = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onPlace || !ghost) return
    const b = e.currentTarget.getBoundingClientRect()
    setHover([(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height])
  }
  const ghostEl = ghost && hover ? <Topping k={ghost} style={{ left: `${hover[0] * 100}%`, top: `${hover[1] * 100}%`, opacity: 0.55, pointerEvents: 'none' }} /> : null
  const place = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onPlace) return
    const b = e.currentTarget.getBoundingClientRect()
    onPlace((e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height)
  }
  const topEls = tops.map((t, i) => <Topping key={i} k={t.k} style={{ left: `${t.x * 100}%`, top: `${t.y * 100}%` }} />)
  if (r.base === 'cookie') {
    const icing = frost && frost !== '#e0ae72' ? frost : null
    return (
      <div className="kp kp-cookie">
        <div className="kp-tray" onPointerDown={place} onPointerMove={track} onPointerLeave={() => setHover(null)}>
          {cuts.map((c, i) => (
            <span
              key={i}
              className={`kp-ck ck-${c.s}`}
              style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%`, '--d': sponge, '--i': icing ?? sponge } as React.CSSProperties}
            />
          ))}
          {topEls}
          {ghostEl}
        </div>
      </div>
    )
  }
  const f = frost ?? sponge
  // sisi kue: krim yang lebih muda, supaya lelehan krim di atasnya kelihatan
  const side = frost ? lerpHex(frost, '#ffffff', 0.35) : sponge
  return (
    <div className={`kp kp-${r.base}`}>
      <div className="kp-plate" />
      {r.base === 'cake' ? (
        <>
          <div className="kp-body layered" style={{ '--side': side } as React.CSSProperties} />
          <div className="kp-ledge" style={{ '--f': f } as React.CSSProperties}>
            {frost && <span className="kp-drips" />}
          </div>
          <div className="kp-tier" style={{ '--side': side } as React.CSSProperties} />
        </>
      ) : (
        [0, 1, 2].map((i) => <div key={i} className="kp-pan" style={{ bottom: 22 + i * 18, '--s': sponge } as React.CSSProperties} />)
      )}
      <div className="kp-top" style={{ '--f': f } as React.CSSProperties} onPointerDown={place} onPointerMove={track} onPointerLeave={() => setHover(null)}>
        {frost && <span className="kp-drips" />}
        {topEls}
        {ghostEl}
      </div>
    </div>
  )
}

export interface KitchenResult {
  recipe: string
  stars: number
  design: CakeDesign
}

export default function Bakery({ story, onDone }: { story: boolean; onDone: (r: KitchenResult) => void }) {
  const [recipe, setRecipe] = useState<Recipe | null>(story ? RECIPES[0] : null)
  const [si, setSi] = useState(-1) // -1 = kartu resep
  const [scores, setScores] = useState<number[]>([])
  const [msg, setMsg] = useState('')
  // bahan
  const [have, setHave] = useState<Partial<Record<IngId, number>>>({})
  const [drops, setDrops] = useState<{ id: number; ing: IngId }[]>([])
  const mistakes = useRef(0)
  const [shake, setShake] = useState(0)
  // kocok
  const [mix, setMix] = useState(0)
  const bowl = useRef<HTMLDivElement>(null)
  const ang = useRef<number | null>(null)
  const [whisk, setWhisk] = useState<[number, number]>([0.5, 0.5])
  // panggang / wajan
  const [heat, setHeat] = useState(0)
  const heatRef = useRef({ t: 0, start: 0, running: false, speed: 1 / 6.5 })
  const [baked, setBaked] = useState(0.7)
  const [panI, setPanI] = useState(0) // 0..5: pancake ke-(i/2), sisi ke-(i%2)
  const panScores = useRef<number[]>([])
  const [flip, setFlip] = useState(0)
  // cetak
  const [cutter, setCutter] = useState<Cutter>('hati')
  const [cuts, setCuts] = useState<Cut[]>([])
  // hias
  const [frost, setFrost] = useState<Frost | null>(null)
  const [tool, setTool] = useState<TopKind>('stroberi')
  const [tops, setTops] = useState<CakeTop[]>([])
  const [done, setDone] = useState(false)

  const station = recipe && si >= 0 && !done ? recipe.steps[si] : null
  if (import.meta.env.DEV) Object.assign(window, { __kitchen: { station, heat: heatRef.current, recipe: recipe?.id, mix } })

  const begin = (r: Recipe) => {
    setRecipe(r)
    setSi(-1)
    setScores([])
    setHave({})
    setDrops([])
    mistakes.current = 0
    setMix(0)
    mixRef.current = 0
    setPanI(0)
    panScores.current = []
    setCuts([])
    setFrost(null)
    setTops([])
    setPour(null)
    overPour.current = false
    burnt.current = false
    setLayers([])
    setDone(false)
    setMsg('')
  }
  const next = (score: number, note = '') => {
    setScores((s) => [...s, score])
    snd.good()
    setMsg(note)
    setTimeout(() => {
      setMsg('')
      setSi((i) => i + 1)
    }, 900)
  }

  // ---------- bahan
  const addIng = (id: IngId) => {
    if (!recipe || station !== 'bahan') return
    const need = recipe.ing[id] ?? 0
    const n = have[id] ?? 0
    if (n >= need) {
      mistakes.current++
      snd.bad()
      setShake((x) => x + 1)
      setMsg(ING[id].oops ?? (need ? `${ING[id].name.toLowerCase()}nya sudah cukup` : `resep ini tidak pakai ${ING[id].name.toLowerCase()}`))
      return
    }
    if (WEIGH[id]) {
      setPour({ id, target: WEIGH[id]!.per * need, g: 0 })
      setMsg('')
      return
    }
    accept(id, n + 1)
  }
  const accept = (id: IngId, count: number) => {
    if (!recipe) return
    snd.pop()
    const h = { ...have, [id]: count }
    setHave(h)
    setMsg('')
    setDrops((d) => [...d.slice(-7), { id: Date.now() + Math.random(), ing: id }])
    const complete = (Object.keys(recipe.ing) as IngId[]).every((k) => (h[k] ?? 0) >= (recipe.ing[k] ?? 0))
    if (complete) next(Math.max(1, 3 - mistakes.current), mistakes.current ? 'bahannya lengkap!' : 'bahannya lengkap, tanpa salah!')
  }

  // ---------- timbang: tahan untuk menuang, lepas saat angkanya pas
  const [pour, setPour] = useState<{ id: IngId; target: number; g: number } | null>(null)
  const pouring = useRef(false)
  useEffect(() => {
    if (!pour) return
    let raf = 0
    let last = gameNow()
    let acc = 0
    const tick = (now: number) => {
      const dt = Math.min(0.25, (now - last) / 1000)
      last = now
      if (pouring.current) {
        // kecepatan tuang tetap 50 g/ml per detik
        setPour((p) => (p ? { ...p, g: p.g + POUR_RATE * dt } : p))
        acc += dt
        if (acc > 0.12) {
          acc = 0
          snd.step('grass')
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!pour])
  const stopPour = () => {
    if (!pouring.current || !pour || !recipe) return
    pouring.current = false
    judgePour(pour)
  }
  const judgePour = (p: { id: IngId; target: number; g: number }) => {
    if (!recipe) return
    const r = p.g / p.target
    if (r > 1 + POUR_OK) {
      // kebanyakan: tidak dibuang, cukup dikurangi sedikit demi sedikit
      if (!overPour.current) mistakes.current++
      overPour.current = true
      snd.bad()
      setShake((x) => x + 1)
      setMsg('kebanyakan sedikit, ketuk "kurangi" ya')
    } else if (r >= 1 - POUR_OK) {
      setPour(null)
      overPour.current = false
      setMsg(Math.abs(r - 1) < 0.04 ? 'pas sekali!' : 'pas!')
      accept(p.id, recipe.ing[p.id] ?? 1)
    } else setMsg('kurang sedikit lagi…')
  }
  const overPour = useRef(false)
  const lessPour = () => {
    if (!pour) return
    snd.pop()
    const p = { ...pour, g: Math.max(0, pour.g - 5) }
    setPour(p)
    if (p.g <= p.target * (1 + POUR_OK)) judgePour(p)
  }

  // ---------- susun lapisan bolu: lapisan bergeser, ketuk supaya jatuh pas di tengah
  const [layers, setLayers] = useState<number[]>([])
  const [slide, setSlide] = useState(0)
  const shownSlide = useRef(0)
  const slideRef = useRef({ x: 0, t0: 0 })
  useEffect(() => {
    if (station !== 'susun') return
    let raf = 0
    slideRef.current.t0 = gameNow()
    const tick = (now: number) => {
      const t = (now - slideRef.current.t0) / 1000
      const x = Math.sin(t * (2.2 + layers.length * 0.9)) * 38
      slideRef.current.x = x
      setSlide(x)
      shownSlide.current = x
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [station, layers.length])
  const drop = () => {
    if (station !== 'susun' || layers.length >= 3) return
    // posisi yang sedang TERLIHAT di layar = posisi jatuhnya (tanpa geser ke kanan)
    const x = shownSlide.current
    const n = [...layers, x]
    setLayers(n)
    const off = Math.abs(x)
    if (off < 6) {
      snd.good()
      setMsg('Sempurna! pas di tengah')
    } else {
      snd.pop()
      setMsg(off < 16 ? 'agak miring sedikit' : 'waduh, miring!')
    }
    if (n.length === 3) {
      const avg = n.reduce((a, b) => a + Math.abs(b), 0) / 3
      next(avg < 7 ? 3 : avg < 16 ? 2 : 1, avg < 7 ? 'tiga lapis, lurus sempurna!' : 'kuenya sudah bertingkat')
    }
  }

  // ---------- kocok
  const mixRef = useRef(0)
  const addMix = (d: number) => {
    if (station !== 'kocok' || mixRef.current >= 1) return
    const m = mixRef.current
    const v = Math.min(1, m + d)
    mixRef.current = v
    setMix(v)
    if (Math.floor(v * KOCOK_TAPS) !== Math.floor(m * KOCOK_TAPS)) snd.whoosh()
    if (v >= 1) next(3, 'adonannya halus!')
  }
  const stir = (e: React.PointerEvent) => {
    const b = bowl.current?.getBoundingClientRect()
    if (!b) return
    const cx = b.left + b.width / 2
    const cy = b.top + b.height / 2
    setWhisk([(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height])
    if (e.buttons === 0 && e.pointerType === 'mouse') {
      ang.current = null
      return
    }
    if (Math.hypot(e.clientX - cx, e.clientY - cy) < b.width * 0.08) return
    const a = Math.atan2(e.clientY - cy, e.clientX - cx)
    if (ang.current != null) {
      let d = a - ang.current
      if (d > Math.PI) d -= Math.PI * 2
      if (d < -Math.PI) d += Math.PI * 2
      addMix(Math.abs(d) / (Math.PI * 2 * 4))
    }
    ang.current = a
  }

  // ---------- panggang & wajan: jarum berjalan sesuai waktu nyata
  const heating = station === 'oven' || station === 'wajan'
  const burnt = useRef(false)
  const zone: [number, number] = station === 'wajan' ? [0.55, 0.8] : [0.6, 0.78]
  useEffect(() => {
    if (!heating) return
    const h = heatRef.current
    h.t = 0
    h.start = gameNow()
    h.running = true
    h.speed = station === 'wajan' ? 1 / 3.4 : 1 / 8
    setHeat(0)
    let raf = 0
    const tick = () => {
      if (h.running) {
        h.t = Math.min(1, ((gameNow() - h.start) / 1000) * h.speed)
        setHeat(h.t)
        // oven menunggu sampai pemain menekan "keluarkan!" (wajan tetap otomatis)
        if (h.t >= 1 && station === 'wajan') takeOut()
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heating, station, panI])

  const takeOut = () => {
    const h = heatRef.current
    if (!h.running) return
    h.running = false
    const g = grade(h.t, zone)
    const word = h.t >= 1 ? 'gosong!' : g === 3 ? 'pas! keemasan' : h.t < zone[0] ? 'agak pucat' : 'agak gosong'
    if (station === 'oven') {
      if (h.t < zone[0]) {
        // masih pucat: panggang lagi, tanpa hukuman
        h.running = true
        snd.pop()
        setMsg('masih pucat, tunggu sebentar lagi…')
        return
      }
      if (g < 3) {
        // gosong: ulangi tanpa hukuman (nilai akhir paling banyak berkurang 1 bintang)
        burnt.current = true
        snd.bad()
        setMsg('waduh, gosong! coba lagi ya, adonannya masih ada')
        h.t = 0
        h.start = gameNow()
        h.running = true
        setHeat(0)
        return
      }
      setBaked(h.t)
      snd.fanfare()
      next(burnt.current ? 2 : 3, burnt.current ? 'pas! keemasan (percobaan kedua)' : word)
    } else {
      panScores.current.push(g)
      if (g === 3) snd.good()
      else snd.bad()
      setMsg(word)
      if (panI % 2 === 0) setFlip((f) => f + 1)
      if (panI >= 5) {
        const avg = Math.round(panScores.current.reduce((a, b) => a + b, 0) / panScores.current.length)
        setBaked(0.7)
        next(avg, `tiga pancake matang · ${word}`)
      } else setTimeout(() => setPanI((i) => i + 1), 650)
    }
  }

  // ---------- cetak
  const cut = (x: number, y: number) => {
    if (station !== 'cetak' || cuts.length >= 6) return
    const cx = Math.max(0.12, Math.min(0.88, x))
    const cy = Math.max(0.15, Math.min(0.85, y))
    if (cuts.some((c) => Math.hypot(c.x - cx, (c.y - cy) * 0.7) < 0.14)) {
      snd.bad()
      setMsg('terlalu dekat, geser sedikit')
      return
    }
    snd.pop()
    const n = [...cuts, { s: cutter, x: cx, y: cy }]
    setCuts(n)
    setMsg('')
    if (n.length >= 6) next(3, 'enam cookies siap dipanggang')
  }

  // ---------- hias
  const place = (x: number, y: number) => {
    if (station !== 'hias' || !recipe) return
    if (recipe.base !== 'cookie') {
      const dx = (x - 0.5) / 0.5
      const dy = (y - 0.5) / 0.5
      if (dx * dx + dy * dy > 0.85) return
    }
    if (tops.length >= 18) {
      setMsg('kuenya sudah penuh, hehe')
      return
    }
    snd.note(Object.keys(TOPS).indexOf(tool))
    setTops((t) => [...t, { k: tool, x, y }])
  }
  const finish = () => {
    if (!recipe) return
    const o = recipe.order
    const needs = Object.entries(o.need) as [TopKind, number][]
    const met = needs.filter(([k, n]) => tops.filter((t) => t.k === k).length >= n).length
    const frostOk = !o.frost || frost?.id === o.frost
    let g = tops.length === 0 ? 1 : met === needs.length && frostOk ? 3 : met > 0 || frostOk ? 2 : 1
    if (recipe.id === 'bolu' && tops.length < 3) g = Math.min(g, 2)
    setScores((s) => [...s, g])
    setDone(true)
    setTimeout(() => snd.fanfare(), 150)
  }

  const stars = scores.length ? Math.max(1, Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)) : 0
  const comment =
    stars >= 3 ? 'Sempurna! Kamu berbakat jadi koki.' : stars === 2 ? 'Enak! Tinggal sedikit lagi jadi sempurna.' : 'Lumayan, masih bisa dimakan, hehe.'

  // ---------------- tampilan
  if (!recipe) {
    return (
      <div className="kit">
        <div className="kit-book">
          <b>Buku Resep Pak Roti</b>
          <p>mau masak apa hari ini?</p>
          <div className="kit-recipes">
            {RECIPES.map((r) => (
              <button key={r.id} className="kit-recipe" onClick={() => begin(r)}>
                <Product r={r} frost={r.frosts[1].color === '#7a4a33' ? r.frosts[0].color : r.frosts[1].color} tops={DEMO_TOPS[r.base]} cuts={DEMO_CUTS} />
                <b>{r.name}</b>
                <span>{r.blurb}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    )
  }

  const steps = recipe.steps
  return (
    <div className="kit">
      <div className="kit-head">
        <b>{recipe.name}</b>
        <ol className="kit-steps">
          {steps.map((s, i) => (
            <li key={s} className={i < si || done ? 'ok' : i === si ? 'now' : ''}>
              {STEP_NAME[s]}
            </li>
          ))}
        </ol>
      </div>

      {si === -1 && (
        <div className="kit-card">
          <b>{recipe.order.who === 'pesanan rahasia' ? 'Pesanan Rahasia' : `Pesanan ${recipe.order.who}`}</b>
          <p>{recipe.order.text}</p>
          <div className="kit-need">
            {(Object.entries(recipe.ing) as [IngId, number][]).map(([k, n]) => (
              <span key={k}>
                {ING[k].icon} {ING[k].name} ×{n}
              </span>
            ))}
          </div>
          <button className="px-btn primary" onClick={() => setSi(0)}>
            mulai masak
          </button>
        </div>
      )}

      {station === 'bahan' && (
        <div className="kit-row">
          <div className="kit-list">
            <b>resep</b>
            {(Object.entries(recipe.ing) as [IngId, number][]).map(([k, n]) => (
              <span key={k} className={'k-need' + ((have[k] ?? 0) >= n ? ' ok' : '')} data-ing={k} data-n={n - (have[k] ?? 0)}>
                {ING[k].icon} {ING[k].name} {have[k] ?? 0}/{n}
              </span>
            ))}
          </div>
          <div className="kit-bowl small" key={shake} data-shake={shake > 0}>
            <div className="kit-bowl-in">
              {drops.map((d, i) => (
                <span key={d.id} className="kit-drop" style={{ left: `${18 + ((i * 37) % 64)}%` }}>
                  {ING[d.ing].icon}
                </span>
              ))}
            </div>
          </div>
          {pour ? (
            <div className="kit-pour">
              <div className="kit-scale" data-over={pour.g > pour.target * (1 + POUR_OK)}>
                <span className={'kit-bag' + (pouring.current ? ' tilt' : '')}>{ING[pour.id].icon}</span>
                <p className="kit-pour-read">
                  <span>Target: {pour.target}{WEIGH[pour.id]!.unit}</span>
                  <span>Sekarang:</span>
                  <b className={pour.g > pour.target * (1 + POUR_OK) ? 'over' : ''}>
                    {Math.round(pour.g)}
                    {WEIGH[pour.id]!.unit}
                  </b>
                </p>
                <div className="kit-scale-bar">
                  <i className="zone" style={{ left: `${((1 - POUR_OK) / 1.4) * 100}%`, width: `${((POUR_OK * 2) / 1.4) * 100}%` }} />
                  <i className="fill" style={{ width: `${Math.min(100, (pour.g / pour.target / 1.4) * 100)}%` }} />
                </div>
                <small>zona hijau = pas (±15%)</small>
              </div>
              {pour.g > pour.target * (1 + POUR_OK) && (
                <button className="px-btn kit-less" onClick={lessPour}>
                  kurangi sedikit (−5{WEIGH[pour.id]!.unit})
                </button>
              )}
              <button
                className="px-btn primary kit-pour-btn"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture?.(e.pointerId)
                  pouring.current = true
                }}
                onPointerUp={stopPour}
                onPointerCancel={stopPour}
              >
                tahan untuk menuang
              </button>
            </div>
          ) : (
            <div className="kit-pantry">
              {PANTRY.map((k) => (
                <button key={k} className="kit-ing" data-ing={k} onClick={() => addIng(k)}>
                  <span>{ING[k].icon}</span>
                  {ING[k].name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {station === 'susun' && (
        <div className="kit-row center">
          <div className="kit-stack">
            <div className="kit-stack-plate" />
            <i className="kit-center" aria-hidden />
            {layers.map((x, i) => (
              <div
                key={i}
                className="kit-layer"
                style={{ bottom: 18 + i * 28, left: `calc(50% + ${x}%)`, width: 160 - i * 22, background: bakeColor(baked) }}
              />
            ))}
            {layers.length < 3 && (
              <div
                className="kit-layer moving"
                style={{ bottom: 18 + layers.length * 28 + 50, left: `calc(50% + ${slide}%)`, width: 160 - layers.length * 22, background: bakeColor(baked) }}
              />
            )}
          </div>
          <div className="kit-side">
            <p>susun tiga lapis bolu. ketuk saat lapisannya tepat di tengah · {layers.length}/3</p>
            <button className="px-btn primary" onPointerDown={drop}>
              jatuhkan!
            </button>
          </div>
        </div>
      )}

      {station === 'kocok' && (
        <div className="kit-row center">
          <div
            ref={bowl}
            className="kit-bowl big"
            onPointerDown={(e) => {
              ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
              ang.current = null
              stir(e)
            }}
            onPointerMove={stir}
            onPointerUp={() => (ang.current = null)}
          >
            <div className="kit-batter" style={{ '--m': mix, rotate: `${mix * 720}deg` } as React.CSSProperties}>
              {Array.from({ length: 9 }, (_, i) => (
                <i key={i} className="kit-lump" style={{ opacity: 1 - mix, left: `${20 + ((i * 29) % 60)}%`, top: `${22 + ((i * 41) % 56)}%` }} />
              ))}
            </div>
            <span className="kit-whisk" style={{ left: `${whisk[0] * 100}%`, top: `${whisk[1] * 100}%` }} />
          </div>
          <div className="kit-side">
            <p>ketuk "kocok!" ±13 kali (atau putar-putar di mangkuk) sampai adonannya halus</p>
            <Ring v={mix} />
            <button className="px-btn primary kit-tap" onPointerDown={() => addMix(1 / KOCOK_TAPS + 0.0001)}>
              kocok! {Math.min(KOCOK_TAPS, Math.round(mix * KOCOK_TAPS))}/{KOCOK_TAPS}
            </button>
          </div>
        </div>
      )}

      {station === 'oven' && (
        <div className="kit-row center">
          <div className="kit-oven" data-hot={heat > 0.1}>
            <div className="kit-oven-win">
              {recipe.base === 'cookie' ? (
                <div className="kit-oven-cookies">
                  {cuts.map((c, i) => (
                    <span
                      key={i}
                      className={`kp-ck ck-${c.s}`}
                      style={{ '--d': bakeColor(heat), '--i': bakeColor(heat), left: `${c.x * 100}%`, top: `${c.y * 100}%` } as React.CSSProperties}
                    />
                  ))}
                </div>
              ) : (
                <div className="kit-rise" style={{ background: bakeColor(heat), height: `${30 + Math.min(1, heat / 0.6) * 45}%` }} />
              )}
              {heat >= 0.9 && <span className="kit-smoke" />}
            </div>
            <div className="kit-knobs">
              <i />
              <i />
            </div>
          </div>
          <div className="kit-side">
            <p>{heat >= 1 ? 'gosong! tekan keluarkan lalu coba lagi' : 'pucat → pas → gosong · keluarkan saat jarum di zona keemasan'}</p>
            <Gauge t={heat} zone={zone} />
            <button className="px-btn primary" onClick={takeOut}>
              keluarkan!
            </button>
          </div>
        </div>
      )}

      {station === 'wajan' && (
        <div className="kit-row center">
          <div className="kit-pan">
            <div className="kit-pan-in">
              <div key={flip} className="kit-cake-disc" style={{ background: bakeColor(panI % 2 === 0 ? heat : 0.25 + heat * 0.75) }}>
                {panI % 2 === 0 &&
                  Array.from({ length: Math.floor(heat * 10) }, (_, i) => (
                    <i key={i} className="kit-bubble" style={{ left: `${15 + ((i * 31) % 70)}%`, top: `${15 + ((i * 47) % 70)}%` }} />
                  ))}
              </div>
            </div>
            <span className="kit-pan-handle" />
          </div>
          <div className="kit-side">
            <p>
              pancake {Math.floor(panI / 2) + 1}/3 · {panI % 2 === 0 ? 'balik saat gelembungnya banyak' : 'angkat saat matang'}
            </p>
            <Gauge t={heat} zone={zone} />
            <button className="px-btn primary" onClick={takeOut}>
              {panI % 2 === 0 ? 'balik!' : 'angkat!'}
            </button>
          </div>
        </div>
      )}

      {station === 'cetak' && (
        <div className="kit-row center">
          <div
            className="kit-dough"
            onPointerDown={(e) => {
              const b = e.currentTarget.getBoundingClientRect()
              cut((e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height)
            }}
          >
            {cuts.map((c, i) => (
              <span
                key={i}
                className={`kp-ck ck-${c.s} cut`}
                style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%`, '--d': '#e6c08f', '--i': '#e6c08f' } as React.CSSProperties}
              />
            ))}
          </div>
          <div className="kit-side">
            <p>pilih cetakan, lalu ketuk adonan · {cuts.length}/6</p>
            <div className="kit-cutters">
              {(['hati', 'bintang', 'bulat'] as Cutter[]).map((c) => (
                <button key={c} className={'kit-cutter' + (cutter === c ? ' on' : '')} onClick={() => setCutter(c)}>
                  <span
                    className={`kp-ck ck-${c}`}
                    style={{ '--d': '#c9ccd6', '--i': '#c9ccd6', position: 'static', translate: 'none' } as React.CSSProperties}
                  />
                  {c}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {station === 'hias' && (
        <div className="kit-row center">
          <div className="kit-deco">
            <div className="kit-howto" role="note">
              <b>1.</b> Pilih hiasan <b>2.</b> Ketuk bolu untuk menaruh
            </div>
            <Product r={recipe} frost={frost?.color ?? null} tops={tops} cuts={cuts} baked={baked} onPlace={place} ghost={tool} />
          </div>
          <div className="kit-side wide">
            <p className="kit-order">
              <b>{recipe.order.who}:</b> {recipe.order.text}
            </p>
            <div className="kit-chips">
              {recipe.frosts.map((f) => (
                <button key={f.id} className={'kit-frost' + (frost?.id === f.id ? ' on' : '')} data-frost={f.id} onClick={() => (snd.pop(), setFrost(f))}>
                  <i style={{ background: f.color }} />
                  {f.name}
                </button>
              ))}
            </div>
            <div className="kit-chips">
              {recipe.tops.map((k) => (
                <button key={k} className={'kit-tool' + (tool === k ? ' on' : '')} data-top={k} onClick={() => setTool(k)}>
                  <Topping k={k} />
                  {TOPS[k].name}
                </button>
              ))}
            </div>
            <div className="kit-actions">
              <button className="px-btn" onClick={() => setTops((t) => t.slice(0, -1))} disabled={!tops.length}>
                hapus terakhir
              </button>
              <button className="px-btn primary" onClick={finish}>
                selesai!
              </button>
            </div>
          </div>
        </div>
      )}

      {done && (
        <div className="kit-row center">
          <div className="kit-result">
            <div className="kit-shine" />
            <Product r={recipe} frost={frost?.color ?? null} tops={tops} cuts={cuts} baked={baked} />
          </div>
          <div className="kit-side">
            <StarRating n={stars} />
            <b className="kit-title">{recipe.name} jadi!</b>
            <p>{comment}</p>
            <div className="kit-actions">
              {story ? (
                <button className="px-btn primary" onClick={() => onDone({ recipe: recipe.id, stars, design: { frost: frost?.color ?? '#fff6e8', tops } })}>
                  serahkan ke Pak Roti ♥
                </button>
              ) : (
                <>
                  <button className="px-btn" onClick={() => setRecipe(null)}>
                    masak yang lain
                  </button>
                  <button className="px-btn primary" onClick={() => onDone({ recipe: recipe.id, stars, design: { frost: frost?.color ?? '#fff6e8', tops } })}>
                    sajikan ♥
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {msg && <div className="kit-msg">{msg}</div>}
    </div>
  )
}

const DEMO_TOPS: Record<Base, CakeTop[]> = {
  cake: [
    { k: 'stroberi', x: 0.28, y: 0.55 },
    { k: 'stroberi', x: 0.72, y: 0.55 },
    { k: 'lilin', x: 0.5, y: 0.45 },
    { k: 'krim', x: 0.5, y: 0.75 },
  ],
  pancake: [
    { k: 'stroberi', x: 0.4, y: 0.5 },
    { k: 'blueberry', x: 0.6, y: 0.55 },
  ],
  cookie: [],
}
const DEMO_CUTS: Cut[] = [
  { s: 'hati', x: 0.25, y: 0.35 },
  { s: 'bintang', x: 0.55, y: 0.3 },
  { s: 'bulat', x: 0.8, y: 0.4 },
  { s: 'bulat', x: 0.3, y: 0.72 },
  { s: 'hati', x: 0.62, y: 0.7 },
]

function Gauge({ t, zone }: { t: number; zone: [number, number] }) {
  return (
    <div className="kit-gauge">
      <i className="kit-zone" style={{ left: `${zone[0] * 100}%`, width: `${(zone[1] - zone[0]) * 100}%` }} />
      <i className="kit-burn" />
      <i className="kit-needle" style={{ left: `${t * 100}%` }} />
      <span className="kit-glabel a">pucat</span>
      <span className="kit-glabel b">pas</span>
      <span className="kit-glabel c">gosong</span>
    </div>
  )
}
