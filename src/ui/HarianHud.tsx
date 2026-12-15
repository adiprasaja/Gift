import { useEffect } from 'react'
import { create } from 'zustand'
import { useDialog } from '../dialog'
import { lapakOpen, lp, newsToday, type News } from '../lapak'
import { useGame } from '../store'
import { useTheater } from '../theater'
import { toast } from '../toast'

// Pemicu kartu "Kabar Desa" (dunia harian Fase 1). File kecil di bundle awal; panelnya sendiri dimuat malas.
// Muncul sekali per hari saat santai di desa (bukan saat dialog/adegan/jendela lain). Sebelum bertemu Mbak Sekar:
// cukup satu petunjuk lembut per sesi.
export const useKabar = create<{ news: News | null }>(() => ({ news: null }))
let hinted = false
export function KabarTrigger() {
  useEffect(() => {
    const id = setInterval(() => {
      const g = useGame.getState()
      if (g.phase !== 'world' || g.overlay || useDialog.getState().lines.length || useTheater.getState().stage !== 'idle') return
      if (!lapakOpen(g)) return
      if (!lp(g).started) {
        if (!hinted) {
          hinted = true
          toast('kabar baru: Mbak Sekar menunggumu di Bukit Kincir · jembatan kayu di selatan Taman Bunga', 4200)
        }
        return
      }
      const n = newsToday()
      if (n) {
        useKabar.setState({ news: n })
        g.show('kabar')
      }
    }, 2500)
    return () => clearInterval(id)
  }, [])
  return null
}
