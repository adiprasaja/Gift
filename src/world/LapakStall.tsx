import { useMemo } from 'react'
import { lapakOpen } from '../lapak'
import { menuOf, type MenuId } from '../shopData'
import { useGame } from '../store'
import { LAPAK_AT, PAPAN_AT } from './layout'
import { leafPuff } from './Props'
import { StaticBatch } from './StaticBatch'
import { toon } from './toon'

// Lapak Bunga + papan pesanan (Taman, sisi timur toko Bu Melati). Hanya setelah cerita tamat.
// Semua bagiannya diam → digabung StaticBatch per material (±6 call untuk lapak + papan, dilihat dari dekat).
// Isi rak (jumlah buket) mengubah `rev` sehingga batch digabung ulang hanya saat isi rak berubah, bukan per frame.

const STRIPE = ['#f6b3c4', '#fffaf2']

function Stall({ shelf }: { shelf: { f: MenuId }[] }) {
  const wood = toon('#c99363')
  const dark = toon('#8a5a3b')
  const W = 1.8
  return (
    <group position={[LAPAK_AT[0], 0, LAPAK_AT[1]]}>
      {/* meja */}
      <mesh material={wood} position={[0, 0.78, 0.05]} castShadow receiveShadow>
        <boxGeometry args={[W, 0.08, 0.7]} />
      </mesh>
      <mesh material={toon('#f3e3c9')} position={[0, 0.45, 0.33]} receiveShadow>
        <boxGeometry args={[W - 0.06, 0.62, 0.04]} />
      </mesh>
      {/* tiang & atap kain bergaris */}
      {[-1, 1].map((s) =>
        [-0.3, 0.32].map((z) => (
          <mesh key={`${s}${z}`} material={dark} position={[(s * (W - 0.1)) / 2, 0.95, z]} castShadow>
            <boxGeometry args={[0.07, 1.9, 0.07]} />
          </mesh>
        )),
      )}
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} material={toon(STRIPE[i % 2])} position={[-W / 2 + (i + 0.5) * (W / 6), 1.95, 0.05]} rotation={[0.22, 0, 0]} castShadow>
          <boxGeometry args={[W / 6, 0.05, 0.95]} />
        </mesh>
      ))}
      {/* papan nama kecil */}
      <mesh material={toon('#fffaf2')} position={[0, 1.72, 0.52]} rotation={[0.1, 0, 0]}>
        <boxGeometry args={[0.8, 0.22, 0.03]} />
      </mesh>
      {/* ember bunga di meja: isi mengikuti rak lapak (maks 6) */}
      {shelf.slice(0, 6).map((b, i) => (
        <group key={i} position={[-0.7 + i * 0.28, 0.82, 0.08]}>
          <mesh material={toon('#a7c4e0')} position={[0, 0.08, 0]}>
            <cylinderGeometry args={[0.09, 0.07, 0.16, 7]} />
          </mesh>
          <mesh material={toon(menuOf(b.f).colors[0])} position={[0, 0.24, 0]} scale={[1, 0.75, 1]}>
            <primitive object={leafPuff(0.12)} attach="geometry" />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function Board() {
  const wood = toon('#b98252')
  return (
    <group position={[PAPAN_AT[0], 0, PAPAN_AT[1]]}>
      {[-0.42, 0.42].map((x) => (
        <mesh key={x} material={toon('#8a5a3b')} position={[x, 0.7, 0]} castShadow>
          <boxGeometry args={[0.08, 1.4, 0.08]} />
        </mesh>
      ))}
      <mesh material={wood} position={[0, 1.12, 0.02]} castShadow receiveShadow>
        <boxGeometry args={[1.0, 0.7, 0.05]} />
      </mesh>
      {[
        [-0.25, 1.2, '#fffaf2'],
        [0.05, 1.05, '#fff1c9'],
        [0.28, 1.22, '#ffd8e6'],
      ].map(([x, y, c], i) => (
        <mesh key={i} material={toon(c as string)} position={[x as number, y as number, 0.055]} rotation={[0, 0, (i - 1) * 0.12]}>
          <boxGeometry args={[0.2, 0.26, 0.01]} />
        </mesh>
      ))}
    </group>
  )
}

export function LapakStall() {
  const open = useGame((s) => lapakOpen(s))
  const shelf = useGame((s) => s.lapak.shelf)
  const key = useMemo(() => shelf.map((b) => b.f).join(','), [shelf])
  if (!open) return null
  return (
    <StaticBatch cell={0} rev={key}>
      <Stall shelf={shelf} />
      <Board />
    </StaticBatch>
  )
}
