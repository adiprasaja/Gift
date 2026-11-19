import { create } from 'zustand'

// Suara malam yang pelan di meja. Hanya bisa mulai setelah ketukan pertama (aturan audio iOS).
let el: HTMLAudioElement | null = null
const VOLUME = 0.18

export const useAmbient = create<{ muted: boolean }>(() => ({ muted: false }))

export function startAmbient() {
  if (!el) {
    el = new Audio('/sfx/night.mp3')
    el.loop = true
    el.volume = 0
  }
  if (useAmbient.getState().muted) return
  el.play().catch(() => {})
  fade(VOLUME)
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
