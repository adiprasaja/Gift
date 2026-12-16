import { create } from 'zustand'
import type { WearId } from './bond'
import type { CatId } from './catmenu'
import { setDecor } from './decor'
import { spend } from './econ'
import { LEMARI0, type LemariSave } from './migrate'
import { useGame } from './store'
import { useFinale } from './theater'

// Lemari Putri + barang kucing (cozy v2 Fase 5b, versi GRILL "tanpa rambut").
// MURNI (tanpa three.js / React DOM) supaya tools/tests/lemari.test.ts memakai fungsi yang sama dengan game.
//
// ATURAN:
//  - harga TETAP 80-800 ✿, tidak naik, tidak ada barang musiman yang hilang, tidak ada gacha.
//  - beli = langsung terpasang. Wishlist = SATU barang incaran, hanya bar kemajuan (tanpa hitungan hari).
//  - rambut Putri TIDAK bisa diganti (tidak ada barangnya sama sekali).
//  - gaun cerita TERKUNCI selama cerita belum tamat, di cutscene/finale, dan setelah "main ulang" (flag concluded
//    dihapus restart()). Perpindahan cerita ↔ lemari hanya terjadi bersamaan dengan pergantian fase (tirai
//    PhaseWipe menutup layar) atau di bawah kilau lemari — lihat world/outfit.ts.
//  - kucing: 1 aksesori per kucing (slot `wear` yang sama dengan hadiah bond → otomatis satu). Bond TIDAK dijual:
//    camilan salmon hanya membuat kucing senang (animasi), tanpa menambah kedekatan.

export type Slot = 'gaun' | 'kepala' | 'bawa' | 'celemek' | 'kucing'
export interface Item {
  id: string
  slot: Slot
  name: string
  price: number // 0 = bawaan (selalu dimiliki)
  sw: string[] // warna contoh di UI
  note?: string
}
// warna gaun: top = lengan/renda, bottom = rok, accent = pita pinggang & tiara
export const GOWNS: Record<string, { top: string; bottom: string; accent: string; picnic?: boolean }> = {
  cerita: { top: '#fbd3df', bottom: '#f598ad', accent: '#f0c75e' },
  langit: { top: '#dde9f7', bottom: '#9fc0e8', accent: '#f0c75e' },
  lavender: { top: '#ebe1f6', bottom: '#bba6e2', accent: '#f0c75e' },
  mint: { top: '#dcf1e6', bottom: '#99d0b4', accent: '#f0c75e' },
  // Gaun Piknik: siluet baru (selutut, satu renda), kemeja krem + rok koral, pita hijau daun
  piknik: { top: '#fff3e4', bottom: '#ec9a83', accent: '#8dbb74', picnic: true },
}
// aksesori kepala (menggantikan tiara): warna dipakai Chibi `item`
export const HEADS: Record<string, { acc: 'tiara' | 'headband' | 'clip' | 'flowercrown' | 'strawhat'; color?: string }> = {
  tiara: { acc: 'tiara' },
  bando: { acc: 'headband', color: '#e88aa8' },
  jepit: { acc: 'clip', color: '#f6c453' },
  mahkota: { acc: 'flowercrown', color: '#ff9cbc' },
  topi: { acc: 'strawhat', color: '#e86f7e' },
}
// celemek per toko: warna TETAP per toko, dipakai otomatis saat masuk toko itu
export const APRONS: Record<string, string> = { bunga: '#f7c6d4', roti: '#f2dcb8' }
// aksesori leher kucing (dijual): masuk slot `wear` kucing yang sama dengan hadiah bond
export const CAT_WEAR: WearId[] = ['lonceng', 'syal', 'dasi']
export const SALMON_PACK = 3 // camilan per bungkus

export const ITEMS: Item[] = [
  { id: 'gaun:cerita', slot: 'gaun', name: 'Gaun Ulang Tahun', price: 0, sw: ['#fbd3df', '#f598ad'], note: 'gaun cerita' },
  { id: 'gaun:langit', slot: 'gaun', name: 'Gaun Biru Langit', price: 250, sw: ['#dde9f7', '#9fc0e8'] },
  { id: 'gaun:lavender', slot: 'gaun', name: 'Gaun Lavender', price: 250, sw: ['#ebe1f6', '#bba6e2'] },
  { id: 'gaun:mint', slot: 'gaun', name: 'Gaun Mint', price: 250, sw: ['#dcf1e6', '#99d0b4'] },
  { id: 'gaun:piknik', slot: 'gaun', name: 'Gaun Piknik', price: 800, sw: ['#fff3e4', '#ec9a83', '#8dbb74'], note: 'siluet baru, selutut' },
  { id: 'kepala:tiara', slot: 'kepala', name: 'Tiara', price: 0, sw: ['#f0c75e'] },
  { id: 'kepala:bando', slot: 'kepala', name: 'Bando Pita', price: 120, sw: ['#e88aa8'] },
  { id: 'kepala:jepit', slot: 'kepala', name: 'Jepit Bintang', price: 100, sw: ['#f6c453'] },
  { id: 'kepala:mahkota', slot: 'kepala', name: 'Mahkota Bunga', price: 200, sw: ['#ff9cbc', '#fff8f0', '#8dbb74'] },
  { id: 'kepala:topi', slot: 'kepala', name: 'Topi Jerami', price: 300, sw: ['#d9b779', '#e86f7e'] },
  { id: 'bawa:tas', slot: 'bawa', name: 'Tas Selempang', price: 180, sw: ['#c98b5e'] },
  { id: 'bawa:payung', slot: 'bawa', name: 'Payung', price: 350, sw: ['#ff9cbc', '#fff3e4'], note: 'terbuka saat gerimis' },
  { id: 'celemek:bunga', slot: 'celemek', name: 'Celemek Toko Bunga', price: 150, sw: [APRONS.bunga], note: 'dipakai otomatis di Toko Bunga' },
  { id: 'celemek:roti', slot: 'celemek', name: 'Celemek Toko Roti', price: 150, sw: [APRONS.roti], note: 'dipakai otomatis di Toko Roti' },
  { id: 'kucing:lonceng', slot: 'kucing', name: 'Kalung Lonceng', price: 120, sw: ['#e0324b', '#ffd166'] },
  { id: 'kucing:syal', slot: 'kucing', name: 'Syal Rajut', price: 150, sw: ['#7fa7d9', '#fff3e4'] },
  { id: 'kucing:dasi', slot: 'kucing', name: 'Dasi Kupu-kupu', price: 100, sw: ['#8f7ae0'] },
  { id: 'kucing:kardus', slot: 'kucing', name: 'Kardus', price: 150, sw: ['#c9995f'], note: 'dipasang di pojok mainan kucing' },
  { id: 'kucing:salmon', slot: 'kucing', name: `Camilan Salmon ×${SALMON_PACK}`, price: 80, sw: ['#f4a07a'], note: 'bikin kucing senang (bukan kedekatan)' },
]
export const itemOf = (id: string) => ITEMS.find((i) => i.id === id)
const sub = (id: string) => id.slice(id.indexOf(':') + 1)
const L = (): LemariSave => ({ ...LEMARI0, ...useGame.getState().lemari })
const put = (p: Partial<LemariSave>) => useGame.setState((s) => ({ lemari: { ...LEMARI0, ...s.lemari, ...p } }))

/** dimiliki: barang bawaan (harga 0) selalu; salmon tidak pernah "dimiliki" (habis pakai) */
export function owns(id: string, l: LemariSave = L()) {
  const it = itemOf(id)
  if (!it) return false
  if (it.price === 0) return true
  if (id === 'kucing:salmon') return false
  if (id === 'kucing:kardus') return useGame.getState().owned.includes('mainan:kardus')
  return l.owned.includes(id)
}
export const wearing = (id: string, l: LemariSave = L()) => {
  const it = itemOf(id)
  if (!it) return false
  if (it.slot === 'gaun' || it.slot === 'kepala' || it.slot === 'bawa') return l.wear[it.slot] === sub(id)
  return false
}

/** pakai barang yang sudah dimiliki (ketuk lagi barang 'bawa' = lepas). false = belum dimiliki / bukan barang pakai. */
export function wearItem(id: string): boolean {
  const it = itemOf(id)
  if (!it || !owns(id)) return false
  const l = L()
  if (it.slot === 'gaun' || it.slot === 'kepala') put({ wear: { ...l.wear, [it.slot]: sub(id) } })
  else if (it.slot === 'bawa') put({ wear: { ...l.wear, bawa: l.wear.bawa === sub(id) ? '' : sub(id) } })
  else return false
  return true
}

export type BuyResult = 'ok' | 'kurang' | 'punya' | 'tidak-ada'
/** beli sekali dengan harga TETAP, lalu langsung dipakai/dipasang. Salmon boleh dibeli berulang (habis pakai). */
export function buy(id: string): BuyResult {
  const it = itemOf(id)
  if (!it) return 'tidak-ada'
  if (owns(id)) return 'punya'
  if (id === 'kucing:kardus') {
    const r = setDecor('mainan', 'kardus') // satu sumber kebenaran: titik hias "Mainan kucing"
    if (r === 'kurang') return 'kurang'
    clearWish(id)
    return 'ok'
  }
  if (!spend(it.price)) return 'kurang'
  const l = L()
  if (id === 'kucing:salmon') put({ salmon: l.salmon + SALMON_PACK })
  else put({ owned: [...l.owned, id] })
  clearWish(id)
  wearItem(id) // beli = langsung dipakai (gaun/kepala/bawa); celemek & barang kucing tidak punya slot pakai Putri
  return 'ok'
}
function clearWish(id: string) {
  if (L().wish === id) put({ wish: '' })
}

/** satu barang incaran; ketuk lagi = hapus. Hanya barang yang belum dimiliki & bukan habis pakai. */
export function toggleWish(id: string): boolean {
  const it = itemOf(id)
  if (!it || it.price === 0 || id === 'kucing:salmon' || owns(id)) return false
  put({ wish: L().wish === id ? '' : id })
  return true
}
/** kemajuan incaran 0..1 dari saldo sekarang. TIDAK ada perkiraan hari. */
export function wishProgress(l: LemariSave = L(), kelopak = useGame.getState().kelopak) {
  const it = l.wish ? itemOf(l.wish) : null
  if (!it || !it.price) return null
  const k = Math.min(1, kelopak / it.price)
  return { item: it, k, label: k >= 1 ? 'bisa dibeli!' : k >= 0.8 ? 'hampir!' : '' }
}

// --- kucing
/** pasang aksesori leher yang dibeli ke SATU kucing (menggantikan aksesori apa pun yang sedang dipakai kucing itu) */
export function catWear(cat: CatId, w: WearId | null): boolean {
  if (w && CAT_WEAR.includes(w) && !L().owned.includes(`kucing:${w}`)) return false
  useGame.setState((s) => ({ wear: { ...s.wear, [cat]: w } }))
  return true
}
export const catOwnedWear = (l: LemariSave = L()) => CAT_WEAR.filter((w) => l.owned.includes(`kucing:${w}`))
/** makan satu camilan salmon. false = habis. Tidak menyentuh bond (bond tidak bisa dibeli). */
export function eatSalmon(): boolean {
  const l = L()
  if (l.salmon <= 0) return false
  put({ salmon: l.salmon - 1 })
  return true
}

// --- kunci gaun cerita
// Fase yang merupakan cutscene/adegan cerita: Putri selalu memakai gaun cerita.
const STORY_PHASES = new Set(['start', 'intro', 'solved', 'lock', 'opening', 'conclusion', 'film', 'archive', 'end'])
type G = ReturnType<typeof useGame.getState>
export function storyLocked(g: Pick<G, 'flags' | 'phase'> = useGame.getState(), finale = useFinale.getState().step) {
  return !g.flags.includes('concluded') || finale !== 'off' || STORY_PHASES.has(g.phase)
}

// --- UI lemari (bukan simpanan)
export type Tab = 'gaun' | 'aksesori' | 'kucing'
export const TAB_SLOTS: Record<Tab, Slot[]> = { gaun: ['gaun'], aksesori: ['kepala', 'bawa', 'celemek'], kucing: ['kucing'] }
export const useLemari = create<{ on: boolean; tab: Tab; pick: string; sparkle: number }>(() => ({ on: false, tab: 'gaun', pick: '', sparkle: 0 }))
export const lemariOpen = () => useLemari.getState().on
