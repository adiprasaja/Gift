import { snd } from '../audio'

// Suara untuk SEMUA tombol tanpa mengubah tiap komponen: satu pendengar global.
// Atur per tombol dengan data-sfx="tap|back|confirm|toggle|open|close|page|none".
// Tanpa atribut: tombol tutup/kembali (aria-label / kelas) → "back", tombol utama → "confirm", lainnya "tap".
type Kind = 'tap' | 'back' | 'confirm' | 'toggle' | 'open' | 'close' | 'page' | 'none'
const BACK = /(tutup|kembali|close|back|batal|keluar|lewati)/i

function kindOf(el: HTMLElement): Kind {
  const d = el.dataset.sfx as Kind | undefined
  if (d) return d
  const label = `${el.getAttribute('aria-label') ?? ''} ${el.className}`
  if (BACK.test(label) || /(^|\s)(close|x-btn|back)(\s|$)/.test(el.className)) return 'back'
  if (/primary|cta|start|confirm/.test(el.className)) return 'confirm'
  if (el.getAttribute('aria-pressed') !== null || el.getAttribute('role') === 'switch') return 'toggle'
  return 'tap'
}

let last = 0
export function installUiSound() {
  window.addEventListener(
    'pointerdown',
    (e) => {
      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>('button, [role="button"], a.px-btn, label.switch')
      if (!el || (el as HTMLButtonElement).disabled) return
      const now = performance.now()
      if (now - last < 40) return
      last = now
      const k = kindOf(el)
      if (k === 'none') return
      if (k === 'toggle') snd.toggle(el.getAttribute('aria-pressed') !== 'true')
      else snd[k]()
    },
    { capture: true },
  )
  // desktop: kilau kecil saat kursor melewati ikon / tombol menu
  let lastHover: Element | null = null
  window.addEventListener('pointerover', (e) => {
    if ((e as PointerEvent).pointerType !== 'mouse') return
    const el = (e.target as HTMLElement | null)?.closest('.desk-icon, .title-menu button, .pause-menu button, [data-hover-sfx]')
    if (el && el !== lastHover) snd.hover()
    lastHover = el ?? null
  })
}
