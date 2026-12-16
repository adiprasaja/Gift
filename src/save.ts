import { useAmbient } from './ambient'
import { FLOWERS } from './content'
import { MISSIONS, type MissionId } from './daily'
import { FISH } from './fishdata'
import { bouquetText, cakeText } from './orders'
import { validLapak } from './lapak'
import { LEMARI0, migrate, type LemariSave, type ShopSave, type WalletSave } from './migrate'
import { hash } from './rng'
import { useSettings } from './settings'
import { isRoti } from './shopData'
import { useGame } from './store'

// Simpanan sebagai satu paket: dipakai ekspor/impor manual, cadangan otomatis, dan cloud (cloud.ts).
// Isinya persis kunci localStorage, jadi simpanan lama yang diimpor melewati migrasi yang sama di store.ts.

const GAME = 'opb-v2' // cerita, arcade, buku ikan, misi & hari main, pesanan, koleksi, bond
const SETTINGS = 'gift-settings'
const MUTED = 'gift-muted'
const LEGACY = ['opb-arcade-best', 'opb-arcade-combo', 'gift-fishbook'] // kunci versi lama, masih dibaca saat migrasi
const LITE_KEY = 'gift-lite-2' // turunan dari settings.quality (lihat world/quality.ts)
const BACKUPS = 'gift-backups'
const EPOCH = 'gift-save-epoch'

// v2 (cozy v2): kelopak ✿ menggantikan hati bonus + keping lapak. Build lama menolak v2 dengan pesan
// "versi lebih baru" (GRILL K8), jadi kelopak tidak pernah terbaca sebagai hati bonus ×10.
export const SAVE_V = 2
export interface Save {
  app: 'desa-kecil'
  v: typeof SAVE_V
  at: number
  keys: Record<string, string>
}
type Progress = Partial<ReturnType<typeof useGame.getState>>

const pick = (s: ReturnType<typeof useGame.getState>) => useGame.persist.getOptions().partialize!(s) as Progress
const wrap = (state: unknown) => JSON.stringify({ state, version: 0 })

// Keadaan sekarang. Diambil dari memori (bukan localStorage), jadi hasil migrasi simpanan lama ikut.
export function takeSave(): Save {
  const keys: Save['keys'] = {
    [GAME]: wrap(pick(useGame.getState())),
    [SETTINGS]: wrap(useSettings.getState()),
    [MUTED]: wrap(useAmbient.getState()),
  }
  for (const k of LEGACY) {
    const v = localStorage.getItem(k)
    if (v !== null) keys[k] = v
  }
  return { app: 'desa-kecil', v: SAVE_V, at: Date.now(), keys }
}
const stateIn = (raw: string | undefined) => (JSON.parse(raw ?? '{}').state ?? {}) as Record<string, unknown>
// migrate() yang SAMA dengan store.ts merge(): simpanan v1 dibandingkan dalam satuan v2 (GRILL T-b)
export const progressOf = (s: Save) => migrate(stateIn(s.keys[GAME])) as Progress

// ---------------------------------------------------------------------------
// Baca & periksa. Simpanan rusak harus ditolak DI SINI: kalau lolos, game bisa macet tiap dibuka.

export class SaveError extends Error {}
const BROKEN = 'isi simpanan ini rusak, jadi tidak dipakai. progresmu yang sekarang aman.'

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const strings = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === 'string')
function sameShape(v: unknown, like: unknown): boolean {
  if (like === null) return v === null || typeof v === 'string' || isObj(v)
  if (Array.isArray(like)) return Array.isArray(v)
  if (isObj(like)) return isObj(v) && Object.keys(like).every((k) => !(k in v) || sameShape(v[k], like[k]))
  return typeof v === typeof like && (typeof v !== 'number' || Number.isFinite(v))
}
function checkGame(raw: Record<string, unknown>): Progress {
  const like = pick(useGame.getInitialState()) as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const k of Object.keys(like)) {
    if (!(k in raw)) continue // simpanan lama: diisi nilai awal oleh merge() di store.ts
    if (!sameShape(raw[k], like[k])) throw new SaveError(BROKEN)
    out[k] = raw[k]
  }
  const p = out as Progress
  const ok =
    [p.solved, p.reels, p.flags, p.stickers, p.extras, p.hideSeen].every((a) => !a || strings(a)) &&
    (p.tod === undefined || [0, 1, 2].includes(p.tod)) &&
    (!p.hearts || p.hearts.every(Number.isFinite)) &&
    (!p.flower || FLOWERS.some((f) => f.id === p.flower)) &&
    (!p.cake || Array.isArray(p.cake.tops)) &&
    (!p.bouquet || strings(p.bouquet.stems)) &&
    Object.values(p.arcade ?? {}).every(isObj) &&
    Object.values(p.fishBook ?? {}).every((n) => Number.isFinite(n)) &&
    (p.daily?.ids ?? []).every((id) => id in MISSIONS) &&
    // Fase 3: antar pesanan, hias rumah, catatan foto (fotonya sendiri tidak pernah ada di simpanan)
    (!p.delivery || (typeof p.delivery.who === 'string' && ['kue', 'buket'].includes(p.delivery.kind) && Number.isFinite(p.delivery.stars))) &&
    (!p.owned || strings(p.owned)) &&
    Object.values(p.decor ?? {}).every((v) => typeof v === 'string') &&
    (!p.photo || (strings(p.photo.done ?? []) && (p.photo.fav == null || typeof p.photo.fav === 'string'))) &&
    // Fase 4: festival lentera, layang-layang, Pulau Cemara
    (!p.fest || strings(p.fest.held ?? [])) &&
    (!p.isle || strings(p.isle.bugs ?? [])) &&
    (!p.kite || typeof (p.kite.motif ?? '') === 'string') &&
    // dunia harian Fase 1: kebun & lapak bunga
    (!p.lapak || validLapak(p.lapak)) &&
    // cozy v2: dompet kelopak & toko
    [p.kelopak, p.earnedTotal, p.sv].every((n) => n === undefined || n >= 0) &&
    (!p.wallet || validWallet(p.wallet)) &&
    (!p.shop || Object.values(p.shop).every(validShop)) &&
    // Fase 5b: lemari Putri + barang kucing
    (!p.lemari || validLemari(p.lemari))
  if (!ok) throw new SaveError(BROKEN)
  try {
    if (p.orders?.roti) cakeText(p.orders.roti)
    if (p.orders?.melati) bouquetText(p.orders.melati)
  } catch {
    throw new SaveError(BROKEN)
  }
  return p
}
function validLemari(l: LemariSave) {
  return (
    isObj(l) &&
    (l.owned === undefined || strings(l.owned)) &&
    (l.wear === undefined || (isObj(l.wear) && Object.values(l.wear).every((v) => typeof v === 'string'))) &&
    (l.wish === undefined || typeof l.wish === 'string') &&
    (l.salmon === undefined || nonNeg(l.salmon))
  )
}
const nonNeg = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0
function validWallet(w: WalletSave) {
  return (
    [w.cap, w.sold, w.soft, w.part, w.bonus, w.bsoft, w.bpart, w.got, w.bank, w.thaw].every((n) => n === undefined || nonNeg(n)) &&
    [w.day, w.thawDay, w.openDay].every((s) => s === undefined || typeof s === 'string') &&
    (w.paid === undefined || strings(w.paid)) &&
    (w.coupons === undefined || (Array.isArray(w.coupons) && w.coupons.every(nonNeg)))
  )
}
function validShop(sh: ShopSave) {
  return (
    isObj(sh) &&
    (sh.served === undefined || nonNeg(sh.served)) &&
    (sh.regs === undefined || (isObj(sh.regs) && Object.values(sh.regs).every(nonNeg))) &&
    (sh.decor === undefined || (isObj(sh.decor) && Object.values(sh.decor).every((v) => typeof v === 'string'))) &&
    [sh.owned, sh.recipes].every((a) => a === undefined || strings(a)) &&
    // Toko Roti (Fase 5a): etalase ≤8, oven ≤4 slot, tepung ≥0
    (sh.stock === undefined || (Array.isArray(sh.stock) && sh.stock.length <= 8 && sh.stock.every((b) => isObj(b) && isRoti(b.f) && nonNeg(b.stars) && typeof b.top === 'string'))) &&
    (sh.oven === undefined || (Array.isArray(sh.oven) && sh.oven.length <= 4 && sh.oven.every((o) => o === null || (isObj(o) && isRoti(o.f) && nonNeg(o.left))))) &&
    (sh.flour === undefined || nonNeg(sh.flour))
  )
}
function checkSettings(raw: Record<string, unknown>) {
  const like = useSettings.getInitialState()
  if (!sameShape(raw, like) || (raw.quality && !['auto', 'ringan', 'penuh'].includes(raw.quality as string))) throw new SaveError(BROKEN)
  return { ...like, ...raw }
}

// objek dari file / cloud → Save yang pasti aman dipasang
export function checkSave(o: unknown): Save {
  // isi mentah kunci opb-v2 (disalin langsung dari browser versi lama) juga diterima
  if (isObj(o) && isObj(o.state) && !o.app) o = { app: 'desa-kecil', v: 1, at: Date.now(), keys: { [GAME]: JSON.stringify(o) } }
  if (!isObj(o) || o.app !== 'desa-kecil' || !isObj(o.keys) || typeof o.keys[GAME] !== 'string') throw new SaveError('ini bukan simpanan Desa Kecil.')
  // v1 (sebelum kelopak) tetap diterima: isinya dimigrasi saat dimuat (merge) dan saat dibandingkan (progressOf)
  if (o.v !== 1 && o.v !== SAVE_V) throw new SaveError('simpanan ini dari versi game yang lebih baru. muat ulang halamannya dulu, ya.')
  const src = o.keys as Record<string, string>
  const keys: Save['keys'] = {}
  try {
    keys[GAME] = wrap(checkGame(stateIn(src[GAME])))
    if (src[SETTINGS]) keys[SETTINGS] = wrap(checkSettings(stateIn(src[SETTINGS])))
    if (src[MUTED]) keys[MUTED] = wrap({ muted: stateIn(src[MUTED]).muted === true })
  } catch {
    throw new SaveError(BROKEN)
  }
  for (const k of LEGACY) if (typeof src[k] === 'string') keys[k] = src[k]
  return { app: 'desa-kecil', v: SAVE_V, at: Number(o.at) || Date.now(), keys }
}

// Kode teks: DESA1.<sidik>.<base64url>. Sidiknya menangkap kode yang terpotong saat disalin.
const PREFIX = 'DESA1'
export function encodeSave(s: Save) {
  const text = JSON.stringify(s)
  let bin = ''
  for (const b of new TextEncoder().encode(text)) bin += String.fromCharCode(b)
  return `${PREFIX}.${hash(text).toString(36)}.${btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`
}
export function parseSave(input: string): Save {
  const t = input.trim()
  if (!t) throw new SaveError('tempel kodenya atau pilih file dulu, ya.')
  if (t.length > 1_000_000) throw new SaveError('filenya terlalu besar, sepertinya bukan simpanan.')
  let json = t
  if (!t.startsWith('{')) {
    const m = /^DESA1\.([0-9a-z]+)\.([\w-]+)$/.exec(t.replace(/\s+/g, ''))
    if (!m) throw new SaveError('ini bukan kode simpanan Desa Kecil.')
    try {
      json = new TextDecoder().decode(Uint8Array.from(atob(m[2].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))
    } catch {
      json = ''
    }
    if (hash(json).toString(36) !== m[1]) throw new SaveError('kodenya tidak utuh. coba salin ulang dari awal sampai akhir.')
  }
  let o: unknown
  try {
    o = JSON.parse(json)
  } catch {
    throw new SaveError('file ini tidak bisa dibaca.')
  }
  return checkSave(o)
}

// ---------------------------------------------------------------------------
// Membandingkan dua simpanan

// Barang & catatan yang bisa hilang kalau simpanan lain dipakai. Saldo TIDAK dibandingkan (bisa turun karena
// belanja); yang dibandingkan barangnya sendiri + earnedTotal yang hanya naik (GRILL T-a).
export function itemsOf(p: Progress) {
  const all = new Set<string>()
  const add = (kind: string, a: readonly (string | number)[] = []) => a.forEach((x) => all.add(`${kind}:${x}`))
  add('milik', p.owned)
  add('pasang', Object.entries(p.decor ?? {}).map(([k, v]) => `${k}:${v}`))
  add('pakai', Object.entries(p.wear ?? {}).flatMap(([k, v]) => (v ? [`${k}:${v}`] : [])))
  add('festival', p.fest?.held)
  add('serangga', p.isle?.bugs)
  add('fotominta', p.photo?.done)
  add('kupon', p.wallet?.coupons)
  // Fase 5b: barang lemari dimiliki + yang dipakai (pola sama dengan dekor: milik + pasang)
  add('lemari-milik', p.lemari?.owned)
  add('lemari-pakai', Object.entries(p.lemari?.wear ?? {}).flatMap(([k, v]) => (v && v !== LEMARI0.wear[k as keyof LemariSave['wear']] ? [`${k}:${v}`] : [])))
  for (const [id, sh] of Object.entries(p.shop ?? {})) {
    add(`toko-${id}-dekor`, Object.entries(sh.decor ?? {}).map(([k, v]) => `${k}:${v}`))
    add(`toko-${id}-milik`, sh.owned)
    add(`toko-${id}-resep`, sh.recipes)
    add(`toko-${id}-langganan`, Object.entries(sh.regs ?? {}).flatMap(([k, n]) => Array.from({ length: Math.max(0, Math.floor(n)) }, (_, i) => `${k}:${i + 1}`)))
  }
  add('kode', p.solved)
  add('film', p.reels)
  add('hati', p.hearts)
  add('cerita', p.flags)
  add('stiker', p.stickers)
  add('ekstra', p.extras)
  add('ikan', Object.keys(p.fishBook ?? {}))
  add('resep', p.stats?.recipes)
  add('kue', p.stats?.cakes)
  add('buket', p.stats?.bouquets)
  add(
    'langkah',
    (['unlocked', 'letterRead', 'wished', 'gave', 'watched'] as const).filter((k) => p[k]),
  )
  if (p.mochi === 'home') all.add('cotton')
  if (p.errand === 'done') all.add('antar')
  return all
}
// Angka yang hanya naik. Saldo (coins / keping / kelopak) sengaja TIDAK di sini: belanja menurunkannya.
const SHOP_IDS = ['bunga', 'roti'] // urutan tetap supaya posisi angka sama di dua simpanan
export const numbersOf = (p: Progress) =>
  [
    p.earnedTotal,
    p.orders?.total,
    p.arcade?.tangkap?.best,
    p.arcade?.tangkap?.plays,
    p.bondMax?.choco ?? p.bond?.choco,
    p.bondMax?.cotton ?? p.bond?.cotton,
    p.stats?.fish,
    p.daily?.best,
    p.daily?.days,
    p.lapak?.harvested,
    p.lapak?.made,
    p.lapak?.boardDone,
    ...SHOP_IDS.map((id) => p.shop?.[id]?.served),
  ].map((n) => n ?? 0)

export const hasProgress = (s: Save) => itemsOf(progressOf(s)).size > 0 || numbersOf(progressOf(s)).some((n) => n > 0)

// Berapa banyak progres di `drop` yang akan hilang kalau `keep` yang dipakai. 0 = aman tanpa bertanya.
export function lossOf(keep: Save, drop: Save) {
  const k = progressOf(keep)
  const d = progressOf(drop)
  const have = itemsOf(k)
  const nums = numbersOf(k)
  let n = [...itemsOf(d)].filter((x) => !have.has(x)).length + numbersOf(d).filter((v, i) => v > nums[i]).length
  if (d.daily && d.daily.date >= (k.daily?.date ?? '')) n += d.daily.done.filter((id: MissionId) => k.daily?.date !== d.daily!.date || !k.daily.done.includes(id)).length
  return n
}

export function describe(s: Save): [string, string][] {
  const p = progressOf(s)
  return [
    ['Kode pintu', `${p.solved?.length ?? 0}/4`],
    ['Gulungan film', `${p.reels?.length ?? 0}/3`],
    ['Stiker', `${(p.stickers?.length ?? 0) + (p.extras?.length ?? 0)}`],
    ['Buku ikan', `${FISH.filter((f) => f.id in (p.fishBook ?? {})).length}/${FISH.length}`],
    ['Pesanan', `${p.orders?.total ?? 0}`],
    ['Kelopak', `${p.kelopak ?? 0} ✿`],
    ['Rekor arcade', `${p.arcade?.tangkap?.best ?? 0}`],
    ['Hari main', `${p.daily?.days || p.daily?.best || 0} hari`],
    ['Lapak bunga', p.lapak?.started ? `${p.shop?.bunga?.served ?? 0} pelanggan` : 'belum dibuka'],
  ]
}

// ---------------------------------------------------------------------------
// Cadangan otomatis di perangkat: dibuat sebelum progres apa pun ditimpa (impor, cloud, main ulang).

export function backups(): Save[] {
  try {
    const a = JSON.parse(localStorage.getItem(BACKUPS) ?? '[]')
    return Array.isArray(a) ? a.map(checkSave) : []
  } catch {
    return []
  }
}
export function stash(s = takeSave()) {
  const old = backups()
  if (!hasProgress(s) || old[0]?.keys[GAME] === s.keys[GAME]) return
  localStorage.setItem(BACKUPS, JSON.stringify([s, ...old].slice(0, 3)))
}

// ---------------------------------------------------------------------------
// Memasang simpanan: tulis localStorage lalu muat ulang, supaya semua modul (3D, audio, misi) mulai dari
// data yang sama. Antara menulis dan muat ulang, store dibekukan agar keadaan lama tidak menimpa lagi.

let frozen = false
export const isFrozen = () => frozen
function freezeAndReload() {
  frozen = true
  const storage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }
  useGame.persist.setOptions({ storage })
  useSettings.persist.setOptions({ storage })
  useAmbient.persist.setOptions({ storage })
  location.reload()
}
// fromCloud: mode grafis tetap milik perangkat ini (HP ringan, iPad penuh). extra: kunci lain yang ikut ditulis.
export function applySave(s: Save, { fromCloud = false, extra = {} as Record<string, string> } = {}) {
  stash()
  localStorage.setItem(GAME, s.keys[GAME])
  if (s.keys[SETTINGS]) {
    const set = stateIn(s.keys[SETTINGS])
    if (fromCloud) set.quality = useSettings.getState().quality
    else if (set.quality === 'ringan') localStorage.setItem(LITE_KEY, '1')
    else if (set.quality === 'penuh') localStorage.removeItem(LITE_KEY)
    localStorage.setItem(SETTINGS, wrap(set))
  }
  if (s.keys[MUTED]) localStorage.setItem(MUTED, s.keys[MUTED])
  for (const k of LEGACY) {
    if (k in s.keys) localStorage.setItem(k, s.keys[k])
    else localStorage.removeItem(k)
  }
  for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, v)
  localStorage.setItem(EPOCH, String(Date.now()))
  freezeAndReload()
}
// tab lain baru saja memasang simpanan: tab ini ikut muat ulang, jangan menimpa dengan data lamanya
window.addEventListener('storage', (e) => {
  if (e.key === EPOCH && !frozen) freezeAndReload()
})
