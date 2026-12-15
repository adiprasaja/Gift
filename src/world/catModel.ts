import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { LITE } from './quality'

// Geometri kucing (pass cel iter2, mengikuti konsep #3): kepala besar bulat, mata besar beriris warna,
// telinga segitiga berisi merah muda, badan buah pir, belang yang meruncing di kedua ujung.
// Tiap bagian yang bergerak (badan, kepala, mata, kaki, ruas ekor) digabung jadi SATU mesh berwarna
// per-verteks + satu garis tepi — dulu ±55 mesh per kucing, sekarang ±21.

export interface CatLook {
  fur: string
  dark: string // belang / ujung ekor
  belly: string
  ear: string
  collar: string
  iris: string
  stripes?: boolean
  socks?: boolean // kaki putih
  fluffy?: boolean // bulu dada & ekor mengembang
}
export type Stance = 'sit' | 'sleep' | 'stand'
export interface CatPart {
  g: THREE.BufferGeometry
  ink?: THREE.BufferGeometry
}
export interface CatModel {
  body: CatPart
  head: CatPart
  whiskers: THREE.BufferGeometry
  eyes: CatPart
  legs: CatPart[]
  legPos: [number, number, number][]
  tail: CatPart[]
  headPos: [number, number, number]
  tailPos: [number, number, number]
  tailAngles: number[]
}

type V3 = [number, number, number]
export const M = (p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 | number = 1) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(...p),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),
    typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s),
  )

function flip(g: THREE.BufferGeometry) {
  for (const a of Object.values(g.attributes) as THREE.BufferAttribute[])
    for (let i = 0; i < a.count; i += 3)
      for (let k = 0; k < a.itemSize; k++) {
        const v = a.getComponent(i + 1, k)
        a.setComponent(i + 1, k, a.getComponent(i + 2, k))
        a.setComponent(i + 2, k, v)
      }
}

export class Bag {
  all: THREE.BufferGeometry[] = []
  inks: THREE.BufferGeometry[] = []
  // lower: warna kedua di bagian bawah bentuk (iris mata: gelap di atas → terang di bawah)
  add(g0: THREE.BufferGeometry, color: string, m?: THREE.Matrix4, ink = false, lower?: string) {
    const g = g0.index ? g0.toNonIndexed() : g0
    for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a)
    if (m) {
      g.applyMatrix4(m)
      // matriks cermin (det < 0) membalik arah muka: tanpa ini belang dahi terbuang oleh culling
      if (m.determinant() < 0) flip(g)
    }
    if (ink && !LITE) this.inks.push(g.clone())
    const c = new THREE.Color(color)
    const n = g.getAttribute('position').count
    const col = new Float32Array(n * 3)
    const c2 = lower ? new THREE.Color(lower) : null
    const mix = new THREE.Color()
    if (c2) g.computeBoundingBox()
    for (let i = 0; i < n; i++) {
      mix.copy(c)
      if (c2) {
        const b = g.boundingBox!
        mix.lerp(c2, THREE.MathUtils.smoothstep((b.max.y - g.getAttribute('position').getY(i)) / (b.max.y - b.min.y), 0.3, 0.85))
      }
      col.set([mix.r, mix.g, mix.b], i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    this.all.push(g)
  }
  done(): CatPart {
    return { g: mergeGeometries(this.all)!, ink: this.inks.length ? mergeGeometries(this.inks)! : undefined }
  }
}

// grafik-ringan: segmen bola ×0,75 (badan 24→18, kepala 26→20; ±44% segitiga lebih sedikit, hull ikut turun).
// Kucing di layar ±60-120 px; arsiran cel 3 tingkat menyembunyikan faset.
export const ball = (r: number, seg = 18) => {
  const s = Math.max(8, Math.round(seg * 0.75))
  return new THREE.SphereGeometry(r, s, Math.round(s * 0.75))
}

// Belang: pita di permukaan bola satuan mengelilingi sumbu z, meruncing di kedua ujung.
// th = posisi di sepanjang sumbu z (0 = ujung +z), w = setengah lebar, p0..p1 = rentang keliling.
function band(th: number, w: number, p0: number, p1: number) {
  const N = 14
  const pos: number[] = []
  const at = (i: number, sd: number) => {
    const k = i / N
    const t = th + sd * w * Math.pow(Math.sin(Math.PI * Math.min(0.999, Math.max(0.001, k))), 0.7)
    const p = p0 + (p1 - p0) * k
    return [Math.sin(t) * Math.cos(p), Math.sin(t) * Math.sin(p), Math.cos(t)]
  }
  for (let i = 0; i < N; i++)
    for (const [s0, s1] of [[-1, 0], [0, 1]]) {
      const a = at(i, s0)
      const b = at(i, s1)
      const c = at(i + 1, s1)
      const d = at(i + 1, s0)
      pos.push(...a, ...b, ...c, ...a, ...c, ...d)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.slice(), 3))
  return g
}

// Jumbai bulu (konsep #3): helai pipih meruncing yang tumbuh dari permukaan elipsoid `e`.
//  d = arah normal tempat tumbuh, flow = arah rebah, len/w = panjang/setengah lebar, lift = ujung terangkat.
// Normal helai = normal permukaan (arsiran cel menyatu dengan badan); bentuknya terbaca dari helai kedua
// yang sedikit lebih besar & lebih tua di bawahnya (garis lembut sewarna bulu, bukan garis hitam). 10 segitiga.
function lock(bag: Bag, e: THREE.Matrix4, d: V3, flow: V3, len: number, w: number, lift: number, color: string, shade: string) {
  const n = new THREE.Vector3(...d).normalize()
  const A = new THREE.Matrix3().setFromMatrix4(e)
  const P = n.clone().applyMatrix3(A.clone().transpose()).normalize().applyMatrix3(A).add(new THREE.Vector3().setFromMatrixPosition(e))
  const f = new THREE.Vector3(...flow)
  f.addScaledVector(n, -f.dot(n)).normalize()
  const s = new THREE.Vector3().crossVectors(f, n)
  // profil helai: [posisi, lebar, angkat]; ujung sedikit melengkung ke samping supaya tidak kaku
  const prof = [[-0.1, 0.75, -0.1], [0.32, 1, 0.22], [0.7, 0.6, 0.62]]
  const bend = (Math.sin(d[0] * 37 + d[1] * 17 + d[2] * 23) * 0.5) * w
  const sheet = (grow: number, drop: number) => {
    const at = (k: number, x: number, h: number) => P.clone().addScaledVector(f, len * k).addScaledVector(s, x + bend * k * k).addScaledVector(n, h - drop)
    const rows = prof.map(([k, b, h]) => [at(k, -(w * b + grow), lift * h), at(k, w * b + grow, lift * h)])
    const tip = at(1 + (grow * 1.8) / len, 0, lift)
    const tris = [...[0, 1].flatMap((i) => [[rows[i][0], rows[i][1], rows[i + 1][1]], [rows[i][0], rows[i + 1][1], rows[i + 1][0]]]), [rows[2][0], rows[2][1], tip]]
    const pos: number[] = []
    const nr: number[] = []
    for (const t of tris) {
      const face = t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0]))
      for (const p of face.dot(n) < 0 ? [t[0], t[2], t[1]] : t) {
        pos.push(p.x, p.y, p.z)
        nr.push(n.x, n.y, n.z)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3))
    return g
  }
  bag.add(sheet(0, 0), color)
  bag.add(sheet(0.0032, 0.0025), shade)
}

// telinga: kerucut berujung membulat (alas di y = -h/2, seperti ConeGeometry)
function earGeo(r: number, h: number, seg: number) {
  const pts = [[1, 0], [0.8, 0.28], [0.5, 0.62], [0.24, 0.88], [0.1, 0.97], [0, 1]].map(([x, y]) => new THREE.Vector2(x * r, (y - 0.5) * h))
  return new THREE.LatheGeometry(pts, seg)
}

const cache = new Map<string, CatModel>()
export function catModel(look: CatLook, stance: Stance): CatModel {
  const key = look.fur + stance
  const hit = cache.get(key)
  if (hit) return hit
  const sit = stance === 'sit'
  const sleep = stance === 'sleep'
  const { fur, dark, belly } = look
  // garis helai sewarna bulu: abu-biru lembut untuk putih, oranye tua untuk belang
  const mixHex = (a: string, b: string, k: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString()
  const line = look.fluffy ? '#a9b3d2' : mixHex(fur, dark, 0.75)
  const lineB = look.fluffy ? '#a9b3d2' : mixHex(belly, fur, 0.75)

  // --- badan
  const B = new Bag()
  const bodyM = sleep ? M([0, 0.12, 0], [0, 0, 0], [0.215, 0.115, 0.205]) : sit ? M([0, 0.21, -0.035], [-0.95, 0, 0], [0.152, 0.15, 0.21]) : M([0, 0.23, -0.01], [0, 0, 0], [0.145, 0.14, 0.225])
  B.add(ball(1, 24), fur, bodyM, true)
  if (look.stripes) {
    const over = bodyM.clone().multiply(M([0, 0, 0], [0, 0, 0], 1.012))
    // belang menyelimuti punggung & turun ke sisi badan
    const list: [number, number][] = sleep ? [[1.0, 2.5], [1.5, 2.8], [2.0, 2.5]] : [[1.0, 1.7], [1.24, 2.7], [1.48, 2.1], [1.72, 3.0], [1.96, 2.2], [2.2, 2.8], [2.46, 2.0]]
    for (const [th, span] of list) B.add(band(th, 0.048, Math.PI / 2 - span / 2, Math.PI / 2 + span / 2), dark, over)
  }
  if (sit)
    for (const sx of [-1, 1]) {
      const thigh = M([0.1 * sx, 0.105, -0.06], [0.15, 0.25 * sx, 0], [0.075, 0.1, 0.12]) // paha duduk
      B.add(ball(1, 16), fur, thigh, true)
      // dua belang pendek di sisi luar paha
      if (look.stripes) for (const th of [1.3, 1.75]) B.add(band(th, 0.085, sx > 0 ? -0.35 : Math.PI - 0.95, sx > 0 ? 0.95 : Math.PI + 0.35), dark, thigh.clone().multiply(M([0, 0, 0], [0, 0, 0], 1.02)))
    }
  if (!sleep) {
    B.add(ball(1, 16), belly, M(sit ? [0, 0.22, 0.062] : [0, 0.17, 0.05], [sit ? -0.25 : 0, 0, 0], sit ? [0.09, 0.13, 0.075] : [0.1, 0.09, 0.15]))
    // kerah bulu lebat mengelilingi leher (depan krem & panjang, belakang warna bulu), dua lapis
    const F = look.fluffy ? 1.2 : 1
    B.add(ball(1, 14), belly, M(sit ? [0, 0.305, 0.05] : [0, 0.28, 0.155], [0, 0, 0], [0.094, 0.078, 0.09])) // alas krem di balik kerah depan
    const ruff = M(sit ? [0, 0.325, 0.035] : [0, 0.3, 0.14], [sit ? 0.1 : 0.6, 0, 0], [0.112, 0.075, 0.1])
    for (const [cnt, dy, len, turn] of [[13, -0.75, 0.085, 0.25], [15, -0.35, 0.085, 0.5], [15, 0.05, 0.08, 0]])
      for (let i = 0; i < cnt; i++) {
        const a = ((i + turn) / cnt) * Math.PI * 2
        const front = Math.cos(a) // 1 = dada, -1 = tengkuk
        lock(B, ruff, [Math.sin(a), dy, front], [Math.sin(a) * 0.35, -1, front * 0.3], len * F * (0.85 + 0.2 * Math.max(0, front) + (i % 3) * 0.1), 0.023, 0.012, front > 0.15 ? belly : fur, front > 0.15 ? lineB : line)
      }
    // dada: helai menyusut ke perut
    const chest = M(sit ? [0, 0.22, 0.062] : [0, 0.17, 0.05], [sit ? -0.25 : 0, 0, 0], sit ? [0.09, 0.13, 0.075] : [0.1, 0.09, 0.15])
    for (const [cnt, dy] of sit ? [[5, 0.4], [4, 0.1], [3, -0.2]] : [[4, 0.1]]) for (let i = 0; i < cnt; i++) lock(B, chest, [(i - (cnt - 1) / 2) * 0.42, dy, 1], [(i - (cnt - 1) / 2) * 0.12, -1, 0], (0.058 + (i % 2) * 0.012) * F, 0.016, 0.01, belly, lineB)
    const colM = M(sit ? [0, 0.365, 0.05] : [0, 0.33, 0.155], [(sit ? 0.15 : 0.8) + Math.PI / 2, 0, 0], [1, 1, 1])
    B.add(new THREE.TorusGeometry(0.095, 0.016, 7, 24), look.collar, colM)
    B.add(ball(0.026, 10), '#ffcf4d', M(sit ? [0, 0.335, 0.162] : [0, 0.25, 0.235]))
  }
  // sisi badan & punggung bawah: helai berjarak mengikuti arah bulu (siluet tidak lagi licin)
  const rows: [number, number, number][] = sleep ? [[17, 0.15, 0.4], [13, 0.55, 0], [9, 1.2, 0.3]] : [[8, 0.55, 0], [9, 0.15, 0.5], [8, -0.25, 0]]
  for (const [cnt, dy, turn] of rows)
    for (let i = 0; i < cnt; i++) {
      const a = sleep ? ((i + turn) / cnt) * Math.PI * 2 : Math.PI + (i + 0.5 - cnt / 2 + turn * 0.6) * 0.46
      const long = (look.fluffy ? 0.07 : 0.048) * (1 + (i % 3) * 0.14)
      lock(B, bodyM, [Math.sin(a), dy, Math.cos(a)], sleep ? [Math.sin(a) + 0.4, -0.9, Math.cos(a)] : sit ? [Math.sin(a) * 0.3, -1, -0.35] : [0, -0.5, -1], long, look.fluffy ? 0.017 : 0.013, look.fluffy ? 0.012 : 0.008, fur, line)
    }
  if (sit)
    for (const sx of [-1, 1]) {
      const thigh = M([0.1 * sx, 0.105, -0.06], [0.15, 0.25 * sx, 0], [0.075, 0.1, 0.12])
      for (const [dy, dz] of [[0.6, -0.5], [0.25, -0.95], [0.1, -0.3], [-0.25, -0.8], [-0.4, -0.1]]) lock(B, thigh, [sx, dy, dz], [0, -0.55, -1], look.fluffy ? 0.06 : 0.042, look.fluffy ? 0.016 : 0.012, 0.009, fur, line)
    }

  // --- kepala (asal = pusat kepala)
  const H = new Bag()
  const W = new Bag() // kumis: mesh sendiri tanpa menulis depth, supaya pass garis tidak menebalkannya
  const headM = M([0, 0, 0], [0, 0, 0], [0.188, 0.16, 0.165])
  H.add(ball(1, 26), fur, headM, true)
  // Fase 2 (A1): leher/tengkuk ikut kepala (tanpa garis tepi sendiri) dan turun sampai masuk ke kerah bulu,
  // jadi kepala tidak lagi tampak menempel lepas saat menoleh/menunduk
  if (!sleep) {
    H.add(ball(1, 16), fur, M([0, -0.115, -0.035], [0.25, 0, 0], [0.118, 0.11, 0.112]))
    H.add(ball(1, 12), belly, M([0, -0.125, 0.025], [0, 0, 0], [0.085, 0.08, 0.08]))
  }
  for (const sx of [-1, 1]) {
    // pipi berjumbai
    H.add(ball(1, 12), look.fluffy ? belly : fur, M([0.115 * sx, -0.055, 0.045], [0, 0, 0], [0.072, 0.06, 0.075]), true)
    // jumbai pipi: tiga lapis melebar ke luar-bawah, membingkai wajah
    for (const [az, dy, len, w] of [[0.85, -0.75, 0.055, 0.016], [1.1, -0.42, 0.062, 0.017], [1.2, -0.8, 0.07, 0.018], [1.4, -0.15, 0.066, 0.017], [1.45, -0.5, 0.076, 0.018], [1.6, -0.9, 0.07, 0.018], [1.75, -0.28, 0.076, 0.018], [1.9, -0.62, 0.078, 0.018], [2.25, -0.4, 0.072, 0.018]])
      lock(H, headM, [Math.sin(az) * sx, dy, Math.cos(az)], [sx * 0.9, -0.75, az > 1.5 ? -0.35 : 0.05], len * (look.fluffy ? 1.15 : 0.95), w, 0.016, look.fluffy ? belly : fur, line)
    // bulu halus di pangkal telinga
    lock(H, headM, [0.42 * sx, 1, 0.42], [0.35 * sx, 1, -0.1], 0.05, 0.011, 0.016, belly, lineB)
    // telinga + bagian dalam
    const earM = (p: V3, s: V3) => M(p, [-0.08, 0.2 * sx, -0.36 * sx], s)
    H.add(earGeo(0.084, 0.155, 12), fur, earM([0.112 * sx, 0.16, 0.0], [1, 1, 0.5]), true)
    H.add(earGeo(0.056, 0.11, 10), look.ear, earM([0.113 * sx, 0.151, 0.03], [1, 1, 0.4]))
    // moncong + kumis
    H.add(ball(1, 12), belly, M([0.026 * sx, -0.06, 0.146], [0, 0, 0], [0.04, 0.029, 0.026]))
    for (const a of [-0.16, 0.06, 0.26]) W.add(new THREE.BoxGeometry(0.115, 0.0028, 0.0028), '#6d4a40', M([0.152 * sx, -0.052 + a * 0.07, 0.125], [0, 0.35 * sx, a * sx]))
    // mulut kecil "w"
    H.add(new THREE.TorusGeometry(0.0125, 0.003, 4, 8, Math.PI), '#5a3430', M([0.0125 * sx, -0.066, 0.173], [0, 0, Math.PI]))
    // rona pipi
    H.add(ball(1, 10), '#ffb3ab', M([0.1 * sx, -0.052, 0.112], [0, 0.6 * sx, 0], [0.024, 0.014, 0.008]))
  }
  // tengkuk & jambul kecil di ubun-ubun
  for (const [cnt, dy] of [[5, -0.15], [6, -0.6]]) for (let i = 0; i < cnt; i++) {
    const a = (i - (cnt - 1) / 2) * 0.36
    lock(H, headM, [Math.sin(a), dy, -Math.cos(a)], [a * 0.3, -1, -0.4], look.fluffy ? 0.075 : 0.055, 0.018, 0.012, fur, line)
  }
  for (const i of [-1, 1, 0]) lock(H, headM, [i * 0.1, 1, 0.5 - Math.abs(i) * 0.1], [i * 0.45, 0.4, 1], i ? 0.036 : 0.046, 0.009, 0.01, fur, line)
  H.add(ball(1, 10), '#f0808f', M([0, -0.041, 0.171], [0, 0, 0], [0.014, 0.0095, 0.008]))
  if (look.stripes) {
    // tiga belang dahi (sumbu x) + dua belang di tiap pipi (sumbu y)
    const over = M([0, 0, 0], [0, 0, 0], [0.188 * 1.014, 0.16 * 1.014, 0.165 * 1.014])
    const axX = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)) // z lokal → x
    const axY = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)) // z lokal → y
    for (const [th, a, b] of [[Math.PI / 2, 0.66, 2.3], [Math.PI / 2 - 0.24, 0.84, 2.1], [Math.PI / 2 + 0.24, 0.84, 2.1], [Math.PI / 2 - 0.5, 1.1, 2.0], [Math.PI / 2 + 0.5, 1.1, 2.0]]) H.add(band(th, 0.05, a, b), dark, over.clone().multiply(axX))
    for (const sx of [-1, 1]) for (const th of [1.55, 1.85]) H.add(band(th, 0.045, sx > 0 ? 1.15 : -1.15, sx > 0 ? 2.1 : -2.1), dark, over.clone().multiply(axY))
  }

  // --- mata (asal = garis mata, di depan kepala): garis kelopak gelap, iris warna, pupil, dua kilau
  const E = new Bag()
  const irisTop = '#' + new THREE.Color(look.iris).multiplyScalar(0.5).getHexString()
  const irisLow = '#' + new THREE.Color(look.iris).lerp(new THREE.Color('#ffffff'), 0.34).getHexString()
  for (const sx of [-1, 1]) {
    const at = (p: V3, s: V3) => M([0.068 * sx, 0, 0], [0, 0.36 * sx, 0]).multiply(M(p, [0, 0, 0], s))
    E.add(ball(1, 20), '#2b1a1c', at([0, 0.004, 0], [0.037, 0.045, 0.012]))
    E.add(ball(1, 20), irisTop, at([0, -0.004, 0.004], [0.031, 0.037, 0.011]), false, irisLow)
    E.add(ball(1, 14), '#1b1016', at([0, 0.003, 0.008], [0.0145, 0.023, 0.0095]))
    E.add(ball(1, 12), '#ffffff', at([0.01, 0.016, 0.013], [0.0105, 0.0125, 0.007]))
    E.add(ball(1, 8), '#ffffff', at([-0.011, -0.017, 0.012], [0.0055, 0.006, 0.005]))
    // sudut luar kelopak melentik sedikit
    E.add(new THREE.ConeGeometry(0.008, 0.026, 6), '#2b1a1c', at([0.034 * sx, 0.022, -0.002], [1, 1, 0.5]).multiply(M([0, 0, 0], [0, 0, -1.0 * sx])))
  }

  // --- kaki: titik putar di pangkal
  const legs: CatPart[] = []
  const legPos: [number, number, number][] = []
  if (!sleep)
    for (let i = 0; i < 4; i++) {
      const front = i < 2
      const sx = i % 2 ? 1 : -1
      const L = new Bag()
      const r = 0.04
      if (!sit || front) L.add(new THREE.CapsuleGeometry(r, 0.11, 4, 12), fur, M([0, -0.065, 0]), true)
      // telapak bulat (kucing duduk: telapak belakang mengintip di depan)
      L.add(ball(1, 12), look.socks ? belly : fur, M([0, -0.13, 0.014], [0, 0, 0], [0.046, 0.03, 0.058]), true)
      if (look.stripes && (!sit || front)) for (const y of [-0.055, -0.085]) L.add(new THREE.CylinderGeometry(r * 1.03, r * 1.03, 0.012, 12, 1, true), dark, M([0, y, 0]))
      legs.push(L.done())
      legPos.push([(sit ? (front ? 0.058 : 0.125) : 0.078) * sx, 0.158, front ? (sit ? 0.085 : 0.12) : sit ? 0.03 : -0.14])
    }

  // --- ekor berruas: tiap ruas sepanjang -y
  const tailR = look.fluffy ? 0.047 : 0.036
  const tail: CatPart[] = []
  const tailAngles = sleep ? [1.55, 0.25, 0.25, 0.2] : sit ? [1.85, 0.5, 0.35, -0.45] : [2.0, 0.35, 0.3, 0.2]
  for (let i = 0; i < 4; i++) {
    const T = new Bag()
    const rr = tailR * (1 - i * 0.04)
    T.add(new THREE.CapsuleGeometry(rr, 0.09, 4, 12), fur, M([0, -0.045, 0]), true)
    if (look.stripes) T.add(new THREE.CylinderGeometry(rr * 1.04, rr * 1.04, 0.03, 14, 1, true), dark, M([0, -0.05, 0]))
    // ekor mengembang: helai rebah ke arah ujung
    const tailM = M([0, -0.045, 0], [0, 0, 0], [rr, 0.06, rr])
    if (look.fluffy || i === 3) for (let j = 0; j < 7; j++) lock(T, tailM, [Math.sin(j * 0.9 + i * 0.5), i === 3 ? -0.4 : 0.1, Math.cos(j * 0.9 + i * 0.5)], [0, -1, 0], look.fluffy ? 0.066 : 0.055, 0.018, look.fluffy ? 0.012 : 0.006, i === 3 && !look.fluffy ? dark : fur, i === 3 && !look.fluffy ? dark : line)
    if (i === 3) T.add(ball(rr * 1.06, 14), look.fluffy ? belly : dark, M([0, -0.098, 0], [0, 0, 0], [1, 1.25, 1]), true)
    tail.push(T.done())
  }
  const model: CatModel = {
    body: B.done(),
    head: H.done(),
    whiskers: W.done().g,
    eyes: E.done(),
    legs,
    legPos,
    tail,
    headPos: sleep ? [0.03, 0.17, 0.19] : sit ? [0, 0.485, 0.065] : [0, 0.415, 0.23],
    tailPos: sleep ? [0, 0.1, -0.16] : [0, sit ? 0.1 : 0.25, sit ? -0.17 : -0.2],
    tailAngles,
  }
  cache.set(key, model)
  return model
}
