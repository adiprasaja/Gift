import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { snd } from '../audio'
import { shake } from './fx'
import { useFinale } from '../theater'
import { canvasTexture, toon } from './toon'

// Pemandangan malam di balik layar bioskop: muncul saat finale, layar tergulung naik,
// lalu kembang api dan lampion mengisi langit.

const OPEN = (s: string) => s !== 'off' && s !== 'dim'

function skyCanvas() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const x = c.getContext('2d')!
  const g = x.createLinearGradient(0, 0, 0, 256)
  g.addColorStop(0, '#0d0b2a')
  g.addColorStop(0.55, '#2b1d58')
  g.addColorStop(0.82, '#7a3f7a')
  g.addColorStop(1, '#e88aa0')
  x.fillStyle = g
  x.fillRect(0, 0, 512, 256)
  let s = 11
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 260; i++) {
    const y = r() * 200
    x.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.7 * (1 - y / 220)})`
    const z = r() < 0.08 ? 2 : 1
    x.fillRect(r() * 512, y, z, z)
  }
  return c
}

function hillsCanvas() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 128
  const x = c.getContext('2d')!
  const layer = (col: string, base: number, amp: number, f: number, ph: number) => {
    x.fillStyle = col
    x.beginPath()
    x.moveTo(0, 128)
    for (let i = 0; i <= 512; i += 8) x.lineTo(i, base - Math.sin(i * f + ph) * amp - Math.sin(i * f * 2.7 + ph) * amp * 0.35)
    x.lineTo(512, 128)
    x.fill()
  }
  layer('#3a2459', 60, 22, 0.012, 1)
  layer('#24163f', 82, 16, 0.019, 3)
  // jendela-jendela rumah desa yang menyala
  for (let i = 0; i < 26; i++) {
    x.fillStyle = i % 3 ? '#ffd27a' : '#ffb3c7'
    x.fillRect(20 + ((i * 97) % 470), 92 + ((i * 37) % 26), 3, 3)
  }
  return c
}

function dotTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.25, 'rgba(255,255,255,0.85)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 64, 64)
  return canvasTexture(c)
}

const COLORS = ['#ff5b7f', '#ffd166', '#8ecae6', '#cdb4db', '#b8f2c9', '#ff9db5', '#ffffff']
const PER = 90
const MAX = 9

interface Burst {
  t: number
  x: number
  y: number
  z: number
  life: number
  col: THREE.Color
  heart: boolean
  vel: Float32Array
}

// Kembang api: satu Points besar, tiap ledakan 90 partikel. Ledakan terakhir berbentuk hati.
function Fireworks({ flash }: { flash: React.RefObject<THREE.PointLight | null> }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PER * MAX * 3), 3))
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(PER * MAX * 3), 3))
    return g
  }, [])
  const tex = useMemo(dotTexture, [])
  const st = useRef({ bursts: [] as (Burst | null)[], cleared: false, next: 0, heartDone: false, rockets: [] as { x: number; y: number; z: number; ty: number; t: number }[] })
  const trail = useRef<THREE.Points>(null)
  const trailGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6 * 3), 3))
    return g
  }, [])

  const spawn = (heart: boolean, x?: number, y?: number) => {
    const s = st.current
    let slot = s.bursts.findIndex((b) => !b)
    if (slot < 0) slot = s.bursts.length < MAX ? s.bursts.length : Math.floor(Math.random() * MAX)
    const vel = new Float32Array(PER * 3)
    for (let i = 0; i < PER; i++) {
      let vx: number, vy: number, vz: number
      if (heart) {
        const a = (i / PER) * Math.PI * 2
        vx = (16 * Math.pow(Math.sin(a), 3)) / 16
        vy = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16
        vz = (Math.random() - 0.5) * 0.08
        const k = 3.2
        vx *= k
        vy *= k
      } else {
        const u = Math.random() * 2 - 1
        const a = Math.random() * Math.PI * 2
        const r = Math.sqrt(1 - u * u)
        const sp = 2.4 + Math.random() * 0.7
        vx = r * Math.cos(a) * sp
        vy = u * sp
        vz = r * Math.sin(a) * sp * 0.6
      }
      vel[i * 3] = vx
      vel[i * 3 + 1] = vy
      vel[i * 3 + 2] = vz
    }
    s.bursts[slot] = {
      t: 0,
      x: x ?? (Math.random() - 0.5) * 12,
      y: y ?? 5 + Math.random() * 3.5,
      z: -14 - Math.random() * 6,
      life: heart ? 3.6 : 2.2,
      col: new THREE.Color(heart ? '#ff5b7f' : COLORS[Math.floor(Math.random() * COLORS.length)]),
      heart,
      vel,
    }
    snd.boom(heart ? 1.4 : 0.7 + Math.random() * 0.5)
    // dentuman: kamera bergetar (hati besar lebih kuat)
    shake(heart ? 0.022 : 0.006 + Math.random() * 0.004)
    if (flash.current) {
      flash.current.color.copy(s.bursts[slot]!.col)
      flash.current.intensity = heart ? 30 : 16
    }
  }

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const step = useFinale.getState().step
    const s = st.current
    const live = step === 'show' || step === 'talk' || step === 'outro'
    if (live) {
      s.next -= dt
      if (s.next <= 0) {
        // roket naik dulu, baru meledak
        s.rockets.push({ x: (Math.random() - 0.5) * 12, y: -1, z: -14 - Math.random() * 5, ty: 5 + Math.random() * 3.5, t: 0 })
        if (Math.random() < 0.6) snd.launch()
        s.next = step === 'show' ? 0.55 + Math.random() * 0.7 : 1.4 + Math.random() * 1.2
        if (step === 'show' && Math.random() < 0.3) s.next = 0.15
      }
      if (step === 'outro' && !s.heartDone) {
        s.heartDone = true
        spawn(true, 0, 5.0)
      }
    } else if (step === 'off') {
      s.heartDone = false
      s.bursts.length = 0
      s.rockets.length = 0
    }
    // roket
    const tp = trailGeo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < 6; i++) tp.setXYZ(i, 0, -100, 0)
    s.rockets = s.rockets.filter((r, i) => {
      r.t += dt
      r.y += dt * 9
      if (i < 6) tp.setXYZ(i, r.x, r.y, r.z)
      if (r.y >= r.ty) {
        spawn(false, r.x, r.ty)
        return false
      }
      return true
    })
    tp.needsUpdate = true
    if (trail.current) trail.current.visible = s.rockets.length > 0
    if (flash.current) flash.current.intensity *= Math.exp(-4 * dt)
    // partikel (lewati kalau tidak ada ledakan, cukup sekali dikosongkan)
    const any = s.bursts.some(Boolean)
    if (!any && s.cleared) return
    s.cleared = !any
    const pos = geo.attributes.position as THREE.BufferAttribute
    const col = geo.attributes.color as THREE.BufferAttribute
    for (let b = 0; b < MAX; b++) {
      const bu = s.bursts[b]
      for (let i = 0; i < PER; i++) {
        const j = b * PER + i
        if (!bu) {
          pos.setXYZ(j, 0, -100, 0)
          continue
        }
        const t = bu.t
        // melambat (drag) + jatuh pelan
        const drag = (1 - Math.exp(-2.2 * t)) / 2.2
        const fall = bu.heart ? 0.15 * t * t : 0.55 * t * t
        pos.setXYZ(j, bu.x + bu.vel[i * 3] * drag, bu.y + bu.vel[i * 3 + 1] * drag - fall, bu.z + bu.vel[i * 3 + 2] * drag)
        const k = Math.max(0, 1 - t / bu.life)
        const tw = i % 3 === 0 ? 0.6 + Math.sin(t * 30 + i) * 0.4 : 1
        col.setXYZ(j, bu.col.r * k * tw, bu.col.g * k * tw, bu.col.b * k * tw)
      }
      if (bu) {
        bu.t += dt
        if (bu.t > bu.life) s.bursts[b] = null
      }
    }
    pos.needsUpdate = true
    col.needsUpdate = true
  })
  return (
    <>
      <points geometry={geo} frustumCulled={false}>
        <pointsMaterial map={tex} size={0.42} vertexColors transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </points>
      <points ref={trail} geometry={trailGeo} frustumCulled={false}>
        <pointsMaterial map={tex} size={0.35} color="#ffe6b0" transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </points>
    </>
  )
}

// Lampion kertas yang naik pelan dari desa.
function Lanterns() {
  const N = 34
  const ref = useRef<THREE.InstancedMesh>(null)
  const glow = useRef<THREE.InstancedMesh>(null)
  const seeds = useMemo(() => Array.from({ length: N }, (_, i) => ({ x: (Math.random() - 0.5) * 22, z: -7 - Math.random() * 14, sp: 0.35 + Math.random() * 0.35, ph: Math.random() * 10, y0: -2 - (i / N) * 9 })), [])
  const m = useMemo(() => new THREE.Matrix4(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const sc = useMemo(() => new THREE.Vector3(), [])
  const p = useMemo(() => new THREE.Vector3(), [])
  const t0 = useRef(0)
  useFrame(({ clock }) => {
    const f = useFinale.getState()
    if (!OPEN(f.step)) {
      t0.current = clock.elapsedTime
      return
    }
    const t = clock.elapsedTime - t0.current
    seeds.forEach((s, i) => {
      const y = s.y0 + t * s.sp
      p.set(s.x + Math.sin(t * 0.6 + s.ph) * 0.3, ((y + 2) % 14) - 2, s.z)
      q.setFromEuler(new THREE.Euler(0, t * 0.3 + s.ph, Math.sin(t + s.ph) * 0.08))
      sc.setScalar(1)
      m.compose(p, q, sc)
      ref.current?.setMatrixAt(i, m)
      sc.setScalar(1 + Math.sin(t * 3 + s.ph) * 0.08)
      m.compose(p, q, sc)
      glow.current?.setMatrixAt(i, m)
    })
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true
    if (glow.current) glow.current.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <instancedMesh ref={ref} args={[undefined, undefined, N]} frustumCulled={false}>
        <cylinderGeometry args={[0.16, 0.12, 0.34, 8]} />
        <meshBasicMaterial color="#ffb45c" toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={glow} args={[undefined, undefined, N]} frustumCulled={false}>
        <sphereGeometry args={[0.36, 8, 6]} />
        <meshBasicMaterial color="#ff9a3c" transparent opacity={0.22} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </instancedMesh>
    </>
  )
}

export function NightView() {
  const group = useRef<THREE.Group>(null)
  const flash = useRef<THREE.PointLight>(null)
  const sky = useMemo(() => canvasTexture(skyCanvas()), [])
  const hills = useMemo(() => {
    const t = canvasTexture(hillsCanvas())
    return t
  }, [])
  useFrame(() => {
    if (group.current) group.current.visible = OPEN(useFinale.getState().step)
  })
  const rail = toon('#8a5a3b')
  return (
    <>
    <group ref={group} visible={false}>
      <mesh position={[0, 6, -32]}>
        <planeGeometry args={[80, 34]} />
        <meshBasicMaterial map={sky} toneMapped={false} fog={false} />
      </mesh>
      {/* bulan */}
      <mesh position={[9, 11, -30]}>
        <circleGeometry args={[1.4, 32]} />
        <meshBasicMaterial color="#fff6dc" toneMapped={false} />
      </mesh>
      <mesh position={[9, 11, -30.1]}>
        <circleGeometry args={[2.6, 32]} />
        <meshBasicMaterial color="#fff0c8" transparent opacity={0.18} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, -1.4, -24]}>
        <planeGeometry args={[70, 14]} />
        <meshBasicMaterial map={hills} transparent toneMapped={false} />
      </mesh>
      {/* balkon kayu di balik layar */}
      <mesh material={toon('#a8744f')} position={[0, -0.05, -5.2]}>
        <boxGeometry args={[5.4, 0.12, 2.8]} />
      </mesh>
      {Array.from({ length: 12 }, (_, i) => (
        <mesh key={i} material={rail} position={[-2.6 + i * 0.473, 0.45, -6.5]}>
          <boxGeometry args={[0.06, 0.9, 0.06]} />
        </mesh>
      ))}
      <mesh material={rail} position={[0, 0.92, -6.5]}>
        <boxGeometry args={[5.4, 0.08, 0.1]} />
      </mesh>
      <Lanterns />
      <Fireworks flash={flash} />
      </group>
      {/* lampu selalu ada (intensitas 0 saat mati) supaya shader tidak dikompilasi ulang di tengah adegan */}
      {/* kilatan warna kembang api menerangi ruangan & wajah kalian */}
      <pointLight ref={flash} position={[0, 4, -5]} intensity={0} distance={14} decay={1.4} />
    </>
  )
}
