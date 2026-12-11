// Cloud save "Desa Kecil": satu file, tanpa dependensi (Node 18+).
// Menyimpan satu dokumen JSON per kode rahasia. Cara pasang: lihat README.md.
//
//   GET  …/save    Authorization: Bearer <KODE>                          → 200 dokumen | 404
//   PUT  …/save    { base, push, age, save }                             → 200 { rev } | 409 { doc }
//   GET  …/health                                                        → 200 { ok }
//
// base = nomor revisi terakhir yang dikenal perangkat (0 = belum ada). Kalau tidak cocok dengan yang
// tersimpan, server MENOLAK (409) dan mengirim dokumennya: tidak ada perangkat yang bisa menimpa diam-diam.
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PORT = Number(process.env.PORT ?? 8787)
const HOST = process.env.HOST ?? '127.0.0.1' // hanya lewat nginx
const DIR = process.env.DATA_DIR ?? fileURLToPath(new URL('./data', import.meta.url))
const ORIGINS = (process.env.ALLOW_ORIGIN ?? '*').split(',').map((s) => s.trim())
const MAX_BODY = 256 * 1024
const MAX_SAVES = Number(process.env.MAX_SAVES ?? 500) // batas jumlah kode, supaya disk tidak bisa dipenuhi orang iseng
const PER_MIN = Number(process.env.RATE_PER_MIN ?? 120)

mkdirSync(DIR, { recursive: true, mode: 0o700 })

// kode tidak pernah ditulis ke disk maupun log: nama file = sha256(kode)
const fileOf = (code) => join(DIR, createHash('sha256').update(code).digest('hex') + '.json')
function read(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch (e) {
    if (e.code === 'ENOENT') return null
    throw e // file rusak: jangan dianggap kosong, nanti tertimpa
  }
}
// Semua langkah sinkron, jadi pemeriksaan revisi + tulis tidak bisa disela permintaan lain.
function write(file, doc, old) {
  if (old && day(old.at) !== day(doc.at)) copyFileSync(file, file.replace(/json$/, `${new Date(old.at).getUTCDay()}.bak`)) // cadangan harian, bergulir 7 hari
  writeFileSync(file + '.tmp', JSON.stringify(doc), { mode: 0o600 })
  renameSync(file + '.tmp', file)
}
const day = (ms) => new Date(ms).toISOString().slice(0, 10)
const view = ({ at, ...doc }) => ({ ...doc, age: Math.max(0, Date.now() - at) })

const hits = new Map()
setInterval(() => hits.clear(), 60000).unref()
function limited(req) {
  // X-Real-IP diisi nginx; server hanya mendengar di 127.0.0.1
  const ip = req.headers['x-real-ip'] ?? req.socket.remoteAddress
  const n = (hits.get(ip) ?? 0) + 1
  hits.set(ip, n)
  return n > PER_MIN
}

function body(req) {
  return new Promise((ok, no) => {
    const parts = []
    let size = 0
    req.on('data', (c) => {
      size += c.length
      if (size <= MAX_BODY) parts.push(c)
    })
    req.on('end', () => {
      if (size > MAX_BODY) return no(Object.assign(new Error('terlalu besar'), { status: 413 }))
      try {
        ok(JSON.parse(Buffer.concat(parts).toString('utf8')))
      } catch {
        no(Object.assign(new Error('bukan JSON'), { status: 400 }))
      }
    })
    req.on('error', no)
  })
}

async function handle(req) {
  const path = new URL(req.url, 'http://x').pathname
  if (req.method === 'GET' && path.endsWith('/health')) return [200, { ok: true }]
  if (!path.endsWith('/save')) return [404, { error: 'tidak ada' }]
  if (limited(req)) return [429, { error: 'terlalu sering' }]
  const code = /^Bearer ([0-9A-HJKMNP-TV-Z]{16})$/.exec(req.headers.authorization ?? '')?.[1]
  if (!code) return [401, { error: 'kode tidak sah' }]
  const file = fileOf(code)

  if (req.method === 'GET') {
    const doc = read(file)
    return doc ? [200, view(doc)] : [404, { error: 'belum ada' }]
  }
  if (req.method === 'PUT') {
    const b = await body(req)
    if (!b || !Number.isInteger(b.base) || typeof b.save !== 'object' || !b.save?.keys) return [400, { error: 'bentuk salah' }]
    const old = read(file)
    if ((old?.rev ?? 0) !== b.base) return [409, { doc: old && view(old) }]
    if (!old && readdirSync(DIR).filter((f) => f.endsWith('.json')).length >= MAX_SAVES) return [507, { error: 'penuh' }]
    const age = Number.isFinite(b.age) ? Math.max(0, b.age) : 0
    const doc = { rev: b.base + 1, push: String(b.push ?? '').slice(0, 40), at: Math.max(0, Date.now() - age), save: b.save }
    write(file, doc, old)
    return [200, { rev: doc.rev }]
  }
  return [405, { error: 'metode salah' }]
}

createServer(async (req, res) => {
  const origin = req.headers.origin
  const allow = ORIGINS.includes('*') ? '*' : ORIGINS.includes(origin) ? origin : null
  if (allow) res.setHeader('Access-Control-Allow-Origin', allow)
  res.setHeader('Vary', 'Origin')
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'GET, PUT')
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    res.setHeader('Access-Control-Max-Age', '86400')
    return res.writeHead(204).end()
  }
  let out
  try {
    out = await handle(req)
  } catch (e) {
    if (!e.status) console.error(e)
    out = [e.status ?? 500, { error: e.status ? e.message : 'server bermasalah' }]
  }
  res.writeHead(out[0], { 'Content-Type': 'application/json' }).end(JSON.stringify(out[1]))
}).listen(PORT, HOST, () => console.log(`cloud save di http://${HOST}:${PORT}, data: ${DIR}`))
