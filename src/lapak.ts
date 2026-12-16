import { create } from 'zustand'
import { HOOKS } from './hooks'
import { earnGift, earnSale } from './econ'
import { SHOP0, type ShopSave } from './migrate'
import { clock, dayDiff, dayKey, pickOf, rngOf } from './rng'
import { LAPAK0, useGame, type BoardOrder, type Bq, type LapakSave, type Plot, type SeedId } from './store'
import { FLOUR_MAX, isMenu, LEVELS, levelOf, menuOf, PAPERS, REG_IDS, REGULARS, RIBBONS, SHELF_CAP, type MenuId, type RegId } from './shopData'

// Fase 1 "dunia harian" (PLAN-dunia-harian.md B0/B1/B2/C2): kebun Bukit Kincir + papan pesanan + cuaca harian.
// Cozy v2 Fase 3: jualan & rangkai pindah ke mesin toko (shop.ts + adegan 3D Toko Bunga). File ini tetap memegang
// kebun, papan pesanan, kabar desa, harga, dan etalase (lapak.shelf) supaya simpanan lama tidak berubah bentuk.
// Tanpa three.js supaya UI & bot tes bisa memakainya langsung.
//
// ATURAN KERAS (arah Galih: COZY):
//  - tidak ada yang layu, basi, kedaluwarsa, hilang, atau marah. Tanaman & pesanan menunggu selamanya.
//  - tanpa timer. Harga tetap. Bintang hanya MENAMBAH tip, tidak pernah mengurangi harga.
//  - absen tidak dihukum dan tidak "dibayar": kembali setelah lama = satu hadiah kecil tetap.
//  - jam perangkat dimundurkan: diam (tidak ada yang berubah). Dimajukan: tanaman paling banyak sampai "siap panen".
//  - lapak TIDAK pernah menulis store.bouquet / store.cake (dipakai cerita). Semua di store.lapak / store.shop.
//  - terbuka setelah cerita tamat (`concluded`), sama seperti festival.

export const FARM_SEEDS: Record<SeedId, { name: string; need: number; price: number; yield: number; color: string; center: string; level: number }> = {
  // need = poin tumbuh sampai siap panen. Tiap hari kalender +1, disiram (sekali per hari) +1.
  // Jadi bunga biasa: tanam+siram hari ini → siap besok. Tidak disiram → lusa. Tidak pernah layu.
  mawar: { name: 'Mawar', need: 2, price: 2, yield: 3, color: '#e63950', center: '#b51f3a', level: 1 },
  tulip: { name: 'Tulip', need: 2, price: 2, yield: 3, color: '#ff8fb1', center: '#e0527a', level: 1 },
  melati: { name: 'Melati', need: 2, price: 2, yield: 3, color: '#ffffff', center: '#ffe9a8', level: 1 },
  matahari: { name: 'Bunga Matahari', need: 2, price: 3, yield: 3, color: '#ffc93c', center: '#7a4a24', level: 1 },
  lavender: { name: 'Lavender', need: 4, price: 4, yield: 4, color: '#a78bfa', center: '#7c5fd6', level: 2 },
}
export const SEED_IDS = Object.keys(FARM_SEEDS) as SeedId[]
export const MAX_STACK = 99
/** batas simpanan etalase (slot yang terpakai bergantung level toko: shelfMax di shopData.ts) */
export const SHELF_MAX = SHELF_CAP
export const BOARD_MAX = 3
// harga dasar per pelanggan dalam kelopak ✿ (cozy v2): kecil 3, besar 5, +1 kalau pelanggan minta barang tertentu
// → dasar 3-6, ditambah tip 0-2 (bintang dari pasangan kertas/pita, atau buket ★ segar dari kebun).
// Semua masuk batas jualan harian (econ.ts earnSale).
export const PRICE = { kecil: 3, besar: 5 } as const
export const STEMS = { kecil: 3, besar: 5 } as const
// level toko 1-10 dari jumlah pelanggan dilayani (bukan dari uang), tidak pernah turun. Tabel di shopData.ts.
export { LEVELS, levelOf }
export const plotsOf = (served: number) => (levelOf(served) >= 3 ? 9 : 6)
export const LAPAK_PAPERS = PAPERS
export const LAPAK_RIBBONS = RIBBONS

// Bisa ditimpa bot tes (jam palsu). Dipakai SEMUA fungsi lapak (dan cuaca, misi, dompet) supaya "hari +1/+7/+30"
// bisa disimulasikan. Tinggal di rng.ts supaya econ.ts/daily.ts memakai jam yang sama tanpa impor melingkar.
export { clock }
if (HOOKS && !('__lapakClock' in window)) Object.assign(window, { __lapakClock: clock })

// ---------------------------------------------------------------------------------------------- cuaca harian
export type Weather = 'cerah' | 'berawan' | 'gerimis'
export const WEATHER_NAME: Record<Weather, string> = { cerah: 'cerah', berawan: 'berawan', gerimis: 'gerimis' }
/** cuaca ditentukan tanggal (sama sepanjang hari, sama untuk semua pemain): cerah 60%, berawan 25%, gerimis 15% */
export function weatherOf(date = dayKey()): Weather {
  const r = rngOf('cuaca-' + date)()
  return r < 0.6 ? 'cerah' : r < 0.85 ? 'berawan' : 'gerimis'
}
// dev/tes: paksa cuaca (null = ikut tanggal). Tidak disimpan.
export const useWeather = create<{ force: Weather | null }>(() => ({ force: null }))
// pakai jam lapak (bisa dipalsukan bot tes) supaya cuaca & kebun selalu membaca tanggal yang sama
export const weatherNow = () => useWeather.getState().force ?? weatherOf(clock.today())
// hook tes (dev / build hooks): instans modul yang SAMA dengan yang dipakai game (impor dinamis bisa dapat salinan ?t= HMR)
if (HOOKS && !('__weather' in window)) Object.assign(window, { __weather: useWeather })

// ---------------------------------------------------------------------------------------------- pelanggan tetap
// (data, kesukaan & kalimat kartu langganan di shopData.ts; dipakai bersama mesin toko)
export { REGULARS, REG_IDS }
export type { RegId }

// ---------------------------------------------------------------------------------------------- dasar
type G = ReturnType<typeof useGame.getState>
export const lapakOpen = (g: G) => g.flags.includes('concluded')
// cozy v2: pelanggan dilayani & kartu langganan tinggal di shop.bunga (migrate.ts). lp() tetap menampilkannya sebagai
// L.served / L.regs supaya kebun & kabar tidak berubah; put() meneruskan dua kunci itu ke shop.bunga.
export const withShop = (L: LapakSave, b: ShopSave = SHOP0): LapakSave => ({ ...L, served: b.served, regs: b.regs })
export const lp = (g: G = useGame.getState()): LapakSave => withShop(g.lapak ?? LAPAK0, g.shop?.bunga)
export const put = ({ served, regs, ...p }: Partial<LapakSave>) =>
  useGame.setState((s) => {
    const b = { ...SHOP0, ...s.shop?.bunga }
    return {
      lapak: { ...(s.lapak ?? LAPAK0), ...p },
      ...((served !== undefined || regs !== undefined) && { shop: { ...s.shop, bunga: { ...b, ...(served !== undefined && { served }), ...(regs !== undefined && { regs: regs as Record<string, number> }) } } }),
    }
  })
const clampN = (n: number) => Math.max(0, Math.min(MAX_STACK, Math.floor(n)))
export const addTo = (rec: Partial<Record<SeedId, number>>, k: SeedId, n: number) => ({ ...rec, [k]: clampN((rec[k] ?? 0) + n) })
export const ready = (p: Plot) => !!p.s && p.g >= FARM_SEEDS[p.s].need
/** resep/bibit terbuka: dari level toko ATAU dari daftar resep yang sudah pernah terbuka (migrasi level lama, R13) */
export const seedOpen = (s: SeedId, g: G = useGame.getState()) => levelOf(lp(g).served) >= FARM_SEEDS[s].level || !!g.shop?.bunga?.recipes?.includes(s)

/** Mulai lapak pertama kali (setelah tamat): 3 petak sudah ditanam & siap panen oleh Bu Melati, beberapa bibit. */
export function startLapak() {
  const g = useGame.getState()
  if (lp(g).started) return
  const plots: Plot[] = Array.from({ length: 6 }, (_, i) => (i < 3 ? { s: (['mawar', 'tulip', 'matahari'] as SeedId[])[i], g: 2, w: '' } : { s: null, g: 0, w: '' }))
  const today = clock.today()
  put({ ...LAPAK0, served: lp(g).served, regs: lp(g).regs, started: true, plots, seeds: { mawar: 2, tulip: 2, melati: 2 }, keping: 0, day: today, seen: today, board: [], boardDay: '' }) // kabar desa mulai besok (hari ini sudah diceritakan Sekar)
  ensureBoard()
}

/**
 * Pertumbuhan & papan per hari kalender. Dipanggil saat masuk desa, tiap beberapa detik, saat tab aktif lagi, dan
 * sebelum tiap aksi lapak. Dihitung per HARI, bukan per frame (biaya ~0).
 */
export function tickLapak() {
  const g = useGame.getState()
  const L = lp(g)
  if (!L.started) return
  const today = clock.today()
  const d = dayDiff(L.day, today)
  let plots = L.plots
  let day = L.day
  // jam mundur (d < 0) atau hari sama: tidak ada yang berubah
  if (d > 0) {
    plots = plots.map((p) => (p.s ? { ...p, g: Math.min(FARM_SEEDS[p.s].need, p.g + Math.min(d, 3)) } : p))
    day = today
  }
  // gerimis menyiram kebun otomatis (sekali hari ini)
  if (weatherNow() === 'gerimis' && dayDiff(day, today) >= 0) plots = plots.map((p) => (p.s && p.w !== today && !ready(p) ? { ...p, g: p.g + 1, w: today } : p))
  if (plots !== L.plots || day !== L.day) put({ plots, day })
  ensurePlots()
  spareSeeds()
  ensureBoard()
}

/**
 * Jaring pengaman cozy: kalau pemain tidak punya apa pun untuk ditanam, Mbak Sekar menitipkan 2 bibit mawar.
 * (Sejak toko v2 bahan dasar buket tak terbatas, jadi jualan tidak pernah macet; ini hanya untuk kebun.)
 */
function spareSeeds() {
  const L = lp()
  const stuck = !L.plots.some((p) => p.s) && !SEED_IDS.some((s) => (L.seeds[s] ?? 0) > 0) && !SEED_IDS.some((s) => (L.barn[s] ?? 0) >= STEMS.kecil)
  if (stuck) put({ seeds: addTo(L.seeds, 'mawar', 2) })
}

// ---------------------------------------------------------------------------------------------- kebun
export function water(i: number): boolean {
  tickLapak()
  const L = lp()
  const p = L.plots[i]
  const today = clock.today()
  // p.w di "masa depan" = jam perangkat dimundurkan: diam, tidak bisa disiram ulang
  if (!p?.s || ready(p) || p.w === today || (p.w && dayDiff(p.w, today) < 0)) return false
  put({ plots: L.plots.map((q, k) => (k === i ? { ...q, g: q.g + 1, w: today } : q)) })
  return true
}
export function waterAll() {
  let n = 0
  lp().plots.forEach((_, i) => water(i) && n++)
  return n
}
export function plant(i: number, s: SeedId): boolean {
  tickLapak()
  const L = lp()
  const p = L.plots[i]
  if (!p || p.s || (L.seeds[s] ?? 0) < 1) return false
  put({ plots: L.plots.map((q, k) => (k === i ? { s, g: 0, w: '' } : q)), seeds: addTo(L.seeds, s, -1) })
  return true
}
export function harvest(i: number): number {
  tickLapak()
  const L = lp()
  const p = L.plots[i]
  if (!p || !ready(p)) return 0
  const s = p.s as SeedId
  const n = FARM_SEEDS[s].yield
  put({ plots: L.plots.map((q, k) => (k === i ? { s: null, g: 0, w: '' } : q)), barn: addTo(L.barn, s, n), harvested: L.harvested + n })
  // Fase 5a: tiap petak dipanen, Mbak Sekar menggiling 1 sak tepung di kincir → roti ★ segar di Toko Roti
  useGame.setState((g) => ({ shop: { ...g.shop, roti: { ...SHOP0, ...g.shop?.roti, flour: Math.min(FLOUR_MAX, (g.shop?.roti?.flour ?? 0) + 1) } } }))
  return n
}
export function harvestAll() {
  let n = 0
  lp().plots.forEach((_, i) => (n += harvest(i)))
  return n
}
/**
 * Ambil bibit (cozy v2: GRATIS, GRILL E3; dompet kelopak hanya untuk barang). Stok per jenis dibatasi jumlah petak
 * supaya tidak ada timbunan tanpa arti. Nama tetap buySeed supaya pemanggil & bot lama tidak berubah.
 */
export const seedStock = () => plotsOf(lp().served)
export function buySeed(s: SeedId, n = 1): boolean {
  const L = lp()
  if (!seedOpen(s) || (L.seeds[s] ?? 0) + n > seedStock()) return false
  put({ seeds: addTo(L.seeds, s, n) })
  return true
}
/** petak tambahan dari level toko (6 → 9 di level 3). Tidak pernah berkurang. */
export function ensurePlots() {
  const L = lp()
  const want = plotsOf(L.served)
  if (L.plots.length < want) put({ plots: [...L.plots, ...Array.from({ length: want - L.plots.length }, () => ({ s: null, g: 0, w: '' }))] })
}

// ---------------------------------------------------------------------------------------------- harga & cocok
export function starsOf(f: MenuId, paper: string, ribbon: string) {
  const [mp, mr] = menuOf(f).match
  return 1 + (paper === mp || ribbon === mr ? 1 : 0) + (paper === mp && ribbon === mr ? 1 : 0)
}
export interface Want {
  want: MenuId | null // null = "buket apa saja"
  big: boolean
}
export const fits = (c: Want, b: Bq) => (!c.want || b.f === c.want) && (!c.big || b.big)
/** tip +0/+1/+2: bintang pasangan kertas/pita; buket ★ segar (tangkai kebun) = tip penuh +2 */
export const tipOf = (b: Bq) => Math.max(0, Math.min(2, b.stars - 1 + (b.fresh ? 2 : 0)))
export const priceOf = (b: Bq, c?: Pick<Want, 'want'>) => (b.big ? PRICE.besar : PRICE.kecil) + (c?.want ? 1 : 0) + tipOf(b)

// ---------------------------------------------------------------------------------------------- papan pesanan
/** 1 pesanan baru per hari kalender (diundi dari tanggal). Papan maks 3; kalau penuh, menunggu. Tidak kedaluwarsa. */
export function ensureBoard() {
  const L = lp()
  if (!L.started) return
  const today = clock.today()
  if (L.boardDay === today || L.board.length >= BOARD_MAX) return
  // jam mundur: jangan tambah (boardDay "di masa depan")
  if (L.boardDay && dayDiff(L.boardDay, today) < 0) return
  const r = rngOf('papan-' + today)
  const who = pickOf(REG_IDS, r)
  const open = SEED_IDS.filter((s) => seedOpen(s))
  const o: BoardOrder = { id: today, who, f: r() < 0.5 ? (REGULARS[who].fav as SeedId) : pickOf(open, r), big: r() < 0.5 }
  put({ board: [...L.board, o], boardDay: today })
}
export const boardFits = (o: BoardOrder, b: Bq) => b.f === o.f && b.big === o.big
/** penuhi pesanan papan: 2× harga (ikut batas jualan) + 1 bibit (lavender kalau sudah terbuka, kalau belum bibit favorit pemesan) */
export function fulfill(id: string, shelfIdx: number): { pay: number; seed: SeedId } | null {
  const L = lp()
  const o = L.board.find((x) => x.id === id)
  const b = L.shelf[shelfIdx]
  if (!o || !b || !boardFits(o, b)) return null
  const pay = earnSale(priceOf(b, { want: o.f }) * 2)
  const seed: SeedId = seedOpen('lavender') ? 'lavender' : (REGULARS[o.who].fav as SeedId)
  put({ board: L.board.filter((x) => x.id !== id), shelf: L.shelf.filter((_, k) => k !== shelfIdx), seeds: addTo(L.seeds, seed, 1), boardDone: L.boardDone + 1, earned: L.earned + pay })
  return { pay, seed }
}

// ---------------------------------------------------------------------------------------------- kabar desa
export const visitorOf = (date: string) => pickOf(REG_IDS, rngOf('tamu-' + date))
export const AWAY_GIFT = 15 // kelopak ✿, TETAP (tidak naik sesuai lama absen)
export interface News {
  date: string
  weather: Weather
  readyPlots: number
  growing: number
  newOrder: BoardOrder | null
  visitor: RegId
  away: number // hari sejak terakhir membuka kabar (0 = pertama kali / kemarin)
}
/** isi kartu "Kabar Desa" hari ini, atau null kalau sudah dilihat */
export function newsToday(): News | null {
  const g = useGame.getState()
  if (!lapakOpen(g)) return null
  const L = lp(g)
  // belum menyapa Mbak Sekar: belum ada kebun/papan untuk dikabarkan (HUD cukup memberi petunjuk)
  if (!L.started) return null
  const today = clock.today()
  if (L.seen === today) return null
  tickLapak()
  const M = lp()
  const gap = M.seen ? dayDiff(M.seen, today) : 0
  return {
    date: today,
    weather: weatherNow(),
    readyPlots: M.plots.filter(ready).length,
    growing: M.plots.filter((p) => p.s && !ready(p)).length,
    newOrder: M.board.find((o) => o.id === today) ?? null,
    visitor: visitorOf(today),
    away: gap > 0 ? gap : 0,
  }
}
/** tutup kartu: tandai sudah dilihat. Kembali setelah ≥3 hari: satu hadiah kecil tetap. */
export function seenNews(n: News) {
  put({ seen: n.date })
  if (n.away >= 3) earnGift(AWAY_GIFT)
}

// ---------------------------------------------------------------------------------------------- validasi simpanan
export function validLapak(v: unknown): boolean {
  if (!v || typeof v !== 'object') return false
  const L = v as Partial<LapakSave>
  const num = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0
  const rec = (r: unknown) => !r || (typeof r === 'object' && Object.entries(r as object).every(([k, n]) => k in FARM_SEEDS && num(n)))
  return (
    (L.plots === undefined || (Array.isArray(L.plots) && L.plots.length <= 18 && L.plots.every((p) => p && (p.s === null || p.s in FARM_SEEDS) && num(p.g) && typeof p.w === 'string'))) &&
    (L.shelf === undefined || (Array.isArray(L.shelf) && L.shelf.length <= SHELF_MAX && L.shelf.every((b) => b && isMenu(b.f) && typeof b.big === 'boolean' && num(b.stars)))) &&
    (L.board === undefined || (Array.isArray(L.board) && L.board.length <= BOARD_MAX && L.board.every((o) => o && typeof o.id === 'string' && o.who in REGULARS && o.f in FARM_SEEDS))) &&
    rec(L.barn) &&
    rec(L.seeds) &&
    (!L.regs || Object.entries(L.regs).every(([k, n]) => k in REGULARS && num(n))) &&
    [L.keping, L.served, L.harvested, L.made, L.earned, L.boardDone, L.sess].every((n) => n === undefined || num(n))
  )
}

// hook bot tes (dev / build `--mode hooks`; build biasa: dibuang). Instans modul yang sama dengan yang dipakai game.
if (HOOKS && !('__lapak' in window))
  Object.assign(window, {
    __lapak: { clock, tickLapak, startLapak, water, waterAll, plant, harvest, harvestAll, buySeed, fits, fulfill, boardFits, newsToday, seenNews, ensureBoard, validLapak, lp, weatherOf, weatherNow, visitorOf, FARM_SEEDS, SEED_IDS },
  })
