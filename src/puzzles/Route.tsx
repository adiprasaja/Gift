import { useMemo, useState } from 'react'
import { evidenceOf } from '../store'
import { sfx } from '../sfx'
import { Shell } from './Shell'

// Arah sebagai bit: atas 1, kanan 2, bawah 4, kiri 8.
const N = 1
const E = 2
const S = 4
const W = 8
const COLS = 4
const ROWS = 5
const rotCW = (m: number) => ((m << 1) | (m >> 3)) & 15
const OPP: Record<number, number> = { [N]: S, [E]: W, [S]: N, [W]: E }
const STEP: Record<number, [number, number]> = { [N]: [0, -1], [E]: [1, 0], [S]: [0, 1], [W]: [-1, 0] }

// Jalur solusi: masuk dari atas di (0,0), keluar ke bawah di (3,4).
const SOLUTION: Record<string, number> = {
  '0,0': N | S,
  '0,1': N | E,
  '1,1': W | E,
  '2,1': W | S,
  '2,2': N | W,
  '1,2': E | S,
  '1,3': N | E,
  '2,3': W | E,
  '3,3': W | S,
  '3,4': N | S,
}

const turn = (m: number, n: number) => {
  for (let i = 0; i < n % 4; i++) m = rotCW(m)
  return m
}

// Tiap ubin: bentuk dasar + jumlah putaran. Ubin jalur solusi diacak 1-3 putaran dari posisi benarnya.
function build() {
  let s = 9
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const base: number[] = []
  const turns: number[] = []
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      const sol = SOLUTION[`${x},${y}`]
      base.push(sol ?? (rnd() < 0.5 ? N | S : N | E))
      turns.push(sol ? 1 + Math.floor(rnd() * 3) : Math.floor(rnd() * 4))
    }
  return { base, turns }
}

// Urutan BFS dari start, dipakai juga untuk menyalakan jalan berurutan.
function connected(tiles: number[]) {
  const on = new Map<number, number>()
  if (!(tiles[0] & N)) return { on, done: false }
  const queue = [0]
  on.set(0, 0)
  while (queue.length) {
    const i = queue.shift()!
    const x = i % COLS
    const y = Math.floor(i / COLS)
    for (const d of [N, E, S, W]) {
      if (!(tiles[i] & d)) continue
      const [dx, dy] = STEP[d]
      const nx = x + dx
      const ny = y + dy
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue
      const j = ny * COLS + nx
      if (tiles[j] & OPP[d] && !on.has(j)) {
        on.set(j, on.get(i)! + 1)
        queue.push(j)
      }
    }
  }
  const last = COLS * ROWS - 1
  return { on, done: on.has(last) && !!(tiles[last] & S) }
}

function Road({ m }: { m: number }) {
  const ends = [N, E, S, W].filter((d) => m & d)
  const pt: Record<number, string> = { [N]: '50 0', [E]: '100 50', [S]: '50 100', [W]: '0 50' }
  const d = `M ${pt[ends[0]]} Q 50 50 ${pt[ends[1]]}`
  return (
    <svg viewBox="0 0 100 100">
      <path d={d} className="asphalt" />
      <path d={d} className="lane" />
    </svg>
  )
}

export default function Route() {
  const ev = evidenceOf('route')
  const { base, turns: initial } = useMemo(build, [])
  const [turns, setTurns] = useState(initial)
  const tiles = base.map((m, i) => turn(m, turns[i]))
  const { on, done } = connected(tiles)

  const spin = (i: number) => {
    if (done) return
    setTurns(turns.map((t, j) => (j === i ? t + 1 : t)))
    sfx('fx_paper_tap', 0.35)
  }

  return (
    <Shell ev={ev} solved={done} hold={3600}>
      <div className="route">
        <div className="pin pin-start">🏍️ start</div>
        <div className={'grid' + (done ? ' reveal' : '')} style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)` }}>
          {base.map((m, i) => (
            <button
              key={i}
              className={'tile' + (on.has(i) ? ' on' : '') + (done && on.has(i) ? ' lit' : '')}
              style={{ ['--d' as string]: `${(on.get(i) ?? 0) * 0.09}s` }}
              onClick={() => spin(i)}
              aria-label={`ubin ${i + 1}`}
            >
              <div className="spin" style={{ transform: `rotate(${turns[i] * 90}deg)` }}>
                <Road m={m} />
              </div>
            </button>
          ))}
        </div>
        <div className={'pin pin-end' + (done ? ' arrived' : '')}>{'♥\uFE0E'} kamu</div>
      </div>
      <p className="react">{done ? `papan di ujung jalan: KM ${ev.digit}` : 'ketuk ubin untuk memutar'}</p>
    </Shell>
  )
}
