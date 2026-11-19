import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CODE, EVIDENCE, TEXT, type EvidenceId } from './content'
import { filmElement, holdFilm, playFilm, primeFilm, useLandscape } from './film'
import { useGame, evidenceOf, type Phase } from './store'
import { useToast, toast } from './toast'
import { sfx } from './sfx'
import { startAmbient, stopAmbient, toggleAmbient, useAmbient } from './ambient'
import { Conclusion, CONCLUSION_FRAMES, Intro, INTRO_FRAMES, Solved, SOLVED_FRAMES } from './remotion/Scenes'
import Cutscene from './remotion/Cutscene'
import Ticket from './puzzles/Ticket'
import Stars from './puzzles/Stars'
import Cipher from './puzzles/Cipher'
import Route from './puzzles/Route'
import Archive from './Archive'
import Envelope from './Envelope'

const Desk = lazy(() => import('./three/Desk'))
const EASE = [0.22, 1, 0.36, 1] as const
const PUZZLE = { ticket: Ticket, prambanan: Stars, cake: Cipher, route: Route }

const hasWebGL = (() => {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
})()

function Start() {
  const unlocked = useGame((s) => s.unlocked)
  const go = useGame((s) => s.go)
  const restart = useGame((s) => s.restart)
  return (
    <motion.div className="start" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      {unlocked ? (
        <>
          <div className="motes" aria-hidden>
            {Array.from({ length: 18 }, (_, i) => (
              <i key={i} style={{ left: `${(i * 53) % 100}%`, animationDelay: `${(i * 0.7) % 6}s`, animationDuration: `${7 + (i % 5)}s` }} />
            ))}
          </div>
          <motion.h1 className="hand" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: EASE }}>
            {TEXT.welcomeBack}
          </motion.h1>
          <motion.button
            className="cta"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.25, ease: EASE }}
            onClick={() => {
              primeFilm()
              go('film')
            }}
          >
            {'▶\uFE0E'} {TEXT.watchAgain}
          </motion.button>
          <button
            className="ghost"
            onClick={() => {
              startAmbient()
              go('archive')
            }}
          >
            {TEXT.toArchive}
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
        </>
      ) : (
        <Envelope
          onOpen={() => {
            sfx('fx_seal_open', 0.7)
            startAmbient()
            import('./three/Desk') // muat meja 3D selagi amplop dan intro diputar
          }}
          // kalau sudah pernah main dan keluar di tengah jalan, langsung kembali ke meja
          onDone={() => go(useGame.getState().solved.length ? 'desk' : 'intro')}
        />
      )}
    </motion.div>
  )
}

function IntroScene() {
  const go = useGame((s) => s.go)
  const [ended, setEnded] = useState(false)
  return (
    <div className="layer">
      <Cutscene component={Intro} frames={INTRO_FRAMES} props={{ lines: TEXT.intro }} onEnd={() => setEnded(true)} />
      <AnimatePresence>
        {ended && (
          <motion.button
            className="cta float"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            onClick={() => {
              sfx('fx_page_flip', 0.6)
              go('desk')
              setTimeout(() => toast(TEXT.deskHint, 3200), 900)
            }}
          >
            {TEXT.openCase}
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  )
}

function Hud() {
  const solved = useGame((s) => s.solved)
  const phase = useGame((s) => s.phase)
  const announced = useRef(solved.length)
  useEffect(() => {
    if (phase === 'desk' && solved.length === 4 && announced.current < 4) {
      announced.current = 4
      setTimeout(() => toast(TEXT.boxReady, 3500), 400)
    }
  }, [phase, solved.length])
  return (
    <div className="hud">
      <small>KODE</small>
      <div className="slots">
        {EVIDENCE.map((e) => (
          <span key={e.id} className={solved.includes(e.id) ? 'got' : ''}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.b
                key={solved.includes(e.id) ? 'd' : 'x'}
                initial={{ scale: 2.2, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ type: 'spring', stiffness: 380, damping: 18 }}
              >
                {solved.includes(e.id) ? e.digit : '·'}
              </motion.b>
            </AnimatePresence>
          </span>
        ))}
      </div>
    </div>
  )
}

function LockPanel() {
  const digits = useGame((s) => s.digits)
  const setDigit = useGame((s) => s.setDigit)
  const back = useGame((s) => s.back)
  const right = digits.join('') === CODE
  const dir = useRef([1, 1, 1, 1])
  useEffect(() => {
    filmElement() // mulai memuat film sebelum gemboknya terbuka
  }, [])
  const step = (i: number, d: number) => {
    dir.current[i] = d
    setDigit(i, digits[i] + d)
    sfx('fx_paper_tap', 0.4)
  }
  return (
    <motion.div
      className={'lockpanel' + (right ? ' right' : '')}
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 30 }}
      transition={{ duration: 0.45, ease: EASE }}
    >
      <p>{right ? 'klik!' : TEXT.lockHint}</p>
      <div className="dials">
        {digits.map((d, i) => (
          <div key={i} className="dial">
            <button onClick={() => step(i, 1)} aria-label={`angka ${i + 1} naik`}>
              ▲
            </button>
            <div className="window">
              <AnimatePresence mode="popLayout" initial={false} custom={dir.current[i]}>
                <motion.b
                  key={d}
                  custom={dir.current[i]}
                  variants={{
                    enter: (s: number) => ({ y: s * 30, opacity: 0 }),
                    center: { y: 0, opacity: 1 },
                    exit: (s: number) => ({ y: s * -30, opacity: 0 }),
                  }}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.22, ease: EASE }}
                >
                  {d}
                </motion.b>
              </AnimatePresence>
            </div>
            <button onClick={() => step(i, -1)} aria-label={`angka ${i + 1} turun`}>
              ▼
            </button>
          </div>
        ))}
      </div>
      <button className="ghost" onClick={back}>
        ← meja
      </button>
    </motion.div>
  )
}

// Film baru diputar setelah HP diputar ke landscape (atau dia memilih nonton tegak).
function Film() {
  const go = useGame((s) => s.go)
  const landscape = useLandscape()
  const [ended, setEnded] = useState(false)
  const [started, setStarted] = useState(false)
  const [portraitOk, setPortraitOk] = useState(false)
  const [needTap, setNeedTap] = useState(false)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const holder = useRef<HTMLDivElement>(null)

  useEffect(() => {
    stopAmbient()
    const v = filmElement()
    v.controls = true
    v.onended = () => setEnded(true)
    v.onerror = () => setFailed(true)
    // pesan memuat baru muncul kalau tertahan cukup lama, supaya tidak berkedip
    let wait: ReturnType<typeof setTimeout> | undefined
    v.onwaiting = () => {
      clearTimeout(wait)
      wait = setTimeout(() => setLoading(true), 900)
    }
    v.onplaying = () => {
      clearTimeout(wait)
      setLoading(false)
    }
    holder.current?.appendChild(v)
    return () => {
      clearTimeout(wait)
      v.pause()
      v.onended = v.onerror = v.onwaiting = v.onplaying = null
      v.remove()
    }
  }, [])

  useEffect(() => {
    if (started) return
    if (landscape || portraitOk) {
      setStarted(true)
      playFilm().catch(() => setNeedTap(true))
    } else holdFilm()
  }, [landscape, portraitOk, started])

  return (
    <motion.div className="film" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.2 }}>
      <div ref={holder} className="film-holder" hidden={ended || !started} />
      <AnimatePresence>
        {!started && (
          <motion.div className="rotate" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="phone" aria-hidden>
              <span>{'▶\uFE0E'}</span>
            </div>
            <p className="hand big">putar HP-mu ke samping, ya</p>
            <p className="sub">filmnya diputar begitu layarnya landscape</p>
            <p className="rotate-note">kalau layarnya nggak ikut berputar, matikan dulu kunci rotasi di Control Center</p>
            <button
              className="ghost"
              onClick={() => {
                primeFilm()
                setPortraitOk(true)
              }}
            >
              nonton tegak saja
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      {started && needTap && !ended && (
        <button
          className="cta play"
          onClick={() => {
            setNeedTap(false)
            filmElement().play().catch(() => setNeedTap(true))
          }}
        >
          {'▶\uFE0E'} putar filmnya
        </button>
      )}
      {started && loading && !ended && !failed && <p className="film-wait hand">sebentar, filmnya lagi dimuat…</p>}
      {failed && !ended && (
        <div className="film-failed">
          <p className="hand">filmnya belum mau keputar. coba cek sinyalnya, ya.</p>
          <button
            className="cta"
            onClick={() => {
              setFailed(false)
              const v = filmElement()
              const at = v.currentTime
              v.load()
              v.currentTime = at
              v.play().catch(() => setNeedTap(true))
            }}
          >
            coba lagi
          </button>
        </div>
      )}
      {ended && (
        <div className="closing">
          {TEXT.closing.split('\n').map((l, i) => (
            <p key={i} className={i === 0 ? 'hand big' : 'hand'}>
              {l}
            </p>
          ))}
          <button
            className="cta"
            onClick={() => {
              startAmbient()
              go('archive')
            }}
          >
            {TEXT.toArchive}
          </button>
        </div>
      )}
    </motion.div>
  )
}

function FallbackDesk() {
  const solved = useGame((s) => s.solved)
  const open = useGame((s) => s.open)
  const go = useGame((s) => s.go)
  return (
    <div className="fallback">
      {EVIDENCE.map((e) => (
        <button key={e.id} className={'card' + (solved.includes(e.id) ? ' got' : '')} onClick={() => open(e.id)}>
          <small>BUKTI #{e.no}</small>
          {e.title}
        </button>
      ))}
      <button
        className="card box"
        onClick={() => (solved.length === 4 ? go('lock') : toast(TEXT.boxLocked))}
      >
        🎁 kotak terkunci
      </button>
    </div>
  )
}

export default function App() {
  const phase = useGame((s) => s.phase)
  const active = useGame((s) => s.active)
  const back = useGame((s) => s.back)
  const go = useGame((s) => s.go)
  const msg = useToast((s) => s.msg)
  const toastKey = useToast((s) => s.key)
  const Puzzle = active ? PUZZLE[active] : null
  const ev = active ? evidenceOf(active) : null
  const showDesk = !['start', 'intro', 'end', 'film', 'archive'].includes(phase) // WebGL mati saat film supaya iPhone tidak panas

  useEffect(() => {
    if (phase === 'opening' && !hasWebGL) setTimeout(() => go('conclusion'), 600)
  }, [phase, go])

  return (
    <main className="app">
      {showDesk && (hasWebGL ? (
        <div className="layer">
          <Suspense fallback={<div className="loading hand">menyiapkan meja…</div>}>
            <Desk />
          </Suspense>
        </div>
      ) : (
        phase === 'desk' && <FallbackDesk />
      ))}

      {showDesk && phase !== 'conclusion' && <Hud />}

      <AnimatePresence>
        {(phase === 'start' || phase === 'end') && <Start key="start" />}
      </AnimatePresence>
      {phase === 'intro' && <IntroScene />}

      <AnimatePresence>{phase === 'puzzle' && Puzzle && <Puzzle key={active} />}</AnimatePresence>

      {phase === 'solved' && ev && (
        <div className="layer">
          <Cutscene
            component={Solved}
            frames={SOLVED_FRAMES}
            props={{ no: ev.no, digit: ev.digit, title: ev.title, caption: ev.solvedCaption }}
            onEnd={back}
          />
        </div>
      )}

      <AnimatePresence>{phase === 'lock' && <LockPanel key="lock" />}</AnimatePresence>

      {phase === 'conclusion' && <ConclusionScene />}
      {phase === 'film' && <Film />}
      {phase === 'archive' && <Archive />}

      <AnimatePresence>
        {msg && (
          <motion.div
            key={toastKey}
            className="toast"
            role="status"
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.3, ease: EASE }}
          >
            {msg}
          </motion.div>
        )}
      </AnimatePresence>
      {(phase === 'desk' || phase === 'lock') && <MuteToggle />}
      {phase !== 'film' && phase !== 'archive' && <div className="grain" aria-hidden />}
    </main>
  )
}

function MuteToggle() {
  const muted = useAmbient((s) => s.muted)
  return (
    <button className={'mute' + (muted ? ' off' : '')} onClick={toggleAmbient} aria-label={muted ? 'nyalakan suara latar' : 'matikan suara latar'}>
      ♪
    </button>
  )
}

function ConclusionScene() {
  const go = useGame((s) => s.go)
  const [ended, setEnded] = useState(false)
  return (
    <div className="layer">
      <Cutscene
        component={Conclusion}
        frames={CONCLUSION_FRAMES}
        props={{ stamp: TEXT.conclusionStamp, lines: TEXT.conclusion }}
        onEnd={() => setEnded(true)}
      />
      {ended && (
        <motion.button
          className="cta float"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          onClick={() => {
            primeFilm()
            go('film')
          }}
        >
          {TEXT.toFilm}
        </motion.button>
      )}
    </div>
  )
}

// Hanya di mode dev (tidak ikut ke versi online): lompat antar fase lewat URL untuk ngetes,
// misalnya ?phase=desk&solved=4&active=ticket. Dipakai tools/snap.mjs dan tools/play.mjs.
if (import.meta.env.DEV) {
  const q = new URLSearchParams(location.search)
  const phase = q.get('phase') as Phase | null
  if (phase)
    useGame.setState({
      phase,
      solved: EVIDENCE.slice(0, Number(q.get('solved') ?? 0)).map((e) => e.id),
      active: (q.get('active') as EvidenceId | null) ?? null,
    })
}
