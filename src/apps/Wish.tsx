import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { WISH } from '../content'
import { sfx } from '../sfx'
import { gameNow } from '../settings'

// Kue dengan tiga lilin. Tiup ke mic (atau ketuk lilinnya) sampai semua padam.
const CANDLES = 3

function useBlow(on: boolean, onBlow: () => void) {
  const [state, setState] = useState<'idle' | 'listening' | 'denied'>('idle')
  const cb = useRef(onBlow)
  useEffect(() => {
    cb.current = onBlow
  })
  useEffect(() => {
    if (!on) return
    let stream: MediaStream | null = null
    let ctx: AudioContext | null = null
    let raf = 0
    let loud = 0
    let cancelled = false
    navigator.mediaDevices
      ?.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false } })
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop())
        stream = s
        ctx = new AudioContext()
        const an = ctx.createAnalyser()
        an.fftSize = 512
        ctx.createMediaStreamSource(s).connect(an)
        const buf = new Uint8Array(an.fftSize)
        setState('listening')
        let last = gameNow()
        const tick = (t: number) => {
          an.getByteTimeDomainData(buf)
          let sum = 0
          for (const v of buf) sum += ((v - 128) / 128) ** 2
          const rms = Math.sqrt(sum / buf.length)
          // tiupan = suara keras yang bertahan sebentar
          loud = rms > 0.12 ? loud + (t - last) : Math.max(0, loud - (t - last) * 2)
          last = t
          if (loud > 220) {
            loud = 0
            cb.current()
          }
          raf = requestAnimationFrame(tick)
        }
        raf = requestAnimationFrame(tick)
      })
      .catch(() => setState('denied'))
    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      stream?.getTracks().forEach((t) => t.stop())
      ctx?.close()
    }
  }, [on])
  return state
}

export default function Wish({ onDone }: { onDone: () => void }) {
  const [lit, setLit] = useState(() => Array(CANDLES).fill(true) as boolean[])
  const [mic, setMic] = useState(false)
  const out = lit.every((l) => !l)
  const blowOne = () =>
    setLit((l) => {
      const i = l.findIndex((x) => x)
      if (i < 0) return l
      sfx('fx_paper_tap', 0.5)
      const n = [...l]
      n[i] = false
      return n
    })
  const micState = useBlow(mic && !out, blowOne)

  useEffect(() => {
    if (out) sfx('fx_chime', 0.7)
  }, [out])

  return (
    <div className="wish">
      <p className="wish-title">{out ? WISH.done : WISH.title}</p>
      <div className={'cake' + (out ? ' out' : '')}>
        <div className="candles">
          {lit.map((on, i) => (
            <button
              key={i}
              className={'candle' + (on ? ' on' : '')}
              onClick={() => {
                if (!on) return
                sfx('fx_paper_tap', 0.5)
                setLit((l) => l.map((x, j) => (j === i ? false : x)))
              }}
              aria-label={`lilin ${i + 1}`}
            >
              <i className="flame" />
              <i className="smoke" />
            </button>
          ))}
        </div>
        <div className="tier top" />
        <div className="tier mid" />
        <div className="tier base" />
        <div className="plate" />
      </div>
      {out && (
        <div className="confetti" aria-hidden>
          {Array.from({ length: 36 }, (_, i) => (
            <motion.i
              key={i}
              style={{ left: `${(i * 29) % 100}%`, background: ['#ff8fab', '#ffd166', '#8ecae6', '#cdb4db', '#b8f2c9'][i % 5] }}
              initial={{ y: -20, opacity: 1, rotate: 0 }}
              animate={{ y: 340, opacity: 0, rotate: 360 * (i % 2 ? 1 : -1) }}
              transition={{ duration: 1.8 + (i % 5) * 0.25, delay: (i % 7) * 0.08, ease: 'easeIn' }}
            />
          ))}
        </div>
      )}
      <div className="wish-actions">
        {out ? (
          <button className="px-btn primary" onClick={onDone}>
            lanjut ♥
          </button>
        ) : (
          <>
            <p className="wish-hint">{micState === 'listening' ? 'aku dengerin… tiup yang kencang!' : micState === 'denied' ? 'mic-nya nggak bisa dipakai. ketuk lilinnya aja, ya.' : WISH.blowHint}</p>
            {micState === 'idle' && (
              <button className="px-btn" onClick={() => setMic(true)}>
                {WISH.useMic}
              </button>
            )}
            <button className="px-btn primary" onClick={blowOne}>
              {WISH.tap}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
