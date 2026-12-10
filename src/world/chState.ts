import { create } from 'zustand'

// Keadaan tantangan aksi (lihat Challenges.tsx). Dipisah supaya UI (App) & actions tidak ikut
// memuat three.js; fungsi mulai/berhenti dipasang oleh Challenges.tsx saat dunia 3D dimuat.
export type ChId = 'ticket' | 'prambanan' | 'cake' | 'route'
interface ChState {
  id: ChId | null
  got: number
  total: number
  t0: number // performance.now() saat mulai
  limit: number // detik (0 = tanpa batas waktu)
  done: boolean
  busy?: boolean // gema kenangan sedang tampil (angka belum resmi didapat)
}
export const useCh = create<ChState>(() => ({ id: null, got: 0, total: 0, t0: 0, limit: 0, done: false }))

export const CH_INFO: Record<ChId, { title: string; unit: string; total: number; limit: number; hint: string }> = {
  ticket: { title: 'Tiket Tertiup Angin', unit: 'sobekan', total: 6, limit: 0, hint: 'kejar sobekan di sekitar panggung · yang tinggi: lompat ⤴' },
  prambanan: { title: 'Kunang-kunang', unit: 'kunang-kunang', total: 8, limit: 0, hint: 'tangkap kunang-kunang di sekitar bukit · lompat untuk yang tinggi' },
  cake: { title: 'Balon Huruf', unit: 'balon', total: 4, limit: 0, hint: 'cari balon di sekitar rumah · lompat untuk meraih talinya' },
  route: { title: 'Boncengan', unit: 'gerbang', total: 8, limit: 48, hint: 'lewati gerbang hati yang paling terang' },
}


export const chApi: { start: (id: ChId) => void; cancel: (silent?: boolean) => void } = {
  start: () => {},
  cancel: () => {},
}
export const startChallenge = (id: ChId) => chApi.start(id)
export const cancelChallenge = (silent = false) => chApi.cancel(silent)
