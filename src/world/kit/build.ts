import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Pembangun bangunan: kumpulkan potongan geometri per "kunci material", lalu gabungkan
// (satu draw call per material per bangunan). UV dihitung di ruang lokal tiap potongan
// (1 ulangan tekstur ≈ `tile` meter), sehingga tekstur tidak melar di bentuk apa pun.

/** jari-jari (m) potongan terkecil yang bayangannya masih terbaca di peta bayangan (1 texel ≈ 1,4–2,7 cm) */
export const CAST_MIN = 0.2
/** jari-jari lengkung tepi (m) terkecil yang masih dibuat bulat (lihat Kit.box) */
const ROUND_MIN = 0.016

export interface Place {
  x?: number
  y?: number
  z?: number
  rx?: number
  ry?: number
  rz?: number
  /** ukuran satu ulangan tekstur (m); 0 = biarkan UV asli */
  tile?: number
}

function boxUV(g: THREE.BufferGeometry, tile: number) {
  const p = g.attributes.position as THREE.BufferAttribute
  const n = g.attributes.normal as THREE.BufferAttribute
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i))
    const ay = Math.abs(n.getY(i))
    const az = Math.abs(n.getZ(i))
    let u: number
    let v: number
    if (ay >= ax && ay >= az) {
      u = p.getX(i)
      v = p.getZ(i)
    } else if (ax >= az) {
      u = p.getZ(i)
      v = p.getY(i)
    } else {
      u = p.getX(i)
      v = p.getY(i)
    }
    uv[i * 2] = u / tile
    uv[i * 2 + 1] = v / tile
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}

const tmpE = new THREE.Euler()
const tmpM = new THREE.Matrix4()
export function place(g: THREE.BufferGeometry, o: Place = {}) {
  if (!g.attributes.normal) g.computeVertexNormals()
  if (o.tile) boxUV(g, o.tile)
  if (o.rx || o.ry || o.rz) g.applyMatrix4(tmpM.makeRotationFromEuler(tmpE.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')))
  g.translate(o.x ?? 0, o.y ?? 0, o.z ?? 0)
  return g
}

export class Kit {
  private parts = new Map<string, THREE.BufferGeometry[]>()
  private stack: THREE.Matrix4[] = []
  /** semua potongan di dalam fn ditempatkan relatif terhadap `base` (posisi + putaran) */
  group(base: Place, fn: () => void) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(base.rx ?? 0, base.ry ?? 0, base.rz ?? 0, 'YXZ'))
    m.setPosition(base.x ?? 0, base.y ?? 0, base.z ?? 0)
    const top = this.stack[this.stack.length - 1]
    this.stack.push(top ? top.clone().multiply(m) : m)
    try {
      fn()
    } finally {
      this.stack.pop()
    }
    return this
  }
  add(key: string, g: THREE.BufferGeometry, o: Place = {}) {
    place(g, o)
    const top = this.stack[this.stack.length - 1]
    if (top) g.applyMatrix4(top)
    let list = this.parts.get(key)
    if (!list) this.parts.set(key, (list = []))
    list.push(g)
    return this
  }
  /** kotak bersudut bulat (alas di y), r = jari-jari tepi */
  box(key: string, w: number, h: number, d: number, o: Place & { r?: number; seg?: number; base?: boolean } = {}) {
    const r = Math.min(o.r ?? 0.03, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3)
    // Grafik-ringan: lengkung tepi < ROUND_MIN (bilah krepyak 3,5 cm, jeruji, tiang lentera) = ±0-1 px di kamera
    // desa (≥4 m), tapi RoundedBox tetap 108 segitiga vs 12. Kotak polos untuk potongan setipis itu.
    const g = r >= ROUND_MIN || (r > 0.002 && o.seg) ? new RoundedBoxGeometry(w, h, d, o.seg ?? 1, r) : new THREE.BoxGeometry(w, h, d)
    if (o.base) g.translate(0, h / 2, 0)
    return this.add(key, g, o)
  }
  cyl(key: string, rTop: number, rBot: number, h: number, o: Place & { seg?: number; open?: boolean } = {}) {
    return this.add(key, new THREE.CylinderGeometry(rTop, rBot, h, o.seg ?? 12, 1, !!o.open), o)
  }
  sphere(key: string, r: number, o: Place & { sx?: number; sy?: number; sz?: number; seg?: number } = {}) {
    const g = new THREE.SphereGeometry(r, o.seg ?? 12, Math.max(6, Math.round((o.seg ?? 12) * 0.75)))
    g.scale(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1)
    return this.add(key, g, o)
  }
  /** prisma segitiga (ujung pelana): alas lebar `d` di sumbu z, tinggi h, tebal t di sumbu x */
  gable(key: string, d: number, h: number, t: number, o: Place = {}) {
    const s = new THREE.Shape()
    s.moveTo(-d / 2, 0)
    s.lineTo(d / 2, 0)
    s.lineTo(0, h)
    s.closePath()
    const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false })
    g.translate(0, 0, -t / 2)
    g.rotateY(Math.PI / 2)
    return this.add(key, g, o)
  }
  /** bentuk 2D diekstrusi (jendela lengkung, hati, dsb.) di bidang xy, tebal t */
  shape(key: string, s: THREE.Shape, t: number, o: Place & { bevel?: number; curve?: number } = {}) {
    const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: !!o.bevel, bevelSize: o.bevel ?? 0, bevelThickness: o.bevel ?? 0, bevelSegments: 2, curveSegments: o.curve ?? 12 })
    g.translate(0, 0, -t / 2)
    return this.add(key, g, o)
  }
  merged() {
    const out: { key: string; geo: THREE.BufferGeometry }[] = []
    for (const [key, raw] of this.parts) {
      // potongan besar lebih dulu: hanya awal geometri (userData.cast verteks) yang membuat bayangan (batch.ts)
      const big = (g: THREE.BufferGeometry) => {
        g.computeBoundingSphere()
        return g.boundingSphere!.radius >= CAST_MIN
      }
      const casts = raw.filter(big)
      const list = [...casts, ...raw.filter((g) => !casts.includes(g))]
      const norm = list.map((g) => {
        const n = g.index ? g.toNonIndexed() : g
        for (const a of Object.keys(n.attributes)) if (a !== 'position' && a !== 'normal' && a !== 'uv') n.deleteAttribute(a)
        if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2))
        return n
      })
      const geo = mergeGeometries(norm)
      if (!geo) continue
      geo.computeBoundingSphere()
      geo.userData.cast = norm.slice(0, casts.length).reduce((s, g) => s + g.attributes.position.count, 0)
      out.push({ key, geo })
    }
    return out
  }
}

/** busur jendela/pintu: persegi dengan atas setengah lingkaran (alas di y=0) */
export function archShape(w: number, h: number) {
  const s = new THREE.Shape()
  const r = w / 2
  s.moveTo(-r, 0)
  s.lineTo(r, 0)
  s.lineTo(r, h - r)
  s.absarc(0, h - r, r, 0, Math.PI, false)
  s.lineTo(-r, 0)
  return s
}
export function heartShape(sz: number) {
  const s = new THREE.Shape()
  s.moveTo(0, -0.5 * sz)
  s.bezierCurveTo(-0.15 * sz, -0.3 * sz, -0.55 * sz, -0.1 * sz, -0.5 * sz, 0.2 * sz)
  s.bezierCurveTo(-0.45 * sz, 0.5 * sz, -0.05 * sz, 0.5 * sz, 0, 0.25 * sz)
  s.bezierCurveTo(0.05 * sz, 0.5 * sz, 0.45 * sz, 0.5 * sz, 0.5 * sz, 0.2 * sz)
  s.bezierCurveTo(0.55 * sz, -0.1 * sz, 0.15 * sz, -0.3 * sz, 0, -0.5 * sz)
  return s
}
