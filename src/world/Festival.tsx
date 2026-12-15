import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { LOOKS } from '../content'
import { FEST_NEED, MAX_LANTERNS, useFest } from '../festival'
import { useGame, FEST0 } from '../store'
import { Chibi } from './Chibi'
import { daytime } from './daytime'
import { spotOf } from './layout'
import { nav } from './nav'
import { toon } from './toon'
import { LIVE } from './batch'
import { StaticBatch } from './StaticBatch'

// C6 — visual Festival Lentera di Pantai Selatan (Fase 4). Arah Galih: COZY.
//  - Lapak lentera HANYA ada setelah cerita tamat (`concluded`); untaian 8 lentera di tenda = lentera desa x/8.
//  - Malam festival (useFest.on): langit dipaksa malam selama festival, tikar & lampion di pasir, maksimal 4 warga
//    duduk santai, lentera yang dilepas naik pelan ke langit. Choco & Cotton sudah mengikuti pemain sendiri.
//  - TANPA kembang api, TANPA lagu ulang tahun (ending tetap satu-satunya malam "besar").

const STALL = spotOf('festival').at // [-3.4, 26.4]
const SX = STALL[0]
const SZ = STALL[1] - 0.2

const LIT = () => toon('#ffab73', { emissive: '#ff8a4a' })
const UNLIT = () => toon('#f3e3c9')

// Lapak: meja kayu, tiang, tenda garis merah-krem, papan, tumpukan lentera kertas, untaian lentera desa.
function Stall({ fill, allLit }: { fill: number; allLit: boolean }) {
  const wood = toon('#c99363')
  const dark = toon('#8a5a3b')
  const red = toon('#e0624f')
  const cream = toon('#fff3e0')
  const W = 1.6
  const lit = LIT()
  const unlit = UNLIT()
  return (
    <group position={[SX, 0, SZ]}>
      <StaticBatch>
        {/* meja */}
        <mesh material={wood} position={[0, 0.72, 0]} castShadow receiveShadow>
          <boxGeometry args={[W, 0.08, 0.62]} />
        </mesh>
        <mesh material={dark} position={[0, 0.38, 0.27]}>
          <boxGeometry args={[W - 0.06, 0.6, 0.05]} />
        </mesh>
        {[-1, 1].map((s) => (
          <group key={s}>
            <mesh material={dark} position={[s * (W / 2 - 0.05), 0.36, -0.26]}>
              <boxGeometry args={[0.07, 0.72, 0.07]} />
            </mesh>
            {/* tiang tenda */}
            <mesh material={dark} position={[s * (W / 2 + 0.02), 1.1, 0.3]} castShadow>
              <cylinderGeometry args={[0.035, 0.04, 2.2, 6]} />
            </mesh>
            <mesh material={dark} position={[s * (W / 2 + 0.02), 1.0, -0.32]}>
              <cylinderGeometry args={[0.035, 0.04, 2.0, 6]} />
            </mesh>
          </group>
        ))}
        {/* tenda garis */}
        {Array.from({ length: 6 }, (_, i) => (
          <mesh key={i} material={i % 2 ? cream : red} position={[-W / 2 - 0.04 + (i + 0.5) * ((W + 0.08) / 6), 2.08, 0]} rotation={[-0.22, 0, 0]} castShadow>
            <boxGeometry args={[(W + 0.08) / 6, 0.04, 0.9]} />
          </mesh>
        ))}
        {/* tumpukan lentera kertas di meja (belum dinyalakan) */}
        {[
          [-0.5, 0.86, 0.02],
          [-0.28, 0.86, -0.1],
          [0.45, 0.86, 0.05],
          [-0.39, 1.02, -0.04],
        ].map((p, i) => (
          <group key={i} position={p as [number, number, number]}>
            <mesh material={i % 2 ? cream : toon('#ffd8b0')} scale={[1, 1.2, 1]}>
              <sphereGeometry args={[0.1, 10, 8]} />
            </mesh>
            <mesh material={red} position={[0, 0.12, 0]}>
              <cylinderGeometry args={[0.05, 0.05, 0.025, 8]} />
            </mesh>
          </group>
        ))}
        {/* papan nama kecil */}
        <mesh material={cream} position={[0, 1.78, 0.42]} rotation={[-0.2, 0, 0]}>
          <boxGeometry args={[0.8, 0.22, 0.03]} />
        </mesh>
        <mesh material={red} position={[0, 1.78, 0.44]} rotation={[-0.2, 0, 0]}>
          <boxGeometry args={[0.5, 0.06, 0.01]} />
        </mesh>
      </StaticBatch>
      {/* untaian lentera desa x/8 di bibir tenda (berubah saat lentera menyala → tidak dibekukan) */}
      <group userData={LIVE}>
        {Array.from({ length: FEST_NEED }, (_, i) => {
          const x = -W / 2 + 0.05 + (i * (W - 0.1)) / (FEST_NEED - 1)
          const sag = Math.sin((i / (FEST_NEED - 1)) * Math.PI) * 0.1
          return (
            <mesh key={i} material={allLit || i < fill ? lit : unlit} position={[x, 1.88 - sag, 0.5]} scale={[1, 1.25, 1]}>
              <sphereGeometry args={[0.075, 10, 8]} />
            </mesh>
          )
        })}
      </group>
    </group>
  )
}

// Tikar, bantal duduk, lampion di pasir, dan warga yang duduk santai (maks 4).
const GUESTS: { look: keyof typeof LOOKS; who: string; at: [number, number]; ry: number }[] = [
  { look: 'melati', who: 'melati', at: [-6.9, 26.6], ry: Math.PI / 2 - 0.2 },
  { look: 'rimba', who: 'rimba', at: [-6.1, 27.3], ry: Math.PI / 2 - 0.6 },
  { look: 'roti', who: 'roti', at: [1.5, 26.7], ry: -Math.PI / 2 + 0.2 },
  { look: 'pos', who: 'pos', at: [2.3, 27.4], ry: -Math.PI / 2 + 0.6 },
]
const MATS: [number, number, number, string][] = [
  [-6.5, 27.0, 0.5, '#f2c6a0'],
  [1.9, 27.05, -0.5, '#b9d8f0'],
]
const FLOOR_LAMPS: [number, number][] = [
  [-7.7, 27.9],
  [-5.2, 25.9],
  [0.7, 25.8],
  [3.2, 28.1],
  [-4.6, 28.9],
  [-2.1, 28.9],
]
function Gathering() {
  const glow = LIT()
  return (
    <group>
      <StaticBatch>
        {MATS.map(([x, z, r, c], i) => (
          <group key={i} position={[x, 0.02, z]} rotation={[0, r, 0]}>
            <mesh material={toon(c)} receiveShadow>
              <boxGeometry args={[2.0, 0.03, 1.3]} />
            </mesh>
            {[-0.7, -0.35, 0, 0.35, 0.7].map((dx) => (
              <mesh key={dx} material={toon('#fff8ec')} position={[dx, 0.02, 0]}>
                <boxGeometry args={[0.06, 0.012, 1.3]} />
              </mesh>
            ))}
          </group>
        ))}
        {FLOOR_LAMPS.map(([x, z], i) => (
          <group key={i} position={[x, 0, z]}>
            <mesh material={toon('#8a5a3b')} position={[0, 0.03, 0]}>
              <cylinderGeometry args={[0.13, 0.15, 0.06, 8]} />
            </mesh>
            <mesh material={toon('#c0573f')} position={[0, 0.41, 0]}>
              <cylinderGeometry args={[0.07, 0.07, 0.03, 8]} />
            </mesh>
          </group>
        ))}
      </StaticBatch>
      {FLOOR_LAMPS.map(([x, z], i) => (
        <mesh key={i} material={glow} position={[x, 0.25, z]} scale={[1, 1.3, 1]}>
          <sphereGeometry args={[0.13, 10, 8]} />
        </mesh>
      ))}
      {GUESTS.map((g) => (
        <group key={g.who} position={[g.at[0], -0.14, g.at[1]]} rotation={[0, g.ry, 0]} userData={LIVE}>
          <Chibi look={LOOKS[g.look]} who={g.who} sit scale={0.98} attend={() => (Math.hypot(nav.pos.x - g.at[0], nav.pos.z - g.at[1]) < 3.5 ? [nav.pos.x, nav.pos.z] : null)} />
        </group>
      ))}
    </group>
  )
}

// Lentera yang dilepas: satu InstancedMesh (badan bercahaya) + satu InstancedMesh pendar lembut.
// Tiap lentera naik pelan dari depan lapak, bergoyang, lalu melayang di atas air menuju jembatan desa.
function SkyLanterns() {
  const body = useRef<THREE.InstancedMesh>(null)
  const halo = useRef<THREE.InstancedMesh>(null)
  const born = useRef<number[]>([])
  const clockNow = useRef(0)
  const count = useFest((f) => f.lanterns)
  const bodyMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffc27a', toneMapped: false }), [])
  const haloMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ff9a4a', transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), [])
  // catat waktu lepas tiap lentera baru
  useLayoutEffect(() => {
    while (born.current.length < count) born.current.push(clockNow.current)
    if (count === 0) born.current = []
  }, [count])
  const m = useMemo(() => new THREE.Matrix4(), [])
  const p = useMemo(() => new THREE.Vector3(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const s = useMemo(() => new THREE.Vector3(1, 1, 1), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    clockNow.current = t
    const b = body.current
    const h = halo.current
    if (!b || !h) return
    const n = born.current.length
    b.count = n
    h.count = n
    for (let i = 0; i < n; i++) {
      const age = t - born.current[i]
      const k = (i * 0.618) % 1
      // naik melambat lalu melayang rendah di atas air antara pantai & jembatan (3.5-6 m, 4-11 m di depan lapak):
      // tetap masuk bingkai kamera bawaan di belakang pemain (kamera menunduk; lebih tinggi = keluar layar)
      const y = 1.4 + (2.2 + k * 2.6) * (1 - Math.exp(-age * 0.12)) + Math.sin(age * 0.8 + i * 1.3) * 0.12
      const drift = Math.min(age * 0.2, 4 + k * 7)
      p.set(SX + (k - 0.5) * 3 + Math.sin(age * 0.6 + i) * 0.35, y, SZ - drift + Math.cos(age * 0.5 + i) * 0.3)
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, age * 0.3 + i)
      s.set(1, 1.25, 1)
      m.compose(p, q, s)
      b.setMatrixAt(i, m)
      s.setScalar(1 + Math.sin(t * 3 + i * 1.7) * 0.08)
      m.compose(p, q, s)
      h.setMatrixAt(i, m)
    }
    b.instanceMatrix.needsUpdate = true
    h.instanceMatrix.needsUpdate = true
  })
  return (
    <group userData={LIVE}>
      <instancedMesh ref={body} args={[undefined, bodyMat, MAX_LANTERNS]} frustumCulled={false}>
        <cylinderGeometry args={[0.16, 0.12, 0.3, 8]} />
      </instancedMesh>
      <instancedMesh ref={halo} args={[undefined, haloMat, MAX_LANTERNS]} frustumCulled={false} renderOrder={2}>
        <sphereGeometry args={[0.45, 10, 8]} />
      </instancedMesh>
    </group>
  )
}

/** paksa langit malam selama festival (dikembalikan saat festival selesai) */
function useFestivalNight(on: boolean) {
  useEffect(() => {
    if (!on || daytime.force !== null) return
    daytime.force = 2
    return () => {
      if (daytime.force === 2) daytime.force = null
    }
  }, [on])
}

export function Festival() {
  const open = useGame((g) => g.flags.includes('concluded'))
  const fill = useGame((g) => (g.fest ?? FEST0).fill)
  const on = useFest((f) => f.on)
  useFestivalNight(on)
  if (!open) return null
  return (
    <group name="festival" userData={LIVE}>
      <Stall fill={fill} allLit={on} />
      {on && <Gathering />}
      {on && <SkyLanterns />}
    </group>
  )
}
