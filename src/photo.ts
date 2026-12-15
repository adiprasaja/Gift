import { create } from 'zustand'
import { BOND_GIFTS, giftOpen } from './bond'
import { decorated } from './decor'
import { dayKey, rngOf, shuffled } from './rng'
import { earnExtra } from './stickers'
import { useGame } from './store'
import { festAdd } from './festival'
import { earnBonus } from './econ'

// C4 — Foto Kenangan (cozy): mode kamera di dunia 3D, 3 permintaan foto santai per hari (tanpa batas
// waktu dalam hari itu, tanpa gagal: foto yang tidak cocok tetap masuk album), album, foto favorit dipajang.
//
// PENTING: isi foto disimpan di perangkat ini saja (localStorage 'gift-photos'), TIDAK ikut ekspor/impor
// maupun cloud save (batas server 256 KB). Yang ikut simpanan hanya catatan kecil di store.photo.
// Album menuliskan ini dengan jelas + menyediakan tombol unduh per foto.

const KEY = 'gift-photos'
export const MAX_PHOTOS = 24
export const PHOTO_W = 480 // lebar foto tersimpan (≈20-35 KB JPEG per foto)
export interface Photo {
  id: string
  at: number
  url: string // data:image/jpeg
  reqs: string[] // permintaan yang dipenuhi foto ini
}
function load(): Photo[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((p) => p && typeof p.id === 'string' && typeof p.url === 'string' && p.url.startsWith('data:image/')) : []
  } catch {
    return []
  }
}
export const usePhotos = create<{ list: Photo[] }>(() => ({ list: load() }))
function persist(list: Photo[]) {
  // penyimpanan penuh: buang foto paling lama yang bukan favorit sampai muat
  const fav = useGame.getState().photo.fav
  let l = list
  for (;;) {
    try {
      localStorage.setItem(KEY, JSON.stringify(l))
      break
    } catch {
      const i = l.findIndex((p) => p.id !== fav)
      if (i < 0 || l.length <= 1) break
      l = l.filter((_, k) => k !== i)
    }
  }
  usePhotos.setState({ list: l })
  return l
}
export const photoUrl = (id: string) => usePhotos.getState().list.find((p) => p.id === id)?.url ?? null
export function removePhoto(id: string) {
  persist(usePhotos.getState().list.filter((p) => p.id !== id))
  const g = useGame.getState()
  if (g.photo.fav === id) useGame.setState({ photo: { ...g.photo, fav: null } })
}
export function setFav(id: string | null) {
  useGame.setState((s) => ({ photo: { ...s.photo, fav: id } }))
}

// ---- permintaan foto
export interface Shot {
  scene: 'village' | 'room'
  choco: { seen: boolean; d: number; pose: string; wear: boolean }
  cotton: { seen: boolean; d: number; pose: string; wear: boolean; fountain: number }
  daytime: number // 0 siang .. 2 malam
  ride: boolean
  beach: boolean
  windmill: boolean
  house: boolean
  lighthouse: boolean // Fase 4
}
type G = ReturnType<typeof useGame.getState>
export interface Req {
  id: string
  text: string
  icon: string
  can: (g: G) => boolean // bisa dipenuhi dengan progres sekarang?
  ok: (s: Shot) => boolean
}
const home = (g: G) => g.mochi === 'home'
const near = (c: { seen: boolean; d: number }, max = 7) => c.seen && c.d < max
export const REQS: Req[] = [
  { id: 'cotton-tidur', text: 'Cotton yang sedang tidur', icon: '💤', can: home, ok: (s) => near(s.cotton) && s.cotton.pose === 'sleep' },
  { id: 'choco-tidur', text: 'Choco yang sedang tidur', icon: '😴', can: () => true, ok: (s) => near(s.choco) && s.choco.pose === 'sleep' },
  { id: 'berdua', text: 'Choco & Cotton dalam satu foto', icon: '🐱', can: home, ok: (s) => near(s.choco, 8) && near(s.cotton, 8) },
  { id: 'aksesori', text: 'kucing yang memakai aksesori', icon: '🎀', can: (g) => BOND_GIFTS.some((x) => x.kind === 'acc' && giftOpen(x, g.bondMax)), ok: (s) => (near(s.choco) && s.choco.wear) || (near(s.cotton) && s.cotton.wear) },
  { id: 'senja', text: 'kucing saat langit senja', icon: '🌇', can: (g) => g.flags.includes('concluded'), ok: (s) => s.scene === 'village' && Math.abs(s.daytime - 1) < 0.3 && (near(s.choco) || near(s.cotton)) },
  { id: 'malam', text: 'kucing di bawah langit malam', icon: '🌙', can: (g) => g.flags.includes('concluded') || g.unlocked, ok: (s) => s.scene === 'village' && s.daytime > 1.7 && (near(s.choco) || near(s.cotton)) },
  { id: 'kincir', text: 'kincir angin di utara desa', icon: '🌾', can: () => true, ok: (s) => s.windmill },
  { id: 'mancur', text: 'Cotton di dekat air mancur taman', icon: '⛲', can: home, ok: (s) => near(s.cotton) && s.cotton.fountain < 4.5 },
  { id: 'pantai', text: 'kucing di Pantai Selatan', icon: '🏖️', can: () => true, ok: (s) => s.beach && (near(s.choco) || near(s.cotton)) },
  { id: 'motor', text: 'jalan-jalan naik motor', icon: '🛵', can: (g) => g.solved.includes('route'), ok: (s) => s.ride },
  { id: 'rumah', text: 'rumah yang sudah dihias', icon: '🏡', can: (g) => decorated(g.decor) > 0, ok: (s) => s.house },
  // Fase 4: Pulau Cemara (selalu bisa: pulau terbuka sejak awal)
  { id: 'mercusuar', text: 'mercusuar di Pulau Cemara', icon: '🗼', can: () => true, ok: (s) => s.lighthouse },
  { id: 'dalam', text: 'kucing di dalam rumah', icon: '🛋️', can: (g) => g.unlocked, ok: (s) => s.scene === 'room' && (near(s.choco, 6) || near(s.cotton, 6)) },
]
/** 3 permintaan hari ini (sama sepanjang hari, hanya yang bisa dipenuhi dengan progres sekarang) */
export function todayReqs(g: G, day = dayKey()) {
  const can = REQS.filter((r) => r.can(g))
  return shuffled(can, rngOf('foto-' + day)).slice(0, 3)
}
export const reqDone = (g: G, id: string, day = dayKey()) => g.photo.done.includes(`${day}:${id}`)

// ---- mode kamera (dibuka dari HUD; dunia 3D yang memotret, lihat world/Photo.tsx)
export const usePhotoMode = create<{ on: boolean; snap: number; live: string[] }>(() => ({ on: false, snap: 0, live: [] }))
export const photoApi = { snap: () => usePhotoMode.setState((s) => ({ snap: s.snap + 1 })) }

/** dipanggil world/Photo.tsx setelah gambar diambil. Mengembalikan permintaan yang baru terpenuhi. */
// kelopak dari foto terakhir (0 = tidak ada / kantong bonus sudah lunak), dibaca world/Photo.tsx untuk toast
export let photoPay = 0
export function savePhoto(url: string, shot: Shot): string[] {
  const g = useGame.getState()
  const day = dayKey()
  const fresh = todayReqs(g, day).filter((r) => !reqDone(g, r.id, day) && r.ok(shot))
  const id = Date.now().toString(36)
  const list = [{ id, at: Date.now(), url, reqs: fresh.map((r) => r.id) }, ...usePhotos.getState().list]
  // album penuh: foto paling lama (bukan favorit) yang keluar
  const fav = g.photo.fav
  while (list.length > MAX_PHOTOS) {
    const i = list.map((p) => p.id !== fav).lastIndexOf(true)
    list.splice(i, 1)
  }
  persist(list)
  // catatan hanya untuk hari ini (simpanan tetap kecil)
  const done = [...g.photo.done.filter((k) => k.startsWith(day)), ...fresh.map((r) => `${day}:${r.id}`)]
  const got = g.photo.got + fresh.length
  useGame.setState({ photo: { ...g.photo, n: g.photo.n + 1, done, got } })
  if (fresh.length) {
    photoPay = earnBonus(10 * fresh.length) // kantong bonus: 10 ✿ per permintaan foto
    festAdd('foto')
  } else photoPay = 0
  if (got >= 6) earnExtra('album')
  return fresh.map((r) => r.text)
}
