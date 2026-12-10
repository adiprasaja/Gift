import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { CODE, EVIDENCE, type EvidenceId, type FlowerId } from './content'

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
export type Overlay = 'letter' | 'wish' | 'arcade' | 'photobooth' | 'florist' | 'journal' | 'fishing' | 'bakery' | null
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
}
// antar pesanan: roti hangat (Pak Roti → Kakek Laut) → kerang (Kakek → Bu Melati) → pita (hadiah)
export type Errand = null | 'roti' | 'kerang' | 'done'
const STATS0: Stats = { fish: 0, jumps: 0, recipes: [], hintUsed: false }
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
      go: (phase) => set({ phase, overlay: null }),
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
      addBond: (cat, v) => set((s) => ({ bond: { ...s.bond, [cat]: Math.min(5, Math.max(0, s.bond[cat] + v)) } })),
      addReel: (r) => set((s) => (s.reels.includes(r) ? s : { reels: [...s.reels, r] })),
      collect: (i) => set((s) => (s.hearts.includes(i) ? s : { hearts: [...s.hearts, i] })),
      flag: (f) => set((s) => (s.flags.includes(f) ? s : { flags: [...s.flags, f] })),
      // main lagi: progres cerita direset, tapi Buku Stiker & catatan (ikan, lompat, resep) tetap jadi koleksi
      restart: () =>
        set({ phase: 'intro', solved: [], digits: [0, 0, 0, 0], active: null, unlocked: false, letterRead: false, wished: false, overlay: null, mochi: 'unknown', flower: null, gave: false, watched: false, hearts: [], reels: [], flags: [], cake: null, bouquet: null, treats: 3, bond: { choco: 0, cotton: 0 }, stats: { ...get().stats, hintUsed: false }, errand: null }),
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
      }),
      // simpanan lama tanpa field baru: isi default
      merge: (p, cur) => ({ ...cur, ...(p as object), stats: { ...STATS0, ...((p as { stats?: Stats })?.stats ?? {}) } }),
    },
  ),
)

export const evidenceOf = (id: EvidenceId) => EVIDENCE.find((e) => e.id === id)!
export const allReels = (r: ReelId[]) => r.length >= 3
export const allSolved = (solved: EvidenceId[]) => EVIDENCE.every((e) => solved.includes(e.id))
