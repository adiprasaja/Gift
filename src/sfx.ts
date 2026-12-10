import { useAmbient } from './ambient'
import { audio } from './audio'
import { useSettings } from './settings'
export type Sfx =
  | 'fx_chime'
  | 'fx_page_flip'
  | 'fx_paper_drop'
  | 'fx_paper_tap'
  | 'fx_pop'
  | 'fx_seal_open'
  | 'fx_pen_scribble'
  | 'fx_ting_1.0'
  | 'fx_ting_1.26'

export function sfx(name: Sfx, volume = 0.6) {
  if (useAmbient.getState().muted) return
  try {
    const a = new Audio(`/sfx/${name}.mp3`)
    a.volume = Math.min(1, volume * useSettings.getState().sfx)
    a.play().catch(() => {})
  } catch {
    // audio tidak wajib
  }
}

// Suara "meong" sintetis (tanpa file): nada naik lalu turun lewat filter.
export function meow(pitch = 1, volume = 0.18) {
  try {
    const { ctx, out } = audio()
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    const f = ctx.createBiquadFilter()
    const g = ctx.createGain()
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(520 * pitch, t)
    o.frequency.linearRampToValueAtTime(880 * pitch, t + 0.12)
    o.frequency.linearRampToValueAtTime(620 * pitch, t + 0.42)
    f.type = 'bandpass'
    f.Q.value = 2.2
    f.frequency.setValueAtTime(900 * pitch, t)
    f.frequency.linearRampToValueAtTime(1600 * pitch, t + 0.15)
    f.frequency.linearRampToValueAtTime(800 * pitch, t + 0.42)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(volume, t + 0.05)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.48)
    o.connect(f).connect(g).connect(out)
    o.start(t)
    o.stop(t + 0.5)
  } catch {
    // audio tidak wajib
  }
}
