import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useCull } from './cull'
import { toon, toonClean } from './toon'

// Bunga kecil bergaya konsep #3: aster berkelopak (padang) & mawar berlapis (bedeng), dengan tangkai dan
// daun. Dulu tiap bunga = satu dodekahedron polos yang dari dekat tampak seperti kerikil oranye.
// Semua bunga satu hamparan = 2 draw call (kepala + tangkai), yang di luar layar dibuang (cull.ts).

/** InstancedMesh diam + culling. Menggantikan drei <Instances> yang menulis ulang semua matriks tiap frame. */
export function Scattered({ geometry, material, at, colors, far, pad = 0.5, cast = false, receive = true }: { geometry: THREE.BufferGeometry; material: THREE.Material; at: THREE.Matrix4[]; colors?: string[]; far?: number; pad?: number; cast?: boolean; receive?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    const c = new THREE.Color()
    at.forEach((x, i) => {
      m.setMatrixAt(i, x)
      if (colors) m.setColorAt(i, c.set(colors[i]))
    })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    m.computeBoundingSphere()
  }, [at, colors])
  useCull([ref], at, { pad, far })
  return <instancedMesh ref={ref} args={[geometry, material, at.length]} castShadow={cast} receiveShadow={receive} />
}

class Tris {
  pos: number[] = []
  nor: number[] = []
  col: number[] = []
  add(pts: [number, number, number][], k: [number, number, number]) {
    // kipas dari titik pertama; normal condong ke atas supaya kelopak terang merata
    for (let i = 1; i < pts.length - 1; i++)
      for (const p of [pts[0], pts[i], pts[i + 1]]) {
        this.pos.push(...p)
        const n = new THREE.Vector3(p[0] * 2.5, 0.75, p[2] * 2.5).normalize()
        this.nor.push(n.x, n.y, n.z)
        this.col.push(...k)
      }
  }
  done() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.computeBoundingSphere()
    return g
  }
}
const G: Partial<Record<'daisy' | 'rose' | 'stem', THREE.BufferGeometry>> = {}
/** satu lingkar kelopak: n helai, panjang r, lebar w, pangkal di r0, ujung naik `rise` */
function ring(t: Tris, n: number, r0: number, r: number, w: number, y: number, rise: number, k: [number, number, number], turn = 0) {
  for (let i = 0; i < n; i++) {
    const a = ((i + turn) / n) * Math.PI * 2
    const c = Math.cos(a)
    const s = Math.sin(a)
    const at = (u: number, v: number, dy: number): [number, number, number] => [c * u - s * v, y + dy, s * u + c * v]
    t.add([at(r0, 0, 0), at(r * 0.62, w, rise * 0.5), at(r * 0.95, w * 0.55, rise), at(r * 0.95, -w * 0.55, rise), at(r * 0.62, -w, rise * 0.5)], k)
  }
}
function daisy() {
  if (G.daisy) return G.daisy
  const t = new Tris()
  ring(t, 6, 0.012, 0.098, 0.034, 0, 0.012, [1, 1, 1])
  const top: [number, number, number][] = [[0, 0.03, 0]]
  for (let i = 0; i <= 6; i++) top.push([Math.cos((i / 6) * Math.PI * 2) * 0.03, 0.012, Math.sin((i / 6) * Math.PI * 2) * 0.03])
  t.add(top, [1, 0.62, 0.12])
  return (G.daisy = t.done())
}
function roseBloom() {
  if (G.rose) return G.rose
  const t = new Tris()
  ring(t, 6, 0.0, 0.115, 0.058, 0, 0.018, [0.86, 0.8, 0.82])
  ring(t, 5, 0.0, 0.085, 0.05, 0.022, 0.024, [1, 1, 1], 0.5)
  ring(t, 4, 0.0, 0.054, 0.036, 0.044, 0.018, [0.84, 0.74, 0.77], 0.2)
  ring(t, 3, 0.0, 0.03, 0.022, 0.06, 0.01, [1, 0.98, 0.98], 0.4)
  return (G.rose = t.done())
}
function stem() {
  if (G.stem) return G.stem
  const t = new Tris()
  const g: [number, number, number] = [1, 1, 1]
  const d: [number, number, number] = [0.8, 0.86, 0.78]
  // tangkai: dua bilah bersilang, menembus tanah sedikit
  t.add([[-0.008, 0, 0], [-0.01, -0.26, 0], [0.01, -0.26, 0], [0.008, 0, 0]], d)
  t.add([[0, 0, -0.008], [0, -0.26, -0.01], [0, -0.26, 0.01], [0, 0, 0.008]], d)
  // tiga helai daun
  for (let i = 0; i < 3; i++) {
    const a = i * 2.2 + 0.4
    const c = Math.cos(a)
    const s = Math.sin(a)
    const at = (u: number, v: number, y: number): [number, number, number] => [c * u - s * v, y, s * u + c * v]
    t.add([at(0.005, 0, -0.11), at(0.05, 0.026, -0.07), at(0.105, 0, -0.075), at(0.05, -0.026, -0.07)], i % 2 ? g : d)
  }
  return (G.stem = t.done())
}
let headMat: THREE.MeshToonMaterial | null = null
let stemMat: THREE.MeshToonMaterial | null = null
function mats() {
  if (!headMat) {
    headMat = toonClean('#ffffff').clone()
    headMat.vertexColors = true
    headMat.side = THREE.DoubleSide
    headMat.userData.noCrease = true
    stemMat = toon('#5fa84c').clone()
    stemMat.vertexColors = true
    stemMat.side = THREE.DoubleSide
    stemMat.userData.noInk = true
  }
  return [headMat, stemMat!] as const
}

export interface Bloom {
  p: [number, number, number]
  c: string
}
export function Blooms({ items, kind, scale = 1 }: { items: Bloom[]; kind: 'daisy' | 'rose'; scale?: number }) {
  const [at, colors] = useMemo(() => {
    const e = new THREE.Euler()
    const q = new THREE.Quaternion()
    const s = new THREE.Vector3()
    return [
      items.map(({ p }, i) => {
        // sedikit miring acak (hash tetap) supaya tidak seperti dicetak
        const h = Math.abs(Math.sin(p[0] * 12.9898 + p[2] * 78.233) * 43758.5453) % 1
        return new THREE.Matrix4().compose(new THREE.Vector3(...p), q.setFromEuler(e.set((h - 0.5) * 0.5, h * 6.28, ((h * 7) % 1 - 0.5) * 0.5)), s.setScalar(scale * (0.88 + ((h * 13 + i) % 1) * 0.28)))
      }),
      items.map((f) => f.c),
    ]
  }, [items, scale])
  const [hm, sm] = mats()
  return (
    <>
      <Scattered geometry={kind === 'rose' ? roseBloom() : daisy()} material={hm} at={at} colors={colors} far={48} />
      <Scattered geometry={stem()} material={sm} at={at} far={16} />
    </>
  )
}
