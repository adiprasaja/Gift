import { Instance, Instances } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { Suspense, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { LOOKS } from '../content'
import { Chibi } from './Chibi'
import { CEMARA, CEMARA_BRIDGE, CEMARA_PATHS, CEMARA_TREES, FRAME_SPOT, inCemaraPath, LIGHTHOUSE, LOOKOUT, POND_C, RIMBA, BUG_SPOT, nav } from './nav'
import { Island, type IslandSpec } from './Terrain'
import { Meadow, type GrassArea } from './Grass'
import { PathEdges } from './Paths'
import { Forest, leafPuff, type TreeAt } from './Props'
import { Lighthouse } from './Distant'
import { Blooms } from './Blooms'
import { waterCanvas } from './Ambient'
import { daytime } from './daytime'
import { bugNow } from './isle'
import { pathTexture, toon, toonVC, toonMap } from './toon'
import { LIVE } from './batch'
import { StaticBatch } from './StaticBatch'
import { KitMesh } from './kit/KitMesh'
import { bench } from './kit/parts'

// Fase 4 — Pulau Cemara (barat), lewat jembatan kayu dari belakang panggung. Isi detail ini hanya dipasang saat
// pemain ≤ 26 m dari pulau (zona `cemara` di zones.tsx, dibongkar lagi > 36 m). Dari jauh yang digambar hanya
// <CemaraProxy />: satu mesh siluet (pulau + hutan + mercusuar + jembatan) + satu mesh lampu.
// Interaksi (Kak Rimba, kolam, serangga, bangku bukit, bingkai foto) ada di isle.ts; tabrakan & spot di layout.ts.

export const CEMARA_ISLAND: IslandSpec = { cx: CEMARA.cx, cz: CEMARA.cz, a: CEMARA.a, b: CEMARA.b, n: 4, wob: 0.5, seed: 17 }

function rng(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

// cemara dominan (namanya juga Pulau Cemara), diselingi pohon bulat supaya siluetnya tidak kaku
const TREE_KINDS: TreeAt[] = CEMARA_TREES.map(([x, z, s], i) => [x, z, s, i % 4 === 1 ? 'round' : 'pine'])

function PathSlab({ x, z, w, l }: { x: number; z: number; w: number; l: number }) {
  const mat = useMemo(() => toonMap(pathTexture(w / 2, l / 2)), [w, l])
  return (
    <mesh material={mat} position={[x, 0.014, z]} receiveShadow>
      <boxGeometry args={[w, 0.012, l, Math.ceil(w), 1, Math.ceil(l)]} />
    </mesh>
  )
}
const onCPath = (x: number, z: number, pad = 0.3) => inCemaraPath(x, z, pad)

// Jembatan kayu panjang (sama gaya dengan jembatan taman), sedikit melengkung, dua lentera di ujung pulau.
function Bridge() {
  const plank = toon('#c99363')
  const plankB = toon('#b98252')
  const post = toon('#8a5a3b')
  const rope = toon('#efe2c4')
  const glow = toon('#fff4cf', { emissive: '#ffd27a' }) // material lampu desa: nyalanya diatur NightLights
  const len = CEMARA_BRIDGE.x1 - CEMARA_BRIDGE.x0
  const n = 26
  const arch = (t: number) => Math.sin(t * Math.PI) * 0.2
  const W = CEMARA_BRIDGE.w
  return (
    <group position={[CEMARA_BRIDGE.x0, 0, CEMARA_BRIDGE.z]}>
      {Array.from({ length: n }, (_, i) => {
        const t = (i + 0.5) / n
        return (
          <mesh key={i} material={i % 2 ? plank : plankB} position={[t * len, 0.06 + arch(t), 0]} rotation={[0, 0, Math.cos(t * Math.PI) * -0.08]} castShadow receiveShadow>
            <boxGeometry args={[len / n - 0.03, 0.08, W]} />
          </mesh>
        )
      })}
      {[-1, 1].map((s) => (
        <group key={s}>
          {[0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => (
            <mesh key={t} material={post} position={[t * len, 0.45 + arch(t), (s * W) / 2]} castShadow>
              <cylinderGeometry args={[0.06, 0.07, 0.9, 6]} />
            </mesh>
          ))}
          {[0, 0.2, 0.4, 0.6, 0.8].map((t) => (
            <mesh key={t} material={rope} position={[(t + 0.1) * len, 0.76 + arch(t + 0.1) - 0.03, (s * W) / 2]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.025, 0.025, len / 5, 5]} />
            </mesh>
          ))}
          {/* lentera kecil di atas tiang ujung pulau */}
          <mesh material={glow} position={[0, 1.0, (s * W) / 2]}>
            <cylinderGeometry args={[0.09, 0.07, 0.18, 4]} />
          </mesh>
        </group>
      ))}
      {[0.25, 0.5, 0.75].map((t) =>
        [-1, 1].map((s) => (
          <mesh key={`${t}${s}`} material={post} position={[t * len, -0.6, (s * W) / 2.4]}>
            <cylinderGeometry args={[0.1, 0.1, 1.3, 6]} />
          </mesh>
        )),
      )}
    </group>
  )
}

// Gundukan batu di bawah mercusuar (tabrakan r = 2.1 di layout.ts). Rumah penjaga diputar ke sisi barat (di luar
// area jalan pemain) supaya tidak bisa ditembus.
function LighthouseHill() {
  const stones = useMemo(() => {
    const r = rng(311)
    return Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2 + r() * 0.2
      const rr = 1.55 + r() * 0.45
      return { p: [Math.cos(a) * rr, 0.08 + r() * 0.1, Math.sin(a) * rr] as [number, number, number], s: 0.28 + r() * 0.22, rot: r() * 6 }
    })
  }, [])
  return (
    <group position={[LIGHTHOUSE[0], 0, LIGHTHOUSE[1]]}>
      <mesh material={toon('#a9c86a')} position={[0, -0.02, 0]} receiveShadow>
        <cylinderGeometry args={[1.75, 2.15, 0.18, 18]} />
      </mesh>
      <Instances material={toon('#c4bcae')} limit={stones.length} castShadow>
        <dodecahedronGeometry args={[1, 0]} />
        {stones.map((s, i) => (
          <Instance key={i} position={s.p} rotation={[s.rot, s.rot * 2, 0]} scale={[s.s * 1.3, s.s * 0.8, s.s]} />
        ))}
      </Instances>
      <group rotation={[0, Math.PI, 0]}>
        <Lighthouse position={[0, 0, 0]} />
      </group>
    </group>
  )
}

// Kak Rimba di depan mercusuar: menoleh ke pemain, melambai kalau didekati.
function Rimba() {
  const ref = useRef<THREE.Group>(null)
  const [wave, setWave] = useState(false)
  useFrame(() => {
    const d = Math.hypot(nav.pos.x - RIMBA[0], nav.pos.z - RIMBA[1])
    if (d < 3 !== wave) setWave(d < 3)
    if (ref.current) {
      const goal = d < 6 ? Math.atan2(nav.pos.x - RIMBA[0], nav.pos.z - RIMBA[1]) : 0.2
      ref.current.rotation.y += (goal - ref.current.rotation.y) * 0.06
    }
  })
  return (
    <group ref={ref} position={[RIMBA[0], 0, RIMBA[1]]} userData={LIVE}>
      <Chibi look={LOOKS.rimba} who="rimba" act="wait" wave={wave} attend={() => (Math.hypot(nav.pos.x - RIMBA[0], nav.pos.z - RIMBA[1]) < 4 ? [nav.pos.x, nav.pos.z] : null)} />
    </group>
  )
}

// Kolam cemara: cincin batu, air kehijauan, teratai, alang-alang, dua mas koki berenang.
function Pond() {
  const R = POND_C.r
  const waterMat = useMemo(() => {
    const t = new THREE.CanvasTexture(waterCanvas())
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(2, 2)
    return new THREE.MeshBasicMaterial({ map: t, color: '#c8f0dc' })
  }, [])
  const koi = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    waterMat.map!.offset.set((t * 0.015) % 1, Math.sin(t * 0.35) * 0.03)
    koi.current?.children.forEach((f, i) => {
      const a = t * (0.32 + i * 0.07) + i * 2.2
      const r = R * (0.45 + i * 0.18)
      f.position.set(Math.cos(a) * r, 0.02, Math.sin(a) * r)
      f.rotation.y = -a + (i % 2 ? 0 : Math.PI)
    })
  })
  const pad = toon('#5dae5a')
  return (
    <group position={[POND_C.x, 0, POND_C.z]}>
      <mesh material={toon('#7d6a4c')} position={[0, 0.005, 0]}>
        <cylinderGeometry args={[R + 0.1, R + 0.1, 0.01, 32]} />
      </mesh>
      <mesh material={waterMat} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[R, 32]} />
      </mesh>
      <Instances material={toon('#cfc8bb')}>
        <dodecahedronGeometry args={[0.2, 0]} />
        {Array.from({ length: 20 }, (_, i) => {
          const a = (i / 20) * Math.PI * 2
          return <Instance key={i} position={[Math.cos(a) * (R + 0.08), 0.07, Math.sin(a) * (R + 0.08)]} rotation={[i, i * 2, 0]} scale={[0.9 + (i % 3) * 0.2, 0.6 + (i % 2) * 0.2, 0.9]} />
        })}
      </Instances>
      {[
        [0.5, 0.4],
        [-0.6, -0.3],
        [-0.1, 0.85],
        [0.8, -0.6],
      ].map(([x, z], i) => (
        <mesh key={i} material={pad} position={[x, 0.04, z]} rotation={[-Math.PI / 2, 0, i * 1.3]}>
          <circleGeometry args={[0.22, 12, 0.3, Math.PI * 1.8]} />
        </mesh>
      ))}
      <mesh material={toon('#fff2f6')} position={[0.52, 0.08, 0.42]}>
        <sphereGeometry args={[0.07, 8, 6]} />
      </mesh>
      {[
        [1.45, 0.9],
        [1.6, 0.4],
        [-1.5, -0.8],
      ].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          {[-0.05, 0.05].map((dx, k) => (
            <mesh key={k} material={toon('#6a9f4a')} position={[dx, 0.32, k * 0.05]} rotation={[0, 0, dx * 2]}>
              <cylinderGeometry args={[0.012, 0.016, 0.64, 4]} />
            </mesh>
          ))}
          <mesh material={toon('#8a5a3b')} position={[0, 0.62, 0]}>
            <capsuleGeometry args={[0.03, 0.1, 3, 6]} />
          </mesh>
        </group>
      ))}
      <group ref={koi} userData={LIVE}>
        {['#ff9b5c', '#fff0d8'].map((c, i) => (
          <group key={i}>
            <mesh material={toon(c)} scale={[0.6, 0.35, 1]}>
              <sphereGeometry args={[0.09, 8, 6]} />
            </mesh>
            <mesh material={toon('#ffb27a')} position={[0, 0, -0.1]} rotation={[Math.PI / 2, 0, 0]}>
              <coneGeometry args={[0.06, 0.08, 5]} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  )
}

// Bangku bukit menghadap laut utara (pemain duduk di LOOKOUT, menghadap -z).
function Lookout() {
  return (
    <group position={[LOOKOUT[0], 0, LOOKOUT[1]]}>
      <KitMesh colors={{ wood: '#c99363', woodDark: '#8a5a3b' }} build={(k) => bench(k, 0, 0, Math.PI, 1.3)} />
      {/* semak & bunga kecil di samping bangku */}
      <mesh material={toon('#5f9f48')} position={[-1.05, 0.22, 0.15]} scale={[0.7, 0.55, 0.7]} castShadow>
        <primitive object={leafPuff(0.45)} attach="geometry" />
      </mesh>
      <mesh material={toon('#8cc255')} position={[1.0, 0.2, 0.2]} scale={[0.55, 0.45, 0.55]} castShadow>
        <primitive object={leafPuff(0.45)} attach="geometry" />
      </mesh>
    </group>
  )
}

// Bingkai foto kayu, diputar menghadap mercusuar (lihat isle.ts 'bingkai').
function PhotoFrame() {
  const wood = toon('#b98252')
  const dark = toon('#8a5a3b')
  const ry = Math.atan2(LIGHTHOUSE[0] - FRAME_SPOT[0], LIGHTHOUSE[1] - FRAME_SPOT[1])
  const W = 1.1
  const H = 0.8
  const y = 1.35
  return (
    <group position={[FRAME_SPOT[0], 0, FRAME_SPOT[1]]} rotation={[0, ry, 0]}>
      {[-1, 1].map((s) => (
        <mesh key={s} material={dark} position={[(s * (W + 0.1)) / 2, 0.9, 0]} castShadow>
          <boxGeometry args={[0.08, 1.8, 0.08]} />
        </mesh>
      ))}
      {[
        [0, y + H / 2, W + 0.1, 0.08],
        [0, y - H / 2, W + 0.1, 0.08],
        [-W / 2, y, 0.08, H],
        [W / 2, y, 0.08, H],
      ].map(([x, yy, w, h], i) => (
        <mesh key={i} material={wood} position={[x, yy, 0]} castShadow>
          <boxGeometry args={[w, h, 0.06]} />
        </mesh>
      ))}
      {/* bunga kecil di sudut bingkai */}
      {[
        ['#ff8fab', -0.5, y + 0.42],
        ['#ffd166', -0.4, y + 0.44],
        ['#fff6fb', -0.58, y + 0.33],
      ].map(([c, x, yy], i) => (
        <mesh key={i} material={toon(c as string)} position={[x as number, yy as number, 0.04]}>
          <dodecahedronGeometry args={[0.055, 0]} />
        </mesh>
      ))}
    </group>
  )
}

// Tepi hutan: bunga liar + serangga yang sedang keluar (capung siang, kupu biru sore, kunang-kunang malam).
function BugEdge() {
  const flowers = useMemo(() => {
    const r = rng(733)
    const out: { p: [number, number, number]; c: string }[] = []
    const cols = ['#c3a6ff', '#fff6fb', '#ffd166', '#8fd3ff']
    for (let k = 0; k < 7; k++) {
      const cx = BUG_SPOT[0] - 0.8 + (r() - 0.5) * 1.6
      const cz = BUG_SPOT[1] + (r() - 0.5) * 2.6
      const c = cols[k % cols.length]
      for (let i = 0; i < 5; i++) out.push({ p: [cx + (r() - 0.5) * 0.6, 0.15 + r() * 0.07, cz + (r() - 0.5) * 0.6], c })
    }
    return out
  }, [])
  const bugs = useRef<THREE.Group>(null)
  const mats = useMemo(
    () => ({
      capung: new THREE.MeshBasicMaterial({ color: '#5fd0c0' }),
      kupu: new THREE.MeshBasicMaterial({ color: '#6fa8ff', side: THREE.DoubleSide }),
      kunang: new THREE.MeshBasicMaterial({ color: '#fff3a0' }),
    }),
    [],
  )
  useFrame(({ clock }) => {
    const g = bugs.current
    if (!g) return
    const t = clock.elapsedTime
    const b = bugNow()
    const m = mats[b]
    g.children.forEach((o, i) => {
      const mesh = o as THREE.Mesh
      mesh.material = m
      const a = t * (b === 'kunang' ? 0.5 : 0.9) + i * 2.1
      const y = (b === 'kunang' ? 0.6 : 0.9) + Math.sin(t * 1.7 + i) * 0.25
      mesh.position.set(BUG_SPOT[0] - 0.6 + Math.cos(a) * (0.7 + i * 0.25), y, BUG_SPOT[1] + Math.sin(a * 1.3) * (0.9 + i * 0.2))
      mesh.rotation.set(0, -a, b === 'kupu' ? Math.sin(t * 14 + i) * 0.7 : 0)
      const s = b === 'kunang' ? 0.7 + 0.5 * Math.max(0, Math.sin(t * 2.4 + i * 1.7)) * Math.min(1, daytime.v) : 1
      mesh.scale.set(b === 'capung' ? 1.6 : s, b === 'kupu' ? 1 : s, b === 'capung' ? 0.4 : s)
    })
  })
  return (
    <group>
      <Blooms items={flowers} kind="daisy" />
      <group ref={bugs} userData={LIVE}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} material={mats.capung}>
            <planeGeometry args={[0.09, 0.09]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

const MEADOW: GrassArea[] = [{ spec: CEMARA_ISLAND, count: 900, seed: 41 }]

function CemaraFull() {
  return (
    <group>
      <StaticBatch cell={14}>
        <Island spec={CEMARA_ISLAND} rocks={16} M={140} />
        {CEMARA_PATHS.map(([x, z, w, l], i) => (
          <PathSlab key={i} x={x} z={z} w={w} l={l} />
        ))}
        <PathEdges paths={CEMARA_PATHS} onPath={onCPath} seed={61} />
        <Meadow areas={MEADOW} />
        <Forest trees={TREE_KINDS} />
        <Bridge />
        <LighthouseHill />
        <Pond />
        <Lookout />
        <PhotoFrame />
        <BugEdge />
      </StaticBatch>
      <Rimba />
    </group>
  )
}

export default function Cemara() {
  // model KayKit rumah penjaga mungkin belum dimuat saat pulau di-stream: tampilkan siluet dulu (bukan layar muat)
  return (
    <Suspense fallback={<CemaraProxy />}>
      <CemaraFull />
    </Suspense>
  )
}

// ---- LOD jauh: siluet pulau dalam SATU mesh berwarna per-vertex (+ satu mesh lampu mercusuar).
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
  // dataran: elips rumput + tebing tanah + pasir (cincin bertingkat)
  const ring = (rTop: number, rBot: number, h: number, y: number, hex: string) =>
    paint(new THREE.CylinderGeometry(rTop, rBot, h, 28, 1).scale(CEMARA.a, 1, CEMARA.b).translate(CEMARA.cx, y, CEMARA.cz), hex)
  parts.push(ring(1.0, 1.0, 0.06, -0.03, '#86c35c'))
  parts.push(ring(1.0, 1.03, 0.9, -0.5, '#b07a48'))
  parts.push(ring(1.08, 1.2, 0.2, -1.05, '#f3dcaa'))
  // hutan: kerucut berlapis di posisi pohon asli (setiap pohon kedua)
  CEMARA_TREES.forEach(([x, z, s], i) => {
    if (i % 2) return
    parts.push(paint(new THREE.ConeGeometry(0.95 * s, 2.0 * s, 7).translate(x, 1.35 * s, z), i % 4 === 2 ? '#5f9f48' : '#3f7f4a'))
    parts.push(paint(new THREE.ConeGeometry(0.7 * s, 1.5 * s, 7).translate(x, 2.35 * s, z), '#4f9a52'))
  })
  // mercusuar: badan putih bergaris merah + atap
  const [lx, lz] = LIGHTHOUSE
  for (let i = 0; i < 5; i++) {
    const r0 = 0.95 - i * 0.09
    parts.push(paint(new THREE.CylinderGeometry(r0 - 0.09, r0, 0.9, 10).translate(lx, 0.85 + i * 0.9, lz), i % 2 ? '#fffaf2' : '#e05a4f'))
  }
  parts.push(paint(new THREE.ConeGeometry(0.6, 0.6, 10).translate(lx, 6.05, lz), '#e05a4f'))
  // jembatan
  const len = CEMARA_BRIDGE.x1 - CEMARA_BRIDGE.x0
  parts.push(paint(new THREE.BoxGeometry(len, 0.1, CEMARA_BRIDGE.w).translate(CEMARA_BRIDGE.x0 + len / 2, 0.1, CEMARA_BRIDGE.z), '#c99363'))
  proxyGeo = mergeGeometries(parts)
  proxyGeo.computeVertexNormals()
  proxyGeo.computeBoundingSphere()
  return proxyGeo
}

export function CemaraProxy() {
  const geo = proxyGeometry()
  return (
    <group>
      <mesh geometry={geo} material={toonVC()} receiveShadow name="cemara-proxy" />
      <mesh material={toon('#fff4b8', { emissive: '#ffd55a' })} position={[LIGHTHOUSE[0], 5.45, LIGHTHOUSE[1]]} name="cemara-proxy-lamp">
        <cylinderGeometry args={[0.42, 0.42, 0.75, 10]} />
      </mesh>
    </group>
  )
}
