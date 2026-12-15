import { showBanner } from './banner'
import { THAW_PER_DAY, WALLET0, type WalletSave } from './migrate'
import { clock, dayDiff } from './rng'
import { useGame } from './store'
import { toast } from './toast'

// Dompet kelopak ✿ (cozy v2, PLAN 2a/2b + versi selamat GRILL). Satu dompet untuk BARANG; ♥ tetap milik cerita.
// Tanpa three.js / React supaya bot 30 hari (tools/tests/econ.test.ts) memakai fungsi yang sama dengan game.
//
// ATURAN COZY:
//  - batas harian LUNAK dan DIAM: tidak ada toast "penuh", tidak ada angka batas di HUD, kelopak tidak pernah "+0".
//    Setelah batas jualan, pelanggan tetap datang; pop di atasnya berganti "+1 cap toko" (kemajuan level).
//  - absen tidak dihukum: sisa batas jualan & nilai misi terbawa (lihat roll/bankMissions). Tidak ada streak.
//  - harga barang tetap; tidak ada nilai negatif; jam dimundurkan = diam, dimajukan = paling banyak satu hari sisa.

export const SALE_FULL = 100 // jualan dibayar penuh sampai sini per hari
export const SALE_SOFT = 20 // lalu ⅓ sampai +20
export const CARRY_MAX = 100 // sisa batas jualan kemarin yang terbawa (batas hari ini maks 200)
export const BONUS_FULL = 40 // kantong bonus (mancing, layangan, foto, festival, umpet...) penuh sampai sini
export const BONUS_SOFT = 10 // lalu ⅓ sampai +10
export const MISSION = 15 // per misi harian (3 per hari)
export const BANK_MAX = 45 // nilai misi tak terambil yang terbawa (maks ±2× sehari)
export const CHEST = 25 // peti di 2/3 misi
export const DAY_MAX = 240 // pagar terakhir semua kegiatan harian (jualan + misi + peti + kantong)
export const OPENER = 200 // tabungan pembuka toko dari Galih, sekali, lewat surat Pak Pos
export const MILESTONE = 100 // hari main ke-7, 14, 21, ... (kumulatif, tidak harus berturut-turut)
export const COUPON_DAYS = [10, 20, 30, 50] // kupon dari Galih: HADIAH, tidak dijual
// TODO(Galih): isi kupon ditulis Galih. Ini teks sementara yang sopan.
export const COUPON_TEXT: Record<number, string> = {
  10: 'Kupon dari Galih #1 · isinya sedang disiapkan, nanti ditukar langsung ke Galih, ya.',
  20: 'Kupon dari Galih #2 · isinya rahasia dulu, tunjukkan ke Galih kapan saja.',
  30: 'Kupon dari Galih #3 · makasih sudah sering mampir ke desa. Tukar ke Galih, ya.',
  50: 'Kupon dari Galih #4 · hari ke-50! Kupon ini spesial, tanyakan isinya ke Galih.',
}

export const KELOPAK = '✿'
export const kelopakOf = () => useGame.getState().kelopak
const W = (): WalletSave => ({ ...WALLET0, ...useGame.getState().wallet })
const putW = (p: Partial<WalletSave>) => useGame.setState((s) => ({ wallet: { ...WALLET0, ...s.wallet, ...p } }))
const int = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0)

/** bayar barang. false = kelopak kurang (tidak ada yang berubah, saldo tidak pernah negatif) */
export function spend(n: number): boolean {
  const cost = int(n)
  const g = useGame.getState()
  if (g.kelopak < cost) return false
  useGame.setState({ kelopak: g.kelopak - cost })
  return true
}

// tambah saldo. `activity` = ikut pagar DAY_MAX (kegiatan harian); hadiah sekali (pembuka, hari main) tidak.
function add(n: number, activity: boolean, earned = true) {
  let v = int(n)
  if (activity) v = Math.min(v, Math.max(0, DAY_MAX - W().got))
  if (!v) return 0
  useGame.setState((s) => ({
    kelopak: s.kelopak + v,
    earnedTotal: s.earnedTotal + (earned ? v : 0),
    ...(activity && { wallet: { ...WALLET0, ...s.wallet, got: (s.wallet?.got ?? 0) + v } }),
  }))
  return v
}

/**
 * Batas harian dihitung per tanggal kalender. Hari baru: batas jualan = 100 + sisa kemarin (maks +100).
 * Absen ≥1 hari penuh = sisa penuh +100 (absen tidak rugi, GRILL P2). Jam mundur: diam.
 */
export function roll(today = clock.today()) {
  const w = W()
  if (w.day === today) return
  if (w.day && dayDiff(w.day, today) < 0) return
  const gap = w.day ? dayDiff(w.day, today) : 0
  const carry = !w.day ? 0 : gap >= 2 ? CARRY_MAX : Math.min(CARRY_MAX, Math.max(0, w.cap - w.sold))
  putW({ day: today, cap: SALE_FULL + carry, sold: 0, soft: 0, part: 0, bonus: 0, bsoft: 0, bpart: 0, got: 0, paid: [] })
}

// zona ⅓: `rest` nominal → kelopak ⌊(part + rest) / 3⌋, maks `room`. Pecahan disimpan supaya tidak ada yang dibulatkan hilang.
function third(part: number, rest: number, room: number) {
  const q = Math.min(Math.floor((part + rest) / 3), Math.max(0, room))
  return { q, part: q < room ? (part + rest) % 3 : 0 }
}

/** Jualan (semua toko digabung). Kembali: kelopak yang benar-benar didapat. 0 = pop "+1 cap toko", BUKAN toast. */
export function earnSale(nominal: number): number {
  roll()
  const w = W()
  const n = int(nominal)
  const full = Math.min(n, Math.max(0, w.cap - w.sold))
  const t = third(w.part, n - full, SALE_SOFT - w.soft)
  putW({ sold: w.sold + full, soft: w.soft + t.q, part: t.part })
  return add(full + t.q, true)
}

/** Nilai pesanan khusus: 25 / 30 / 40 untuk 1-2-3 bintang. Hanya yang pertama per toko per hari dibayar penuh. */
export const specialValue = (stars: number) => [25, 25, 30, 40][Math.max(1, Math.min(3, Math.floor(stars)))]
/** Pesanan khusus (Pak Roti / Bu Melati). Ikut batas jualan (PLAN 2b). Pesanan berikutnya di toko yang sama = harga jual biasa. */
export function earnSpecial(shop: string, stars: number): number {
  roll()
  const w = W()
  const first = !w.paid.includes(shop)
  if (first) putW({ paid: [...w.paid, shop] })
  return earnSale(first ? specialValue(stars) : 5 + Math.max(0, Math.min(2, Math.floor(stars) - 1)))
}

/** Kantong bonus (mancing, layangan, foto, festival, petak umpet, serangga...): 40 penuh lalu ⅓ sampai +10, tanpa toast. */
export function earnBonus(nominal: number): number {
  roll()
  const w = W()
  const n = int(nominal)
  const full = Math.min(n, Math.max(0, BONUS_FULL - w.bonus))
  const t = third(w.bpart, n - full, BONUS_SOFT - w.bsoft)
  putW({ bonus: w.bonus + full, bsoft: w.bsoft + t.q, bpart: t.part })
  return add(full + t.q, true)
}

/** Satu misi harian selesai: 15 + bagian dari misi yang terbawa (maks +15 per misi). */
export function earnMission(): number {
  roll()
  const w = W()
  const extra = Math.min(MISSION, w.bank)
  putW({ bank: w.bank - extra })
  return add(MISSION + extra, true)
}
export const earnChest = () => (roll(), add(CHEST, true))
/** hadiah tetap yang bukan kegiatan harian (kartu langganan, kembali setelah lama): di luar pagar harian */
export const earnGift = (n: number) => add(n, false)

/**
 * Hari misi berganti (dipanggil daily.ts sebelum misi baru dibuat). Nilai misi kemarin yang belum diambil terbawa;
 * absen ≥1 hari penuh menambah satu hari lagi. Bank maks 45 = hari berikutnya paling banyak 2× nilai misi.
 */
export function bankMissions(prev: { date: string; ids: unknown[]; done: unknown[] }, today: string) {
  if (!prev.date) return
  const gap = dayDiff(prev.date, today)
  if (!(gap > 0)) return
  const unpaid = Math.max(0, prev.ids.length - prev.done.length) * MISSION
  putW({ bank: Math.min(BANK_MAX, W().bank + unpaid + (gap >= 2 ? 3 * MISSION : 0)) })
}

/**
 * Sekali per hari kalender (EndlessHud tick): cairkan keping lama yang dititipkan ke Mbak Sekar (100/hari), dan
 * antar surat pembuka toko keesokan hari setelah cerita tamat. `quiet` = jangan tampilkan apa-apa (bot tes / bukan di desa).
 */
export function walletTick(quiet = false) {
  const g = useGame.getState()
  const today = clock.today()
  roll(today)
  const w = W()
  if (w.thaw > 0 && w.thawDay !== today && !(w.thawDay && dayDiff(w.thawDay, today) < 0)) {
    const n = Math.min(THAW_PER_DAY, w.thaw)
    putW({ thaw: w.thaw - n, thawDay: today })
    add(n, false, false) // sudah dihitung di earnedTotal saat migrasi
    if (!quiet) toast(`Mbak Sekar mencairkan tabungan keping lamamu · +${n} ${KELOPAK}`, 3000)
  }
  // surat pembuka: tanggal tamat dicatat dulu, suratnya datang tanggal berikutnya (bukan di detik ending, GRILL S4)
  if (!w.openDay && g.flags.includes('concluded')) putW({ openDay: today })
  else if (w.openDay && !w.opened && dayDiff(w.openDay, today) >= 1 && (quiet || g.phase === 'world')) {
    putW({ opened: true })
    add(OPENER, false)
    if (!quiet) showBanner('Surat dari Pak Pos', `"Tabungan kecil buat tokomu. Dari Galih." · +${OPENER} ${KELOPAK}`, '✉', 'surat')
  }
}

/** Hari main ke-n (kumulatif): tiap kelipatan 7 = 100 ✿; hari 10/20/30/50 = kupon dari Galih (hadiah, tidak dijual). */
export function playDayGift(days: number, quiet = false): number {
  let got = 0
  if (days > 0 && days % 7 === 0) got = add(MILESTONE, false)
  const w = W()
  if (COUPON_DAYS.includes(days) && !w.coupons.includes(days)) {
    putW({ coupons: [...w.coupons, days] })
    if (!quiet) showBanner(`Kupon hari ke-${days}`, COUPON_TEXT[days], '✉', 'hadiah')
  }
  return got
}
