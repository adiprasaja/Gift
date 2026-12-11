import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { canvasTexture, toonClean } from './toon'

// Buket mawar konsep #3. Kelopak spiral mawar DILUKIS pada kubah (garis tetap tajam dari jarak kamera
// main), sedangkan siluet bergelombangnya geometri asli: ±280 segitiga per mawar.

const R = 0.088 // jari-jari mawar mekar

let tex: THREE.CanvasTexture | null = null
/** mawar dilihat dari atas: lima kelopak luar, tiga kelopak tengah, pusaran. Putih = warna bunga. */
function roseTexture() {
  if (tex) return tex
  const S = 256
  const c = document.createElement('canvas')
  c.width = c.height = S
  const x = c.getContext('2d')!
  const C = S / 2
  x.fillStyle = '#e2d4d4'
  x.fillRect(0, 0, S, S)
  x.lineJoin = x.lineCap = 'round'
  const line = '#7c4a52'
  // satu lingkar kelopak: cakram bertumpuk; tepi terang + garis tua di baliknya
  const ring = (n: number, at: number, rad: number, turn: number, fill: string, w: number) => {
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * Math.PI * 2
      const px = C + Math.cos(a) * at * C
      const py = C + Math.sin(a) * at * C
      x.beginPath()
      x.ellipse(px, py, rad * C * 0.86, rad * C, a, 0, Math.PI * 2)
      x.fillStyle = fill
      x.fill()
      x.strokeStyle = line
      x.lineWidth = w
      x.stroke()
      // pantulan di bibir kelopak
      x.beginPath()
      x.ellipse(px, py, rad * C * 0.7, rad * C * 0.82, a, -0.75, 0.75)
      x.strokeStyle = '#ffffff'
      x.lineWidth = w * 1.1
      x.stroke()
    }
  }
  ring(5, 0.56, 0.46, 0.3, '#ece0e0', 6)
  ring(4, 0.34, 0.36, 0.95, '#f3e9e9', 6)
  x.beginPath()
  x.arc(C, C, C * 0.36, 0, Math.PI * 2)
  x.fillStyle = '#e6d6d6'
  x.fill()
  x.strokeStyle = line
  x.lineWidth = 6
  x.stroke()
  // pusaran tengah
  x.beginPath()
  for (let i = 0; i <= 60; i++) {
    const k = i / 60
    const a = 0.6 + k * Math.PI * 3.6
    const r = C * (0.31 - 0.27 * k)
    x.lineTo(C + Math.cos(a) * r, C + Math.sin(a) * r)
  }
  x.lineWidth = 5.5
  x.stroke()
  tex = canvasTexture(c)
  tex.anisotropy = 8
  return tex
}
export const roseMaterial = (color: string) => toonClean(color, { map: roseTexture() })

const planar = (g: THREE.BufferGeometry) => {
  const p = g.attributes.position
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) uv.set([p.getX(i) / (R * 2.1) + 0.5, p.getZ(i) / (R * 2.1) + 0.5], i * 2)
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return g
}
let rose: THREE.BufferGeometry | null = null
/** mawar mekar menghadap +y, pusat di dasar mahkota */
export function roseGeometry() {
  if (rose) return rose
  const parts: THREE.BufferGeometry[] = []
  const dome = new THREE.SphereGeometry(R * 0.8, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.72)
  dome.scale(1, 0.82, 1)
  parts.push(dome)
  for (let i = 0; i < 5; i++) {
    const a = 0.3 + (i / 5) * Math.PI * 2
    const g = new THREE.SphereGeometry(R * 0.5, 8, 5)
    g.scale(0.72, 0.8, 1.08)
    g.rotateZ(-0.35)
    g.translate(R * 0.6, -R * 0.06, 0)
    g.rotateY(-a)
    parts.push(g)
  }
  rose = planar(mergeGeometries(parts)!)
  return rose
}

let leaf: THREE.BufferGeometry | null = null
/** daun runcing terlipat di tulang tengah, pangkal di titik asal, menjulur ke +z */
export function leafGeometry() {
  if (leaf) return leaf
  const L = 0.13
  const spine: [number, number][] = [[0, 0], [0.3, 0.016], [0.65, 0.012], [1, -0.02]] // [posisi, tinggi]
  const half = [0.004, 0.036, 0.03, 0]
  const pos: number[] = []
  const tri = (...p: number[][]) => p.forEach((q) => pos.push(...q))
  for (let i = 0; i < 3; i++)
    for (const s of [1, -1]) {
      const at = (k: number, w: number) => [w * half[k] * s, spine[k][1] + w * 0.012, spine[k][0] * L]
      const q = [at(i, 0), at(i, 1), at(i + 1, 1), at(i + 1, 0)]
      const top = s > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]
      tri(...top.map((k) => q[k]))
      tri(...[...top].reverse().map((k) => [q[k][0], q[k][1] - 0.003, q[k][2]])) // sisi bawah
    }
  leaf = new THREE.BufferGeometry()
  leaf.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  leaf.computeVertexNormals()
  return leaf
}

let bow: THREE.BufferGeometry | null = null
/** pita simpul: lilitan, dua kuping, simpul, dua ekor bercabang. Menghadap +z, pusat di simpul. */
export function bowGeometry() {
  if (bow) return bow
  const parts: THREE.BufferGeometry[] = []
  const wrap = new THREE.CylinderGeometry(0.04, 0.036, 0.036, 12, 1, true)
  wrap.translate(0, 0, -0.036)
  parts.push(wrap)
  for (const s of [-1, 1]) {
    // kuping: cincin pipih meruncing ke simpul
    const loop = new THREE.TorusGeometry(0.026, 0.0125, 6, 12)
    loop.scale(1.25, 0.82, 1)
    const p = loop.attributes.position
    for (let i = 0; i < p.count; i++) {
      const k = THREE.MathUtils.clamp((p.getX(i) + 0.048) / 0.09, 0, 1)
      p.setY(i, p.getY(i) * (0.3 + 0.85 * k))
    }
    loop.translate(0.046, 0, 0)
    loop.rotateZ(0.32)
    if (s < 0) loop.rotateY(Math.PI)
    loop.translate(0, 0.004, 0.012)
    loop.computeVertexNormals()
    parts.push(loop)
    // ekor: papan tipis berujung cabang
    const sh = new THREE.Shape()
    sh.moveTo(-0.008, 0)
    sh.lineTo(0.008, 0)
    sh.lineTo(0.017, -0.1)
    sh.lineTo(0, -0.083)
    sh.lineTo(-0.017, -0.094)
    const tail = new THREE.ExtrudeGeometry(sh, { depth: 0.005, bevelEnabled: false })
    tail.rotateZ(s * 0.42)
    tail.rotateX(-0.12)
    tail.translate(0, 0, 0.01)
    parts.push(tail)
  }
  const knot = new THREE.SphereGeometry(0.017, 8, 6)
  knot.scale(1, 1.05, 0.8)
  knot.translate(0, 0, 0.018)
  parts.push(knot)
  bow = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))!
  return bow
}
