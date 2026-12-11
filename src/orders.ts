import { FLOWERS, type FlowerId } from './content'
import { PAPERS, RECIPES, recipeOf, RIBBONS, TOPS, type Recipe, type TopKind } from './recipes'
import { pickOf, rngOf, shuffled } from './rng'
import { useGame } from './store'

// Pesanan Pelanggan Tanpa Akhir: Pak Roti (kue) & Bu Melati (buket) selalu punya satu pesanan.
// Semuanya dirakit dari resep, krim, hiasan, bunga, kertas, dan pita yang sudah ada.

export type Shop = 'roti' | 'melati'
export interface CakeOrder {
  n: number
  who: string
  recipe: string
  frost: string
  need: Partial<Record<TopKind, number>>
}
export interface BouquetOrder {
  n: number
  who: string
  flower: FlowerId
  count: number
  filler: 'baby' | 'daun'
  paper: string
  ribbon: string
}
export interface Orders {
  seed: string
  total: number // pesanan selesai
  roti: CakeOrder | null
  melati: BouquetOrder | null
  taken: Shop | null // pesanan yang sedang dikerjakan
}

const FOLK = ['Dek Rara', 'Mas Bima', 'Dek Bintang', 'Pak Pos', 'Kakek Laut']

export function makeCake(seed: string, n: number, prev?: CakeOrder | null): CakeOrder {
  const r = rngOf(`kue-${seed}-${n}`)
  // tidak sama persis dengan pesanan sebelumnya
  const kinds = RECIPES.flatMap((x) => x.frosts.map((f) => [x, f.id] as const)).filter(([x, f]) => !prev || x.id !== prev.recipe || f !== prev.frost)
  const [recipe, frost] = pickOf(kinds, r)
  const tops = shuffled(recipe.tops, r).slice(0, r() < 0.5 ? 1 : 2)
  const need: CakeOrder['need'] = {}
  for (const t of tops) need[t] = 1 + Math.floor(r() * (t === 'lilin' ? 2 : 4))
  return { n, who: pickOf([...FOLK, 'Bu Melati'], r), recipe: recipe.id, frost, need }
}
export function makeBouquet(seed: string, n: number, prev?: BouquetOrder | null): BouquetOrder {
  const r = rngOf(`buket-${seed}-${n}`)
  const flower = pickOf(
    FLOWERS.filter((f) => f.id !== prev?.flower),
    r,
  ).id
  return { n, who: pickOf([...FOLK, 'Pak Roti'], r), flower, count: 3 + Math.floor(r() * 3), filler: r() < 0.5 ? 'baby' : 'daun', paper: pickOf(PAPERS, r).id, ribbon: pickOf(RIBBONS, r).id }
}

const lower = (s: string) => s.toLowerCase()
export const needText = (need: CakeOrder['need']) => (Object.entries(need) as [TopKind, number][]).map(([k, v]) => `${v} ${lower(TOPS[k].name)}`).join(' dan ')
export const frostOf = (o: CakeOrder) => recipeOf(o.recipe).frosts.find((f) => f.id === o.frost)!
export const cakeText = (o: CakeOrder) => `${lower(recipeOf(o.recipe).name)}, lapisan ${lower(frostOf(o).name)}, hias ${needText(o.need)}`
export const fillerName = (f: BouquetOrder['filler']) => (f === 'baby' ? "baby's breath" : 'daun')
export const flowerName = (id: FlowerId) => lower(FLOWERS.find((f) => f.id === id)!.name)
export const bouquetText = (o: BouquetOrder) =>
  `${o.count} ${flowerName(o.flower)} + 1 ${fillerName(o.filler)}, kertas ${lower(PAPERS.find((p) => p.id === o.paper)!.name)}, pita ${lower(RIBBONS.find((p) => p.id === o.ribbon)!.name)}`

// resep dengan catatan pesanan pelanggan (dapur memakai kartu & penilaian yang sama)
export const recipeFor = (o: CakeOrder): Recipe => ({ ...recipeOf(o.recipe), order: { who: o.who, text: cakeText(o), frost: o.frost, need: o.need } })

// yang masih kurang, atau null kalau sudah sesuai
export function cakeMissing(o: CakeOrder, frost: string | undefined, tops: { k: string }[]): string | null {
  if (frost !== o.frost) return `lapisannya belum ${lower(frostOf(o).name)}`
  for (const [k, n] of Object.entries(o.need) as [TopKind, number][]) {
    const have = tops.filter((t) => t.k === k).length
    if (have < n) return `kurang ${n - have} ${lower(TOPS[k].name)}`
  }
  return null
}

export const ordersOpen = (g: { errand: string | null }) => g.errand === 'done'
export function ensureOrders() {
  const g = useGame.getState()
  if (!ordersOpen(g) || (g.orders.roti && g.orders.melati)) return
  const seed = g.orders.seed || Math.random().toString(36).slice(2, 8)
  useGame.setState({ orders: { ...g.orders, seed, roti: g.orders.roti ?? makeCake(seed, 1), melati: g.orders.melati ?? makeBouquet(seed, 1) } })
}
export const takeOrder = (shop: Shop | null) => useGame.setState((s) => ({ orders: { ...s.orders, taken: shop } }))
// pesanan selesai → pesanan baru langsung menggantikannya
export function nextOrder(shop: Shop) {
  const o = useGame.getState().orders
  const n = (o[shop]?.n ?? 0) + 1
  useGame.setState({
    orders: {
      ...o,
      total: o.total + 1,
      taken: o.taken === shop ? null : o.taken,
      ...(shop === 'roti' ? { roti: makeCake(o.seed, n, o.roti) } : { melati: makeBouquet(o.seed, n, o.melati) }),
    },
  })
}
