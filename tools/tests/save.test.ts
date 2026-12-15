// Fase 1 cozy v2 — tes regresi simpanan & cloud (GRILL T-a / T-b, PLAN 2d)
// Jalankan: node tools/run-test.mjs save
import lamaJson from '../fixtures/save-lama-e2ff45f.json'
import fase4Json from '../fixtures/save-pasca-fase4.json'
import kepingJson from '../fixtures/save-keping-besar.json'
import { setDecor } from '../../src/decor'
import { migrate, SV, WALLET0 } from '../../src/migrate'
import { checkSave, encodeSave, itemsOf, lossOf, numbersOf, parseSave, progressOf, SaveError, takeSave, type Save } from '../../src/save'
import { useGame } from '../../src/store'
import { eq, ok } from './assert'

const fx = { lama: lamaJson as unknown as Save, fase4: fase4Json as unknown as Save, keping: kepingJson as unknown as Save }
const GAME = 'opb-v2'
const rawOf = (s: Save) => JSON.parse(s.keys[GAME]).state as Record<string, unknown>

// muat simpanan lewat jalur game sungguhan: localStorage → zustand persist → merge() (berisi migrate())
async function load(s: Save) {
  useGame.setState(useGame.getInitialState(), true)
  localStorage.setItem(GAME, checkSave(s).keys[GAME])
  await useGame.persist.rehydrate()
}
// keputusan cloud.ts reconcile(): lebih baru di sisi mana → hitung yang hilang dari sisi lain → >0 = dialog
const dialog = (local: Save, cloud: Save, localNewer: boolean) => (localNewer ? lossOf(local, cloud) : lossOf(cloud, local)) > 0
const nonNeg = (o: unknown): boolean => (typeof o === 'number' ? o >= 0 && Number.isFinite(o) : Array.isArray(o) ? o.every(nonNeg) : o && typeof o === 'object' ? Object.values(o).every(nonNeg) : true)

console.log('-- fixture & versi')
for (const [name, s] of Object.entries(fx)) {
  let err: unknown = null
  try {
    checkSave(s)
  } catch (e) {
    err = e
  }
  ok(!err, `fixture ${name} (v1) diterima checkSave`, String(err))
}
ok(checkSave(fx.lama).v === 2, 'checkSave mengeluarkan Save v2')
{
  let msg = ''
  try {
    checkSave({ ...fx.lama, v: 3 })
  } catch (e) {
    msg = (e as Error).message
  }
  ok(msg.includes('lebih baru'), 'simpanan v3 (lebih baru) ditolak dengan pesan versi')
}
{
  const bad = { ...fx.fase4, keys: { [GAME]: JSON.stringify({ state: { ...rawOf(fx.fase4), kelopak: -5 }, version: 0 }) } }
  let err: unknown = null
  try {
    checkSave(bad)
  } catch (e) {
    err = e
  }
  ok(err instanceof SaveError, 'kelopak negatif ditolak checkSave')
}

console.log('-- migrasi v1 → v2 (nilai)')
{
  const m = migrate(rawOf(fx.keping)) as Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
  eq(m.kelopak, 37 * 10 + 600, 'keping besar: kelopak = coins×10 + maks 600 keping')
  eq(m.wallet.thaw, 2500 - 600, 'keping besar: sisa 1900 dititipkan (cair 100/hari)')
  eq(m.earnedTotal, 370 + 2500, 'keping besar: earnedTotal = nilai lama penuh')
  eq(m.shop.bunga.served, 90, 'lapak.served → shop.bunga.served')
  eq(m.shop.bunga.regs, { rara: 5, bima: 5, bintang: 4, kakek: 5 }, 'lapak.regs → shop.bunga.regs')
  eq([m.lapak.keping, m.lapak.served, m.coins], [0, 0, 0], 'keping/served/coins lama dikosongkan (tidak dihitung dua kali)')
  eq(m.sv, SV, 'sv = 2')
  ok(nonNeg(m), 'tidak ada nilai negatif setelah migrasi')
  eq(migrate(m), m, 'migrate idempoten (dipanggil dua kali = sama)')
  const l = migrate(rawOf(fx.lama)) as Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
  eq([l.kelopak, l.wallet.thaw, l.shop.bunga.served], [230, 0, 0], 'fixture lama (tanpa lapak): kelopak 230, tanpa titipan')
  eq(l.wallet.openDay, '2000-01-01', 'sudah tamat sebelum update: surat pembuka menunggu sesi berikutnya')
  const f = migrate(rawOf(fx.fase4)) as Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
  eq([f.kelopak, f.wallet.thaw, f.shop.bunga.served], [310 + 120, 0, 14], 'pasca-Fase4: kelopak 430, served 14')
  const input = rawOf(fx.fase4)
  const copy = JSON.stringify(input)
  migrate(input)
  eq(JSON.stringify(input), copy, 'migrate tidak mengubah objek masukan')
  eq(migrate({ sv: 2, kelopak: 5 }), { sv: 2, kelopak: 5 }, 'simpanan v2 tidak disentuh')
  eq({ ...WALLET0, ...migrate({}).wallet }, { ...WALLET0 }, 'simpanan kosong → dompet nol')
}

console.log('-- jalur progressOf() == jalur merge() (satu migrate untuk dua jalur)')
for (const [name, s] of Object.entries(fx)) {
  await load(s)
  const g = useGame.getState()
  const p = progressOf(s)
  eq([g.kelopak, g.earnedTotal, g.wallet.thaw, g.wallet.openDay, g.sv, g.coins, g.lapak.keping], [p.kelopak, p.earnedTotal, p.wallet?.thaw, p.wallet?.openDay, p.sv, p.coins, p.lapak?.keping ?? 0], `${name}: saldo/titipan/versi sama`)
  eq(g.shop.bunga, { ...p.shop?.bunga }, `${name}: shop.bunga sama`)
  const mem = takeSave()
  eq([...itemsOf(progressOf(mem))].sort(), [...itemsOf(p)].sort(), `${name}: itemsOf sama`)
  eq(numbersOf(progressOf(mem)), numbersOf(p), `${name}: numbersOf sama`)
  eq([lossOf(mem, s), lossOf(s, mem)], [0, 0], `${name}: v1 mentah vs hasil muat → tanpa konflik palsu`)
}

console.log('-- itemsOf mencakup barang (T-a)')
{
  const it = itemsOf(progressOf(fx.fase4))
  for (const k of ['milik:karpet:sage', 'pasang:kasur:rotan', 'pakai:cotton:bunga', 'festival:2026-W50', 'serangga:kupu', 'fotominta:2026-12-13:malam', 'toko-bunga-langganan:rara:2'])
    ok(it.has(k), `itemsOf berisi ${k}`)
}

console.log('-- konflik: ekspor → beli dekor → impor ekspor lama')
{
  await load(fx.fase4)
  const A = takeSave() // ekspor sebelum belanja
  const before = useGame.getState().kelopak
  eq(setDecor('menara', 'kayu'), 'ok', 'beli menara kayu (200 ✿)')
  eq(useGame.getState().kelopak, before - 200, 'kelopak terpotong 200')
  const B = takeSave() // sesudah belanja
  eq(numbersOf(progressOf(B)), numbersOf(progressOf(A)), 'saldo turun karena belanja tidak mengubah numbersOf (earnedTotal tetap)')
  ok(lossOf(A, B) > 0, 'pakai ekspor lama → dekor yang dibeli terdeteksi akan hilang', lossOf(A, B))
  eq(lossOf(B, A), 0, 'pakai simpanan baru → tidak ada yang hilang (saldo turun karena belanja ≠ kehilangan)')
  const imported = parseSave(encodeSave(A))
  eq(imported.keys[GAME], A.keys[GAME], 'kode teks ekspor → impor utuh')
  ok(lossOf(imported, B) > 0, 'impor ekspor lama di atas simpanan baru → dekor terdeteksi hilang')
  const oldBuild = parseSave(JSON.stringify(fx.fase4)) // ekspor dari build lama (v1, hati bonus + keping)
  ok(lossOf(oldBuild, B) > 0, 'impor ekspor build lama (v1) → dekor terdeteksi hilang')
  eq(lossOf(B, oldBuild), 0, 'simpanan baru vs ekspor build lama: tanpa konflik palsu dari coins ×10')
  // keputusan reconcile cloud
  eq(dialog(B, oldBuild, true), false, 'cloud: lokal lebih baru (sudah beli) vs cloud lama → kirim tanpa dialog')
  eq(dialog(B, oldBuild, false), true, 'cloud: cloud lama tapi tercatat lebih baru → DIALOG (dekor tidak hilang diam-diam)')
  eq(dialog(B, A, false), true, 'cloud: ekspor sebelum belanja lebih baru → DIALOG')
  // ganti pilihan dekor yang sudah dimiliki = berubah, tetap ditanyakan; beli lagi tidak dobel
  eq(setDecor('menara', 'kayu'), 'ok', 'pasang ulang barang milik sendiri: gratis')
  eq(useGame.getState().kelopak, before - 200, 'pasang ulang tidak memotong lagi')
  // tidak ada union owned (K4): simpanan yang dipakai tetap satu utuh
  await load(oldBuild)
  ok(!useGame.getState().owned.includes('menara:kayu'), 'memasang simpanan lama = pakai simpanan itu utuh (tanpa union owned)')
}

console.log('-- keping besar: pembanding & nilai')
{
  await load(fx.keping)
  const M = takeSave()
  eq(numbersOf(progressOf(M))[0], 2870, 'earnedTotal 2870 jadi pembanding')
  eq(lossOf(M, fx.keping), 0, 'keping besar: tanpa konflik palsu setelah migrasi')
}
