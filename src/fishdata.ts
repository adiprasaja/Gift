// Jenis ikan + rarity (dipakai mancing & Buku Ikan di Jurnal).

export type Rarity = 'biasa' | 'jarang' | 'langka'
export type SpId = 'teri' | 'badut' | 'buntal' | 'kakap' | 'bot' | 'emas' | 'kembung' | 'selar' | 'bidadari' | 'layur' | 'pari' | 'kudalaut' | 'bulan' | 'pelangi' | 'nila' | 'sepat' | 'koki'
export interface Sp {
  id: SpId
  name: string
  color: string
  belly: string
  zone: [number, number]
  depth: [number, number]
  size: number
  str: number // kekuatan meronta
  cm: [number, number]
  note: string
  rarity: Rarity
  free?: boolean // hanya muncul di mancing bebas (setelah cerita Si Emas selesai)
  pond?: boolean // Fase 4: ikan air tawar, hanya di Kolam Cemara (bukan di laut)
}

export const SPECIES: Sp[] = [
  { id: 'teri', rarity: 'biasa', name: 'Ikan Teri', color: '#9fc9e6', belly: '#e6f4ff', zone: [150, 300], depth: [118, 170], size: 0.6, str: 0.55, cm: [5, 9], note: 'kecil tapi lincah. kesukaan Choco.' },
  { id: 'badut', rarity: 'biasa', name: 'Ikan Badut', color: '#ff8a3d', belly: '#fff3e6', zone: [210, 380], depth: [140, 210], size: 0.8, str: 0.8, cm: [8, 13], note: 'oranye bergaris putih, kayak Choco versi laut.' },
  { id: 'kembung', rarity: 'biasa', free: true, name: 'Ikan Kembung', color: '#5fa8a0', belly: '#eefaf4', zone: [160, 350], depth: [120, 190], size: 0.85, str: 0.7, cm: [18, 26], note: 'langganan dapur Bu Melati tiap hari Minggu.' },
  { id: 'selar', rarity: 'biasa', free: true, name: 'Ikan Selar', color: '#8fb4d9', belly: '#f4fbff', zone: [200, 400], depth: [130, 200], size: 0.8, str: 0.75, cm: [14, 22], note: 'garis kuningnya menyala kalau kena matahari.' },
  { id: 'buntal', rarity: 'jarang', name: 'Ikan Buntal', color: '#e9cf7a', belly: '#fff6d8', zone: [190, 430], depth: [180, 236], size: 0.9, str: 0.7, cm: [12, 20], note: 'kalau kaget langsung menggembung. lucu!' },
  { id: 'kakap', rarity: 'jarang', name: 'Kakap Merah', color: '#e0505e', belly: '#ffd9dc', zone: [320, 470], depth: [160, 235], size: 1.15, str: 1.05, cm: [30, 48], note: 'tangkapan besar! kakek sampai tepuk tangan.' },
  { id: 'bidadari', rarity: 'jarang', free: true, name: 'Ikan Bidadari', color: '#f6d04d', belly: '#fff7d6', zone: [230, 420], depth: [150, 215], size: 0.95, str: 0.8, cm: [15, 24], note: 'siripnya panjang, berenangnya kayak menari.' },
  { id: 'layur', rarity: 'jarang', free: true, name: 'Ikan Layur', color: '#c3ccdb', belly: '#f4f7ff', zone: [280, 450], depth: [185, 235], size: 0.95, str: 1.0, cm: [60, 95], note: 'panjang dan mengilap, mirip pita perak.' },
  { id: 'pari', rarity: 'jarang', free: true, name: 'Pari Totol', color: '#a98a6a', belly: '#f3e6d4', zone: [260, 460], depth: [205, 236], size: 1.2, str: 1.1, cm: [45, 70], note: 'terbang pelan di dasar laut. totolnya biru!' },
  { id: 'kudalaut', rarity: 'langka', free: true, name: 'Kuda Laut', color: '#ff9a76', belly: '#ffe2cf', zone: [170, 320], depth: [185, 230], size: 0.9, str: 0.6, cm: [9, 15], note: 'berpegangan di rumput laut, malu-malu.' },
  { id: 'bulan', rarity: 'langka', free: true, name: 'Ikan Bulan', color: '#8e9cc4', belly: '#e4e9fa', zone: [340, 465], depth: [140, 205], size: 1.45, str: 1.2, cm: [90, 140], note: 'bulat kayak bulan. konon naik kalau malam tenang.' },
  { id: 'pelangi', rarity: 'langka', free: true, name: 'Ikan Pelangi', color: '#ff7da8', belly: '#fff4fb', zone: [220, 440], depth: [140, 215], size: 1.05, str: 1.15, cm: [25, 40], note: 'tujuh warna di satu badan. buat satu harapan!' },
  { id: 'emas', rarity: 'langka', name: 'Si Emas', color: '#ffc93c', belly: '#fff1b8', zone: [380, 470], depth: [140, 220], size: 1.5, str: 1.35, cm: [72, 80], note: 'ikan legenda desa. ada gulungan film nyangkut di siripnya!' },
  // Fase 4: Kolam Cemara (air tawar). Tidak pernah muncul di laut / cerita Si Emas.
  { id: 'nila', rarity: 'biasa', pond: true, name: 'Ikan Nila', color: '#8a9a7a', belly: '#eef2e2', zone: [150, 360], depth: [120, 190], size: 0.85, str: 0.65, cm: [15, 24], note: 'penghuni setia Kolam Cemara. kata Kak Rimba, suka remah roti.' },
  { id: 'sepat', rarity: 'jarang', pond: true, name: 'Sepat Mutiara', color: '#b9c6e8', belly: '#f6f3ff', zone: [200, 420], depth: [140, 215], size: 0.75, str: 0.7, cm: [8, 12], note: 'bintik-bintiknya berkilau seperti mutiara kecil.' },
  { id: 'koki', rarity: 'langka', pond: true, name: 'Mas Koki Pita', color: '#ff9b5c', belly: '#fff0d8', zone: [260, 460], depth: [150, 225], size: 0.9, str: 0.75, cm: [10, 16], note: 'ekornya mengembang seperti pita. berenangnya pelan sekali.' },
  { id: 'bot', rarity: 'biasa', name: 'Sepatu Bot', color: '#7a5236', belly: '#5a3a22', zone: [236, 266], depth: [242, 242], size: 0.9, str: 0.15, cm: [38, 38], note: 'hah? siapa yang buang sepatu ke laut…' },
]
export const spOf = (id: SpId) => SPECIES.find((s) => s.id === id)!
export const FISH = SPECIES.filter((s) => s.id !== 'bot') // Sepatu Bot bukan ikan: bonus, tidak dihitung
export const RARITY: Record<Rarity, { name: string; color: string }> = {
  biasa: { name: 'biasa', color: '#5f8f7a' },
  jarang: { name: 'jarang', color: '#3d7fc4' },
  langka: { name: 'langka', color: '#c27a12' },
}

export type FishBook = Partial<Record<SpId, number>> // terbesar (cm)
export const fishKinds = (b: FishBook) => FISH.filter((s) => s.id in b).length
export const angler = (n: number) => (n >= FISH.length ? 'Kolektor Laut' : n >= 9 ? 'Pemancing Andal' : n >= 4 ? 'Pemancing Muda' : 'Pemancing Baru')

// Peluang tiap ikan di laut. Hari main (maks 7, tidak pernah turun) & bond kucing menaikkan jarang + langka.
export function fishOdds(days: number, bond: number) {
  const langka = 0.05 + Math.min(7, days) * 0.01 + Math.min(5, bond) * 0.012
  const jarang = 0.28 + Math.min(7, days) * 0.008
  return { langka, jarang, biasa: 1 - langka - jarang }
}
export function rollFish(o: ReturnType<typeof fishOdds>, r: () => number = Math.random, at: FishSpot = 'laut'): SpId {
  const k = r()
  const want: Rarity = k < o.langka ? 'langka' : k < o.langka + o.jarang ? 'jarang' : 'biasa'
  const pool = FISH.filter((s) => s.rarity === want && !!s.pond === (at === 'kolam'))
  return pool[Math.floor(r() * pool.length)].id
}

// Buku Ikan versi lama (sebelum pindah ke simpanan utama)
export function legacyBook(): FishBook {
  try {
    return JSON.parse(localStorage.getItem('gift-fishbook') || '{}') ?? {}
  } catch {
    return {}
  }
}

// Fase 4: tempat mancing yang sedang dibuka (diisi actions sebelum membuka jendela mancing)
export type FishSpot = 'laut' | 'kolam'
export const fishSpot: { at: FishSpot } = { at: 'laut' }
