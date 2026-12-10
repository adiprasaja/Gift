import { useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { EVIDENCE, type Evidence } from '../content'
import { useGame } from '../store'
import { sfx } from '../sfx'
import { snd } from '../audio'
import { isPaused } from '../settings'

// Petunjuk bertingkat: ketukan 1 = petunjuk kecil (langsung), ketukan 2 = petunjuk besar
// (10 detik kemudian), ketukan 3 = bagian jawaban disorot (10 detik kemudian).
const HINT_GAP = 10 // detik antar-petunjuk
const SKIP_AFTER = 25 // detik setelah sorotan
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

export function Shell({
  ev,
  children,
  solved,
  shaking = false,
  hold = 1700,
  steps,
  step = 0,
}: {
  ev: Evidence
  children: ReactNode
  solved: boolean
  shaking?: boolean
  hold?: number
  steps?: string[]
  step?: number
}) {
  const back = useGame((s) => s.back)
  const solve = useGame((s) => s.solve)
  const done = useGame((s) => s.solved)
  const [t, setT] = useState(0)
  const [shown, setShown] = useState(0)
  const [lastAt, setLastAt] = useState(-HINT_GAP)

  useEffect(() => {
    // jam petunjuk ikut berhenti saat jeda
    const id = setInterval(() => !isPaused() && setT((v) => v + 1), 1000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (!solved) return
    sfx('fx_chime', 0.7)
    snd.fanfare()
    const id = setTimeout(solve, hold)
    return () => clearTimeout(id)
  }, [solved, solve, hold])

  const wait = Math.max(0, Math.ceil(lastAt + HINT_GAP - t))
  const ready = shown === 0 || wait === 0
  const canSkip = shown >= 3 && t >= lastAt + SKIP_AFTER

  return (
    <motion.div
      className="sheet"
      initial={{ opacity: 0, y: 80, rotate: -2, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
      exit={{ opacity: 0, y: 60, rotate: 1.5, scale: 0.97 }}
      transition={{ duration: 0.55, ease: EASE }}
    >
      <header className="sheet-head">
        <button className="ghost back" onClick={back} aria-label="kembali ke desa">
          ← desa
        </button>
        <div className="sheet-title">
          <small>KENANGAN #{ev.no}</small>
          <h2>{ev.title}</h2>
        </div>
        <div className="progress" aria-label={`${done.length} dari 4 kenangan ditemukan`}>
          {EVIDENCE.map((e) => (
            <i key={e.id} className={(done.includes(e.id) ? 'got' : '') + (e.id === ev.id ? ' here' : '')} />
          ))}
        </div>
      </header>
      <p className="brief">{ev.brief}</p>
      {steps && (
        <ol className="pz-steps" aria-label="tahap">
          {steps.map((label, i) => (
            <li key={label} className={i < step || solved ? 'ok' : i === step ? 'now' : ''}>
              <b>{i + 1}</b> {label}
            </li>
          ))}
        </ol>
      )}
      <motion.div
        className={'stage' + (solved ? ' solved' : '') + (shown >= 3 && !solved ? ' hl' : '')}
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
          {shown >= 3 && (
            <motion.p key="hl" className="hint" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
              <b>sorotan</b> lihat bagian yang bersinar ✦
            </motion.p>
          )}
        </AnimatePresence>
        <div className="hint-row">
          {shown < 3 && !solved && (
            <button
              className={'pill' + (ready ? ' glow' : '')}
              disabled={!ready}
              onClick={() => {
                sfx('fx_pen_scribble', 0.4)
                setShown((v) => v + 1)
                setLastAt(t)
                useGame.getState().stat({ hintUsed: true })
              }}
            >
              {!ready ? `petunjuk berikutnya ${wait} dtk` : shown === 0 ? '✦ Petunjuk' : shown === 1 ? '✦ Petunjuk lebih jelas' : '✦ Sorot jawabannya'}
            </button>
          )}
          {canSkip && !solved && (
            <button className="pill" onClick={solve}>
              lewati yang ini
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
    snd.bad()
    setShaking(true)
    setTimeout(() => setShaking(false), 450)
    if (!lines.length) return
    setMsg(lines[i % lines.length])
    setI(i + 1)
    setTimeout(() => setMsg(null), 1600)
  }
  return [msg, say, shaking] as const
}
