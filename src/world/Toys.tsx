import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { STORY } from '../content'
import { say, talking } from '../dialog'
import { snd } from '../audio'
import { showBanner } from '../banner'
import { useGame } from '../store'
import { burst } from './fx'
import { nav } from './nav'
import { TOYS, toyFlag, toysGot, type ToyId } from './layout'
import { toon } from './toon'
import { LIVE } from './batch'
import { StaticBatch } from './StaticBatch'

// "Bangunkan Cotton": tiga barang kesukaan Cotton tersebar di taman bunga.
// Muncul setelah Bu Melati bercerita (mochi = 'lost'), diambil cukup dengan berjalan mendekat.

function pickUp(i: number) {
  const t = TOYS[i]
  const g = useGame.getState()
  g.flag(toyFlag(t.id))
  const n = toysGot(useGame.getState().flags)
  snd.pickup()
  snd.sparkle()
  burst(t.at[0], 0.5, t.at[1])
  showBanner('Barang kesukaan Cotton', `${n}/${TOYS.length} · ${t.name}`, t.icon, 'ketemu!')
  if (n >= TOYS.length) setTimeout(() => say(STORY.toysAll), 1300)
}

export function ToyModel({ id }: { id: ToyId }) {
  if (id === 'yarn')
    return (
      <group>
        <mesh material={toon('#ff8fb1')}>
          <icosahedronGeometry args={[0.13, 2]} />
        </mesh>
        {[0, 1, 2].map((k) => (
          <mesh key={k} material={toon('#e0527a')} rotation={[k * 1.05, k * 0.7, 0.4]}>
            <torusGeometry args={[0.132, 0.008, 4, 24]} />
          </mesh>
        ))}
        {/* ujung benang yang terurai */}
        <mesh material={toon('#ff8fb1')} position={[0.12, -0.1, 0.05]} rotation={[0, 0, 1.2]}>
          <torusGeometry args={[0.08, 0.008, 4, 12, Math.PI]} />
        </mesh>
      </group>
    )
  if (id === 'fish')
    return (
      <group rotation={[0, 0, 0.15]}>
        <mesh material={toon('#ffa45c')} scale={[1, 0.62, 0.42]}>
          <sphereGeometry args={[0.13, 14, 10]} />
        </mesh>
        <mesh material={toon('#ff8a3d')} position={[-0.15, 0, 0]} rotation={[0, 0, Math.PI / 2]} scale={[1, 1, 0.4]}>
          <coneGeometry args={[0.08, 0.1, 10]} />
        </mesh>
        <mesh material={toon('#2b1c18')} position={[0.08, 0.025, 0.05]}>
          <sphereGeometry args={[0.014, 6, 5]} />
        </mesh>
      </group>
    )
  return (
    <group rotation={[0, 0, 0.6]}>
      <mesh material={toon('#f6f1ff')} scale={[0.32, 1, 0.08]}>
        <sphereGeometry args={[0.16, 12, 10]} />
      </mesh>
      <mesh material={toon('#9ec9ff')} position={[0, 0.07, 0]} scale={[0.22, 0.45, 0.07]}>
        <sphereGeometry args={[0.16, 10, 8]} />
      </mesh>
      <mesh material={toon('#c9b8a6')} position={[0, -0.04, 0]}>
        <cylinderGeometry args={[0.006, 0.006, 0.34, 4]} />
      </mesh>
    </group>
  )
}

function Toy({ i }: { i: number }) {
  const ref = useRef<THREE.Group>(null)
  const glow = useRef<THREE.Sprite>(null)
  const t = TOYS[i]
  const [x, z] = t.at
  useFrame(({ clock }) => {
    const g = ref.current
    if (!g) return
    const st = useGame.getState()
    const show = st.mochi === 'lost' && !st.flags.includes(toyFlag(t.id))
    g.visible = show
    if (!show) return
    const time = clock.elapsedTime
    g.position.y = 0.3 + Math.sin(time * 2 + i) * 0.05
    g.rotation.y = time * 0.9 + i
    const d = Math.hypot(nav.pos.x - x, nav.pos.z - z)
    if (glow.current) (glow.current.material as THREE.SpriteMaterial).opacity = 0.55 + Math.sin(time * 4 + i) * 0.25
    if (d < 1.0 && st.phase === 'world' && !st.overlay && !talking()) pickUp(i)
  })
  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const x2 = c.getContext('2d')!
    const gr = x2.createRadialGradient(32, 32, 0, 32, 32, 32)
    gr.addColorStop(0, 'rgba(255,250,220,1)')
    gr.addColorStop(0.3, 'rgba(255,236,170,.5)')
    gr.addColorStop(1, 'rgba(255,236,170,0)')
    x2.fillStyle = gr
    x2.fillRect(0, 0, 64, 64)
    return new THREE.CanvasTexture(c)
  }, [])
  return (
    <group ref={ref} position={[x, 0.3, z]} visible={false} userData={LIVE}>
      <StaticBatch>
        <ToyModel id={t.id} />
      </StaticBatch>
      <sprite ref={glow} scale={[0.9, 0.9, 1]}>
        <spriteMaterial map={tex} transparent depthWrite={false} opacity={0.6} />
      </sprite>
    </group>
  )
}

export function CottonToys() {
  return (
    <>
      {TOYS.map((_, i) => (
        <Toy key={i} i={i} />
      ))}
    </>
  )
}
