// Fase 5b cozy v2 — lemari Putri + barang kucing. Jalankan: node tools/run-test.mjs lemari
// Semua lewat fungsi game ASLI (lemari.ts, world/outfit.ts, decor.ts, econ.ts, save.ts, store.ts merge()).
import lamaJson from '../fixtures/save-lama-e2ff45f.json'
import fase4Json from '../fixtures/save-pasca-fase4.json'
import { LOOKS } from '../../src/content'
import { pickOf, slotOf } from '../../src/decor'
import * as L from '../../src/lemari'
import { LEMARI0 } from '../../src/migrate'
import { checkSave, hasProgress, itemsOf, lossOf, progressOf, takeSave, type Save } from '../../src/save'
import { useGame } from '../../src/store'
import { useFinale } from '../../src/theater'
import { herLook, lookFor, lookCount, shopLook } from '../../src/world/outfit'
import { eq, ok } from './assert'

const G = () => useGame.getState()
const LM = () => G().lemari
const GAME = 'opb-v2'
function fresh(kelopak = 0) {
  useGame.setState(useGame.getInitialState(), true)
  localStorage.clear()
  useGame.setState({ flags: ['concluded'], phase: 'interior', kelopak })
  useFinale.setState({ step: 'off' })
}
async function load(s: Save) {
  useGame.setState(useGame.getInitialState(), true)
  localStorage.setItem(GAME, checkSave(s).keys[GAME])
  await useGame.persist.rehydrate()
}

console.log('-- katalog: harga tetap 80-800, tanpa rambut, tanpa barang musiman/gacha')
{
  const paid = L.ITEMS.filter((i) => i.price > 0)
  ok(paid.every((i) => i.price >= 80 && i.price <= 800), 'semua harga 80-800 ✿', paid.map((i) => [i.id, i.price]))
  ok(!L.ITEMS.some((i) => /rambut|hair/i.test(i.id + i.name)), 'tidak ada barang rambut')
  ok(L.ITEMS.filter((i) => i.slot === 'gaun' && i.price > 0).length === 4, '3 warna gaun + Gaun Piknik')
  ok(!!L.GOWNS.piknik.picnic, 'Gaun Piknik = siluet baru')
  for (const id of ['kepala:bando', 'kepala:jepit', 'kepala:mahkota', 'kepala:topi', 'bawa:tas', 'bawa:payung', 'celemek:bunga', 'celemek:roti', 'kucing:lonceng', 'kucing:syal', 'kucing:dasi', 'kucing:kardus', 'kucing:salmon'])
    ok(!!L.itemOf(id), `barang ada: ${id}`)
  const total = paid.filter((i) => i.id !== 'kucing:salmon').reduce((s, i) => s + i.price, 0)
  ok(total >= 2700 && total <= 4000, `isi peluncuran ±3.000 ✿ (${total})`)
  const before = JSON.stringify(L.ITEMS.map((i) => i.price))
  fresh(5000)
  L.buy('gaun:langit')
  L.buy('kepala:bando')
  L.buy('kucing:salmon')
  L.buy('kucing:salmon')
  eq(JSON.stringify(L.ITEMS.map((i) => i.price)), before, 'harga tidak naik setelah membeli (termasuk beli salmon berulang)')
  eq(G().kelopak, 5000 - 250 - 120 - 80 - 80, 'saldo berkurang tepat sebesar harga tetap')
}

console.log('-- lemari: beli = langsung dipakai, pakai, lepas')
{
  fresh(300)
  eq(LM().wear, LEMARI0.wear, 'awal: gaun cerita + tiara')
  ok(L.owns('gaun:cerita') && L.owns('kepala:tiara'), 'gaun cerita & tiara selalu dimiliki (bawaan)')
  ok(!L.wearItem('gaun:mint'), 'belum dimiliki → tidak bisa dipakai')
  eq(L.buy('gaun:piknik'), 'kurang', 'kelopak kurang → kurang')
  eq(G().kelopak, 300, 'gagal beli tidak mengurangi saldo')
  eq(L.buy('gaun:mint'), 'ok', 'beli Gaun Mint')
  eq(LM().wear.gaun, 'mint', 'beli = langsung dipakai')
  eq(L.buy('gaun:mint'), 'punya', 'beli dua kali ditolak (tidak bayar lagi)')
  eq(G().kelopak, 50, 'saldo 300 - 250')
  ok(L.wearItem('gaun:cerita'), 'ganti kembali ke gaun cerita (gratis)')
  ok(L.wearItem('gaun:mint'), 'pakai lagi gaun yang sudah dibeli (gratis)')
  eq(G().kelopak, 50, 'ganti baju tidak memakan kelopak')
  useGame.setState({ kelopak: 1000 })
  L.buy('bawa:payung')
  eq(LM().wear.bawa, 'payung', 'payung langsung dibawa')
  L.wearItem('bawa:payung')
  eq(LM().wear.bawa, '', 'ketuk lagi barang bawaan = lepas')
  L.buy('celemek:roti')
  eq(LM().wear, { gaun: 'mint', kepala: 'tiara', bawa: '' }, 'celemek tidak mengubah pakaian di luar toko')
  ok(L.owns('celemek:roti') && !L.owns('celemek:bunga'), 'celemek per toko dimiliki terpisah')
}

console.log('-- wishlist: satu incaran, bar saja (tanpa hitungan hari)')
{
  fresh(200)
  ok(!L.toggleWish('gaun:cerita'), 'barang bawaan tidak bisa jadi incaran')
  ok(!L.toggleWish('kucing:salmon'), 'barang habis pakai tidak bisa jadi incaran')
  ok(L.toggleWish('gaun:piknik'), 'Gaun Piknik jadi incaran')
  const w = L.wishProgress()!
  eq(w.item.id, 'gaun:piknik', 'incaran tercatat')
  eq(w.k, 0.25, 'bar = saldo / harga (200/800)')
  ok(!Object.keys(w).some((k) => /day|hari|eta/i.test(k)) && !/hari/.test(w.label), 'tidak ada perkiraan/hitungan hari', w)
  useGame.setState({ kelopak: 700 })
  eq(L.wishProgress()!.label, 'hampir!', '≥80% → "hampir!"')
  L.toggleWish('kepala:topi')
  eq(LM().wish, 'kepala:topi', 'incaran baru menggantikan (satu saja)')
  L.toggleWish('kepala:topi')
  eq(LM().wish, '', 'ketuk lagi = hapus incaran')
  L.toggleWish('kepala:topi')
  L.buy('kepala:topi')
  eq(LM().wish, '', 'incaran terhapus setelah dibeli')
}

console.log('-- gaun cerita terkunci (cutscene / sebelum tamat / main ulang) + look dipakai ulang')
{
  fresh(2000)
  L.buy('gaun:lavender')
  L.buy('kepala:mahkota')
  const free = herLook()
  ok(free !== LOOKS.her && free.bottom === L.GOWNS.lavender.bottom, 'tamat & bebas: Putri memakai pakaian lemari')
  eq([free.hair, free.hairStyle, JSON.stringify(free.rig)], [LOOKS.her.hair, LOOKS.her.hairStyle, JSON.stringify(LOOKS.her.rig)], 'rambut & rig Putri tidak pernah berubah')
  ok(free.acc?.includes('flowercrown') && !free.acc.includes('tiara'), 'mahkota bunga menggantikan tiara')
  for (const ph of ['intro', 'solved', 'conclusion', 'film', 'archive', 'end'] as const) {
    useGame.setState({ phase: ph })
    ok(herLook() === LOOKS.her, `fase cerita "${ph}" → gaun cerita`)
  }
  useGame.setState({ phase: 'interior' })
  useFinale.setState({ step: 'dim' })
  ok(herLook() === LOOKS.her, 'finale berjalan → gaun cerita')
  useFinale.setState({ step: 'off' })
  ok(herLook() === free, 'selesai finale, kembali ke rumah → pakaian lemari (objek yang SAMA, tanpa bangun ulang)')
  G().restart()
  ok(herLook() === LOOKS.her, 'main ulang (restart) → gaun cerita')
  eq(LM().owned.includes('gaun:lavender') && LM().wear.gaun === 'lavender', true, 'main ulang tidak menghapus koleksi lemari')
  useGame.setState({ flags: ['concluded'], phase: 'world' })
  ok(herLook() === free, 'tamat lagi → pakaian lemari kembali')
  // tanpa barang: kombinasi bawaan = LOOKS.her (objek gaun cerita yang dipin)
  ok(lookFor(LEMARI0.wear) === LOOKS.her, 'pakaian bawaan = gaun cerita yang dipin (bukan salinan)')
  const n = lookCount()
  for (let i = 0; i < 30; i++) lookFor({ gaun: ['langit', 'mint', 'piknik'][i % 3], kepala: ['bando', 'topi'][i % 2], bawa: i % 5 ? '' : 'tas' })
  ok(lookCount() - n <= 12, `30× ganti hanya membuat kombinasi unik (≤12 objek look baru: ${lookCount() - n})`)
}

console.log('-- celemek per toko: otomatis di toko, warna tetap per toko')
{
  fresh(1000)
  ok(!shopLook(G(), 'roti').acc?.includes('apron'), 'belum beli → tanpa celemek di Toko Roti')
  L.buy('celemek:roti')
  const r = shopLook(G(), 'roti')
  ok(!!r.acc?.includes('apron') && r.apron === L.APRONS.roti, 'Toko Roti: celemek krem otomatis')
  ok(!shopLook(G(), 'bunga').acc?.includes('apron'), 'Toko Bunga: belum punya celemeknya → tanpa celemek')
  L.buy('celemek:bunga')
  eq(shopLook(G(), 'bunga').apron, L.APRONS.bunga, 'Toko Bunga: warna celemek tetap (pink)')
  L.buy('gaun:mint')
  eq(shopLook(G(), 'roti').apron, L.APRONS.roti, 'ganti gaun tidak mengubah warna celemek toko')
  ok(!herLook().acc?.includes('apron'), 'di luar toko tidak memakai celemek')
}

console.log('-- kucing: 1 aksesori per kucing, kardus, salmon, bond tidak dijual')
{
  fresh(1000)
  ok(!L.catWear('choco', 'syal'), 'syal belum dibeli → tidak bisa dipakaikan')
  L.buy('kucing:syal')
  L.buy('kucing:lonceng')
  ok(L.catWear('choco', 'syal'), 'syal dipakaikan ke Choco')
  L.catWear('choco', 'lonceng')
  eq(G().wear.choco, 'lonceng', 'aksesori kedua MENGGANTIKAN (slot tunggal), bukan ditumpuk')
  useGame.setState({ bondMax: { choco: 5, cotton: 0 } })
  L.catWear('choco', 'mahkota')
  eq(G().wear.choco, 'mahkota', 'hadiah bond & aksesori lemari berbagi satu slot')
  ok(typeof G().wear.choco === 'string' && !Array.isArray(G().wear.choco), 'slot wear tetap satu nilai per kucing')
  const bond = JSON.stringify([G().bond, G().bondMax])
  eq(L.buy('kucing:kardus'), 'ok', 'beli kardus')
  eq(pickOf(G().decor, slotOf('mainan')), 'kardus', 'kardus langsung terpasang di titik "Mainan kucing"')
  ok(G().owned.includes('mainan:kardus') && L.owns('kucing:kardus'), 'kardus dimiliki lewat dekor (satu sumber)')
  eq(L.buy('kucing:kardus'), 'punya', 'kardus tidak dibeli dua kali')
  L.buy('kucing:salmon')
  eq(LM().salmon, L.SALMON_PACK, 'salmon +3 per bungkus')
  ok(L.eatSalmon() && LM().salmon === L.SALMON_PACK - 1, 'makan salmon mengurangi stok')
  eq(JSON.stringify([G().bond, G().bondMax]), bond, 'beli/makan salmon & aksesori TIDAK menambah bond')
  ok(!L.ITEMS.some((i) => /bond|kedekatan/i.test(i.id)) && !/bond|kedekatan/.test(L.ITEMS.map((i) => i.name).join()), 'tidak ada barang bond di katalog')
  useGame.setState((s) => ({ lemari: { ...s.lemari, salmon: 0 } }))
  ok(!L.eatSalmon(), 'salmon habis → tidak bisa (tanpa nilai negatif)')
  eq(LM().salmon, 0, 'stok salmon tidak negatif')
}

console.log('-- simpanan: tersimpan, itemsOf, migrasi aman untuk simpanan lama')
await (async () => {
  fresh(2000)
  L.buy('gaun:piknik')
  L.buy('kucing:dasi')
  L.toggleWish('kepala:topi')
  const s = takeSave()
  const items = itemsOf(progressOf(s))
  ok(items.has('lemari-milik:gaun:piknik') && items.has('lemari-milik:kucing:dasi'), 'barang lemari masuk itemsOf (milik)')
  ok(items.has('lemari-pakai:gaun:piknik'), 'yang dipakai masuk itemsOf (pakai)')
  ok(![...items].some((x) => x.startsWith('lemari-pakai:kepala:tiara') || x.startsWith('lemari-pakai:gaun:cerita')), 'pakaian bawaan tidak dihitung sebagai progres')
  await load(s)
  eq(LM().owned, ['gaun:piknik', 'kucing:dasi'], 'dimuat ulang: barang tetap ada')
  eq([LM().wear.gaun, LM().wish], ['piknik', 'kepala:topi'], 'dimuat ulang: pakaian & incaran tetap')
  // konflik cloud: simpanan tanpa barang lemari vs dengan → dianggap ada yang hilang
  useGame.setState(useGame.getInitialState(), true)
  useGame.setState({ flags: ['concluded'] })
  const empty = takeSave()
  ok(lossOf(empty, s) > 0, 'memakai simpanan tanpa lemari = ada barang yang hilang (dialog konflik muncul)')
  ok(!hasProgress(takeSave()) || G().flags.length > 0, 'simpanan baru tanpa apa pun tidak terhitung progres lemari')
  useGame.setState(useGame.getInitialState(), true)
  ok(!itemsOf(progressOf(takeSave())).size, 'simpanan kosong: itemsOf kosong (LEMARI0 tidak menambah item)')
  for (const [name, fx] of [['lama e2ff45f', lamaJson], ['pasca fase4', fase4Json]] as const) {
    await load(fx as unknown as Save)
    eq(LM(), LEMARI0, `simpanan ${name} (tanpa lemari) → LEMARI0`)
    ok(herLook() === LOOKS.her, `simpanan ${name}: Putri tetap gaun cerita`)
  }
  // simpanan sebagian (wear tanpa field 'bawa', misalnya dari build lain): diisi bawaan, tidak rusak
  const part = JSON.parse(JSON.stringify(s)) as Save
  const st = JSON.parse(part.keys[GAME])
  st.state.lemari = { owned: ['gaun:mint'], wear: { gaun: 'mint' } }
  part.keys[GAME] = JSON.stringify(st)
  await load(part)
  eq(LM().wear, { gaun: 'mint', kepala: 'tiara', bawa: '' }, 'wear sebagian dilengkapi bawaan')
  eq([LM().wish, LM().salmon], ['', 0], 'field lemari yang hilang diisi bawaan')
  const bad = JSON.parse(JSON.stringify(s)) as Save
  const sb = JSON.parse(bad.keys[GAME])
  sb.state.lemari = { owned: 'gaun:mint', salmon: -3 }
  bad.keys[GAME] = JSON.stringify(sb)
  let err = ''
  try {
    checkSave(bad)
  } catch (e) {
    err = String(e)
  }
  ok(!!err, 'simpanan lemari rusak (owned bukan daftar / salmon negatif) ditolak checkSave')
})()
