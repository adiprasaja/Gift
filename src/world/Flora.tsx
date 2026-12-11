import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { leafPuff } from './Props'
import { toon } from './toon'
import { mergeParts } from './batch'
import { useCull } from './cull'

// Tanaman khas desa Indonesia, dibuat prosedural & di-instance (1 draw call per bagian):
// pohon pisang (daun lebar melengkung) dan pohon kamboja (cabang meliuk + bunga putih-kuning).

type Item = [number, number, number, number] // x, z, skala, rotasi

function clean(g: THREE.BufferGeometry) {
  const n = g.index ? g.toNonIndexed() : g
  n.deleteAttribute('uv')
  return n
}
function place(g: THREE.BufferGeometry, m: THREE.Matrix4) {
  const c = clean(g.clone())
  c.applyMatrix4(m)
  return c
}
const M = (p: [number, number, number], r: [number, number, number], s: [number, number, number] = [1, 1, 1]) =>
  new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r, 'YXZ')), new THREE.Vector3(...s))

// daun pisang: bilah panjang yang melengkung turun di ujungnya, dengan tulang daun
function bananaLeaf() {
  const segs = 8
  const g = new THREE.PlaneGeometry(1, 1, 2, segs)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5 // 0..1 lebar
    const t = p.getY(i) + 0.5 // 0..1 panjang
    const L = 1.45
    const w = Math.pow(Math.sin(Math.min(1, t * 1.08) * Math.PI), 0.55) * 0.34 + 0.02
    const along = t * L
    // naik lalu melengkung ke bawah
    const y = Math.sin(t * Math.PI * 0.7) * 0.4 - t * t * 0.75
    const fold = Math.abs(u - 0.5) * 0.12 // sedikit terlipat di tulang daun
    p.setXYZ(i, (u - 0.5) * 2 * w, y + fold, along)
  }
  g.computeVertexNormals()
  return g
}

let bananaGeo: { trunk: THREE.BufferGeometry; leaves: THREE.BufferGeometry; fruit: THREE.BufferGeometry } | null = null
function banana() {
  if (bananaGeo) return bananaGeo
  const trunk = mergeGeometries([
    place(new THREE.CylinderGeometry(0.12, 0.18, 1.4, 8), M([0, 0.7, 0], [0, 0, 0])),
    place(new THREE.CylinderGeometry(0.06, 0.1, 1.0, 6), M([0.55, 0.5, 0.3], [0, 0.6, -0.12])), // tunas kecil
  ])!
  const leaf = bananaLeaf()
  const parts: THREE.BufferGeometry[] = []
  const n = 8
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + (k % 2) * 0.3
    const tilt = -0.5 - (k % 3) * 0.16
    parts.push(place(leaf, M([0, 1.32 + (k % 3) * 0.07, 0], [tilt, a, 0], [1, 1, 0.95 + (k % 2) * 0.2])))
  }
  // daun tunas kecil
  for (let k = 0; k < 3; k++) parts.push(place(leaf, M([0.62, 0.98, 0.33], [-0.3, k * 2.1, 0], [0.55, 0.55, 0.55])))
  const leaves = mergeGeometries(parts)!
  // tandan pisang hijau-kuning
  const fruit = mergeGeometries(
    Array.from({ length: 5 }, (_, k) => place(new THREE.CapsuleGeometry(0.045, 0.12, 3, 6), M([0.16 + Math.cos(k) * 0.05, 1.18 - k * 0.05, Math.sin(k * 1.7) * 0.06], [0.3, k, 0.5]))),
  )!
  bananaGeo = { trunk, leaves, fruit }
  return bananaGeo
}

let frangiGeo: { trunk: THREE.BufferGeometry; leaves: THREE.BufferGeometry; petals: THREE.BufferGeometry; hearts: THREE.BufferGeometry } | null = null
function frangipani() {
  if (frangiGeo) return frangiGeo
  // batang pendek bercabang meliuk
  const tips: [number, number, number][] = [
    [0.75, 1.75, 0.2],
    [-0.65, 1.85, 0.35],
    [0.1, 2.15, -0.6],
    [-0.2, 1.65, 0.75],
  ]
  const tparts = [place(new THREE.CylinderGeometry(0.1, 0.16, 1.1, 7), M([0, 0.55, 0], [0, 0, 0]))]
  const v = new THREE.Vector3()
  for (const t of tips) {
    const from = new THREE.Vector3(0, 1.0, 0)
    const to = new THREE.Vector3(...t)
    v.subVectors(to, from)
    const len = v.length()
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize())
    const c = clean(new THREE.CylinderGeometry(0.045, 0.08, len, 6))
    c.applyMatrix4(new THREE.Matrix4().compose(from.clone().add(v.multiplyScalar(0.5)), q, new THREE.Vector3(1, 1, 1)))
    tparts.push(c)
  }
  const trunk = mergeGeometries(tparts)!
  const leaves = mergeGeometries(tips.map(([x, y, z], i) => place(leafPuff(1), M([x, y + 0.12, z], [0, i, 0], [0.55, 0.36, 0.55]))))!
  // bunga kamboja: 5 kelopak putih + tengah kuning, beberapa di atas tiap gerombol daun
  const flower = (p: THREE.Vector3, a: number) => {
    const ps: THREE.BufferGeometry[] = []
    for (let k = 0; k < 5; k++) {
      const b = a + (k / 5) * Math.PI * 2
      ps.push(place(new THREE.SphereGeometry(0.085, 5, 3), M([p.x + Math.cos(b) * 0.075, p.y, p.z + Math.sin(b) * 0.075], [0, -b, 0.3], [1.3, 0.35, 0.75])))
    }
    return { petals: ps, heart: place(new THREE.SphereGeometry(0.045, 5, 3), M([p.x, p.y + 0.025, p.z], [0, 0, 0])) }
  }
  const petals: THREE.BufferGeometry[] = []
  const hearts: THREE.BufferGeometry[] = []
  tips.forEach(([x, y, z], i) => {
    for (let k = 0; k < 4; k++) {
      const a = k * 1.9 + i
      const rr = k === 0 ? 0 : 0.26
      const f = flower(new THREE.Vector3(x + Math.cos(a) * rr, y + 0.12 + 0.36 * Math.sqrt(1 - (rr / 0.55) ** 2) + 0.02, z + Math.sin(a) * rr), a)
      petals.push(...f.petals)
      hearts.push(f.heart)
    }
  })
  frangiGeo = { trunk, leaves, petals: mergeGeometries(petals)!, hearts: mergeGeometries(hearts)! }
  return frangiGeo
}

function Inst({ geo, mat, items, shadow = true, sway }: { geo: THREE.BufferGeometry; mat: THREE.Material; items: Item[]; shadow?: boolean; sway?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const m = useMemo(() => new THREE.Matrix4(), [])
  const set = (t: number) => {
    const im = ref.current
    if (!im) return
    items.forEach(([x, z, s, r], i) => {
      const w = sway ? Math.sin(t * 1.3 + x * 0.7 + z * 0.4) * sway : 0
      im.setMatrixAt(i, m.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(w, r, w * 0.6)), new THREE.Vector3(s, s, s)))
    })
    im.instanceMatrix.needsUpdate = true
  }
  useLayoutEffect(() => {
    set(0)
    ref.current?.computeBoundingSphere()
  }, [items])
  useCull(sway ? [] : [ref], items, { pad: shadow ? 5 : 1 }) // yang bergoyang menulis ulang matriksnya sendiri
  const last = useRef(0)
  useFrame(({ clock }) => {
    // goyang angin pelan; cukup 15x per detik
    if (!sway || clock.elapsedTime - last.current < 0.066) return
    last.current = clock.elapsedTime
    set(clock.elapsedTime)
  })
  return <instancedMesh ref={ref} args={[geo, mat, items.length]} castShadow={shadow} receiveShadow frustumCulled={!sway} />
}

// bagian sewarna-polos satu tanaman → satu geometri berwarna per verteks
const joined = (...parts: [THREE.BufferGeometry, string][]) => mergeParts(parts.map(([geometry, c]) => ({ geometry, material: toon(c), matrix: new THREE.Matrix4() })))[0]

const leafMat = () => {
  const m = toon('#7fb069').clone()
  m.side = THREE.DoubleSide
  return m
}

export function Bananas({ items, shadows = true }: { items: Item[]; shadows?: boolean }) {
  const g = banana()
  const leaf = useMemo(leafMat, [])
  const wood = useMemo(() => joined([g.trunk, '#9a9a5a'], [g.fruit, '#c9d46a']), [g])
  if (!items.length) return null
  return (
    <group>
      <Inst geo={wood.geometry} mat={wood.material} items={items} shadow={shadows} />
      <Inst geo={g.leaves} mat={leaf} items={items} shadow={shadows} sway={0.025} />
    </group>
  )
}

export function Frangipanis({ items, shadows = true }: { items: Item[]; shadows?: boolean }) {
  const g = frangipani()
  const tree = useMemo(() => joined([g.trunk, '#8b6a55'], [g.leaves, '#6f9f58']), [g])
  const bloom = useMemo(() => joined([g.petals, '#fff8ec'], [g.hearts, '#ffc857']), [g]) // bunga tidak membuat bayangan (hemat segitiga)
  if (!items.length) return null
  return (
    <group>
      <Inst geo={tree.geometry} mat={tree.material} items={items} shadow={shadows} />
      <Inst geo={bloom.geometry} mat={bloom.material} items={items} shadow={false} />
    </group>
  )
}
