import { useFrame } from '@react-three/fiber'
import { Suspense, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { LOOKS } from '../content'
import { clock as lapakClock, FARM_SEEDS, lapakOpen, SEED_IDS } from '../lapak'
import { useGame, type SeedId } from '../store'
import { Chibi } from './Chibi'
import { FARM, FARM_BOX, KINCIR, KINCIR_BRIDGE, KINCIR_PATHS, KINCIR_TREES, MILL_AT, SEKAR, SHED_AT, nav } from './nav'
import { hillGeometry, Island, type IslandSpec } from './Terrain'
import { Meadow, type GrassArea } from './Grass'
import { Forest, leafPuff, Mill, type TreeAt } from './Props'
import { pathTexture, toon, toonMap, toonVC } from './toon'
import { LIVE } from './batch'
import { StaticBatch } from './StaticBatch'

// Dunia harian Fase 1 — Bukit Kincir (tenggara), lewat jembatan kayu dari tepi selatan Taman Bunga.
// Dulu pulau latar MILL di Distant.tsx (siluetnya dikeluarkan dari batch latar, jadi dari desa +0 call).
// Isi detail hanya dipasang saat pemain dekat (zona `kincir` di zones.tsx); dari jauh <KincirProxy /> = 1 mesh.
// Anggaran (rencana A4): isi zona ≤70 call / ≤120 rb segitiga. 0 shader baru: hanya toon()/toonVC() yang sudah ada.
//
// Ladang: 9 petak (6 terbuka, +3 di level 3). Tanaman digambar dengan InstancedMesh (tanah kering/basah, tangkai,
// tunas, kepala bunga per jenis). Matriks hanya ditulis ulang saat isi simpanan kebun berubah — tidak per frame.

export const KINCIR_ISLAND: IslandSpec = { cx: KINCIR.cx, cz: KINCIR.cz, a: KINCIR.a, b: KINCIR.b, n: 3, wob: 0.45, seed: 31 }
const TREES: TreeAt[] = KINCIR_TREES.map(([x, z, s], i) => [x, z, s, i % 3 === 1 ? 'blossom' : 'round'])
const MEADOW: GrassArea[] = [{ spec: KINCIR_ISLAND, count: 520, seed: 77 }]

function PathSlab({ x, z, w, l }: { x: number; z: number; w: number; l: number }) {
  const mat = useMemo(() => toonMap(pathTexture(w / 2, l / 2)), [w, l])
  return (
    <mesh material={mat} position={[x, 0.014, z]} receiveShadow>
      <boxGeometry args={[w, 0.012, l, Math.ceil(w), 1, Math.ceil(l)]} />
    </mesh>
  )
}

// Jembatan kayu (gaya sama dengan jembatan Pulau Cemara), membentang utara → selatan.
function Bridge() {
  const plank = toon('#c99363')
  const plankB = toon('#b98252')
  const post = toon('#8a5a3b')
  const rope = toon('#efe2c4')
  const len = KINCIR_BRIDGE.z1 - KINCIR_BRIDGE.z0
  const n = 18
  const arch = (t: number) => Math.sin(t * Math.PI) * 0.16
  const W = KINCIR_BRIDGE.w
  return (
    <group position={[KINCIR_BRIDGE.x, 0, KINCIR_BRIDGE.z0]}>
      {Array.from({ length: n }, (_, i) => {
        const t = (i + 0.5) / n
        return (
          <mesh key={i} material={i % 2 ? plank : plankB} position={[0, 0.06 + arch(t), t * len]} rotation={[Math.cos(t * Math.PI) * 0.07, 0, 0]} castShadow receiveShadow>
            <boxGeometry args={[W, 0.08, len / n - 0.03]} />
          </mesh>
        )
      })}
      {[-1, 1].map((s) => (
        <group key={s}>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <mesh key={t} material={post} position={[(s * W) / 2, 0.45 + arch(t), t * len]} castShadow>
              <cylinderGeometry args={[0.06, 0.07, 0.9, 6]} />
            </mesh>
          ))}
          {[0, 0.25, 0.5, 0.75].map((t) => (
            <mesh key={t} material={rope} position={[(s * W) / 2, 0.73 + arch(t + 0.125), (t + 0.125) * len]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.025, 0.025, len / 4, 5]} />
            </mesh>
          ))}
        </group>
      ))}
      {[0.33, 0.66].map((t) =>
        [-1, 1].map((s) => (
          <mesh key={`${t}${s}`} material={post} position={[(s * W) / 2.4, -0.6, t * len]}>
            <cylinderGeometry args={[0.1, 0.1, 1.3, 6]} />
          </mesh>
        )),
      )}
    </group>
  )
}

// Bukit kecil + kincir tepung (model KayKit yang sama dengan latar lama) + gudang panen + pagar ladang.
function Farmstead() {
  const hill = useMemo(() => hillGeometry(2.6, 0.9, 5), [])
  const wood = toon('#b98252')
  const dark = toon('#8a5a3b')
  const posts = useMemo(() => {
    const out: [number, number][] = []
    const { x0, x1, z0, z1 } = FARM_BOX
    for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / 5) {
      out.push([x, z0 - 0.15])
      out.push([x, z1 + 0.15])
    }
    for (let z = z0 + (z1 - z0) / 5; z < z1 - 0.01; z += (z1 - z0) / 5) out.push([x1 + 0.15, z])
    return out
  }, [])
  return (
    <group>
      <mesh geometry={hill} material={toon('#93cc63')} position={[MILL_AT[0], -0.05, MILL_AT[1]]} receiveShadow />
      <Mill position={[MILL_AT[0], 0.75, MILL_AT[1]]} rotation={-0.9} height={5.2} />
      {/* gudang panen: kotak kayu beratap pelana sederhana */}
      <group position={[SHED_AT[0], 0, SHED_AT[1]]} rotation={[0, 0.5, 0]}>
        <mesh material={toon('#f3e3c9')} position={[0, 0.6, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.8, 1.2, 1.3]} />
        </mesh>
        <mesh material={toon('#c0573f')} position={[0, 1.42, 0]} rotation={[0, 0, Math.PI / 4]} scale={[1, 1, 1.15]} castShadow>
          <boxGeometry args={[1.05, 1.05, 1.3]} />
        </mesh>
        <mesh material={dark} position={[0, 0.48, 0.66]}>
          <boxGeometry args={[0.6, 0.96, 0.04]} />
        </mesh>
        {/* keranjang bunga di depan gudang */}
        {[
          [-0.6, '#e63950'],
          [0.62, '#ffc93c'],
        ].map(([x, c], i) => (
          <group key={i} position={[x as number, 0, 0.95]}>
            <mesh material={wood} position={[0, 0.14, 0]}>
              <cylinderGeometry args={[0.22, 0.17, 0.28, 8]} />
            </mesh>
            <mesh material={toon(c as string)} position={[0, 0.3, 0]} scale={[1, 0.6, 1]}>
              <primitive object={leafPuff(0.2)} attach="geometry" />
            </mesh>
          </group>
        ))}
      </group>
      {/* pagar rendah di tiga sisi ladang (sisi barat terbuka ke jalan setapak) */}
      {posts.map(([x, z], i) => (
        <mesh key={i} material={wood} position={[x, 0.22, z]} castShadow>
          <boxGeometry args={[0.08, 0.44, 0.08]} />
        </mesh>
      ))}
      {[
        [FARM.cx, FARM_BOX.z0 - 0.15, FARM_BOX.x1 - FARM_BOX.x0, 0],
        [FARM.cx, FARM_BOX.z1 + 0.15, FARM_BOX.x1 - FARM_BOX.x0, 0],
        [FARM_BOX.x1 + 0.15, FARM.cz, FARM_BOX.z1 - FARM_BOX.z0, Math.PI / 2],
      ].map(([x, z, l, r], i) => (
        <mesh key={i} material={wood} position={[x, 0.32, z]} rotation={[0, r, 0]}>
          <boxGeometry args={[l + 0.1, 0.05, 0.04]} />
        </mesh>
      ))}
    </group>
  )
}

// ---- ladang (dinamis, ikut simpanan kebun)
const PER = 5 // tanaman per petak
const MAXP = FARM.n * FARM.n
function plotCenter(i: number): [number, number] {
  const c = i % FARM.n
  const r = Math.floor(i / FARM.n)
  const step = FARM.size + FARM.gap
  return [FARM.cx + (c - 1) * step, FARM.cz + (r - 1) * step]
}
const OFF: [number, number][] = [
  [0, 0],
  [-0.36, -0.34],
  [0.36, -0.3],
  [-0.34, 0.36],
  [0.35, 0.34],
]
let stemGeo: THREE.BufferGeometry | null = null
const stemGeometry = () => (stemGeo ??= new THREE.CylinderGeometry(0.018, 0.024, 1, 4).translate(0, 0.5, 0))
let headGeo: THREE.BufferGeometry | null = null
const headGeometry = () => (headGeo ??= new THREE.IcosahedronGeometry(0.11, 0))
let moundGeo: THREE.BufferGeometry | null = null
const moundGeometry = () => (moundGeo ??= new THREE.BoxGeometry(FARM.size, 0.12, FARM.size))

function Field() {
  const plots = useGame((s) => s.lapak.plots)
  const open = useGame((s) => lapakOpen(s))
  const dry = useRef<THREE.InstancedMesh>(null)
  const wet = useRef<THREE.InstancedMesh>(null)
  const stems = useRef<THREE.InstancedMesh>(null)
  const buds = useRef<THREE.InstancedMesh>(null)
  const heads = useRef<Partial<Record<SeedId, THREE.InstancedMesh | null>>>({})
  const sprout = useMemo(() => leafPuff(0.16), [])
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const v = new THREE.Vector3()
    const s = new THREE.Vector3()
    const today = lapakClock.today()
    let nd = 0
    let nw = 0
    let ns = 0
    let nb = 0
    const nh: Partial<Record<SeedId, number>> = {}
    // sebelum lapak dibuka (cerita belum tamat) petak tetap terlihat sebagai tanah rapi
    const list = open && plots.length ? plots : Array.from({ length: 6 }, () => ({ s: null, g: 0, w: '' }))
    for (let i = 0; i < MAXP; i++) {
      const p = list[i]
      const [cx, cz] = plotCenter(i)
      const M = p && p.w === today ? wet.current : dry.current
      if (M) M.setMatrixAt(p && p.w === today ? nw++ : nd++, m.compose(v.set(cx, 0.04, cz), q.identity(), s.set(1, p ? 1 : 0.6, 1)))
      if (!p?.s) continue
      const S = FARM_SEEDS[p.s]
      const t = Math.min(1, p.g / S.need)
      OFF.forEach(([ox, oz], k) => {
        const x = cx + ox
        const z = cz + oz
        const yaw = (i * 5 + k) * 1.7
        if (t <= 0.01) {
          // baru ditanam: tunas kecil saja
          buds.current?.setMatrixAt(nb++, m.compose(v.set(x, 0.1, z), q.setFromEuler(e.set(0, yaw, 0)), s.setScalar(0.45)))
          return
        }
        const h = 0.22 + t * 0.4
        stems.current?.setMatrixAt(ns++, m.compose(v.set(x, 0.1, z), q.setFromEuler(e.set(Math.sin(yaw) * 0.08, yaw, Math.cos(yaw) * 0.08)), s.set(1, h, 1)))
        if (t < 1) buds.current?.setMatrixAt(nb++, m.compose(v.set(x, 0.1 + h * 0.4, z), q.setFromEuler(e.set(0, yaw, 0)), s.setScalar(0.55 + t * 0.4)))
        else {
          const H = heads.current[p.s!]
          const n = nh[p.s!] ?? 0
          H?.setMatrixAt(n, m.compose(v.set(x, 0.12 + h, z), q.setFromEuler(e.set(0.3, yaw, 0)), s.set(1, p.s === 'lavender' ? 1.8 : 0.75, 1)))
          nh[p.s!] = n + 1
        }
      })
    }
    const fin = (M: THREE.InstancedMesh | null | undefined, n: number) => {
      if (!M) return
      M.count = n
      M.visible = n > 0
      M.instanceMatrix.needsUpdate = true
      M.computeBoundingSphere()
    }
    fin(dry.current, nd)
    fin(wet.current, nw)
    fin(stems.current, ns)
    fin(buds.current, nb)
    for (const k of SEED_IDS) fin(heads.current[k], nh[k] ?? 0)
  }, [plots, open, sprout])
  return (
    <group userData={LIVE} name="kincir-ladang">
      <instancedMesh ref={dry} args={[moundGeometry(), toon('#9a6c48'), MAXP]} receiveShadow />
      <instancedMesh ref={wet} args={[moundGeometry(), toon('#6e4b34'), MAXP]} receiveShadow />
      <instancedMesh ref={stems} args={[stemGeometry(), toon('#4f9a4a'), MAXP * PER]} castShadow />
      <instancedMesh ref={buds} args={[sprout, toon('#6fbf62'), MAXP * PER]} castShadow />
      {SEED_IDS.map((k) => (
        <instancedMesh key={k} ref={(r) => void (heads.current[k] = r)} args={[headGeometry(), toon(FARM_SEEDS[k].color), MAXP * PER]} castShadow />
      ))}
    </group>
  )
}

// Mbak Sekar di dekat ujung jembatan: menoleh ke pemain, melambai kalau didekati.
function Sekar() {
  const ref = useRef<THREE.Group>(null)
  const [wave, setWave] = useState(false)
  useFrame(() => {
    const d = Math.hypot(nav.pos.x - SEKAR[0], nav.pos.z - SEKAR[1])
    if (d < 3 !== wave) setWave(d < 3)
    if (ref.current) {
      const goal = d < 6 ? Math.atan2(nav.pos.x - SEKAR[0], nav.pos.z - SEKAR[1]) : -0.6
      ref.current.rotation.y += (goal - ref.current.rotation.y) * 0.06
    }
  })
  return (
    <group ref={ref} position={[SEKAR[0], 0, SEKAR[1]]} userData={LIVE}>
      <Chibi look={LOOKS.sekar} who="sekar" act="wait" wave={wave} attend={() => (Math.hypot(nav.pos.x - SEKAR[0], nav.pos.z - SEKAR[1]) < 4 ? [nav.pos.x, nav.pos.z] : null)} />
    </group>
  )
}

function KincirFull() {
  const open = useGame((s) => lapakOpen(s))
  return (
    <group>
      <StaticBatch cell={14}>
        <Island spec={KINCIR_ISLAND} rocks={12} M={120} />
        {KINCIR_PATHS.map(([x, z, w, l], i) => (
          <PathSlab key={i} x={x} z={z} w={w} l={l} />
        ))}
        <Meadow areas={MEADOW} />
        <Forest trees={TREES} />
        <Bridge />
        <Farmstead />
      </StaticBatch>
      <Field />
      {open && <Sekar />}
    </group>
  )
}

export default function Kincir() {
  // model KayKit kincir mungkin belum dimuat saat pulau di-stream: tampilkan siluet dulu (bukan layar muat)
  return (
    <Suspense fallback={<KincirProxy />}>
      <KincirFull />
    </Suspense>
  )
}

// ---- LOD jauh: siluet pulau + kincir + ladang + jembatan dalam SATU mesh berwarna per-vertex.
let proxyGeo: THREE.BufferGeometry | null = null
function proxyGeometry() {
  if (proxyGeo) return proxyGeo
  const parts: THREE.BufferGeometry[] = []
  const paint = (g: THREE.BufferGeometry, hex: string) => {
    const c = new THREE.Color(hex)
    const n = g.getAttribute('position').count
    const col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.deleteAttribute('uv')
    return g.index ? g.toNonIndexed() : g
  }
  const ring = (rTop: number, rBot: number, h: number, y: number, hex: string) => paint(new THREE.CylinderGeometry(rTop, rBot, h, 24, 1).scale(KINCIR.a, 1, KINCIR.b).translate(KINCIR.cx, y, KINCIR.cz), hex)
  parts.push(ring(1.0, 1.0, 0.06, -0.03, '#8bc45f'))
  parts.push(ring(1.0, 1.03, 0.9, -0.5, '#b07a48'))
  parts.push(ring(1.08, 1.2, 0.2, -1.05, '#f3dcaa'))
  // bukit + kincir: badan, atap, baling-baling diam
  parts.push(paint(new THREE.SphereGeometry(2.6, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.35, 1).translate(MILL_AT[0], 0, MILL_AT[1]), '#93cc63'))
  parts.push(paint(new THREE.CylinderGeometry(0.75, 1.05, 3.4, 8).translate(MILL_AT[0], 2.4, MILL_AT[1]), '#fff1c9'))
  parts.push(paint(new THREE.ConeGeometry(1.0, 1.2, 8).translate(MILL_AT[0], 4.7, MILL_AT[1]), '#c0573f'))
  for (const r of [0.3, 0.3 + Math.PI / 2]) parts.push(paint(new THREE.BoxGeometry(0.3, 5.2, 0.06).rotateZ(r).rotateY(-0.9).translate(MILL_AT[0] + Math.sin(-0.9) * 0.9, 3.9, MILL_AT[1] + Math.cos(-0.9) * 0.9), '#f6efe0'))
  // ladang & gudang
  parts.push(paint(new THREE.BoxGeometry(FARM_BOX.x1 - FARM_BOX.x0, 0.1, FARM_BOX.z1 - FARM_BOX.z0).translate(FARM.cx, 0.05, FARM.cz), '#9a6c48'))
  parts.push(paint(new THREE.BoxGeometry(1.8, 1.6, 1.3).rotateY(0.5).translate(SHED_AT[0], 0.8, SHED_AT[1]), '#c0573f'))
  // pohon
  KINCIR_TREES.forEach(([x, z, s], i) => {
    parts.push(paint(new THREE.SphereGeometry(1.0 * s, 7, 5).scale(1, 0.9, 1).translate(x, 1.9 * s, z), i % 3 === 1 ? '#f5b8c8' : '#5f9f48'))
  })
  // jembatan
  const len = KINCIR_BRIDGE.z1 - KINCIR_BRIDGE.z0
  parts.push(paint(new THREE.BoxGeometry(KINCIR_BRIDGE.w, 0.1, len).translate(KINCIR_BRIDGE.x, 0.1, KINCIR_BRIDGE.z0 + len / 2), '#c99363'))
  proxyGeo = mergeGeometries(parts)
  proxyGeo.computeVertexNormals()
  proxyGeo.computeBoundingSphere()
  return proxyGeo
}

export function KincirProxy() {
  return <mesh geometry={proxyGeometry()} material={toonVC()} receiveShadow name="kincir-proxy" />
}
