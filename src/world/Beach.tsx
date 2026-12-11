import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { KitMesh } from './kit/KitMesh'
import { carvedSign } from './kit/textures'
import { LOOKS } from '../content'
import { Chibi } from './Chibi'
import { daytime, num3 } from './daytime'
import { Gulls, SANDY, Umbrella } from './Distant'
import { BEACH, KID, nav, REST, SOUTH_BRIDGE } from './nav'
import { Forest, type TreeAt } from './Props'
import { Island, rng, WATER_Y, type IslandSpec } from './Terrain'
import { toon, toonClean } from './toon'
import { LIVE } from './batch'
import { StaticBatch } from './StaticBatch'

// Pulau ketiga yang bisa dijelajahi: Pantai Selatan. Dicapai lewat gerbang desa dan jembatan kayu
// panjang dengan panggung istirahat di tengah. Kakek Laut memancing di dermaga sisi barat
// (lihat Pier di Village.tsx), Dek Bintang bermain layang-layang di pasir.

export const BEACH_ISLAND: IslandSpec = { cx: BEACH.cx, cz: BEACH.cz, a: BEACH.a, b: BEACH.b, n: 6, wob: 0.4, seed: 29 }

let glowTex: THREE.Texture | null = null
function glowTexture() {
  if (glowTex) return glowTex
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,225,160,0.95)')
  g.addColorStop(0.3, 'rgba(255,200,120,0.4)')
  g.addColorStop(1, 'rgba(255,180,100,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 64, 64)
  glowTex = new THREE.CanvasTexture(c)
  return glowTex
}

// ---------- jembatan papan panjang + panggung istirahat ----------
const LANTERNS: [number, number][] = [
  [-1.05, 14.2],
  [1.05, 16.4],
  [-2.15, 19.6],
  [2.15, 17.4],
  [1.05, 21.6],
  [-1.05, 23.6],
]
function Boardwalk() {
  const plank = toon('#c99363')
  const plankB = toon('#b9814f')
  const post = toon('#8a5a3b')
  const rope = toon('#e8d6b0')
  const lamp = toon('#fff4cf', { emissive: '#ffd27a' })
  const sprite = useMemo(() => new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }), [])
  useFrame(() => {
    sprite.opacity = Math.max(0, Math.min(1, daytime.v - 0.5))
    lamp.emissiveIntensity = num3(0.6, 1.5, 2.6, daytime.v)
  })
  const { x0, x1, z0, z1 } = SOUTH_BRIDGE
  const w = x1 - x0 + 0.2
  const n = Math.round((z1 - z0) / 0.42)
  // tiang pagar di kedua sisi, kecuali di bukaan panggung istirahat
  const posts: [number, number][] = []
  for (let z = z0 + 1.2; z <= z1 - 0.4; z += 1.5) {
    for (const sx of [-1, 1]) if (z < REST.z0 - 0.1 || z > REST.z1 + 0.1) posts.push([sx * (w / 2), z])
  }
  return (
    <group>
      {Array.from({ length: n }, (_, i) => (
        <mesh key={i} material={i % 2 ? plank : plankB} position={[0, -0.05, z0 + (i + 0.5) * ((z1 - z0) / n)]} rotation={[0, (((i * 7) % 5) - 2) * 0.006, 0]} castShadow receiveShadow>
          <boxGeometry args={[w, 0.09, (z1 - z0) / n - 0.04]} />
        </mesh>
      ))}
      {/* panggung istirahat */}
      <mesh material={plank} position={[0, -0.04, (REST.z0 + REST.z1) / 2]} receiveShadow castShadow>
        <boxGeometry args={[REST.x1 - REST.x0 + 0.2, 0.1, REST.z1 - REST.z0 + 0.2, 8, 1, 4]} />
      </mesh>
      {/* tiang penyangga di air */}
      {posts.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh material={post} position={[0, -0.45, 0]}>
            <cylinderGeometry args={[0.06, 0.07, 1.6, 6]} />
          </mesh>
          <mesh material={post} position={[0, 0.25, 0]}>
            <cylinderGeometry args={[0.045, 0.05, 0.5, 6]} />
          </mesh>
        </group>
      ))}
      {/* tali pegangan */}
      {[-1, 1].map((sx) =>
        [
          [z0 + 1.2, REST.z0 - 0.1],
          [REST.z1 + 0.1, z1 - 0.4],
        ].map(([a, b], k) => (
          <mesh key={`${sx}${k}`} material={rope} position={[sx * (w / 2), 0.42, (a + b) / 2]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.018, 0.018, b - a, 5]} />
          </mesh>
        )),
      )}
      {/* pagar panggung */}
      {[
        [REST.x0 - 0.05, (REST.z0 + REST.z1) / 2, REST.z1 - REST.z0, Math.PI / 2],
        [REST.x1 + 0.05, (REST.z0 + REST.z1) / 2, REST.z1 - REST.z0, Math.PI / 2],
      ].map(([x, z, l, r], i) => (
        <group key={i} position={[x, 0, z]} rotation={[0, r - Math.PI / 2, 0]}>
          <mesh material={rope} position={[0, 0.42, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.02, 0.02, l, 5]} />
          </mesh>
          {[-l / 2, 0, l / 2].map((o) => (
            <mesh key={o} material={post} position={[0, 0.2, o]}>
              <cylinderGeometry args={[0.05, 0.05, 0.5, 6]} />
            </mesh>
          ))}
        </group>
      ))}
      {/* bangku + pot bunga di panggung */}
      <group position={[-1.6, 0, 18.9]} rotation={[0, Math.PI / 2, 0]}>
        <mesh material={toon('#e9dcc0')} position={[0, 0.32, 0]} castShadow>
          <boxGeometry args={[1.1, 0.08, 0.38]} />
        </mesh>
        <mesh material={toon('#e9dcc0')} position={[0, 0.58, -0.17]} castShadow>
          <boxGeometry args={[1.1, 0.32, 0.06]} />
        </mesh>
        {[-0.45, 0.45].map((x) => (
          <mesh key={x} material={post} position={[x, 0.15, 0]}>
            <boxGeometry args={[0.07, 0.3, 0.34]} />
          </mesh>
        ))}
      </group>
      {[
        [2.0, 19.4, '#ff8fab'],
        [2.0, 17.6, '#ffd166'],
      ].map(([x, z, c], i) => (
        <group key={i} position={[x as number, 0, z as number]}>
          <mesh material={toon('#c9754f')} position={[0, 0.14, 0]}>
            <cylinderGeometry args={[0.16, 0.12, 0.28, 8]} />
          </mesh>
          {[0, 1, 2, 3, 4].map((k) => (
            <mesh key={k} material={toon(c as string)} position={[Math.cos(k * 1.3) * 0.08, 0.34 + (k % 2) * 0.05, Math.sin(k * 1.3) * 0.08]}>
              <sphereGeometry args={[0.06, 6, 5]} />
            </mesh>
          ))}
        </group>
      ))}
      {/* lentera di tiang */}
      {LANTERNS.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh material={post} position={[0, 0.55, 0]}>
            <cylinderGeometry args={[0.035, 0.04, 1.1, 6]} />
          </mesh>
          <mesh material={lamp} position={[0, 1.14, 0]}>
            <boxGeometry args={[0.16, 0.2, 0.16]} />
          </mesh>
          <mesh material={post} position={[0, 1.28, 0]} rotation={[0, Math.PI / 4, 0]}>
            <coneGeometry args={[0.15, 0.12, 4]} />
          </mesh>
          <sprite material={sprite} position={[0, 1.14, 0]} scale={1.3} />
        </group>
      ))}
    </group>
  )
}

// ---------- papan petunjuk ----------
export function Signpost({ position, text, rotation = 0 }: { position: [number, number, number]; text: string; rotation?: number }) {
  const tex = useMemo(() => carvedSign(text.replace(/[←→]/g, '').trim(), '#b07a4c', '#fff6e4', '#f2c14e'), [text])
  // satu material untuk kedua muka papan → ikut digabung (userData.batch)
  const face = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false })
    m.userData.batch = true
    return m
  }, [tex])
  const dir = text.includes('→') ? 1 : text.includes('←') ? -1 : 0
  // papan penunjuk ukir: tiang kayu dengan topi, papan berujung panah, tulisan di kedua sisi
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <KitMesh
        colors={{ wood: '#c99363', woodDark: '#8a5a3b' }}
        build={(k) => {
          k.box('woodDark', 0.11, 1.35, 0.11, { y: 0, base: true, r: 0.03, tile: 0.6 })
          k.cyl('woodDark', 0.0, 0.1, 0.12, { y: 1.41, seg: 4, ry: Math.PI / 4 })
          k.box('wood', 1.06, 0.34, 0.14, { y: 1.08, x: dir * 0.04, r: 0.04, tile: 0.6 })
          if (dir) k.cyl('wood', 0.0, 0.24, 0.17, { x: dir * 0.6, y: 1.08, rz: -dir * Math.PI / 2, seg: 3, rx: Math.PI / 2 })
          k.cyl('stone', 0.16, 0.2, 0.12, { y: 0.06, seg: 8 })
          for (const y of [0.92, 1.24]) k.add('rope', new THREE.TorusGeometry(0.075, 0.015, 5, 12), { y, rx: Math.PI / 2 })
        }}
        extra={{ rope: toonClean('#e8d5a8') }}
      />
      {[0.074, -0.074].map((z) => (
        <mesh key={z} position={[dir * 0.04, 1.08, z]} rotation={[0, z < 0 ? Math.PI : 0, 0]} material={face}>
          <planeGeometry args={[0.98, 0.32]} />
        </mesh>
      ))}
    </group>
  )
}

// ---------- warung kelapa ----------
function Hut({ position }: { position: [number, number, number] }) {
  const wood = toon('#c99363')
  const dark = toon('#8a5a3b')
  const straw = toon('#e9c46a')
  const strawD = toon('#d4a94f')
  return (
    <group position={position} rotation={[0, -0.35, 0]}>
      {[
        [-1.1, -0.8],
        [1.1, -0.8],
        [-1.1, 0.8],
        [1.1, 0.8],
      ].map(([x, z], i) => (
        <mesh key={i} material={dark} position={[x, 0.9, z]} castShadow>
          <cylinderGeometry args={[0.07, 0.08, 1.8, 6]} />
        </mesh>
      ))}
      <mesh material={wood} position={[0, 0.5, 0.75]} castShadow>
        <boxGeometry args={[2.3, 0.9, 0.3]} />
      </mesh>
      <mesh material={toon('#fffaf2')} position={[0, 0.97, 0.75]}>
        <boxGeometry args={[2.4, 0.06, 0.42]} />
      </mesh>
      {/* atap jerami dua lapis */}
      <mesh material={straw} position={[0, 2.05, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[2.05, 0.8, 4]} />
      </mesh>
      <mesh material={strawD} position={[0, 2.5, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[1.1, 0.55, 4]} />
      </mesh>
      {/* kelapa muda dengan sedotan di meja */}
      {[-0.7, -0.25, 0.25, 0.7].map((x, i) => (
        <group key={i} position={[x, 1.1, 0.78]}>
          <mesh material={toon(i % 2 ? '#7fb069' : '#93c47d')}>
            <sphereGeometry args={[0.11, 10, 8]} />
          </mesh>
          <mesh material={toon(['#ff8fab', '#ffd166', '#8fd3ff', '#c3a6ff'][i])} position={[0.03, 0.12, 0]} rotation={[0, 0, -0.3]}>
            <cylinderGeometry args={[0.012, 0.012, 0.18, 5]} />
          </mesh>
        </group>
      ))}
      {/* tandan kelapa digantung */}
      {[-0.6, 0, 0.6].map((x) => (
        <mesh key={x} material={toon('#6b4a2b')} position={[x, 1.55, 0.95]}>
          <sphereGeometry args={[0.09, 8, 6]} />
        </mesh>
      ))}
      <Signpost position={[-1.6, 0, 1.3]} text="ES KELAPA" rotation={0.2} />
    </group>
  )
}

// ---------- istana pasir, handuk, bintang laut, kerang ----------
function SandBits() {
  const sand = toon('#f0d9a4')
  const sandD = toon('#e2c68a')
  const bits = useMemo(() => {
    const r = rng(77)
    const out: { p: [number, number, number]; c: string; s: number; k: number }[] = []
    while (out.length < 26) {
      const x = (r() - 0.5) * 19
      const z = BEACH.cz + (r() - 0.5) * 12
      if (Math.abs(x) < 1.6 && z < 27) continue
      out.push({ p: [x, 0.03, z], c: ['#ff9a8b', '#ffd1dc', '#fff1c9', '#ffb36b'][Math.floor(r() * 4)], s: 0.05 + r() * 0.05, k: Math.floor(r() * 2) })
    }
    return out
  }, [])
  return (
    <group>
      {/* istana pasir */}
      <group position={[-2.6, 0, 33.2]}>
        <mesh material={sand} position={[0, 0.12, 0]} castShadow>
          <cylinderGeometry args={[0.55, 0.62, 0.24, 10]} />
        </mesh>
        {[
          [-0.32, -0.2],
          [0.32, -0.2],
          [0, 0.3],
        ].map(([x, z], i) => (
          <group key={i} position={[x, 0.24, z]}>
            <mesh material={sandD} position={[0, 0.16, 0]} castShadow>
              <cylinderGeometry args={[0.13, 0.15, 0.32, 8]} />
            </mesh>
            <mesh material={sand} position={[0, 0.38, 0]}>
              <coneGeometry args={[0.15, 0.16, 8]} />
            </mesh>
          </group>
        ))}
        <mesh material={toon('#ff6b6b')} position={[0, 0.95, 0.3]}>
          <boxGeometry args={[0.14, 0.09, 0.01]} />
        </mesh>
        <mesh material={toon('#8a5a3b')} position={[-0.07, 0.85, 0.3]}>
          <cylinderGeometry args={[0.008, 0.008, 0.3, 4]} />
        </mesh>
        {/* ember & sekop */}
        <mesh material={toon('#5ec2f0')} position={[0.75, 0.11, 0.25]}>
          <cylinderGeometry args={[0.13, 0.1, 0.22, 10]} />
        </mesh>
      </group>
      {/* handuk pantai */}
      {[
        [-4.4, 29.4, 0.3, '#ff8fab'],
        [3.2, 34.5, -0.4, '#8fd3ff'],
      ].map(([x, z, r, c], i) => (
        <mesh key={i} material={toon(c as string)} position={[x as number, 0.02, z as number]} rotation={[-Math.PI / 2, 0, r as number]} receiveShadow>
          <planeGeometry args={[0.8, 1.6]} />
        </mesh>
      ))}
      {/* bintang laut & kerang */}
      {bits.map((b, i) =>
        b.k ? (
          <mesh key={i} material={toon(b.c)} position={b.p} rotation={[-Math.PI / 2, 0, i]} scale={[b.s * 2.2, b.s * 2.2, 0.02]}>
            <circleGeometry args={[1, 5]} />
          </mesh>
        ) : (
          <mesh key={i} material={toon(b.c)} position={b.p} scale={[b.s * 1.2, b.s * 0.6, b.s]}>
            <sphereGeometry args={[1, 6, 4]} />
          </mesh>
        ),
      )}
      {/* perahu dayung di dekat dermaga */}
      <group position={[-12.6, WATER_Y + 0.08, 33.4]} rotation={[0, 0.3, 0]}>
        <mesh material={toon('#e05a4f')} scale={[0.55, 0.28, 1.4]}>
          <sphereGeometry args={[1, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
        </mesh>
        <mesh material={toon('#fffaf2')} position={[0, 0.02, 0]} scale={[0.5, 1, 1.3]}>
          <cylinderGeometry args={[1, 1, 0.04, 14]} />
        </mesh>
      </group>
    </group>
  )
}

// ---------- kepiting yang berjalan menyamping, kabur kalau didekati ----------
function Crabs() {
  const ref = useRef<THREE.Group>(null)
  const homes: [number, number][] = [
    [-7.2, 36],
    [5.8, 36.3],
    [9.6, 26.4],
  ]
  const st = useRef(homes.map(([x, z]) => ({ x, z, o: 0, t: Math.random() * 6 })))
  const red = toon('#ff6b5b')
  const white = toon('#ffffff')
  const dark = toon('#2b1d1a')
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const g = ref.current
    if (!g) return
    st.current.forEach((c, i) => {
      const [hx, hz] = homes[i]
      c.t += dt
      const near = nav.scene === 'village' && Math.hypot(nav.pos.x - c.x, nav.pos.z - c.z) < 2.2
      // jalan bolak-balik menyamping; kalau didekati lari cepat menjauh
      const goal = near ? Math.sign(c.x - nav.pos.x || 1) * 2.4 : Math.sin(c.t * 0.5 + i) * 1.4
      c.o += (goal - c.o) * Math.min(1, dt * (near ? 3 : 0.8))
      c.x = hx + c.o
      c.z = hz
      const m = g.children[i]
      m.position.set(c.x, 0, c.z)
      m.position.y = Math.abs(Math.sin(c.t * 14)) * 0.02
      ;(m.children[1] as THREE.Object3D).rotation.z = Math.sin(c.t * 9) * 0.3
      ;(m.children[2] as THREE.Object3D).rotation.z = -Math.sin(c.t * 9) * 0.3
    })
  })
  return (
    <group ref={ref} userData={LIVE}>
      {homes.map((_, i) => (
        <group key={i}>
          <StaticBatch>
            <mesh material={red} position={[0, 0.08, 0]} scale={[1.3, 0.6, 1]}>
              <sphereGeometry args={[0.1, 10, 8]} />
            </mesh>
            {[-0.04, 0.04].map((x) => (
              <group key={x} position={[x, 0.17, 0.05]}>
                <mesh material={white}>
                  <sphereGeometry args={[0.022, 6, 5]} />
                </mesh>
                <mesh material={dark} position={[0, 0, 0.016]}>
                  <sphereGeometry args={[0.011, 5, 4]} />
                </mesh>
              </group>
            ))}
          </StaticBatch>
          <mesh material={red} position={[-0.15, 0.1, 0.06]}>
            <sphereGeometry args={[0.045, 6, 5]} />
          </mesh>
          <mesh material={red} position={[0.15, 0.1, 0.06]}>
            <sphereGeometry args={[0.045, 6, 5]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

// ---------- Dek Bintang & layang-layang ----------
function Kid() {
  const body = useRef<THREE.Group>(null)
  const kite = useRef<THREE.Group>(null)
  const line = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * 12), 3))
    return new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8 }))
  }, [])
  const tailMat = toon('#ffd166')
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const near = nav.scene === 'village' && Math.hypot(nav.pos.x - KID[0], nav.pos.z - KID[1]) < 4
    if (body.current) {
      // menghadap layangan (ke laut), menoleh ke pemain kalau didekati
      const goal = near ? Math.atan2(nav.pos.x - KID[0], nav.pos.z - KID[1]) : 0.6 + Math.sin(t * 0.7) * 0.2
      body.current.rotation.y += (goal - body.current.rotation.y) * 0.06
    }
    // layangan melayang di angin
    const kx = KID[0] + 4 + Math.sin(t * 0.6) * 1.2
    const ky = 6.5 + Math.sin(t * 0.9) * 0.6
    const kz = KID[1] + 4.5 + Math.cos(t * 0.5) * 0.8
    if (kite.current) {
      kite.current.position.set(kx, ky, kz)
      kite.current.rotation.set(-0.5 + Math.sin(t * 1.7) * 0.12, -0.8, Math.sin(t * 1.3) * 0.25)
    }
    // tali melengkung dari tangan ke layangan
    const p = line.geometry.getAttribute('position') as THREE.BufferAttribute
    const hx = KID[0] + 0.15
    const hy = 0.9
    const hz = KID[1] + 0.1
    for (let i = 0; i < 12; i++) {
      const k = i / 11
      p.setXYZ(i, hx + (kx - hx) * k, hy + (ky - hy) * k - Math.sin(Math.PI * k) * 1.2, hz + (kz - hz) * k)
    }
    p.needsUpdate = true
  })
  return (
    <group userData={LIVE}>
      <group ref={body} position={[KID[0], 0, KID[1]]}>
        <Chibi look={LOOKS.bintang} who="bintang" act="play" scale={0.82} attend={() => (Math.hypot(nav.pos.x - KID[0], nav.pos.z - KID[1]) < 4 ? [nav.pos.x, nav.pos.z] : null)} wave={false} />
      </group>
      <primitive object={line} />
      <group ref={kite}>
        <StaticBatch>
        <mesh rotation={[0, 0, Math.PI / 4]} scale={[1, 1.35, 1]}>
          <planeGeometry args={[0.8, 0.8]} />
          <meshToonMaterial color="#ff6b6b" side={THREE.DoubleSide} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 4]} scale={[0.5, 0.68, 1]} position={[0, 0, 0.01]}>
          <planeGeometry args={[0.8, 0.8]} />
          <meshToonMaterial color="#ffd166" side={THREE.DoubleSide} />
        </mesh>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} material={tailMat} position={[Math.sin(i) * 0.08, -0.62 - i * 0.22, 0]} rotation={[0, 0, i * 0.4]}>
            <boxGeometry args={[0.12, 0.05, 0.01]} />
          </mesh>
        ))}
        </StaticBatch>
      </group>
    </group>
  )
}

const PALMS: TreeAt[] = [
  [-8.6, 26.2, 1.1, 'palm'],
  [9.4, 31.2, 1.2, 'palm'],
  [-6.8, 35.2, 1, 'palm'],
  [10.4, 35.4, 0.95, 'palm'],
  [-10.2, 28.2, 0.9, 'palm'],
]

export default function Beach() {
  return (
    <StaticBatch>
      <Island spec={BEACH_ISLAND} rows={SANDY} grass={false} topColor="#f6e4b8" rocks={14} M={170} />
      <Boardwalk />
      <Signpost position={[-2.05, 0, 11.3]} text="PANTAI ↓" rotation={0.25} />
      <Signpost position={[1.75, 0, 25.0]} text="DESA ↑" rotation={-0.3} />
      <Forest trees={PALMS} />
      <Umbrella position={[-5.2, 0, 28.6]} color="#ff8fab" />
      <Umbrella position={[2.4, 0, 33.6]} color="#8fd3ff" />
      <Hut position={[7.6, 0, 27.4]} />
      <SandBits />
      <Crabs />
      <Kid />
      <Gulls center={[0, 31]} r={6} h={5} n={3} speed={0.28} />
    </StaticBatch>
  )
}
