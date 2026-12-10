import { useMemo } from 'react'
import { motion } from 'motion/react'
import { ticketCanvas } from './art'
import { CODE, EVIDENCE, TEXT, type EvidenceId } from './content'
import { primeFilm } from './film'
import { useGame } from './store'
import { startAmbient } from './ambient'

const EASE = [0.22, 1, 0.36, 1] as const
const rise = (delay: number) => ({
  initial: { opacity: 0, y: 22 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.8, delay, ease: EASE },
})

// Halaman penutup setelah film: semua bukti yang sudah dia kumpulkan, kodenya, dan satu bukti terakhir.
export default function Archive() {
  const go = useGame((s) => s.go)
  const restart = useGame((s) => s.restart)
  const ticket = useMemo(() => ticketCanvas(true).toDataURL('image/jpeg', 0.85), [])
  const photo: Record<EvidenceId, string> = { ticket, prambanan: '/img/prambanan.webp', cake: '/img/cake.webp', route: '/img/ride.webp' }
  const t = TEXT.archive
  return (
    <motion.div className="arc" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1 }}>
      <div className="arc-page">
        <motion.div className="arc-stamp" {...rise(0.2)}>
          {TEXT.conclusionStamp}
        </motion.div>
        <motion.h1 className="arc-title hand" {...rise(0.35)}>
          {t.title}
        </motion.h1>
        <div className="arc-board">
          {EVIDENCE.map((e, i) => (
            <motion.figure key={e.id} className="arc-card" {...rise(0.5 + i * 0.14)}>
              <img src={photo[e.id]} alt={e.title} style={e.id === 'ticket' ? { objectFit: 'contain', background: '#efe4cf' } : undefined} />
              <figcaption>
                {e.title}
                <b>{e.digit}</b>
              </figcaption>
            </motion.figure>
          ))}
        </div>
        <motion.p className="arc-code" {...rise(1.2)}>
          {CODE.slice(0, 2)}·{CODE.slice(2)}
        </motion.p>
        <motion.p className="arc-note" {...rise(1.35)}>
          {t.codeNote}
        </motion.p>
        <motion.figure className="arc-last" {...rise(1.5)}>
          <img src="/img/us.webp" alt="" />
          <figcaption>
            <small>{t.lastLabel}</small>
            {t.lastCaption}
          </figcaption>
        </motion.figure>
        <motion.div className="arc-actions" {...rise(1.7)}>
          <button
            className="cta"
            onClick={() => {
              primeFilm()
              go('film')
            }}
          >
            {'▶︎'} {TEXT.watchAgain}
          </button>
          <button
            className="ghost"
            onClick={() => {
              startAmbient()
              go('interior')
            }}
          >
            {TEXT.backInside}
          </button>
          <button
            className="ghost"
            onClick={() => {
              startAmbient()
              restart()
            }}
          >
            {TEXT.playAgain}
          </button>
        </motion.div>
      </div>
    </motion.div>
  )
}
