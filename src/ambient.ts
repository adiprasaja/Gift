import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { useSettings } from './settings'

// Suara malam yang pelan di meja laptop (fase desktop / arsip). Musik & suasana desa ada di
// src/audio; berkas ini juga menyimpan status bisu (tombol ♪) yang dipakai seluruh audio.
let el: HTMLAudioElement | null = null
let bedOn = false
const VOLUME = 0.18

// status bisu disimpan, jadi tetap bisu setelah halaman dimuat ulang
export const useAmbient = create<{ muted: boolean }>()(persist((): { muted: boolean } => ({ muted: false }), { name: 'gift-muted' }))
const vol = () => VOLUME * useSettings.getState().music
useSettings.subscribe((s, p) => {
  if (s.music !== p.music && el && !el.paused && !useAmbient.getState().muted) el.volume = vol()
})

/** dipanggil sutradara audio: suara malam hanya di layar laptop */
export function setNightBed(on: boolean) {
  if (on === bedOn) return
  bedOn = on
  if (on) startAmbient()
  else stopAmbient()
}

export function startAmbient() {
  if (!bedOn) return
  if (!el) {
    el = new Audio('/sfx/night.mp3')
    el.loop = true
    el.volume = 0
  }
  if (useAmbient.getState().muted) return
  el.play().catch(() => {})
  fade(vol())
}

export function stopAmbient() {
  fade(0, () => el?.pause())
}

export function toggleAmbient() {
  const muted = !useAmbient.getState().muted
  useAmbient.setState({ muted })
  if (muted) stopAmbient()
  else startAmbient()
}

let timer: ReturnType<typeof setInterval> | undefined
function fade(to: number, done?: () => void) {
  clearInterval(timer)
  timer = setInterval(() => {
    if (!el) return clearInterval(timer)
    const v = el.volume + Math.sign(to - el.volume) * 0.02
    el.volume = Math.max(0, Math.min(1, Math.abs(to - v) < 0.02 ? to : v))
    if (el.volume === to) {
      clearInterval(timer)
      done?.()
    }
  }, 60)
}
