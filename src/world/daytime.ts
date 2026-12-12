import * as THREE from 'three'
import { HOOKS } from '../hooks'
import { useGame } from '../store'
import { STORY } from '../content'
import { say, talking } from '../dialog'
import { showBanner } from '../banner'
import { snd } from '../audio'
import { cue, useTheater } from '../theater'

// Waktu di desa berjalan mengikuti kemajuan cerita: siang → senja → awal malam (malam pemutaran).
// v: 0 = siang, 1 = senja, 2 = malam. Di-lerp pelan supaya pergantiannya terasa.
export const daytime = { v: -1, force: null as number | null } // force: tantangan bisa memaksa malam sebentar
if (HOOKS) Object.assign(window, { __daytime: daytime })

type G = ReturnType<typeof useGame.getState>
export function targetOf(g: G) {
  // Fase 2 (C1): setelah tamat, waktu dipilih di bangku jembatan selatan (bawaan malam, seperti dulu)
  if (g.flags.includes('concluded')) return g.tod === 0 || g.tod === 1 ? g.tod : 2
  if (g.unlocked) return 2
  const p = (g.solved.length + g.reels.length + (g.flower ? 1 : 0)) / 8
  return p >= 0.85 ? 2 : p >= 0.45 ? 1 : 0
}

const tmp = new THREE.Color()
const cache = new Map<string, THREE.Color>()
const col = (h: string) => {
  let c = cache.get(h)
  if (!c) cache.set(h, (c = new THREE.Color(h)))
  return c
}
// campur tiga warna (siang, senja, malam) sesuai v
export function mix3(day: string, dusk: string, night: string, v: number, out = tmp) {
  return v <= 1 ? out.copy(col(day)).lerp(col(dusk), Math.max(0, v)) : out.copy(col(dusk)).lerp(col(night), Math.min(1, v - 1))
}
export const num3 = (day: number, dusk: number, night: number, v: number) => (v <= 1 ? day + (dusk - day) * Math.max(0, v) : dusk + (night - dusk) * Math.min(1, v - 1))

// Dipanggil tiap frame dari Stage (adegan desa).
export function tickDaytime(dt: number) {
  const g = useGame.getState()
  const target = daytime.force ?? targetOf(g)
  if (daytime.v < 0) daytime.v = target // pertama kali dimuat: langsung di waktu yang benar
  daytime.v += (target - daytime.v) * (1 - Math.exp(-(daytime.force !== null ? 1.2 : 0.5) * dt))
  if (Math.abs(target - daytime.v) < 0.002) daytime.v = target
  if (daytime.force !== null) return
  // momen cerita saat hari berganti (sekali saja)
  if (g.phase !== 'world' || g.overlay || talking() || useTheater.getState().stage !== 'idle') return
  if (target >= 2 && !g.flags.includes('night')) {
    g.flag('night')
    g.flag('dusk')
    announce('Malam Tiba', 'lampu-lampu desa menyala', '☾', STORY.nightCall)
  } else if (target >= 1 && !g.flags.includes('dusk')) {
    g.flag('dusk')
    announce('Senja', 'matahari mulai terbenam…', '☀', STORY.duskCall)
  }
}

function announce(title: string, sub: string, icon: string, lines: typeof STORY.duskCall) {
  snd.chapter()
  showBanner(title, sub, icon, 'waktu berganti')
  cue('chapter', 3400)
  setTimeout(() => {
    if (!talking()) say(lines)
  }, 3000)
}
