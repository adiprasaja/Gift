import { create } from 'zustand'

// Mekanik santai Fase 2 (tanpa three.js, supaya UI bisa memakainya):
//  C1 siklus hari setelah tamat — pilih pagi/sore/malam di bangku jembatan selatan
//  C3 motor bebas — keliling desa tanpa gerbang & tanpa batas waktu (setelah Boncengan selesai)
//  C2 petak umpet Choco & Cotton — tanpa timer; panggilan dibatasi 3× tapi tidak ada hukuman
// Arah desain (Galih): COZY. Tidak ada tekanan waktu, tidak ada gagal, tidak ada barang hilang.

export type Tod = 0 | 1 | 2 // 0 pagi (siang cerah), 1 sore (senja), 2 malam
export const TOD_NAME: Record<Tod, string> = { 0: 'pagi', 1: 'sore', 2: 'malam' }

export type HideCat = 'choco' | 'cotton'
export interface HideRound {
  spot: Record<HideCat, number> // indeks HIDE_SPOTS
  found: Record<HideCat, boolean>
  calls: number // panggilan tersisa
  t0: number // performance.now() saat mulai (hanya untuk bantuan otomatis, tidak pernah ditampilkan)
  counting: number // performance.now() saat hitungan "tutup mata" selesai
}
export const HIDE_CALLS = 3
export const HIDE_COUNT_MS = 5000 // "tutup mata, hitung sampai 10" (2 hitungan per detik)

interface Cozy {
  picker: boolean // pilihan waktu di bangku sedang terbuka
  ride: boolean // motor bebas sedang dipakai
  hide: HideRound | null
}
export const useCozy = create<Cozy>(() => ({ picker: false, ride: false, hide: null }))

// fungsi dunia (dipasang oleh world/Cozy.tsx saat desa 3D dimuat)
export const cozyApi: { startHide: () => void; stopHide: (quiet?: boolean) => void; call: () => void; park: () => void; pickTod: (t: Tod) => void } = {
  startHide: () => {},
  stopHide: () => {},
  call: () => {},
  park: () => {},
  pickTod: () => {},
}

// Tempat persembunyian: Choco suka tempat tinggi/bangunan, Cotton suka dekat bunga.
// [x, z, nama tempat, siapa]
export const HIDE_SPOTS: [number, number, string, HideCat][] = [
  [-4.9, -24.4, 'dekat kincir angin', 'choco'],
  [-21.2, -2.2, 'belakang panggung', 'choco'],
  [12.2, 0.9, 'samping toko roti', 'choco'],
  [9.8, -18.6, 'dekat motor', 'choco'],
  [-1.0, 18.4, 'bangku jembatan selatan', 'choco'],
  [3.4, -11.2, 'belakang rumah', 'choco'],
  [20.6, 4.7, 'di antara bedeng bunga', 'cotton'],
  [32.4, 4.6, 'bedeng bunga ungu', 'cotton'],
  [21.6, -2.2, 'bedeng mawar merah', 'cotton'],
  [4.4, 11.4, 'bedeng di gerbang desa', 'cotton'],
  [-5.9, 5.7, 'bedeng bunga kuning', 'cotton'],
  [28.3, 6.2, 'dekat air mancur', 'cotton'],
]
export const spotKey = (i: number) => `umpet-${i}`
