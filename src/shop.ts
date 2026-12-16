import { create } from 'zustand'
import { markPlayDay } from './daily'
import { earnGift, earnSale, spend } from './econ'
import { festAdd } from './festival'
import { HOOKS } from './hooks'
import { addTo, ensurePlots, fits, lp, priceOf, put, starsOf, STEMS, tickLapak, visitorOf } from './lapak'
import { SHOP0, type ShopSave } from './migrate'
import { clock, pickOf, rngOf } from './rng'
import {
  BAKE_SEC,
  breadStars,
  CAP_AT,
  CAP_MAX,
  decorPick,
  FIRST_ARRIVE,
  FLOUR_MAX,
  isRoti,
  itemName,
  levelOf,
  MAX_WAITING,
  ARRIVE,
  MENU,
  OVEN_SLOTS,
  PAPERS,
  REG_SHARE,
  REGULARS,
  RIBBONS,
  ROTI_MENU,
  ROTI_TOP_LINES,
  rotiOf,
  SHOP_DECOR,
  shelfMax,
  SHOPS,
  TOPS_ROTI,
  WALKER_IDS,
  type Bread,
  type MenuId,
  type OvenSlot,
  type RegId,
  type RotiId,
  type ShopId,
  type TopId,
} from './shopData'
import { useGame, type Bq, type SeedId } from './store'

// Mesin toko cozy v2 (PLAN 1a-1e, SPEC Fase 3 + Fase 5a). TANPA three.js / React: adegan 3D (world/Toko.tsx) dan
// panel HTML (ui/TokoHud.tsx) hanya MEMBACA state di sini dan memanggil fungsi ketuk; bot tes memanggil fungsi yang sama.
// Satu mesin untuk semua toko: Toko Bunga (verba rangkai) dan Toko Roti (verba oven). Toko baru = data di shopData.ts.
//
// Kontrak loop: Putri MENYERAHKAN barang yang diminta untuk membuat pelanggan senang, sementara etalase yang menipis
// jadi satu-satunya "tekanan" (lembut, tanpa waktu).
//
// ATURAN KERAS (cozy):
//  - tanpa timer, tanpa meter kesabaran, tanpa pelanggan marah/pergi. Barang belum ada → duduk di bangku menunggu.
//  - maks 3 pelanggan menunggu (berdiri + bangku). Selama 3 menunggu, tidak ada yang masuk.
//  - ≤3 ketukan per pelanggan: ketuk pelanggan → ketuk barang yang berpendar (atau langsung barangnya kalau hanya
//    satu pelanggan yang cocok = 1 ketukan).
//  - istirahat kapan saja: pelanggan pamit tersenyum, etalase utuh (tersimpan).
//  - bahan dasar tak terbatas; tangkai kebun = buket ★ segar, tepung kincir = roti ★ segar (tip penuh).
//  - oven: matang 20 dtk waktu sesi, TIDAK bisa gosong, matang tetap hangat selamanya (juga setelah keluar toko).
//  - batas kelopak jualan GABUNGAN semua toko (econ.earnSale satu dompet harian). Kecepatan tidak pernah diberi hadiah.
//  - semua sesi (pelanggan di toko) TIDAK disimpan; yang disimpan hanya etalase, oven, pelanggan dilayani, kartu, resep, dekor.

export const WALK_IN = 2.0 // dtk jalan dari pintu ke titik berdiri (adegan 3D memakai angka yang sama)
export const THINK = 3.0 // dtk melihat etalase sebelum duduk di bangku kalau barangnya belum ada
export const HAPPY = 1.5 // dtk senang memegang barang
export const WALK_OUT = 2.4 // dtk jalan keluar

/** barang di etalase toko mana pun: buket (Toko Bunga) atau roti (Toko Roti) */
export type Item = Bq | Bread
export const isBread = (b: Item): b is Bread => isRoti(b.f)

export type CState = 'in' | 'wait' | 'bench' | 'happy' | 'out'
export interface Cust {
  key: string
  look: string // id look (TOKO_LOOKS / LOOKS cerita)
  who: string
  reg: string | null // id pelanggan tetap (RegId bunga / RotiReg roti)
  want: string | null // MenuId / RotiId, null = apa saja
  big: boolean // (bunga) minta buket besar
  top?: TopId // (roti) minta taburan tertentu
  line: string
  stand: number // titik berdiri 0..2 (-1 = tidak berdiri)
  seat: number // kursi bangku 0..2 (-1 = tidak duduk)
  state: CState
  t0: number // waktu sesi saat masuk state ini
  got?: Item // barang yang diterima
}
export interface Pop {
  id: number
  at: string // kunci pelanggan, atau 'putri' / 'etalase' / 'meja'
  text: string
  kind: 'pay' | 'cap' | 'card' | 'level' | 'hint' | 'made'
  t: number
}
export type Sel = { kind: 'cust'; key: string } | { kind: 'shelf'; i: number } | null
export type Book = null | 'papan' | 'langganan' | 'khusus' | 'dekor' | 'level'
export interface Run {
  on: boolean
  shop: ShopId
  t: number // detik sesi (hanya maju saat adegan toko digambar; dijeda = berhenti)
  next: number | null // waktu kedatangan berikutnya (null = menunggu ada tempat)
  n: number // nomor pelanggan sesi (undian)
  date: string
  sess: number
  custs: Cust[]
  sel: Sel
  prep: { f: MenuId | null; paper: string | null }
  big: boolean
  top: TopId | '' // (roti) taburan terpilih: dipakai saat roti matang dipindah ke etalase
  heat: number[] // (roti) hitung mundur oven per slot, detik (sesi; ditulis ke simpanan hanya saat ada kejadian)
  streak: number // pelanggan beruntun (nada sfx naik selangkah; tidak ada angka kombo)
  pops: Pop[]
  give: { key: string; bq: Item; t: number } | null // animasi serah terima (Putri pose hold → barang melayang)
  resting: boolean
  book: Book
  fest: boolean // lentera festival sesi ini sudah dinyalakan
  taps: number // ketukan sesi (bot tes: ≤3 per pelanggan)
}
const RUN0: Run = { on: false, shop: 'bunga', t: 0, next: null, n: 0, date: '', sess: 0, custs: [], sel: null, prep: { f: null, paper: null }, big: false, top: '', heat: [0, 0, 0, 0], streak: 0, pops: [], give: null, resting: false, book: null, fest: false, taps: 0 }
export const useShop = create<Run>(() => RUN0)
const R = () => useShop.getState()
const set = (p: Partial<Run> | ((r: Run) => Partial<Run>)) => useShop.setState(p)
let popId = 0
function pop(at: string, text: string, kind: Pop['kind']) {
  set((r) => ({ pops: [...r.pops.filter((p) => r.t - p.t < 3), { id: ++popId, at, text, kind, t: r.t }] }))
}
/** toko yang sedang dibuka (atau terakhir dibuka) */
export const curShop = (): ShopId => R().shop

// ---------------------------------------------------------------------------------------------- simpanan toko
export const shopSave = (g = useGame.getState(), id: ShopId = curShop()): ShopSave => ({ ...SHOP0, ...g.shop?.[id] })
const putShop = (p: Partial<ShopSave>, id: ShopId = curShop()) => useGame.setState((s) => ({ shop: { ...s.shop, [id]: { ...SHOP0, ...s.shop?.[id], ...p } } }))
export const levelNow = (id: ShopId = curShop()) => levelOf(shopSave(undefined, id).served)
export const shelfCap = (id: ShopId = curShop()) => shelfMax(levelNow(id))
/** etalase toko: Toko Bunga di lapak.shelf (bentuk simpanan lama), Toko Roti di shop.roti.stock */
const NONE: Bread[] = [] // referensi tetap (selector zustand tidak boleh membuat array baru tiap panggilan)
export const shelfOf = (id: ShopId = curShop(), g = useGame.getState()): Item[] => (id === 'roti' ? ((g.shop?.roti?.stock ?? NONE) as Bread[]) : (g.lapak?.shelf ?? NONE))
/** menu yang terbuka: dari level toko + resep yang sudah pernah terbuka (tidak pernah hilang) */
export const openMenu = (id: ShopId = curShop()) => {
  const s = shopSave(undefined, id)
  const lvl = levelOf(s.served)
  return SHOPS[id].menu.filter((m) => m.level <= lvl || s.recipes.includes(m.id))
}
export const openMenuBunga = () => openMenu('bunga') as typeof MENU
export const openMenuRoti = () => openMenu('roti') as typeof ROTI_MENU
export const papersOpen = () => PAPERS.filter((p) => p.level <= levelNow('bunga'))
export const ribbonsOpen = () => RIBBONS.filter((p) => p.level <= levelNow('bunga'))
export const topsOpen = () => TOPS_ROTI.filter((p) => p.level <= levelNow('roti'))

/**
 * Resep yang terbuka disimpan permanen. Migrasi R13: pemain lama yang sudah melayani ≥10 pelanggan (level 2 di tabel
 * lama 0/10/25/50/90) sudah punya lavender: tetap terbuka walau level di tabel baru lebih rendah.
 */
export function syncRecipes(id: ShopId = curShop()) {
  const s = shopSave(undefined, id)
  const lvl = levelOf(s.served)
  const want = new Set(s.recipes)
  const menu = SHOPS[id].menu
  for (const m of menu) if (m.level <= lvl) want.add(m.id)
  if (id === 'bunga' && s.served >= 10) want.add('lavender')
  if (want.size !== s.recipes.length) putShop({ recipes: menu.map((m) => m.id).filter((x) => want.has(x)) }, id)
}

// ---------------------------------------------------------------------------------------------- buka / tutup
export function openShop(book: Book = null, id: ShopId = 'bunga') {
  tickLapak()
  set({ shop: id })
  syncRecipes(id)
  const L = lp()
  const today = clock.today()
  // nomor sesi dibagi semua toko (undian pelanggan per toko tetap beda lewat id toko di benih)
  const sess = L.sessDay === today ? L.sess + 1 : 1
  put({ sessDay: today, sess })
  if (id === 'roti') ensureOven()
  const heat = id === 'roti' ? ovenOf().map((x) => x?.left ?? 0) : RUN0.heat
  set({ ...RUN0, shop: id, on: true, date: today, sess, next: FIRST_ARRIVE, book, heat })
}
export function closeShop() {
  const r = R()
  // keluar Toko Roti: hitung mundur oven dicatat (roti tetap aman di oven, lanjut saat toko dibuka lagi)
  if (r.on && r.shop === 'roti') saveOven()
  set({ ...RUN0, shop: r.shop })
}
/** tombol istirahat: semua pelanggan pamit tersenyum, tidak ada yang masuk lagi. Etalase, oven & kemajuan utuh. */
export function rest() {
  const bye = SHOPS[R().shop].lines.bye
  set((r) => ({
    resting: true,
    next: null,
    sel: null,
    custs: r.custs.map((c, i) => (c.state === 'out' ? c : { ...c, state: 'out' as const, t0: r.t, line: bye[i % bye.length] })),
  }))
}
export const setBook = (book: Book) => set({ book })

// ---------------------------------------------------------------------------------------------- cocok & harga
export const fitsItem = (c: Pick<Cust, 'want' | 'big' | 'top'>, b: Item) =>
  isBread(b) ? (!c.want || b.f === c.want) && (!c.top || b.top === c.top) : fits({ want: c.want as MenuId | null, big: c.big }, b)
/** tip roti +0/+1/+2: bintang taburan; roti ★ segar (tepung kincir) = tip penuh +2 */
export const breadTip = (b: Bread) => Math.max(0, Math.min(2, b.stars - 1 + (b.fresh ? 2 : 0)))
export const priceItem = (b: Item, c?: Pick<Cust, 'want'>) => (isBread(b) ? rotiOf(b.f).price + (c?.want ? 1 : 0) + breadTip(b) : priceOf(b, c as { want: MenuId | null }))
export const itemLabel = (b: Item) => (isBread(b) ? `${itemName(b.f).toLowerCase()}${b.top ? ` ${TOPS_ROTI.find((t) => t.id === b.top)!.name.toLowerCase()}` : ''}` : `${itemName(b.f).toLowerCase()} ${b.big ? 'besar' : 'kecil'}`)

// ---------------------------------------------------------------------------------------------- kedatangan
export const waitingOf = (r: Run = R()) => r.custs.filter((c) => c.state === 'in' || c.state === 'wait' || c.state === 'bench')
const standTaken = (r: Run) => new Set(r.custs.filter((c) => c.stand >= 0 && c.state !== 'out').map((c) => c.stand))
const seatTaken = (r: Run) => new Set(r.custs.filter((c) => c.seat >= 0 && c.state !== 'out').map((c) => c.seat))
const cap1 = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function spawn(r: Run): Cust | null {
  const stands = standTaken(r)
  const stand = [1, 0, 2].find((i) => !stands.has(i))
  if (stand === undefined) return null
  const id = r.shop
  const D = SHOPS[id]
  const rng = rngOf(`toko-${id}-${r.date}-${r.sess}-${r.n}`)
  const menu = openMenu(id)
  const here = new Set(r.custs.filter((c) => c.state !== 'out').map((c) => c.look))
  const regsHere = new Set(r.custs.filter((c) => c.state !== 'out' && c.reg).map((c) => c.reg))
  const base = { key: `${r.sess}-${r.n}`, stand, seat: -1, state: 'in' as const, t0: r.t, big: false }
  const tops = id === 'roti' ? topsOpen() : []
  // janji kartu Kabar Desa ditepati: tamu hari ini selalu pelanggan pertama di sesi pertama (Toko Bunga).
  // Toko Roti: pelanggan pertama sesi = pelanggan tetap (orang baru langsung kenal Pak Roti dkk).
  if (r.n === 0 && (id === 'roti' || r.sess === 1)) {
    const v = id === 'bunga' ? visitorOf(r.date) : pickOf(D.regIds, rngOf(`tamu-roti-${r.date}-${r.sess}`))
    const R0 = D.regulars[v]
    return { ...base, look: R0.look, who: R0.name, reg: v, want: R0.fav, line: R0.hello }
  }
  const free = D.regIds.filter((x) => !regsHere.has(x))
  if (free.length && rng() < REG_SHARE) {
    const reg = pickOf(free, rng)
    const R0 = D.regulars[reg]
    const fav = rng() < 0.7
    const big = id === 'bunga' && rng() < 0.25
    return { ...base, look: R0.look, who: R0.name, reg, want: fav ? R0.fav : null, big, line: fav ? R0.hello : pickOf(D.lines.any, rng) }
  }
  const looks = WALKER_IDS.filter((x) => !here.has(x))
  const look = pickOf(looks.length ? looks : WALKER_IDS, rng)
  const want = rng() < 0.55 ? pickOf(menu, rng).id : null
  let line = want ? pickOf(D.lines.want, rng).replace('{x}', itemName(want).toLowerCase()) : pickOf(D.lines.any, rng)
  // roti: kadang minta taburan tertentu ("pakai keju") = tip kalau dipenuhi; tanpa taburan tetap boleh dilayani
  // roti lain yang cocok jenisnya? TIDAK: permintaan taburan dihormati (petunjuk taburan berpendar di meja oven)
  const top = id === 'roti' && want && rng() < 0.3 ? pickOf(tops, rng).id : undefined
  if (top) line += ' ' + ROTI_TOP_LINES[top]
  const big = id === 'bunga' && rng() < 0.3
  return { ...base, look, who: 'Warga', reg: null, want, big, line: cap1(line), ...(top && { top }) }
}

/** maju `dt` detik. Dipanggil adegan toko tiap frame (dt dibatasi) dan bot tes. Tidak ada yang bergantung jam dinding. */
export function tick(dt: number) {
  const r0 = R()
  if (!r0.on) return
  const step = Math.min(Math.max(0, dt), 0.25)
  const t = r0.t + step
  if (r0.shop === 'roti') bake(step)
  const shelf = shelfOf(r0.shop)
  const wait = SHOPS[r0.shop].lines.wait
  let changed = false
  const seats = seatTaken(r0)
  let custs = r0.custs.flatMap((c): Cust[] => {
    const age = t - c.t0
    if (c.state === 'in' && age >= WALK_IN) return (changed = true), [{ ...c, state: 'wait', t0: t }]
    if (c.state === 'wait' && age >= THINK && !shelf.some((b) => fitsItem(c, b)) && !(r0.sel?.kind === 'cust' && r0.sel.key === c.key)) {
      const seat = [0, 1, 2].find((i) => !seats.has(i)) ?? 0
      seats.add(seat)
      const k = c.key.length + c.look.length
      changed = true
      return [{ ...c, state: 'bench', t0: t, stand: -1, seat, line: wait[k % wait.length] }]
    }
    if (c.state === 'happy' && age >= HAPPY) return (changed = true), [{ ...c, state: 'out', t0: t }]
    if (c.state === 'out' && age >= WALK_OUT) return (changed = true), []
    return [c]
  })
  let next = r0.next
  let n = r0.n
  if (!r0.resting) {
    const waiting = custs.filter((c) => c.state === 'in' || c.state === 'wait' || c.state === 'bench').length
    if (waiting >= MAX_WAITING) next = null
    else if (next === null) next = t + ARRIVE[0] + rngOf(`jeda-${r0.shop}-${r0.date}-${r0.sess}-${n}`)() * (ARRIVE[1] - ARRIVE[0])
    else if (t >= next) {
      const c = spawn({ ...r0, t, custs, n })
      if (c) {
        custs = [...custs, c]
        n++
        changed = true
        next = waiting + 1 >= MAX_WAITING ? null : t + ARRIVE[0] + rngOf(`jeda-${r0.shop}-${r0.date}-${r0.sess}-${n}`)() * (ARRIVE[1] - ARRIVE[0])
      }
    }
  }
  const sel = r0.sel?.kind === 'cust' && !custs.some((c) => c.key === (r0.sel as { key: string }).key && c.state !== 'out' && c.state !== 'happy') ? null : r0.sel
  set(changed || sel !== r0.sel ? { t, custs, next, n, sel } : { t, next, n })
}

// ---------------------------------------------------------------------------------------------- melayani
export const canServe = (c: Cust) => c.state === 'in' || c.state === 'wait' || c.state === 'bench'
export const fitIdx = (c: Cust) => shelfOf().flatMap((b, i) => (fitsItem(c, b) ? [i] : []))
export type TapResult =
  | { kind: 'select'; fits: number[] }
  | { kind: 'served'; pay: number }
  | { kind: 'none' } // barang belum ada: petunjuk lembut (ember / adonan yang cocok berpendar)
  | { kind: 'ignored' }

export function tapCust(key: string): TapResult {
  const r = R()
  const c = r.custs.find((x) => x.key === key)
  set({ taps: r.taps + 1 })
  if (!c || !canServe(c)) return { kind: 'ignored' }
  if (r.sel?.kind === 'shelf') {
    const b = shelfOf()[r.sel.i]
    if (b && fitsItem(c, b)) return serve(key, r.sel.i)
  }
  const f = fitIdx(c)
  if (r.sel?.kind === 'cust' && r.sel.key === key) {
    set({ sel: null })
    return { kind: 'select', fits: [] }
  }
  set({ sel: { kind: 'cust', key } })
  if (!f.length) {
    // petunjuk: ember / adonan yang cocok disorot (UI), tanpa kata "gagal"
    if (r.shop === 'bunga' && c.want) set({ prep: { f: openMenu('bunga').some((m) => m.id === c.want) ? (c.want as MenuId) : r.prep.f, paper: null } })
    if (r.shop === 'roti' && c.top) set({ top: c.top })
    return { kind: 'none' }
  }
  return { kind: 'select', fits: f }
}

export function tapShelf(i: number): TapResult {
  const r = R()
  set({ taps: r.taps + 1 })
  const b = shelfOf()[i]
  if (!b) return { kind: 'ignored' }
  if (r.sel?.kind === 'cust') {
    const c = r.custs.find((x) => x.key === (r.sel as { key: string }).key)
    if (c && canServe(c) && fitsItem(c, b)) return serve(c.key, i)
  }
  // hanya satu pelanggan yang cocok: langsung serahkan (1 ketukan)
  const who = r.custs.filter((c) => canServe(c) && fitsItem(c, b))
  if (who.length === 1) return serve(who[0].key, i)
  set({ sel: r.sel?.kind === 'shelf' && r.sel.i === i ? null : { kind: 'shelf', i } })
  return { kind: 'select', fits: who.map((c) => r.custs.indexOf(c)) }
}

export interface Served {
  pay: number // 0 = batas jualan hari ini lewat → pop "+1 cap toko" (tanpa kata "penuh")
  card?: { reg: string; n: number; line?: string; gift?: string }
  level?: number // naik ke level ini
}
/** serahkan barang etalase ke pelanggan. Hanya bila cocok; tidak ada cara "gagal". */
export function serveRaw(key: string, i: number): Served | null {
  const r = R()
  const id = r.shop
  const D = SHOPS[id]
  const c = r.custs.find((x) => x.key === key)
  const shelf = shelfOf(id)
  const b = shelf[i]
  if (!c || !canServe(c) || !b || !fitsItem(c, b)) return null
  // batas jualan harian GABUNGAN semua toko: satu dompet (econ.earnSale), tidak ada batas per toko
  const pay = earnSale(priceItem(b, c))
  const s = shopSave(undefined, id)
  const regs = { ...s.regs }
  let card: Served['card']
  const L = lp()
  let seeds = L.seeds
  let flour = s.flour ?? 0
  if (c.reg) {
    const before = regs[c.reg] ?? 0
    const n = Math.min(CAP_MAX, before + 1)
    regs[c.reg] = n
    card = { reg: c.reg, n }
    const k = CAP_AT.indexOf(n as (typeof CAP_AT)[number])
    if (n !== before && k >= 0) {
      card.line = D.regulars[c.reg].cap[k]
      const g = D.capGift[n as 3 | 6 | 10]
      if (g === 'bibit') {
        seeds = addTo(seeds, 'lavender' as SeedId, 2)
        card.gift = '2 bibit lavender'
      } else if (g === 'tepung') {
        flour = Math.min(FLOUR_MAX, flour + 2)
        card.gift = '2 sak tepung kincir'
      } else {
        earnGift(Number(g))
        card.gift = `${g} ✿`
      }
    }
  }
  const lvl0 = levelOf(s.served)
  const served = s.served + 1
  if (id === 'bunga') {
    putShop({ served, regs }, 'bunga')
    put({ shelf: L.shelf.filter((_, k) => k !== i), seeds, earned: L.earned + pay })
  } else {
    putShop({ served, regs, flour, stock: (shelf as Bread[]).filter((_, k) => k !== i) }, id)
    put({ earned: L.earned + pay })
  }
  const lvl = levelOf(served)
  if (lvl > lvl0) {
    if (id === 'bunga') ensurePlots()
    syncRecipes(id)
  }
  const thanks = D.lines.thanks
  const k = (c.key.length * 7 + r.n) % thanks.length
  set((x) => ({
    sel: null,
    streak: x.streak + 1,
    give: { key, bq: b, t: x.t },
    custs: x.custs.map((y) => (y.key === key ? { ...y, state: 'happy' as const, t0: x.t, got: b, line: c.reg && card?.line ? card.line : thanks[k] } : y)),
  }))
  markPlayDay()
  if (!R().fest) {
    set({ fest: true })
    festAdd('lapak')
  }
  return { pay, card, level: lvl > lvl0 ? lvl : undefined }
}
function serve(key: string, i: number): TapResult {
  const s = serveRaw(key, i)
  if (!s) return { kind: 'ignored' }
  // setelah batas jualan hari ini: kelopak tidak pernah "+0", yang tampil kemajuan toko (tanpa kata "penuh")
  pop(key, s.pay ? `+${s.pay} ✿` : '+1 cap toko', s.pay ? 'pay' : 'cap')
  if (s.card) pop(key, `kartu ${s.card.n}/${CAP_MAX}${s.card.gift ? ` · hadiah ${s.card.gift}` : ''}`, 'card')
  if (s.level) pop('putri', `Toko naik level ${s.level} · ${SHOPS[R().shop].unlocks[s.level]}`, 'level')
  return { kind: 'served', pay: s.pay }
}

// ---------------------------------------------------------------------------------------------- rangkai (Toko Bunga)
// ember (bahan dasar tak terbatas) → kertas → pita → etalase. 3 ketukan per buket; jenis bunga tetap terpilih
// untuk buket berikutnya (2 ketukan). Tangkai kebun dipakai otomatis = buket ★ segar.
export function tapBucket(f: MenuId) {
  const r = R()
  set({ taps: r.taps + 1 })
  if (!openMenu('bunga').some((m) => m.id === f)) return false
  set({ prep: { f, paper: null } })
  return true
}
export function tapPaper(id: string) {
  const r = R()
  set({ taps: r.taps + 1 })
  if (!r.prep.f || !papersOpen().some((p) => p.id === id)) return false
  set({ prep: { ...r.prep, paper: id } })
  return true
}
export const toggleBig = (big?: boolean) => set((r) => ({ big: big ?? !r.big }))
export const freshOk = (f: MenuId, big: boolean) => MENU.find((m) => m.id === f)!.seed && (lp().barn[f as SeedId] ?? 0) >= STEMS[big ? 'besar' : 'kecil']
/** ketuk pita = buket jadi & masuk etalase. 'penuh' = etalase penuh (layani dulu, tanpa hukuman). */
export function tapRibbon(id: string): Bq | 'penuh' | null {
  const r = R()
  set({ taps: r.taps + 1 })
  const f = r.prep.f
  if (!f || !ribbonsOpen().some((p) => p.id === id)) return null
  const L = lp()
  if (L.shelf.length >= shelfCap('bunga')) {
    pop('etalase', 'etalase penuh · layani pelanggan dulu, ya', 'hint')
    return 'penuh'
  }
  const paper = r.prep.paper ?? 'krem'
  const fresh = freshOk(f, r.big)
  const bq: Bq = { f, big: r.big, stars: starsOf(f, paper, id), paper, ribbon: id, ...(fresh && { fresh: true }) }
  put({ shelf: [...L.shelf, bq], made: L.made + 1, ...(fresh && { barn: addTo(L.barn, f as SeedId, -STEMS[r.big ? 'besar' : 'kecil']) }) })
  set({ prep: { f, paper: null } })
  pop('etalase', `+1 ${itemName(f).toLowerCase()} ${'★'.repeat(bq.stars)}${fresh ? ' · segar dari kebun' : ''}`, 'made')
  return bq
}

// ---------------------------------------------------------------------------------------------- oven (Toko Roti)
// ketuk baki adonan (bahan dasar tak terbatas) → masuk slot oven kosong → matang 20 dtk waktu sesi (cincin progres)
// → ketuk slot = pindah ke etalase dengan taburan terpilih. 2 ketukan per roti. TIDAK ada keadaan gosong: roti matang
// tetap hangat di oven selamanya (juga setelah keluar toko / hari berganti), sampai dipindah.
// Hitung mundur oven hidup di state SESI (useShop.heat, tidak di-persist) supaya simpanan tidak ditulis tiap frame.
// Simpanan (shop.roti.oven) hanya ditulis saat ada kejadian: adonan masuk, roti matang, roti dipindah, toko ditutup.
/** isi oven tersimpan (left = detik tersisa saat terakhir ditulis) */
export const ovenOf = (g = useGame.getState()): (OvenSlot | null)[] => {
  const o = g.shop?.roti?.oven ?? []
  return Array.from({ length: OVEN_SLOTS }, (_, i) => (o[i] as OvenSlot | null | undefined) ?? null)
}
/** isi oven dengan hitung mundur hidup (dipakai UI cincin progres & logika ketuk) */
export const ovenLive = (): (OvenSlot | null)[] => {
  const r = R()
  const live = r.on && r.shop === 'roti'
  return ovenOf().map((x, i) => (x ? { ...x, left: live ? (r.heat[i] ?? x.left) : x.left } : null))
}
function ensureOven() {
  const s = shopSave(undefined, 'roti')
  if (!s.oven || s.oven.length !== OVEN_SLOTS) putShop({ oven: ovenOf() }, 'roti')
}
/** tulis hitung mundur sesi ke simpanan (saat roti matang / toko ditutup). Matang tidak pernah berubah lagi. */
function saveOven() {
  const o = ovenLive()
  putShop({ oven: o }, 'roti')
}
export const flourOf = () => shopSave(undefined, 'roti').flour ?? 0
/** tepung kincir: dari panen kebun Bukit Kincir (lapak.harvest) dan hadiah kartu langganan Toko Roti */
export function addFlour(n: number) {
  putShop({ flour: Math.max(0, Math.min(FLOUR_MAX, flourOf() + Math.floor(n))) }, 'roti')
}
/** waktu oven maju hanya selama adegan Toko Roti digambar (sama seperti pelanggan). Tidak pernah melewati 0. */
function bake(dt: number) {
  const h = R().heat
  if (!h.some((x) => x > 0)) return
  const heat = h.map((x) => Math.max(0, x - dt))
  set({ heat })
  // ada yang baru matang: catat ke simpanan (sekali per roti, bukan tiap frame)
  if (heat.some((x, i) => x === 0 && h[i] > 0)) saveOven()
}
/** ketuk adonan: masuk slot oven kosong pertama. false = semua slot terisi (pindahkan yang matang dulu). */
export function tapDough(f: RotiId): number | false {
  const r = R()
  set({ taps: r.taps + 1 })
  if (!openMenu('roti').some((m) => m.id === f)) return false
  const o = ovenLive()
  const i = o.findIndex((x) => x === null)
  if (i < 0) {
    pop('meja', 'oven penuh · pindahkan roti yang matang dulu, ya', 'hint')
    return false
  }
  const flour = flourOf()
  const fresh = flour > 0
  const live = ovenLive()
  putShop({ oven: live.map((x, k) => (k === i ? { f, fresh, left: BAKE_SEC } : x)), ...(fresh && { flour: flour - 1 }) }, 'roti')
  set((x) => ({ heat: Array.from({ length: OVEN_SLOTS }, (_, k) => (k === i ? BAKE_SEC : (x.heat[k] ?? 0))) }))
  pop('meja', `adonan ${itemName(f).toLowerCase()} masuk oven${fresh ? ' · tepung kincir ★' : ''}`, 'made')
  return i
}
export const setTop = (top: TopId | '') => set({ top })
/** ketuk slot oven yang matang: pindah ke etalase (dengan taburan terpilih). Belum matang / etalase penuh = tetap di oven. */
export function tapOven(i: number): Bread | 'belum' | 'penuh' | null {
  const r = R()
  set({ taps: r.taps + 1 })
  const o = ovenLive()
  const x = o[i]
  if (!x) return null
  if (x.left > 0) return 'belum'
  const stock = shelfOf('roti') as Bread[]
  if (stock.length >= shelfCap('roti')) {
    pop('etalase', 'etalase penuh · rotinya tetap hangat di oven', 'hint')
    return 'penuh'
  }
  const top = r.top && topsOpen().some((t) => t.id === r.top) ? r.top : ''
  const b: Bread = { f: x.f, big: false, stars: breadStars(x.f, top), top, ...(x.fresh && { fresh: true }) }
  putShop({ oven: o.map((y, k) => (k === i ? null : y)), stock: [...stock, b] }, 'roti')
  set((y) => ({ heat: y.heat.map((h, k) => (k === i ? 0 : h)) }))
  put({ made: lp().made + 1 })
  pop('etalase', `+1 ${itemLabel(b)} ${'★'.repeat(b.stars)}${b.fresh ? ' · tepung kincir' : ''}`, 'made')
  return b
}

// ---------------------------------------------------------------------------------------------- dekor toko (Fase 4/5a)
const dkey = (slot: string, opt: string) => `${slot}:${opt}`
export const decorOwned = (slot: string, opt: string, s = shopSave(), id: ShopId = curShop()) => {
  const o = SHOP_DECOR[id].find((x) => x.id === slot)?.opts.find((x) => x.id === opt)
  return !!o && ((o.price === 0 && !o.level) || s.owned.includes(dkey(slot, opt)))
}
export const decorNow = (s = shopSave(), id: ShopId = curShop()) => Object.fromEntries(SHOP_DECOR[id].map((sl) => [sl.id, decorPick(s.decor, sl)]))
/** beli (sekali) lalu langsung pasang. Ganti ke pilihan lain yang sudah dimiliki: gratis, tidak ada yang hilang. */
export function setShopDecor(slot: string, opt: string, id: ShopId = curShop()): 'ok' | 'kurang' | 'level' | 'tidak' {
  const sl = SHOP_DECOR[id].find((x) => x.id === slot)
  const o = sl?.opts.find((x) => x.id === opt)
  if (!sl || !o) return 'tidak'
  const s = shopSave(undefined, id)
  if (!decorOwned(slot, opt, s, id)) {
    if (o.level && levelOf(s.served) < o.level) return 'level'
    if (o.price > 0 && !spend(o.price)) return 'kurang'
    putShop({ owned: [...s.owned, dkey(slot, opt)] }, id)
  }
  putShop({ decor: { ...shopSave(undefined, id).decor, [slot]: opt } }, id)
  return 'ok'
}

export type { RegId }
export { REGULARS }

// hook bot tes (dev / build hooks)
if (HOOKS && !('__shop' in window))
  Object.assign(window, {
    __shop: { useShop, openShop, closeShop, tick, tapCust, tapShelf, tapBucket, tapPaper, tapRibbon, toggleBig, rest, setShopDecor, shopSave, levelNow, waitingOf, tapDough, tapOven, setTop, ovenOf, shelfOf, addFlour, flourOf },
  })
