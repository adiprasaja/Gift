import { create } from 'zustand'
import { persist } from 'zustand/middleware'

// Pengaturan pemain (disimpan di localStorage): volume musik/suasana, volume efek,
// kecepatan teks dialog, dan mode grafis. Juga status jeda + jam permainan yang ikut berhenti saat jeda.

export type Quality = 'auto' | 'ringan' | 'penuh'
interface Settings {
  music: number // 0..1 suara latar (ombak, burung, malam)
  sfx: number // 0..1 efek (klik, pop, tuang, …)
  text: number // pengali kecepatan ketik dialog (0.6 pelan · 1 normal · 1.8 cepat)
  quality: Quality
  tutorial: boolean // kartu tutorial pembuka sudah selesai
}
export const useSettings = create<Settings>()(
  persist((): Settings => ({ music: 0.8, sfx: 0.9, text: 1, quality: 'auto', tutorial: false }), { name: 'gift-settings' }),
)

// ---------------------------------------------------------------------------
// Jeda. Semua minigame memakai gameNow() alih-alih performance.now(), jadi waktu (dan semua
// timer berbasis selisih waktu) benar-benar berhenti selama menu jeda terbuka.
export type PausePage = 'menu' | 'howto' | 'settings' | 'export' | 'import' | 'link'
export const usePause = create<{ paused: boolean; page: PausePage }>(() => ({ paused: false, page: 'menu' }))

let pausedAt = 0
let offset = 0
export function gameNow() {
  const p = usePause.getState().paused
  return (p ? pausedAt : performance.now()) - offset
}
export function setPaused(paused: boolean) {
  const s = usePause.getState()
  if (s.paused === paused) return
  if (paused) pausedAt = performance.now()
  else offset += performance.now() - pausedAt
  usePause.setState({ paused, page: 'menu' })
}
export const isPaused = () => usePause.getState().paused
