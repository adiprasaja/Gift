import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useGame } from '../store'
import { dailyHeart } from '../daily'
import { collectDailyHeart, collectHeart } from './actions'
import { bursts } from './fx'
import { HEARTS } from './layout'
import { nav } from './nav'
import { toon } from './toon'
import { snd } from '../audio'

// Bentuk hati pipih untuk hati kecil dan efek elusan.
let heartGeo: THREE.ExtrudeGeometry | null = null
export function heartGeometry() {
  if (heartGeo) return heartGeo
  const s = new THREE.Shape()
  s.moveTo(0, -0.5)
  s.bezierCurveTo(-0.15, -0.3, -0.55, -0.1, -0.5, 0.2)
  s.bezierCurveTo(-0.45, 0.5, -0.05, 0.5, 0, 0.25)
  s.bezierCurveTo(0.05, 0.5, 0.45, 0.5, 0.5, 0.2)
  s.bezierCurveTo(0.55, -0.1, 0.15, -0.3, 0, -0.5)
  heartGeo = new THREE.ExtrudeGeometry(s, { depth: 0.18, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 10 })
  heartGeo.center()
  return heartGeo
}

function HeartPickup({ i, onGet = collectHeart }: { i: number; onGet?: (i: number) => void }) {
  const ref = useRef<THREE.Group>(null)
  const [x, z] = HEARTS[i]
  const mat = toon('#ff6f91', { emissive: '#e0406a' })
  const near = useRef({ in: false, k: 0 })
  useFrame(({ clock }, dt) => {
    const g = ref.current
    if (!g) return
    const t = clock.elapsedTime
    const d = Math.hypot(nav.pos.x - x, nav.pos.z - z)
    // makin dekat makin besar & berdenyut; denting kecil saat pertama masuk radius
    const n = near.current
    const inside = nav.scene === 'village' && d < (n.in ? 6 : 5) // histeresis: tidak berdenting berulang di tepi radius
    if (inside && !n.in) snd.near()
    n.in = inside
    n.k += ((inside ? 1 : 0) - n.k) * Math.min(1, dt * 3)
    g.position.y = 0.75 + Math.sin(t * 2.2 + i) * 0.1 + n.k * 0.15
    g.rotation.y = t * (1.8 + n.k * 2) + i
    g.scale.setScalar(0.42 * (1 + n.k * (0.35 + 0.12 * Math.sin(t * 8))))
    if (d < 0.75) onGet(i)
  })
  return (
    <group position={[x, 0, z]}>
      <group ref={ref}>
        <mesh geometry={heartGeometry()} material={mat} />
      </group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <circleGeometry args={[0.28, 16]} />
        <meshBasicMaterial color="#ff8fab" transparent opacity={0.3} depthWrite={false} />
      </mesh>
    </group>
  )
}

export function Pickups() {
  const got = useGame((s) => s.hearts)
  const extra = useGame(dailyHeart)
  return (
    <group>
      {HEARTS.map((_, i) => (got.includes(i) ? null : <HeartPickup key={i} i={i} />))}
      {extra !== null && <HeartPickup key="harian" i={extra} onGet={collectDailyHeart} />}
    </group>
  )
}

// Hati-hati kecil yang melayang naik (elus kucing, temukan sesuatu).
export function Bursts() {
  const N = 18
  const meshes = useRef<(THREE.Mesh | null)[]>([])
  const parts = useMemo(() => Array.from({ length: N }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0 })), [])
  const mats = useMemo(() => Array.from({ length: N }, (_, i) => new THREE.MeshBasicMaterial({ color: ['#ff6f91', '#ffb3c7', '#ffd166'][i % 3], transparent: true, depthWrite: false })), [])
  const next = useRef(0)
  useFrame(({ camera }, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    while (bursts.length) {
      const b = bursts.shift()!
      for (let k = 0; k < 6; k++) {
        const p = parts[next.current]
        next.current = (next.current + 1) % N
        p.life = 1
        p.x = b.x
        p.y = b.y
        p.z = b.z
        const a = Math.random() * Math.PI * 2
        p.vx = Math.cos(a) * 0.5
        p.vz = Math.sin(a) * 0.5
      }
    }
    parts.forEach((p, i) => {
      const m = meshes.current[i]
      if (!m) return
      if (p.life <= 0) {
        m.visible = false
        return
      }
      p.life -= dt * 0.9
      p.x += p.vx * dt
      p.z += p.vz * dt
      p.y += dt * 0.9
      m.visible = true
      m.position.set(p.x, p.y, p.z)
      m.quaternion.copy(camera.quaternion)
      m.scale.setScalar(0.18 * Math.min(1, (1 - p.life) * 5) + 0.02)
      mats[i].opacity = Math.min(1, p.life * 1.5)
    })
  })
  return (
    <group>
      {parts.map((_, i) => (
        <mesh key={i} ref={(m) => void (meshes.current[i] = m)} geometry={heartGeometry()} material={mats[i]} visible={false} />
      ))}
    </group>
  )
}
