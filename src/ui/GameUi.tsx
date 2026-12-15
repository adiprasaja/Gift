import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { toggleAmbient, useAmbient } from '../ambient'
import { nextLine, useDialog } from '../dialog'
import { useGame } from '../store'
import { useCloud } from '../cloud'
import { stash } from '../save'
import { isPaused, setPaused, usePause, useSettings, type PausePage, type Quality } from '../settings'
import { useFinale } from '../theater'
import { cancelChallenge, startChallenge, useCh } from '../world/chState'
import { useNear, type SpotId } from '../world/layout'
import { live, PLACE_NAME } from '../world/objective'
import { interact } from '../world/actions'
import { LITE } from '../world/quality'
import './game-ui.css'
import { Icon, type IconName } from './icons'
import { ExportPage, ImportPage, LinkPage, SaveSection } from './SavePanel'

// HUD tambahan: tombol jeda + menu jeda (Cara Main, Pengaturan), kompas tujuan, kartu tutorial,
// dan pintasan keyboard (Esc jeda, M musik, E periksa).

const EASE = [0.22, 1, 0.36, 1] as const
const PAUSABLE = new Set(['world', 'interior', 'puzzle', 'lock'])

export function useGlobalKeys() {
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      const g = useGame.getState()
      if (e.key === 'Escape') {
        if (isPaused()) setPaused(false)
        else if (PAUSABLE.has(g.phase)) setPaused(true)
        return
      }
      if (isPaused()) return
      const k = e.key.toLowerCase()
      if (k === 'm' && !e.repeat) toggleAmbient()
      if (k === 'e' && !e.repeat) {
        // dialog: E melanjutkan, sama seperti ketukan
        const dlg = document.querySelector<HTMLButtonElement>('.dlg')
        if (dlg) return dlg.click()
        const near = useNear.getState().near
        // mode foto (C4): prompt interaksi disembunyikan, jadi E juga tidak memicu interaksi
        if (near && !g.overlay && !document.body.classList.contains('f3-photo') && (g.phase === 'world' || g.phase === 'interior')) interact(near as SpotId)
      }
    }
    window.addEventListener('keydown', kd)
    return () => window.removeEventListener('keydown', kd)
  }, [])
  // tab disembunyikan (HP dikunci, pindah aplikasi): otomatis jeda supaya timer tidak berjalan
  useEffect(() => {
    const vis = () => {
      if (document.hidden && PAUSABLE.has(useGame.getState().phase)) setPaused(true)
    }
    document.addEventListener('visibilitychange', vis)
    return () => document.removeEventListener('visibilitychange', vis)
  }, [])
  // ganti layar = jeda selesai
  const phase = useGame((s) => s.phase)
  useEffect(() => {
    if (!PAUSABLE.has(phase)) setPaused(false)
  }, [phase])
}

// ---------------------------------------------------------------------------
// Tombol HUD kiri atas: musik (bisu = ikon dicoret & abu-abu) + jeda

export function MusicButton() {
  const muted = useAmbient((s) => s.muted)
  return (
    <button className={'hud-btn music' + (muted ? ' off' : '')} onClick={toggleAmbient} aria-label={muted ? 'nyalakan musik (M)' : 'matikan musik (M)'} aria-pressed={!muted}>
      <Icon name={muted ? 'musicOff' : 'music'} />
    </button>
  )
}

export function PauseButton() {
  const fin = useFinale((f) => f.step !== 'off')
  if (fin) return null
  return (
    <button className="hud-btn pause" data-sfx="open" onClick={() => setPaused(true)} aria-label="jeda (Esc)">
      <Icon name="pause" size={20} />
    </button>
  )
}

// ---------------------------------------------------------------------------
// Menu jeda

const HOWTO: [IconName, string, string][] = [
  ['joystick', 'Berjalan', 'Geser joystick di sisi kiri layar, atau tekan WASD / tombol panah.'],
  ['look', 'Melihat sekeliling', 'Seret sisi kanan layar (atau seret mouse) untuk memutar kamera.'],
  ['jump', 'Lompat', 'Ketuk tombol lompat di kanan bawah, atau tekan Spasi.'],
  ['sparkle', 'Bicara & periksa', 'Dekati warga atau benda bercahaya, lalu ketuk tombolnya atau tekan E.'],
  ['target', 'Tujuan', 'Ikuti pilar cahaya & kompas di atas layar. Jurnal berisi kode, film, peta, dan petunjuk.'],
  ['pause', 'Istirahat', 'Esc atau tombol jeda membekukan semua waktu, termasuk di minigame.'],
]

function minigameName(): string | null {
  const g = useGame.getState()
  if (useCh.getState().id) return 'tantangan'
  if (g.phase === 'puzzle') return 'puzzle'
  if (g.overlay === 'fishing' || g.overlay === 'bakery' || g.overlay === 'florist' || g.overlay === 'arcade' || g.overlay === 'kite' || g.overlay === 'festival') return 'minigame'
  return null
}
function restartMinigame() {
  const g = useGame.getState()
  const ch = useCh.getState().id
  setPaused(false)
  if (ch) {
    cancelChallenge()
    setTimeout(() => startChallenge(ch), 300)
  } else if (g.phase === 'puzzle' && g.active) {
    const a = g.active
    useGame.setState({ active: null })
    setTimeout(() => useGame.getState().open(a), 60)
  } else if (g.overlay) {
    const o = g.overlay
    g.show(null)
    setTimeout(() => useGame.getState().show(o), 60)
  }
}

export function PauseMenu() {
  const { paused, page } = usePause()
  const asking = useCloud((c) => c.shown) // pertanyaan "dua simpanan" sedang tampil di tempat yang sama
  const [sure, setSure] = useState<'reset' | 'title' | null>(null)
  useEffect(() => setSure(null), [paused, page])
  const mini = paused ? minigameName() : null
  const to = (p: PausePage) => usePause.setState({ page: p })
  return (
    <AnimatePresence>
      {paused && !asking && (
        <motion.div className="pause-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          <motion.div
            className={'paper-panel pause-panel' + (page === 'menu' || page === 'howto' ? '' : ' wide')}
            role="dialog"
            aria-modal="true"
            aria-label={page === 'menu' ? 'menu jeda' : page === 'howto' ? 'cara main' : 'pengaturan'}
            initial={{ scale: 0.94, y: 14 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.96, y: 8 }}
            transition={{ duration: 0.28, ease: EASE }}
          >
            {page === 'menu' && (
              <>
                <h2 className="paper-title">Istirahat dulu</h2>
                <p className="paper-sub">waktu di desa ikut berhenti ♥</p>
                <div className="pause-list">
                  <button className="btn-wood primary" autoFocus onClick={() => setPaused(false)}>
                    Lanjut main
                  </button>
                  <button className="btn-wood" onClick={() => to('howto')}>
                    Cara Main
                  </button>
                  {mini && (
                    <button className="btn-wood" onClick={restartMinigame}>
                      Ulangi {mini}
                    </button>
                  )}
                  <button className="btn-wood" onClick={() => to('settings')}>
                    Pengaturan
                  </button>
                  <button
                    className={'btn-wood' + (sure === 'title' ? ' warn' : '')}
                    onClick={() => {
                      if (sure !== 'title') return setSure('title')
                      setPaused(false)
                      cancelChallenge()
                      useDialog.setState({ lines: [], i: 0, done: null })
                      useGame.getState().go('start')
                    }}
                  >
                    {sure === 'title' ? 'Yakin? progres tetap tersimpan' : 'Kembali ke Judul'}
                  </button>
                  <button
                    className={'btn-wood ghost' + (sure === 'reset' ? ' warn' : '')}
                    onClick={() => {
                      if (sure !== 'reset') return setSure('reset')
                      setPaused(false)
                      cancelChallenge()
                      useDialog.setState({ lines: [], i: 0, done: null })
                      stash() // cadangan otomatis: bisa dikembalikan dari Pengaturan › Impor
                      useGame.getState().restart()
                    }}
                  >
                    {sure === 'reset' ? 'Ketuk lagi untuk hapus progres' : 'Mulai ulang dari awal'}
                  </button>
                </div>
              </>
            )}
            {page === 'howto' && <HowTo onBack={() => to('menu')} />}
            {/* dari layar judul tidak ada menu jeda di belakangnya: kembali = tutup */}
            {page === 'settings' && <SettingsPage onBack={() => (PAUSABLE.has(useGame.getState().phase) ? to('menu') : setPaused(false))} />}
            {page === 'export' && <ExportPage onBack={() => to('settings')} />}
            {page === 'import' && <ImportPage onBack={() => to('settings')} />}
            {page === 'link' && <LinkPage onBack={() => to('settings')} />}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function HowTo({ onBack }: { onBack: () => void }) {
  return (
    <>
      <h2 className="paper-title">Cara Main</h2>
      <ul className="howto">
        {HOWTO.map(([icon, title, text]) => (
          <li key={title}>
            <i aria-hidden>
              <Icon name={icon} />
            </i>
            <div>
              <b>{title}</b>
              <span>{text}</span>
            </div>
          </li>
        ))}
      </ul>
      <button className="btn-wood" onClick={onBack}>
        <Icon name="back" size={18} /> kembali
      </button>
    </>
  )
}

const SPEEDS: [number, string][] = [
  [0.6, 'pelan'],
  [1, 'normal'],
  [1.8, 'cepat'],
]
const QUALITY: [Quality, string][] = [
  ['auto', 'otomatis'],
  ['ringan', 'ringan'],
  ['penuh', 'penuh'],
]
function SettingsPage({ onBack }: { onBack: () => void }) {
  const s = useSettings()
  const setQuality = (q: Quality) => {
    useSettings.setState({ quality: q })
    const key = 'gift-lite-2'
    const wantLite = q === 'ringan'
    if (q === 'auto' || q === 'penuh') localStorage.removeItem(key)
    else localStorage.setItem(key, '1')
    // mode grafis dipasang saat halaman dimuat: muat ulang kalau berubah
    if (wantLite !== LITE) setTimeout(() => location.reload(), 250)
  }
  return (
    <>
      <h2 className="paper-title">Pengaturan</h2>
      <label className="set-row">
        <span>Musik & suasana</span>
        <input type="range" min={0} max={1} step={0.05} value={s.music} onChange={(e) => useSettings.setState({ music: +e.target.value })} />
        <b>{Math.round(s.music * 100)}</b>
      </label>
      <label className="set-row">
        <span>Efek suara</span>
        <input type="range" min={0} max={1} step={0.05} value={s.sfx} onChange={(e) => useSettings.setState({ sfx: +e.target.value })} />
        <b>{Math.round(s.sfx * 100)}</b>
      </label>
      <div className="set-row">
        <span>Kecepatan teks</span>
        <div className="seg">
          {SPEEDS.map(([v, n]) => (
            <button key={n} className={s.text === v ? 'on' : ''} onClick={() => useSettings.setState({ text: v })}>
              {n}
            </button>
          ))}
        </div>
      </div>
      <div className="set-row">
        <span>Grafis</span>
        <div className="seg">
          {QUALITY.map(([v, n]) => (
            <button key={v} className={s.quality === v ? 'on' : ''} onClick={() => setQuality(v)}>
              {n}
            </button>
          ))}
        </div>
      </div>
      <p className="set-note">{LITE ? 'Mode ringan aktif: bayangan & partikel dikurangi supaya HP tetap lancar.' : 'Kalau HP terasa berat, grafis otomatis turun sendiri (bayangan & rumput dikurangi).'}</p>
      <SaveSection />
      <button className="btn-wood" onClick={onBack}>
        <Icon name="back" size={18} /> kembali
      </button>
    </>
  )
}

// ---------------------------------------------------------------------------
// Kompas: pita di atas layar dengan arah mata angin dan tanda ♥ untuk tujuan aktif.

const CARD: [string, number][] = [
  ['U', 0],
  ['T', -Math.PI / 2],
  ['S', Math.PI],
  ['B', Math.PI / 2],
  // arah antara: pita 135° selalu memuat 3 label, jadi tidak pernah tampak kosong
  ['TL', -Math.PI / 4],
  ['TG', -Math.PI * 0.75],
  ['BD', Math.PI * 0.75],
  ['BL', Math.PI / 4],
]
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const FOV = Math.PI * 0.75 // lebar pita kompas = 135°

export function Compass({ high = false }: { high?: boolean }) {
  const strip = useRef<HTMLDivElement>(null)
  const labelW = useRef(0)
  const ch = useCh((c) => !!c.id)
  const talk = useDialog((d) => d.lines.length > 0)
  useEffect(() => {
    let raf = 0
    const frame = () => {
      raf = requestAnimationFrame(frame)
      const el = strip.current
      if (!el) return
      const w = el.clientWidth
      const pos = (a: number) => 50 - (wrap(a - live.yaw) / FOV) * 100
      const goal = el.querySelector<HTMLElement>('.cmp-goal')!
      const t = live.target
      const inScene = t && (live.scene === 'room') === t.id.startsWith('in-')
      // huruf yang persis di bawah hati tujuan memudar dulu supaya keduanya tidak bertumpuk
      const gp = t && inScene ? Math.min(94, Math.max(6, pos(Math.atan2(live.x - t.x, live.z - t.z)))) : -99
      for (const [i, [, a]] of CARD.entries()) {
        const n = el.children[i] as HTMLElement
        const p = pos(a)
        n.style.left = `${p}%`
        n.style.opacity = p < 4 || p > 96 || Math.abs(p - gp) * w < 2000 ? '0' : '1'
      }
      if (!t || !inScene) {
        goal.style.opacity = '0'
        return
      }
      const dx = t.x - live.x
      const dz = t.z - live.z
      const d = Math.hypot(dx, dz)
      const p = pos(Math.atan2(-dx, -dz))
      const edge = p < 6 ? 'left' : p > 94 ? 'right' : ''
      goal.style.opacity = '1'
      goal.style.left = `${Math.min(94, Math.max(6, p))}%`
      goal.dataset.edge = edge
      const label = goal.querySelector('span')!
      const nm = t.name ?? PLACE_NAME[t.id] ?? ''
      const text = d < 2 ? `${nm} · di sini` : `${nm} · ${Math.round(d)} m`
      if (label.textContent !== text) {
        label.textContent = text
        labelW.current = label.offsetWidth
      }
      // label tidak boleh keluar dari pita: di HP di kiri-kanannya ada tombol & panel kunci
      const at = (Math.min(94, Math.max(6, p)) / 100) * w
      const half = labelW.current / 2
      label.style.marginLeft = `${half * 2 >= w ? w / 2 - at : Math.min(0, w - half - at) + Math.max(0, half - at)}px`
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])
  return (
    <div className={'compass' + (high ? ' high' : '') + (ch || talk ? ' hide' : '')} aria-hidden>
      <div className="cmp-strip" ref={strip}>
        {CARD.map(([n]) => (
          <b key={n} className={'cmp-card' + (n.length > 1 ? ' minor' : '')}>
            {n}
          </b>
        ))}
        <i className="cmp-goal">
          <Icon name="heart" size={18} stroke={1.6} />
          <span />
        </i>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Tutorial pembuka: empat kartu kecil, masing-masing hilang setelah aksinya dilakukan.

const STEPS: { icon: IconName; text: string; touch: string }[] = [
  { icon: 'joystick', text: 'Tekan WASD / tombol panah untuk berjalan', touch: 'Geser joystick di kiri layar untuk berjalan' },
  { icon: 'look', text: 'Seret mouse untuk melihat sekeliling', touch: 'Seret sisi kanan layar untuk melihat sekeliling' },
  { icon: 'jump', text: 'Tekan Spasi untuk lompat', touch: 'Ketuk tombol lompat di kanan bawah' },
  { icon: 'sparkle', text: 'Dekati warga / benda bercahaya, tekan E untuk bicara', touch: 'Dekati warga / benda bercahaya, lalu ketuk tombolnya' },
]
const TOUCH = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches

export function Tutorial() {
  const done = useSettings((s) => s.tutorial)
  const phase = useGame((s) => s.phase)
  const talk = useDialog((d) => d.lines.length > 0)
  const overlay = useGame((s) => s.overlay)
  const ch = useCh((c) => !!c.id)
  const near = useNear((n) => !!n.near)
  const [step, setStep] = useState(0)
  const base = useRef({ x: 0, z: 0, drag: 0, jumps: 0, set: -1 })
  const show = !done && phase === 'world' && !talk && !overlay && !ch && useGame.getState().flags.includes('meet')
  const visible = show && !near
  useEffect(() => {
    if (!show) return
    const b = base.current
    if (b.set !== step) {
      b.set = step
      b.x = live.x
      b.z = live.z
      b.drag = live.drag
      b.jumps = useGame.getState().stats.jumps
    }
    const id = setInterval(() => {
      const g = useGame.getState()
      const ok =
        step === 0
          ? Math.hypot(live.x - b.x, live.z - b.z) > 2
          : step === 1
            ? live.drag - b.drag > 0.6
            : step === 2
              ? g.stats.jumps > b.jumps
              : !!useNear.getState().near || useDialog.getState().lines.length > 0
      if (ok) next()
    }, 200)
    return () => clearInterval(id)
  })
  const next = () => {
    if (step >= STEPS.length - 1) useSettings.setState({ tutorial: true })
    else setStep((s) => s + 1)
  }
  const s = STEPS[step]
  return (
    <AnimatePresence mode="wait">
      {visible && (
        <motion.div key={step} className="paper-panel tut-card" initial={{ opacity: 0, y: 18, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.97 }} transition={{ duration: 0.35, ease: EASE }} role="status">
          <i aria-hidden>
            <Icon name={s.icon} size={24} />
          </i>
          <div>
            <small>
              Cara main · {step + 1}/{STEPS.length}
            </small>
            <b>{TOUCH ? s.touch : s.text}</b>
          </div>
          <button className="tut-skip" onClick={() => useSettings.setState({ tutorial: true })}>
            lewati
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// Dialog: lewati seluruh percakapan
export function skipDialog() {
  const d = useDialog.getState()
  if (!d.lines.length) return
  useDialog.setState({ i: d.lines.length - 1 })
  nextLine()
}
