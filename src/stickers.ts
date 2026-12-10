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
