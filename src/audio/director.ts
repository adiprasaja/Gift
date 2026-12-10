import { setNightBed } from '../ambient'
import { useGame } from '../store'
import { usePause } from '../settings'
import { useFinale } from '../theater'
import { useCh } from '../world/chState'
import { engine, holdDuck } from './core'
import { setAmbMix, type AmbMix } from './ambience'
import { currentTheme, preloadSfx, setIntensity, setTheme, type ThemeId } from './music'

// Sutradara audio: memilih lagu & campuran suasana dari keadaan permainan (fase, overlay,
// wilayah, waktu hari, tantangan, finale). Dunia 3D melaporkan wilayah & waktu lewat audioWorld.

export const audioWorld = { region: 'desa', day: 0 }

let unlocked = false
// pemutar musik di laptop bisa memilih lagu sendiri
let override: ThemeId | null | undefined
export function setMusicOverride(id: ThemeId | null | undefined) {
  override = id
  apply()
}
const MINI = new Set(['bakery', 'fishing', 'florist', 'arcade'])

function decide(): { theme: ThemeId | null; amb: Partial<AmbMix> } {
  const g = useGame.getState()
  const phase = g.phase
  const day = audioWorld.day
  const night = day >= 1.5
  const outdoor = (k = 1): Partial<AmbMix> => {
    const r = audioWorld.region
    const m: Partial<AmbMix> = { wind: 0.6 * k }
    const beach = r === 'pantai' || r === 'jembatan'
    m.waves = (beach ? 1 : r === 'taman' ? 0.3 : 0.22) * k
    m.birds = night ? 0 : (beach ? 0.3 : 1) * (day > 0.8 ? 0.5 : 1) * k
    m.gulls = beach && !night ? 0.9 * k : 0
    m.bees = r === 'taman' && day < 1 ? 0.8 * k : 0
    m.fountain = r === 'taman' ? 0.8 * k : 0
    m.crickets = night ? 1 * k : day > 0.9 ? 0.3 * k : 0
    return m
  }
  switch (phase) {
    case 'start':
    case 'end':
      return { theme: 'title', amb: outdoor(0.6) }
    case 'intro':
      return { theme: 'prologue', amb: outdoor() }
    case 'interior': {
      const fin = useFinale.getState().step !== 'off'
      return { theme: fin ? 'finale' : 'interior', amb: { room: 0.5, clock: fin ? 0 : 0.8 } }
    }
    case 'film':
      return { theme: null, amb: {} }
    case 'conclusion':
      return { theme: 'credits', amb: {} }
    case 'desktop':
    case 'archive':
      return { theme: 'desk', amb: {} }
    default: {
      // desa (world / lock / puzzle / solved / opening)
      if (g.overlay && MINI.has(g.overlay)) return { theme: 'minigame', amb: outdoor(0.35) }
      const ch = useCh.getState()
      if (ch.id && !ch.done) return { theme: 'minigame', amb: outdoor(0.6) }
      const r = audioWorld.region
      const theme: ThemeId = night ? 'night' : day >= 0.6 ? 'dusk' : r === 'taman' ? 'garden' : r === 'pantai' ? 'beach' : 'village'
      // jembatan: pertahankan lagu sebelumnya supaya tidak bolak-balik
      if (r === 'jembatan' && !night && day < 0.6) {
        const c = currentTheme()
        if (c === 'garden' || c === 'beach' || c === 'village') return { theme: c, amb: outdoor() }
      }
      return { theme, amb: outdoor() }
    }
  }
}

let lastTheme: ThemeId | null | undefined
let lastAmb = ''
let lastDuck: number | null | undefined
function apply() {
  if (!unlocked) return
  const d = decide()
  const theme = override !== undefined ? override : d.theme
  const amb = d.amb
  if (theme !== lastTheme) {
    setIntensity(theme === 'minigame' ? 0.25 : 0)
    lastTheme = theme
    setTheme(theme)
  }
  // tantangan aksi: makin dekat selesai, makin ramai
  const ch = useCh.getState()
  if (theme === 'minigame' && ch.id && !ch.done && ch.total) setIntensity(0.3 + (ch.got / ch.total) * 0.6)
  const key = JSON.stringify(amb)
  if (key !== lastAmb) {
    lastAmb = key
    setAmbMix(amb)
  }
  const ph = useGame.getState().phase
  setNightBed(ph === 'desktop' || ph === 'archive')
  // film: musik benar-benar diam (film punya audio sendiri)
  // jeda: musik mengecil (permainan terasa "berhenti")
  const duckTo = ph === 'film' ? 0 : usePause.getState().paused ? 0.35 : null
  if (duckTo !== lastDuck) {
    lastDuck = duckTo
    holdDuck(duckTo)
  }
}

let started = false
/** pasang sekali dari main.tsx */
export function startAudioDirector() {
  if (started) return
  started = true
  const unlock = () => {
    engine()
    if (unlocked) return
    unlocked = true
    preloadSfx()
    apply()
  }
  // aturan autoplay: AudioContext hanya boleh hidup setelah sentuhan / tombol pertama
  window.addEventListener('pointerdown', unlock, { capture: true })
  window.addEventListener('keydown', unlock, { capture: true })
  useGame.subscribe((s, p) => {
    if (s.phase !== p.phase || s.overlay !== p.overlay) apply()
  })
  useFinale.subscribe(apply)
  usePause.subscribe(apply)
  useCh.subscribe((s, p) => {
    if (s.id !== p.id || s.done !== p.done || s.got !== p.got) apply()
  })
  // wilayah & waktu hari berubah pelan: cek berkala
  setInterval(apply, 1000)
}
