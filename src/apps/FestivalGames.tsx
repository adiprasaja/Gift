import { useMemo, useState } from 'react'
import { snd } from '../audio'
import { festGameDone, useFest, type FestGame } from '../festival'

// Dua permainan kecil Festival Lentera. Tanpa waktu, tanpa skor, tanpa gagal:
//  - Pasangkan Motif: buka dua kartu lentera; kalau beda, kartunya menutup lagi pelan-pelan.
//  - Untaian Lentera: gantung lentera mengikuti contoh warna di atas. Salah warna = lenteranya
//    cuma bergoyang dan kembali ke keranjang (tidak ada yang hilang).

const MOTIFS = ['🌸', '🐟', '⭐', '🌙', '🍃', '🐱']
const COLORS = [
  { id: 'jingga', c: '#ff9a6a' },
  { id: 'pink', c: '#ff8fab' },
  { id: 'kuning', c: '#ffd166' },
  { id: 'mint', c: '#8fdcb8' },
  { id: 'lila', c: '#c3a6ff' },
]

export default function FestivalGames({ game, onClose }: { game: FestGame; onClose: () => void }) {
  return game === 'motif' ? <MotifGame onClose={onClose} /> : <UntaiGame onClose={onClose} />
}

function shuffled<T>(a: T[]) {
  const b = [...a]
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[b[i], b[j]] = [b[j], b[i]]
  }
  return b
}

function MotifGame({ onClose }: { onClose: () => void }) {
  const deck = useMemo(() => shuffled([...MOTIFS, ...MOTIFS]), [])
  const [open, setOpen] = useState<number[]>([])
  const [done, setDone] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const all = done.length === deck.length
  const played = useFest((f) => f.played.motif)
  const flip = (i: number) => {
    if (busy || open.includes(i) || done.includes(i)) return
    snd.pop()
    const o = [...open, i]
    setOpen(o)
    if (o.length < 2) return
    if (deck[o[0]] === deck[o[1]]) {
      const d = [...done, ...o]
      setDone(d)
      setOpen([])
      setTimeout(() => snd.sparkle(), 120)
      if (d.length === deck.length) setTimeout(() => festGameDone('motif'), 500)
    } else {
      setBusy(true)
      setTimeout(() => {
        setOpen([])
        setBusy(false)
      }, 900)
    }
  }
  return (
    <div className="fest-game">
      <p className="fest-lead">
        <b>Pasangkan Motif</b>
        <span>buka dua kartu lentera bermotif sama · santai saja, tidak ada waktu</span>
      </p>
      <div className="fest-cards">
        {deck.map((m, i) => {
          const up = open.includes(i) || done.includes(i)
          return (
            <button key={i} className={'fest-card' + (up ? ' up' : '') + (done.includes(i) ? ' done' : '')} onClick={() => flip(i)} aria-label={up ? m : 'kartu tertutup'}>
              <span>{up ? m : '🏮'}</span>
            </button>
          )
        })}
      </div>
      {all && (
        <div className="fest-done">
          <b>semua motif berpasangan ♥</b>
          <small>{played ? 'lenteranya dipasang di tiang pantai' : ''}</small>
          <button className="px-btn primary" onClick={onClose}>
            kembali ke festival
          </button>
        </div>
      )}
    </div>
  )
}

function UntaiGame({ onClose }: { onClose: () => void }) {
  const goal = useMemo(() => Array.from({ length: 6 }, () => COLORS[Math.floor(Math.random() * COLORS.length)]), [])
  const [hung, setHung] = useState(0)
  const [wob, setWob] = useState<string | null>(null)
  const all = hung >= goal.length
  const tap = (id: string) => {
    if (all) return
    if (goal[hung].id === id) {
      snd.pop()
      const n = hung + 1
      setHung(n)
      if (n === goal.length) {
        setTimeout(() => snd.sparkle(), 150)
        setTimeout(() => festGameDone('untai'), 600)
      }
    } else {
      // salah warna: lentera bergoyang saja, tidak ada hukuman
      setWob(id)
      setTimeout(() => setWob(null), 500)
    }
  }
  return (
    <div className="fest-game">
      <p className="fest-lead">
        <b>Untaian Lentera</b>
        <span>gantung lentera sesuai contoh, dari kiri ke kanan</span>
      </p>
      <div className="fest-string" aria-label="contoh untaian">
        {goal.map((g, i) => (
          <i key={i} className={i < hung ? 'lit' : i === hung ? 'next' : ''} style={{ ['--c' as string]: g.c }} />
        ))}
      </div>
      <div className="fest-basket">
        {COLORS.map((c) => (
          <button key={c.id} className={wob === c.id ? 'wob' : ''} style={{ ['--c' as string]: c.c }} onClick={() => tap(c.id)} aria-label={'lentera ' + c.id}>
            <i />
            <small>{c.id}</small>
          </button>
        ))}
      </div>
      {all && (
        <div className="fest-done">
          <b>untaiannya cantik ♥</b>
          <button className="px-btn primary" onClick={onClose}>
            kembali ke festival
          </button>
        </div>
      )}
    </div>
  )
}
