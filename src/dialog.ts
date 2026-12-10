import { create } from 'zustand'
import type { ChapterId, Line } from './content'

// Kotak dialog cerita: satu antrean baris, ketuk untuk lanjut.
interface DialogState {
  lines: Line[]
  i: number
  done: (() => void) | null
}
export const useDialog = create<DialogState>(() => ({ lines: [], i: 0, done: null }))

export function say(lines: Line[], done?: () => void) {
  useDialog.setState({ lines, i: 0, done: done ?? null })
}

export function nextLine() {
  const s = useDialog.getState()
  if (s.i + 1 < s.lines.length) useDialog.setState({ i: s.i + 1 })
  else {
    useDialog.setState({ lines: [], i: 0, done: null })
    s.done?.()
  }
}

export const talking = () => useDialog.getState().lines.length > 0

// Suara yang sedang "diucapkan" kotak dialog (diisi efek ketik), dibaca karakter 3D untuk gerak bibir.
export type Emotion = 'neutral' | 'happy' | 'curious' | 'soft'
export const voice = { who: '' as string, ch: '', typing: false, emo: 'neutral' as Emotion }
export function emotionOf(text: string): Emotion {
  const t = text.toLowerCase()
  if (/…|\.\.\.|maaf|sedih|kangen|sepi|nangis|lupa/.test(t)) return 'soft'
  if (/\?/.test(t)) return 'curious'
  if (/!|hehe|wah|yay|seneng|senang|makasih|terima kasih|selamat|♥/.test(t)) return 'happy'
  return 'neutral'
}

// Kartu judul bab.
export const useChapter = create<{ id: ChapterId | null }>(() => ({ id: null }))
