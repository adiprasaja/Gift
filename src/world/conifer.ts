import * as THREE from 'three'

// Cemara Fase 2 (A3): lima lapis "rok" daun dengan tepi bergerigi lembut yang menjuntai (konsep #3).
// Dulu tiap lapis = puluhan pelepah bertekstur alpha-test (~1.950 segitiga, piksel daun dibuang/ditimpa
// berkali-kali). Sekarang tiap lapis satu kerucut-kubah dengan lidah-lidah runcing di tepinya:
// ±640 segitiga, tanpa tekstur & tanpa alpha-test (lebih murah di GPU, juga di peta bayangan).
// Bayangan cel dibuat dari normal yang dibulatkan ke pusat lapis (gumpalan, bukan kerucut datar) +
// warna verteks: puncak terang kekuningan, sela lidah gelap, sisi bawah hijau tua.
export const CONIFER_H = 4.6

function rng(seed: number) {
  let s = Math.floor(Math.abs(seed) * 9301 + 49297) % 233280
  return () => {
    s = (s * 9301 + 49297) % 233280
    return s / 233280
  }
}

const cache = new Map<boolean, THREE.BufferGeometry>()
export function coniferGeometry(lite: boolean) {
  const hit = cache.get(lite)
  if (hit) return hit
  const pos: number[] = []
  const nor: number[] = []
  const col: number[] = []
  type P = { p: THREE.Vector3; n: THREE.Vector3; c: THREE.Color }
  const e1 = new THREE.Vector3()
  const e2 = new THREE.Vector3()
  const tri = (a: P, b: P, c: P) => {
    e1.subVectors(b.p, a.p).cross(e2.subVectors(c.p, a.p))
    const list = e1.dot(a.n) + e1.dot(b.n) + e1.dot(c.n) < 0 ? [a, c, b] : [a, b, c]
    for (const v of list) {
      pos.push(v.p.x, v.p.y, v.p.z)
      nor.push(v.n.x, v.n.y, v.n.z)
      col.push(v.c.r, v.c.g, v.c.b)
    }
  }
  const quad = (a: P, b: P, c: P, d: P) => {
    tri(a, b, c)
    tri(a, c, d)
  }
  // batang pendek (sebagian besar tertutup rok terbawah)
  const bark = new THREE.Color('#8a5535')
  const ring = (a: number, y: number, r: number): P => ({ p: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), n: new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), c: bark })
  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI * 2
    const a1 = ((i + 1) / 8) * Math.PI * 2
    quad(ring(a0, 1.0, 0.15), ring(a1, 1.0, 0.15), ring(a1, 0, 0.23), ring(a0, 0, 0.23))
  }
  const r = rng(0.271)
  const TIERS = 5
  const under = new THREE.Color('#2f6f46')
  for (let t = 0; t < TIERS; t++) {
    const k = t / (TIERS - 1)
    const R = THREE.MathUtils.lerp(1.72, 0.62, Math.pow(k, 0.95))
    const yb = 0.55 + k * 2.88 // tepi bawah lapis
    const H = t === TIERS - 1 ? CONIFER_H - yb : 1.28 - k * 0.22
    const top = yb + H
    // pusat pembulat normal sedikit di atas tepi bawah: sisi atas terang, tepi & bawah menggelap halus
    const centre = new THREE.Vector3(0, yb + H * 0.22, 0)
    const round = (p: THREE.Vector3) => p.clone().sub(centre).divide(new THREE.Vector3(R, H * 0.9, R)).normalize()
    const domeY = (q: number) => yb + H * (1 - Math.pow(Math.min(1.1, q), 1.5))
    // warna: lapis bawah hijau tua, pucuk kekuningan terang
    const body = new THREE.Color('#4f9a4f').lerp(new THREE.Color('#7cbf57'), k * 0.75)
    const light = body.clone().lerp(new THREE.Color('#b8dc6e'), 0.38 + k * 0.12)
    const tipC = body.clone().multiplyScalar(1.04)
    const deep = body.clone().multiplyScalar(0.68)
    const S = Math.round(THREE.MathUtils.lerp(lite ? 9 : 14, lite ? 6 : 8, k))
    const off = r() * Math.PI * 2
    const apex = (a: number): P => {
      const p = new THREE.Vector3(Math.cos(a) * 0.02, top, Math.sin(a) * 0.02)
      return { p, n: new THREE.Vector3(0, 1, 0), c: light }
    }
    const at = (a: number, q: number, c: THREE.Color, dy = 0): P => {
      const p = new THREE.Vector3(Math.cos(a) * R * q, domeY(q) + dy, Math.sin(a) * R * q)
      return { p, n: round(p), c }
    }
    const centreUnder: P = { p: new THREE.Vector3(0, yb + H * 0.42, 0), n: new THREE.Vector3(0, -1, 0), c: under }
    for (let i = 0; i < S; i++) {
      const w = (Math.PI * 2) / S
      const a0 = off + i * w + (r() - 0.5) * w * 0.12
      const a1 = off + (i + 1) * w
      const am = (a0 + a1) / 2 + (r() - 0.5) * w * 0.1
      const len = 1.0 + (r() - 0.5) * 0.1
      const droop = 0.16 * R * len
      // titik: Q (pundak, q=0.3), M (badan, q=0.62), N (sela lidah, naik), T (ujung lidah, menjuntai)
      const Q0 = at(a0, 0.3, light)
      const Q1 = at(a1, 0.3, light)
      const Qm = at(am, 0.3, light)
      const M0 = at(a0, 0.64, body)
      const M1 = at(a1, 0.64, body)
      const Mm = at(am, 0.66, body.clone().lerp(light, 0.35))
      const N0 = at(a0, 0.86, deep, 0.05)
      const N1 = at(a1, 0.86, deep, 0.05)
      const T = at(am, 1.04 * len, tipC, -droop)
      // ujung lidah condong keluar-bawah: normalnya ikut supaya tepi bawah terbaca sebagai lengkung gelap
      T.n.y -= 0.25
      T.n.normalize()
      if (lite) {
        tri(apex(am), M0, Mm)
        tri(apex(am), Mm, M1)
      } else {
        tri(apex(am), Q0, Qm)
        tri(apex(am), Qm, Q1)
        quad(Q0, M0, Mm, Qm)
        quad(Qm, Mm, M1, Q1)
      }
      quad(M0, N0, T, Mm)
      quad(Mm, T, N1, M1)
      // sisi bawah lidah (terlihat dari dekat / dari bawah): gelap, menutup rongga
      tri({ ...N0, n: new THREE.Vector3(0, -1, 0), c: under }, { ...T, n: new THREE.Vector3(0, -1, 0), c: under }, centreUnder)
      tri({ ...T, n: new THREE.Vector3(0, -1, 0), c: under }, { ...N1, n: new THREE.Vector3(0, -1, 0), c: under }, centreUnder)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeBoundingSphere()
  cache.set(lite, g)
  return g
}
