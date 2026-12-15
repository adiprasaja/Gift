import { useGame } from './store'
import { showBanner } from './banner'
import { snd } from './audio'
import { burst } from './world/fx'

// Buku Stiker: pencapaian kecil yang bisa dikoleksi. Disimpan di store (persist).
export interface Sticker {
  id: string
  name: string
  hint: string // petunjuk saat belum didapat
  glyph: string
  color: string
}

export const STICKERS: Sticker[] = [
  { id: 'chef3', name: 'Koki Bintang 3', hint: 'masak bolu sempurna di dapur Pak Roti', glyph: '🎂', color: '#ffb3c7' },
  { id: 'chefAll', name: 'Koki Serba Bisa', hint: 'masak semua resep Pak Roti', glyph: '🥞', color: '#ffd166' },
  { id: 'goldfish', name: 'Pemancing Si Emas', hint: 'tangkap ikan legendaris', glyph: '🐟', color: '#ffc93c' },
  { id: 'fish10', name: 'Raja Laut', hint: 'tangkap 10 ikan', glyph: '🎣', color: '#8ecae6' },
  { id: 'florist3', name: 'Perangkai Ulung', hint: 'rangkai buket bintang 3', glyph: '💐', color: '#ff8fab' },
  { id: 'choco', name: 'Sahabat Choco', hint: 'penuhi hati Choco', glyph: '🐱', color: '#f29a3f' },
  { id: 'cotton', name: 'Sahabat Cotton', hint: 'penuhi hati Cotton', glyph: '🤍', color: '#e9e4f5' },
  { id: 'hearts', name: 'Pemburu Hati', hint: 'temukan 8 hati tersembunyi', glyph: '💗', color: '#ff5b7f' },
  { id: 'detective', name: 'Tanpa Contekan', hint: 'selesaikan 4 kenangan tanpa petunjuk', glyph: '🌟', color: '#cdb4db' },
  { id: 'rider', name: 'Pengendara Handal', hint: 'lewati 8 gerbang Boncengan dengan bintang 3', glyph: '🛵', color: '#b8f2c9' },
  { id: 'arcade30', name: 'Penangkap Hati', hint: 'skor 60+ di Tangkap Hati', glyph: '🧺', color: '#ffb3c7' },
  { id: 'fever', name: 'Fever Master', hint: 'masuk mode fever di Tangkap Hati', glyph: '🔥', color: '#ff9a3c' },
  { id: 'courier', name: 'Kurir Desa', hint: 'antar pesanan keliling desa', glyph: '📦', color: '#d9a066' },
  { id: 'bunny', name: 'Kelinci', hint: 'lompat 30 kali', glyph: '🐰', color: '#fff1f5' },
  { id: 'booth', name: 'Foto Kenangan', hint: 'ambil foto di photobooth', glyph: '📸', color: '#bfe6ff' },
  { id: 'explorer', name: 'Penjelajah', hint: 'temukan 6 amplop rahasia', glyph: '✉️', color: '#f6e7b0' },
  { id: 'finale', name: 'Malam Pemutaran', hint: 'tamatkan ceritanya', glyph: '🎆', color: '#7d6cff' },
]

// Stiker tambahan dari mekanik endless. Sengaja TERPISAH dari 17 stiker cerita di atas: kredit penutup dan
// laptop tetap menghitung stiker cerita saja.
//   harian = hadiah acak misi & pesanan · langka = hadiah 3/3 misi · khusus = syarat tertentu
export type ExtraKind = 'harian' | 'langka' | 'khusus'
const DAY = 'hadiah acak misi & pesanan'
const ALL3 = 'selesaikan 3/3 misi sehari'
export const EXTRAS: (Sticker & { kind: ExtraKind })[] = [
  { id: 'h-matahari', kind: 'harian', name: 'Matahari Pagi', hint: DAY, glyph: '🌞', color: '#ffe08a' },
  { id: 'h-semanggi', kind: 'harian', name: 'Daun Semanggi', hint: DAY, glyph: '🍀', color: '#c5ecb5' },
  { id: 'h-kupu', kind: 'harian', name: 'Kupu-kupu', hint: DAY, glyph: '🦋', color: '#bfe6ff' },
  { id: 'h-jamur', kind: 'harian', name: 'Jamur Kecil', hint: DAY, glyph: '🍄', color: '#ffc9c2' },
  { id: 'h-teh', kind: 'harian', name: 'Teh Hangat', hint: DAY, glyph: '🍵', color: '#d9efc2' },
  { id: 'h-payung', kind: 'harian', name: 'Payung Hujan', hint: DAY, glyph: '☂️', color: '#d6d0ff' },
  { id: 'h-donat', kind: 'harian', name: 'Donat Meses', hint: DAY, glyph: '🍩', color: '#ffd0e0' },
  { id: 'h-siput', kind: 'harian', name: 'Siput Santai', hint: DAY, glyph: '🐌', color: '#f2dcb8' },
  { id: 'h-kelapa', kind: 'harian', name: 'Es Kelapa', hint: DAY, glyph: '🥥', color: '#e6dccb' },
  { id: 'h-layang', kind: 'harian', name: 'Layang-layang', hint: DAY, glyph: '🪁', color: '#ffd9a8' },
  { id: 'h-buku', kind: 'harian', name: 'Buku Cerita', hint: DAY, glyph: '📖', color: '#f6e7b0' },
  { id: 'h-nada', kind: 'harian', name: 'Lagu Pelan', hint: DAY, glyph: '🎵', color: '#e2d2ff' },
  { id: 'l-pelangi', kind: 'langka', name: 'Pelangi Sore', hint: ALL3, glyph: '🌈', color: '#ffd6ea' },
  { id: 'l-bintang', kind: 'langka', name: 'Bintang Jatuh', hint: ALL3, glyph: '🌠', color: '#a9b4f0' },
  { id: 'l-permata', kind: 'langka', name: 'Permata Laut', hint: ALL3, glyph: '💎', color: '#a8ecf2' },
  { id: 'l-paus', kind: 'langka', name: 'Paus Penyanyi', hint: ALL3, glyph: '🐳', color: '#a9d8ff' },
  { id: 'l-istana', kind: 'langka', name: 'Istana Kecil', hint: ALL3, glyph: '🏰', color: '#f3c9e6' },
  { id: 'l-bulan', kind: 'langka', name: 'Bulan Sabit', hint: ALL3, glyph: '🌙', color: '#cfc6ff' },
  { id: 'l-burung', kind: 'langka', name: 'Merpati Surat', hint: ALL3, glyph: '🕊️', color: '#e4eefc' },
  { id: 'l-cincin', kind: 'langka', name: 'Cincin Janji', hint: ALL3, glyph: '💍', color: '#ffe6b8' },
  { id: 'emas7', kind: 'khusus', name: 'Emas 7 Hari', hint: '7 hari main (tidak harus berturut-turut)', glyph: '🏅', color: '#ffc93c' },
  { id: 'emas30', kind: 'khusus', name: 'Emas 30 Hari', hint: '30 hari main (tidak harus berturut-turut)', glyph: '👑', color: '#ffb92e' },
  { id: 'angler', kind: 'khusus', name: 'Kolektor Laut', hint: 'lengkapi Buku Ikan', glyph: '🐠', color: '#8fdcec' },
  { id: 'order5', kind: 'khusus', name: 'Langganan Desa', hint: 'selesaikan 5 pesanan', glyph: '🧺', color: '#f0c99a' },
  { id: 'order25', kind: 'khusus', name: 'Toko Andalan', hint: 'selesaikan 25 pesanan', glyph: '🏪', color: '#ffc2a8' },
  { id: 'umpet', kind: 'khusus', name: 'Jago Petak Umpet', hint: 'temukan Choco & Cotton di 12 tempat sembunyi', glyph: '🙈', color: '#ffe2b8' },
  { id: 'waktu', kind: 'khusus', name: 'Tiga Waktu', hint: 'lihat desa pagi, sore, dan malam setelah tamat', glyph: '🌇', color: '#ffd1b3' },
  { id: 'antar5', kind: 'khusus', name: 'Pengantar Santai', hint: 'antar sendiri 5 pesanan', glyph: '📦', color: '#f6d6b0' },
  { id: 'rumahku', kind: 'khusus', name: 'Rumah Kita', hint: 'hias 5 titik di rumah & taman', glyph: '🏡', color: '#ffd9e4' },
  { id: 'album', kind: 'khusus', name: 'Album Kenangan', hint: 'penuhi 6 permintaan foto', glyph: '📷', color: '#d8e6ff' },
  // Fase 4: Pulau Cemara, layang-layang, festival lentera mingguan (bergilir, satu per festival)
  { id: 'cemara', kind: 'khusus', name: 'Penjelajah Cemara', hint: 'sapa Kak Rimba & duduk di bangku bukit Pulau Cemara', glyph: '🌲', color: '#bfe3c0' },
  { id: 'serangga', kind: 'khusus', name: 'Pengamat Serangga', hint: 'amati capung, kupu biru & kunang-kunang di tepi hutan cemara', glyph: '🐞', color: '#d6f0c2' },
  { id: 'layang12', kind: 'khusus', name: 'Layang Tinggi', hint: 'kumpulkan 12 hati kertas dalam sekali terbang', glyph: '🪁', color: '#ffe0b3' },
  { id: 'f-lentera', kind: 'khusus', name: 'Lentera Pertama', hint: 'stiker festival lentera (minggu ke-1)', glyph: '🏮', color: '#ffc9a8' },
  { id: 'f-perahu', kind: 'khusus', name: 'Perahu Kertas', hint: 'stiker festival lentera (minggu ke-2)', glyph: '⛵', color: '#cfe6ff' },
  { id: 'f-bulan', kind: 'khusus', name: 'Bulan Festival', hint: 'stiker festival lentera (minggu ke-3)', glyph: '🌕', color: '#fff0b8' },
  { id: 'f-kunang', kind: 'khusus', name: 'Kunang Festival', hint: 'stiker festival lentera (minggu ke-4)', glyph: '✨', color: '#e9f5c4' },
  { id: 'arc5', kind: 'khusus', name: 'Level 5', hint: 'capai level 5 di Tangkap Hati', glyph: '🚀', color: '#c9c2ff' },
]
const left = (k: ExtraKind) => EXTRAS.filter((x) => x.kind === k && !useGame.getState().extras.includes(x.id))
export const extrasLeft = (k: ExtraKind) => left(k).length
export function randomExtra(k: ExtraKind, r: () => number) {
  const pool = left(k)
  return pool[Math.floor(r() * pool.length)]
}
// true = baru didapat. quiet: spanduknya digabung ke spanduk misi / pesanan
export function earnExtra(id: string, quiet = false) {
  const g = useGame.getState()
  const s = EXTRAS.find((x) => x.id === id)
  if (!s || g.extras.includes(id)) return false
  useGame.setState({ extras: [...g.extras, id] })
  if (!quiet) showBanner(s.name, 'stiker tambahan ' + (g.extras.length + 1) + '/' + EXTRAS.length, s.glyph, 'stiker baru!')
  return true
}

export function earn(id: string) {
  const g = useGame.getState()
  if (g.stickers.includes(id)) return
  const s = STICKERS.find((x) => x.id === id)
  if (!s) return
  useGame.setState({ stickers: [...g.stickers, id] })
  const n = useGame.getState().stickers.length
  showBanner(s.name, `Buku Stiker ${n}/${STICKERS.length}`, s.glyph, 'stiker baru!')
  setTimeout(() => snd.sparkle(), 200)
  // efek hati di pemain kalau sedang di dunia 3D (posisi diisi Stage; aman kalau belum ada)
  const pos = (window as unknown as { __navPos?: { x: number; z: number } }).__navPos
  if (pos) burst(pos.x, 1, pos.z)
}
