import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { CODE, EVIDENCE, type EvidenceId } from './content'

export type Phase =
  | 'start' // layar pertama, menunggu ketukan (gesture untuk audio iOS)
  | 'intro' // cutscene Remotion pembuka
  | 'desk' // meja detektif 3D
  | 'focus' // kamera terbang ke sebuah bukti
  | 'puzzle'
  | 'solved' // cutscene "bukti terpecahkan"
  | 'lock' // gembok di kotak kado
  | 'opening' // kotak terbuka
  | 'conclusion'
  | 'film'
  | 'archive' // arsip kasus setelah film
  | 'end'

interface Game {
  phase: Phase
  active: EvidenceId | null
  solved: EvidenceId[]
  digits: number[]
  unlocked: boolean
  go: (phase: Phase) => void
  open: (id: EvidenceId) => void
  solve: () => void
  back: () => void
  setDigit: (i: number, v: number) => void
  restart: () => void
}

export const useGame = create<Game>()(
  persist(
    (set, get) => ({
      phase: 'start',
      active: null,
      solved: [],
      digits: [0, 0, 0, 0],
      unlocked: false,
      go: (phase) => set({ phase }),
      open: (id) => {
        set({ active: id, phase: 'focus' })
        setTimeout(() => get().phase === 'focus' && set({ phase: 'puzzle' }), 900)
      },
      solve: () => {
        const a = get().active
        if (!a) return
        set((s) => ({ solved: s.solved.includes(a) ? s.solved : [...s.solved, a], phase: 'solved' }))
      },
      back: () => set({ phase: 'desk', active: null }),
      setDigit: (i, v) => {
        if (get().phase !== 'lock') return
        const digits = [...get().digits]
        digits[i] = ((v % 10) + 10) % 10
        set({ digits })
        if (digits.join('') === CODE) setTimeout(() => set({ phase: 'opening', unlocked: true }), 500)
      },
      restart: () => set({ phase: 'intro', solved: [], digits: [0, 0, 0, 0], active: null }),
    }),
    { name: 'opb-v1', partialize: (s) => ({ solved: s.solved, unlocked: s.unlocked }) },
  ),
)

export const evidenceOf = (id: EvidenceId) => EVIDENCE.find((e) => e.id === id)!
