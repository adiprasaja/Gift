import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Scatter, Prop, useParts, type ScatterItem } from './Models'
import { toon } from './toon'
import { LIVE } from './batch'
import { Conifers, FluffyTrees, type ConiferAt, type FluffyAt } from './Trees'
import { KitMesh } from './kit/KitMesh'
import { archShape } from './kit/build'
import { chimney, cottageWalls, cottageWindow, doorFrame, gableRoof, ivy, lantern, planter } from './kit/parts'
import { Bananas, Frangipanis } from './Flora'

// Properti dunia yang dipakai ulang: pohon (model CC0 Quaternius) dan rumah warga (KayKit).

export type TreeKind = 'round' | 'pine' | 'palm' | 'blossom' | 'banana' | 'frangipani'
export type TreeAt = [number, number, number, TreeKind?] // x, z, skala, jenis


// gumpalan daun bergelombang & halus (bukan bola bersegi): tepinya bergerigi lembut seperti sapuan kuas
const puffs = new Map<number, THREE.BufferGeometry>()
export function leafPuff(r = 1): THREE.BufferGeometry {
  const hit = puffs.get(r)
  if (hit) return hit
  if (r !== 1) {
    const g = leafPuff(1).clone()
    g.scale(r, r, r)
    puffs.set(r, g)
    return g
  }
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, 2))
  const p = g.getAttribute('position') as THREE.BufferAttribute
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize()
    const n = 0.09 * Math.sin(v.x * 7.1 + v.y * 3.3) * Math.cos(v.z * 6.3 - v.y * 2.1) + 0.05 * Math.sin(v.x * 13 + v.z * 11)
    // bagian bawah sedikit rata
    const flat = v.y < -0.3 ? 0.82 + (v.y + 1) * 0.26 : 1
    v.multiplyScalar(1 + n).multiply(new THREE.Vector3(1, flat, 1))
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  puffs.set(1, g)
  return g
}


// hash posisi -> 0..1 (variasi tetap, tidak berubah tiap render)
const hash = (x: number, z: number) => {
  const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453
  return v - Math.floor(v)
}
const PINK = { Green: '#f5b4c9', Leaves: '#f5b4c9' }
const DARK = { Green: '#69ad62' }

// Hutan: tiap jenis pohon jadi beberapa InstancedMesh (beberapa draw call untuk ratusan pohon).
export function Forest({ trees, shadows = true, palette = 0 }: { trees: TreeAt[]; shadows?: boolean; palette?: number }) {
  const groups = useMemo(() => {
    const g: Record<string, ScatterItem[]> = {}
    const put = (k: string, it: ScatterItem) => (g[k] ??= []).push(it)
    const fluffy: FluffyAt[] = []
    const pines: ConiferAt[] = []
    const bananas: [number, number, number, number][] = []
    const frangi: [number, number, number, number][] = []
    for (const [x, z, s, kind = 'round'] of trees) {
      const h = hash(x, z)
      const r = h * Math.PI * 2
      const sc = s * (0.92 + hash(z, x) * 0.16)
      if (kind === 'banana') bananas.push([x, z, sc * 1.1, r])
      else if (kind === 'frangipani') frangi.push([x, z, sc * 1.05, r])
      // cemara: rok daun berlapis prosedural (bukan model kerucut flat)
      else if (kind === 'pine') pines.push({ x, z, s: sc * (h < 0.5 ? 1.05 : 0.95), r })
      else if (kind === 'palm') put(h < 0.5 ? 'tree_palm1' : 'tree_palm2', [x, z, sc, r])
      else if (kind === 'blossom') fluffy.push({ x, z, s: sc, r, kind: 'blossom' })
      else fluffy.push({ x, z, s: sc, r, kind: h < 0.6 ? 'puff' : h < 0.8 ? 'fruit' : 'oak' })
    }
    return { g, bananas, frangi, fluffy, pines }
  }, [trees])
  return (
    <group>
      <FluffyTrees items={groups.fluffy} shadows={shadows} />
      <Conifers items={groups.pines} shadows={shadows} />
      <Bananas items={groups.bananas} shadows={shadows} />
      <Frangipanis items={groups.frangi} shadows={shadows} />
      {Object.entries(groups.g).map(([k, items]) => {
        const pink = k.startsWith('pink:')
        const name = pink ? k.slice(5) : k
        return <Scatter key={k} name={name} items={items} shadow={shadows} cell={60} recolor={pink ? PINK : palette ? DARK : undefined} />
      })}
    </group>
  )
}

// Rumah warga: model KayKit; warna atap mengikuti warna `roof` yang diminta (biru/merah/kuning/hijau).
function roofVariant(hex: string) {
  const c = new THREE.Color(hex)
  const hsl = { h: 0, s: 0, l: 0 }
  c.getHSL(hsl)
  const h = hsl.h * 360
  if (h >= 190 && h < 290) return 'blue'
  if (h >= 75 && h < 190) return 'green'
  if (h >= 35 && h < 75) return 'yellow'
  return 'red'
}
export const COTTAGE_H = 2.9 // tinggi rumah warga (m); jejak tanahnya ±2.5 x 2.7
export function Cottage({ position, rotation = 0, roof = '#e0745e', wall = '#fff3e2', w = 2.2, detail = false }: { position: [number, number, number]; rotation?: number; wall?: string; roof?: string; w?: number; d?: number; h?: number; chimney?: boolean; detail?: boolean }) {
  // rumah warga di desa (dekat kamera): pondok kit bergaya sama dengan Rumah Kita.
  // pulau jauh tetap memakai model KayKit (lebih hemat draw call).
  if (detail) return <KitCottage position={position} rotation={rotation} roof={roof} wall={wall} />
  const kind = hash(position[0], position[2]) < 0.5 ? 'a' : 'b'
  const name = `home_${kind}_${roofVariant(roof)}`
  const k = (COTTAGE_H / (kind === 'a' ? 3.6 : 4.2)) * (w / 2.2)
  return <Prop name={name} position={position} rotation={rotation} scale={k} receive />
}

function KitCottage({ position, rotation, roof, wall }: { position: [number, number, number]; rotation: number; roof: string; wall: string }) {
  const v = hash(position[0], position[2])
  const roofD = useMemo(() => '#' + new THREE.Color(roof).multiplyScalar(0.78).getHexString(), [roof])
  const shutter = ['#8fb8a0', '#f6b3c4', '#a7c4e0', '#f2c98a'][Math.floor(v * 4) % 4]
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <KitMesh
        colors={{ plaster: wall, tile: roof, tileDark: roofD, shutter, shutterD: '#' + new THREE.Color(shutter).multiplyScalar(0.82).getHexString() }}
        deps={[roof, wall, v]}
        build={(k) => {
          cottageWalls(k, 2.3, 2.2, 1.85, { beamY: 1.45, plinth: 0.3 })
          gableRoof(k, 2.3, 2.2, 1.0, 1.85, { over: 0.26, thick: 0.12 })
          doorFrame(k, { x: v < 0.5 ? -0.45 : 0.45, z: 1.1 }, 0.62, 1.2, true)
          k.shape('door', archShape(0.55, 1.12), 0.05, { x: v < 0.5 ? -0.45 : 0.45, y: 0.04, z: 1.18 })
          cottageWindow(k, { x: v < 0.5 ? 0.5 : -0.5, y: 1.02, z: 1.1 }, 0.55, 0.5)
          cottageWindow(k, { x: 1.15, y: 1.02, z: 0, ry: Math.PI / 2 }, 0.5, 0.5, { flowers: false })
          cottageWindow(k, { x: -1.15, y: 1.02, z: 0, ry: -Math.PI / 2 }, 0.5, 0.5, { flowers: false })
          if (v > 0.3) chimney(k, 0.6, 2.2, -0.45, 0.85)
          lantern(k, v < 0.5 ? -0.05 : 0.05, 1.25, 1.18)
          if (v > 0.55) ivy(k, -1.12, 1.12, 1.6, Math.floor(v * 100))
          planter(k, v < 0.5 ? -1.0 : 1.0, 1.4, 0.9)
        }}
      />
    </group>
  )
}

let tuft: THREE.BufferGeometry | null = null
export function tuftGeometry() {
  if (tuft) return tuft
  const pos: number[] = []
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2
    const lean = 0.06
    const h = k === 0 ? 0.24 : 0.18
    const cx = Math.cos(a)
    const cz = Math.sin(a)
    const px = -cz * 0.03
    const pz = cx * 0.03
    pos.push(px, 0, pz, -px, 0, -pz, cx * lean, h, cz * lean)
  }
  tuft = new THREE.BufferGeometry()
  tuft.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  tuft.computeVertexNormals()
  return tuft
}

let tuftMat: THREE.MeshToonMaterial | null = null
export function tuftMaterial() {
  if (!tuftMat) {
    tuftMat = toon('#7fb34c').clone()
    tuftMat.side = THREE.DoubleSide
  }
  return tuftMat
}


// Kincir angin (KayKit): baling-baling berputar pada porosnya sendiri.
const REDUCED_MOTION = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
export function Mill({ position, rotation = 0, height = 6.6 }: { position: [number, number, number]; rotation?: number; height?: number }) {
  const parts = useParts('windmill')
  const fan = useRef<THREE.Mesh>(null)
  const spin = useRef(0)
  const rz = useMemo(() => new THREE.Matrix4(), [])
  useFrame((_, dt) => {
    const f = fan.current
    const p = parts.find((x) => /fan/.test(x.name))
    if (!f || !p) return
    if (!REDUCED_MOTION) spin.current += Math.min(dt, 0.05) * 0.6
    f.matrix.copy(p.matrix).multiply(rz.makeRotationZ(spin.current))
  })
  return (
    <group position={position} rotation={[0, rotation, 0]} scale={height / 7.5}>
      {parts.map((p, i) => (
        <mesh
          key={i}
          ref={/fan/.test(p.name) ? fan : undefined}
          userData={/fan/.test(p.name) ? LIVE : undefined}
          geometry={p.geometry}
          material={p.material}
          matrixAutoUpdate={false}
          matrix={p.matrix}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  )
}
