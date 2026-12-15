// Fase 2 cozy v2 — dompet kelopak versi selamat grill + bot simulasi 30 hari, 3 persona.
// Jalankan: node tools/run-test.mjs econ
// Semua angka lewat fungsi game ASLI (econ.ts, daily.ts, lapak.ts, decor.ts); hanya jam & pilihan pemain yang dipalsukan.
import kepingJson from '../fixtures/save-keping-besar.json'
import { useBanner } from '../../src/banner'
import { ensureDaily, markPlayDay, progress } from '../../src/daily'
import { owns, setDecor, SLOTS } from '../../src/decor'
import { BANK_MAX, BONUS_FULL, BONUS_SOFT, CARRY_MAX, CHEST, DAY_MAX, earnBonus, earnMission, earnSale, earnSpecial, MISSION, OPENER, roll, SALE_FULL, SALE_SOFT, walletTick } from '../../src/econ'
import { buySeed, priceOf, seedStock, startLapak, tickLapak } from '../../src/lapak'
import { WALLET0 } from '../../src/migrate'
import { clock, rngOf, type Rng } from '../../src/rng'
import { checkSave, type Save } from '../../src/save'
import { useGame, type Bq, type SeedId } from '../../src/store'
import { useToast } from '../../src/toast'
import { eq, ok } from './assert'

// timer dipercepat: antrean banner (3,2 dtk per item) & toast langsung jalan, supaya semua teks bisa diperiksa
globalThis.setTimeout = ((f: () => void) => (queueMicrotask(f), 0)) as unknown as typeof setTimeout
const flush = () => new Promise<void>((r) => setImmediate(r))

let today = '2026-12-16'
clock.today = () => today
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10)
const G = () => useGame.getState()

// semua teks yang muncul ke pemain (toast + banner) dicatat untuk cek aturan cozy
const shown: string[] = []
useToast.subscribe((s) => s.msg && shown.push(s.msg))
useBanner.subscribe((s) => s.item && shown.push(`${s.item.title} ${s.item.sub}`))

function fresh(concluded = true) {
  useGame.setState(useGame.getInitialState(), true)
  localStorage.clear()
  if (concluded) useGame.setState({ flags: ['concluded'], errand: 'done', mochi: 'home', phase: 'world' })
}
const nonNeg = (o: unknown, path = ''): string | null => {
  if (typeof o === 'number') return o >= 0 && Number.isFinite(o) ? null : path
  if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) {
    const bad = nonNeg(v, `${path}.${k}`)
    if (bad) return bad
  }
  return null
}

// =====================================================================================================================
console.log('-- unit: batas jualan lunak (100 penuh → ⅓ sampai +20 → 0, tanpa "+0")')
{
  fresh()
  roll(today)
  let sum = 0
  for (let i = 0; i < 20; i++) sum += earnSale(5)
  eq(sum, SALE_FULL, '20 pelanggan × 5 = 100 penuh')
  let soft = 0
  for (let i = 0; i < 30; i++) soft += earnSale(6)
  eq(soft, SALE_SOFT, '30 pelanggan berikutnya (180 nominal) → hanya +20 (⅓ sampai batas)')
  eq(earnSale(6), 0, 'setelah itu 0 (UI menampilkan "+1 cap toko")')
  eq(G().wallet.got, 120, 'wallet.got 120')
}
console.log('-- unit: sisa batas terbawa maks +100')
{
  fresh()
  roll(today)
  earnSale(40)
  today = addDays(today, 1)
  roll(today)
  eq(G().wallet.cap, 160, 'kemarin jual 40 → batas hari ini 100 + 60')
  today = addDays(today, 3) // absen 2 hari penuh
  roll(today)
  eq(G().wallet.cap, SALE_FULL + CARRY_MAX, 'absen ≥1 hari → batas 200 (maks +100)')
  let s = 0
  for (let i = 0; i < 60; i++) s += earnSale(6)
  eq(s, 220, 'hari dengan batas 200: 200 penuh + 20 lunak')
  const back = G().wallet
  today = addDays(today, -2) // jam dimundurkan
  roll(today)
  eq(G().wallet, back, 'jam mundur: dompet diam')
  today = addDays(today, 2)
}
console.log('-- unit: pesanan khusus ikut batas jualan, 1/toko/hari dibayar penuh')
{
  fresh()
  roll(today)
  eq(earnSpecial('roti', 1), 25, 'roti ★: 25')
  eq(earnSpecial('roti', 3), 7, 'pesanan roti kedua hari yang sama: harga jual biasa (5+2)')
  eq(earnSpecial('bunga', 3), 40, 'bunga ★★★: 40')
  eq(G().wallet.sold, 72, 'semua masuk hitungan batas jualan')
}
console.log('-- unit: kantong bonus lunak 40 → ⅓ sampai +10')
{
  fresh()
  roll(today)
  let b = 0
  for (let i = 0; i < 4; i++) b += earnBonus(10)
  eq(b, BONUS_FULL, '4 × 10 = 40 penuh')
  let s = 0
  for (let i = 0; i < 6; i++) s += earnBonus(10)
  eq(s, BONUS_SOFT, '6 × 10 berikutnya → +10 saja (⅓)')
  eq(earnBonus(10), 0, 'lalu 0, diam')
}
console.log('-- unit: misi 15, terbawa maks 45 (2× sehari), peti di 2/3')
{
  fresh()
  ensureDaily()
  const d0 = G().daily
  ok(d0.ids.length === 3, '3 misi hari ini', d0.ids)
  progress(d0.ids[0], 99)
  eq(G().kelopak, MISSION, 'misi 1 → 15')
  ok(!G().daily.chest, 'peti belum (1/3)')
  progress(d0.ids[1], 99)
  ok(G().daily.chest, 'peti terbuka di 2/3')
  eq(G().kelopak, MISSION * 2 + CHEST, '2 misi + peti = 55')
  progress(d0.ids[2], 99)
  eq(G().kelopak, MISSION * 3 + CHEST, 'misi ke-3 tetap 15 (total 70, peti tidak dobel)')
  today = addDays(today, 1)
  ensureDaily()
  eq(G().wallet.bank, 0, 'kemarin semua selesai → tidak ada yang terbawa')
  today = addDays(today, 1) // hari ini tidak menyelesaikan misi apa pun
  ensureDaily()
  today = addDays(today, 1)
  ensureDaily()
  eq(G().wallet.bank, BANK_MAX, 'kemarin 0/3 → 45 terbawa')
  const before = G().kelopak
  eq(earnMission(), 30, 'misi hari ini: 15 + 15 terbawa')
  eq(earnMission() + earnMission(), 60, 'dua misi berikutnya juga ×2')
  eq(G().wallet.bank, 0, 'bank habis')
  eq(earnMission(), 15, 'lalu kembali 15')
  ok(G().kelopak - before === 105, 'tidak pernah lebih dari 2× per misi')
  today = addDays(today, 20)
  ensureDaily()
  eq(G().wallet.bank, BANK_MAX, 'absen 20 hari → tetap maks 45 (tidak menumpuk)')
}
console.log('-- unit: misi arcade = "main 1 ronde", bibit gratis')
{
  fresh()
  ensureDaily()
  ok(!/lewati skor/.test(JSON.stringify(G().daily)) && !shown.some((m) => /lewati skor/.test(m)), 'tidak ada target "lewati skor"')
  startLapak()
  const k0 = G().kelopak
  ok(buySeed('mawar'), 'ambil bibit mawar')
  eq(G().kelopak, k0, 'bibit gratis: kelopak tidak berkurang')
  while (buySeed('tulip'));
  eq(G().lapak.seeds.tulip, seedStock(), `stok bibit per jenis dibatasi jumlah petak (${seedStock()})`)
}
console.log('-- unit: pembuka 200 lewat surat keesokan hari setelah tamat, bukan saat ending')
{
  fresh(false)
  useGame.setState({ phase: 'end' })
  walletTick()
  useGame.setState({ flags: ['concluded'] })
  walletTick()
  eq(G().kelopak, 0, 'hari tamat: belum ada kelopak')
  ok(G().wallet.openDay === today, 'tanggal tamat dicatat')
  today = addDays(today, 1)
  useGame.setState({ phase: 'conclusion' })
  walletTick()
  eq(G().kelopak, 0, 'besoknya tapi sedang di adegan cerita: surat menunggu')
  useGame.setState({ phase: 'world' })
  walletTick()
  eq(G().kelopak, OPENER, 'besoknya di desa: surat Pak Pos +200')
  walletTick()
  today = addDays(today, 3)
  walletTick()
  eq(G().kelopak, OPENER, 'sekali saja')
  await flush()
  ok(shown.some((m) => m.includes('Surat dari Pak Pos')), 'banner surat Pak Pos tampil')
}
console.log('-- unit: kupon hari main 10/20/30/50 (hadiah, tidak dijual) + 100 ✿ tiap 7 hari main')
{
  fresh()
  for (let i = 0; i < 50; i++) {
    today = addDays(today, 1)
    ensureDaily()
    markPlayDay()
  }
  eq(G().daily.days, 50, '50 hari main')
  eq(G().wallet.coupons, [10, 20, 30, 50], 'kupon di hari ke-10/20/30/50')
  eq(G().kelopak, 7 * 100, 'hari ke-7..49: 7 × 100 ✿')
}
console.log('-- unit: dekor dibeli kelopak, harga tetap')
{
  fresh()
  useGame.setState({ kelopak: 300 })
  const prices = SLOTS.flatMap((s) => s.opts.filter((o) => o.price && !o.gift).map((o) => o.price))
  ok(Math.min(...prices) >= 50 && Math.max(...prices) <= 800, `harga dekor ${Math.min(...prices)}-${Math.max(...prices)} ✿`)
  eq(setDecor('menara', 'pastel'), 'ok', 'beli menara pastel 250')
  eq(setDecor('kursi', 'ayunan'), 'kurang', 'saldo 50 < 180 → "kurang", saldo tetap')
  eq(G().kelopak, 50, 'tidak pernah negatif')
}

// =====================================================================================================================
// Bot 30 hari
interface Persona {
  name: string
  plays: (day: number) => boolean
  saleMin: (day: number) => number
  missions: number
  bonus: number // kegiatan kantong bonus per sesi (nominal 10 tiap kegiatan)
  specials: number // pesanan khusus per sesi
  start?: Save
}
const PERSONAS: Persona[] = [
  { name: 'A santai (3×/minggu ±8 mnt)', plays: (d) => [0, 2, 4].includes(d % 7), saleMin: () => 4, missions: 2, bonus: 1, specials: 0 },
  { name: 'B semangat (tiap hari 30 mnt)', plays: () => true, saleMin: () => 20, missions: 3, bonus: 6, specials: 2 },
  { name: 'C keping besar (migrasi; tiap hari minggu 1, lalu 3×/minggu)', plays: (d) => d < 7 || [0, 2, 4].includes(d % 7), saleMin: (d) => (d < 7 ? 20 : 6), missions: 3, bonus: 3, specials: 1, start: checkSave(kepingJson) },
]
const CUST_PER_MIN = 3.5 // PLAN 1c [kira]
const SEEDS: SeedId[] = ['mawar', 'tulip', 'melati', 'matahari']

function customerNominal(r: Rng) {
  const b: Bq = { f: SEEDS[Math.floor(r() * 4)], big: r() < 0.3, stars: 1 + Math.floor(r() * 3), paper: 'krem', ribbon: 'emas' }
  return priceOf(b, { want: r() < 0.5 ? b.f : null })
}
// pemain membeli barang termurah yang belum dimiliki, maks 1 per sesi
function shopOnce(): number {
  const g = G()
  const opts = SLOTS.flatMap((s) => s.opts.filter((o) => o.price && !o.gift && !owns(g.owned, s, o)).map((o) => ({ s, o })))
  opts.sort((a, b) => a.o.price - b.o.price)
  const pick = opts.find((x) => x.o.price <= g.kelopak)
  if (!pick) return 0
  return setDecor(pick.s.id, pick.o.id) === 'ok' ? pick.o.price : 0
}

const rows: string[] = []
for (const P of PERSONAS) {
  fresh()
  today = '2026-12-16'
  if (P.start) {
    localStorage.setItem('opb-v2', P.start.keys['opb-v2'])
    useGame.setState(useGame.getInitialState(), true)
    await useGame.persist.rehydrate()
    useGame.setState({ phase: 'world' })
  } else {
    // tamat cerita "kemarin": surat pembuka datang di sesi pertama
    useGame.setState({ wallet: { ...WALLET0, openDay: addDays(today, -1) } })
  }
  startLapak()
  const r = rngOf('bot-' + P.name)
  let maxActivity = 0
  let maxGross = 0
  const perSession: number[] = []
  let week1Sessions = 0
  let week1Buys = 0
  let bought = 0
  let spent = 0
  let neg: string | null = null
  let idle = 0 // hari berturut-turut saldo > 800 dan tidak ada barang yang bisa dibeli
  let maxIdle = 0
  for (let day = 0; day < 30; day++) {
    today = addDays('2026-12-16', day)
    if (P.plays(day)) {
      const k0 = G().kelopak + spent
      walletTick(true)
      ensureDaily()
      tickLapak()
      const ids = G().daily.ids
      for (let i = 0; i < P.missions && i < ids.length; i++) progress(ids[i], 99)
      const n = Math.round(P.saleMin(day) * CUST_PER_MIN)
      for (let i = 0; i < n; i++) earnSale(customerNominal(r))
      if (n) markPlayDay()
      for (let i = 0; i < P.specials; i++) earnSpecial(i % 2 ? 'roti' : 'bunga', 1 + Math.floor(r() * 3))
      for (let i = 0; i < P.bonus; i++) earnBonus(10)
      const gross = G().kelopak + spent - k0
      const act = G().wallet.got
      maxActivity = Math.max(maxActivity, act)
      maxGross = Math.max(maxGross, gross)
      perSession.push(act)
      await flush()
      const paid = shopOnce()
      spent += paid
      if (paid) bought++
      if (day < 7) {
        week1Sessions++
        if (paid) week1Buys++
      }
    }
    const g = G()
    neg ??= nonNeg({ kelopak: g.kelopak, earnedTotal: g.earnedTotal, wallet: g.wallet, lapak: g.lapak, shop: g.shop, daily: g.daily, treats: g.treats }, 'state')
    const affordable = SLOTS.some((s) => s.opts.some((o) => o.price && !o.gift && !owns(g.owned, s, o) && o.price <= g.kelopak))
    idle = g.kelopak > 800 && !affordable ? idle + 1 : 0
    maxIdle = Math.max(maxIdle, idle)
  }
  const avg = Math.round(perSession.reduce((a, b) => a + b, 0) / perSession.length)
  rows.push(
    `${P.name}: sesi ${perSession.length}, kegiatan/sesi rata ${avg} (min ${Math.min(...perSession)}, maks ${Math.max(...perSession)}), maks kegiatan/hari ${maxActivity}, maks bruto/hari ${maxGross} (termasuk pembuka/pencairan/hari main), barang ${bought} (${spent} ✿), minggu 1: ${week1Buys}/${week1Sessions} sesi dapat barang, saldo akhir ${G().kelopak}, earnedTotal ${G().earnedTotal}, saldo menganggur >800 tanpa barang terjangkau maks ${maxIdle} hari`,
  )
  ok(!neg, `${P.name}: 0 nilai negatif`, neg)
  ok(maxActivity <= DAY_MAX, `${P.name}: maks ≤${DAY_MAX}/hari dari kegiatan`, maxActivity)
  if (P.name.startsWith('A')) {
    ok(week1Buys / week1Sessions >= 0.5, `${P.name}: dapat barang tiap 1-2 sesi di minggu pertama`, `${week1Buys}/${week1Sessions}`)
    ok(avg >= 60 && avg <= 170, `${P.name}: ±60-170 per sesi`, avg)
  }
  if (P.name.startsWith('C')) eq(G().wallet.thaw, 0, `${P.name}: keping lama 1900 cair habis 100/hari main (19 hari main)`)
}
console.log('-- bot 30 hari (ringkasan)')
for (const r of rows) console.log('   ' + r)

await flush()
console.log('-- aturan cozy di teks yang tampil ke pemain')
ok(!shown.some((m) => /penuh/i.test(m)), 'tidak ada teks "penuh"', shown.filter((m) => /penuh/i.test(m)))
ok(!shown.some((m) => /\+0\b/.test(m)), 'tidak pernah "+0"', shown.filter((m) => /\+0\b/.test(m)))
ok(!shown.some((m) => /hati bonus|keping\b(?! lama)/.test(m)), 'tidak ada sisa "hati bonus"/"keping" sebagai mata uang', shown.filter((m) => /hati bonus|keping\b(?! lama)/.test(m)))
console.log(`   (${shown.length} teks tercatat)`)
