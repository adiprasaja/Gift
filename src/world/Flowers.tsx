import * as THREE from 'three'
import type { BouquetDesign } from '../store'
import { FLOWERS, type FlowerId } from '../content'
import { toon, toonClean } from './toon'
import { StaticBatch } from './StaticBatch'
import { bowGeometry, leafGeometry, roseGeometry, roseMaterial } from './roses'

// Bunga dari bentuk dasar. Ukuran kepala ~0.1 supaya pas dipegang chibi.
export function FlowerHead({ id, s = 1 }: { id: FlowerId; s?: number }) {
  const f = FLOWERS.find((x) => x.id === id)!
  const petal = toon(f.color)
  const mid = toon(f.center)
  switch (id) {
    case 'mawar':
      return (
        <group scale={s}>
          <mesh material={roseMaterial(f.color)} geometry={roseGeometry()} />
        </group>
      )
    case 'tulip':
      return (
        <group scale={s}>
          <mesh material={petal} position={[0, 0.02, 0]}>
            <cylinderGeometry args={[0.06, 0.035, 0.11, 6]} />
          </mesh>
          {[0, 1, 2].map((i) => (
            <mesh key={i} material={petal} position={[Math.cos((i * Math.PI * 2) / 3) * 0.035, 0.07, Math.sin((i * Math.PI * 2) / 3) * 0.035]}>
              <coneGeometry args={[0.03, 0.06, 4]} />
            </mesh>
          ))}
        </group>
      )
    case 'matahari':
      return (
        <group scale={s} rotation={[-0.9, 0, 0]}>
          <mesh material={petal}>
            <cylinderGeometry args={[0.1, 0.1, 0.02, 12]} />
          </mesh>
          <mesh material={mid} position={[0, 0.013, 0]}>
            <cylinderGeometry args={[0.05, 0.05, 0.02, 12]} />
          </mesh>
        </group>
      )
    case 'melati':
      return (
        <group scale={s}>
          {[0, 1, 2, 3, 4].map((i) => (
            <mesh key={i} material={petal} position={[Math.cos((i * Math.PI * 2) / 5) * 0.04, 0, Math.sin((i * Math.PI * 2) / 5) * 0.04]}>
              <sphereGeometry args={[0.032, 8, 6]} />
            </mesh>
          ))}
          <mesh material={mid} position={[0, 0.012, 0]}>
            <sphereGeometry args={[0.022, 8, 6]} />
          </mesh>
        </group>
      )
    case 'lavender':
      return (
        <group scale={s}>
          {[0, 1, 2, 3].map((i) => (
            <mesh key={i} material={i % 2 ? mid : petal} position={[0, -0.04 + i * 0.04, 0]}>
              <sphereGeometry args={[0.032 - i * 0.004, 8, 6]} />
            </mesh>
          ))}
        </group>
      )
  }
}

// Buket kecil: tiga tangkai dibungkus kertas.
// posisi 7 tangkai buket rangkaian (mengikuti slot di toko bunga)
const FAN: [number, number, number][] = [
  [0, 0.33, 0],
  [-0.06, 0.3, 0.02],
  [0.06, 0.3, 0.02],
  [-0.1, 0.25, -0.01],
  [0.1, 0.25, -0.01],
  [-0.035, 0.26, 0.05],
  [0.035, 0.26, 0.05],
]

// Buket mawar konsep #3: lima mawar mekar membentuk kubah menghadap depan (satu di puncak, dua di sisi, dua di muka)
const DOME: [number, number, number][] = [
  [0, 0.325, -0.015],
  [-0.1, 0.275, 0.005],
  [0.1, 0.28, 0.005],
  [-0.052, 0.222, 0.072],
  [0.056, 0.226, 0.072],
]
// kerah daun di bawah bunga: [putaran, tundukan, skala]
const LEAVES: [number, number, number][] = [
  [-1.75, 0.15, 1.05],
  [-1.1, 0.45, 1.1],
  [-0.55, 0.7, 1],
  [0.02, 0.8, 0.95],
  [0.6, 0.7, 1],
  [1.15, 0.45, 1.1],
  [1.8, 0.15, 1.05],
  [2.7, 0.2, 0.9],
  [-2.6, 0.2, 0.9],
]
// mawar menoleh keluar dari pusat buket, condong ke kamera
const facing = (x: number, z: number) => new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x * 4.5, 0.8, 0.5 + z * 3).normalize()))

export function Bouquet({ id, scale = 1, design }: { id: FlowerId; scale?: number; design?: BouquetDesign | null }) {
  const stem = toon('#4f9a4a')
  const leafA = toonClean('#4fa04a')
  const leafB = toonClean('#3c8440')
  const wrap = toonClean(design?.paper ?? '#fff3f1', { side: THREE.DoubleSide })
  const ribbon = toonClean(design?.ribbon ?? '#f0605f')
  const heads: { p: [number, number, number]; k: string }[] = design
    ? FAN.map((p, i) => ({ p, k: design.stems[i] ?? id }))
    : id === 'mawar'
      ? DOME.map((p) => ({ p, k: id }))
      : [
          { p: [0, 0.3, 0], k: id },
          { p: [-0.06, 0.25, 0.03], k: id },
          { p: [0.06, 0.26, -0.02], k: id },
        ]
  return (
    <group scale={scale}>
      <StaticBatch rev={JSON.stringify([id, design])}>
      {heads.map(({ p: [x, y, z], k }, i) => (
        <group key={i}>
          <mesh material={stem} position={[x / 2, y / 2, z / 2]} rotation={[z * 3, 0, -x * 3]}>
            <cylinderGeometry args={[0.008, 0.008, y, 4]} />
          </mesh>
          <group position={[x, y, z]} rotation={k === 'mawar' ? facing(x, z) : undefined} scale={design ? 0.8 : 1}>
            {k === 'baby' ? (
              [0, 1, 2, 3].map((j) => (
                <mesh key={j} material={toon('#ffffff')} position={[Math.sin(j * 1.7) * 0.025, Math.cos(j * 2.3) * 0.02, Math.cos(j) * 0.02]}>
                  <sphereGeometry args={[0.014, 6, 5]} />
                </mesh>
              ))
            ) : k === 'daun' ? (
              <mesh material={toon('#6fbf62')} rotation={[0, 0, 0.4]} scale={[0.6, 1.4, 0.3]}>
                <sphereGeometry args={[0.035, 8, 6]} />
              </mesh>
            ) : (
              <FlowerHead id={k as FlowerId} />
            )}
          </group>
        </group>
      ))}
      {LEAVES.map(([a, dip, s], i) => (
        <mesh key={i} material={i % 2 ? leafA : leafB} geometry={leafGeometry()} position={[Math.sin(a) * 0.045, 0.2, Math.cos(a) * 0.045]} rotation={new THREE.Euler(dip - 0.35, a, 0, 'YXZ')} scale={s} />
      ))}
      {/* kertas pembungkus: kerah lebar yang menyempit ke simpul pita, tangkai keluar di bawahnya */}
      <mesh material={wrap} position={[0, 0.135, 0]}>
        <cylinderGeometry args={[design ? 0.125 : 0.11, 0.034, 0.13, 10, 1, true]} />
      </mesh>
      {[-0.5, 0.35, 1.2].map((a, i) => (
        <mesh key={i} material={stem} position={[Math.sin(a) * 0.017, 0.025, Math.cos(a) * 0.012]} rotation={[0.1 * Math.cos(a), 0, -0.22 * Math.sin(a)]}>
          <cylinderGeometry args={[0.0095, 0.0095, 0.1, 6]} />
        </mesh>
      ))}
      <mesh material={ribbon} geometry={bowGeometry()} position={[0, 0.068, 0.036]} />
      </StaticBatch>
    </group>
  )
}
