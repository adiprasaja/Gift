import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Environment, Html, Lightformer, Sparkles, useTexture } from '@react-three/drei'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { EVIDENCE, type EvidenceId } from '../content'
import { useGame } from '../store'
import { mapCanvas, stampCanvas, ticketCanvas, woodCanvas } from '../art'
import { GiftBox, BOX_POS } from './GiftBox'
import { sfx } from '../sfx'

const POS: Record<EvidenceId, [number, number, number]> = {
  ticket: [-0.85, 0.01, -1.25],
  prambanan: [0.9, 0.01, -1.2],
  cake: [-0.85, 0.01, 0.25],
  route: [0.9, 0.01, 0.3],
}
const TILT: Record<EvidenceId, number> = { ticket: 0.12, prambanan: -0.1, cake: -0.06, route: 0.08 }

function canvasTex(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches

// Cahaya lembut di bawah bukti yang belum dipecahkan, supaya kelihatan bisa diketuk.
let glowTex: THREE.CanvasTexture | null = null
function glowTexture() {
  if (glowTex) return glowTex
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(128, 128, 20, 128, 128, 128)
  g.addColorStop(0, 'rgba(255,214,140,0.9)')
  g.addColorStop(0.45, 'rgba(255,190,90,0.35)')
  g.addColorStop(1, 'rgba(255,170,60,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 256, 256)
  glowTex = new THREE.CanvasTexture(c)
  return glowTex
}

const FOV = 40
const tanHalf = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
function fitDistance(w: number, h: number, aspect: number) {
  return Math.max(h / (2 * tanHalf), w / (2 * tanHalf * aspect))
}

function CameraRig() {
  const { camera, size } = useThree()
  const phase = useGame((s) => s.phase)
  const active = useGame((s) => s.active)
  const look = useRef(new THREE.Vector3(0, 0, 0))
  const aspect = size.width / size.height

  useFrame(({ pointer, clock }, dt) => {
    let target = new THREE.Vector3(0, 0, 0.3)
    let dir = new THREE.Vector3(0, 0.92, 0.42)
    let dist = fitDistance(3.55, 4.1, aspect)
    if ((phase === 'focus' || phase === 'puzzle' || phase === 'solved') && active) {
      target = new THREE.Vector3(...POS[active])
      dir = new THREE.Vector3(0, 1, 0.3)
      dist = fitDistance(1.9, 1.9, aspect)
    } else if (phase === 'lock' || phase === 'opening' || phase === 'conclusion' || phase === 'film') {
      target = new THREE.Vector3(BOX_POS[0], 0.42, BOX_POS[2] + 0.2)
      dir = new THREE.Vector3(0, 0.55, 1)
      dist = fitDistance(1.5, 1.7, aspect)
    }
    const goal = target.clone().add(dir.normalize().multiplyScalar(dist))
    if (phase === 'desk' && !REDUCED) {
      // sedikit ikut jari + napas pelan, biar mejanya terasa hidup
      goal.x += pointer.x * 0.35 + Math.sin(clock.elapsedTime * 0.4) * 0.08
      goal.z += -pointer.y * 0.25 + Math.cos(clock.elapsedTime * 0.33) * 0.06
    }
    const k = 1 - Math.exp(-3.2 * dt)
    camera.position.lerp(goal, k)
    look.current.lerp(target, k)
    camera.lookAt(look.current)
  })
  return null
}

function Item({ id, children, size }: { id: EvidenceId; children: ReactNode; size: [number, number] }) {
  const ref = useRef<THREE.Group>(null)
  const glow = useRef<THREE.Mesh>(null)
  const stampRef = useRef<THREE.Mesh>(null)
  const [pressed, setPressed] = useState(false)
  const phase = useGame((s) => s.phase)
  const solved = useGame((s) => s.solved.includes(id))
  const open = useGame((s) => s.open)
  const ev = EVIDENCE.find((e) => e.id === id)!
  const stamp = useMemo(() => canvasTex(stampCanvas(ev.digit)), [ev.digit])

  useFrame(({ clock }, dt) => {
    if (!ref.current) return
    const idle = phase === 'desk' && !solved
    const lift = idle ? 0.05 + Math.sin(clock.elapsedTime * 2 + ev.no) * 0.03 : 0.0
    ref.current.position.y += (POS[id][1] + lift - ref.current.position.y) * 0.1
    const sc = pressed ? 0.95 : 1
    ref.current.scale.setScalar(ref.current.scale.x + (sc - ref.current.scale.x) * 0.25)
    if (glow.current) {
      const m = glow.current.material as THREE.MeshBasicMaterial
      const goal = idle ? 0.45 + Math.sin(clock.elapsedTime * 2.4 + ev.no) * 0.2 : 0
      m.opacity += (goal - m.opacity) * 0.08
    }
    if (stampRef.current) {
      // stempel jatuh dari atas lalu menempel
      const s = stampRef.current.scale.x
      stampRef.current.scale.setScalar(s + (1 - s) * (1 - Math.exp(-9 * dt)))
      const m = stampRef.current.material as THREE.MeshStandardMaterial
      m.opacity = Math.min(1, m.opacity + dt * 3)
    }
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (phase !== 'desk') return
    sfx('fx_paper_tap')
    open(id)
  }

  return (
    <group
      ref={ref}
      position={POS[id]}
      rotation={[0, TILT[id], 0]}
      onClick={onClick}
      onPointerDown={() => phase === 'desk' && setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerOut={() => setPressed(false)}
    >
      <mesh ref={glow} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]}>
        <planeGeometry args={[size[0] * 1.7, size[1] * 1.7]} />
        <meshBasicMaterial map={glowTexture()} transparent opacity={0} depthWrite={false} toneMapped={false} blending={THREE.AdditiveBlending} />
      </mesh>
      {children}
      {solved && (
        <mesh ref={stampRef} position={[0.32, 0.03, 0.25]} rotation={[-Math.PI / 2, 0, 0]} scale={2.4}>
          <planeGeometry args={[0.7, 0.7]} />
          <meshStandardMaterial map={stamp} transparent opacity={0} roughness={0.9} />
        </mesh>
      )}
      <Html position={[0, 0.05, -size[1] / 2 - 0.12]} center zIndexRange={[4, 0]} style={{ pointerEvents: 'none' }}>
        <div className={'tag' + (solved ? ' got' : '') + (phase === 'desk' ? '' : ' hide')}>
          {solved ? `✓ ${ev.digit}` : `bukti ${ev.no}`}
        </div>
      </Html>
    </group>
  )
}

function Paper({ tex, w, h }: { tex: THREE.Texture; w: number; h: number }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} castShadow receiveShadow>
      <planeGeometry args={[w, h]} />
      <meshStandardMaterial map={tex} roughness={0.85} side={THREE.DoubleSide} />
    </mesh>
  )
}

// Tiket di meja masih robek jadi 6 potong; setelah buktinya terpecahkan, potongannya menyatu.
const TW = 1.5
const TH = 0.65
const SCATTER = [
  [-0.12, -0.08, 0.35],
  [0.05, 0.1, -0.2],
  [0.14, -0.04, 0.5],
  [-0.06, 0.12, -0.4],
  [0.1, -0.1, 0.25],
  [0.18, 0.06, -0.3],
]
function TornTicket({ tex }: { tex: THREE.Texture }) {
  const solved = useGame((s) => s.solved.includes('ticket'))
  const pieces = useMemo(
    () =>
      Array.from({ length: 6 }, (_, i) => {
        const cx = i % 3
        const cy = Math.floor(i / 3)
        const t = tex.clone()
        t.repeat.set(1 / 3, 1 / 2)
        t.offset.set(cx / 3, 1 - (cy + 1) / 2)
        t.needsUpdate = true
        return { t, x: -TW / 3 + (cx * TW) / 3, z: -TH / 4 + (cy * TH) / 2 }
      }),
    [tex],
  )
  const refs = useRef<(THREE.Mesh | null)[]>([])
  useFrame((_, dt) => {
    const k = 1 - Math.exp(-4 * dt)
    pieces.forEach((p, i) => {
      const m = refs.current[i]
      if (!m) return
      const [dx, dz, r] = solved ? [0, 0, 0] : SCATTER[i]
      m.position.x += (p.x + dx * 1.6 - m.position.x) * k
      m.position.z += (p.z + dz * 1.6 - m.position.z) * k
      m.rotation.z += (r - m.rotation.z) * k
    })
  })
  return (
    <group>
      {pieces.map((p, i) => (
        <mesh
          key={i}
          ref={(m) => {
            refs.current[i] = m
          }}
          rotation={[-Math.PI / 2, 0, SCATTER[i][2]]}
          position={[p.x + SCATTER[i][0] * 1.6, 0.004 * i, p.z + SCATTER[i][1] * 1.6]}
          castShadow
          receiveShadow
        >
          <planeGeometry args={[TW / 3 - 0.01, TH / 2 - 0.01]} />
          <meshStandardMaterial map={p.t} roughness={0.85} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  )
}

function Polaroid({ url, w = 1.15 }: { url: string; w?: number }) {
  const tex = useTexture(url)
  tex.colorSpace = THREE.SRGBColorSpace
  const img = tex.image as HTMLImageElement
  const ar = img.width / img.height
  const pw = w - 0.12
  const ph = pw / ar
  const h = ph + 0.32
  return (
    <group>
      <mesh position={[0, 0.01, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, 0.02, h]} />
        <meshStandardMaterial color="#f4efe6" roughness={0.7} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.022, -(h - ph) / 2 + 0.06]}>
        <planeGeometry args={[pw, ph]} />
        <meshStandardMaterial map={tex} roughness={0.45} />
      </mesh>
    </group>
  )
}

function Table() {
  const wood = useMemo(() => {
    const t = canvasTex(woodCanvas())
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(2, 2)
    return t
  }, [])
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[14, 14]} />
      <meshStandardMaterial map={wood} roughness={0.75} />
    </mesh>
  )
}

function Lamp() {
  const light = useRef<THREE.SpotLight>(null)
  const target = useMemo(() => {
    const o = new THREE.Object3D()
    o.position.set(0, 0, 0)
    return o
  }, [])
  useFrame(({ clock }) => {
    if (light.current) light.current.intensity = 95 + Math.sin(clock.elapsedTime * 7) * 1.5
  })
  return (
    <>
      <primitive object={target} />
      <spotLight
        ref={light}
        position={[-2.4, 5, -1.2]}
        target={target}
        angle={0.75}
        penumbra={0.7}
        color="#ffcf8a"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
      />
    </>
  )
}

function Scene() {
  const ticketSolved = useGame((s) => s.solved.includes('ticket'))
  const ticket = useMemo(() => canvasTex(ticketCanvas(ticketSolved)), [ticketSolved])
  const map = useMemo(() => canvasTex(mapCanvas()), [])
  return (
    <>
      <color attach="background" args={['#0d0805']} />
      <fog attach="fog" args={['#0d0805', 7, 16]} />
      <ambientLight intensity={0.28} color="#ffd9b0" />
      <hemisphereLight args={['#ffdcb0', '#20120a', 0.35]} />
      <Lamp />
      {/* lingkungan cahaya lokal (tanpa unduh HDR) supaya logam & satin punya pantulan */}
      <Environment resolution={64} environmentIntensity={0.6}>
        <Lightformer intensity={2.2} position={[0, 4, 3]} scale={[6, 2, 1]} color="#ffd9a0" />
        <Lightformer intensity={1.2} position={[-4, 2, -1]} rotation-y={Math.PI / 2} scale={[4, 3, 1]} color="#ffb070" />
        <Lightformer intensity={0.8} position={[4, 1.5, 1]} rotation-y={-Math.PI / 2} scale={[3, 2, 1]} color="#fff0d8" />
      </Environment>
      <Table />
      <Item id="ticket" size={[1.6, 0.9]}>
        <TornTicket tex={ticket} />
      </Item>
      <Item id="prambanan" size={[1.3, 0.95]}>
        <Polaroid url="/img/prambanan.webp" w={1.3} />
      </Item>
      <Item id="cake" size={[1.05, 1.1]}>
        <Polaroid url="/img/cake.webp" w={1.05} />
      </Item>
      <Item id="route" size={[1.15, 1.15]}>
        <Paper tex={map} w={1.15} h={1.15} />
      </Item>
      <GiftBox />
      <Sparkles count={60} scale={[6, 2.5, 6]} position={[0, 1.2, 0]} size={2.2} speed={0.25} color="#ffd79a" opacity={0.5} />
      <CameraRig />
    </>
  )
}

export default function Desk() {
  // lembar puzzle menutupi meja: berhenti menggambar supaya puzzle tidak berat
  const covered = useGame((s) => s.phase === 'puzzle')
  return (
    <Canvas
      frameloop={covered ? 'never' : 'always'}
      shadows
      dpr={[1, 2]}
      camera={{ fov: FOV, position: [0, 9, 5], near: 0.1, far: 60 }}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.25 }}
    >
      <Scene />
    </Canvas>
  )
}
