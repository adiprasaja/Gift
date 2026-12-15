import { create } from 'zustand'
import { useGame, FEST0 } from './store'
import { toast } from './toast'
import { showBanner } from './banner'
import { earnExtra } from './stickers'
import { earnBonus } from './econ'
import { snd } from './audio'

// C6 — Festival Lentera mingguan (Fase 4). Arah Galih: COZY.
//  - Hanya setelah cerita tamat (`concluded`). Tidak ada kembang api, tidak ada lagu ulang tahun: ending tetap
//    satu-satunya malam "besar". Festival = malam pantai yang tenang: lentera, dua permainan kecil, warga & kucing.
//  - Kegiatan biasa (pesanan, ikan, petak umpet, foto, antar, layangan, serangga) menyalakan lentera desa 0/8.
//    Lentera TIDAK pernah berkurang/padam. Penuh → festival bisa diadakan sekali per minggu (Senin-Minggu).
//    Kalau minggu ini sudah, lentera tetap menunggu sampai minggu depan (tidak ada yang hilang).
//  - Tanpa timer, tanpa gagal. Hadiah: lentera hias rumah (sekali), stiker mingguan bergilir, satu kalimat baru.

export const FEST_NEED = 8
export type FestSrc = 'pesanan' | 'ikan' | 'umpet' | 'foto' | 'antar' | 'layang' | 'serangga' | 'cemara' | 'lapak'
const SRC_NAME: Record<FestSrc, string> = {
  pesanan: 'pesanan selesai',
  ikan: 'ikan tertangkap',
  umpet: 'petak umpet',
  foto: 'foto kenangan',
  antar: 'antar sendiri',
  layang: 'layang-layang',
  serangga: 'mengamati serangga',
  cemara: 'jalan-jalan di Pulau Cemara',
  lapak: 'berjualan di Lapak Bunga',
}

/** kunci minggu: tanggal hari Senin minggu ini (waktu lokal) */
export function weekKey(d = new Date()) {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7))
  const p = (n: number) => String(n).padStart(2, '0')
  return `mg-${m.getFullYear()}-${p(m.getMonth() + 1)}-${p(m.getDate())}`
}

type G = ReturnType<typeof useGame.getState>
export const festOpen = (g: G) => g.flags.includes('concluded')
export const festHeldThisWeek = (g: G) => (g.fest ?? FEST0).held.includes(weekKey())
export const festReady = (g: G) => festOpen(g) && (g.fest ?? FEST0).fill >= FEST_NEED && !festHeldThisWeek(g)

/** satu kegiatan selesai → satu lentera menyala (hanya setelah tamat; maksimal FEST_NEED) */
export function festAdd(src: FestSrc) {
  const g = useGame.getState()
  if (!festOpen(g) || useFest.getState().on) return
  const f = g.fest ?? FEST0
  if (f.fill >= FEST_NEED) return
  const fill = f.fill + 1
  useGame.setState({ fest: { ...f, fill } })
  if (fill >= FEST_NEED) {
    setTimeout(() => {
      if (festHeldThisWeek(useGame.getState())) showBanner('Lentera Desa Penuh', 'festival berikutnya minggu depan · lenteranya tetap menyala', '🏮', 'festival')
      else showBanner('Festival Lentera!', 'semua lentera menyala · datang ke lapak lentera di Pantai Selatan', '🏮', 'festival')
      snd.chapter()
    }, 900)
  } else setTimeout(() => toast(`🏮 lentera desa ${fill}/${FEST_NEED} · ${SRC_NAME[src]}`, 2200), 700)
}

// ---- malam festival (keadaan sementara, tidak disimpan: tutup aplikasi = festival selesai tanpa hadiah hilang)
export type FestGame = 'motif' | 'untai'
interface FestNow {
  on: boolean
  lanterns: number // lentera yang sudah dilepas malam ini (dunia 3D membacanya)
  played: Record<FestGame, boolean>
  game: FestGame | null // jendela permainan yang sedang terbuka
}
export const useFest = create<FestNow>(() => ({ on: false, lanterns: 0, played: { motif: false, untai: false }, game: null }))
export const MAX_LANTERNS = 12

// Satu kalimat baru tiap festival (bergilir). Diucapkan warga, bukan bagian cerita.
export const FEST_LINES: [string, string][] = [
  ['Bu Melati', 'Lentera yang dilepas bareng-bareng terbangnya lebih pelan. Katanya biar sempat saling lihat.'],
  ['Pak Roti', 'Roti festival itu sama saja dengan roti biasa. Bedanya, dimakan sambil lihat langit.'],
  ['Kak Rimba', 'Dari mercusuar, lentera kalian kelihatan seperti bintang yang pulang.'],
  ['Pak Pos', 'Minggu ini tidak ada surat. Tapi rasanya semua orang sudah saling menyampaikan sesuatu.'],
  ['Bu Melati', 'Choco dan Cotton duduk paling depan. Mereka tahu tempat terbaik.'],
  ['Pak Roti', 'Kalau lenteranya miring, tidak apa-apa. Yang penting terbang.'],
  ['Kak Rimba', 'Laut malam ini tenang sekali. Pas buat menitip harapan kecil.'],
  ['Pak Pos', 'Sampai minggu depan, ya. Desa ini selalu menunggu.'],
]
const FEST_STICKERS = ['f-lentera', 'f-perahu', 'f-bulan', 'f-kunang']

export const festApi = {
  start: () => {},
  release: () => {},
  end: () => {},
}

festApi.start = () => {
  const g = useGame.getState()
  if (!festReady(g) || useFest.getState().on) return
  useFest.setState({ on: true, lanterns: 0, played: { motif: false, untai: false }, game: null })
  snd.chapter()
  showBanner('Malam Festival Lentera', 'lepas lentera, main santai, duduk bareng warga', '🏮', 'festival')
}

festApi.release = () => {
  const f = useFest.getState()
  if (!f.on || f.lanterns >= MAX_LANTERNS) return
  useFest.setState({ lanterns: f.lanterns + 1 })
  snd.whoosh()
  if (f.lanterns === 0) setTimeout(() => toast('lenteranya terbang pelan… 🏮', 2200), 300)
}

/** permainan kecil selesai: kantong bonus 10 ✿ sekali per permainan per festival */
export function festGameDone(k: FestGame) {
  const f = useFest.getState()
  if (!f.on) return
  if (!f.played[k]) {
    const n = earnBonus(10)
    snd.sparkle()
    toast(n ? `selesai! +${n} ✿` : 'selesai! seru ya', 2200)
  }
  useFest.setState({ played: { ...f.played, [k]: true }, game: null })
}

festApi.end = () => {
  const f = useFest.getState()
  if (!f.on) return
  const g = useGame.getState()
  const fest = g.fest ?? FEST0
  const n = fest.n
  // hadiah: lentera hias rumah (sekali), stiker bergilir, satu kalimat baru
  const owned = g.owned.includes('lentera:festival') ? g.owned : [...g.owned, 'lentera:festival']
  useGame.setState({ fest: { fill: 0, held: [...fest.held.filter((w) => w >= weekKey(new Date(Date.now() - 60 * 864e5))), weekKey()], n: n + 1 }, owned })
  useFest.setState({ on: false, game: null })
  const sticker = FEST_STICKERS[n % FEST_STICKERS.length]
  const got = earnExtra(sticker, true)
  const [who, line] = FEST_LINES[n % FEST_LINES.length]
  const pay = got ? 0 : earnBonus(20) // semua stiker festival sudah ada: ganti kantong bonus
  showBanner('Festival Selesai', got ? 'stiker festival baru · lentera hias bisa dipasang di rumah' : `${pay ? `+${pay} ✿ · ` : ''}lentera hias bisa dipasang di rumah`, '🏮', 'terima kasih')
  setTimeout(() => toast(`${who}: “${line}”`, 6000), 2600)
  snd.fanfare()
}
