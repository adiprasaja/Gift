import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { woodCanvas } from './art'
import { TEXT } from './content'

// Layar pertama setelah tap NFC. Tanpa WebGL, supaya langsung muncul tanpa menunggu bundle meja 3D.
// Urutan: segel retak (1), tutup terbuka (2), surat naik (3), surat memenuhi layar lalu menjadi intro (4).
const STAGE_AT = [0, 350, 950, 2400, 3100]

function Wax({ id }: { id: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      <defs>
        <radialGradient id={id} cx="38%" cy="32%" r="75%">
          <stop offset="0%" stopColor="#c8383c" />
          <stop offset="62%" stopColor="#8f1d22" />
          <stop offset="100%" stopColor="#5e1014" />
        </radialGradient>
      </defs>
      <path
        fill={`url(#${id})`}
        d="M50 4c8-1 13 4 21 6 8 3 11 10 16 16 5 7 9 14 8 23-1 8-5 14-7 22-3 8-10 12-17 17-7 4-13 8-21 8s-15-3-22-7c-7-5-14-9-18-17-3-7-3-15-5-23-1-8 2-15 7-22 4-7 8-14 16-18 7-3 14-4 22-5z"
      />
      <circle cx="50" cy="50" r="31" fill="none" stroke="rgba(0,0,0,.28)" strokeWidth="2.5" />
      <circle cx="50" cy="51" r="31" fill="none" stroke="rgba(255,190,170,.2)" strokeWidth="1" />
      <path
        fill="#f0cf7d"
        d="M50 69S31 58 26 47c-4-8 0-17 9-18 6-1 11 2 15 8 4-6 9-9 15-8 9 1 13 10 9 18-5 11-24 22-24 22z"
      />
    </svg>
  )
}

export default function Envelope({ onOpen, onDone }: { onOpen: () => void; onDone: () => void }) {
  const [stage, setStage] = useState(0)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const wood = useMemo(() => woodCanvas().toDataURL('image/jpeg', 0.8), [])

  useEffect(() => {
    const list = timers.current
    return () => list.forEach(clearTimeout)
  }, [])

  // onOpen harus jalan langsung di dalam ketukan: iOS hanya mengizinkan audio dimulai dari sini.
  const open = () => {
    if (stage > 0) return
    onOpen()
    setStage(1)
    const speed = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.25 : 1
    timers.current = [
      setTimeout(() => setStage(2), STAGE_AT[1] * speed),
      setTimeout(() => setStage(3), STAGE_AT[2] * speed),
      setTimeout(() => setStage(4), STAGE_AT[3] * speed),
      setTimeout(onDone, STAGE_AT[4] * speed),
    ]
  }

  return (
    <button className={`env-scene env-s${stage}`} onClick={open} aria-label={TEXT.startTap} style={{ backgroundImage: `url(${wood})` }}>
      <span className="env-light" aria-hidden />
      <motion.span
        className="env"
        initial={{ opacity: 0, y: 26, rotate: -3 }}
        animate={{ opacity: 1, y: 0, rotate: -1.2 }}
        transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
      >
        <span className="env-back" />
        <span className="env-letter">
          <span className="env-letter-line">{TEXT.intro[0]}</span>
        </span>
        <svg className="env-pocket" viewBox="0 0 340 240" preserveAspectRatio="none" aria-hidden>
          <path className="env-side" d="M0 0 170 128 0 240z" />
          <path className="env-side" d="M340 0 170 128 340 240z" />
          <path className="env-bottom" d="M0 240 158 118q12-9 24 0L340 240z" />
        </svg>
        <span className="env-to">untuk adek kecil</span>
        <svg className="env-flap" viewBox="0 0 340 136" preserveAspectRatio="none" aria-hidden>
          <path d="M0 0H340L184 124q-14 11-28 0z" />
        </svg>
        <span className="env-seal">
          <span className="env-half left">
            <Wax id="wax-l" />
          </span>
          <span className="env-half right">
            <Wax id="wax-r" />
          </span>
        </span>
      </motion.span>
      <motion.span className="env-hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.2, delay: 1 }}>
        {TEXT.startTap}
      </motion.span>
      <span className="env-dim" aria-hidden />
    </button>
  )
}
