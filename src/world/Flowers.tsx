import type { BouquetDesign } from '../store'
import { FLOWERS, type FlowerId } from '../content'
import { toon } from './toon'

// Bunga dari bentuk dasar. Ukuran kepala ~0.1 supaya pas dipegang chibi.
export function FlowerHead({ id, s = 1 }: { id: FlowerId; s?: number }) {
  const f = FLOWERS.find((x) => x.id === id)!
  const petal = toon(f.color)
  const mid = toon(f.center)
  switch (id) {
    case 'mawar':
      return (
        <group scale={s}>
          <mesh material={petal} scale={[1, 0.85, 1]}>
            <dodecahedronGeometry args={[0.075, 0]} />
          </mesh>
          <mesh material={mid} position={[0, 0.045, 0]} scale={[1, 0.6, 1]}>
            <dodecahedronGeometry args={[0.04, 0]} />
          </mesh>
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

export function Bouquet({ id, scale = 1, design }: { id: FlowerId; scale?: number; design?: BouquetDesign | null }) {
  const stem = toon('#4f9a4a')
  const wrap = toon(design?.paper ?? '#ffe0e6')
  const ribbon = toon(design?.ribbon ?? '#e0526f')
  const heads: { p: [number, number, number]; k: string }[] = design
    ? FAN.map((p, i) => ({ p, k: design.stems[i] ?? id }))
    : [
        { p: [0, 0.3, 0], k: id },
        { p: [-0.06, 0.25, 0.03], k: id },
        { p: [0.06, 0.26, -0.02], k: id },
      ]
  return (
    <group scale={scale}>
      {heads.map(({ p: [x, y, z], k }, i) => (
        <group key={i}>
          <mesh material={stem} position={[x / 2, y / 2, z / 2]} rotation={[z * 3, 0, -x * 3]}>
            <cylinderGeometry args={[0.008, 0.008, y, 4]} />
          </mesh>
          <group position={[x, y, z]} scale={design ? 0.8 : 1}>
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
      <mesh material={wrap} position={[0, 0.1, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[design ? 0.12 : 0.09, 0.2, 8, 1, true]} />
      </mesh>
      <mesh material={ribbon} position={[0, 0.06, 0]}>
        <torusGeometry args={[0.04, 0.012, 6, 12]} />
      </mesh>
    </group>
  )
}
