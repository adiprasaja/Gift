import { create } from 'zustand'
import { say, talking } from '../dialog'
import { lapakOpen, lp, ready, startLapak, tickLapak } from '../lapak'
import { sfx } from '../sfx'
import { useGame } from '../store'
import { toast } from '../toast'
import type { SpotId } from './layout'

// Interaksi dunia harian Fase 1 (spot di layout.ts): kebun Bukit Kincir, Mbak Sekar, Lapak Bunga, papan pesanan.
// Semuanya baru ada setelah cerita tamat (`concluded`). Tidak menyentuh cerita.

export const HARIAN_SPOTS = ['kebun', 'sekar', 'lapak', 'papan'] as const
export type HarianSpot = (typeof HARIAN_SPOTS)[number]
export const isHarian = (id: SpotId): id is HarianSpot => (HARIAN_SPOTS as readonly string[]).includes(id)
type G = ReturnType<typeof useGame.getState>

// tab awal panel lapak saat dibuka dari papan pesanan
export const useLapakTab = create<{ tab: 'rangkai' | 'jual' | 'papan' | 'langganan' | null }>(() => ({ tab: null }))

const SEKAR_FIRST: ['sekar', string][] = [
  ['sekar', 'Halo! Aku Sekar, yang ngurus kebun di Bukit Kincir ini.'],
  ['sekar', 'Bu Melati cerita kamu jago merangkai bunga. Tiga petak di sana sudah kutanami, tinggal dipanen.'],
  ['sekar', 'Di sini tidak ada yang buru-buru. Bunga tumbuh tiap hari, disiram jadi lebih cepat. Tidak disiram juga tidak apa-apa, tidak akan layu.'],
]
const SEKAR_LINES = [
  'Kincir itu dulu buat giling tepung. Sekarang lebih sering kulihat saja, putarannya bikin tenang.',
  'Kalau gerimis, kebun tersiram sendiri. Kita tinggal duduk dengar rintiknya.',
  'Lavender agak lama tumbuhnya, tapi wanginya sabar menunggu.',
  'Bunga yang sudah dipetik kusimpan di keranjang dingin. Tidak bakal layu, tenang saja.',
  'Pelanggan tetapmu suka cerita, lho. Dek Rara tiap pulang dari lapak senyum terus.',
]

export function harianLive(id: HarianSpot, g: G): boolean {
  return lapakOpen(g) && (id === 'sekar' || id === 'kebun' || lp(g).started || id === 'lapak')
}

export function harianMarked(id: HarianSpot, g: G): boolean {
  if (!lapakOpen(g)) return false
  const L = lp(g)
  switch (id) {
    case 'sekar':
      return !L.started
    case 'kebun':
      return L.started && L.plots.some(ready)
    case 'lapak':
      return L.started && L.shelf.length > 0 && L.served === 0
    case 'papan':
      return L.started && L.board.length > 0 && L.boardDone === 0
  }
}

export function harianLabel(id: HarianSpot): string {
  const L = lp()
  switch (id) {
    case 'sekar':
      return 'ngobrol · Mbak Sekar'
    case 'kebun': {
      if (!L.started) return 'kebun · tanya Mbak Sekar dulu'
      const n = L.plots.filter(ready).length
      return n ? `kebun · ${n} petak siap panen` : 'kebun · siram & tanam'
    }
    case 'lapak':
      return L.started ? `lapak bunga · ${L.shelf.length} buket di rak` : 'lapak bunga · tanya Mbak Sekar dulu'
    case 'papan':
      return `papan pesanan · ${L.board.length} pesanan`
  }
}

export function harianInteract(id: HarianSpot) {
  // dialog lain sedang jalan: jangan ditimpa (say() mengganti antrean & callback-nya, mis. startLapak bisa hilang)
  if (talking()) return
  const g = useGame.getState()
  tickLapak()
  const L = lp(g)
  switch (id) {
    case 'sekar': {
      if (!L.started)
        return say(SEKAR_FIRST, () => {
          startLapak()
          sfx('fx_pop', 0.4)
          setTimeout(() => toast('kebun & Lapak Bunga terbuka · panen di petak, rangkai & jual di lapak (sisi timur toko Bu Melati)', 4200), 300)
        })
      return say([['sekar', SEKAR_LINES[(L.harvested + L.served) % SEKAR_LINES.length]]])
    }
    case 'kebun':
      if (!L.started) return toast('sapa Mbak Sekar dulu, ya · dia di dekat jembatan', 2600)
      sfx('fx_pop', 0.4)
      return g.show('kebun')
    case 'lapak':
    case 'papan':
      if (!L.started) return toast('lapaknya baru buka setelah ngobrol dengan Mbak Sekar di Bukit Kincir (jembatan selatan taman)', 3400)
      sfx('fx_pop', 0.4)
      useLapakTab.setState({ tab: id === 'papan' ? 'papan' : null })
      return g.show('lapak')
  }
}
