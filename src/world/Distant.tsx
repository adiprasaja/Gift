import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Cottage, Forest, Mill, type TreeAt } from './Props'
import { hillGeometry, Island, rng, WATER_Y, type IslandSpec, type Row } from './Terrain'
import { toon } from './toon'
import { LIVE } from './batch'
import { StaticBatch } from './StaticBatch'

// Pemandangan di luar area jelajah: pulau-pulau tetangga, mercusuar, kincir angin,
// gunung, kapal layar, camar, dan balon udara. Tidak bisa didatangi, tapi membuat
// dunianya terasa luas. Karena dunia melengkung, semuanya "terbit" dari cakrawala
// saat pemain berjalan mendekat.

const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches

export const SANDY: Row[] = [
  [0, 0, '#f6e4b8'],
  [0.5, -0.5, '#f3dfb0'],
  [1.2, -0.95, '#ecd5a3'],
  [1.9, -1.5, '#d8bf8d'],
]
const ROCKY: Row[] = [
  [0, 0, '#8acb5c'],
  [0.15, -0.2, '#74b44c'],
  [0.15, -0.2, '#b9b2a6'],
  [0.35, -0.6, '#a39c90'],
  [0.5, -0.95, '#8f887d'],
  [0.5, -0.95, '#f6e4b8'],
  [1.2, -1.05, '#f3dfb0'],
  [1.9, -1.5, '#d8bf8d'],
]

const NORTH: IslandSpec = { cx: -4, cz: -47, a: 13, b: 6.5, n: 6, wob: 0.6, seed: 11 }
const LIGHT: IslandSpec = { cx: -40, cz: -38, a: 4.2, b: 3.6, n: 3, wob: 0.5, seed: 13 }
const WEST: IslandSpec = { cx: -47, cz: -6, a: 7.5, b: 11, n: 4, wob: 0.8, seed: 17 }
const PALM_A: IslandSpec = { cx: -22, cz: 22, a: 3.4, b: 2.6, n: 2.5, wob: 0.3, seed: 19 }
const PALM_B: IslandSpec = { cx: -24, cz: 38, a: 2.2, b: 1.9, n: 2.2, wob: 0.2, seed: 23 }
const SOUTH: IslandSpec = { cx: 26, cz: 45, a: 8, b: 3.6, n: 3, wob: 0.4, seed: 29 }
const MILL: IslandSpec = { cx: 41, cz: 24, a: 6.5, b: 6, n: 3, wob: 0.6, seed: 31 }
const PEAK: IslandSpec = { cx: 54, cz: -4, a: 10, b: 12, n: 3, wob: 1, seed: 37 }
const NE: IslandSpec = { cx: 39, cz: -25, a: 6, b: 4.5, n: 3, wob: 0.5, seed: 41 }

function scatterTrees(sp: IslandSpec, count: number, kinds: TreeAt[3][], seed: number, avoid: (x: number, z: number) => boolean = () => false, edge = 1.2): TreeAt[] {
  const r = rng(seed)
  const out: TreeAt[] = []
  let guard = 0
  while (out.length < count && guard++ < count * 40) {
    const th = r() * Math.PI * 2
    const k = Math.sqrt(r())
    const x = sp.cx + Math.cos(th) * (sp.a - edge) * k
    const z = sp.cz + Math.sin(th) * (sp.b - edge) * k
    if (avoid(x, z)) continue
    if (out.some(([ox, oz]) => Math.hypot(ox - x, oz - z) < 1.1)) continue
    out.push([x, z, 0.8 + r() * 0.5, kinds[Math.floor(r() * kinds.length)]])
  }
  return out
}

// ---------- bangunan ikonik ----------

function Lighthouse({ position }: { position: [number, number, number] }) {
  const beam = useRef<THREE.Group>(null)
  const red = toon('#e05a4f')
  const white = toon('#fffaf2')
  const dark = toon('#3d4a5c')
  const lamp = toon('#fff4b8', { emissive: '#ffd55a' })
  useFrame(({ clock }) => {
    if (beam.current && !REDUCED) beam.current.rotation.y = clock.elapsedTime * 0.8
  })
  const bands = 5
  return (
    <group position={position}>
      <mesh material={toon('#b9b2a6')} position={[0, 0.2, 0]}>
        <cylinderGeometry args={[1.25, 1.45, 0.4, 10]} />
      </mesh>
      {Array.from({ length: bands }, (_, i) => {
        const y0 = 0.4 + i * 0.9
        const r0 = 0.95 - i * 0.09
        return (
          <mesh key={i} material={i % 2 ? white : red} position={[0, y0 + 0.45, 0]} castShadow>
            <cylinderGeometry args={[r0 - 0.09, r0, 0.9, 16]} />
          </mesh>
        )
      })}
      <mesh material={dark} position={[0, 5, 0]}>
        <cylinderGeometry args={[0.8, 0.8, 0.12, 16]} />
      </mesh>
      {Array.from({ length: 10 }, (_, i) => (
        <mesh key={i} material={dark} position={[Math.cos((i / 10) * Math.PI * 2) * 0.75, 5.25, Math.sin((i / 10) * Math.PI * 2) * 0.75]}>
          <boxGeometry args={[0.04, 0.4, 0.04]} />
        </mesh>
      ))}
      <mesh material={lamp} position={[0, 5.45, 0]}>
        <cylinderGeometry args={[0.42, 0.42, 0.75, 12]} />
      </mesh>
      <mesh material={red} position={[0, 6.05, 0]}>
        <coneGeometry args={[0.6, 0.6, 12]} />
      </mesh>
      <mesh material={dark} position={[0, 6.45, 0]}>
        <sphereGeometry args={[0.1, 8, 6]} />
      </mesh>
      <group ref={beam} position={[0, 5.45, 0]} userData={LIVE}>
        {[1, -1].map((s) => (
          <mesh key={s} position={[s * 3.2, 0, 0]} rotation={[0, 0, (s * Math.PI) / 2]}>
            <coneGeometry args={[0.9, 6, 16, 1, true]} />
            <meshBasicMaterial color="#fff6c8" transparent opacity={0.22} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        ))}
      </group>
      {/* rumah penjaga */}
      <Cottage position={[1.9, 0, 0.6]} rotation={-0.5} w={1.6} d={1.3} h={1.1} wall="#f4efe6" roof="#4f7fa8" chimney={false} />
    </group>
  )
}


function ClockTower({ position }: { position: [number, number, number] }) {
  const wall = toon('#f2e2c8')
  const roof = toon('#5a7fb0')
  return (
    <group position={position}>
      <mesh material={wall} position={[0, 2, 0]} castShadow>
        <boxGeometry args={[1.3, 4, 1.3]} />
      </mesh>
      <mesh material={toon('#fffaf2')} position={[0, 3.2, 0.66]}>
        <cylinderGeometry args={[0.4, 0.4, 0.04, 20]} />
      </mesh>
      <mesh material={toon('#3d4a5c')} position={[0, 3.25, 0.7]} rotation={[0, 0, 0.6]}>
        <boxGeometry args={[0.04, 0.3, 0.02]} />
      </mesh>
      <mesh material={roof} position={[0, 4.6, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[1.15, 1.3, 4]} />
      </mesh>
      <mesh material={toon('#f2c14e', { emissive: '#a37514' })} position={[0, 5.4, 0]}>
        <sphereGeometry args={[0.09, 8, 6]} />
      </mesh>
    </group>
  )
}

function Dock({ position, rotation = 0, length = 5 }: { position: [number, number, number]; rotation?: number; length?: number }) {
  const plank = toon('#c99363')
  const post = toon('#8a5a3b')
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <mesh material={plank} position={[0, -0.75, length / 2]} castShadow>
        <boxGeometry args={[1.1, 0.1, length, 1, 1, Math.ceil(length)]} />
      </mesh>
      {Array.from({ length: Math.floor(length / 1.4) + 1 }, (_, i) =>
        [-1, 1].map((s) => (
          <mesh key={`${i}${s}`} material={post} position={[s * 0.52, -0.95, 0.2 + i * 1.4]}>
            <cylinderGeometry args={[0.07, 0.07, 0.8, 6]} />
          </mesh>
        )),
      )}
    </group>
  )
}

function Gazebo({ position }: { position: [number, number, number] }) {
  const white = toon('#fffaf2')
  const roof = toon('#7fb7a4')
  return (
    <group position={position}>
      <mesh material={toon('#e9dcc0')} position={[0, 0.08, 0]}>
        <cylinderGeometry args={[1.3, 1.35, 0.16, 8]} />
      </mesh>
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} material={white} position={[Math.cos((i / 6) * Math.PI * 2) * 1.05, 0.95, Math.sin((i / 6) * Math.PI * 2) * 1.05]}>
          <cylinderGeometry args={[0.06, 0.06, 1.6, 6]} />
        </mesh>
      ))}
      <mesh material={roof} position={[0, 2.05, 0]} castShadow>
        <coneGeometry args={[1.55, 0.9, 6]} />
      </mesh>
    </group>
  )
}

export function Umbrella({ position, color }: { position: [number, number, number]; color: string }) {
  return (
    <group position={position}>
      <mesh material={toon('#fffaf2')} position={[0, 0.7, 0]}>
        <cylinderGeometry args={[0.03, 0.03, 1.4, 5]} />
      </mesh>
      <mesh material={toon(color)} position={[0, 1.4, 0]} rotation={[0.15, 0, 0.1]}>
        <coneGeometry args={[0.8, 0.35, 8]} />
      </mesh>
      <mesh material={toon('#fffaf2')} position={[0.45, 0.06, 0.35]} rotation={[0, 0.5, 0]}>
        <boxGeometry args={[0.5, 0.06, 1]} />
      </mesh>
    </group>
  )
}

// ---------- gunung ----------

function Mountain({ position, r, h, snow = true, color = '#6fa86a', seed = 1 }: { position: [number, number, number]; r: number; h: number; snow?: boolean; color?: string; seed?: number }) {
  const geo = useMemo(() => {
    const g = new THREE.ConeGeometry(r, h, 9, 4)
    const p = g.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i)
      if (y > h / 2 - 0.01 || y < -h / 2 + 0.01) continue
      const k = 1 + Math.sin(p.getX(i) * 0.9 + seed) * Math.cos(p.getZ(i) * 0.8 + seed) * 0.12
      p.setXYZ(i, p.getX(i) * k, y, p.getZ(i) * k)
    }
    g.computeVertexNormals()
    return g
  }, [r, h, seed])
  const snowGeo = useMemo(() => {
    const k = 0.3
    const g = new THREE.ConeGeometry(r * k * 1.04, h * k, 9, 1)
    return g
  }, [r, h])
  return (
    <group position={position}>
      <mesh geometry={geo} material={toon(color)} position={[0, h / 2, 0]} castShadow />
      {snow && <mesh geometry={snowGeo} material={toon('#ffffff')} position={[0, h - (h * 0.3) / 2 + 0.02, 0]} />}
    </group>
  )
}

// ---------- yang bergerak ----------

export function Sailboat({ center, radius, speed, phase, sail = '#fffaf2', hull = '#e05a4f' }: { center: [number, number]; radius: [number, number]; speed: number; phase: number; sail?: string; hull?: string }) {
  const ref = useRef<THREE.Group>(null)
  const sailGeo = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(0, 0)
    s.lineTo(1.1, 0)
    s.quadraticCurveTo(0.6, 1, 0, 2)
    s.closePath()
    return new THREE.ShapeGeometry(s)
  }, [])
  const jibGeo = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(0, 0)
    s.lineTo(-0.8, 0)
    s.lineTo(0, 1.6)
    s.closePath()
    return new THREE.ShapeGeometry(s)
  }, [])
  const sailMat = useMemo(() => new THREE.MeshToonMaterial({ color: sail, side: THREE.DoubleSide }), [sail])
  useFrame(({ clock }) => {
    const g = ref.current
    if (!g) return
    const t = REDUCED ? phase : clock.elapsedTime * speed + phase
    const x = center[0] + Math.cos(t) * radius[0]
    const z = center[1] + Math.sin(t) * radius[1]
    const dx = -Math.sin(t) * radius[0]
    const dz = Math.cos(t) * radius[1]
    g.position.set(x, WATER_Y + Math.sin(clock.elapsedTime * 1.6 + phase) * 0.05, z)
    g.rotation.y = Math.atan2(dx, dz) * Math.sign(speed)
    g.rotation.z = Math.sin(clock.elapsedTime * 1.2 + phase) * 0.05
  })
  return (
    <group ref={ref} userData={LIVE}>
      <StaticBatch>
      <group rotation={[0, Math.PI / 2, 0]}>
        <mesh material={toon(hull)} position={[0, 0.15, 0]} scale={[1.6, 0.35, 0.55]} castShadow>
          <sphereGeometry args={[0.6, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
        </mesh>
        <mesh material={toon('#fffaf2')} position={[0, 0.16, 0]} scale={[1.6, 1, 0.55]}>
          <cylinderGeometry args={[0.6, 0.6, 0.05, 14]} />
        </mesh>
        <mesh material={toon('#c99363')} position={[0, 0.2, 0]}>
          <boxGeometry args={[1.5, 0.04, 0.5]} />
        </mesh>
        <mesh material={toon('#8a5a3b')} position={[0.1, 1.25, 0]}>
          <cylinderGeometry args={[0.035, 0.035, 2.2, 6]} />
        </mesh>
        <mesh geometry={sailGeo} material={sailMat} position={[0.14, 0.32, 0]} />
        <mesh geometry={jibGeo} material={sailMat} position={[0.06, 0.32, 0]} />
        <mesh material={toon('#ff8fb1')} position={[0.28, 2.33, 0]}>
          <boxGeometry args={[0.32, 0.16, 0.02]} />
        </mesh>
      </group>
      </StaticBatch>
    </group>
  )
}

export function Gulls({ center, r, h, n = 3, speed = 0.25 }: { center: [number, number]; r: number; h: number; n?: number; speed?: number }) {
  const ref = useRef<THREE.Group>(null)
  const mat = toon('#ffffff')
  useFrame(({ clock }) => {
    const g = ref.current
    if (!g) return
    const t = clock.elapsedTime
    g.children.forEach((b, i) => {
      const a = t * speed + i * 0.7
      const rr = r + Math.sin(i * 2.1) * 1.5
      b.position.set(center[0] + Math.cos(a) * rr, h + Math.sin(t * 0.8 + i) * 0.4 + i * 0.3, center[1] + Math.sin(a) * rr)
      b.rotation.y = -a
      const flap = Math.sin(t * 7 + i * 1.3) * 0.5
      const [l, rw] = b.children as THREE.Object3D[]
      l.rotation.x = 0.3 + flap
      rw.rotation.x = -0.3 - flap
    })
  })
  return (
    <group ref={ref} userData={LIVE}>
      {Array.from({ length: n }, (_, i) => (
        <group key={i}>
          <mesh material={mat} position={[0, 0, 0.18]} rotation={[0.3, 0, 0]}>
            <boxGeometry args={[0.1, 0.02, 0.36]} />
          </mesh>
          <mesh material={mat} position={[0, 0, -0.18]} rotation={[-0.3, 0, 0]}>
            <boxGeometry args={[0.1, 0.02, 0.36]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function Balloon({ at }: { at: [number, number, number] }) {
  const ref = useRef<THREE.Group>(null)
  const stripes = ['#ff8fab', '#ffd166', '#8fd3ff', '#ffffff', '#c3a6ff', '#ff8fab', '#ffd166', '#8fd3ff']
  useFrame(({ clock }) => {
    const g = ref.current
    if (!g) return
    const t = clock.elapsedTime
    g.position.set(at[0] + Math.sin(t * 0.05) * 6, at[1] + Math.sin(t * 0.4) * 0.5, at[2] + Math.cos(t * 0.04) * 3)
    g.rotation.y = t * 0.1
  })
  return (
    <group ref={ref} userData={LIVE}>
      <StaticBatch>
      {stripes.map((c, i) => (
        <mesh key={i} material={toon(c)} position={[0, 2.2, 0]} scale={[1, 1.15, 1]}>
          <sphereGeometry args={[1.4, 6, 12, (i / stripes.length) * Math.PI * 2, (Math.PI * 2) / stripes.length]} />
        </mesh>
      ))}
      <mesh material={toon('#e05a4f')} position={[0, 0.75, 0]}>
        <cylinderGeometry args={[0.55, 0.3, 0.35, 10, 1, true]} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} material={toon('#8a5a3b')} position={[Math.cos(i * 1.57) * 0.3, 0.3, Math.sin(i * 1.57) * 0.3]}>
          <cylinderGeometry args={[0.012, 0.012, 0.6, 3]} />
        </mesh>
      ))}
      <mesh material={toon('#b98252')} position={[0, -0.1, 0]}>
        <boxGeometry args={[0.5, 0.36, 0.5]} />
      </mesh>
      </StaticBatch>
    </group>
  )
}

// ---------- susunan ----------

export default function Distant() {
  const trees = useMemo(() => {
    const northHouses = (x: number, z: number) => Math.abs(z - NORTH.cz - 0.4) < 2.4 && x > NORTH.cx - 10 && x < NORTH.cx + 9
    return [
      ...scatterTrees(NORTH, 18, ['round', 'round', 'pine'], 101, northHouses, 1.5),
      ...scatterTrees(LIGHT, 3, ['pine'], 103, (x, z) => Math.hypot(x - LIGHT.cx, z - LIGHT.cz) < 2.6, 0.8),
      ...scatterTrees(WEST, 34, ['round', 'round', 'pine'], 107, (x, z) => Math.hypot(x - WEST.cx, z - WEST.cz + 1) < 3.2, 1.2),
      ...scatterTrees(PALM_A, 3, ['palm'], 109, () => false, 1),
      [PALM_B.cx, PALM_B.cz, 1, 'palm'] as TreeAt,
      ...scatterTrees(SOUTH, 5, ['palm'], 113, (x) => Math.abs(x - SOUTH.cx) < 2.5, 1),
      ...scatterTrees(MILL, 7, ['round', 'blossom'], 127, (x, z) => Math.hypot(x - MILL.cx, z - MILL.cz) < 3.2, 1),
      ...scatterTrees(PEAK, 22, ['pine', 'round'], 131, (x, z) => Math.hypot(x - PEAK.cx - 1, z - PEAK.cz) < 6, 1),
      ...scatterTrees(NE, 8, ['round', 'blossom'], 137, (x, z) => Math.hypot(x - NE.cx, z - NE.cz) < 2, 1),
    ]
  }, [])
  const westHill = useMemo(() => hillGeometry(4.6, 3.2, 3), [])
  const millHill = useMemo(() => hillGeometry(4, 1.6, 5), [])
  const roofs = ['#e0745e', '#5a7fb0', '#7fb7a4', '#f2a65a', '#c86b8a', '#e0745e', '#8f7fc9']
  const walls = ['#fff3e2', '#fde2e4', '#e8f4ea', '#fff1c9', '#f4efe6', '#e6f0ff', '#fff3e2']
  return (
    <StaticBatch cell={30}>
      {/* desa seberang di utara */}
      <Island spec={NORTH} rocks={14} M={140} />
      {[-8, -5.4, -2.6, 2.6, 5.2, 7.8].map((dx, i) => (
        <Cottage key={i} position={[NORTH.cx + dx, 0, NORTH.cz + (i % 2 ? 0.6 : 0.2)]} rotation={0} wall={walls[i]} roof={roofs[i]} w={2 + (i % 3) * 0.3} h={1.4 + (i % 2) * 0.4} />
      ))}
      <ClockTower position={[NORTH.cx, 0, NORTH.cz - 0.4]} />
      <Dock position={[NORTH.cx + 3.6, 0, NORTH.cz + 5.6]} length={4.5} />
      {/* mercusuar */}
      <Island spec={LIGHT} rows={ROCKY} rocks={14} M={90} />
      <Lighthouse position={[LIGHT.cx, 0, LIGHT.cz]} />
      {/* pulau hutan & bukit di barat */}
      <Island spec={WEST} rocks={16} M={120} />
      <mesh geometry={westHill} material={toon('#86c35c')} position={[WEST.cx, 0, WEST.cz - 1]} />
      <Gazebo position={[WEST.cx, 3.15, WEST.cz - 1]} />
      {/* pulau kelapa kecil */}
      <Island spec={PALM_A} rows={SANDY} grass={false} topColor="#f6e4b8" rocks={5} M={70} />
      <Island spec={PALM_B} rows={SANDY} grass={false} topColor="#f6e4b8" rocks={3} M={60} />
      {/* pantai selatan */}
      <Island spec={SOUTH} rows={SANDY} grass={false} topColor="#f6e4b8" rocks={6} M={100} />
      <Umbrella position={[SOUTH.cx - 1.2, 0, SOUTH.cz - 0.6]} color="#ff8fab" />
      <Umbrella position={[SOUTH.cx + 1.4, 0, SOUTH.cz - 0.2]} color="#8fd3ff" />
      <Dock position={[SOUTH.cx + 4, 0, SOUTH.cz - 2.6]} rotation={Math.PI} length={4} />
      {/* bukit kincir angin di tenggara */}
      <Island spec={MILL} rocks={10} M={110} />
      <mesh geometry={millHill} material={toon('#93cc63')} position={[MILL.cx, 0, MILL.cz]} />
      <Mill position={[MILL.cx, 1.5, MILL.cz]} rotation={-0.5} height={6} />
      <Cottage position={[MILL.cx - 3.4, 0, MILL.cz - 2.6]} rotation={0.4} wall="#fff1c9" roof="#c0573f" w={1.8} h={1.2} />
      {/* gunung di timur */}
      <Island spec={PEAK} rows={ROCKY} rocks={20} M={140} />
      <Mountain position={[PEAK.cx + 1, 0, PEAK.cz]} r={6.5} h={11} seed={2} />
      <Mountain position={[PEAK.cx - 3, 0, PEAK.cz + 4.5]} r={4.2} h={6.5} seed={5} color="#7cb56f" />
      <Mountain position={[PEAK.cx + 3.5, 0, PEAK.cz - 5]} r={4} h={7.5} seed={8} color="#679f63" />
      {/* pulau gazebo di timur laut */}
      <Island spec={NE} rocks={8} M={100} />
      <Gazebo position={[NE.cx, 0, NE.cz]} />
      <Forest trees={trees} shadows={false} palette={1} />
      {/* yang bergerak */}
      <Sailboat center={[-12, -37]} radius={[6, 2]} speed={0.06} phase={0} />
      <Sailboat center={[27, 18.5]} radius={[6, 2]} speed={-0.05} phase={2} sail="#fff1c9" hull="#5a7fb0" />
      <Sailboat center={[-36, 6]} radius={[2.5, 6]} speed={0.07} phase={4} sail="#ffd8e6" hull="#7fb7a4" />
      <Sailboat center={[24, -18]} radius={[7, 2.2]} speed={0.045} phase={1} />
      <Gulls center={[4, -2]} r={9} h={6} />
      <Gulls center={[27, 2]} r={7} h={5.5} n={2} speed={-0.3} />
      <Gulls center={[-20, -22]} r={5} h={7} n={2} speed={0.35} />
      <Balloon at={[30, 9, -17]} />
      <Balloon at={[-16, 10, 12]} />
    </StaticBatch>
  )
}
