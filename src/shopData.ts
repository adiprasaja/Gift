import type { Look } from './content'

// Data toko cozy v2 (PLAN 1a-1e, Fase 3-4). MURNI: tanpa three.js / React / zustand, supaya lapak.ts, shop.ts,
// adegan 3D, panel, dan bot tes membaca angka & teks yang sama. Toko baru (Roti) = data baru di sini + satu
// komponen "siapkan"; mesinnya (shop.ts) tidak berubah.
//
// TODO(Galih): semua kalimat di file ini DRAF. Silakan disunting; struktur & jumlahnya tidak perlu diubah.

export type ShopId = 'bunga'
export type PrepKind = 'rangkai' | 'oven' | 'tuang'
export type SeedKind = 'mawar' | 'tulip' | 'melati' | 'matahari' | 'lavender'
export type MenuId = SeedKind | 'campur' | 'meja' | 'kering'

// ---------------------------------------------------------------------------------------------- level 1-10
/** pelanggan dilayani untuk mencapai level 1..10 (dari pelanggan, BUKAN dari uang; tidak pernah turun) */
export const LEVELS = [0, 15, 40, 80, 140, 220, 320, 450, 600, 800]
export const levelOf = (served: number) => Math.max(1, LEVELS.filter((n) => served >= n).length)
/** apa yang terbuka di tiap level (teks kecil di buku toko & pop naik level) */
export const UNLOCKS: Record<number, string> = {
  1: 'mawar, tulip, melati & bunga matahari',
  2: 'lavender (bibit & ember)',
  3: 'kebun jadi 9 petak · etalase 7 slot',
  4: 'menu baru: buket campur',
  5: 'kertas lilac & pita hijau',
  6: 'menu baru: karangan meja',
  7: 'etalase 8 slot',
  8: 'menu baru: bunga kering',
  9: 'dekor: papan nama emas boleh dipesan',
  10: 'pajangan "Piala Toko Kesayangan Desa"',
}
export const shelfMax = (level: number) => (level >= 7 ? 8 : level >= 3 ? 7 : 6)
export const SHELF_CAP = 8 // batas simpanan (validasi)

// ---------------------------------------------------------------------------------------------- menu
export interface MenuItem {
  id: MenuId
  name: string
  level: number
  colors: string[] // warna kepala bunga (3D & ikon)
  match: [string, string] // kertas & pita "pas" menurut Bu Melati (bintang = tip)
  seed: boolean // bisa memakai tangkai kebun (buket ★ segar)
}
export const MENU: MenuItem[] = [
  { id: 'mawar', name: 'Mawar', level: 1, colors: ['#e63950', '#c92a44'], match: ['krem', 'emas'], seed: true },
  { id: 'tulip', name: 'Tulip', level: 1, colors: ['#ff8fb1', '#f06d97'], match: ['biru', 'putih'], seed: true },
  { id: 'melati', name: 'Melati', level: 1, colors: ['#ffffff', '#fff3d6'], match: ['kraft', 'putih'], seed: true },
  { id: 'matahari', name: 'Bunga Matahari', level: 1, colors: ['#ffc93c', '#f2b42a'], match: ['biru', 'merah'], seed: true },
  { id: 'lavender', name: 'Lavender', level: 2, colors: ['#a78bfa', '#8f74e6'], match: ['krem', 'ungu'], seed: true },
  { id: 'campur', name: 'Buket Campur', level: 4, colors: ['#e63950', '#ffc93c', '#ff8fb1', '#ffffff'], match: ['pink', 'emas'], seed: false },
  { id: 'meja', name: 'Karangan Meja', level: 6, colors: ['#ffffff', '#a78bfa', '#ff8fb1'], match: ['kraft', 'hijau'], seed: false },
  { id: 'kering', name: 'Bunga Kering', level: 8, colors: ['#d9a877', '#c98a5a', '#ead9b5'], match: ['lilac', 'putih'], seed: false },
]
export const MENU_IDS = MENU.map((m) => m.id)
export const menuOf = (id: MenuId) => MENU.find((m) => m.id === id)!
export const isMenu = (id: unknown): id is MenuId => typeof id === 'string' && MENU_IDS.includes(id as MenuId)

export const PAPERS = [
  { id: 'krem', name: 'Krem', color: '#f6e7c8', level: 1 },
  { id: 'pink', name: 'Pink', color: '#ffc4d6', level: 1 },
  { id: 'biru', name: 'Biru Muda', color: '#cfe6ff', level: 1 },
  { id: 'kraft', name: 'Kraft', color: '#d9a877', level: 1 },
  { id: 'lilac', name: 'Lilac', color: '#e2d3f5', level: 5 },
]
export const RIBBONS = [
  { id: 'merah', name: 'Merah', color: '#e05a4f', level: 1 },
  { id: 'emas', name: 'Emas', color: '#e9b949', level: 1 },
  { id: 'ungu', name: 'Ungu', color: '#8f7fc9', level: 1 },
  { id: 'putih', name: 'Putih', color: '#fffaf2', level: 1 },
  { id: 'hijau', name: 'Hijau', color: '#5fa36f', level: 5 },
]
export const paperOf = (id: string) => PAPERS.find((p) => p.id === id) ?? PAPERS[0]
export const ribbonOf = (id: string) => RIBBONS.find((p) => p.id === id) ?? RIBBONS[0]

// ---------------------------------------------------------------------------------------------- pelanggan
export type RegId = 'rara' | 'bima' | 'bintang' | 'kakek'
export interface RegDef {
  name: string
  fav: MenuId
  look: string // id look (TOKO_LOOKS atau LOOKS cerita)
  hello: string
  /** kalimat kartu langganan di cap 3 / 6 / 10 (sekali, lalu bisa dibaca lagi di buku toko) */
  cap: [string, string, string]
}
export const CAP_AT = [3, 6, 10] as const
export const CAP_MAX = 10
export const REGULARS: Record<RegId, RegDef> = {
  rara: {
    name: 'Dek Rara',
    fav: 'tulip',
    look: 'rara',
    hello: 'Kak, ada tulip? Buat Ibu di rumah.',
    cap: [
      'Ibu suka banget tulipnya! Ini bibit lavender dari kebun Ibu, buat Kakak.',
      'Kak, aku mau jadi tukang bunga juga kalau besar. Boleh, kan?',
      'Tulip dari Kakak sudah sepuluh! Ibu bikin bingkai buat kertas pitanya. Makasih ya, Kak.',
    ],
  },
  bima: {
    name: 'Mas Bima',
    fav: 'mawar',
    look: 'bima',
    hello: 'Mawar satu buket, ya. Jangan bilang siapa-siapa.',
    cap: [
      'Buketnya diterima! Eh, maksudku... makasih. Ini, bibit buat tokomu.',
      'Kalau nanti aku nikah, buketnya pesan di sini. Janji.',
      'Dia bilang iya. Mawar kesepuluh ini buat merayakan. Kamu orang pertama yang kukasih tahu.',
    ],
  },
  bintang: {
    name: 'Dek Bintang',
    fav: 'matahari',
    look: 'bintang',
    hello: 'Bunga matahari! Biar layanganku ada temennya.',
    cap: [
      'Bunga matahari di kamarku menghadap jendela terus. Lucu! Ini buat Kakak.',
      'Kak, layangan sama bunga matahari sama-sama suka langit, ya.',
      'Aku gambar toko Kakak di buku sekolah. Bu Guru kasih bintang lima!',
    ],
  },
  kakek: {
    name: 'Kakek Laut',
    fav: 'melati',
    look: 'laut',
    hello: 'Melati, Nak. Nenek dulu suka melati.',
    cap: [
      'Wanginya persis seperti dulu. Terima kasih, Nak. Bawa bibit ini.',
      'Kakek taruh melatinya di perahu. Biar laut juga kebagian wangi.',
      'Sepuluh kali kamu rangkaikan melati untuk Nenek. Rasanya dia ikut tersenyum, Nak.',
    ],
  },
}
export const REG_IDS = Object.keys(REGULARS) as RegId[]
/** hadiah kartu langganan: cap 3 = 2 bibit lavender, cap 6 = 20 ✿, cap 10 = 30 ✿ (sekali per pelanggan) */
export const CAP_GIFT = { 3: 'bibit', 6: 20, 10: 30 } as const

// 12 look tetap untuk pelanggan lewat (+ Rara & Bima). Warna TETAP, tidak pernah diacak: cache skin tokoh dikunci
// memakai warna (GRILL K2), jadi warna acak = skin baru selamanya. 12 look ini dibangun saat layar fade masuk toko,
// di-pin selama di toko, lalu dilepas saat keluar.
const L = (o: Look): Look => o
export const TOKO_LOOKS: Record<string, Look> = {
  rara: L({ skin: '#e6b48e', hair: '#2e1f19', hairStyle: 'long', top: '#f4a6b8', bottom: '#f4a6b8', shoes: '#c2585a', dress: true, acc: ['ribbon'], accent: '#ffd166', rig: { height: 1.08, build: 'kid', eyes: 1.12, blush: 0.8, lashes: true } }),
  bima: L({ skin: '#d6a27a', hair: '#1f1712', hairStyle: 'short', top: '#7fa3c9', bottom: '#3f4a5c', shoes: '#efe9df', acc: ['bag'], accent: '#c48d62', rig: { height: 1.44, build: 'boy', eyes: 0.9, blush: 0.35 } }),
  w1: L({ skin: '#e3b08c', hair: '#3d2b24', hairStyle: 'bun', top: '#d98b6a', bottom: '#7d5a7a', shoes: '#4a3a33', dress: true, acc: ['apron'], accent: '#f3e7cf' }),
  w2: L({ skin: '#d9a47c', hair: '#221814', hairStyle: 'short', top: '#7fae6e', bottom: '#4b5d7a', shoes: '#d9574f', acc: ['scarf'], accent: '#f2c14e', rig: { height: 1.12, build: 'kid', eyes: 1.05, blush: 0.7, shorts: true } }),
  w3: L({ skin: '#eabf9c', hair: '#5a3a28', hairStyle: 'hijab', top: '#9ec3b0', bottom: '#5f7d8f', shoes: '#6b4a3a', dress: true, accent: '#cfe6dc', rig: { height: 1.36, build: 'girl', eyes: 0.95, blush: 0.5, lashes: true } }),
  w4: L({ skin: '#cf9b74', hair: '#2a1d17', hairStyle: 'cap', top: '#e9b949', bottom: '#5a5f73', shoes: '#3a3a44', acc: ['bag'], accent: '#7a5a3a', rig: { height: 1.42, build: 'boy', eyes: 0.85, blush: 0.25 } }),
  w5: L({ skin: '#f0c7a2', hair: '#b7b0a6', hairStyle: 'bun', top: '#c7a3d6', bottom: '#8a74b8', shoes: '#6b4a3a', dress: true, acc: ['glasses', 'cardigan'], accent: '#f6efe0', rig: { height: 1.3, build: 'elder', eyes: 0.8, blush: 0.4, lashes: true } }),
  w6: L({ skin: '#e2b08a', hair: '#4a3324', hairStyle: 'long', top: '#f2d16b', bottom: '#6f93b8', shoes: '#efe9df', dress: true, acc: ['necklace'], accent: '#ff8fab', rig: { height: 1.36, build: 'girl', eyes: 1.0, blush: 0.55, smiley: true } }),
  w7: L({ skin: '#dcae86', hair: '#2e2a28', hairStyle: 'short', top: '#c8664f', bottom: '#6b5a48', shoes: '#4a3a30', acc: ['glasses'], accent: '#f3eee4', rig: { height: 1.46, build: 'stout', eyes: 0.85, brow: 'bushy', blush: 0.45, smiley: true } }),
  w8: L({ skin: '#e9bd98', hair: '#6b4a2e', hairStyle: 'long', top: '#8fc3e0', bottom: '#fbf5ea', shoes: '#e9876b', dress: true, acc: ['ribbon'], accent: '#e05a4f', rig: { height: 1.06, build: 'kid', eyes: 1.12, blush: 0.85, lashes: true } }),
  w9: L({ skin: '#d4a07a', hair: '#e8e2d8', hairStyle: 'cap', top: '#7c9a72', bottom: '#4c5a6b', shoes: '#3a2f2c', acc: ['scarf'], accent: '#c48d62', rig: { height: 1.32, build: 'elder', eyes: 0.72, brow: 'bushy', blush: 0.3, beard: 'mustache' } }),
  w10: L({ skin: '#e6b48e', hair: '#3a261c', hairStyle: 'hijab', top: '#f0b7a4', bottom: '#b07a8f', shoes: '#5a4232', dress: true, acc: ['bag'], accent: '#ffe9a8', rig: { height: 1.34, build: 'girl', eyes: 0.95, blush: 0.55, smiley: true } }),
  w11: L({ skin: '#e3ae88', hair: '#1f1814', hairStyle: 'short', top: '#f2f0e6', bottom: '#5f7d5b', shoes: '#c48d62', acc: ['collar'], accent: '#8ecae6', rig: { height: 1.4, build: 'boy', eyes: 0.95, blush: 0.3, smiley: true } }),
  w12: L({ skin: '#f0c7a2', hair: '#8a4a32', hairStyle: 'bun', top: '#ffd6a5', bottom: '#d98b6a', shoes: '#6b4a3a', dress: true, acc: ['apron'], accent: '#fff1d6', rig: { height: 1.38, build: 'stout', eyes: 0.9, blush: 0.6, smiley: true } }),
}
export const WALKER_IDS = Array.from({ length: 12 }, (_, i) => `w${i + 1}`)
export const MAX_WAITING = 3 // maks pelanggan menunggu (berdiri + bangku). Selama 3 menunggu, tidak ada yang masuk.
export const ARRIVE = [8, 15] as const // detik antar-kedatangan (diundi), dihitung lagi tiap ada tempat
export const FIRST_ARRIVE = 1.6 // pelanggan pertama sesi: hampir langsung (orang baru melayani ≤20 dtk)
export const REG_SHARE = 0.4 // 35-45% kedatangan = pelanggan tetap

// ±40 kalimat pelanggan lewat. `{x}` = nama barang yang diminta (huruf kecil).
export const WANT_LINES = [
  'Ada {x}? Buat meja makan di rumah.',
  'Permisi, aku cari {x}. Ada, Kak?',
  'Satu {x}, ya. Buat ibu mertua, harus cantik.',
  '{x} dong, Kak. Teman kosku lagi ulang tahun.',
  'Kemarin lewat, wanginya kecium sampai jalan. Aku mau {x}.',
  'Boleh {x}? Biar kamarku nggak sepi.',
  'Aku pesan {x}, buat kejutan kecil.',
  'Katanya {x} di sini paling segar se-desa.',
  'Mau {x}, buat dibawa ke rumah nenek.',
  '{x}, Kak. Pelan-pelan saja bikinnya.',
  'Aku lihat {x} di etalase kemarin. Masih ada?',
  'Halo! Satu {x} buat Bu Guru, ya.',
  'Hari ini aku pengin {x}. Nggak tahu kenapa, pengin saja.',
  'Ada {x}? Mau kutaruh di dekat jendela.',
]
export const ANY_LINES = [
  'Buket apa saja, yang cantik menurut Kakak.',
  'Bebas, Kak. Aku percaya selera Kakak.',
  'Mau buket buat di meja, apa saja boleh.',
  'Yang warnanya ceria, ya. Lagi butuh semangat.',
  'Apa saja yang ada. Aku cuma mau mampir bawa bunga pulang.',
  'Kejutkan aku, Kak. Hehe.',
  'Satu buket untuk diriku sendiri. Boleh, kan?',
  'Buat hadiah teman, terserah Kakak saja.',
  'Pilihkan satu, ya. Aku suka semua bunga.',
  'Apa saja, asal dirangkai Kakak.',
]
export const WAIT_LINES = [
  'Aku tunggu ya, nggak buru-buru.',
  'Santai saja, Kak. Aku duduk dulu, ya.',
  'Nggak apa-apa, aku tunggu sambil lihat-lihat.',
  'Aku duduk di bangku, ya. Wangi di sini enak.',
  'Pelan-pelan saja, Kak. Aku nggak ke mana-mana.',
  'Aku istirahat dulu di bangku. Toko ini adem.',
]
export const THANKS_LINES = [
  'Makasih, Kak! Cantik banget.',
  'Wah, persis yang aku mau!',
  'Rapi sekali rangkaiannya. Makasih ya!',
  'Aku pasti balik lagi.',
  'Wanginya! Makasih, Kak.',
  'Nanti kufoto, terus kupamerin. Hehe.',
  'Makasih ya, semoga harimu manis.',
  'Ibu pasti senang. Makasih!',
  'Kak, kamu jago banget.',
  'Bunga dari sini selalu bikin senyum.',
]
export const BYE_LINES = ['Sampai nanti, Kak!', 'Istirahat yang enak, ya!', 'Besok aku mampir lagi.']

// ---------------------------------------------------------------------------------------------- dekor toko (Fase 4)
export interface ShopDecorOpt {
  id: string
  name: string
  price: number // 0 = bawaan
  sw: string[] // warna contoh
  level?: number // baru bisa dipasang mulai level toko ini
}
export interface ShopDecorSlot {
  id: string
  name: string
  where: string
  def: string
  opts: ShopDecorOpt[]
}
/** 6 slot Toko Bunga, 3 pilihan berbayar (80-400 ✿) + bawaan. Beli = langsung terpasang; tidak ada yang hilang. */
export const SHOP_DECOR: Record<ShopId, ShopDecorSlot[]> = {
  bunga: [
    {
      id: 'papan', name: 'Papan nama', where: 'dinding belakang, di atas meja kasir', def: 'kayu',
      opts: [
        { id: 'kayu', name: 'Papan kayu', price: 0, sw: ['#b07a4f', '#fff1d6'] },
        { id: 'pita', name: 'Papan pita pink', price: 120, sw: ['#ffb3c7', '#fff1f5'] },
        { id: 'bunga', name: 'Papan berbingkai bunga', price: 220, sw: ['#fff1d6', '#ff8fab', '#7ccf6c'] },
        { id: 'emas', name: 'Papan nama emas', price: 400, sw: ['#e9b949', '#fff6dc'], level: 9 },
      ],
    },
    {
      id: 'atap', name: 'Tirai & kanopi', where: 'jendela dan kanopi dalam', def: 'krem',
      opts: [
        { id: 'krem', name: 'Tirai krem', price: 0, sw: ['#f6ecd8'] },
        { id: 'garis', name: 'Kanopi garis pink', price: 100, sw: ['#f6b3c4', '#fffaf2'] },
        { id: 'mint', name: 'Kanopi garis mint', price: 100, sw: ['#a8dcc4', '#fffaf2'] },
        { id: 'renda', name: 'Tirai renda lavender', price: 180, sw: ['#e2d3f5', '#fffaf2'] },
      ],
    },
    {
      id: 'lampu', name: 'Lampu', where: 'langit-langit', def: 'bohlam',
      opts: [
        { id: 'bohlam', name: 'Bohlam gantung', price: 0, sw: ['#fff1c9'] },
        { id: 'lentera', name: 'Lentera kertas', price: 140, sw: ['#ff9a6a', '#ffe9a8'] },
        { id: 'untai', name: 'Lampu untai bintang', price: 200, sw: ['#ffe9a8', '#ffd166'] },
        { id: 'kristal', name: 'Lampu kaca bunga', price: 320, sw: ['#cfe6ff', '#ffc4d6'] },
      ],
    },
    {
      id: 'vas', name: 'Pot & vas', where: 'meja kasir dan pojok depan', def: 'tanah',
      opts: [
        { id: 'tanah', name: 'Pot tanah liat', price: 0, sw: ['#d9785a'] },
        { id: 'keramik', name: 'Vas keramik biru', price: 80, sw: ['#6f93b8', '#fffaf2'] },
        { id: 'kaca', name: 'Vas kaca & tulip', price: 150, sw: ['#cfe6ff', '#ff8fb1'] },
        { id: 'rotan', name: 'Keranjang rotan besar', price: 240, sw: ['#c99a5b', '#7ccf6c'] },
      ],
    },
    {
      id: 'lantai', name: 'Lantai', where: 'seluruh lantai toko', def: 'papan',
      opts: [
        { id: 'papan', name: 'Papan kayu', price: 0, sw: ['#c99363'] },
        { id: 'teraso', name: 'Ubin teraso', price: 160, sw: ['#efe6da', '#d9785a'] },
        { id: 'catur', name: 'Ubin catur krem', price: 200, sw: ['#f6ecd8', '#c48d62'] },
        { id: 'karpet', name: 'Karpet bunga bulat', price: 260, sw: ['#ffb3c7', '#7ccf6c'] },
      ],
    },
    {
      id: 'pajangan', name: 'Pajangan', where: 'dinding kiri', def: 'kosong',
      opts: [
        { id: 'kosong', name: 'kosong', price: 0, sw: [] },
        { id: 'pigura', name: 'Pigura bunga kering', price: 90, sw: ['#c48d62', '#d9a877'] },
        { id: 'rak', name: 'Rak pot gantung', price: 180, sw: ['#e9876b', '#7ccf6c'] },
        { id: 'jam', name: 'Jam dinding kayu', price: 260, sw: ['#b07a4f', '#fff1d6'] },
        { id: 'piala', name: 'Piala Toko Kesayangan Desa', price: 0, sw: ['#e9b949'], level: 10 },
      ],
    },
  ],
}
export const decorSlotOf = (shop: ShopId, id: string) => SHOP_DECOR[shop].find((s) => s.id === id)
export const decorPick = (decor: Record<string, string>, s: ShopDecorSlot) => {
  const v = decor[s.id]
  return v && s.opts.some((o) => o.id === v) ? v : s.def
}

// ---------------------------------------------------------------------------------------------- definisi toko
export interface ShopDef {
  id: ShopId
  name: string
  prepKind: PrepKind
  menu: MenuItem[]
  regulars: Record<string, RegDef>
  props: { counter: string; prep: string; display: string } // label untuk UI & adegan
  levels: number[]
}
export const SHOPS: Record<ShopId, ShopDef> = {
  bunga: { id: 'bunga', name: 'Toko Bunga', prepKind: 'rangkai', menu: MENU, regulars: REGULARS, props: { counter: 'meja kasir', prep: 'meja rangkai', display: 'etalase' }, levels: LEVELS },
}
