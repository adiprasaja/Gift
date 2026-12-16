// Migrasi simpanan (cozy v2, GRILL T-b / PLAN 2d). SATU fungsi `migrate(raw)` yang dipanggil di DUA jalur:
//   - store.ts `merge()`  : saat simpanan dimuat ke game
//   - save.ts `progressOf()`: saat dua simpanan dibandingkan (konflik cloud / impor)
// Jadi simpanan lama (v1) selalu dibandingkan dalam satuan yang sama dengan simpanan baru.
//
// Modul ini MURNI (tanpa zustand/DOM/three) supaya bisa dites langsung di node (tools/test-save.mjs).
//
// v1 → v2:
//   - hati bonus `coins` ×10 → kelopak ✿ (harga dekor ikut ×10, nilainya sama)
//   - keping lapak → kelopak 1:1, maks 600 langsung; sisanya "dititipkan ke Mbak Sekar", cair 100 per hari main
//   - lapak.served / lapak.regs → shop.bunga (struktur toko v2). Tidak ada yang hilang.
//   - earnedTotal (hanya naik) = jumlah nilai lama, dipakai pembanding progres pengganti saldo
//   - TIDAK ada union `owned` antarperangkat (GRILL K4): satu simpanan dipakai utuh.

export const SV = 2 // versi isi simpanan (state.sv). Save.v (bungkus) ikut 2 supaya build lama menolak.
export const MIGRATE_NOW = 600 // keping lama yang langsung jadi kelopak
export const THAW_PER_DAY = 100 // sisa keping lama yang dicairkan per hari main

export interface ShopSave {
  served: number // pelanggan dilayani (penentu level toko), hanya naik
  regs: Record<string, number> // kartu langganan per pelanggan tetap, hanya naik
  decor: Record<string, string> // slot dekor toko → pilihan terpasang (Fase 4)
  owned: string[] // dekor toko yang sudah dibeli: 'slot:pilihan' (Fase 4)
  recipes: string[] // resep yang sudah terbuka (Fase 3)
  // --- Toko Roti (Fase 5a). Toko Bunga memakai lapak.shelf (bentuk simpanan lama), jadi field ini hanya di shop.roti.
  stock?: { f: string; big: false; stars: number; top: string; fresh?: boolean }[] // etalase roti (tidak pernah basi)
  oven?: ({ f: string; fresh: boolean; left: number } | null)[] // 4 slot oven; left 0 = matang & tetap hangat
  flour?: number // sak tepung kincir (roti ★ segar)
}
export const SHOP0: ShopSave = { served: 0, regs: {}, decor: {}, owned: [], recipes: [] }

export interface WalletSave {
  day: string // tanggal batas harian di bawah berlaku
  cap: number // batas jualan penuh hari ini: 100 + sisa kemarin (maks +100)
  sold: number // ✿ penuh dari jualan hari ini (≤ cap)
  soft: number // ✿ dari zona ⅓ setelah batas (≤ 20)
  part: number // sisa pecahan zona ⅓ jualan (nominal, 0..2)
  bonus: number // ✿ penuh kantong bonus hari ini (≤ 40)
  bsoft: number // ✿ kantong bonus zona ⅓ (≤ 10)
  bpart: number
  got: number // total ✿ dari kegiatan hari ini (jualan + misi + peti + kantong), ≤ DAY_MAX
  paid: string[] // toko yang pesanan khususnya sudah dibayar penuh hari ini
  bank: number // nilai misi yang terbawa dari hari sebelumnya (≤ 45)
  thaw: number // sisa keping lama yang belum dicairkan
  thawDay: string // tanggal pencairan terakhir
  openDay: string // tanggal cerita pertama kali terlihat tamat ('' = belum). Surat pembuka datang tanggal berikutnya.
  opened: boolean // surat pembuka 200 ✿ sudah diterima
  coupons: number[] // kupon hari main yang sudah diberikan (10/20/30/50)
}
export const WALLET0: WalletSave = { day: '', cap: 100, sold: 0, soft: 0, part: 0, bonus: 0, bsoft: 0, bpart: 0, got: 0, paid: [], bank: 0, thaw: 0, thawDay: '', openDay: '', opened: false, coupons: [] }

// Lemari Putri + barang kucing (Fase 5b, lemari.ts). Simpanan lama tanpa field ini = LEMARI0 (gaun cerita, kosong).
export interface LemariSave {
  owned: string[] // id barang lemari yang sudah dibeli (lemari.ts ITEMS)
  wear: { gaun: string; kepala: string; bawa: string } // yang dipakai Putri di luar cerita
  wish: string // satu barang incaran ('' = tidak ada). TANPA tanggal / hitungan hari.
  salmon: number // camilan salmon yang tersisa
}
export const LEMARI0: LemariSave = { owned: [], wear: { gaun: 'cerita', kepala: 'tiara', bawa: '' }, wish: '', salmon: 0 }

type Raw = Record<string, unknown>
const isObj = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0)

/** Mengembalikan objek BARU (input tidak diubah). Idempoten: simpanan sv ≥ 2 dikembalikan apa adanya. */
export function migrate<T extends Raw>(raw: T): T {
  if (!isObj(raw)) return raw
  if (num(raw.sv) >= SV) return raw
  const o: Raw = { ...raw }
  const lapak = isObj(raw.lapak) ? raw.lapak : null
  const flags = Array.isArray(raw.flags) ? raw.flags : []

  const coins = num(raw.coins) * 10
  const keping = lapak ? num(lapak.keping) : 0
  const now = Math.min(keping, MIGRATE_NOW)
  const thaw = keping - now

  o.kelopak = num(raw.kelopak) + coins + now
  o.earnedTotal = Math.max(num(raw.earnedTotal), coins + keping)
  o.coins = 0
  const w = isObj(raw.wallet) ? raw.wallet : {}
  o.wallet = {
    ...WALLET0,
    ...w,
    thaw: num(w.thaw) + thaw,
    // pemain yang sudah tamat sebelum update: surat pembuka datang di sesi berikutnya (bukan di tengah ending)
    openDay: typeof w.openDay === 'string' && w.openDay ? w.openDay : flags.includes('concluded') ? '2000-01-01' : '',
  }

  const shop = isObj(raw.shop) ? { ...raw.shop } : {}
  const bunga = isObj(shop.bunga) ? shop.bunga : {}
  const regs: Record<string, number> = { ...(isObj(bunga.regs) ? (bunga.regs as Record<string, number>) : {}) }
  if (lapak && isObj(lapak.regs)) for (const [k, v] of Object.entries(lapak.regs)) regs[k] = Math.max(regs[k] ?? 0, num(v))
  shop.bunga = { ...SHOP0, ...bunga, served: num(bunga.served) + (lapak ? num(lapak.served) : 0), regs }
  o.shop = shop
  if (lapak) o.lapak = { ...lapak, keping: 0, served: 0, regs: {} }
  o.sv = SV
  return o as T
}
