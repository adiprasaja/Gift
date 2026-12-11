// Data resep Pak Roti (dipindah dari apps/Bakery.tsx supaya bisa dipakai pembuat pesanan & panel Koleksi).

export type IngId = 'tepung' | 'telur' | 'gula' | 'susu' | 'mentega' | 'cokelat' | 'madu' | 'garam' | 'cabai' | 'kopi'
export type TopKind = 'stroberi' | 'krim' | 'cokelat' | 'taburan' | 'lilin' | 'hati' | 'blueberry'
export const TOPS: Record<TopKind, { name: string; shape: string; color: string }> = {
  stroberi: { name: 'Stroberi', shape: 'berry', color: '#e0324b' },
  krim: { name: 'Krim', shape: 'swirl', color: '#fffaf2' },
  cokelat: { name: 'Cokelat', shape: 'chip', color: '#7a4a33' },
  blueberry: { name: 'Blueberry', shape: 'blue', color: '#4d5fb3' },
  hati: { name: 'Hati', shape: 'heart', color: '#ff6b8a' },
  taburan: { name: 'Taburan', shape: 'sprinkle', color: '#ffd166' },
  lilin: { name: 'Lilin', shape: 'candle', color: '#8ecae6' },
}

export type Base = 'cake' | 'pancake' | 'cookie'
export type Station = 'bahan' | 'kocok' | 'oven' | 'susun' | 'wajan' | 'cetak' | 'hias'
export interface Frost {
  id: string
  name: string
  color: string
}
export interface Recipe {
  id: string
  name: string
  blurb: string
  base: Base
  ing: Partial<Record<IngId, number>>
  steps: Station[]
  frosts: Frost[]
  tops: TopKind[]
  order: { who: string; text: string; frost?: string; need: Partial<Record<TopKind, number>> }
}
export const RECIPES: Recipe[] = [
  {
    id: 'bolu',
    name: 'Bolu Ulang Tahun',
    blurb: 'bolu lembut dua tingkat',
    base: 'cake',
    ing: { tepung: 2, telur: 2, gula: 1, susu: 1 },
    steps: ['bahan', 'kocok', 'oven', 'susun', 'hias'],
    frosts: [
      { id: 'vanila', name: 'Vanila', color: '#fff6e8' },
      { id: 'stroberi', name: 'Stroberi', color: '#ffb3c7' },
      { id: 'cokelat', name: 'Ganache', color: '#7a4a33' },
      { id: 'matcha', name: 'Matcha', color: '#b5d99c' },
    ],
    tops: ['stroberi', 'krim', 'blueberry', 'hati', 'cokelat', 'taburan', 'lilin'],
    order: { who: 'pesanan rahasia', text: 'hias secantik mungkin. jangan lupa lilinnya!', need: { lilin: 1 } },
  },
  {
    id: 'pancake',
    name: 'Pancake Madu',
    blurb: 'tumpukan pancake empuk',
    base: 'pancake',
    ing: { tepung: 1, telur: 1, susu: 2, mentega: 1 },
    steps: ['bahan', 'kocok', 'wajan', 'hias'],
    frosts: [
      { id: 'madu', name: 'Madu', color: '#f2b84b' },
      { id: 'cokelat', name: 'Saus Cokelat', color: '#7a4a33' },
      { id: 'krim', name: 'Krim', color: '#fff6e8' },
    ],
    tops: ['stroberi', 'blueberry', 'krim', 'cokelat', 'taburan', 'hati'],
    order: { who: 'Dek Rara', text: 'pancake siram madu, pakai 3 stroberi', frost: 'madu', need: { stroberi: 3 } },
  },
  {
    id: 'cookies',
    name: 'Cookies Cokelat',
    blurb: 'cookies renyah aneka bentuk',
    base: 'cookie',
    ing: { tepung: 2, mentega: 1, gula: 1, cokelat: 2 },
    steps: ['bahan', 'kocok', 'cetak', 'oven', 'hias'],
    frosts: [
      { id: 'polos', name: 'Polos', color: '#e0ae72' },
      { id: 'pink', name: 'Icing Pink', color: '#ffb3c7' },
      { id: 'biru', name: 'Icing Biru', color: '#a9d8ff' },
      { id: 'putih', name: 'Icing Putih', color: '#fff6e8' },
    ],
    tops: ['hati', 'taburan', 'cokelat', 'blueberry', 'stroberi'],
    order: { who: 'Mas Bima', text: 'cookies icing pink, kasih hati', frost: 'pink', need: { hati: 2 } },
  },
]
export const recipeOf = (id: string) => RECIPES.find((r) => r.id === id)!

// bungkus & pita toko bunga
export const PAPERS = [
  { id: 'kraft', name: 'Kraft', color: '#d9b48a' },
  { id: 'pink', name: 'Pink', color: '#ffc4d4' },
  { id: 'putih', name: 'Putih', color: '#fbf7f0' },
  { id: 'biru', name: 'Biru', color: '#bfe1ff' },
]
export const RIBBONS = [
  { id: 'merah', name: 'Merah', color: '#e0324b' },
  { id: 'emas', name: 'Emas', color: '#f2b84b' },
  { id: 'ungu', name: 'Ungu', color: '#8b6fd6' },
]

// Koleksi: setiap resep × krim, dan setiap bunga × kertas, dihitung satu variasi
export const CAKE_KINDS = RECIPES.flatMap((r) => r.frosts.map((f) => ({ key: `${r.id}:${f.id}`, name: `${r.name} · ${f.name}` })))
