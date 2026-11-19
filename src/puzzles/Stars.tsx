import { useMemo, useRef, useState } from 'react'
import { evidenceOf } from '../store'
import { sfx } from '../sfx'
import { Shell, useWrong } from './Shell'

// Rasi berbentuk angka 6 di langit Prambanan (koordinat viewBox 300×400).
const STARS: [number, number][] = [
  [196, 30], // 0 A kanan atas
  [142, 36], // 1 B
  [106, 84], // 2 C
  [100, 142], // 3 H tempat lingkaran bertemu
  [110, 200], // 4 D
  [152, 228], // 5 E
  [196, 196], // 6 F
  [162, 148], // 7 G
]
const EDGES = ['0-1', '1-2', '2-3', '3-4', '4-5', '5-6', '6-7', '3-7']
const key = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`)

function decoys() {
  let s = 42
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const out: [number, number][] = []
  while (out.length < 26) {
    const p: [number, number] = [10 + rnd() * 280, 8 + rnd() * 250]
    if (STARS.every(([x, y]) => Math.hypot(x - p[0], y - p[1]) > 26) && out.every(([x, y]) => Math.hypot(x - p[0], y - p[1]) > 16))
      out.push(p)
  }
  return out
}

const HIT = 18 // jangkauan jari ke bintang (satuan viewBox)
const PASS = 13 // jangkauan saat jari lewat sambil menggeser

export default function Stars() {
  const ev = evidenceOf('prambanan')
  const dim = useMemo(decoys, [])
  const [lines, setLines] = useState<string[]>([])
  const [sel, setSel] = useState<number | null>(null)
  const [bad, setBad] = useState<[number, number] | null>(null)
  const [msg, wrong, shaking] = useWrong(ev.wrong)
  const [finger, setFinger] = useState<[number, number] | null>(null)
  const [ping, setPing] = useState<{ i: number; k: number } | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  // ref ikut dipakai karena satu geseran bisa menyambung beberapa bintang sebelum React render ulang
  const selRef = useRef<number | null>(null)
  const linesRef = useRef<string[]>([])
  const drag = useRef<{ from: number | null; moved: boolean; x: number; y: number } | null>(null)
  const solved = EDGES.every((e) => lines.includes(e))

  const select = (i: number | null) => {
    selRef.current = i
    setSel(i)
  }
  const toView = (e: React.PointerEvent): [number, number] => {
    const r = svg.current!.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * 300, ((e.clientY - r.top) / r.height) * 400]
  }
  const nearest = ([x, y]: [number, number], reach: number) => {
    let best: number | null = null
    let d = reach
    STARS.forEach(([sx, sy], i) => {
      const h = Math.hypot(sx - x, sy - y)
      if (h < d) {
        d = h
        best = i
      }
    })
    return best as number | null
  }
  const nearDim = ([x, y]: [number, number]) => dim.some(([dx, dy]) => Math.hypot(dx - x, dy - y) < 10)

  // true kalau a-b memang garis rasi; garis baru ditambahkan dan bintang b jadi titik lanjut
  const connect = (a: number, b: number) => {
    const k = key(a, b)
    if (!EDGES.includes(k)) return false
    if (!linesRef.current.includes(k)) {
      linesRef.current = [...linesRef.current, k]
      setLines(linesRef.current)
    }
    sfx('fx_ting_1.26', 0.45)
    setPing({ i: b, k: Date.now() })
    select(b)
    return true
  }
  const miss = (a: number, b: number) => {
    setBad([a, b])
    wrong()
    setTimeout(() => setBad(null), 600)
    select(null)
  }

  const down = (e: React.PointerEvent) => {
    if (solved) return
    const pt = toView(e)
    const s = nearest(pt, HIT)
    if (s === null) {
      if (nearDim(pt)) {
        setNote('bintang itu terlalu redup. cari yang berkedip.')
        setTimeout(() => setNote(null), 1500)
      }
      return
    }
    svg.current!.setPointerCapture(e.pointerId)
    const cur = selRef.current
    drag.current = { from: cur, moved: false, x: e.clientX, y: e.clientY }
    if (cur !== null && cur !== s) {
      // cara ketuk: bintang terpilih lalu bintang lain
      if (!connect(cur, s)) miss(cur, s)
      return
    }
    setPing({ i: s, k: Date.now() })
    sfx('fx_ting_1.0', 0.35)
    select(s)
  }

  const move = (e: React.PointerEvent) => {
    const pt = toView(e)
    if (selRef.current !== null) setFinger(pt)
    const d = drag.current
    if (!d || solved) return
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) d.moved = true
    const cur = selRef.current
    const s = nearest(pt, PASS)
    // saat menggeser, bintang yang dilewati tersambung kalau memang pasangannya
    if (cur !== null && s !== null && s !== cur) connect(cur, s)
  }

  const up = (e: React.PointerEvent) => {
    const d = drag.current
    drag.current = null
    setFinger(null)
    if (!d || solved) return
    const cur = selRef.current
    const s = nearest(toView(e), PASS)
    if (d.moved && cur !== null && s !== null && s !== cur && !connect(cur, s)) miss(cur, s)
    else if (!d.moved && d.from !== null && d.from === s) select(null) // ketuk bintang terpilih = batal
  }

  return (
    <Shell ev={ev} solved={solved} shaking={shaking}>
      <div className={'sky' + (solved ? ' done' : '')}>
        <img src="/img/prambanan.webp" alt="malam di Prambanan" />
        <svg
          viewBox="0 0 300 400"
          ref={svg}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={() => (drag.current = null)}
          onPointerLeave={() => !drag.current && setFinger(null)}
        >
          {dim.map(([x, y], i) => (
            <circle key={'d' + i} cx={x} cy={y} r={1.6} className="dim" />
          ))}
          {lines.map((k) => {
            const [a, b] = k.split('-').map(Number)
            return <line key={k} x1={STARS[a][0]} y1={STARS[a][1]} x2={STARS[b][0]} y2={STARS[b][1]} className="link" pathLength={1} />
          })}
          {sel !== null && finger && !solved && (
            <line x1={STARS[sel][0]} y1={STARS[sel][1]} x2={finger[0]} y2={finger[1]} className="aim" />
          )}
          {ping && <circle key={ping.k} cx={STARS[ping.i][0]} cy={STARS[ping.i][1]} r={4} className="ping" />}
          {bad && (
            <line x1={STARS[bad[0]][0]} y1={STARS[bad[0]][1]} x2={STARS[bad[1]][0]} y2={STARS[bad[1]][1]} className="bad" />
          )}
          {STARS.map(([x, y], i) => (
            <g key={i} className={'star' + (sel === i ? ' sel' : '')}>
              <circle cx={x} cy={y} r={3.6} className="core" style={{ animationDelay: `${i * 0.37}s` }} />
            </g>
          ))}
        </svg>
      </div>
      <p className="react">
        {solved ? `angka ${ev.digit}.` : note ?? msg ?? `${lines.length} / ${EDGES.length} garis tersambung · geser jari antar bintang`}
      </p>
    </Shell>
  )
}
