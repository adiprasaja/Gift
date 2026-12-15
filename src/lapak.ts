import { create } from 'zustand'
import { HOOKS } from './hooks'
import { earnGift, earnSale } from './econ'
import { SHOP0, type ShopSave } from './migrate'
import { clock, dayDiff, dayKey, pickOf, rngOf } from './rng'
import { LAPAK0, useGame, type BoardOrder, type Bq, type LapakSave, type Plot, type SeedId } from './store'

// Fase 1 "dunia harian" (PLAN-dunia-harian.md B0/B1/B2/C2): kebun Bukit Kincir + Lapak Bunga + pelanggan tetap
// + papan pesanan + cuaca harian. Tanpa three.js supaya UI & bot tes bisa memakainya langsung.
//
// ATURAN KERAS (arah Galih: COZY):
//  - tidak ada yang layu, basi, kedaluwarsa, hilang, atau marah. Tanaman & pesanan menunggu selamanya.
//  - tanpa timer. Harga tetap. Bintang hanya MENAMBAH tip, tidak pernah mengurangi harga.
//  - absen tidak dihukum dan tidak "dibayar": kembali setelah lama = satu hadiah kecil tetap.
//  - jam perangkat dimundurkan: diam (tidak ada yang berubah). Dimajukan: tanaman paling banyak sampai "siap panen".
//  - lapak TIDAK pernah menulis store.bouquet / store.cake (dipakai cerita). Semua di store.lapak.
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
export const SHELF_MAX = 6
export const BOARD_MAX = 3
// harga dasar per pelanggan dalam kelopak ✿ (cozy v2): kecil 3, besar 5, +1 kalau pelanggan minta bunga tertentu
// → dasar 3-6, ditambah tip 0-2 dari bintang. Semua masuk batas jualan harian (econ.ts earnSale).
export const PRICE = { kecil: 3, besar: 5 } as const
export const STEMS = { kecil: 3, besar: 5 } as const
// level toko naik dari jumlah pelanggan dilayani (bukan dari uang), tidak pernah turun
export const LEVELS = [0, 10, 25, 50, 90]
export const levelOf = (served: number) => LEVELS.filter((n) => served >= n).length
export const plotsOf = (served: number) => (levelOf(served) >= 3 ? 9 : 6)
// kertas & pita lapak (terpisah dari pilihan buket cerita)
export const LAPAK_PAPERS = [
  { id: 'krem', name: 'Krem', color: '#f6e7c8' },
  { id: 'pink', name: 'Pink', color: '#ffc4d6' },
  { id: 'biru', name: 'Biru Muda', color: '#cfe6ff' },
  { id: 'kraft', name: 'Kraft', color: '#d9a877' },
]
export const LAPAK_RIBBONS = [
  { id: 'merah', name: 'Merah', color: '#e05a4f' },
  { id: 'emas', name: 'Emas', color: '#e9b949' },
  { id: 'ungu', name: 'Ungu', color: '#8f7fc9' },
  { id: 'putih', name: 'Putih', color: '#fffaf2' },
]
// pasangan yang "pas" menurut Bu Melati: memberi bintang ke-3 (= tip lebih). Selalu ditampilkan sebagai petunjuk.
export const MATCH: Record<SeedId, [string, string]> = {
  mawar: ['krem', 'emas'],
  tulip: ['biru', 'putih'],
  melati: ['kraft', 'putih'],
  matahari: ['biru', 'merah'],
  lavender: ['krem', 'ungu'],
}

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
export type RegId = 'rara' | 'bima' | 'bintang' | 'kakek'
export const REGULARS: Record<RegId, { name: string; fav: SeedId; hello: string; gifts: [string, string] }> = {
  // TODO(Galih): 8 kalimat kartu langganan (level 3 & 5) — ini draf, silakan diganti
  rara: { name: 'Dek Rara', fav: 'tulip', hello: 'Kak, ada tulip? Buat Ibu di rumah.', gifts: ['Ibu suka banget tulipnya! Ini bibit lavender dari kebun Ibu, buat Kakak.', 'Kak, aku mau jadi tukang bunga juga kalau besar. Boleh, kan?'] },
  bima: { name: 'Mas Bima', fav: 'mawar', hello: 'Mawar satu buket, ya. Jangan bilang siapa-siapa.', gifts: ['Buketnya diterima! Eh, maksudku... makasih. Ini, bibit buat lapakmu.', 'Kalau nanti aku nikah, buketnya pesan di sini. Janji.'] },
  bintang: { name: 'Dek Bintang', fav: 'matahari', hello: 'Bunga matahari! Biar layanganku ada temennya.', gifts: ['Bunga matahari di kamarku menghadap jendela terus. Lucu! Ini buat Kakak.', 'Kak, layangan sama bunga matahari sama-sama suka langit, ya.'] },
  kakek: { name: 'Kakek Laut', fav: 'melati', hello: 'Melati, Nak. Nenek dulu suka melati.', gifts: ['Wanginya persis seperti dulu. Terima kasih, Nak. Bawa bibit ini.', 'Kakek taruh melatinya di perahu. Biar laut juga kebagian wangi.'] },
}
export const REG_IDS = Object.keys(REGULARS) as RegId[]
const WALKERS = ['Pak Pos', 'Bu Melati', 'Pak Roti', 'Kak Rimba', 'Tetangga']

// ---------------------------------------------------------------------------------------------- dasar
type G = ReturnType<typeof useGame.getState>
export const lapakOpen = (g: G) => g.flags.includes('concluded')
// cozy v2: pelanggan dilayani & kartu langganan tinggal di shop.bunga (migrate.ts). lp() tetap menampilkannya sebagai
// L.served / L.regs supaya UI lapak tidak berubah; put() meneruskan dua kunci itu ke shop.bunga.
export const withShop = (L: LapakSave, b: ShopSave = SHOP0): LapakSave => ({ ...L, served: b.served, regs: b.regs })
export const lp = (g: G = useGame.getState()): LapakSave => withShop(g.lapak ?? LAPAK0, g.shop?.bunga)
const put = ({ served, regs, ...p }: Partial<LapakSave>) =>
  useGame.setState((s) => {
    const b = { ...SHOP0, ...s.shop?.bunga }
    return {
      lapak: { ...(s.lapak ?? LAPAK0), ...p },
      ...((served !== undefined || regs !== undefined) && { shop: { ...s.shop, bunga: { ...b, ...(served !== undefined && { served }), ...(regs !== undefined && { regs: regs as Record<string, number> }) } } }),
    }
  })
const clampN = (n: number) => Math.max(0, Math.min(MAX_STACK, Math.floor(n)))
const addTo = (rec: Partial<Record<SeedId, number>>, k: SeedId, n: number) => ({ ...rec, [k]: clampN((rec[k] ?? 0) + n) })
export const ready = (p: Plot) => !!p.s && p.g >= FARM_SEEDS[p.s].need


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
 * Jaring pengaman cozy: kalau pemain tidak punya apa pun untuk melanjutkan (tak ada tanaman, bibit, tangkai cukup,
 * maupun buket), Mbak Sekar menitipkan 2 bibit mawar. Tidak pernah ada jalan buntu.
 */
function spareSeeds() {
  const L = lp()
  // (bibit sudah gratis di cozy v2; jaring ini tetap ada supaya pemain yang belum menemukan tombol bibit tidak macet)
  const stuck =
    !L.plots.some((p) => p.s) &&
    !SEED_IDS.some((s) => (L.seeds[s] ?? 0) > 0) &&
    !SEED_IDS.some((s) => (L.barn[s] ?? 0) >= STEMS.kecil) &&
    L.shelf.length === 0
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
  if (levelOf(L.served) < FARM_SEEDS[s].level || (L.seeds[s] ?? 0) + n > seedStock()) return false
  put({ seeds: addTo(L.seeds, s, n) })
  return true
}
/** petak tambahan dari level toko (6 → 9 di level 3). Tidak pernah berkurang. */
export function ensurePlots() {
  const L = lp()
  const want = plotsOf(L.served)
  if (L.plots.length < want) put({ plots: [...L.plots, ...Array.from({ length: want - L.plots.length }, () => ({ s: null, g: 0, w: '' }))] })
}

// ---------------------------------------------------------------------------------------------- rangkai cepat
export function starsOf(f: SeedId, paper: string, ribbon: string) {
  const [mp, mr] = MATCH[f]
  return 1 + (paper === mp || ribbon === mr ? 1 : 0) + (paper === mp && ribbon === mr ? 1 : 0)
}
export function canArrange(f: SeedId, big: boolean) {
  const L = lp()
  return (L.barn[f] ?? 0) >= STEMS[big ? 'besar' : 'kecil'] && L.shelf.length < SHELF_MAX
}
export function arrange(f: SeedId, big: boolean, paper: string, ribbon: string): Bq | null {
  if (!canArrange(f, big)) return null
  const L = lp()
  const bq: Bq = { f, big, stars: starsOf(f, paper, ribbon), paper, ribbon }
  put({ barn: addTo(L.barn, f, -STEMS[big ? 'besar' : 'kecil']), shelf: [...L.shelf, bq], made: L.made + 1 })
  return bq
}

// ---------------------------------------------------------------------------------------------- pelanggan
export interface Customer {
  key: string
  who: string
  reg: RegId | null
  want: SeedId | null // null = "buket apa saja"
  big: boolean
  line: string
}
/** 5-7 pelanggan per buka lapak, diundi dari tanggal + nomor sesi hari itu. Maks 3 terlihat sekaligus (UI). */
export function customersFor(date: string, sess: number): Customer[] {
  const r = rngOf(`lapak-${date}-${sess}`)
  const n = 5 + Math.floor(r() * 3)
  const out: Customer[] = []
  // janji kartu Kabar Desa ditepati: tamu hari ini selalu pelanggan pertama di buka lapak pertama
  if (sess === 1) {
    const v = visitorOf(date)
    out.push({ key: `${sess}-v`, who: REGULARS[v].name, reg: v, want: REGULARS[v].fav, big: false, line: REGULARS[v].hello })
  }
  for (let i = out.length; i < n; i++) {
    const reg = r() < 0.55 ? pickOf(REG_IDS, r) : null
    const big = r() < 0.3
    if (reg) {
      const R = REGULARS[reg]
      const fav = r() < 0.75
      out.push({ key: `${sess}-${i}`, who: R.name, reg, want: fav ? R.fav : null, big, line: fav ? R.hello : 'Buket apa saja, yang cantik.' })
    } else {
      const want = r() < 0.5 ? pickOf(SEED_IDS.filter((s) => s !== 'lavender'), r) : null
      out.push({ key: `${sess}-${i}`, who: pickOf(WALKERS, r), reg: null, want, big, line: want ? `Ada ${FARM_SEEDS[want].name.toLowerCase()}?` : 'Mau buket buat di meja, apa saja boleh.' })
    }
  }
  return out
}
export const fits = (c: Pick<Customer, 'want' | 'big'>, b: Bq) => (!c.want || b.f === c.want) && (!c.big || b.big)
export const tipOf = (b: Bq) => Math.max(0, Math.min(2, b.stars - 1)) // tip +0/+1/+2
export const priceOf = (b: Bq, c?: Pick<Customer, 'want'>) => (b.big ? PRICE.besar : PRICE.kecil) + (c?.want ? 1 : 0) + tipOf(b)

// lapak yang sedang dibuka (tidak disimpan: menutup lapak di tengah jalan tidak menghilangkan apa pun)
export const useStall = create<{ queue: Customer[]; served: string[]; left: string[] }>(() => ({ queue: [], served: [], left: [] }))
export function openStall() {
  tickLapak()
  const L = lp()
  const today = clock.today()
  const sess = L.sessDay === today ? L.sess + 1 : 1
  put({ sessDay: today, sess })
  useStall.setState({ queue: customersFor(today, sess), served: [], left: [] })
}
export const visibleCustomers = () => {
  const st = useStall.getState()
  return st.queue.filter((c) => !st.served.includes(c.key) && !st.left.includes(c.key)).slice(0, 3)
}
export interface SaleResult {
  pay: number // kelopak yang benar-benar didapat. 0 = batas jualan hari ini lewat → UI menampilkan "+1 cap toko"
  card?: { reg: RegId; n: number; gift?: string }
}
/** serahkan buket rak ke pelanggan. Hanya bila cocok; tidak ada cara "gagal". */
export function serve(c: Customer, shelfIdx: number): SaleResult | null {
  const L = lp()
  const b = L.shelf[shelfIdx]
  if (!b || !fits(c, b)) return null
  const pay = earnSale(priceOf(b, c))
  const regs = { ...L.regs }
  let card: SaleResult['card']
  let seeds = L.seeds
  let gift = 0
  if (c.reg) {
    const n = Math.min(5, (regs[c.reg] ?? 0) + 1)
    const before = regs[c.reg] ?? 0
    regs[c.reg] = n
    card = { reg: c.reg, n }
    // kartu langganan level 3 & 5: hadiah kecil + satu kalimat (sekali)
    if (n !== before && (n === 3 || n === 5)) {
      if (n === 3) seeds = addTo(seeds, 'lavender', 2)
      else gift = CARD_GIFT
      card.gift = n === 3 ? '2 bibit lavender' : `${CARD_GIFT} ✿`
    }
  }
  if (gift) earnGift(gift)
  const lvlBefore = levelOf(L.served)
  put({ shelf: L.shelf.filter((_, k) => k !== shelfIdx), regs, seeds, served: L.served + 1, earned: L.earned + pay })
  useStall.setState((s) => ({ served: [...s.served, c.key] }))
  if (levelOf(L.served + 1) > lvlBefore) ensurePlots()
  return { pay, card }
}
/** "besok saja ya": pelanggan pamit tersenyum. Tidak ada rating, tidak ada yang berkurang. */
export function pass(c: Customer) {
  useStall.setState((s) => ({ left: [...s.left, c.key] }))
}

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
  const open = SEED_IDS.filter((s) => levelOf(L.served) >= FARM_SEEDS[s].level)
  const o: BoardOrder = { id: today, who, f: r() < 0.5 ? REGULARS[who].fav : pickOf(open, r), big: r() < 0.5 }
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
  const seed: SeedId = levelOf(L.served) >= 2 ? 'lavender' : REGULARS[o.who].fav
  put({ board: L.board.filter((x) => x.id !== id), shelf: L.shelf.filter((_, k) => k !== shelfIdx), seeds: addTo(L.seeds, seed, 1), boardDone: L.boardDone + 1, earned: L.earned + pay })
  return { pay, seed }
}

// ---------------------------------------------------------------------------------------------- kabar desa
export const visitorOf = (date: string) => pickOf(REG_IDS, rngOf('tamu-' + date))
export const AWAY_GIFT = 15 // kelopak ✿, TETAP (tidak naik sesuai lama absen)
export const CARD_GIFT = 20 // kelopak ✿, hadiah kartu langganan penuh (sekali per pelanggan)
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
    (L.shelf === undefined || (Array.isArray(L.shelf) && L.shelf.length <= SHELF_MAX && L.shelf.every((b) => b && b.f in FARM_SEEDS && typeof b.big === 'boolean' && num(b.stars)))) &&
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
    __lapak: { clock, tickLapak, startLapak, water, waterAll, plant, harvest, harvestAll, buySeed, arrange, canArrange, openStall, serve, pass, visibleCustomers, fits, fulfill, boardFits, newsToday, seenNews, ensureBoard, validLapak, lp, useStall, weatherOf, weatherNow, visitorOf, FARM_SEEDS, SEED_IDS },
  })
