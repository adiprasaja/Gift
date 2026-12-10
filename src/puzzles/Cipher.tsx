import { useMemo, useRef, useState } from 'react'
import { CIPHER } from '../content'
import { evidenceOf } from '../store'
import { sfx } from '../sfx'
import { Shell, useWrong } from './Shell'
import { snd } from '../audio'

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const STEP = 360 / 26
const shiftText = (s: string, k: number) => s.replace(/[A-Z]/g, (c) => ABC[(ABC.indexOf(c) + k + 26 * 4) % 26])

export default function Cipher() {
  const ev = evidenceOf('cake')
  const secret = useMemo(() => shiftText(CIPHER.plain, CIPHER.shift), [])
  const [angle, setAngle] = useState(-STEP * 9) // mulai jauh dari jawaban
  const wheel = useRef<HTMLDivElement>(null)
  const drag = useRef<{ prev: number; acc: number } | null>(null)
  const last = useRef(0)
  const [locked, setLocked] = useState(false)
  // tahap 1: temukan huruf kunci di tulisan kue
  const [key, setKey] = useState(false)
  const [msg, wrong, shaking] = useWrong(['bukan huruf itu', 'hmm, huruf itu bagian dari kata', 'coba cari yang berdiri sendiri'])
  const [miss, setMiss] = useState<number | null>(null)

  // putaran roda dalam (plain) relatif ke luar (cipher): A dalam sejajar huruf luar ke-`offset`
  const offset = ((Math.round(-angle / STEP) % 26) + 26) % 26
  const decoded = shiftText(secret, -offset)
  const solved = locked

  // Kunci begitu posisi jawaban dilewati di antara dua gerakan, jadi putaran cepat pun tertangkap.
  const lockIfPassed = (from: number, to: number) => {
    const a = -from / STEP
    const b = -to / STEP
    for (let k = Math.ceil(Math.min(a, b) - 0.35); k <= Math.floor(Math.max(a, b) + 0.35); k++) {
      if (((k % 26) + 26) % 26 !== CIPHER.shift) continue
      drag.current = null
      setAngle(-k * STEP)
      setLocked(true)
      return true
    }
    return false
  }

  const pointerAngle = (e: React.PointerEvent) => {
    const r = wheel.current!.getBoundingClientRect()
    return (Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI
  }
  const tick = (a: number) => {
    const o = Math.round(a / STEP)
    if (o !== last.current) {
      last.current = o
      sfx('fx_paper_tap', 0.25)
    }
  }
  const nudge = (d: number) => {
    if (solved) return
    const a = Math.round(angle / STEP + d) * STEP
    tick(a)
    if (!lockIfPassed(angle, a)) setAngle(a)
  }

  return (
    <Shell ev={ev} solved={solved} shaking={shaking} steps={['cari huruf kunci', 'putar roda sandi']} step={key ? 1 : 0}>
      {!key ? (
        <div className="key-pick">
          <img src="/img/cake.webp" alt="kue Joyeux Anniversaire G" />
          <div className="key-side">
            <p>tulisan di atas kue. ketuk huruf yang jadi kunci sandinya</p>
            <div className="key-letters">
              {[...'JOYEUX ANNIVERSAIRE G'].map((c, i) =>
                c === ' ' ? (
                  <span key={i} className="key-gap" />
                ) : (
                  <button
                    key={i}
                    className={'key-l' + (miss === i ? ' bad' : '')}
                    data-answer={i === 20 || undefined}
                    onClick={() => {
                      if (i === 20) {
                        snd.good()
                        setKey(true)
                      } else {
                        setMiss(i)
                        wrong()
                        setTimeout(() => setMiss(null), 500)
                      }
                    }}
                  >
                    {c}
                  </button>
                ),
              )}
            </div>
            <p className="react">{msg ?? '\u00a0'}</p>
          </div>
        </div>
      ) : (
        <>
          <div className="cake-row">
            <div className="note">
              <small>pesan tersandi · kunci: G</small>
              <p className="mono">{secret}</p>
            </div>
          </div>
          <div
            className="wheel"
            ref={wheel}
            onPointerDown={(e) => {
              if (solved) return
              ;(e.target as Element).setPointerCapture(e.pointerId)
              drag.current = { prev: pointerAngle(e), acc: angle }
            }}
            onPointerMove={(e) => {
              if (!drag.current) return
              const pa = pointerAngle(e)
              let d = pa - drag.current.prev
              if (d > 180) d -= 360
              if (d < -180) d += 360
              const from = drag.current.acc
              const to = from - d
              drag.current = { prev: pa, acc: to }
              tick(to)
              if (!lockIfPassed(from, to)) setAngle(to)
            }}
            onPointerUp={() => {
              if (!drag.current) return
              drag.current = null
              setAngle(Math.round(angle / STEP) * STEP)
            }}
          >
            <div className="ring outer">
              {[...ABC].map((c, i) => (
                <span
                  key={c}
                  style={{
                    transform: `rotate(${i * STEP}deg) translateY(-118px)`,
                  }}
                >
                  {c}
                </span>
              ))}
            </div>
            <div className="ring inner" style={{ transform: `rotate(${-angle}deg)` }}>
              {[...ABC].map((c, i) => (
                <span
                  key={c}
                  className={c === 'A' ? 'a' : ''}
                  style={{
                    transform: `rotate(${i * STEP}deg) translateY(-84px)`,
                  }}
                >
                  {c.toLowerCase()}
                </span>
              ))}
            </div>
            <div className="hub">★</div>
          </div>
          <div className="tools">
            <button className="pill" onClick={() => nudge(-1)}>
              ◀
            </button>
            <button className="pill" onClick={() => nudge(1)}>
              ▶
            </button>
          </div>
          <p className={'react mono' + (solved ? ' gold' : '')}>{decoded}</p>
        </>
      )}
    </Shell>
  )
}
