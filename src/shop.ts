import { create } from 'zustand'
import { markPlayDay } from './daily'
import { earnGift, earnSale, spend } from './econ'
import { festAdd } from './festival'
import { HOOKS } from './hooks'
import { addTo, ensurePlots, fits, lp, priceOf, put, starsOf, STEMS, tickLapak, visitorOf } from './lapak'
import { SHOP0, type ShopSave } from './migrate'
import { clock, pickOf, rngOf } from './rng'
import {
  ANY_LINES,
  ARRIVE,
  BYE_LINES,
  CAP_AT,
  CAP_GIFT,
  CAP_MAX,
  decorPick,
  FIRST_ARRIVE,
  levelOf,
  MAX_WAITING,
  MENU,
  menuOf,
  PAPERS,
  REG_IDS,
  REG_SHARE,
  REGULARS,
  RIBBONS,
  SHOP_DECOR,
  shelfMax,
  THANKS_LINES,
  UNLOCKS,
  WAIT_LINES,
  WALKER_IDS,
  WANT_LINES,
  type MenuId,
  type RegId,
  type ShopId,
} from './shopData'
import { useGame, type Bq, type SeedId } from './store'

// Mesin toko cozy v2 (PLAN 1a-1e, SPEC Fase 3). TANPA three.js / React: adegan 3D (world/Toko.tsx) dan panel
// HTML (ui/TokoHud.tsx) hanya MEMBACA state di sini dan memanggil fungsi ketuk; bot tes memanggil fungsi yang sama.
//
// Kontrak loop: Putri MENYERAHKAN barang yang diminta untuk membuat pelanggan senang, sementara etalase yang menipis
// jadi satu-satunya "tekanan" (lembut, tanpa waktu).
//
// ATURAN KERAS (cozy):
//  - tanpa timer, tanpa meter kesabaran, tanpa pelanggan marah/pergi. Barang belum ada → duduk di bangku menunggu.
//  - maks 3 pelanggan menunggu (berdiri + bangku). Selama 3 menunggu, tidak ada yang masuk.
//  - ≤3 ketukan per pelanggan: ketuk pelanggan → ketuk barang yang berpendar (atau langsung barangnya kalau hanya
//    satu pelanggan yang cocok = 1 ketukan).
//  - istirahat kapan saja: pelanggan pamit tersenyum, etalase utuh (lapak.shelf tersimpan).
//  - bahan dasar tak terbatas; tangkai kebun = buket ★ segar (tip penuh). Kecepatan tidak pernah diberi hadiah.
//  - semua sesi (pelanggan di toko) TIDAK disimpan; yang disimpan hanya etalase, pelanggan dilayani, kartu, resep, dekor.

export const SHOP: ShopId = 'bunga'
export const WALK_IN = 2.0 // dtk jalan dari pintu ke titik berdiri (adegan 3D memakai angka yang sama)
export const THINK = 3.0 // dtk melihat etalase sebelum duduk di bangku kalau barangnya belum ada
export const HAPPY = 1.5 // dtk senang memegang buket
export const WALK_OUT = 2.4 // dtk jalan keluar

export type CState = 'in' | 'wait' | 'bench' | 'happy' | 'out'
export interface Cust {
  key: string
  look: string // id look (TOKO_LOOKS / LOOKS cerita)
  who: string
  reg: RegId | null
  want: MenuId | null
  big: boolean
  line: string
  stand: number // titik berdiri 0..2 (-1 = tidak berdiri)
  seat: number // kursi bangku 0..2 (-1 = tidak duduk)
  state: CState
  t0: number // waktu sesi saat masuk state ini
  got?: Bq // buket yang diterima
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
  t: number // detik sesi (hanya maju saat adegan toko digambar; dijeda = berhenti)
  next: number | null // waktu kedatangan berikutnya (null = menunggu ada tempat)
  n: number // nomor pelanggan sesi (undian)
  date: string
  sess: number
  custs: Cust[]
  sel: Sel
  prep: { f: MenuId | null; paper: string | null }
  big: boolean
  streak: number // pelanggan beruntun (nada sfx naik selangkah; tidak ada angka kombo)
  pops: Pop[]
  give: { key: string; bq: Bq; t: number } | null // animasi serah terima (Putri pose hold → buket melayang)
  resting: boolean
  book: Book
  fest: boolean // lentera festival sesi ini sudah dinyalakan
  taps: number // ketukan sesi (bot tes: ≤3 per pelanggan)
}
const RUN0: Run = { on: false, t: 0, next: null, n: 0, date: '', sess: 0, custs: [], sel: null, prep: { f: null, paper: null }, big: false, streak: 0, pops: [], give: null, resting: false, book: null, fest: false, taps: 0 }
export const useShop = create<Run>(() => RUN0)
const R = () => useShop.getState()
const set = (p: Partial<Run> | ((r: Run) => Partial<Run>)) => useShop.setState(p)
let popId = 0
function pop(at: string, text: string, kind: Pop['kind']) {
  set((r) => ({ pops: [...r.pops.filter((p) => r.t - p.t < 3), { id: ++popId, at, text, kind, t: r.t }] }))
}

// ---------------------------------------------------------------------------------------------- simpanan toko
export const shopSave = (g = useGame.getState()): ShopSave => ({ ...SHOP0, ...g.shop?.[SHOP] })
const putShop = (p: Partial<ShopSave>) => useGame.setState((s) => ({ shop: { ...s.shop, [SHOP]: { ...SHOP0, ...s.shop?.[SHOP], ...p } } }))
export const levelNow = () => levelOf(shopSave().served)
export const shelfCap = () => shelfMax(levelNow())
/** menu yang terbuka: dari level toko + resep yang sudah pernah terbuka (tidak pernah hilang) */
export const openMenu = () => {
  const s = shopSave()
  const lvl = levelOf(s.served)
  return MENU.filter((m) => m.level <= lvl || s.recipes.includes(m.id))
}
export const papersOpen = () => PAPERS.filter((p) => p.level <= levelNow())
export const ribbonsOpen = () => RIBBONS.filter((p) => p.level <= levelNow())

/**
 * Resep yang terbuka disimpan permanen. Migrasi R13: pemain lama yang sudah melayani ≥10 pelanggan (level 2 di tabel
 * lama 0/10/25/50/90) sudah punya lavender: tetap terbuka walau level di tabel baru lebih rendah.
 */
export function syncRecipes() {
  const s = shopSave()
  const lvl = levelOf(s.served)
  const want = new Set(s.recipes)
  for (const m of MENU) if (m.level <= lvl) want.add(m.id)
  if (s.served >= 10) want.add('lavender')
  if (want.size !== s.recipes.length) putShop({ recipes: MENU.map((m) => m.id).filter((id) => want.has(id)) })
}

// ---------------------------------------------------------------------------------------------- buka / tutup
export function openShop(book: Book = null) {
  tickLapak()
  syncRecipes()
  const L = lp()
  const today = clock.today()
  const sess = L.sessDay === today ? L.sess + 1 : 1
  put({ sessDay: today, sess })
  set({ ...RUN0, on: true, date: today, sess, next: FIRST_ARRIVE, book })
}
export function closeShop() {
  set({ ...RUN0 })
}
/** tombol istirahat: semua pelanggan pamit tersenyum, tidak ada yang masuk lagi. Etalase & kemajuan utuh. */
export function rest() {
  set((r) => ({
    resting: true,
    next: null,
    sel: null,
    custs: r.custs.map((c, i) => (c.state === 'out' ? c : { ...c, state: 'out' as const, t0: r.t, line: BYE_LINES[i % BYE_LINES.length] })),
  }))
}
export const setBook = (book: Book) => set({ book })

// ---------------------------------------------------------------------------------------------- kedatangan
export const waitingOf = (r: Run = R()) => r.custs.filter((c) => c.state === 'in' || c.state === 'wait' || c.state === 'bench')
const standTaken = (r: Run) => new Set(r.custs.filter((c) => c.stand >= 0 && c.state !== 'out').map((c) => c.stand))
const seatTaken = (r: Run) => new Set(r.custs.filter((c) => c.seat >= 0 && c.state !== 'out').map((c) => c.seat))

function spawn(r: Run): Cust | null {
  const stands = standTaken(r)
  const stand = [1, 0, 2].find((i) => !stands.has(i))
  if (stand === undefined) return null
  const rng = rngOf(`toko-${SHOP}-${r.date}-${r.sess}-${r.n}`)
  const menu = openMenu()
  const here = new Set(r.custs.filter((c) => c.state !== 'out').map((c) => c.look))
  const regsHere = new Set(r.custs.filter((c) => c.state !== 'out' && c.reg).map((c) => c.reg))
  const base = { key: `${r.sess}-${r.n}`, stand, seat: -1, state: 'in' as const, t0: r.t }
  // janji kartu Kabar Desa ditepati: tamu hari ini selalu pelanggan pertama di sesi pertama
  if (r.n === 0 && r.sess === 1) {
    const v = visitorOf(r.date)
    const D = REGULARS[v]
    return { ...base, look: D.look, who: D.name, reg: v, want: D.fav, big: false, line: D.hello }
  }
  const free = REG_IDS.filter((id) => !regsHere.has(id))
  if (free.length && rng() < REG_SHARE) {
    const reg = pickOf(free, rng)
    const D = REGULARS[reg]
    const fav = rng() < 0.7
    return { ...base, look: D.look, who: D.name, reg, want: fav ? D.fav : null, big: rng() < 0.25, line: fav ? D.hello : pickOf(ANY_LINES, rng) }
  }
  const looks = WALKER_IDS.filter((id) => !here.has(id))
  const look = pickOf(looks.length ? looks : WALKER_IDS, rng)
  const want = rng() < 0.55 ? pickOf(menu, rng).id : null
  const line = want ? pickOf(WANT_LINES, rng).replace('{x}', menuOf(want).name.toLowerCase()) : pickOf(ANY_LINES, rng)
  const w = line.charAt(0).toUpperCase() + line.slice(1)
  return { ...base, look, who: 'Warga', reg: null, want, big: rng() < 0.3, line: w }
}

/** maju `dt` detik. Dipanggil adegan toko tiap frame (dt dibatasi) dan bot tes. Tidak ada yang bergantung jam dinding. */
export function tick(dt: number) {
  const r0 = R()
  if (!r0.on) return
  const t = r0.t + Math.min(Math.max(0, dt), 0.25)
  const shelf = lp().shelf
  let changed = false
  const seats = seatTaken(r0)
  let custs = r0.custs.flatMap((c): Cust[] => {
    const age = t - c.t0
    if (c.state === 'in' && age >= WALK_IN) return (changed = true), [{ ...c, state: 'wait', t0: t }]
    if (c.state === 'wait' && age >= THINK && !shelf.some((b) => fits(c, b)) && !(r0.sel?.kind === 'cust' && r0.sel.key === c.key)) {
      const seat = [0, 1, 2].find((i) => !seats.has(i)) ?? 0
      seats.add(seat)
      const k = c.key.length + c.look.length
      changed = true
      return [{ ...c, state: 'bench', t0: t, stand: -1, seat, line: WAIT_LINES[k % WAIT_LINES.length] }]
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
    else if (next === null) next = t + ARRIVE[0] + rngOf(`jeda-${r0.date}-${r0.sess}-${n}`)() * (ARRIVE[1] - ARRIVE[0])
    else if (t >= next) {
      const c = spawn({ ...r0, t, custs, n })
      if (c) {
        custs = [...custs, c]
        n++
        changed = true
        next = waiting + 1 >= MAX_WAITING ? null : t + ARRIVE[0] + rngOf(`jeda-${r0.date}-${r0.sess}-${n}`)() * (ARRIVE[1] - ARRIVE[0])
      }
    }
  }
  const sel = r0.sel?.kind === 'cust' && !custs.some((c) => c.key === (r0.sel as { key: string }).key && c.state !== 'out' && c.state !== 'happy') ? null : r0.sel
  set(changed || sel !== r0.sel ? { t, custs, next, n, sel } : { t, next, n })
}

// ---------------------------------------------------------------------------------------------- melayani
export const canServe = (c: Cust) => c.state === 'in' || c.state === 'wait' || c.state === 'bench'
export const fitIdx = (c: Cust) => lp().shelf.flatMap((b, i) => (fits(c, b) ? [i] : []))
export type TapResult =
  | { kind: 'select'; fits: number[] }
  | { kind: 'served'; pay: number }
  | { kind: 'none' } // barang belum ada: petunjuk lembut (ember yang cocok berpendar)
  | { kind: 'ignored' }

export function tapCust(key: string): TapResult {
  const r = R()
  const c = r.custs.find((x) => x.key === key)
  set({ taps: r.taps + 1 })
  if (!c || !canServe(c)) return { kind: 'ignored' }
  if (r.sel?.kind === 'shelf') {
    const b = lp().shelf[r.sel.i]
    if (b && fits(c, b)) return serve(key, r.sel.i)
  }
  const f = fitIdx(c)
  if (r.sel?.kind === 'cust' && r.sel.key === key) {
    set({ sel: null })
    return { kind: 'select', fits: [] }
  }
  set({ sel: { kind: 'cust', key } })
  if (!f.length) {
    // petunjuk: ember yang cocok disorot di meja rangkai (UI), tanpa kata "gagal"
    if (c.want) set({ prep: { f: openMenu().some((m) => m.id === c.want) ? c.want : r.prep.f, paper: null } })
    return { kind: 'none' }
  }
  return { kind: 'select', fits: f }
}

export function tapShelf(i: number): TapResult {
  const r = R()
  set({ taps: r.taps + 1 })
  const b = lp().shelf[i]
  if (!b) return { kind: 'ignored' }
  if (r.sel?.kind === 'cust') {
    const c = r.custs.find((x) => x.key === (r.sel as { key: string }).key)
    if (c && canServe(c) && fits(c, b)) return serve(c.key, i)
  }
  // hanya satu pelanggan yang cocok: langsung serahkan (1 ketukan)
  const who = r.custs.filter((c) => canServe(c) && fits(c, b))
  if (who.length === 1) return serve(who[0].key, i)
  set({ sel: r.sel?.kind === 'shelf' && r.sel.i === i ? null : { kind: 'shelf', i } })
  return { kind: 'select', fits: who.map((c) => r.custs.indexOf(c)) }
}

export interface Served {
  pay: number // 0 = batas jualan hari ini lewat → pop "+1 cap toko" (tanpa kata "penuh")
  card?: { reg: RegId; n: number; line?: string; gift?: string }
  level?: number // naik ke level ini
}
/** serahkan buket etalase ke pelanggan. Hanya bila cocok; tidak ada cara "gagal". */
export function serveRaw(key: string, i: number): Served | null {
  const r = R()
  const c = r.custs.find((x) => x.key === key)
  const L = lp()
  const b = L.shelf[i]
  if (!c || !canServe(c) || !b || !fits(c, b)) return null
  const pay = earnSale(priceOf(b, c))
  const s = shopSave()
  const regs = { ...s.regs }
  let card: Served['card']
  let seeds = L.seeds
  if (c.reg) {
    const before = regs[c.reg] ?? 0
    const n = Math.min(CAP_MAX, before + 1)
    regs[c.reg] = n
    card = { reg: c.reg, n }
    const k = CAP_AT.indexOf(n as (typeof CAP_AT)[number])
    if (n !== before && k >= 0) {
      card.line = REGULARS[c.reg].cap[k]
      const g = CAP_GIFT[n as keyof typeof CAP_GIFT]
      if (g === 'bibit') {
        seeds = addTo(seeds, 'lavender' as SeedId, 2)
        card.gift = '2 bibit lavender'
      } else {
        earnGift(g)
        card.gift = `${g} ✿`
      }
    }
  }
  const lvl0 = levelOf(s.served)
  const served = s.served + 1
  putShop({ served, regs })
  put({ shelf: L.shelf.filter((_, k) => k !== i), seeds, earned: L.earned + pay })
  const lvl = levelOf(served)
  if (lvl > lvl0) {
    ensurePlots()
    syncRecipes()
  }
  const k = (c.key.length * 7 + r.n) % THANKS_LINES.length
  set((x) => ({
    sel: null,
    streak: x.streak + 1,
    give: { key, bq: b, t: x.t },
    custs: x.custs.map((y) => (y.key === key ? { ...y, state: 'happy' as const, t0: x.t, got: b, line: c.reg && card?.line ? card.line : THANKS_LINES[k] } : y)),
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
  if (s.level) pop('putri', `Toko naik level ${s.level} · ${UNLOCKS[s.level]}`, 'level')
  return { kind: 'served', pay: s.pay }
}

// ---------------------------------------------------------------------------------------------- rangkai
// ember (bahan dasar tak terbatas) → kertas → pita → etalase. 3 ketukan per buket; jenis bunga tetap terpilih
// untuk buket berikutnya (2 ketukan). Tangkai kebun dipakai otomatis = buket ★ segar.
export function tapBucket(f: MenuId) {
  const r = R()
  set({ taps: r.taps + 1 })
  if (!openMenu().some((m) => m.id === f)) return false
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
export const freshOk = (f: MenuId, big: boolean) => menuOf(f).seed && (lp().barn[f as SeedId] ?? 0) >= STEMS[big ? 'besar' : 'kecil']
/** ketuk pita = buket jadi & masuk etalase. 'penuh' = etalase penuh (layani dulu, tanpa hukuman). */
export function tapRibbon(id: string): Bq | 'penuh' | null {
  const r = R()
  set({ taps: r.taps + 1 })
  const f = r.prep.f
  if (!f || !ribbonsOpen().some((p) => p.id === id)) return null
  const L = lp()
  if (L.shelf.length >= shelfCap()) {
    pop('etalase', 'etalase penuh · layani pelanggan dulu, ya', 'hint')
    return 'penuh'
  }
  const paper = r.prep.paper ?? 'krem'
  const fresh = freshOk(f, r.big)
  const bq: Bq = { f, big: r.big, stars: starsOf(f, paper, id), paper, ribbon: id, ...(fresh && { fresh: true }) }
  put({ shelf: [...L.shelf, bq], made: L.made + 1, ...(fresh && { barn: addTo(L.barn, f as SeedId, -STEMS[r.big ? 'besar' : 'kecil']) }) })
  set({ prep: { f, paper: null } })
  pop('etalase', `+1 ${menuOf(f).name.toLowerCase()} ${'★'.repeat(bq.stars)}${fresh ? ' · segar dari kebun' : ''}`, 'made')
  return bq
}

// ---------------------------------------------------------------------------------------------- dekor toko (Fase 4)
const dkey = (slot: string, opt: string) => `${slot}:${opt}`
export const decorOwned = (slot: string, opt: string, s = shopSave()) => {
  const o = SHOP_DECOR[SHOP].find((x) => x.id === slot)?.opts.find((x) => x.id === opt)
  return !!o && ((o.price === 0 && !o.level) || s.owned.includes(dkey(slot, opt)))
}
export const decorNow = (s = shopSave()) => Object.fromEntries(SHOP_DECOR[SHOP].map((sl) => [sl.id, decorPick(s.decor, sl)]))
/** beli (sekali) lalu langsung pasang. Ganti ke pilihan lain yang sudah dimiliki: gratis, tidak ada yang hilang. */
export function setShopDecor(slot: string, opt: string): 'ok' | 'kurang' | 'level' | 'tidak' {
  const sl = SHOP_DECOR[SHOP].find((x) => x.id === slot)
  const o = sl?.opts.find((x) => x.id === opt)
  if (!sl || !o) return 'tidak'
  const s = shopSave()
  if (!decorOwned(slot, opt, s)) {
    if (o.level && levelOf(s.served) < o.level) return 'level'
    if (o.price > 0 && !spend(o.price)) return 'kurang'
    putShop({ owned: [...s.owned, dkey(slot, opt)] })
  }
  putShop({ decor: { ...shopSave().decor, [slot]: opt } })
  return 'ok'
}

// hook bot tes (dev / build hooks)
if (HOOKS && !('__shop' in window)) Object.assign(window, { __shop: { useShop, openShop, closeShop, tick, tapCust, tapShelf, tapBucket, tapPaper, tapRibbon, toggleBig, rest, setShopDecor, shopSave, levelNow, waitingOf } })
