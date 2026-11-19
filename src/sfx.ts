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
  try {
    const a = new Audio(`/sfx/${name}.mp3`)
    a.volume = volume
    a.play().catch(() => {})
  } catch {
    // audio tidak wajib
  }
}
