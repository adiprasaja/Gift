import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { SECRETS } from '../content'
import { say, talking } from '../dialog'
import { snd } from '../audio'
import { showBanner } from '../banner'
import { earn } from '../stickers'
import { useGame } from '../store'
import { burst } from './fx'
import { nav, SECRET_AT } from './nav'
import { toon } from './toon'

// Amplop rahasia: hadiah untuk yang suka menjelajah sudut-sudut desa.
// Tidak ada tanda dari jauh — hanya kilau kecil yang terlihat kalau sudah cukup dekat.

export const secretFlag = (i: number) => `secret-${i}`

function found(i: number) {
  const g = useGame.getState()
  g.flag(secretFlag(i))
  const n = SECRETS.filter((_, k) => useGame.getState().flags.includes(secretFlag(k))).length
  snd.pickup()
  snd.sparkle()
  burst(SECRET_AT[i][0], 0.6, SECRET_AT[i][1])
  showBanner('Amplop Rahasia', `${n}/${SECRETS.length} · ${SECRETS[i].where}`, '✉', 'ditemukan!')
  setTimeout(() => {
    say([['secret', SECRETS[i].text]], () => {
      if (n >= SECRETS.length) earn('explorer')
    })
  }, 1200)
}

function Envelope({ i }: { i: number }) {
  const ref = useRef<THREE.Group>(null)
  const glow = useRef<THREE.Sprite>(null)
  const [x, z] = SECRET_AT[i]
  const paper = toon('#fbf1de')
  const flap = toon('#efdfc2')
  const seal = toon('#c2413f', { emissive: '#6e1f22' })
  useFrame(({ clock }) => {
    const g = ref.current
    if (!g) return
    const got = useGame.getState().flags.includes(secretFlag(i))
    const d = Math.hypot(nav.pos.x - x, nav.pos.z - z)
    // dari jauh amplopnya cuma beberapa piksel: tidak digambar, lalu membesar halus saat didekati (20 → 16 m)
    const k = got ? 0 : 1 - THREE.MathUtils.smoothstep(d, 16, 20)
    g.visible = k > 0
    if (!k) return
    g.scale.setScalar(k)
    const t = clock.elapsedTime
    g.position.y = 0.32 + Math.sin(t * 1.8 + i) * 0.05
    g.rotation.y = t * 0.6 + i
    // kilau baru tampak dari dekat
    if (glow.current) {
      const m = glow.current.material as THREE.SpriteMaterial
      m.opacity = THREE.MathUtils.clamp(1 - (d - 4) / 6, 0, 1) * (0.55 + Math.sin(t * 4) * 0.25)
      glow.current.visible = m.opacity > 0
    }
    const st = useGame.getState()
    if (d < 0.95 && st.phase === 'world' && !st.overlay && !talking()) found(i)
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
    <group ref={ref} position={[x, 0.32, z]}>
      <group rotation={[-0.25, 0, 0.1]}>
        <mesh material={paper}>
          <boxGeometry args={[0.36, 0.24, 0.02]} />
        </mesh>
        {/* tutup amplop segitiga */}
        <mesh material={flap} position={[0, 0.04, 0.012]} rotation={[0, 0, Math.PI]}>
          <circleGeometry args={[0.2, 3, Math.PI / 2]} />
        </mesh>
        <mesh material={seal} position={[0, -0.01, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.035, 0.035, 0.012, 14]} />
        </mesh>
      </group>
      <sprite ref={glow} scale={[1.1, 1.1, 1]}>
        <spriteMaterial map={tex} transparent depthWrite={false} opacity={0} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  )
}

export default function Secrets() {
  return (
    <group>
      {SECRET_AT.map((_, i) => (
        <Envelope key={i} i={i} />
      ))}
    </group>
  )
}
