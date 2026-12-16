import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { CODE, EVIDENCE, type EvidenceId, type FlowerId } from './content'
import type { BondMax, WearId } from './bond'
import type { DailyState } from './daily'
import { legacyBook, type FishBook } from './fishdata'
import type { Orders } from './orders'
import { LEMARI0, migrate, SHOP0, SV, WALLET0, type LemariSave, type ShopSave, type WalletSave } from './migrate'
import { dayKey } from './rng'
import type { MenuId } from './shopData'

export type Phase =
  | 'start' // layar pertama, menunggu ketukan (gesture untuk audio iOS)
  | 'intro' // cutscene Remotion pembuka
  | 'world' // desa 3D, bebas jalan-jalan
  | 'puzzle'
  | 'solved' // cutscene "bukti terpecahkan"
  | 'lock' // gembok di pintu rumah
  | 'opening' // pintu rumah terbuka
  | 'interior' // di dalam rumah
  | 'conclusion'
  | 'desktop' // laptop di dalam rumah
  | 'film'
  | 'archive' // arsip kasus setelah film
  | 'end'

// Jendela yang bisa dibuka di atas dunia atau rumah tanpa pindah fase.
export type Overlay = 'letter' | 'wish' | 'arcade' | 'photobooth' | 'florist' | 'journal' | 'fishing' | 'bakery' | 'kite' | 'festival' | 'kebun' | 'kabar' | null
// tiga gulungan film proyektor yang tercecer di desa
export type ReelId = 'roti' | 'laut' | 'cotton'
// kue yang dihias di dapur Pak Roti, nanti muncul di meja ruang nonton
export interface CakeTop {
  k: string
  x: number
  y: number
}
export interface CakeDesign {
  frost: string
  tops: CakeTop[]
}
// buket yang dirangkai di toko bunga
export interface BouquetDesign {
  stems: string[] // isi tiap slot: id bunga, 'baby' (baby's breath) atau 'daun'
  paper: string
  ribbon: string
  card: string
}
export interface Stats {
  fish: number
  jumps: number
  recipes: string[]
  hintUsed: boolean
  cakes: string[] // variasi kue yang pernah dibuat: 'resep:krim'
  bouquets: string[] // variasi buket: 'bunga:kertas'
}
// rekor per game arcade
export interface ArcadeRec {
  best: number
  last: number
  combo: number // combo terbaik
  level: number // level tertinggi
  plays: number
  day: string // hari terakhir main
  dayBest: number // skor terbaik di hari itu
  prev: number // skor terbaik di hari main sebelumnya ("skor kemarin")
}
export const ARC0: ArcadeRec = { best: 0, last: 0, combo: 0, level: 0, plays: 0, day: '', dayBest: 0, prev: 0 }
export const DAILY0: DailyState = { date: '', ids: [], prog: {}, done: [], beat: 0, chest: false, seen: false, streak: 0, best: 0, lastDate: '', days: 0 }
export const ORDERS0: Orders = { seed: '', total: 0, roti: null, melati: null, taken: null }
// rekor versi lama disimpan di kunci localStorage sendiri
function legacyArcade(): ArcadeRec {
  const num = (k: string) => Number(localStorage.getItem(k) ?? 0) || 0
  return { ...ARC0, best: num('opb-arcade-best'), combo: num('opb-arcade-combo') }
}
// antar pesanan: roti hangat (Pak Roti → Kakek Laut) → kerang (Kakek → Bu Melati) → pita (hadiah)
export type Errand = null | 'roti' | 'kerang' | 'done'
const STATS0: Stats = { fish: 0, jumps: 0, recipes: [], hintUsed: false, cakes: [], bouquets: [] }
// Fase 3: pesanan yang diantar sendiri (C3), album foto (C4)
export interface Delivery {
  who: string
  kind: 'kue' | 'buket'
  stars: number // bintang dari dapur/toko — tidak pernah berubah karena pengantaran
}
export interface PhotoSave {
  fav: string | null // id foto favorit yang dipajang di rumah
  done: string[] // permintaan foto yang sudah dipenuhi: 'YYYY-MM-DD:id'
  n: number // jumlah foto yang pernah diambil
  got: number // jumlah permintaan foto yang pernah dipenuhi
}
export const PHOTO0: PhotoSave = { fav: null, done: [], n: 0, got: 0 }
// --- Fase 4 (lihat festival.ts, apps/Kite.tsx, world/Cemara.tsx)
export interface FestSave {
  fill: number // lentera desa yang sudah menyala (0..FEST_NEED); tidak pernah berkurang kecuali dipakai festival
  held: string[] // minggu (YYYY-Www) yang sudah ada festivalnya
  n: number // jumlah festival yang pernah diadakan (penentu stiker & kalimat bergilir)
}
export const FEST0: FestSave = { fill: 0, held: [], n: 0 }
export interface KiteSave {
  total: number // hati kertas yang pernah dikumpulkan (membuka motif)
  best: number // terbanyak dalam satu terbang
  day: string
  dayCoins: number // hadiah layangan hari ini (maks 3 × 10 ✿ ke kantong bonus)
  motif: string
  plays: number
}
export const KITE0: KiteSave = { total: 0, best: 0, day: '', dayCoins: 0, motif: 'klasik', plays: 0 }
export interface IsleSave {
  bugs: string[] // serangga yang pernah diamati: capung, kupu, kunang
  rimba: number // berapa kali menyapa Kak Rimba (kalimat bergilir)
  sat: number // berapa kali duduk di bangku bukit
}
export const ISLE0: IsleSave = { bugs: [], rimba: 0, sat: 0 }
// --- Dunia harian Fase 1 (lihat lapak.ts): kebun Bukit Kincir + Lapak Bunga. TERPISAH dari bouquet/cake cerita.
export type SeedId = 'mawar' | 'tulip' | 'melati' | 'matahari' | 'lavender'
export interface Plot {
  s: SeedId | null // tanaman di petak
  g: number // poin tumbuh (siap panen saat >= need); tidak pernah turun, tidak pernah layu
  w: string // tanggal terakhir disiram
}
export interface Bq {
  f: MenuId // bunga / jenis buket (menu toko, shopData.ts). Simpanan lama hanya berisi SeedId (subset).
  big: boolean
  stars: number // 1..3 → tip +0..+2
  paper: string
  ribbon: string
  fresh?: boolean // buket ★ segar dari tangkai kebun (tip penuh)
}
export interface BoardOrder {
  id: string // tanggal muncul (YYYY-MM-DD); tidak kedaluwarsa
  who: 'rara' | 'bima' | 'bintang' | 'kakek'
  f: SeedId
  big: boolean
}
export interface LapakSave {
  started: boolean
  keping: number // (v1) uang lapak lama. Sejak v2 selalu 0: dimigrasi ke kelopak (migrate.ts)
  plots: Plot[]
  seeds: Partial<Record<SeedId, number>>
  barn: Partial<Record<SeedId, number>> // tangkai hasil panen (tidak pernah basi)
  shelf: Bq[] // rak lapak, maks 6 buket
  served: number // pelanggan dilayani (penentu level toko)
  regs: Partial<Record<BoardOrder['who'], number>> // kartu langganan 0..5, hanya naik
  board: BoardOrder[] // papan pesanan, maks 3
  boardDay: string
  boardDone: number
  day: string // tanggal pertumbuhan terakhir dihitung
  seen: string // tanggal kartu Kabar Desa terakhir dilihat
  sessDay: string
  sess: number // nomor buka lapak hari ini (penentu undian pelanggan)
  harvested: number
  made: number
  earned: number
}
export const LAPAK0: LapakSave = { started: false, keping: 0, plots: [], seeds: {}, barn: {}, shelf: [], served: 0, regs: {}, board: [], boardDay: '', boardDone: 0, day: '', seen: '', sessDay: '', sess: 0, harvested: 0, made: 0, earned: 0 }
export type MochiState = 'unknown' | 'lost' | 'following' | 'home'

interface Game {
  phase: Phase
  active: EvidenceId | null
  solved: EvidenceId[]
  digits: number[]
  unlocked: boolean // pintu rumah sudah terbuka
  letterRead: boolean
  wished: boolean
  overlay: Overlay
  mochi: MochiState
  flower: FlowerId | null // bunga yang sedang dibawa
  gave: boolean // sudah ditunjukkan ke "aku" di rumah
  watched: boolean // film sudah ditonton di ruang nonton
  hearts: number[] // hati kecil yang sudah ditemukan
  reels: ReelId[] // gulungan film yang sudah ditemukan
  flags: string[] // penanda cerita: bab yang sudah tampil, dialog yang sudah dibaca
  cake: CakeDesign | null
  bouquet: BouquetDesign | null
  treats: number // camilan kucing (dapat dari mancing)
  bond: { choco: number; cotton: number } // kedekatan dengan kucing, 0..5
  stickers: string[] // Buku Stiker (lihat stickers.ts)
  stats: Stats
  errand: Errand // side quest "Antar Pesanan"
  // --- mekanik endless: semuanya bertahan saat cerita dimulai ulang
  daily: DailyState
  arcade: Record<string, ArcadeRec>
  fishBook: FishBook
  orders: Orders
  coins: number // (v1) hati bonus lama. Sejak v2 selalu 0: dimigrasi ×10 ke kelopak (migrate.ts)
  extras: string[] // stiker harian / langka / emas, terpisah dari 17 stiker cerita
  bondMax: BondMax // bond tertinggi yang pernah dicapai: penentu hadiah
  wear: Record<'choco' | 'cotton', WearId | null>
  // --- Fase 2 (mekanik santai, lihat cozy.ts)
  tod: number // waktu pilihan setelah tamat: 0 pagi, 1 sore, 2 malam (bawaan malam = seperti sebelumnya)
  hideSeen: string[] // tempat petak umpet yang pernah ditemukan
  // --- Fase 3 (lihat delivery.ts, decor.ts, photo.ts)
  delivery: Delivery | null // pesanan yang sedang diantar sendiri (opsional, tanpa waktu)
  delivered: number // jumlah pesanan yang diantar sendiri
  decor: Record<string, string> // titik hias → pilihan yang dipasang
  owned: string[] // barang hias yang sudah dibeli: 'titik:pilihan'
  photo: PhotoSave // catatan foto (isi fotonya sendiri TIDAK di simpanan, lihat photo.ts)
  // --- Fase 4
  fest: FestSave
  kite: KiteSave
  isle: IsleSave
  // --- Dunia harian Fase 1
  lapak: LapakSave
  // --- cozy v2 (migrate.ts, econ.ts): satu dompet kelopak ✿ untuk barang. ♥ tetap milik cerita.
  sv: number // versi isi simpanan (lihat migrate.ts)
  kelopak: number // saldo kelopak ✿
  earnedTotal: number // ✿ yang pernah didapat, HANYA naik (pembanding progres cloud, pengganti saldo)
  wallet: WalletSave // batas harian lunak, misi terbawa, pencairan keping lama, surat pembuka, kupon
  shop: Record<string, ShopSave> // toko v2 (bunga, nanti roti): pelanggan, langganan, dekor, resep
  lemari: LemariSave // Fase 5b: lemari Putri + barang kucing (lemari.ts)
  go: (phase: Phase) => void
  open: (id: EvidenceId) => void
  solve: () => void
  back: () => void
  setDigit: (i: number, v: number) => void
  show: (o: Overlay) => void
  set: (p: Partial<Pick<Game, 'mochi' | 'flower' | 'gave' | 'watched' | 'letterRead' | 'wished' | 'cake' | 'bouquet' | 'errand'>>) => void
  collect: (i: number) => void
  addReel: (r: ReelId) => void
  addTreat: (n: number) => void
  recordArcade: (game: string, r: { score: number; combo: number; level: number }) => boolean // true = rekor baru
  addBond: (cat: 'choco' | 'cotton', v: number) => void
  stat: (p: Partial<Stats>) => void
  flag: (f: string) => void
  restart: () => void
}

export const useGame = create<Game>()(
  persist(
    (set, get) => ({
      phase: 'start',
      active: null,
      solved: [],
      digits: [0, 0, 0, 0],
      unlocked: false,
      letterRead: false,
      wished: false,
      overlay: null,
      mochi: 'unknown',
      flower: null,
      gave: false,
      watched: false,
      hearts: [],
      reels: [],
      flags: [],
      cake: null,
      bouquet: null,
      treats: 3,
      bond: { choco: 0, cotton: 0 },
      stickers: [],
      stats: STATS0,
      errand: null,
      daily: DAILY0,
      arcade: {},
      fishBook: {},
      orders: ORDERS0,
      coins: 0,
      extras: [],
      bondMax: { choco: 0, cotton: 0 },
      wear: { choco: null, cotton: null },
      tod: 2,
      hideSeen: [],
      delivery: null,
      delivered: 0,
      decor: {},
      owned: [],
      photo: PHOTO0,
      fest: FEST0,
      kite: KITE0,
      isle: ISLE0,
      lapak: LAPAK0,
      sv: SV,
      kelopak: 0,
      earnedTotal: 0,
      wallet: WALLET0,
      shop: { bunga: SHOP0 },
      lemari: LEMARI0,
      go:(phase) => set({ phase, overlay: null }),
      open: (id) => set({ active: id, phase: 'puzzle', overlay: null }),
      solve: () => {
        const a = get().active
        if (!a) return
        set((s) => ({ solved: s.solved.includes(a) ? s.solved : [...s.solved, a], phase: 'solved' }))
      },
      back: () => set({ phase: 'world', active: null }),
      setDigit: (i, v) => {
        if (get().phase !== 'lock') return
        const digits = [...get().digits]
        digits[i] = ((v % 10) + 10) % 10
        set({ digits })
        if (digits.join('') === CODE) setTimeout(() => set({ phase: 'opening', unlocked: true }), 500)
      },
      show: (overlay) => set({ overlay }),
      set: (p) => set(p),
      stat: (p) => set((s) => ({ stats: { ...s.stats, ...p } })),
      addTreat: (n) => set((s) => ({ treats: Math.max(0, s.treats + n) })),
      recordArcade: (game, r) => {
        const a = get().arcade[game] ?? ARC0
        const today = dayKey()
        const same = a.day === today
        const rec = r.score > a.best
        set((s) => ({
          arcade: {
            ...s.arcade,
            [game]: {
              best: Math.max(a.best, r.score),
              last: r.score,
              combo: Math.max(a.combo, r.combo),
              level: Math.max(a.level, r.level),
              plays: a.plays + 1,
              day: today,
              dayBest: same ? Math.max(a.dayBest, r.score) : r.score,
              prev: same ? a.prev : a.dayBest,
            },
          },
        }))
        return rec
      },
      addBond: (cat, v) =>
        set((s) => {
          const b = Math.min(5, Math.max(0, s.bond[cat] + v))
          return { bond: { ...s.bond, [cat]: b }, bondMax: { ...s.bondMax, [cat]: Math.max(s.bondMax[cat], b) } }
        }),
      addReel: (r) => set((s) => (s.reels.includes(r) ? s : { reels: [...s.reels, r] })),
      collect: (i) => set((s) => (s.hearts.includes(i) ? s : { hearts: [...s.hearts, i] })),
      flag: (f) => set((s) => (s.flags.includes(f) ? s : { flags: [...s.flags, f] })),
      // main lagi: progres cerita direset, tapi Buku Stiker & catatan (ikan, lompat, resep) tetap jadi koleksi
      restart: () =>
        set({ phase: 'intro', solved: [], digits: [0, 0, 0, 0], active: null, unlocked: false, letterRead: false, wished: false, overlay: null, mochi: 'unknown', flower: null, gave: false, watched: false, hearts: [], reels: [], flags: [], cake: null, bouquet: null, treats: 3, bond: { choco: 0, cotton: 0 }, stats: { ...get().stats, hintUsed: false }, errand: null, delivery: null }),
    }),
    {
      name: 'opb-v2',
      partialize: (s) => ({
        solved: s.solved,
        unlocked: s.unlocked,
        letterRead: s.letterRead,
        wished: s.wished,
        mochi: s.mochi,
        flower: s.flower,
        gave: s.gave,
        watched: s.watched,
        hearts: s.hearts,
        reels: s.reels,
        flags: s.flags,
        cake: s.cake,
        bouquet: s.bouquet,
        treats: s.treats,
        bond: s.bond,
        stickers: s.stickers,
        stats: s.stats,
        errand: s.errand,
        daily: s.daily,
        arcade: s.arcade,
        fishBook: s.fishBook,
        orders: s.orders,
        coins: s.coins,
        extras: s.extras,
        bondMax: s.bondMax,
        wear: s.wear,
        tod: s.tod,
        hideSeen: s.hideSeen,
        delivery: s.delivery,
        delivered: s.delivered,
        decor: s.decor,
        owned: s.owned,
        photo: s.photo,
        fest: s.fest,
        kite: s.kite,
        isle: s.isle,
        lapak: s.lapak,
        sv: s.sv,
        kelopak: s.kelopak,
        earnedTotal: s.earnedTotal,
        wallet: s.wallet,
        shop: s.shop,
        lemari: s.lemari,
      }),
      // simpanan lama tanpa field baru: isi default. migrate() = fungsi yang SAMA dengan save.ts progressOf()
      merge: (p, cur) => {
        const o = migrate((p ?? {}) as Record<string, unknown>) as Partial<Game>
        const b = o.bond ?? cur.bond
        return {
          ...cur,
          ...o,
          stats: { ...STATS0, ...o.stats },
          // streak lama → hari main: streak terbaik (atau streak berjalan) jadi nilai awal, tidak ada yang hilang
          daily: ((d) => (d.days ? d : { ...d, days: Math.max(d.best || 0, d.streak || 0) }))({ ...DAILY0, ...o.daily }),
          orders: { ...ORDERS0, ...o.orders },
          arcade: { tangkap: legacyArcade(), ...o.arcade },
          fishBook: { ...legacyBook(), ...o.fishBook },
          bondMax: o.bondMax ?? { choco: b.choco, cotton: b.cotton },
          photo: { ...PHOTO0, ...o.photo },
          fest: { ...FEST0, ...o.fest },
          kite: { ...KITE0, ...o.kite },
          isle: { ...ISLE0, ...o.isle },
          lapak: { ...LAPAK0, ...o.lapak },
          decor: { ...o.decor },
          wallet: { ...WALLET0, ...o.wallet },
          lemari: { ...LEMARI0, ...o.lemari, wear: { ...LEMARI0.wear, ...o.lemari?.wear } },
          shop: Object.fromEntries(Object.entries({ bunga: SHOP0, ...o.shop }).map(([k, v]) => [k, { ...SHOP0, ...v }])),
        }
      },
    },
  ),
)

export const evidenceOf = (id: EvidenceId) => EVIDENCE.find((e) => e.id === id)!
export const allReels = (r: ReelId[]) => r.length >= 3
export const allSolved = (solved: EvidenceId[]) => EVIDENCE.every((e) => solved.includes(e.id))
