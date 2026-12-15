import { showBanner } from './banner'
import { dayDiff, dayKey, pickOf, rngOf, shuffled } from './rng'
import { snd } from './audio'
import { earnExtra, extrasLeft, randomExtra } from './stickers'
import { DAILY0, useGame } from './store'
import { toast } from './toast'
import type { IconName } from './ui/icons'
import { HEARTS } from './world/layout'

// Misi Harian: 3 misi per tanggal (benih = tanggal lokal, jadi sama untuk semua pemain yang ceritanya
// sudah selesai). Misi yang butuh bagian cerita yang belum terbuka diganti misi berikutnya di urutan hari itu.

export type MissionId = 'ikan' | 'camilan' | 'arcade' | 'pesanan' | 'buket' | 'kue' | 'foto' | 'hati' | 'main'
export interface DailyState {
  date: string
  ids: MissionId[]
  prog: Partial<Record<MissionId, number>>
  done: MissionId[]
  beat: number // skor arcade yang harus dikalahkan hari ini (skor terbaik di hari main sebelumnya)
  chest: boolean // hadiah 3/3 sudah diambil
  seen: boolean // panel misi sudah dibuka hari ini
  streak: number // (lama, tidak dipakai lagi) streak berturut-turut — tetap disimpan supaya simpanan lama valid
  best: number // (lama) streak terbaik — jadi nilai awal `days` saat migrasi (store.ts)
  lastDate: string // hari main terakhir yang tercatat
  days: number // HARI MAIN: kumulatif, hanya bertambah, tidak pernah reset karena absen
}

type G = ReturnType<typeof useGame.getState>
interface Mission {
  name: string
  where: string
  goal: number
  icon: IconName
  glyph: string
  open: (g: G) => boolean
}
const always = () => true
export const MISSIONS: Record<MissionId, Mission> = {
  ikan: { name: 'Tangkap 3 ikan', where: 'Kakek Laut · Pantai Selatan', goal: 3, icon: 'fish', glyph: '🐟', open: always },
  camilan: { name: 'Beri 2 camilan ke kucing', where: 'ketuk Choco atau Cotton, pilih camilan', goal: 2, icon: 'cat', glyph: '🐱', open: always },
  arcade: { name: 'Main Tangkap Hati', where: 'Mesin Arcade di desa', goal: 1, icon: 'joystick', glyph: '🕹️', open: always },
  pesanan: { name: 'Selesaikan 1 pesanan pelanggan', where: 'Pak Roti atau Bu Melati', goal: 1, icon: 'bag', glyph: '📦', open: (g) => g.errand === 'done' },
  buket: { name: 'Rangkai 1 buket', where: 'Toko Bunga Bu Melati', goal: 1, icon: 'flower', glyph: '💐', open: (g) => g.mochi === 'home' },
  kue: { name: 'Hias 1 kue', where: 'Dapur Pak Roti', goal: 1, icon: 'cake', glyph: '🎂', open: always },
  foto: { name: 'Foto di Photobooth', where: 'Photobooth di desa', goal: 1, icon: 'camera', glyph: '📷', open: always },
  hati: { name: 'Temukan 1 hati kecil', where: 'keliling desa, Choco bisa mengendusnya', goal: 1, icon: 'heart', glyph: '♥', open: always },
  main: { name: 'Ajak Choco atau Cotton main', where: 'ketuk kucingnya, lalu lempar bola / benang', goal: 1, icon: 'cat', glyph: '🐱', open: always },
}
const POOL = Object.keys(MISSIONS) as MissionId[]
export const missionName = (id: MissionId, d: DailyState) => (id === 'arcade' && d.beat > 0 ? `Arcade: lewati skor ${d.beat}` : MISSIONS[id].name)

const order = (date: string) => shuffled(POOL, rngOf('misi-' + date))
export const missionsFor = (date: string, g: G) =>
  order(date)
    .filter((id) => MISSIONS[id].open(g))
    .slice(0, 3)

// Hari main (pengganti streak berturut-turut, rencana C6): berapa tanggal berbeda pemain pernah menyelesaikan
// misi / panen / berjualan. Hanya bertambah — absen sehari, seminggu, atau setahun tidak mengurangi apa pun.
export const playDays = (d: DailyState) => d.days ?? 0

// Dipanggil saat masuk, tiap beberapa detik, saat tab kembali aktif, dan sebelum tiap kemajuan dicatat.
export function ensureDaily() {
  const g = useGame.getState()
  const d = g.daily
  const today = dayKey()
  if (d.date !== today) {
    const a = g.arcade.tangkap
    useGame.setState({ daily: { ...DAILY0, date: today, ids: missionsFor(today, g), beat: a ? (a.day === today ? a.prev : a.dayBest) : 0, streak: d.streak, best: d.best, lastDate: d.lastDate, days: playDays(d) } })
    return
  }
  // cerita diulang dari awal di tengah hari: misi yang jadi terkunci diganti
  if (d.ids.some((id) => !d.done.includes(id) && !MISSIONS[id].open(g))) {
    const spare = order(today).filter((id) => MISSIONS[id].open(g) && !d.ids.includes(id))
    useGame.setState({ daily: { ...d, ids: d.ids.map((id) => (d.done.includes(id) || MISSIONS[id].open(g) ? id : (spare.shift() ?? id))) } })
  }
}

// ---------------------------------------------------------------------------
// hadiah

type Reward = 'camilan' | 'koin' | 'stiker'
export const REWARD: Record<Reward, { text: string; icon: IconName }> = {
  camilan: { text: '2 camilan kucing', icon: 'fish' },
  koin: { text: '1 hati bonus', icon: 'heart' },
  stiker: { text: 'stiker acak', icon: 'star' },
}
// sudah ditentukan tanggal, jadi bisa ditampilkan sebelum misinya selesai
export function rewardOf(date: string, id: MissionId): Reward {
  return pickOf<Reward>(['camilan', 'koin', 'stiker'], rngOf(`hadiah-${date}-${id}`))
}
// beri satu stiker dari jenis itu; kalau koleksinya sudah lengkap, ganti hati bonus
export function giveSticker(kind: 'harian' | 'langka', coins: number, seed: string): string {
  if (!extrasLeft(kind)) {
    useGame.getState().addCoins(coins)
    return `${coins} hati bonus`
  }
  const s = randomExtra(kind, rngOf(seed))
  earnExtra(s.id, true)
  return `stiker ${s.name} ${s.glyph}`
}
function give(date: string, id: MissionId): string {
  const r = rewardOf(date, id)
  const g = useGame.getState()
  if (r === 'stiker') return giveSticker('harian', 2, `stiker-${date}-${id}`)
  if (r === 'camilan') g.addTreat(2)
  else g.addCoins(1)
  return REWARD[r].text
}

// ---------------------------------------------------------------------------
// kemajuan

export function progress(id: MissionId, n = 1) {
  ensureDaily()
  const d = useGame.getState().daily
  if (!d.ids.includes(id) || d.done.includes(id)) return
  const goal = MISSIONS[id].goal
  const v = Math.min(goal, (d.prog[id] ?? 0) + n)
  const prog = { ...d.prog, [id]: v }
  if (v < goal) {
    useGame.setState({ daily: { ...d, prog } })
    if (id === 'ikan') toast(`misi harian: ikan ${v}/${goal}`)
    return
  }
  const done = [...d.done, id]
  const chest = done.length >= 3
  useGame.setState({ daily: { ...d, prog, done, chest } })
  const got = give(d.date, id)
  showBanner(missionName(id, d), `hadiah: ${got}`, MISSIONS[id].glyph, 'misi selesai!')
  snd.sticker()
  markPlayDay()
  if (chest) showBanner('3 dari 3 misi beres', `hadiah harian: ${giveSticker('langka', 3, `peti-${d.date}`)}`, '🎁', 'hadiah spesial!')
}

// Catat hari ini sebagai hari main (sekali per tanggal). Dipanggil saat misi selesai, panen, atau berjualan di lapak.
// Jam perangkat dimundurkan (selisih negatif): tidak dihitung, dan tidak ada yang berkurang.
export function markPlayDay() {
  ensureDaily()
  const d = useGame.getState().daily
  if (!(dayDiff(d.lastDate, d.date) > 0)) return
  const days = playDays(d) + 1
  useGame.setState({ daily: { ...d, days, lastDate: d.date } })
  dayGift(days)
}

// Hari main ke-30: stiker emas besar (sekali). Tiap kelipatan 7: stiker emas, atau hati bonus kalau sudah punya.
function dayGift(days: number) {
  if (days >= 30 && earnExtra('emas30', true)) showBanner('Stiker Emas 30 Hari', `hari ke-${days} di desa, makasih sudah sering mampir!`, '👑', 'hari main')
  else if (days % 7 === 0) {
    if (earnExtra('emas7', true)) showBanner('Stiker Emas 7 Hari', `hari ke-${days} di desa`, '🏅', 'hari main')
    else {
      useGame.getState().addCoins(5)
      showBanner(`Hari ke-${days} di desa`, 'hadiah: 5 hati bonus', '🌼', 'hari main')
    }
  } else if (days > 1) showBanner(`Hari ke-${days} di desa`, `${7 - (days % 7)} hari main lagi ada hadiah emas · tidak harus berturut-turut`, '🌼', 'hari main')
}

// Misi 'hati' saat 8 hati cerita sudah habis: satu hati harian muncul di salah satu tempatnya.
export function dailyHeart(g: G): number | null {
  const d = g.daily
  if (g.hearts.length < HEARTS.length || !d.ids.includes('hati') || d.done.includes('hati')) return null
  return Math.floor(rngOf('hati-' + d.date)() * HEARTS.length)
}
