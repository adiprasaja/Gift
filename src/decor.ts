import { spend } from './econ'
import { earnExtra } from './stickers'
import { useGame } from './store'

// C5 — Hias Rumah & Taman (cozy): titik hias TETAP, bukan perabot bebas. Tiap titik punya 3-4 pilihan,
// dibeli sekali dengan kelopak ✿ (harga v1 ×10, nilainya sama) lalu bebas ganti kapan saja (tidak ada barang yang hilang).
// Area sofa, layar, meja surat/kue, jalur ke pintu, dan posisi finale (pasangan & kucing di depan layar)
// SELALU kosong: semua titik di bawah sengaja ditaruh di dinding samping/pojok ruangan & rumput teras.
// Semua barang hias satu adegan digabung jadi SATU mesh (world/Decor.tsx) → maks +2 call/adegan (+1 bayangan),
// ditambah 1 call bingkai foto favorit di rumah.

export type DecorScene = 'room' | 'yard'
export interface DecorOpt {
  id: string
  name: string
  price: number // 0 = bawaan
  sw: string[] // warna contoh di UI
  gift?: string // Fase 4: tidak dijual — didapat dari kegiatan (teks petunjuk)
}
export interface DecorSlot {
  id: string
  scene: DecorScene
  name: string
  where: string
  def: string // pilihan bawaan ('kosong' atau barang asli rumah)
  opts: DecorOpt[]
}

const NONE: DecorOpt = { id: 'kosong', name: 'kosong', price: 0, sw: [] }
export const SLOTS: DecorSlot[] = [
  // ---- dalam rumah (8)
  {
    id: 'karpet', scene: 'room', name: 'Karpet nonton', where: 'lantai depan layar', def: 'merah',
    opts: [
      { id: 'merah', name: 'Merah bioskop', price: 0, sw: ['#8e4450', '#dcb878'] },
      { id: 'sage', name: 'Hijau sage', price: 80, sw: ['#6f8f6a', '#f1e3c2'] },
      { id: 'langit', name: 'Biru langit', price: 80, sw: ['#5f7fb3', '#f6e7b0'] },
      { id: 'lavender', name: 'Lavender', price: 100, sw: ['#8a74b8', '#ffe1ec'] },
    ],
  },
  {
    id: 'kasur', scene: 'room', name: 'Kasur kucing', where: 'samping sofa', def: 'donat',
    opts: [
      { id: 'donat', name: 'Donat pink', price: 0, sw: ['#ffb3c7'] },
      { id: 'rotan', name: 'Keranjang rotan', price: 100, sw: ['#c99a5b', '#fff1d6'] },
      { id: 'awan', name: 'Bantal awan', price: 120, sw: ['#e8f1ff', '#bfd7ff'] },
      { id: 'tenda', name: 'Tenda kucing', price: 180, sw: ['#ffd166', '#ff8fab'] },
    ],
  },
  {
    id: 'menara', scene: 'room', name: 'Menara kucing', where: 'pojok kiri, dekat rak buku', def: 'kosong',
    opts: [NONE, { id: 'kayu', name: 'Menara kayu', price: 200, sw: ['#b07a4f', '#f2d7b0'] }, { id: 'pastel', name: 'Menara pastel', price: 250, sw: ['#ffc8dd', '#bde0fe'] }],
  },
  {
    id: 'bantal', scene: 'room', name: 'Bantal duduk', where: 'kiri & kanan meja tamu', def: 'cerah',
    opts: [
      { id: 'cerah', name: 'Kuning & biru', price: 0, sw: ['#ffd166', '#bfe6ff'] },
      { id: 'permen', name: 'Pink & mint', price: 50, sw: ['#ffafcc', '#b8f2c9'] },
      { id: 'senja', name: 'Jingga & ungu', price: 50, sw: ['#ffb38a', '#cdb4db'] },
    ],
  },
  {
    id: 'untaian', scene: 'room', name: 'Hiasan dinding', where: 'di atas foto-foto dinding kiri', def: 'kosong',
    opts: [NONE, { id: 'daun', name: 'Untaian daun', price: 80, sw: ['#7ccf6c', '#5fb35a'] }, { id: 'bintang', name: 'Bintang kertas', price: 100, sw: ['#ffd166', '#ffe9a8'] }, { id: 'hati', name: 'Untaian hati', price: 120, sw: ['#ff8fab', '#ffc2d4'] }],
  },
  {
    id: 'tanaman', scene: 'room', name: 'Tanaman pojok', where: 'pojok kanan belakang', def: 'kosong',
    opts: [NONE, { id: 'matahari', name: 'Bunga matahari', price: 80, sw: ['#ffcf3f', '#6fae49'] }, { id: 'lemon', name: 'Pohon lemon mini', price: 120, sw: ['#ffe066', '#5fb35a'] }, { id: 'kaktus', name: 'Kaktus berbunga', price: 60, sw: ['#7cb37a', '#ff8fab'] }],
  },
  {
    id: 'mainan', scene: 'room', name: 'Mainan kucing', where: 'belakang sofa, dekat kasur', def: 'kosong',
    opts: [NONE, { id: 'benang', name: 'Bola benang', price: 50, sw: ['#ff8fab'] }, { id: 'tikus', name: 'Tikus mainan', price: 60, sw: ['#c9c2d6'] }, { id: 'terowongan', name: 'Terowongan', price: 120, sw: ['#8ecae6'] }, { id: 'kardus', name: 'Kardus', price: 150, sw: ['#c9995f'] }],
  },
  {
    id: 'rak', scene: 'room', name: 'Rak dinding', where: 'dinding kanan, antara jendela & pintu', def: 'kosong',
    opts: [NONE, { id: 'buku', name: 'Rak buku kecil', price: 80, sw: ['#c48d62', '#8ecae6'] }, { id: 'pot', name: 'Rak pot gantung', price: 100, sw: ['#e9876b', '#7ccf6c'] }, { id: 'kerang', name: 'Rak kerang pantai', price: 100, sw: ['#fff1d6', '#ffb3c7'] }],
  },
  // ---- taman depan rumah (6)
  {
    id: 'kursi', scene: 'yard', name: 'Kursi teras', where: 'rumput kiri teras', def: 'kosong',
    opts: [NONE, { id: 'bangku', name: 'Bangku kayu', price: 120, sw: ['#b07a4f'] }, { id: 'goyang', name: 'Kursi goyang', price: 150, sw: ['#c48d62', '#ffd6a5'] }, { id: 'ayunan', name: 'Kursi rotan bulat', price: 180, sw: ['#d9b07a', '#ff8fab'] }],
  },
  {
    id: 'potKiri', scene: 'yard', name: 'Pot bunga kiri', where: 'samping kiri tangga', def: 'kosong',
    opts: [NONE, { id: 'mawar', name: 'Mawar', price: 50, sw: ['#ff6b8a'] }, { id: 'lavender', name: 'Lavender', price: 50, sw: ['#b89be8'] }, { id: 'aster', name: 'Aster kuning', price: 50, sw: ['#ffd166'] }],
  },
  {
    id: 'potKanan', scene: 'yard', name: 'Pot bunga kanan', where: 'samping kanan tangga', def: 'kosong',
    opts: [NONE, { id: 'mawar', name: 'Mawar', price: 50, sw: ['#ff6b8a'] }, { id: 'lavender', name: 'Lavender', price: 50, sw: ['#b89be8'] }, { id: 'aster', name: 'Aster kuning', price: 50, sw: ['#ffd166'] }],
  },
  {
    id: 'jemur', scene: 'yard', name: 'Bantal jemur kucing', where: 'rumput kanan teras', def: 'kosong',
    opts: [NONE, { id: 'kotak', name: 'Bantal kotak-kotak', price: 100, sw: ['#ffb3c7', '#fff1f5'] }, { id: 'daun', name: 'Bantal daun', price: 120, sw: ['#9ed27c'] }, { id: 'jeruk', name: 'Bantal jeruk', price: 120, sw: ['#ffb347'] }],
  },
  {
    id: 'lentera', scene: 'yard', name: 'Hiasan jalan', where: 'tepi jalan teras', def: 'kosong',
    opts: [NONE, { id: 'jamur', name: 'Jamur batu', price: 60, sw: ['#e85d5d', '#fff1d6'] }, { id: 'batu', name: 'Batu pijak', price: 60, sw: ['#c9c2b8'] }, { id: 'kincir', name: 'Kincir kecil', price: 100, sw: ['#8ecae6', '#ffd166'] }, { id: 'festival', name: 'Lentera festival', price: 0, gift: 'hadiah Festival Lentera', sw: ['#ff9a6a', '#8a5a3b'] }],
  },
  {
    id: 'pintu', scene: 'yard', name: 'Hiasan pintu', where: 'pintu depan rumah', def: 'kosong',
    opts: [NONE, { id: 'karangan', name: 'Karangan daun', price: 80, sw: ['#5fb35a', '#ff6b8a'] }, { id: 'papan', name: 'Papan "Selamat Datang"', price: 80, sw: ['#c48d62'] }, { id: 'lonceng', name: 'Lonceng angin', price: 100, sw: ['#e9b949'] }],
  },
]
export const slotOf = (id: string) => SLOTS.find((s) => s.id === id)!
export const pickOf = (decor: Record<string, string>, s: DecorSlot) => {
  const v = decor[s.id]
  return v && s.opts.some((o) => o.id === v) ? v : s.def
}
const key = (s: string, o: string) => `${s}:${o}`
export const owns = (owned: string[], s: DecorSlot, o: DecorOpt) => (o.price === 0 && !o.gift) || owned.includes(key(s.id, o.id))
export const decorated = (decor: Record<string, string>) => SLOTS.filter((s) => pickOf(decor, s) !== s.def).length

// barang yang dipakai kucing (Cats.tsx): Choco tidur di puncak menara, Cotton di kasur; di desa Cotton
// suka berjemur di bantal jemur teras kalau pemain sedang santai di dekat rumah.
export const TOWER = { x: -4.05, z: -1.75, top: 1.16 }
export const BED = { x: -1.75, z: 1.35 }
export const SUNBED = { x: 2.55, z: -2.85 }
export const hasDecor = (slot: string) => pickOf(useGame.getState().decor, slotOf(slot)) !== slotOf(slot).def

/** beli (sekali) lalu pasang. 'kurang' = kelopak tidak cukup */
export function setDecor(slot: string, opt: string): 'ok' | 'kurang' | 'hadiah' {
  const g = useGame.getState()
  const s = slotOf(slot)
  const o = s.opts.find((x) => x.id === opt)
  if (!o) return 'ok'
  if (!owns(g.owned, s, o)) {
    if (o.gift) return 'hadiah'
    if (!spend(o.price)) return 'kurang'
    useGame.setState({ owned: [...g.owned, key(s.id, o.id)] })
  }
  useGame.setState((st) => ({ decor: { ...st.decor, [slot]: opt } }))
  if (decorated(useGame.getState().decor) >= 5) earnExtra('rumahku')
  return 'ok'
}
