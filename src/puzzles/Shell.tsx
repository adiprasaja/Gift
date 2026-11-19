import { useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { EVIDENCE, type Evidence } from '../content'
import { useGame } from '../store'
import { sfx } from '../sfx'

const HINT_AT = [40, 80] // detik
const SKIP_AFTER = 25 // detik setelah hint kedua
const EASE = [0.22, 1, 0.36, 1] as const

// Percikan emas saat bukti terpecahkan.
function Burst() {
  return (
    <div className="burst" aria-hidden>
      {Array.from({ length: 22 }, (_, i) => {
        const a = (i / 22) * Math.PI * 2 + (i % 2) * 0.15
        const d = 90 + (i % 5) * 26
        return (
          <motion.span
            key={i}
            initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
            animate={{ x: Math.cos(a) * d, y: Math.sin(a) * d, opacity: 0, scale: 0.4 }}
            transition={{ duration: 1.1, ease: EASE, delay: (i % 3) * 0.04 }}
          />
        )
      })}
    </div>
  )
}

export function Shell({ ev, children, solved, shaking = false, hold = 1700 }: { ev: Evidence; children: ReactNode; solved: boolean; shaking?: boolean; hold?: number }) {
  const back = useGame((s) => s.back)
  const solve = useGame((s) => s.solve)
  const done = useGame((s) => s.solved)
  const [t, setT] = useState(0)
  const [shown, setShown] = useState(0)

  useEffect(() => {
    const id = setInterval(() => setT((v) => v + 1), 1000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (!solved) return
    sfx('fx_chime', 0.7)
    const id = setTimeout(solve, hold)
    return () => clearTimeout(id)
  }, [solved, solve, hold])

  const available = HINT_AT.filter((s) => t >= s).length
  const canSkip = shown >= 2 && t >= HINT_AT[1] + SKIP_AFTER

  return (
    <motion.div
      className="sheet"
      initial={{ opacity: 0, y: 80, rotate: -2, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
      exit={{ opacity: 0, y: 60, rotate: 1.5, scale: 0.97 }}
      transition={{ duration: 0.55, ease: EASE }}
    >
      <header className="sheet-head">
        <button className="ghost back" onClick={back} aria-label="kembali ke meja">
          ← meja
        </button>
        <div className="sheet-title">
          <small>BUKTI #{ev.no}</small>
          <h2>{ev.title}</h2>
        </div>
        <div className="progress" aria-label={`${done.length} dari 4 bukti terpecahkan`}>
          {EVIDENCE.map((e) => (
            <i key={e.id} className={(done.includes(e.id) ? 'got' : '') + (e.id === ev.id ? ' here' : '')} />
          ))}
        </div>
      </header>
      <p className="brief">{ev.brief}</p>
      <motion.div
        className={'stage' + (solved ? ' solved' : '')}
        animate={shaking ? { x: [0, -9, 8, -6, 4, 0] } : { x: 0 }}
        transition={{ duration: 0.42, ease: 'easeOut' }}
      >
        {children}
        {solved && <Burst />}
      </motion.div>
      <footer className="hints">
        <AnimatePresence initial={false}>
          {ev.hints.slice(0, shown).map((h, i) => (
            <motion.p
              key={i}
              className="hint"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              transition={{ duration: 0.35, ease: EASE }}
            >
              <b>petunjuk {i + 1}</b> {h}
            </motion.p>
          ))}
        </AnimatePresence>
        <div className="hint-row">
          {shown < 2 && !solved && (
            <button
              className={'pill' + (available > shown ? ' glow' : '')}
              disabled={available <= shown}
              onClick={() => {
                sfx('fx_pen_scribble', 0.4)
                setShown((v) => v + 1)
              }}
            >
              {available > shown ? '✦ minta petunjuk' : 'petunjuk segera tersedia…'}
            </button>
          )}
          {canSkip && !solved && (
            <button className="pill" onClick={solve}>
              lewati bukti ini
            </button>
          )}
        </div>
      </footer>
    </motion.div>
  )
}

// Reaksi lucu + getar singkat saat jawaban salah.
export function useWrong(lines: string[]) {
  const [i, setI] = useState(0)
  const [msg, setMsg] = useState<string | null>(null)
  const [shaking, setShaking] = useState(false)
  const say = () => {
    setShaking(true)
    setTimeout(() => setShaking(false), 450)
    if (!lines.length) return
    setMsg(lines[i % lines.length])
    setI(i + 1)
    setTimeout(() => setMsg(null), 1600)
  }
  return [msg, say, shaking] as const
}
