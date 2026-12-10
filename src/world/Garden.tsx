import { Instance, Instances } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { LOOKS, type FlowerId } from '../content'
import { useGame } from '../store'
import { Cotton } from './Cats'
import { Chibi } from './Chibi'
import { Bouquet, FlowerHead } from './Flowers'
import { CottonToys } from './Toys'
import { BEDS, BRIDGE, FOUNTAIN, GARDEN, HEDGES, SHOP } from './layout'
import { nav } from './nav'
import { Forest, tuftGeometry, tuftMaterial, type TreeAt, leafPuff } from './Props'
import { Island, type IslandSpec } from './Terrain'
import { Meadow, type GrassArea } from './Grass'
import { canvasTexture, pathCanvas, toon, toonClean, toonMap } from './toon'
import { Swing } from './kit/Swing'
import { KitMesh } from './kit/KitMesh'
import { awning, cottageWalls, cottageWindow, doorFrame, gableRoof, ivy, planter, signHangers } from './kit/parts'
import { awningTex, carvedSign } from './kit/textures'
import { archShape } from './kit/build'

// Pulau Taman Bunga di timur: toko bunga Bu Melati, bedeng bunga, air mancur, dan tempat Cotton bersembunyi.

function rng(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

// jalan di pulau taman: [x, z, lebar, panjang]
const GPATHS: [number, number, number, number][] = [
  [25.8, BRIDGE.z, 16.6, 1.4],
  [SHOP.x, -1, 1.4, 7.2],
]

const onGPath = (x: number, z: number, pad = 0.3) =>
  GPATHS.some(([px, pz, w, l]) => Math.abs(x - px) < w / 2 + pad && Math.abs(z - pz) < l / 2 + pad) || Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z) < FOUNTAIN.r + 1.3

function useTex(make: () => HTMLCanvasElement, rx: number, rz: number) {
  return useMemo(() => {
    const t = canvasTexture(make())
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(rx, rz)
    return toonMap(t)
  }, [make, rx, rz])
}

export const GARDEN_ISLAND: IslandSpec = { cx: GARDEN.cx, cz: 0, a: 9.4, b: 9.9, n: 9, wob: 0.35, seed: 7 }

function GardenGround() {
  return (
    <group>
      <Island spec={GARDEN_ISLAND} rocks={18} M={170} />
      {GPATHS.map(([x, z, pw, pl], i) => (
        <PathStrip key={i} x={x} z={z} w={pw} l={pl} />
      ))}
      {/* lingkaran batu di sekitar air mancur */}
      <mesh material={toon('#e9dcc0')} position={[FOUNTAIN.x, 0.012, FOUNTAIN.z]} receiveShadow>
        <cylinderGeometry args={[FOUNTAIN.r + 1.1, FOUNTAIN.r + 1.1, 0.02, 40, 1]} />
      </mesh>
    </group>
  )
}

function PathStrip({ x, z, w, l }: { x: number; z: number; w: number; l: number }) {
  const mat = useTex(pathCanvas, w / 2, l / 2)
  return (
    <group>
      <mesh material={toon('#d9c7a0')} position={[x, 0.006, z]}>
        <boxGeometry args={[w + 0.16, 0.012, l + 0.16, Math.ceil(w), 1, Math.ceil(l)]} />
      </mesh>
      <mesh material={mat} position={[x, 0.014, z]} receiveShadow>
        <boxGeometry args={[w, 0.012, l, Math.ceil(w), 1, Math.ceil(l)]} />
      </mesh>
    </group>
  )
}

// Jembatan kayu melengkung dengan pagar tali.
function Bridge() {
  const plank = toon('#c99363')
  const plankB = toon('#b98252')
  const post = toon('#8a5a3b')
  const rope = toon('#efe2c4')
  const n = 18
  const len = BRIDGE.x1 - BRIDGE.x0
  const arch = (t: number) => Math.sin(t * Math.PI) * 0.18
  return (
    <group position={[BRIDGE.x0, 0, BRIDGE.z]}>
      {Array.from({ length: n }, (_, i) => {
        const t = (i + 0.5) / n
        return (
          <mesh key={i} material={i % 2 ? plank : plankB} position={[t * len, 0.06 + arch(t), 0]} rotation={[0, 0, Math.cos(t * Math.PI) * -0.11]} castShadow receiveShadow>
            <boxGeometry args={[len / n - 0.03, 0.08, BRIDGE.w]} />
          </mesh>
        )
      })}
      {[-1, 1].map((s) => (
        <group key={s}>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <mesh key={t} material={post} position={[t * len, 0.45 + arch(t), (s * BRIDGE.w) / 2]} castShadow>
              <cylinderGeometry args={[0.06, 0.07, 0.9, 6]} />
            </mesh>
          ))}
          {[0, 0.25, 0.5, 0.75].map((t) => (
            <mesh key={t} material={rope} position={[(t + 0.125) * len, 0.78 + arch(t + 0.125) - 0.05, (s * BRIDGE.w) / 2]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.025, 0.025, len / 4, 5]} />
            </mesh>
          ))}
        </group>
      ))}
      {/* tiang penyangga di air */}
      {[0.3, 0.7].map((t) =>
        [-1, 1].map((s) => (
          <mesh key={`${t}${s}`} material={post} position={[t * len, -0.6, (s * BRIDGE.w) / 2.4]}>
            <cylinderGeometry args={[0.1, 0.1, 1.3, 6]} />
          </mesh>
        )),
      )}
    </group>
  )
}

// Toko bunga: dinding sage, jendela besar, tenda hijau-putih, ember bunga di depan.
function FlowerShop() {
  const sign = useMemo(() => carvedSign('TOKO BUNGA', '#4f8a5b', '#fffaf0', '#ffd166'), [])
  const pot = toon('#d9825b')
  const extra = useMemo(() => ({ awning: toonClean('#ffffff', { map: awningTex('#5fa36f', '#fffaf2'), side: THREE.DoubleSide }), awningA: toonClean('#5fa36f'), awningB: toonClean('#fffaf2') }), [])
  const { w, d } = SHOP
  const front = d / 2
  // Toko Bunga Bu Melati: pondok hijau mint, etalase kaca lengkung, tenda garis hijau, pintu bundar
  return (
    <group position={[SHOP.x, 0, SHOP.z]}>
      <KitMesh
        colors={{ plaster: '#e3f2dc', tile: '#7cb98a', tileDark: '#4f8a5b', shutter: '#f6b3c4', shutterD: '#e58aa3', trim: '#fffaf2', door: '#e98aa0', doorDark: '#c96a83' }}
        extra={extra}
        build={(k) => {
          cottageWalls(k, w, d, 2.6, { beamY: 2.15 })
          gableRoof(k, w, d, 1.5, 2.6, { over: 0.4, attic: true })
          for (const x of [-1.75, 1.75]) cottageWindow(k, { x, y: 1.25, z: front }, 1.3, 1.2, { shutters: false, arch: true })
          doorFrame(k, { x: 0, z: front }, 1.0, 2.0)
          k.group({ z: front }, () => {
            k.shape('door', archShapeKit(0.85, 1.86), 0.06, { y: 0.14, z: 0.09 })
            k.cyl('glass', 0.2, 0.2, 0.03, { y: 1.45, z: 0.13, rx: Math.PI / 2, seg: 18 })
            k.sphere('gold', 0.05, { x: 0.3, y: 1.0, z: 0.14 })
          })
          awning(k, w - 0.3, 1.0, 2.4, front + 0.05)
          ivy(k, -w / 2 + 0.05, front + 0.02, 2.3, 11)
          planter(k, -0.75, front + 0.5, 1.1)
          planter(k, 0.75, front + 0.5, 1.1)
          signHangers(k, 0, 3.3, front + 0.58, 2.2)
        }}
      />
<Swing pivot={[0, 3.3, front + 0.6]}>
      <mesh position={[0, -0.25, 0]}>
        <planeGeometry args={[2.3, 0.76]} />
        <meshBasicMaterial map={sign} transparent toneMapped={false} />
      </mesh>
</Swing>
      {/* bunga di balik kaca etalase */}
      {[-1.75, 1.75].map((x) => (
        <group key={x} position={[x, 0.75, front - 0.12]}>
          {(['tulip', 'matahari', 'mawar'] as FlowerId[]).map((f, i) => (
            <group key={f} position={[-0.4 + i * 0.4, 0, 0]}>
              <mesh material={pot}>
                <cylinderGeometry args={[0.1, 0.08, 0.16, 8]} />
              </mesh>
              <group position={[0, 0.2, 0]}>
                <FlowerHead id={f} s={1.4} />
              </group>
            </group>
          ))}
        </group>
      ))}
      {/* pot gantung */}
      {[-2.6, 2.6].map((x) => (
        <group key={x} position={[x, 1.75, front + 0.75]}>
          <mesh material={toon('#efe2c4')} position={[0, 0.25, 0]}>
            <cylinderGeometry args={[0.01, 0.01, 0.5, 3]} />
          </mesh>
          <mesh material={pot}>
            <cylinderGeometry args={[0.16, 0.11, 0.2, 10]} />
          </mesh>
          <mesh material={toon('#5fb35a')} position={[0, 0.1, 0]} scale={[1, 0.6, 1]}>
            <icosahedronGeometry args={[0.2, 1]} />
          </mesh>
        </group>
      ))}
      <FlowerStand position={[-1.75, 0, front + 0.95]} flowers={['mawar', 'tulip', 'melati']} />
      <FlowerStand position={[2.1, 0, front + 0.95]} flowers={['matahari', 'lavender', 'tulip']} />
    </group>
  )
}

const archShapeKit = (w: number, h: number) => archShape(w, h)

function FlowerStand({ position, flowers }: { position: [number, number, number]; flowers: FlowerId[] }) {
  const wood = toon('#b98252')
  const bucket = toon('#9fb7c4')
  return (
    <group position={position}>
      <mesh material={wood} position={[0, 0.2, 0]} castShadow>
        <boxGeometry args={[1.3, 0.4, 0.45]} />
      </mesh>
      {flowers.map((f, i) => (
        <group key={i} position={[-0.42 + i * 0.42, 0.4, 0]}>
          <mesh material={bucket} position={[0, 0.1, 0]}>
            <cylinderGeometry args={[0.14, 0.11, 0.22, 10]} />
          </mesh>
          {[
            [0, 0.38, 0],
            [-0.06, 0.32, 0.05],
            [0.07, 0.34, -0.03],
            [0.02, 0.3, 0.07],
          ].map(([x, y, z], k) => (
            <group key={k} position={[x, y, z]}>
              <FlowerHead id={f} s={1.2} />
            </group>
          ))}
        </group>
      ))}
    </group>
  )
}

// Bu Melati berdiri di depan tokonya, melambai saat kamu mendekat.
function Melati() {
  const ref = useRef<THREE.Group>(null)
  const mochi = useGame((s) => s.mochi)
  const near = useRef(false)
  const [x, z] = [27.4, -3.7]
  useFrame(() => {
    const d = Math.hypot(nav.pos.x - x, nav.pos.z - z)
    near.current = d < 3
    if (ref.current) {
      const goal = d < 5 ? Math.atan2(nav.pos.x - x, nav.pos.z - z) : 0
      ref.current.rotation.y += (goal - ref.current.rotation.y) * 0.06
    }
  })
  return (
    <group>
      <Chibi ref={ref} look={LOOKS.melati} who="melati" position={[x, 0, z]} scale={1.05} act="water" hold={mochi === 'home' ? <Bouquet id="tulip" scale={0.9} /> : <WateringCan />} />
    </group>
  )
}

// Gembor kecil Bu Melati (dipegang tangan kanan; condong saat menyiram)
function WateringCan() {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.x = 0.55 + Math.sin(clock.elapsedTime * 2) * 0.12
  })
  const body = toon('#7fb7a4')
  const dark = toon('#5f9684')
  return (
    <group ref={ref} position={[0, -0.02, 0.06]}>
      <mesh material={body} position={[0, -0.06, 0.04]}>
        <cylinderGeometry args={[0.07, 0.08, 0.13, 14]} />
      </mesh>
      <mesh material={dark} position={[0, 0.02, 0.04]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[0.055, 0.012, 6, 14, Math.PI]} />
      </mesh>
      <mesh material={body} position={[0, -0.04, 0.15]} rotation={[-1.0, 0, 0]}>
        <cylinderGeometry args={[0.012, 0.02, 0.16, 8]} />
      </mesh>
      <mesh material={dark} position={[0, 0.02, 0.21]} rotation={[-1.0, 0, 0]}>
        <cylinderGeometry args={[0.03, 0.015, 0.03, 10]} />
      </mesh>
    </group>
  )
}

// Air mancur dua tingkat dengan air yang bergerak.
function Fountain() {
  const stone = toon('#d8d2c6')
  const stoneDark = toon('#b9b2a5')
  const jet = useRef<THREE.Mesh>(null)
  const drops = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (jet.current) jet.current.scale.y = 1 + Math.sin(t * 6) * 0.08
    drops.current?.children.forEach((c, i) => {
      const k = (t * 0.9 + i / 8) % 1
      const a = (i / 8) * Math.PI * 2
      c.position.set(Math.cos(a) * (0.1 + k * 0.55), 1.75 + k * 0.35 - k * k * 1.2, Math.sin(a) * (0.1 + k * 0.55))
    })
  })
  const water = toon('#8fd8f2', { emissive: '#5fb8dc' })
  return (
    <group position={[FOUNTAIN.x, 0, FOUNTAIN.z]}>
      <mesh material={stone} position={[0, 0.22, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[FOUNTAIN.r, FOUNTAIN.r + 0.08, 0.44, 28]} />
      </mesh>
      <mesh material={water} position={[0, 0.455, 0]}>
        <cylinderGeometry args={[FOUNTAIN.r - 0.12, FOUNTAIN.r - 0.12, 0.02, 28]} />
      </mesh>
      <mesh material={stoneDark} position={[0, 0.85, 0]}>
        <cylinderGeometry args={[0.14, 0.2, 0.9, 10]} />
      </mesh>
      <mesh material={stone} position={[0, 1.32, 0]}>
        <cylinderGeometry args={[0.55, 0.3, 0.16, 20]} />
      </mesh>
      <mesh material={water} position={[0, 1.415, 0]}>
        <cylinderGeometry args={[0.47, 0.47, 0.03, 20]} />
      </mesh>
      <mesh ref={jet} material={water} position={[0, 1.6, 0]}>
        <cylinderGeometry args={[0.035, 0.06, 0.4, 8]} />
      </mesh>
      <group ref={drops}>
        {Array.from({ length: 8 }, (_, i) => (
          <mesh key={i} material={water}>
            <sphereGeometry args={[0.035, 6, 4]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

// Bedeng bunga: kotak kayu + tanah + barisan bunga satu warna.
export function FlowerBeds() {
  const wood = toon('#b98252')
  const soil = toon('#7a5236')
  const stem = toon('#4f9a4a')
  const flowers = useMemo(() => {
    const out: { p: [number, number, number]; c: string }[] = []
    for (const [x, z, w, l, c] of BEDS) {
      const cols = Math.floor(w / 0.3)
      const rows = Math.max(2, Math.floor(l / 0.32))
      for (let i = 0; i < cols; i++)
        for (let j = 0; j < rows; j++) {
          const px = x - w / 2 + 0.15 + i * ((w - 0.3) / Math.max(cols - 1, 1))
          const pz = z - l / 2 + 0.2 + j * ((l - 0.4) / Math.max(rows - 1, 1))
          out.push({ p: [px, 0.42 + ((i + j) % 3) * 0.04, pz], c: (i + j * 2) % 5 === 0 ? '#fff6fb' : c })
        }
    }
    return out
  }, [])
  return (
    <group>
      {BEDS.map(([x, z, w, l], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh material={wood} position={[0, 0.15, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, 0.3, l]} />
          </mesh>
          <mesh material={soil} position={[0, 0.305, 0]}>
            <boxGeometry args={[w - 0.14, 0.02, l - 0.14]} />
          </mesh>
        </group>
      ))}
      <Instances material={stem} limit={flowers.length}>
        <cylinderGeometry args={[0.015, 0.015, 0.14, 4]} />
        {flowers.map((f, i) => (
          <Instance key={i} position={[f.p[0], f.p[1] - 0.07, f.p[2]]} />
        ))}
      </Instances>
      <Instances limit={flowers.length}>
        <dodecahedronGeometry args={[0.1, 0]} />
        <meshBasicMaterial />
        {flowers.map((f, i) => (
          <Instance key={i} position={f.p} scale={[1, 0.65, 1]} color={f.c} />
        ))}
      </Instances>
    </group>
  )
}

function Hedges() {
  const leaf = toon('#4f9a4a')
  const leafL = toon('#63b25c')
  return (
    <group>
      {HEDGES.map((h, i) => (
        <group key={i} position={[(h.x0 + h.x1) / 2, 0, (h.z0 + h.z1) / 2]}>
          <mesh material={leaf} position={[0, 0.4, 0]} castShadow>
            <boxGeometry args={[h.x1 - h.x0, 0.8, h.z1 - h.z0]} />
          </mesh>
          {/* gundukan daun di atas pagar semak supaya tidak kaku */}
          {(() => {
            const w = h.x1 - h.x0
            const d = h.z1 - h.z0
            const along = w > d
            const n = Math.max(1, Math.round((along ? w : d) / 0.42))
            return Array.from({ length: n }, (_, k) => {
              const t = (k + 0.5) / n - 0.5
              return (
                <mesh key={k} material={k % 2 ? leafL : leaf} position={[along ? t * w : 0, 0.8, along ? 0 : t * d]} scale={along ? [0.3, 0.2, d * 0.62] : [w * 0.62, 0.2, 0.3]}>
                  <primitive object={leafPuff(1)} attach="geometry" />
                </mesh>
              )
            })
          })()}
        </group>
      ))}
    </group>
  )
}

// Pohon sakura & bangku di taman.
const BLOSSOMS: [number, number, number][] = [
  [19.2, -0.9, 1],
  [34, -1.5, 1.1],
  [34.2, 3.4, 0.9],
  [22.6, 8.6, 0.95],
]
function Blossoms() {
  return <Forest trees={BLOSSOMS.map(([x, z, sc]) => [x, z, sc, 'blossom'] as TreeAt)} />
}

function Benches() {
  const wood = toon('#c99363')
  const iron = toon('#3f5a4a')
  return (
    <group>
      {[
        [FOUNTAIN.x - 2.9, FOUNTAIN.z, Math.PI / 2],
        [FOUNTAIN.x + 2.9, FOUNTAIN.z, -Math.PI / 2],
      ].map(([x, z, r], i) => (
        <group key={i} position={[x, 0, z]} rotation={[0, r, 0]}>
          <mesh material={wood} position={[0, 0.42, 0]} castShadow>
            <boxGeometry args={[1.3, 0.07, 0.42]} />
          </mesh>
          <mesh material={wood} position={[0, 0.72, -0.2]}>
            <boxGeometry args={[1.3, 0.3, 0.06]} />
          </mesh>
          {[-0.55, 0.55].map((lx) => (
            <mesh key={lx} material={iron} position={[lx, 0.2, 0]}>
              <boxGeometry args={[0.06, 0.4, 0.4]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

// Gapura mawar di jalan masuk taman.
function RoseArch() {
  const frame = toon('#fffaf2')
  const leaf = toon('#4f9a4a')
  const roses = useMemo(() => {
    const r = rng(9)
    return Array.from({ length: 22 }, (_, i) => {
      const a = (i / 21) * Math.PI
      return { p: [0, 1.6 + Math.sin(a) * 0.9, Math.cos(a) * 1.05] as [number, number, number], c: r() < 0.5 ? '#ff6f91' : r() < 0.5 ? '#ffb3c7' : '#ffffff' }
    })
  }, [])
  return (
    <group position={[19.6, 0, BRIDGE.z]}>
      {[-1.05, 1.05].map((z) => (
        <mesh key={z} material={frame} position={[0, 0.8, z]} castShadow>
          <boxGeometry args={[0.09, 1.6, 0.09]} />
        </mesh>
      ))}
      <mesh material={frame} position={[0, 1.6, 0]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[1.05, 0.045, 6, 20, Math.PI]} />
      </mesh>
      {roses.map((r, i) => (
        <group key={i} position={r.p}>
          <mesh material={leaf} position={[0.05, -0.05, 0]}>
            <icosahedronGeometry args={[0.1, 0]} />
          </mesh>
          <mesh material={toon(r.c)}>
            <dodecahedronGeometry args={[0.09, 0]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

// Rumput & bunga liar di pulau taman.
function Scatter() {
  const { flowers, tufts } = useMemo(() => {
    const r = rng(77)
    const flowers: { p: [number, number, number]; c: string }[] = []
    const tufts: [number, number, number][] = []
    const shopBox = (x: number, z: number) => Math.abs(x - SHOP.x) < SHOP.w / 2 + 0.6 && Math.abs(z - SHOP.z) < SHOP.d / 2 + 1.4
    const bed = (x: number, z: number) => BEDS.some(([bx, bz, w, l]) => Math.abs(x - bx) < w / 2 + 0.2 && Math.abs(z - bz) < l / 2 + 0.2)
    const free = (x: number, z: number) => !onGPath(x, z) && !shopBox(x, z) && !bed(x, z)
    const colors = ['#ff8fab', '#ffd166', '#fff6fb', '#c3a6ff', '#ffb36b']
    while (flowers.length < 140) {
      const x = GARDEN.x0 + 0.6 + r() * (GARDEN.x1 - GARDEN.x0 - 1.2)
      const z = GARDEN.z0 + 0.6 + r() * (GARDEN.z1 - GARDEN.z0 - 1.2)
      if (!free(x, z)) continue
      const c = colors[Math.floor(r() * colors.length)]
      for (let k = 0; k < 5; k++) {
        const fx = x + (r() - 0.5) * 0.8
        const fz = z + (r() - 0.5) * 0.8
        if (free(fx, fz)) flowers.push({ p: [fx, 0.14 + r() * 0.08, fz], c })
      }
    }
    while (tufts.length < 120) {
      const x = GARDEN.x0 + 0.4 + r() * (GARDEN.x1 - GARDEN.x0 - 0.8)
      const z = GARDEN.z0 + 0.4 + r() * (GARDEN.z1 - GARDEN.z0 - 0.8)
      if (free(x, z)) tufts.push([x, 0.09, z])
    }
    return { flowers, tufts }
  }, [])
  return (
    <group>
      <Instances limit={flowers.length}>
        <dodecahedronGeometry args={[0.085, 0]} />
        <meshBasicMaterial />
        {flowers.map((f, i) => (
          <Instance key={i} position={f.p} scale={[1, 0.6, 1]} color={f.c} />
        ))}
      </Instances>
      <Instances material={tuftMaterial()} geometry={tuftGeometry()} limit={tufts.length}>
        {tufts.map((p, i) => (
          <Instance key={i} position={[p[0], 0, p[2]]} rotation={[0, i * 2.4, 0]} scale={0.8 + (i % 5) * 0.12} />
        ))}
      </Instances>
    </group>
  )
}


const MEADOW: GrassArea[] = [{ spec: GARDEN_ISLAND, count: 700, seed: 9 }]
export default function Garden() {
  return (
    <group>
      <GardenGround />
      <Meadow areas={MEADOW} />
      <Bridge />
      <RoseArch />
      <FlowerShop />
      <Melati />
      <Cotton />
      <CottonToys />
      <Fountain />
      <Benches />
      <Hedges />
      <Blossoms />
      <Scatter />
    </group>
  )
}
