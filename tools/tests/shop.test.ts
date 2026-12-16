// Fase 3-4 cozy v2 — mesin Toko Bunga (shop.ts) + dekor toko. Jalankan: node tools/run-test.mjs shop
// Semua lewat fungsi game ASLI (shop.ts, lapak.ts, econ.ts, save.ts); hanya jam tanggal & waktu sesi yang dimajukan.
import { roll, SALE_FULL, SALE_SOFT, earnSpecial } from '../../src/econ'
import { lp, priceOf, put, startLapak } from '../../src/lapak'
import { ensureOrders } from '../../src/orders'
import { clock } from '../../src/rng'
import { itemsOf, progressOf, type Save } from '../../src/save'
import * as S from '../../src/shop'
import { ARRIVE, CAP_MAX, LEVELS, levelOf, MAX_WAITING, MENU, REGULARS, SHOP_DECOR, shelfMax, TOKO_LOOKS, WAIT_LINES, WALKER_IDS, type MenuId } from '../../src/shopData'
import { useGame, type Bq } from '../../src/store'
import { count, eq, ok } from './assert'

let today = '2026-12-16'
clock.today = () => today
const G = () => useGame.getState()
const R = () => S.useShop.getState()
function fresh(served = 0) {
  useGame.setState(useGame.getInitialState(), true)
  localStorage.clear()
  useGame.setState({ flags: ['concluded'], errand: 'done', mochi: 'home', phase: 'world' })
  startLapak()
  put({ served })
  roll(today)
}
/** majukan waktu sesi `sec` detik dengan langkah 0,25 dtk (sama dengan adegan 3D yang memanggil tick tiap frame) */
const run = (sec: number, each?: () => void) => {
  for (let i = 0; i < sec * 4; i++) {
    S.tick(0.25)
    each?.()
  }
}
const until = (cond: () => boolean, max = 120) => {
  for (let i = 0; i < max * 4 && !cond(); i++) S.tick(0.25)
  return cond()
}
const ready = () => S.waitingOf().filter((c) => c.state === 'wait' || c.state === 'bench')
/** rangkai lewat 3 ketukan (ember → kertas → pita), kertas & pita yang "pas" kalau match */
function make(f: MenuId, big = false, match = true): Bq | 'penuh' | null {
  const m = MENU.find((x) => x.id === f)!
  S.toggleBig(big)
  S.tapBucket(f)
  S.tapPaper(match ? m.match[0] : 'pink')
  return S.tapRibbon(match ? m.match[1] : 'merah')
}

// =====================================================================================================================
console.log('-- ritme: maks 3 menunggu, kedatangan 8-15 dtk, tanpa timer/kesabaran/pelanggan pergi')
{
  fresh()
  S.openShop()
  const arrivals: number[] = []
  let seen = 0
  let maxWaiting = 0
  let leftAlone = 0
  run(1800, () => {
    const r = R()
    if (r.n > seen) {
      arrivals.push(r.t)
      seen = r.n
    }
    maxWaiting = Math.max(maxWaiting, S.waitingOf().length)
    leftAlone += r.custs.filter((c) => c.state === 'out' || c.state === 'happy').length
  })
  ok(maxWaiting <= MAX_WAITING, `30 menit tanpa melayani: maks ${MAX_WAITING} menunggu`, maxWaiting)
  eq(S.waitingOf().length, 3, '3 pelanggan tetap menunggu setelah 30 menit (tidak ada yang pergi)')
  eq(arrivals.length, 3, 'kedatangan berhenti saat 3 menunggu')
  eq(leftAlone, 0, 'tidak ada pelanggan yang pergi/marah tanpa dilayani')
  const gaps = arrivals.slice(1).map((t, i) => t - arrivals[i])
  ok(gaps.every((g) => g >= ARRIVE[0] - 0.01 && g <= ARRIVE[1] + 0.3), `jeda kedatangan ${ARRIVE[0]}-${ARRIVE[1]} dtk`, gaps)
  ok(R().custs.every((c) => c.state === 'bench' && c.seat >= 0), 'etalase kosong → semua duduk di bangku', R().custs.map((c) => c.state))
  ok(R().custs.every((c) => WAIT_LINES.includes(c.line)), 'kalimat bangku menunggu yang ramah')
  ok(WAIT_LINES[0] === 'Aku tunggu ya, nggak buru-buru.', 'kalimat "aku tunggu ya, nggak buru-buru" ada')
  const keys = new Set(R().custs.flatMap((c) => Object.keys(c)))
  ok(!['patience', 'timer', 'mood', 'angry', 'deadline'].some((k) => keys.has(k)), 'tidak ada field kesabaran/timer di pelanggan', [...keys])
  eq(G().kelopak, 0, 'menunggu lama tidak mengurangi apa pun')
}

console.log('-- rangkai → etalase → serah terima (≤3 ketukan per pelanggan)')
{
  fresh()
  S.openShop()
  ok(until(() => ready().length > 0), 'pelanggan pertama datang')
  const c = ready()[0]
  ok(c.reg !== null, 'pelanggan pertama sesi pertama = tamu hari ini (pelanggan tetap)', c.who)
  const want = c.want ?? 'mawar'
  const t0 = R().taps
  const bq = make(want, c.big)
  eq(R().taps - t0, 3, 'rangkai = 3 ketukan (ember, kertas, pita)')
  ok(bq && bq !== 'penuh' && bq.stars === 3, 'kertas & pita pas = ★★★ (tip)', bq)
  eq(lp().shelf.length, 1, 'buket masuk etalase')
  const k0 = G().kelopak
  const s0 = S.shopSave().served
  const t1 = R().taps
  const a = S.tapCust(c.key)
  eq(a.kind, 'select', 'ketuk pelanggan → barang cocok berpendar')
  ok(a.kind === 'select' && a.fits.includes(0), 'slot 0 ditandai cocok', a)
  const b = S.tapShelf(0)
  eq(b.kind, 'served', 'ketuk barang yang berpendar → diserahkan')
  ok(R().taps - t1 <= 3, '≤3 ketukan untuk melayani', R().taps - t1)
  const after = R().custs.find((x) => x.key === c.key)!
  eq(after.state, 'happy', 'pelanggan senang memegang buket')
  ok(!!R().give && R().give!.key === c.key, 'animasi serah terima (Putri pose hold → buket melayang) dipicu')
  eq(lp().shelf.length, 0, 'buket keluar dari etalase')
  eq(S.shopSave().served, s0 + 1, 'pelanggan dilayani +1')
  const pay = G().kelopak - k0
  ok(pay >= 3 + 2 && pay <= 6 + 2 + 1, `bayar dasar + tip (${pay} ✿)`, pay)
  ok(R().pops.some((p) => p.kind === 'pay' && p.text === `+${pay} ✿`), 'pop +n ✿ di atas pelanggan')
  // 1 ketukan: hanya satu pelanggan cocok → ketuk buketnya langsung
  ok(until(() => ready().length > 0, 40), 'pelanggan berikutnya datang (8-15 dtk)')
  const c2 = ready()[0]
  make(c2.want ?? 'tulip', c2.big)
  const t2 = R().taps
  eq(S.tapShelf(lp().shelf.length - 1).kind, 'served', 'satu-satunya pelanggan cocok → 1 ketukan langsung diserahkan')
  eq(R().taps - t2, 1, '1 ketukan')
  run(5)
  ok(!R().custs.some((x) => x.key === c.key), 'pelanggan pamit setelah senang')
}

console.log('-- buket ★ segar dari tangkai kebun (+2 tip), bahan dasar tak terbatas')
{
  fresh()
  S.openShop()
  put({ barn: { mawar: 3 } })
  const b = make('mawar', false, false) as Bq
  ok(b.fresh === true, 'tangkai kebun dipakai → buket segar')
  eq(lp().barn.mawar ?? 0, 0, '3 tangkai kebun terpakai')
  const plain: Bq = { ...b, fresh: undefined }
  eq(priceOf(b) - priceOf(plain), 2, 'buket segar = +2 tip')
  // bahan dasar: etalase bisa diisi terus tanpa stok kebun
  put({ shelf: [] })
  let n = 0
  for (let i = 0; i < 20; i++) if (make('melati') !== 'penuh') n++
  eq(n, S.shelfCap(), `ember tak terbatas: etalase terisi penuh (${S.shelfCap()}) tanpa tangkai kebun`)
  eq(make('melati'), 'penuh', 'etalase penuh → petunjuk lembut, tidak ada hukuman')
}

console.log('-- istirahat: semua pamit tersenyum, etalase utuh, tidak ada yang masuk lagi')
{
  fresh()
  S.openShop()
  make('mawar')
  make('tulip')
  until(() => S.waitingOf().length >= 2, 60)
  const shelf = JSON.stringify(lp().shelf)
  S.rest()
  ok(R().custs.every((c) => c.state === 'out'), 'semua pelanggan pamit')
  run(60)
  eq(R().custs.length, 0, 'tidak ada pelanggan baru selama istirahat')
  eq(JSON.stringify(lp().shelf), shelf, 'etalase utuh')
  S.closeShop()
  S.openShop()
  eq(JSON.stringify(lp().shelf), shelf, 'buka lagi: etalase masih sama')
}

console.log('-- batas kelopak jualan: 100 penuh → ⅓ sampai +20 → "+1 cap toko" (tanpa "+0")')
{
  fresh()
  S.openShop()
  const k0 = G().kelopak
  let served = 0
  const pops: string[] = []
  for (let guard = 0; guard < 5000 && served < 60; guard++) {
    S.tick(0.25)
    for (const c of ready()) {
      if (!lp().shelf.some((b) => (!c.want || b.f === c.want) && (!c.big || b.big))) make(c.want ?? 'mawar', c.big)
      const i = lp().shelf.findIndex((b) => (!c.want || b.f === c.want) && (!c.big || b.big))
      S.useShop.setState({ sel: null })
      if (i >= 0 && S.tapCust(c.key).kind === 'select' && S.tapShelf(i).kind === 'served') served++
    }
    for (const p of R().pops) if (!pops.includes(`${p.id}|${p.text}`)) pops.push(`${p.id}|${p.text}`)
  }
  eq(served, 60, '60 pelanggan dilayani dalam satu hari')
  void k0
  // hanya kelopak dari JUALAN (pop "+n ✿"); hadiah kartu langganan cap 6/10 = hadiah terpisah, bukan jualan
  const got = pops.reduce((s, p) => s + (/\|\+(\d+) ✿$/.exec(p) ? Number(/\|\+(\d+) ✿$/.exec(p)![1]) : 0), 0)
  ok(got <= SALE_FULL + SALE_SOFT, `kelopak jualan ≤ ${SALE_FULL + SALE_SOFT}/hari`, got)
  ok(got >= SALE_FULL, `penuh sampai ${SALE_FULL}`, got)
  ok(pops.some((p) => p.endsWith('+1 cap toko')), 'setelah batas: pop "+1 cap toko"')
  ok(!pops.some((p) => /\+0\b/.test(p)), 'tidak pernah "+0"')
  ok(!pops.some((p) => /kantong|hari ini penuh|batas/i.test(p)), 'tidak ada teks batas/penuh untuk jualan')
  eq(S.shopSave().served, 60, 'pelanggan tetap dihitung untuk level walau kelopak 0')
}

console.log('-- level 1-10 dari pelanggan dilayani')
{
  eq(LEVELS, [0, 15, 40, 80, 140, 220, 320, 450, 600, 800], 'tabel level PLAN')
  eq(LEVELS.map(levelOf), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 'tepat di ambang = naik level')
  eq([14, 39, 799, 5000].map(levelOf), [1, 2, 9, 10], 'di bawah ambang & maks 10')
  eq([1, 2, 3, 6, 7, 10].map(shelfMax), [6, 6, 7, 7, 8, 8], 'etalase 6 → 7 (lv3) → 8 (lv7)')
  fresh(14)
  S.openShop()
  eq(S.levelNow(), 1, 'served 14 = level 1')
  eq(S.openMenu().map((m) => m.id), ['mawar', 'tulip', 'melati', 'matahari', 'lavender'], 'lavender tetap terbuka untuk pemain lama ≥10 (migrasi R13)')
  until(() => ready().length > 0)
  const c = ready()[0]
  make(c.want ?? 'mawar', c.big)
  S.tapCust(c.key)
  const r = S.serveRaw(c.key, lp().shelf.length - 1)
  eq(r?.level, 2, 'pelanggan ke-15 → naik level 2')
  fresh(800)
  eq(S.levelNow(), 10, 'served 800 = level 10')
  eq(S.openMenu().length, MENU.length, 'level 10: semua menu terbuka')
  S.openShop() // buka toko = resep yang terbuka dicatat permanen
  // resep tidak pernah hilang
  useGame.setState((s) => ({ shop: { ...s.shop, bunga: { ...s.shop.bunga!, served: 0 } } }))
  ok(S.openMenu().some((m) => m.id === 'kering'), 'resep yang sudah terbuka tetap ada')
}

console.log('-- kartu langganan: cap maks 10, hadiah 3/6/10 sekali')
{
  fresh()
  S.openShop()
  const reg = 'kakek' as const
  const k0 = G().kelopak
  let gifts = 0
  for (let i = 0; i < 14; i++) {
    const key = 'tes-' + i
    S.useShop.setState((r) => ({ custs: [...r.custs.filter((c) => c.state !== 'happy'), { key, look: REGULARS[reg].look, who: REGULARS[reg].name, reg, want: 'melati', big: false, line: '', stand: 0, seat: -1, state: 'wait', t0: r.t }] }))
    make('melati')
    const s = S.serveRaw(key, lp().shelf.length - 1)
    if (s?.card?.gift) gifts++
  }
  eq(S.shopSave().regs[reg], CAP_MAX, `14 kunjungan → kartu berhenti di ${CAP_MAX}`)
  eq(gifts, 3, 'hadiah di cap 3, 6, 10 (sekali masing-masing)')
  ok(G().kelopak - k0 >= 20 + 30, 'hadiah cap 6 (20 ✿) + cap 10 (30 ✿) masuk')
  ok((lp().seeds.lavender ?? 0) >= 2, 'hadiah cap 3 = 2 bibit lavender')
}

console.log('-- pelanggan: look tetap (12 + tetap), 35-45% pelanggan tetap')
{
  fresh(800)
  const looks = new Set<string>()
  let regs = 0
  let total = 0
  for (let day = 0; day < 40; day++) {
    today = `2027-01-${String(1 + (day % 28)).padStart(2, '0')}`
    S.openShop()
    for (let k = 0; k < 15; k++) {
      until(() => ready().length > 0, 30)
      const c = ready()[0]
      if (!c) break
      looks.add(c.look)
      total++
      if (c.reg) regs++
      // layani langsung lewat etalase buatan
      make(c.want ?? 'mawar', c.big)
      S.useShop.setState({ sel: null })
      S.serveRaw(c.key, lp().shelf.length - 1)
      put({ shelf: [] })
      run(4)
    }
    S.closeShop()
  }
  const allowed = new Set([...WALKER_IDS, ...Object.values(REGULARS).map((r) => r.look)])
  ok([...looks].every((l) => allowed.has(l)), 'semua look dari kumpulan tetap', [...looks].filter((l) => !allowed.has(l)))
  ok(WALKER_IDS.length === 12 && WALKER_IDS.every((id) => TOKO_LOOKS[id]), '12 look pelanggan lewat terdefinisi tetap')
  ok([...looks].filter((l) => l.startsWith('w')).length <= 12, 'tidak ada look baru di luar 12', looks.size)
  const share = regs / total
  ok(share >= 0.33 && share <= 0.47, `pelanggan tetap ${(share * 100).toFixed(0)}% dari ${total} kedatangan (target 35-45%)`, share)
  today = '2026-12-16'
}

console.log('-- dekor toko: 6 slot, 3-4 pilihan 80-400 ✿, beli = terpasang, tersimpan, masuk itemsOf, tidak ada yang hilang')
{
  fresh()
  const slots = SHOP_DECOR.bunga
  eq(slots.map((s) => s.id), ['papan', 'atap', 'lampu', 'vas', 'lantai', 'pajangan'], '6 slot')
  ok(slots.every((s) => { const n = s.opts.filter((o) => o.id !== s.def).length; return n >= 3 && n <= 4 }), '3-4 pilihan per slot (selain bawaan)')
  const prices = slots.flatMap((s) => s.opts.filter((o) => o.price > 0).map((o) => o.price))
  ok(Math.min(...prices) >= 80 && Math.max(...prices) <= 400, `harga ${Math.min(...prices)}-${Math.max(...prices)} ✿`)
  useGame.setState({ kelopak: 300 })
  eq(S.setShopDecor('papan', 'pita'), 'ok', 'beli papan pita 120')
  eq(G().kelopak, 180, 'kelopak terpotong sekali')
  eq(S.shopSave().decor.papan, 'pita', 'langsung terpasang (shop.bunga.decor)')
  ok(S.shopSave().owned.includes('papan:pita'), 'tercatat dimiliki')
  eq(S.setShopDecor('lampu', 'kristal'), 'kurang', '320 > 180 → "kurang"')
  eq(G().kelopak, 180, 'saldo tidak berubah & tidak negatif')
  eq(S.setShopDecor('papan', 'emas'), 'level', 'papan emas terkunci sampai level 9')
  eq(S.setShopDecor('papan', 'kayu'), 'ok', 'kembali ke bawaan gratis')
  eq(S.setShopDecor('papan', 'pita'), 'ok', 'pasang lagi yang sudah dimiliki')
  eq(G().kelopak, 180, 'pasang ulang gratis (tidak ada yang hilang)')
  const save: Save = { v: 2, at: 0, keys: { 'opb-v2': JSON.stringify({ state: G(), version: 0 }) } } as unknown as Save
  const items = itemsOf(progressOf(save))
  ok(items.has('toko-bunga-dekor:papan:pita'), 'dekor terpasang masuk itemsOf', [...items].filter((x) => x.startsWith('toko')))
  ok(items.has('toko-bunga-milik:papan:pita'), 'dekor dimiliki masuk itemsOf')
  // simpanan: dekor bertahan setelah persist → rehidrasi
  const raw = localStorage.getItem('opb-v2')
  ok(!!raw && JSON.parse(raw).state.shop.bunga.decor.papan === 'pita', 'tersimpan di localStorage (shop.bunga.decor)')
}

console.log('-- pesanan khusus Bu Melati: maks 1/hari dibayar penuh, tidak kedaluwarsa')
{
  fresh()
  ensureOrders()
  const o = G().orders.melati
  ok(!!o, 'pesanan Bu Melati ada')
  const a = earnSpecial('bunga', 3)
  const b = earnSpecial('bunga', 3)
  eq(a, 40, 'pesanan khusus pertama hari ini dibayar penuh (★★★ = 40)')
  ok(b < 10, 'pesanan kedua hari yang sama = harga jual biasa', b)
  today = '2027-03-01'
  ensureOrders()
  eq(G().orders.melati, o, 'berbulan-bulan kemudian pesanan yang sama masih menunggu (tidak kedaluwarsa)')
  roll(today)
  eq(earnSpecial('bunga', 1), 25, 'hari baru: dibayar penuh lagi')
  today = '2026-12-16'
}

console.log(`   (${count()} asersi di berkas ini & sebelumnya)`)
