import { useEffect } from 'react'
import { earn } from '../stickers'
import { motion } from 'motion/react'
import { EVIDENCE, type Evidence } from '../content'
import { useGame } from '../store'
import { snd } from '../audio'
import { confetti } from './confetti'

const EASE = [0.22, 1, 0.36, 1] as const

// Kartu "bukti terpecahkan": angka baru melompat ke slot kode, lalu otomatis kembali ke desa.
// Ukurannya mengikuti layar (landscape HP, laptop, maupun tegak). Ketuk untuk lanjut lebih cepat.
export default function SolvedCard({ ev, onEnd }: { ev: Evidence; onEnd: () => void }) {
  const solved = useGame((s) => s.solved)
  useEffect(() => {
    const a = setTimeout(() => snd.chapter(), 250)
    const b = setTimeout(() => {
      snd.pickup()
      confetti({ x: 0.5, y: 0.45, n: 60, power: 0.8, kinds: ['paper', 'star', 'heart'] })
    }, 1000)
    const c = setTimeout(onEnd, 5500)
    // 4 bukti tanpa minta petunjuk sama sekali
    const g = useGame.getState()
    if (g.solved.length >= 4 && !g.stats.hintUsed) setTimeout(() => earn('detective'), 1400)
    return () => [a, b, c].forEach(clearTimeout)
  }, [onEnd])
  return (
    <motion.div className="solved-card-wrap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={onEnd} role="dialog" aria-label={`kenangan ${ev.no} ditemukan`}>
      <motion.div className="solved-card" initial={{ scale: 0.8, y: 30, rotate: -2 }} animate={{ scale: 1, y: 0, rotate: 0 }} transition={{ duration: 0.55, ease: EASE }}>
        <motion.div className="sc-digit" initial={{ rotateY: 180, scale: 0.4 }} animate={{ rotateY: 0, scale: 1 }} transition={{ delay: 0.35, duration: 0.7, ease: EASE }}>
          {ev.digit}
        </motion.div>
        <div className="sc-text">
          <small>kenangan #{ev.no} · {ev.title}</small>
          <motion.b className="sc-stamp" initial={{ scale: 2.2, opacity: 0, rotate: -12 }} animate={{ scale: 1, opacity: 1, rotate: -6 }} transition={{ delay: 0.6, duration: 0.35 }}>
            terpecahkan!
          </motion.b>
          <p>{ev.solvedCaption}</p>
          <motion.q className="sc-memory" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.6, duration: 0.6 }}>
            {ev.memory} <cite>— Galih</cite>
          </motion.q>
          <div className="sc-code" aria-label="kode gembok">
            {EVIDENCE.map((e) => {
              const has = solved.includes(e.id)
              const isNew = e.id === ev.id
              return (
                <motion.span
                  key={e.id}
                  className={(has ? 'got' : '') + (isNew ? ' new' : '')}
                  initial={isNew ? { scale: 0.2 } : false}
                  animate={isNew ? { scale: [0.2, 1.35, 1] } : undefined}
                  transition={{ delay: 1, duration: 0.5 }}
                >
                  {has ? e.digit : '·'}
                </motion.span>
              )
            })}
          </div>
          <i className="sc-tap">ketuk untuk lanjut</i>
        </div>
        {/* kenangan yang "terbuka" bersama angkanya */}
        <motion.figure className="sc-photo" initial={{ opacity: 0, rotate: 14, y: 40, scale: 0.7 }} animate={{ opacity: 1, rotate: 4, y: 0, scale: 1 }} transition={{ delay: 1.1, type: 'spring', stiffness: 160, damping: 13 }}>
          <img src={ev.photo} alt="" />
          <figcaption>kenangan #{ev.no}</figcaption>
        </motion.figure>
      </motion.div>
      <div className="sc-bar" />
    </motion.div>
  )
}
