// Fase 5a cozy v2 — Toko Roti di mesin toko yang sama (shop.ts) + verba oven. Jalankan: node tools/run-test.mjs roti
// Semua lewat fungsi game ASLI (shop.ts, lapak.ts, econ.ts, save.ts); hanya jam tanggal & waktu sesi yang dimajukan.
import { roll, SALE_FULL, SALE_SOFT, earnSpecial } from '../../src/econ'
import { harvest, lp, put, startLapak } from '../../src/lapak'
import { clock } from '../../src/rng'
import { checkSave, itemsOf, progressOf, type Save } from '../../src/save'
import * as S from '../../src/shop'
import { BAKE_SEC, CAP_MAX, LEVELS, levelOf, MAX_WAITING, OVEN_SLOTS, ROTI_DECOR, ROTI_MENU, ROTI_REGULARS, rotiOf, SHOP_DECOR, TOKO_LOOKS, WALKER_IDS, type RotiId } from '../../src/shopData'
import { useGame } from '../../src/store'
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
  useGame.setState((s) => ({ shop: { ...s.shop, roti: { served, regs: {}, decor: {}, owned: [], recipes: [] } } }))
  roll(today)
}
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
const stock = () => S.shelfOf('roti')
/** panggang lewat oven: adonan → 20 dtk → pindah ke etalase (dengan taburan) */
function bakeOne(f: RotiId, top: '' | 'keju' | 'cokelat' | 'meses' | 'kelapa' = '') {
  S.setTop(top)
  const i = S.tapDough(f)
  if (i === false) return null
  run(BAKE_SEC + 0.5)
  return S.tapOven(i)
}

// =====================================================================================================================
console.log('-- Toko Roti: mesin yang sama, menu & pelanggan tetap sendiri')
{
  fresh()
  S.openShop(null, 'roti')
  eq(R().shop, 'roti', 'toko yang dibuka = roti')
  eq(S.openMenu().map((m) => m.id), ['sobek', 'tawar'], 'level 1: roti sobek & roti tawar')
  ok(until(() => ready().length > 0), 'pelanggan pertama datang')
  const c = ready()[0]
  ok(!!c.reg && c.reg in ROTI_REGULARS, 'pelanggan pertama sesi = pelanggan tetap Toko Roti', c.who)
  eq(Object.values(ROTI_REGULARS).map((r) => r.name), ['Pak Roti', 'Bu Melati', 'Mbak Sekar', 'Pak Pos'], '4 pelanggan tetap: Pak Roti, Bu Melati, Mbak Sekar, Pak Pos')
  eq(ROTI_MENU.map((m) => m.id), ['sobek', 'tawar', 'donat', 'croissant', 'pandan', 'abon', 'lapis', 'klepon', 'onde'], 'menu roti sobek, tawar → donat, croissant, bolu pandan, roti abon, kue lapis, klepon, onde-onde')
  ok(ROTI_MENU.every((m, i) => i === 0 || m.level >= ROTI_MENU[i - 1].level), 'menu terbuka bertahap per level')
}

console.log('-- oven: 4 slot, matang 20 dtk, TIDAK bisa gosong, matang tetap hangat selamanya')
{
  fresh()
  S.openShop(null, 'roti')
  const slots = [S.tapDough('sobek'), S.tapDough('tawar'), S.tapDough('sobek'), S.tapDough('tawar')]
  eq(slots, [0, 1, 2, 3], '4 adonan masuk 4 slot')
  eq(S.tapDough('sobek'), false, 'slot ke-5 tidak ada (oven penuh = petunjuk lembut, tidak ada hukuman)')
  eq(S.tapOven(0), 'belum', 'belum matang: tetap di oven')
  run(BAKE_SEC - 1)
  eq(S.ovenLive()[0]!.left > 0, true, '19 dtk: belum matang')
  run(1.25)
  ok(S.ovenLive().every((x) => x && x.left === 0), '20 dtk: semua matang')
  const snap = JSON.stringify(S.ovenOf())
  run(3600) // satu jam di toko tanpa disentuh
  eq(JSON.stringify(S.ovenOf()), snap, '1 jam kemudian: roti sama persis (tidak gosong, tidak berubah)')
  const keys = new Set(S.ovenOf().flatMap((x) => (x ? Object.keys(x) : [])))
  ok(!['burnt', 'gosong', 'burn', 'over', 'cold', 'stale'].some((k) => keys.has(k)), 'tidak ada field gosong/dingin/basi', [...keys])
  // keluar toko & hari berganti: tetap hangat & matang
  S.closeShop()
  today = '2027-02-01'
  S.openShop(null, 'roti')
  ok(S.ovenLive().every((x) => x && x.left === 0 && x.f), 'keluar toko + 2 bulan: roti masih di oven, matang & hangat')
  const b = S.tapOven(0)
  ok(!!b && typeof b === 'object' && b.f === 'sobek', 'ketuk slot matang → pindah ke etalase', b)
  eq(stock().length, 1, 'etalase 1 roti')
  ok(S.ovenLive()[0] === null, 'slot kosong lagi')
  today = '2026-12-16'
}

console.log('-- oven: hitung mundur tidak menulis simpanan tiap frame; keluar di tengah panggang = lanjut, tidak hilang')
{
  fresh()
  S.openShop(null, 'roti')
  S.tapDough('tawar')
  let writes = 0
  const un = useGame.subscribe(() => writes++)
  run(5)
  un()
  ok(writes <= 2, `5 dtk memanggang: ${writes} tulis simpanan (bukan 20 per dtk)`, writes)
  S.closeShop()
  const left = S.ovenOf()[0]!.left
  ok(left > 14 && left < 15.5, `keluar: sisa ${left.toFixed(1)} dtk tercatat`, left)
  S.openShop(null, 'roti')
  run(left + 0.25)
  ok(S.ovenLive()[0]!.left === 0, 'buka lagi: lanjut memanggang lalu matang')
}

console.log('-- taburan & tepung kincir: tip; layani ≤3 ketukan')
{
  fresh()
  S.openShop(null, 'roti')
  const plain = bakeOne('sobek') as ReturnType<typeof S.tapOven>
  ok(plain && typeof plain === 'object' && plain.stars === 1 && !plain.fresh, 'polos = ★', plain)
  const pas = bakeOne('sobek', rotiOf('sobek').top)
  ok(pas && typeof pas === 'object' && pas.stars === 3, 'taburan pas menurut Pak Roti = ★★★', pas)
  const lain = bakeOne('tawar', 'meses')
  ok(lain && typeof lain === 'object' && lain.stars === 2, 'taburan lain = ★★', lain)
  ok(S.priceItem(pas as never) - S.priceItem(plain as never) === 2, 'tip ★★★ = +2')
  // tepung kincir dari panen kebun
  const f0 = S.flourOf()
  put({ plots: lp().plots.map((p, i) => (i === 0 ? { s: 'mawar', g: 9, w: '' } : p)) })
  harvest(0)
  eq(S.flourOf(), f0 + 1, 'panen 1 petak = +1 sak tepung kincir (Mbak Sekar menggiling di kincir)')
  const fr = bakeOne('tawar')
  ok(fr && typeof fr === 'object' && fr.fresh === true, 'tepung kincir → roti ★ segar', fr)
  eq(S.flourOf(), f0, 'satu sak terpakai')
  eq(S.priceItem(fr as never) - S.priceItem({ ...(fr as object), fresh: undefined } as never), 2, 'roti segar = +2 tip')
  // bahan dasar tak terbatas: tanpa tepung tetap bisa memanggang terus
  eq(S.flourOf(), 0, 'tepung habis')
  let n = 0
  for (let i = 0; i < 12; i++) if (bakeOne('sobek') && typeof S.shelfOf('roti').at(-1) === 'object') n++
  eq(stock().length, S.shelfCap('roti'), `adonan tak terbatas: etalase terisi penuh (${S.shelfCap('roti')})`)
  void n
  // layani
  S.useShop.setState({ custs: [] })
  ok(until(() => ready().length > 0, 40), 'pelanggan datang')
  const c = ready()[0]
  if (c.want) {
    S.useShop.setState({ custs: [{ ...c, want: 'sobek', top: undefined }] })
  }
  const t1 = R().taps
  const a = S.tapCust(c.key)
  const r = a.kind === 'select' && a.fits.length ? S.tapShelf(a.fits[0]) : a
  eq(r.kind, 'served', 'ketuk pelanggan → ketuk roti berpendar → diserahkan')
  ok(R().taps - t1 <= 3, '≤3 ketukan', R().taps - t1)
  eq(S.shopSave(undefined, 'roti').served, 1, 'pelanggan dilayani tercatat di shop.roti')
  eq(S.shopSave(undefined, 'bunga').served, 0, 'Toko Bunga tidak ikut bertambah')
}

console.log('-- permintaan taburan: hanya roti bertabur itu yang cocok; tanpa timer, menunggu di bangku')
{
  fresh(800)
  S.openShop(null, 'roti')
  S.useShop.setState((x) => ({ custs: [{ key: 'tes', look: 'w1', who: 'Warga', reg: null, want: 'donat', big: false, top: 'meses', line: '', stand: 1, seat: -1, state: 'wait', t0: x.t }], next: null }))
  bakeOne('donat', 'keju')
  eq(S.fitIdx(R().custs[0]).length, 0, 'donat keju tidak cocok untuk "donat pakai meses"')
  S.tapCust('tes')
  eq(R().top, 'meses', 'ketuk pelanggan = taburan yang diminta langsung terpilih (petunjuk)')
  run(10)
  eq(R().custs[0].state, 'bench', 'belum ada → duduk di bangku menunggu (tidak pergi)')
  bakeOne('donat', 'meses')
  eq(S.fitIdx(R().custs[0]).length, 1, 'donat meses cocok')
}

console.log('-- ritme toko roti: maks 3 menunggu, look tetap 12 + pelanggan tetap')
{
  fresh(800)
  S.openShop(null, 'roti')
  let maxWaiting = 0
  run(1200, () => (maxWaiting = Math.max(maxWaiting, S.waitingOf().length)))
  ok(maxWaiting <= MAX_WAITING, `20 menit tanpa melayani: maks ${MAX_WAITING} menunggu`, maxWaiting)
  eq(S.waitingOf().length, 3, '3 tetap menunggu (tidak ada yang pergi)')
  const looks = new Set<string>()
  let regs = 0
  let total = 0
  for (let day = 0; day < 30; day++) {
    today = `2027-01-${String(1 + (day % 28)).padStart(2, '0')}`
    S.openShop(null, 'roti')
    for (let k = 0; k < 12; k++) {
      until(() => ready().length > 0, 30)
      const c = ready()[0]
      if (!c) break
      looks.add(c.look)
      total++
      if (c.reg) regs++
      S.useShop.setState((x) => ({ custs: x.custs.map((y) => (y.key === c.key ? { ...y, state: 'out' as const, t0: x.t } : y)) }))
      run(3)
    }
    S.closeShop()
  }
  const allowed = new Set([...WALKER_IDS, ...Object.values(ROTI_REGULARS).map((r) => r.look)])
  ok([...looks].every((l) => allowed.has(l)), 'semua look dari 12 look tetap + look tokoh cerita (tanpa warna acak)', [...looks].filter((l) => !allowed.has(l)))
  ok(Object.values(ROTI_REGULARS).every((r) => !(r.look in TOKO_LOOKS)), 'pelanggan tetap roti memakai look cerita yang sudah dipin (bukan look baru)')
  const share = regs / total
  ok(share >= 0.33 && share <= 0.52, `pelanggan tetap ${(share * 100).toFixed(0)}% (pertama tiap sesi selalu pelanggan tetap)`, share)
  today = '2026-12-16'
}

console.log('-- batas kelopak jualan GABUNGAN Bunga + Roti (tidak dobel)')
{
  fresh(800)
  put({ served: 800 })
  let pops: string[] = []
  const grab = () => {
    for (const p of R().pops) if (!pops.includes(`${p.id}|${p.text}`)) pops.push(`${p.id}|${p.text}`)
  }
  const serveN = (shop: 'bunga' | 'roti', n: number) => {
    S.openShop(null, shop)
    let served = 0
    for (let guard = 0; guard < 8000 && served < n; guard++) {
      S.tick(0.25)
      for (const c of ready()) {
        const want = { ...c, want: c.want, top: undefined }
        S.useShop.setState((x) => ({ custs: x.custs.map((y) => (y.key === c.key ? want : y)) }))
        let i = S.shelfOf(shop).findIndex((b) => S.fitsItem(want, b))
        if (i < 0) {
          if (shop === 'roti') {
            S.setTop('')
            const k = S.tapDough((c.want as RotiId) ?? 'sobek')
            if (k !== false) {
              run(BAKE_SEC + 0.25)
              S.tapOven(k)
            }
          } else {
            S.toggleBig(c.big)
            S.tapBucket((c.want as never) ?? 'mawar')
            S.tapPaper('krem')
            S.tapRibbon('merah')
          }
          i = S.shelfOf(shop).findIndex((b) => S.fitsItem(want, b))
        }
        S.useShop.setState({ sel: null })
        if (i >= 0 && S.serveRaw(c.key, i)) served++
      }
      grab()
    }
    S.closeShop()
    return served
  }
  const k0 = G().kelopak
  const a = serveN('bunga', 18)
  const midSold = G().wallet.sold
  const b = serveN('roti', 40)
  pops = []
  eq(a + b, 58, '18 pelanggan Bunga + 40 Roti dilayani di hari yang sama')
  const w = G().wallet
  ok(w.sold <= SALE_FULL && w.soft <= SALE_SOFT, `dompet harian satu: penuh ${w.sold}/${SALE_FULL} + ⅓ ${w.soft}/${SALE_SOFT}`, w)
  ok(midSold > 0 && w.sold > midSold, 'Toko Roti meneruskan batas yang sudah dipakai Toko Bunga (bukan batas baru)', [midSold, w.sold])
  const got = G().kelopak - k0
  // jualan saja (hadiah kartu langganan cap 6/10 = hadiah terpisah, di luar batas jualan)
  ok(got - (w.sold + w.soft) <= 30 + 20 + 30 + 20, 'selisih hanya hadiah kartu langganan')
  ok(w.sold + w.soft <= SALE_FULL + SALE_SOFT, `total jualan dua toko ≤ ${SALE_FULL + SALE_SOFT} ✿/hari (tidak dobel)`, w.sold + w.soft)
  // pesanan khusus Roti ikut batas jualan yang sama, maks 1/hari dibayar penuh, per toko
  today = '2026-12-17'
  roll(today)
  eq(earnSpecial('roti', 3), 40, 'pesanan khusus Pak Roti pertama hari ini dibayar penuh')
  ok(earnSpecial('roti', 3) < 10, 'pesanan khusus Pak Roti kedua = harga jual biasa')
  eq(earnSpecial('bunga', 1), 25, 'Bu Melati tetap dapat 1 pesanan penuh sendiri (per toko)')
  ok(G().wallet.sold <= G().wallet.cap, 'pesanan khusus masuk batas jualan yang sama', G().wallet)
  today = '2026-12-16'
}

console.log('-- level 1-10 & kartu langganan 10 cap per toko (terpisah dari Toko Bunga)')
{
  eq(LEVELS.map(levelOf), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 'tabel level sama')
  fresh(14)
  S.openShop(null, 'roti')
  eq(S.levelNow(), 1, 'roti served 14 = level 1')
  S.useShop.setState((x) => ({ custs: [{ key: 'x', look: 'w2', who: 'Warga', reg: null, want: null, big: false, line: '', stand: 1, seat: -1, state: 'wait', t0: x.t }], next: null }))
  bakeOne('sobek')
  eq(S.serveRaw('x', 0)?.level, 2, 'pelanggan ke-15 → Toko Roti naik level 2')
  ok(S.openMenu().some((m) => m.id === 'donat'), 'level 2: donat terbuka')
  eq(S.levelNow('bunga'), 1, 'level Toko Bunga tidak ikut naik')
  fresh(800)
  S.openShop(null, 'roti')
  eq(S.openMenu().length, ROTI_MENU.length, 'level 10: semua menu roti terbuka')
  useGame.setState((s) => ({ shop: { ...s.shop, roti: { ...s.shop.roti!, served: 0 } } }))
  ok(S.openMenu().some((m) => m.id === 'onde'), 'resep yang sudah terbuka tidak pernah hilang')
  // kartu langganan
  fresh()
  S.openShop(null, 'roti')
  let gifts = 0
  const giftText: string[] = []
  const k0 = G().kelopak
  for (let i = 0; i < 14; i++) {
    const key = 'r' + i
    S.useShop.setState((x) => ({ custs: [{ key, look: 'roti', who: 'Pak Roti', reg: 'pakroti', want: 'tawar', big: false, line: '', stand: 0, seat: -1, state: 'wait', t0: x.t }], next: null }))
    bakeOne('tawar')
    const s = S.serveRaw(key, stock().length - 1)
    if (s?.card?.gift) {
      gifts++
      giftText.push(s.card.gift)
    }
  }
  eq(S.shopSave(undefined, 'roti').regs.pakroti, CAP_MAX, `kartu Pak Roti berhenti di ${CAP_MAX}`)
  eq(gifts, 3, 'hadiah di cap 3, 6, 10 sekali')
  eq(giftText, ['2 sak tepung kincir', '20 ✿', '30 ✿'], 'cap 3 = 2 sak tepung kincir (langsung terpakai jadi roti ★), cap 6/10 = ✿')
  ok(G().kelopak - k0 >= 50, 'cap 6 (20 ✿) + cap 10 (30 ✿)')
  eq(Object.keys(S.shopSave(undefined, 'bunga').regs).length, 0, 'kartu Toko Bunga tidak tersentuh')
}

console.log('-- dekor Toko Roti: 6 slot, 3-4 pilihan 80-400, shop.roti.decor, masuk itemsOf')
{
  fresh()
  eq(SHOP_DECOR.roti, ROTI_DECOR, 'SHOP_DECOR.roti terpasang')
  eq(ROTI_DECOR.map((s) => s.id), ['papan', 'atap', 'lampu', 'vas', 'lantai', 'pajangan'], '6 slot: papan nama, tirai/atap, lampu, pot/vas, lantai, pajangan')
  ok(ROTI_DECOR.every((s) => { const n = s.opts.filter((o) => o.id !== s.def).length; return n >= 3 && n <= 4 }), '3-4 pilihan per slot')
  const prices = ROTI_DECOR.flatMap((s) => s.opts.filter((o) => o.price > 0).map((o) => o.price))
  ok(Math.min(...prices) >= 80 && Math.max(...prices) <= 400, `harga ${Math.min(...prices)}-${Math.max(...prices)} ✿`)
  useGame.setState({ kelopak: 500 })
  S.openShop(null, 'roti')
  eq(S.setShopDecor('lantai', 'bata'), 'ok', 'beli lantai bata (160)')
  eq(G().kelopak, 340, 'kelopak terpotong sekali')
  eq(S.shopSave(undefined, 'roti').decor.lantai, 'bata', 'langsung terpasang di shop.roti.decor')
  eq(S.shopSave(undefined, 'bunga').decor.lantai, undefined, 'Toko Bunga tidak berubah')
  eq(S.setShopDecor('papan', 'emas'), 'level', 'papan emas terkunci sampai level 9')
  eq(S.setShopDecor('lantai', 'papan'), 'ok', 'kembali ke bawaan gratis')
  eq(S.setShopDecor('lantai', 'bata'), 'ok', 'pasang lagi gratis')
  eq(G().kelopak, 340, 'tidak ada biaya ulang')
  const save: Save = { v: 2, at: 0, keys: { 'opb-v2': JSON.stringify({ state: G(), version: 0 }) } } as unknown as Save
  const items = itemsOf(progressOf(save))
  ok(items.has('toko-roti-dekor:lantai:bata'), 'dekor roti terpasang masuk itemsOf')
  ok(items.has('toko-roti-milik:lantai:bata'), 'dekor roti dimiliki masuk itemsOf')
  ok([...items].some((x) => x.startsWith('toko-roti-resep:')), 'resep roti masuk itemsOf')
  // simpanan roti (etalase, oven, tepung) lolos validasi impor
  bakeOne('sobek')
  S.tapDough('tawar')
  S.closeShop()
  let valid = true
  try {
    checkSave({ app: 'desa-kecil', v: 2, at: 0, keys: { 'opb-v2': JSON.stringify({ state: G(), version: 0 }) } })
  } catch {
    valid = false
  }
  ok(valid, 'simpanan berisi etalase + oven roti lolos validasi impor')
  let bad = false
  try {
    const st = { ...G(), shop: { ...G().shop, roti: { ...G().shop.roti!, oven: [{ f: 'pizza', fresh: false, left: 1 }] } } }
    checkSave({ app: 'desa-kecil', v: 2, at: 0, keys: { 'opb-v2': JSON.stringify({ state: st, version: 0 }) } })
  } catch {
    bad = true
  }
  ok(bad, 'oven berisi barang asing ditolak validasi')
  eq(OVEN_SLOTS, 4, 'oven 4 slot')
}

console.log(`   (${count()} asersi di berkas ini & sebelumnya)`)
