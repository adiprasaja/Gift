import { useEffect, useRef, useState } from 'react'
import { TITLE } from '../content'
import { startAmbient } from '../ambient'
import { snd } from '../audio'
import { sfx } from '../sfx'
import { confetti } from './confetti'

// Kado pembuka sebelum layar judul. Murni DOM/CSS supaya langsung tampil, sementara desa 3D dimuat di belakangnya.
// Urutan: pita lepas (1), tutup terbang + cahaya keluar (2), cahaya memenuhi layar & judul dipasang (3), kado memudar (4).
const AT = [0, 380, 1150, 1900, 2900]

export default function GiftIntro({ onReveal, onDone }: { onReveal: () => void; onDone: () => void }) {
  const [stage, setStage] = useState(0)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  useEffect(() => {
    const list = timers.current
    return () => list.forEach(clearTimeout)
  }, [])

  // audio harus dimulai langsung di dalam ketukan (aturan iOS)
  const open = () => {
    if (stage > 0) return
    startAmbient()
    snd.pop()
    snd.whoosh()
    import('../world/Stage')
    setStage(1)
    const k = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.4 : 1
    timers.current = [
      setTimeout(() => {
        setStage(2)
        snd.sparkle()
        snd.fanfare()
        sfx('fx_chime', 0.4)
        confetti({ x: 0.5, y: 0.42, n: 120, power: 1.1 })
        setTimeout(() => confetti({ up: false, n: 60 }), 350)
      }, AT[1] * k),
      setTimeout(() => {
        setStage(3)
        onReveal()
      }, AT[2] * k),
      setTimeout(() => setStage(4), AT[3] * k),
      setTimeout(onDone, AT[4] * k),
    ]
  }

  return (
    <button data-sfx="none" className={`gift-scene gift-s${stage}`} onClick={open} aria-label={TITLE.giftHint} autoFocus>
      <span className="gift-bokeh" aria-hidden>
        {Array.from({ length: 7 }, (_, i) => (
          <i key={i} />
        ))}
      </span>
      <span className="gift-stage" aria-hidden>
        <span className="gift-rays" />
        <span className="gift-glow" />
        <span className="gift-shadow" />
        <span className="gift-box">
          <span className="gift-body" />
          <span className="gift-lid">
            <svg className="gift-bow" viewBox="0 0 120 64">
              <path className="loop l" d="M58 46C40 52 10 50 8 32 6 16 24 10 36 18c10 7 18 18 22 28z" />
              <path className="loop r" d="M62 46c18 6 48 4 50-14 2-16-16-22-28-14-10 7-18 18-22 28z" />
              <path className="loop-in" d="M54 42C42 44 22 40 22 31c0-6 8-8 14-4 8 5 14 10 18 15zM66 42c12 2 32-2 32-11 0-6-8-8-14-4-8 5-14 10-18 15z" />
              <rect className="knot" x="50" y="34" width="20" height="18" rx="6" />
            </svg>
            <span className="gift-tag">
              <span>{TITLE.giftTag}</span>
            </span>
          </span>
        </span>
        <span className="gift-burst">
          {Array.from({ length: 14 }, (_, i) => (
            <i key={i} style={{ '--a': `${i * (360 / 14) + (i % 2) * 9}deg`, '--d': `${i % 3 === 0 ? 1.25 : i % 3 === 1 ? 0.95 : 1.1}` } as React.CSSProperties} />
          ))}
        </span>
      </span>
      <span className="gift-hint">
        <i aria-hidden className="gift-hint-dot" />
        {TITLE.giftHint}
      </span>
      <span className="gift-flash" aria-hidden />
    </button>
  )
}
