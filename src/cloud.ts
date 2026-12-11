import { create } from 'zustand'
import { useAmbient } from './ambient'
import { applySave, checkSave, hasProgress, isFrozen, lossOf, SaveError, stash, takeSave, type Save } from './save'
import { useSettings } from './settings'
import { useGame } from './store'

// Cloud save: satu dokumen per kode rahasia di server kecil (server/cloud-save). localStorage tetap sumber
// utama saat main; cloud menyusul. VITE_CLOUD_SAVE_URL kosong = seluruh modul ini diam.
//
// Aturan konflik: server menolak tulisan kalau revisinya sudah maju (perangkat lain menyimpan duluan).
//   - hanya cloud yang berubah            → pakai cloud
//   - dua-duanya berubah, tak ada yg hilang → yang terbaru menang
//   - dua-duanya berubah, ada yang hilang   → tanya pemain

const BASE = (import.meta.env.VITE_CLOUD_SAVE_URL ?? '').trim().replace(/\/+$/, '')
export const CLOUD_ON = !!BASE
const KEY = 'gift-cloud'
const BOOT_WAIT = 2500

interface Meta {
  code: string
  rev: number // revisi cloud terakhir yang sama dengan perangkat ini
  at: number // perubahan progres terakhir di perangkat ini
  synced: number // nilai `at` yang sudah sampai di cloud
  push: string // tanda kiriman yang BELUM dijawab server + `at`-nya: mengenali kiriman sendiri yang balasannya hilang
  pushAt: number
}
export interface CloudDoc {
  rev: number
  push: string
  age: number // umur perubahan (ms) menurut jam server, jadi jam perangkat yang ngaco tidak berpengaruh
  save: Save
}
type Status = 'idle' | 'sync' | 'ok' | 'offline' | 'error' | 'conflict'
export interface CloudPrompt {
  doc: CloudDoc
  code: string
  link: boolean // dari memasukkan kode lain, bukan dari konflik
}

function loadMeta(): Meta {
  const zero: Meta = { code: '', rev: 0, at: 0, synced: 0, push: '', pushAt: 0 }
  try {
    return { ...zero, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return zero
  }
}
let meta = loadMeta()
export const useCloud = create<{ code: string; status: Status; okAt: number; prompt: CloudPrompt | null; shown: boolean }>(() => ({ code: meta.code, status: 'idle', okAt: 0, prompt: null, shown: false }))
function saveMeta(p: Partial<Meta>) {
  if (isFrozen()) return
  meta = { ...meta, ...p }
  localStorage.setItem(KEY, JSON.stringify(meta))
  if (useCloud.getState().code !== meta.code) useCloud.setState({ code: meta.code })
}
const dirty = () => meta.at !== meta.synced || !meta.rev
export const localAge = () => (meta.at ? Math.max(0, Date.now() - meta.at) : null)

// ---------------------------------------------------------------------------
// kode: 16 huruf/angka tanpa I L O U (80 bit, tidak bisa ditebak)

const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const randomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => ABC[b & 31]).join('')
export const showCode = (c: string) => c.match(/.{1,4}/g)?.join('-') ?? ''
export function readCode(s: string) {
  const c = s.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')
  return c.length === 16 && [...c].every((x) => ABC.includes(x)) ? c : null
}

// ---------------------------------------------------------------------------
// jaringan

async function api(method: 'GET' | 'PUT', code: string, body?: object) {
  const stop = new AbortController()
  const t = setTimeout(() => stop.abort(), 10000)
  try {
    // keepalive: kiriman terakhir saat halaman ditutup tetap jalan
    const r = await fetch(`${BASE}/save`, { method, signal: stop.signal, keepalive: method === 'PUT' && document.hidden, headers: { Authorization: `Bearer ${code}`, ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) })
    const ours = r.headers.get('content-type')?.includes('application/json')
    // 404 hanya berarti "kode belum ada" kalau server kita yang menjawab, bukan halaman 404 nginx
    if (!ours || ![200, 404, 409].includes(r.status)) throw new HttpError(`server menjawab ${r.status}`)
    return { status: r.status, data: await r.json() }
  } finally {
    clearTimeout(t)
  }
}
class HttpError extends Error {}

async function pull(code: string): Promise<CloudDoc | null> {
  const r = await api('GET', code)
  return r.status === 200 ? readDoc(r.data) : null
}
const readDoc = (d: CloudDoc): CloudDoc => ({ ...d, save: checkSave(d.save) })

async function push(base: number, tries = 0): Promise<void> {
  const at = meta.at
  const id = randomCode()
  saveMeta({ push: id, pushAt: at })
  const r = await api('PUT', meta.code, { base, push: id, age: localAge() ?? 0, save: takeSave() })
  if (r.status === 200) return done({ rev: r.data.rev, synced: at, push: '' })
  if (r.status !== 409 || tries > 2) throw new HttpError('gagal menyimpan')
  return reconcile(r.data.doc ? readDoc(r.data.doc) : null, tries + 1)
}
function done(p: Partial<Meta>) {
  saveMeta(p)
  wait = 0
  useCloud.setState({ status: 'ok', okAt: Date.now() })
}

// ---------------------------------------------------------------------------
// mencocokkan perangkat ini dengan cloud

let booting = false // sebelum game tampil: cloud yang lebih baru boleh langsung dipasang

async function reconcile(doc: CloudDoc | null, tries = 0): Promise<void> {
  if (!doc) return push(0, tries)
  if (meta.push) saveMeta({ push: '', ...(doc.push === meta.push && { rev: doc.rev, synced: meta.pushAt }) })
  if (doc.rev === meta.rev) return dirty() ? push(doc.rev, tries) : done({})
  const local = takeSave()
  // revisi cloud mundur = data server pernah hilang / dipulihkan: jangan percaya begitu saja
  const onlyCloud = !hasProgress(local) || (!dirty() && doc.rev > meta.rev)
  if (onlyCloud) return take(doc)
  const localNewer = (localAge() ?? Infinity) <= doc.age
  if (localNewer ? lossOf(local, doc.save) : lossOf(doc.save, local)) return ask(doc)
  return localNewer ? push(doc.rev, tries) : take(doc)
}
function take(doc: CloudDoc) {
  if (booting) install(doc, meta.code)
  else ask(doc) // sedang main: jangan memuat ulang tiba-tiba
}
function ask(doc: CloudDoc, code = meta.code, link = false) {
  useCloud.setState({ prompt: { doc, code, link }, ...(!link && { status: 'conflict' as const }) })
}
function install(doc: CloudDoc, code: string) {
  const at = Date.now() - doc.age
  applySave(doc.save, { fromCloud: true, extra: { [KEY]: JSON.stringify({ code, rev: doc.rev, at, synced: at, push: '', pushAt: 0 } satisfies Meta) } })
  sessionStorage.setItem('gift-cloud-loaded', '1')
}

// ---------------------------------------------------------------------------
// antrean: satu sinkron pada satu waktu

let busy: Promise<void> | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let first = 0
let wait = 0
let later = false // pemain memilih "nanti saja"

function run(job: () => Promise<void>) {
  if (!CLOUD_ON || isFrozen() || useCloud.getState().prompt) return Promise.resolve()
  busy ??= job()
    .catch((e) => {
      // fetch gagal = TypeError, kehabisan waktu = AbortError; sisanya masalah di server / data
      useCloud.setState({ status: e instanceof TypeError || (e as Error).name === 'AbortError' ? 'offline' : 'error' })
      wait = Math.min(300000, (wait || 15000) * 2)
    })
    .finally(() => {
      busy = null
      if (wait || (meta.code && dirty())) schedule(wait)
    })
  return busy
}
// cek cloud dulu, lalu kirim kalau perlu. Kode dibuat sendiri begitu ada progres yang layak disimpan.
export const checkCloud = () =>
  run(async () => {
    later = false
    if (!meta.code) {
      if (!hasProgress(takeSave())) return
      saveMeta({ code: randomCode() })
    }
    useCloud.setState({ status: 'sync' })
    await reconcile(await pull(meta.code))
  })
// masih ada kiriman yang belum dijawab: tanya dulu keadaannya, jangan langsung kirim lagi
const send = () => (meta.code && meta.rev && !meta.push ? run(() => (useCloud.setState({ status: 'sync' }), push(meta.rev))) : checkCloud())

// debounce 3 detik, tapi paling lama 15 detik kalau progres berubah terus
function schedule(min = 0) {
  if (!CLOUD_ON || isFrozen() || later) return
  first ||= Date.now()
  clearTimeout(timer)
  timer = setTimeout(
    () => {
      first = 0
      // saat gagal terus, `wait` memakai jalur cek penuh
      if (!isFrozen()) void (wait ? checkCloud() : send())
    },
    Math.max(min, Math.min(3000, first + 15000 - Date.now()), 0),
  )
}
function changed() {
  if (isFrozen()) return
  saveMeta({ at: Math.max(Date.now(), meta.synced + 1) })
  schedule(wait)
}

// Pergantian misi karena tanggal baru bukan progres: kalau dihitung, sekadar membuka game di perangkat lama
// membuatnya tampak "terbaru".
type G = ReturnType<typeof useGame.getState>
function realChange(s: G, p: G) {
  const keys = Object.keys(useGame.persist.getOptions().partialize!(s) as object) as (keyof G)[]
  return keys.some((k) => s[k] !== p[k] && !(k === 'daily' && (s.daily.date !== p.daily.date || s.daily.seen !== p.daily.seen)))
}

// Dipanggil sekali sebelum game ditampilkan; menunggu cloud paling lama 2,5 detik.
export async function startCloud() {
  if (!CLOUD_ON) return
  useGame.subscribe((s, p) => realChange(s, p) && changed())
  useSettings.subscribe(changed)
  useAmbient.subscribe(changed)
  window.addEventListener('online', () => void checkCloud())
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void checkCloud()
    else if (meta.code && dirty() && !later) void send()
  })
  booting = true
  await Promise.race([checkCloud(), new Promise((r) => setTimeout(r, BOOT_WAIT))])
  booting = false
  if (isFrozen()) await new Promise(() => {}) // sedang memuat ulang dengan simpanan cloud
}
// true sekali, setelah simpanan cloud dipasang
export function justLoaded() {
  const y = sessionStorage.getItem('gift-cloud-loaded') === '1'
  sessionStorage.removeItem('gift-cloud-loaded')
  return y
}

// ---------------------------------------------------------------------------
// tindakan pemain

// Pakai kode dari perangkat lain. Kode yang tidak dikenal ditolak, supaya salah ketik tidak membuat simpanan baru.
export async function linkCode(input: string) {
  const code = readCode(input)
  if (!code) throw new SaveError('kodenya 16 huruf/angka, contoh: 7K2M-9QXA-B4TR-W81Z')
  await busy
  if (code === meta.code) return checkCloud()
  let doc: CloudDoc | null
  try {
    doc = await pull(code)
  } catch (e) {
    throw e instanceof SaveError ? e : new SaveError('cloud belum bisa dihubungi. cek internetnya, lalu coba lagi.')
  }
  if (!doc) throw new SaveError('kode ini tidak ditemukan di cloud. cek lagi hurufnya, ya.')
  if (hasProgress(takeSave())) ask(doc, code, true)
  else install(doc, code)
}
// Impor manual: di cloud dihitung sebagai perubahan terbaru perangkat ini.
export const importSave = (s: Save) => applySave(s, { extra: { [KEY]: JSON.stringify({ ...meta, at: Date.now(), synced: -1 } satisfies Meta) } })
export function answerPrompt(a: 'cloud' | 'local' | 'later') {
  const p = useCloud.getState().prompt
  if (!p) return
  if (a === 'cloud') return install(p.doc, p.code)
  useCloud.setState({ prompt: null, shown: false })
  if (a === 'later') {
    if (!p.link) later = true
    else if (meta.code && dirty()) schedule()
    return
  }
  stash(p.doc.save) // versi cloud yang ditimpa tetap ada sebagai cadangan di perangkat ini
  // rev = revisi yang baru dilihat pemain: kalau cloud maju lagi setelah ini, server tetap menolak
  saveMeta({ code: p.code, rev: p.doc.rev, at: Date.now(), synced: -1, push: '', pushAt: 0 })
  void send()
}
