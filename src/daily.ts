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
  streak: number
  best: number
  lastDate: string // hari terakhir yang masuk hitungan streak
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

// streak yang masih berlaku: hari terakhir = hari ini atau kemarin
export const streakNow = (d: DailyState, today = dayKey()) => (dayDiff(d.lastDate, today) <= 1 ? d.streak : 0)

// Dipanggil saat masuk, tiap beberapa detik, saat tab kembali aktif, dan sebelum tiap kemajuan dicatat.
export function ensureDaily() {
  const g = useGame.getState()
  const d = g.daily
  const today = dayKey()
  if (d.date !== today) {
    const a = g.arcade.tangkap
    useGame.setState({ daily: { ...DAILY0, date: today, ids: missionsFor(today, g), beat: a ? (a.day === today ? a.prev : a.dayBest) : 0, streak: streakNow(d, today), best: d.best, lastDate: d.lastDate } })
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
  // streak naik sekali per hari, saat misi pertama hari itu selesai.
  // Jam perangkat dimundurkan (selisih negatif): streak dibiarkan, tidak naik dan tidak putus.
  const gap = dayDiff(d.lastDate, d.date)
  const up = gap > 0
  const streak = up ? (gap === 1 ? d.streak : 0) + 1 : d.streak
  const chest = done.length >= 3
  useGame.setState({ daily: { ...d, prog, done, chest, streak, best: Math.max(d.best, streak), lastDate: up ? d.date : d.lastDate } })
  const got = give(d.date, id)
  showBanner(missionName(id, d), `hadiah: ${got}`, MISSIONS[id].glyph, 'misi selesai!')
  snd.sticker()
  if (up) streakGift(streak)
  if (chest) showBanner('3 dari 3 misi beres', `hadiah harian: ${giveSticker('langka', 3, `peti-${d.date}`)}`, '🎁', 'hadiah spesial!')
}

// Hari ke-30: stiker emas besar (sekali). Tiap kelipatan 7: stiker emas, atau hati bonus kalau sudah punya.
function streakGift(streak: number) {
  if (streak >= 30 && earnExtra('emas30', true)) showBanner('Stiker Emas 30 Hari', `streak ${streak} hari, hebat!`, '👑', 'streak!')
  else if (streak % 7 === 0) {
    if (earnExtra('emas7', true)) showBanner('Stiker Emas 7 Hari', `streak ${streak} hari, hebat!`, '🏅', 'streak!')
    else {
      useGame.getState().addCoins(5)
      showBanner(`Streak ${streak} hari`, 'hadiah: 5 hati bonus', '🔥', 'streak!')
    }
  } else if (streak > 1) showBanner(`${streak} hari berturut-turut`, `${7 - (streak % 7)} hari lagi ada hadiah emas`, '🔥', 'streak!')
}

// Misi 'hati' saat 8 hati cerita sudah habis: satu hati harian muncul di salah satu tempatnya.
export function dailyHeart(g: G): number | null {
  const d = g.daily
  if (g.hearts.length < HEARTS.length || !d.ids.includes('hati') || d.done.includes('hati')) return null
  return Math.floor(rngOf('hati-' + d.date)() * HEARTS.length)
}
