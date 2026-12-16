import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CODE, CREDITS, EVIDENCE, PROLOGUE, STORY, TEXT, TITLE, type EvidenceId } from './content'
import { filmElement, holdFilm, playFilm, primeFilm, useLandscape } from './film'
import { allReels, allSolved, useGame, evidenceOf, type Phase } from './store'
import { clearToast, toast, useToast } from './toast'
import { sfx } from './sfx'
import { snd } from './audio'
import { Glyph, Icon } from './ui/icons'
import { confetti } from './ui/confetti'
import { PhaseWipe } from './ui/PhaseWipe'
import { shake, sparkle } from './world/fx'
import { startAmbient, stopAmbient } from './ambient'
import Ticket from './puzzles/Ticket'
import Stars from './puzzles/Stars'
import Cipher from './puzzles/Cipher'
import Route from './puzzles/Route'
import Archive from './Archive'
import RetroWindow from './ui/RetroWindow'
import { LetterBody } from './apps/Letter'
import Wish from './apps/Wish'
import Arcade from './apps/Arcade'
import Photobooth from './apps/Photobooth'
import Desktop from './apps/Desktop'
import { useReady } from './world/ready'
import { useNear, LAYOUT, type SpotId } from './world/layout'
import { chapter, finishBakery, finishFishing, finishOrder, interact, spotLabel, spotLive, startFinale } from './world/actions'
import { HEARTS, TOYS, toysGot } from './world/layout'
import Florist from './apps/Florist'
import Fishing from './apps/Fishing'
import { fishSpot } from './fishdata'
import Kite from './apps/Kite'
import FestivalGames from './apps/FestivalGames'
import { useFest } from './festival'
import { FestivalHud, FestivalChip } from './ui/Fase4Hud'
import Bakery from './apps/Bakery'
import { EndlessHud, useEndlessClock } from './ui/EndlessHud'
import { KabarTrigger, useKabar } from './ui/HarianHud'
import { openJournal } from './ui/journalTab'
import SolvedCard from './ui/SolvedCard'
import CatMenu from './ui/CatMenu'
import { useLemari } from './lemari'
import Journal from './apps/Journal'
import { useBanner } from './banner'
import { ChapterCard, Dialog } from './ui/Dialog'
import { say, useDialog } from './dialog'
import { finaleStep, input, PROLOGUE_SECONDS, useFinale, usePrologue, useTheater } from './theater'
import { STICKERS } from './stickers'
import { CH_INFO, cancelChallenge, useCh } from './world/chState'
import { justLoaded } from './cloud'
import { stash } from './save'
import { gameNow, setPaused, usePause } from './settings'
import GiftIntro from './ui/GiftIntro'
import { CloudAsk } from './ui/SavePanel'
import DevSkip from './ui/DevSkip' // DEV: hapus bersama ui/DevSkip.tsx
import { Compass, MusicButton, PauseButton, PauseMenu, Tutorial, useGlobalKeys } from './ui/GameUi'
import { HOOKS } from './hooks'
import { useToko } from './world/tokoView'
import { HideHud, RideChip, TodPicker } from './ui/CozyHud'
import { CameraButton, DeliveryChip, DeliveryOffer, PhotoHud } from './ui/Fase3Hud'

const Stage = lazy(() => import('./world/Stage'))
// pengukur performa: hanya dengan `?perf` di URL, dan baru diunduh saat itu
const PERF = new URLSearchParams(location.search).has('perf')
const PerfPanel = lazy(() => import('./ui/PerfPanel'))
// dunia harian Fase 1: panel kebun/lapak/kabar dimuat malas (bundle awal tidak bertambah)
const KebunPanel = lazy(() => import('./apps/Harian').then((m) => ({ default: m.KebunPanel })))
// Fase 3 cozy v2: HUD Toko Bunga (target pelanggan/etalase/rangkai + buku toko) dimuat malas
const TokoHud = lazy(() => import('./ui/TokoHud'))
const LemariHud = lazy(() => import('./ui/LemariHud'))
const KabarCard = lazy(() => import('./apps/Harian').then((m) => ({ default: m.KabarCard })))
const EASE = [0.22, 1, 0.36, 1] as const
const PUZZLE = { ticket: Ticket, prambanan: Stars, cake: Cipher, route: Route }

const hasWebGL = (() => {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
})()

// Layar judul ala game: desa 3D berputar pelan di belakang, logo, "ketuk untuk mulai", lalu menu.
function Title({ fromGift = false }: { fromGift?: boolean }) {
  // datang dari kado: ketukan sudah terjadi (audio sudah jalan), jadi menu langsung tampil
  const [menu, setMenu] = useState(fromGift)
  // "mulai dari awal" perlu ketuk dua kali supaya progres tidak terhapus tak sengaja 
  const [sure, setSure] = useState(false)
  const sureAt = useRef(0)
  const g = useGame()
  const progress = g.solved.length > 0 || g.flags.includes('ch1')
  const begin = () => {
    sfx('fx_chime', 0.35)
    snd.sparkle()
    startAmbient()
    import('./world/Stage') // pastikan desa 3D dimuat
    setMenu(true)
  }
  return (
    <motion.div className={'title' + (hasWebGL ? '' : ' flat')} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.8 } }} onClick={menu ? undefined : begin}>
      <span className="title-sky" aria-hidden />
      <motion.div className="title-logo" initial={{ y: -30, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ duration: 1.1, ease: EASE, delay: fromGift ? 0.6 : 0.2 }}>
        <span className="title-heart" aria-hidden>
          <Icon name="heart" size={34} stroke={1.8} />
        </span>
        <h1 aria-label={TITLE.name}>
          {TITLE.name.split('').map((c, i) => (
            <motion.span
              key={i}
              className="tl"
              aria-hidden
              style={{ ['--i' as string]: i }}
              initial={{ y: -90, opacity: 0, scaleY: 1.3 }}
              animate={{ y: 0, opacity: 1, scaleY: 1 }}
              transition={{ delay: (fromGift ? 0.7 : 0.3) + i * 0.06, type: 'spring', stiffness: 420, damping: 13, mass: 0.9 }}
            >
              {c === ' ' ? '\u00a0' : c}
            </motion.span>
          ))}
        </h1>
        <motion.p className="hand" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: (fromGift ? 0.7 : 0.3) + TITLE.name.length * 0.06 + 0.3, duration: 0.8, ease: EASE }}>
          {TITLE.tagline}
        </motion.p>
      </motion.div>
      <AnimatePresence mode="wait">
        {!menu ? (
          <motion.button key="press" className="title-press" data-sfx="confirm" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ delay: 1.4, duration: 0.6, ease: EASE }}>
            <Icon name="hand" size={20} /> {TITLE.press}
          </motion.button>
        ) : (
          <motion.nav key="menu" className="title-menu" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE, delay: fromGift ? 1.1 : 0 }}>
            {progress && (
              <button
                autoFocus
                onClick={() => {
                  sfx('fx_page_flip', 0.5)
                  go(g.unlocked ? 'interior' : 'world')
                }}
                className="primary"
                data-sfx="confirm"
              >
                <Icon name="play" size={18} />
                {TITLE.cont}
              </button>
            )}
            <button
              autoFocus={!progress}
              onClick={() => {
                sfx('fx_page_flip', 0.5)
                if (!progress) go('intro')
                else if (sureAt.current && Date.now() - sureAt.current < 5000) {
                  stash() // cadangan otomatis: bisa dikembalikan dari Pengaturan › Impor
                  g.restart()
                } else {
                  sureAt.current = Date.now()
                  setSure(true)
                  setTimeout(() => setSure(false), 5000)
                }
              }}
              className={sure ? 'warn' : progress ? undefined : 'primary'}
              data-sfx="confirm"
            >
              <Icon name={progress ? 'refresh' : 'play'} size={18} />
              {progress ? (sure ? TITLE.restartSure : TITLE.restart) : TITLE.fresh}
            </button>
            {g.watched && (
              <button
                onClick={() => {
                  primeFilm()
                  go('film')
                }}
              >
                <Icon name="film" size={18} />
                {TITLE.watch}
              </button>
            )}
            {g.watched && (
              <button onClick={() => go('archive')}>
                <Icon name="journal" size={18} />
                {TITLE.archive}
              </button>
            )}
          </motion.nav>
        )}
      </AnimatePresence>
      {menu && (
        <button
          className="title-save"
          data-sfx="open"
          onClick={() => {
            setPaused(true)
            usePause.setState({ page: 'settings' })
          }}
        >
          <Icon name={progress ? 'gear' : 'upload'} size={20} /> {progress ? 'pengaturan & simpanan' : 'punya simpanan? pulihkan'}
        </button>
      )}
      <small className="title-credit">{TITLE.credit}</small>
    </motion.div>
  )
  function go(p: Phase) {
    useGame.getState().go(p)
  }
}

// Prolog: kamera terbang mengelilingi desa (diatur di Stage) sambil teks muncul satu per satu.
function Prologue() {
  const go = useGame((s) => s.go)
  const [sec, setSec] = useState(0)
  useEffect(() => {
    usePrologue.setState({ t0: performance.now() })
    const t0 = performance.now()
    const id = setInterval(() => {
      const s = (performance.now() - t0) / 1000
      setSec(s)
      if (s >= PROLOGUE_SECONDS) go('world')
    }, 100)
    return () => clearInterval(id)
  }, [go])
  const per = PROLOGUE_SECONDS / PROLOGUE.length
  const i = Math.min(PROLOGUE.length - 1, Math.floor(sec / per))
  const within = sec - i * per
  const show = within > 0.4 && within < per - 0.35
  return (
    <div className={'prologue' + (hasWebGL ? '' : ' flat')}>
      <motion.i className="bar top" initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 1, ease: EASE }} />
      <motion.i className="bar bottom" initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 1, ease: EASE }} />
      <AnimatePresence mode="wait">
        {show && (
          <motion.p key={i} className={'prologue-line' + (i === PROLOGUE.length - 1 ? ' last' : '')} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.7, ease: EASE }}>
            {PROLOGUE[i].split('\n').map((l, k) => (
              <span key={k}>{l}</span>
            ))}
          </motion.p>
        )}
      </AnimatePresence>
      <button className="prologue-skip pixel" onClick={() => go('world')}>
        lewati ›
      </button>
    </div>
  )
}

function Hud() {
  const solved = useGame((s) => s.solved)
  const phase = useGame((s) => s.phase)
  const announced = useRef(solved.length)
  useEffect(() => {
    if (phase === 'world' && solved.length === 4 && announced.current < 4) {
      announced.current = 4
      setTimeout(() => toast(TEXT.doorReady, 3500), 400)
    }
  }, [phase, solved.length])
  return (
    <div className="hud" aria-label={`kode ${solved.length} dari 4`}>
      <small>
        <Icon name="key" size={16} />
      </small>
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
                {solved.includes(e.id) ? e.digit : ''}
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
  const [wrong, setWrong] = useState(0)
  const tryOpen = () => {
    if (right) return
    snd.locked()
    setWrong((w) => w + 1)
  }
  useEffect(() => {
    filmElement() // mulai memuat film sebelum gemboknya terbuka
  }, [])
  const step = (i: number, d: number) => {
    dir.current[i] = d
    setDigit(i, digits[i] + d)
    snd.click()
    sfx('fx_paper_tap', 0.4)
    setWrong(0)
  }
  return (
    <motion.div
      className={'lockpanel' + (right ? ' right' : '')}
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 30 }}
      transition={{ duration: 0.45, ease: EASE }}
    >
      <p>{right ? 'klik!' : wrong ? 'Bukan ini kodenya… coba lagi' : TEXT.lockHint}</p>
      <motion.div className="dials" key={wrong} animate={wrong ? { x: [0, -12, 10, -8, 5, 0] } : { x: 0 }} transition={{ duration: 0.45 }}>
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
      </motion.div>
      <div className="lock-actions">
        <button className="btn-wood primary" onClick={tryOpen} disabled={right}>
          Buka gembok
        </button>
        <button className="ghost" onClick={back}>
          ← desa
        </button>
      </div>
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
  // film selesai: tampilkan ucapan sebentar, lalu langsung kembali ke ruang nonton (tanpa tombol)
  const backToRoom = () => {
    if (useGame.getState().phase !== 'film') return
    startAmbient()
    useGame.getState().set({ watched: true })
    go('interior')
  }
  useEffect(() => {
    if (!ended) return
    const id = setTimeout(backToRoom, 3200)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ended])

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
        <div className="closing" onClick={backToRoom}>
          {TEXT.closing.split('\n').map((l, i) => (
            <p key={i} className={i === 0 ? 'hand big' : 'hand'}>
              {l}
            </p>
          ))}
          <div className="closing-bar" aria-hidden />
        </div>
      )}
    </motion.div>
  )
}

// Tanpa WebGL: daftar tempat berupa kartu, alurnya tetap sama.
function Fallback() {
  const phase = useGame((s) => s.phase)
  useGame((s) => s.solved.length + Number(s.letterRead) + Number(s.wished))
  const scene = phase === 'interior' ? 'room' : 'village'
  const g = useGame.getState()
  return (
    <div className="fallback">
      {LAYOUT[scene].spots.map((s) => (
        <button key={s.id} className={'card' + (spotLive(s.id, g) ? '' : ' got')} onClick={() => interact(s.id)}>
          {spotLabel(s.id)}
        </button>
      ))}
    </div>
  )
}

// Tombol "periksa" saat pemain berdiri dekat sesuatu.
// Tujuan berikutnya, supaya tidak bingung harus ke mana.
function questText(g: ReturnType<typeof useGame.getState>): string | null {
  if (g.phase === 'world') {
    if (g.unlocked) return 'masuk ke ruang nonton'
    if (g.mochi === 'lost') {
      const n = toysGot(g.flags)
      return n < TOYS.length ? `kumpulkan barang kesukaan Cotton ${n}/${TOYS.length} · ikuti Choco` : 'bangunkan Cotton di pojok semak taman'
    }
    if (g.mochi === 'following') return 'kabari Bu Melati, Cotton sudah bangun'
    if (g.mochi === 'home' && !g.flower) return 'pilih bunga di toko Bu Melati'
    const code = allSolved(g.solved)
    const reels = allReels(g.reels)
    if (!code && !reels) return `cari angka kode ${g.solved.length}/4 & gulungan film ${g.reels.length}/3`
    if (!reels) {
      if (g.mochi === 'unknown' && g.reels.length === 2) return 'gulungan terakhir? tanya di Toko Bunga'
      // Kakek Laut ada di pulau lain: beri arah supaya tidak tersesat
      if (!g.reels.includes('laut') && !g.flags.includes('laut') && g.reels.length >= 1) return `gulungan film ${g.reels.length}/3 · coba ke Pantai Selatan lewat gerbang`
      return `cari gulungan film ${g.reels.length}/3`
    }
    if (!code) return `cari tanda ✦ untuk angka kode ${g.solved.length}/4`
    if (!g.flower) return 'ambil titipan Galih di Toko Bunga'
    return 'semua siap! pergi ke pintu rumah'
  }
  if (g.phase === 'interior') {
    if (!g.gave) return 'sapa Galih, dia sudah menunggu'
    if (!g.watched) return 'duduk di sofa, filmnya mau mulai'
    if (!g.wished) return 'tiup lilin di kue'
    if (!g.letterRead) return 'baca surat dari Galih di meja'
    return 'buka laptop, atau duduk untuk nonton lagi'
  }
  return null
}

// Tantangan aksi yang sedang berjalan: judul, kemajuan, sisa waktu, tombol berhenti.
function ChallengeHud() {
  const s = useCh()
  const talk = useDialog((d) => d.lines.length > 0)
  const [, tick] = useState(0)
  useEffect(() => {
    if (!s.id || !s.limit) return
    const i = setInterval(() => tick((v) => v + 1), 250)
    return () => clearInterval(i)
  }, [s.id, s.limit])
  if (!s.id || talk || s.done) return null
  const info = CH_INFO[s.id]
  const left = s.limit ? Math.max(0, s.limit - (gameNow() - s.t0) / 1000) : 0
  return (
    <motion.div className="ch-hud" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} role="status">
      <div className="ch-top">
        <b>{info.title}</b>
        <span className="ch-count">
          {s.got}/{s.total} {info.unit}
        </span>
        {s.limit > 0 && <span className={'ch-time' + (left < 10 ? ' low' : '')}>{Math.ceil(left)} dtk</span>}
      </div>
      <div className="ch-bar">
        <i style={{ width: `${(s.got / s.total) * 100}%` }} />
      </div>
      <div className="ch-hint">{info.hint}</div>
      <button className="ch-stop" onClick={() => cancelChallenge()}>
        berhenti
      </button>
    </motion.div>
  )
}

function Quest() {
  const show = useTheater((t) => t.stage !== 'idle')
  const chOn = useCh((c) => !!c.id)
  const text = useGame((s) => (show || chOn ? null : questText(s)))
  const near = useNear((s) => s.near)
  const talk = useDialog((s) => s.lines.length > 0)
  const fin = useFinale((f) => f.step !== 'off')
  if (talk || fin) return null
  return (
    <AnimatePresence mode="wait">
      {text && !near && (
        <motion.div
          key={text}
          className="quest"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.3, ease: EASE }}
          aria-live="polite"
        >
          <i aria-hidden>
            <Icon name="target" size={18} />
          </i>
          <span>{text}</span>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function NearPrompt() {
  const near0 = useNear((s) => s.near)
  const talk = useDialog((s) => s.lines.length > 0)
  const near = talk ? null : near0
  useEffect(() => {
    if (!near) return
    sfx('fx_ting_1.26', 0.22)
    // kilau kecil di benda yang bisa diperiksa: dunia "menyapa" pemain
    const sp = [...LAYOUT.village.spots, ...LAYOUT.room.spots].find((x) => x.id === near)
    if (sp) sparkle(sp.at[0], 1.0, sp.at[1])
  }, [near])
  return (
    <AnimatePresence>
      {near && (
        <motion.button
          key={near}
          className="near"
          initial={{ opacity: 0, y: 16, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10 }}
          transition={{ duration: 0.25, ease: EASE }}
          onClick={() => interact(near as SpotId)}
        >
          <span className="near-ico">
            <Icon name={near === 'in-door' ? 'home' : 'sparkle'} size={20} />
          </span>{' '}
          {near === 'in-door' ? 'keluar ke desa' : spotLabel(near as SpotId).includes('·') ? spotLabel(near as SpotId) : `periksa · ${spotLabel(near as SpotId)}`}
        </motion.button>
      )}
    </AnimatePresence>
  )
}

function Overlays() {
  const overlay = useGame((s) => s.overlay)
  const show = useGame((s) => s.show)
  const close = () => show(null)
  return (
    <AnimatePresence>
      {overlay === 'letter' && (
        <RetroWindow
          key="letter"
          title="surat_untukmu.txt"
          onClose={() => {
            close()
            const g = useGame.getState()
            if (g.letterRead && !g.flags.includes('concluded')) startFinale()
          }}
          className="app-letter"
        >
          <LetterBody
            instant={useGame.getState().letterRead}
            onDone={() => {
              if (!useGame.getState().letterRead) {
                useGame.setState({ letterRead: true })
                setTimeout(() => toast('tutup suratnya kalau sudah selesai', 3000), 400)
              }
            }}
          />
        </RetroWindow>
      )}
      {overlay === 'wish' && (
        <RetroWindow key="wish" title="kue_ulang_tahun.exe" onClose={close} tone="night" className="app-wish">
          <Wish
            onDone={() => {
              useGame.setState({ wished: true, overlay: null })
              setTimeout(() => say(STORY.afterWish), 600)
            }}
          />
        </RetroWindow>
      )}
      {overlay === 'arcade' && (
        <RetroWindow key="arcade" title="Tangkap Hati" onClose={close} tone="night" className="app-game">
          <Arcade />
        </RetroWindow>
      )}
      {overlay === 'florist' && (
        <RetroWindow key="florist" title="Toko Bunga Bu Melati" onClose={close} className="app-florist">
          <Florist
            onOrder={(stars) => finishOrder('melati', stars)}
            onDone={() => {
              close()
              const g = useGame.getState()
              if (!g.flags.includes('ticket')) {
                g.flag('ticket')
                setTimeout(() => say(STORY.floristTicket), 700)
              }
            }}
          />
        </RetroWindow>
      )}
      {overlay === 'fishing' && (
        fishSpot.at === 'kolam' ? (
          // Fase 4: Kolam Cemara — selalu mancing bebas, tidak pernah menyentuh cerita Si Emas
          <RetroWindow key="fishing-kolam" title="Mancing · Kolam Cemara" onClose={close} className="app-fishing">
            <Fishing story={false} onDone={close} />
          </RetroWindow>
        ) : (
          <RetroWindow key="fishing" title="Mancing · Kakek Laut" onClose={close} className="app-fishing">
            <Fishing story={!useGame.getState().reels.includes('laut')} onDone={finishFishing} />
          </RetroWindow>
        )
      )}
      {overlay === 'bakery' && (
        <RetroWindow key="bakery" title="Dapur Pak Roti" onClose={close} className="app-bakery">
          <Bakery story={!useGame.getState().reels.includes('roti')} onDone={finishBakery} />
        </RetroWindow>
      )}
      {overlay === 'journal' && (
        <RetroWindow key="journal" title="Jurnal Petualangan" onClose={close} className="app-journal">
          <Journal now={questText({ ...useGame.getState(), phase: useGame.getState().phase === 'interior' ? 'interior' : 'world' })} />
        </RetroWindow>
      )}
      {overlay === 'kite' && (
        <RetroWindow key="kite" title="Layang-layang · Dek Bintang" onClose={close} className="app-fishing">
          <Kite onClose={close} />
        </RetroWindow>
      )}
      {overlay === 'festival' && (
        <RetroWindow key="festival" title="Festival Lentera" onClose={close} tone="night" className="app-festival">
          <FestivalGames game={useFest.getState().game ?? 'motif'} onClose={close} />
        </RetroWindow>
      )}
      {overlay === 'photobooth' && (
        <RetroWindow key="booth" title="Photobooth" onClose={close} className="app-booth">
          <Photobooth />
        </RetroWindow>
      )}
      {overlay === 'kebun' && (
        <RetroWindow key="kebun" title="Kebun · Bukit Kincir" onClose={close} className="app-harian">
          <Suspense fallback={null}>
            <KebunPanel onClose={close} />
          </Suspense>
        </RetroWindow>
      )}
      {overlay === 'kabar' && useKabar.getState().news && (
        <RetroWindow key="kabar" title="Kabar Desa hari ini" className="app-kabar">
          <Suspense fallback={null}>
            <KabarCard news={useKabar.getState().news!} onClose={close} />
          </Suspense>
        </RetroWindow>
      )}
    </AnimatePresence>
  )
}

/** tirai hitam 0,3 dtk masuk/keluar Toko Bunga (adegan dibangun saat layar hitam) */
function TokoFade() {
  const fade = useToko((t) => t.fade)
  if (fade === 'none') return null
  return <div className={`toko-fade toko-fade-${fade}`} aria-hidden />
}

const WORLD_PHASES: Phase[] =['start', 'end', 'intro', 'world', 'puzzle', 'solved', 'lock', 'opening', 'interior', 'conclusion']

export default function App() {
  const phase = useGame((s) => s.phase)
  const active = useGame((s) => s.active)
  const back = useGame((s) => s.back)
  const go = useGame((s) => s.go)
  const overlay = useGame((s) => s.overlay)
  const finale = useFinale((f) => f.step !== 'off')
  // adegan Toko Bunga: HUD desa disembunyikan, HUD toko yang tampil
  const toko = useToko((t) => t.on)
  // Fase 5b: lemari Putri terbuka → HUD jalan-jalan disembunyikan (kamera dekat, panel lemari)
  const lemari = useLemari((l) => l.on)
  const free = !overlay && !toko && !lemari
  const msg = useToast((s) => s.msg)
  const toastKey = useToast((s) => s.key)
  // kado pembuka: hanya saat halaman baru dibuka ke layar judul (bukan dari hook dev ?phase=)
  const [gift, setGift] = useState<'wrap' | 'reveal' | 'off'>(() => (useGame.getState().phase === 'start' && !new URLSearchParams(location.search).has('nogift') ? 'wrap' : 'off'))
  const Puzzle = active ? PUZZLE[active] : null
  const ev = active ? evidenceOf(active) : null
  // WebGL mati saat film, desktop, dan arsip supaya iPhone tidak panas
  const showWorld = WORLD_PHASES.includes(phase)

  useGlobalKeys()
  useEndlessClock()
  // pesan singkat tidak ikut terbawa ke layar / langkah berikutnya
  useEffect(() => clearToast(), [phase, overlay])
  // simpanan cloud baru saja dipasang: kabari setelah kado pembuka selesai
  useEffect(() => {
    if (gift === 'off' && justLoaded()) toast('progres terbaru dari cloud sudah dimuat ♥')
  }, [gift])

  useEffect(() => {
    if (phase !== 'opening') return
    snd.door()
    setTimeout(() => shake(0.012), 350)
    sfx('fx_seal_open', 0.6)
    const t = setTimeout(() => go('interior'), hasWebGL ? 1900 : 400)
    return () => clearTimeout(t)
  }, [phase, go])

  // masuk ruang nonton: kartu bab, lalu lanjutan cerita setelah film / setelah surat
  useEffect(() => {
    if (phase !== 'interior') return
    const g = useGame.getState()
    const t = setTimeout(() => {
      if (!g.watched) {
        if (!g.flags.includes('ch4')) chapter('ch4')
      } else if (!g.flags.includes('afterFilm')) {
        g.flag('afterFilm')
        chapter('ch5')
        setTimeout(() => say(STORY.afterFilm(!!useGame.getState().cake)), 3300)
      } else if (g.letterRead && !g.flags.includes('concluded')) {
        // finale terpotong (reload / HP terkunci): ulangi dari awal
        startFinale()
      } else if (g.flags.includes('concluded') && !g.flags.includes('afterLetter')) {
        g.flag('afterLetter')
        say(STORY.afterLetter)
      }
    }, 900)
    return () => clearTimeout(t)
  }, [phase])

  // masuk desa pertama kali: kartu bab 1, lalu Choco datang membawa pesan
  useEffect(() => {
    if (phase !== 'world') return
    const t = setTimeout(() => chapter('ch1'), 500)
    const t2 = setTimeout(() => {
      const g = useGame.getState()
      if (!g.flags.includes('meet') && g.phase === 'world') {
        g.flag('meet')
        say(STORY.chocoMeet)
      }
    }, 3900)
    return () => {
      clearTimeout(t)
      clearTimeout(t2)
    }
  }, [phase])

  return (
    <main className="app">
      {showWorld &&
        (hasWebGL ? (
          <div className="layer">
            <Suspense fallback={<Loading />}>
              <Stage />
            </Suspense>
            <Warming />
          </div>
        ) : (
          (phase === 'world' || phase === 'interior') && <Fallback />
        ))}

      {(phase === 'world' || phase === 'lock') && !toko && <Hud />}
      {(phase === 'world' || phase === 'interior') && free && <NearPrompt />}
      {(phase === 'world' || phase === 'interior') && free && <Quest />}
      {phase === 'world' && free && <ChallengeHud />}
      {phase === 'world' && free && <HideHud />}
      {phase === 'world' && free && <TodPicker />}
      {phase === 'world' && free && <RideChip />}
      {phase === 'world' && free && <FestivalHud />}
      {phase === 'world' && free && <FestivalChip />}
      {phase === 'world' && free && <DeliveryOffer />}
      {phase === 'world' && free && <DeliveryChip />}
      {hasWebGL && !toko && !lemari && <PhotoHud />}
      {phase === 'world' && toko && (
        <Suspense fallback={null}>
          <TokoHud />
        </Suspense>
      )}
      {phase === 'interior' && lemari && (
        <Suspense fallback={null}>
          <LemariHud />
        </Suspense>
      )}
      <TokoFade />
      {phase === 'opening' && <div className="fade-white" aria-hidden />}

      <AnimatePresence>{(phase === 'start' || phase === 'end') && gift !== 'wrap' && <Title key="title" fromGift={gift === 'reveal'} />}</AnimatePresence>
      {gift !== 'off' && <GiftIntro onReveal={() => setGift('reveal')} onDone={() => setGift('off')} />}
      {phase === 'intro' && <Prologue />}

      <AnimatePresence>{phase === 'puzzle' && Puzzle && <Puzzle key={active} />}</AnimatePresence>

      {phase === 'solved' && ev && <SolvedCard ev={ev} onEnd={back} />}

      <AnimatePresence>{phase === 'lock' && <LockPanel key="lock" />}</AnimatePresence>

      <Overlays />
      {phase === 'conclusion' && <ConclusionScene />}
      {phase === 'desktop' && <Desktop />}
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
      {(phase === 'world' || phase === 'interior' || phase === 'lock') && (
        <div className="hud-left">
          <MusicButton />
          <PauseButton />
        </div>
      )}
      {(phase === 'world' || phase === 'interior') && hasWebGL && free && !finale && <Compass high={phase === 'interior'} />}
      {hasWebGL && !toko && !lemari && <Tutorial />}
      <PauseMenu />
      <CloudAsk hold={gift !== 'off' || !!overlay || finale || toko} />
      {phase === 'world' && hasWebGL && !toko && <HeartCount />}
      {(phase === 'world' || phase === 'interior') && !finale && !toko && !lemari && <JournalButton />}
      {(phase === 'world' || phase === 'interior') && hasWebGL && free && !finale && <JumpButton />}
      {hasWebGL && !toko && !lemari && <CameraButton />}
      {phase === 'world' && !toko && <ErrandChip />}
      {phase === 'world' && free && !finale && <EndlessHud />}
      {phase === 'world' && !toko && <KabarTrigger />}
      <ItemBanner />
      {(phase === 'world' || phase === 'interior') && free && !finale && <CatMenu />}
      {(phase === 'world' || phase === 'interior') && !lemari && <Dialog />}
      <ChapterCard />
      <PhaseWipe />
      <RotateHint />
      {phase === 'interior' && <FinaleTitle />}
      {PERF && hasWebGL && (
        <Suspense fallback={null}>
          <PerfPanel />
        </Suspense>
      )}
      {import.meta.env.DEV && <DevSkip />}
    </main>
  )
}

// dunia sudah dipasang tapi shadernya masih dikompilasi (pertama kali saja; pindah adegan memakai tirai Stage)
let warmed = false
function Warming() {
  const ready = useReady((r) => r.ready)
  if (ready) warmed = true
  return ready || warmed ? null : <Loading />
}

// HP tegak: ajak dimiringkan, karena game ini dirancang untuk landscape. Bisa diabaikan.
// Layar muat saat desa 3D disiapkan: rumah kecil + jalan setapak yang terisi, kalimat berganti.
const LOAD_LINES = ['menyiapkan desa…', 'menanam bunga…', 'membangunkan kucing…', 'menyalakan lampu jalan…']
function Loading() {
  const [i, setI] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setI((v) => (v + 1) % LOAD_LINES.length), 1400)
    return () => clearInterval(id)
  }, [])
  return (
    <div className="loading" role="status">
      <div className="ld-house" aria-hidden>
        <Icon name="home" size={54} stroke={2} />
        <i className="ld-smoke" />
        <i className="ld-smoke b" />
      </div>
      <div className="ld-path" aria-hidden>
        <i />
      </div>
      <AnimatePresence mode="wait">
        <motion.p key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.3 }}>
          {LOAD_LINES[i]}
        </motion.p>
      </AnimatePresence>
    </div>
  )
}

function RotateHint() {
  const [skip, setSkip] = useState(() => sessionStorage.getItem('portrait-ok') === '1')
  const phase = useGame((s) => s.phase)
  if (skip || phase === 'film') return null
  return (
    <div className="rotate-hint" role="dialog" aria-label="miringkan HP">
      <div className="phone" aria-hidden />
      <h2>miringkan HP-mu, ya</h2>
      <p>desa kecil ini paling seru dimainkan dalam mode landscape. kalau layarnya nggak ikut berputar, matikan kunci rotasi dulu.</p>
      <button
        onClick={() => {
          sessionStorage.setItem('portrait-ok', '1')
          setSkip(true)
        }}
      >
        tetap main tegak
      </button>
    </div>
  )
}

// Tombol lompat (HP). Di laptop: Spasi. Lari: tarik joystick penuh atau tahan Shift.
function JumpButton() {
  const talk = useDialog((s) => s.lines.length > 0)
  if (talk) return null
  return (
    <button
      className="jump-btn"
      data-sfx="none"
      aria-label="lompat"
      onPointerDown={(e) => {
        e.stopPropagation()
        input.jump = true
      }}
    >
      <Icon name="jump" size={30} stroke={2.6} />
    </button>
  )
}

// Barang titipan side quest "Antar Pesanan".
function ErrandChip() {
  const errand = useGame((s) => s.errand)
  const talk = useDialog((s) => s.lines.length > 0)
  if (talk || (errand !== 'roti' && errand !== 'kerang')) return null
  return (
    <div className="errand-chip">
      <Icon name={errand === 'roti' ? 'bread' : 'shell'} size={18} />
      <span>
        membawa <b>{errand === 'roti' ? 'roti hangat' : 'kerang cantik'}</b> untuk {errand === 'roti' ? 'Kakek Laut' : 'Bu Melati'}
      </span>
    </div>
  )
}

function JournalButton() {
  const overlay = useGame((s) => s.overlay)
  const talk = useDialog((s) => s.lines.length > 0)
  if (overlay || talk) return null
  return (
    <button className="journal-btn" data-sfx="open" onClick={() => openJournal('cerita')} aria-label="buka jurnal">
      <Icon name="journal" size={20} /> <span>jurnal</span>
    </button>
  )
}

// Spanduk "benda didapat"
function ItemBanner() {
  const item = useBanner((s) => s.item)
  // benda penting didapat: sedikit konfeti (bukan untuk nama tempat / pergantian waktu)
  useEffect(() => {
    if (item && !/tempat|waktu/.test(item.kicker)) confetti({ x: 0.5, y: 0.3, n: 46, power: 0.7, kinds: ['paper', 'star'] })
  }, [item])
  return (
    <AnimatePresence>
      {item && (
        <motion.div key={item.key} className="item-banner" initial={{ opacity: 0, scale: 0.7, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}>
          <i aria-hidden>
            <Glyph g={item.icon} size={30} />
          </i>
          <div>
            <small>{item.kicker}</small>
            <b>{item.title}</b>
            <span>{item.sub}</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function HeartCount() {
  const n = useGame((s) => s.hearts.length)
  return (
    <motion.div key={n} className="heart-count" initial={{ scale: n ? 1.35 : 1 }} animate={{ scale: 1 }} aria-label={`hati kecil ${n} dari ${HEARTS.length}`}>
      <Icon name="heart" size={17} stroke={1.6} /> {n}/{HEARTS.length}
    </motion.div>
  )
}

// Tulisan besar di langit saat kembang api finale.
const FINALE_TEXT = 'Selamat Ulang Tahun'
function FinaleTitle() {
  const step = useFinale((f) => f.step)
  const on = step === 'show' || step === 'outro'
  return (
    <AnimatePresence>
      {on && (
        <motion.div key={step} className={'finale-title' + (step === 'outro' ? ' outro' : '')} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.8 }} aria-live="polite">
          <h2>
            {FINALE_TEXT.split(' ').map((word, w, all) => {
              const start = all.slice(0, w).join(' ').length + (w ? 1 : 0)
              return (
                <span key={w} className="ft-word">
                  {word.split('').map((c, i) => (
                    <motion.span
                      key={i}
                      initial={{ opacity: 0, y: 26, scale: 0.4 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ delay: (step === 'show' ? 1.2 : 0.2) + (start + i) * 0.08, type: 'spring', stiffness: 260, damping: 14 }}
                    >
                      {c}
                    </motion.span>
                  ))}
                </span>
              )
            })}
          </h2>
          <motion.p initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: (step === 'show' ? 1.2 : 0.2) + FINALE_TEXT.length * 0.08 + 0.4, duration: 0.8 }}>
            {step === 'outro' ? 'dari Galih, dengan sayang ♥' : 'adek kecil ♥'}
          </motion.p>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// Penutup layar penuh: cap "petualangan selesai" menghantam, kesimpulan, lalu kredit bergulir.
// Kembang api finale tetap menyala di belakang (adegan 3D ruang nonton masih jalan).
function ConclusionScene() {
  const go = useGame((s) => s.go)
  const [t, setT] = useState(0)
  useEffect(() => {
    const ids = [600, 1800, 3000, 4400, 6000, 8800, 11000].map((ms, i) => setTimeout(() => setT(i + 1), ms))
    const thump = setTimeout(() => {
      snd.boom(1.2)
      document.documentElement.classList.add('shake')
      setTimeout(() => document.documentElement.classList.remove('shake'), 500)
    }, 760)
    // kelopak & konfeti turun pelan sepanjang kredit
    const love = setTimeout(() => confetti({ x: 0.3, y: 0.6, n: 40, power: 0.8, kinds: ['heart', 'heart', 'star'] }), 4500)
    const rain = setInterval(() => confetti({ up: false, n: 5, kinds: ['heart', 'star'] }), 3200)
    return () => {
      ids.forEach(clearTimeout)
      clearTimeout(thump)
      clearTimeout(love)
      clearInterval(rain)
    }
  }, [])
  const L = TEXT.conclusion
  const roll: [string, string][] = [...CREDITS, ...AV_CREDITS, ['stiker terkumpul', `${useGame.getState().stickers.length} dari ${STICKERS.length}`]]
  return (
    <div className="ending">
      <i className="ending-stars" aria-hidden />
      <div className="ending-col">
        <div className="ending-main">
          {t >= 1 && (
            <motion.div className="ending-stamp" initial={{ scale: 2.6, rotate: -14, opacity: 0 }} animate={{ scale: 1, rotate: -5, opacity: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 18 }}>
              {TEXT.conclusionStamp}
            </motion.div>
          )}
          {[L[0], L[1], L[2]].map((l, i) =>
            t >= i + 2 ? (
              <motion.p key={i} className={'ending-line l' + i} initial={{ opacity: 0, y: 14, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ duration: 0.9, ease: EASE }}>
                {l}
              </motion.p>
            ) : null,
          )}
          {t >= 5 && (
            <motion.p className="ending-love" initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 12 }}>
              {L[3].split('\n').map((x, i) => (
                <span key={i}>{x}</span>
              ))}
            </motion.p>
          )}
        </div>
        {t >= 6 && (
          <motion.div className="ending-roll" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.2 }}>
            <ul className="ending-credits" style={{ ['--n' as string]: roll.length }}>
              {[...roll, ...roll].map(([role, who], i) => (
                <li key={i} aria-hidden={i >= roll.length}>
                  <small>{role}</small>
                  <b>{who}</b>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </div>
      {t >= 7 && (
        <motion.button
          className="ending-btn"
          data-sfx="confirm"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EASE }}
          onClick={() => {
            finaleStep('off')
            startAmbient()
            go('interior')
          }}
        >
          <Icon name="home" size={20} /> kembali ke rumah
        </motion.button>
      )}
    </div>
  )
}

// kredit musik & aset (lisensi)
const AV_CREDITS: [string, string][] = [
  ['musik & suara', 'digubah khusus untuk Desa Kecil'],
  ['sampel instrumen', 'FluidR3 GM · CC BY 3.0'],
  ['model 3D', 'Quaternius & KayKit · CC0'],
]

// Hanya di mode dev (tidak ikut ke versi online): lompat antar fase lewat URL untuk ngetes,
// misalnya ?phase=desk&solved=4&active=ticket. Dipakai tools/snap.mjs dan tools/play.mjs.
if (HOOKS) {
  Object.assign(window, { __game: useGame })
  const q = new URLSearchParams(location.search)
  const phase = q.get('phase') as Phase | null
  if (phase)
    useGame.setState({
      phase,
      solved: EVIDENCE.slice(0, Number(q.get('solved') ?? 0)).map((e) => e.id),
      active: (q.get('active') as EvidenceId | null) ?? null,
      unlocked: q.has('unlocked') || ['interior', 'desktop', 'conclusion'].includes(phase),
      letterRead: q.has('read') || q.has('wished'),
      wished: q.has('wished'),
      overlay: (q.get('overlay') as never) ?? null,
    })
}
