import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { RoundedBox, Sparkles } from '@react-three/drei'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { digitCanvas, tagCanvas, wrapCanvas } from '../art'
import { useGame } from '../store'
import { sfx } from '../sfx'
import { toast } from '../toast'
import { TEXT } from '../content'
import { heartShape, ribbonGeometry } from './ribbon'

export const BOX_POS: [number, number, number] = [0, 0, 1.75]
const W = 0.95
const H = 0.6
const D = 0.85
const LH = 0.14 // tinggi tutup
const LO = 0.03 // tutup sedikit lebih lebar dari badan
const BAND = 0.12

function tex(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

const digitTextures = Array.from({ length: 10 }, (_, d) => tex(digitCanvas(d)))

function useMaterials() {
  return useMemo(() => {
    const wrap = tex(wrapCanvas())
    wrap.wrapS = wrap.wrapT = THREE.RepeatWrapping
    const beamAlpha = (() => {
      const c = document.createElement('canvas')
      c.width = 4
      c.height = 256
      const x = c.getContext('2d')!
      const g = x.createLinearGradient(0, 256, 0, 0)
      g.addColorStop(0, '#000')
      g.addColorStop(0.15, '#fff')
      g.addColorStop(1, '#000')
      x.fillStyle = g
      x.fillRect(0, 0, 4, 256)
      return new THREE.CanvasTexture(c)
    })()
    return {
      paper: new THREE.MeshPhysicalMaterial({ map: wrap, roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.45 }),
      inside: new THREE.MeshStandardMaterial({ color: '#2a0d10', roughness: 0.9, emissive: '#ffb24a', emissiveIntensity: 0 }),
      satin: new THREE.MeshPhysicalMaterial({
        color: '#d8ae5a',
        roughness: 0.32,
        metalness: 0.35,
        sheen: 1,
        sheenColor: new THREE.Color('#fff1c4'),
        sheenRoughness: 0.4,
      }),
      brass: new THREE.MeshPhysicalMaterial({ color: '#e0b25a', metalness: 0.75, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
      brassLight: new THREE.MeshPhysicalMaterial({ color: '#f3d58a', metalness: 1, roughness: 0.2 }),
      steel: new THREE.MeshPhysicalMaterial({ color: '#e9cf8a', metalness: 1, roughness: 0.18 }),
      dark: new THREE.MeshStandardMaterial({ color: '#1a120a', roughness: 0.6, metalness: 0.4 }),
      knurl: new THREE.MeshStandardMaterial({ color: '#3a2a18', metalness: 0.8, roughness: 0.35, flatShading: true }),
      tag: new THREE.MeshStandardMaterial({ map: tex(tagCanvas()), roughness: 0.85, side: THREE.DoubleSide }),
      string: new THREE.MeshStandardMaterial({ color: '#c99a3c', roughness: 0.6 }),
      beam: new THREE.MeshBasicMaterial({
        color: '#ffd88a',
        alphaMap: beamAlpha,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    }
  }, [])
}

type Mats = ReturnType<typeof useMaterials>

function Bow({ m }: { m: Mats }) {
  const g = useMemo(() => {
    const loop = ribbonGeometry(
      [
        [0, 0.012, 0],
        [0.07, 0.07, 0],
        [0.17, 0.13, 0],
        [0.28, 0.13, 0],
        [0.31, 0.07, 0],
        [0.25, 0.02, 0],
        [0.12, 0.006, 0],
      ],
      0.1,
      { side: new THREE.Vector3(0, 0, 1), closed: true, segments: 80 },
    )
    const up = new THREE.Vector3(0, 1, 0)
    const tailR = ribbonGeometry(
      [
        [0.02, 0.01, 0.02],
        [0.1, 0.012, 0.12],
        [0.15, 0.009, 0.23],
        [0.21, 0.011, 0.33],
      ],
      0.085,
      { up, taper: true },
    )
    const tailL = ribbonGeometry(
      [
        [-0.02, 0.01, 0.02],
        [-0.09, 0.012, 0.13],
        [-0.18, 0.009, 0.2],
        [-0.27, 0.011, 0.26],
      ],
      0.085,
      { up, taper: true },
    )
    return { loop, tailR, tailL }
  }, [])
  return (
    <group>
      <mesh geometry={g.tailR} material={m.satin} castShadow />
      <mesh geometry={g.tailL} material={m.satin} castShadow />
      <group rotation={[-0.55, 0.28, 0]}>
        <mesh geometry={g.loop} material={m.satin} castShadow />
      </group>
      <group rotation={[-0.55, -0.28, 0]} scale={[-1, 1, 1]}>
        <mesh geometry={g.loop} material={m.satin} castShadow />
      </group>
      <RoundedBox args={[0.11, 0.075, 0.12]} radius={0.03} smoothness={3} position={[0, 0.035, 0]} material={m.satin} castShadow />
    </group>
  )
}

function Tag({ m }: { m: Mats }) {
  const string = useMemo(
    () =>
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(
          [
            [0, 0.04, 0],
            [-0.1, 0.06, -0.06],
            [-0.24, 0.025, -0.12],
            [-0.33, 0.012, -0.15],
          ].map((p) => new THREE.Vector3(...p)),
        ),
        24,
        0.0045,
        6,
      ),
    [],
  )
  return (
    <group>
      <mesh geometry={string} material={m.string} />
      <mesh position={[-0.26, 0.012, -0.24]} rotation={[-Math.PI / 2, 0, 0.55]} material={m.tag} castShadow>
        <planeGeometry args={[0.27, 0.158]} />
      </mesh>
    </group>
  )
}

function Dial({ i, x, m }: { i: number; x: number; m: Mats }) {
  const digit = useGame((s) => s.digits[i])
  const setDigit = useGame((s) => s.setDigit)
  const phase = useGame((s) => s.phase)
  const spin = useRef<THREE.Mesh>(null)
  const drag = useRef<{ y: number; moved: boolean } | null>(null)

  useEffect(() => {
    if (spin.current) spin.current.rotation.x += (Math.PI * 2) / 10
  }, [digit])
  useFrame(() => {
    if (spin.current) spin.current.rotation.x *= 0.85
  })

  const down = (e: ThreeEvent<PointerEvent>) => {
    if (phase !== 'lock') return
    e.stopPropagation()
    ;(e.target as Element).setPointerCapture?.(e.pointerId)
    drag.current = { y: e.clientY, moved: false }
  }
  const move = (e: ThreeEvent<PointerEvent>) => {
    if (!drag.current) return
    const dy = e.clientY - drag.current.y
    if (Math.abs(dy) > 26) {
      setDigit(i, useGame.getState().digits[i] + (dy < 0 ? 1 : -1))
      sfx('fx_paper_tap', 0.5)
      drag.current = { y: e.clientY, moved: true }
    }
  }
  const up = () => {
    if (!drag.current) return
    // ketukan tanpa geser = naik satu
    if (!drag.current.moved) {
      setDigit(i, useGame.getState().digits[i] + 1)
      sfx('fx_paper_tap', 0.5)
    }
    drag.current = null
  }

  return (
    <group position={[x, -0.035, 0.04]} onPointerDown={down} onPointerMove={move} onPointerUp={up}>
      <mesh ref={spin} rotation={[0, 0, Math.PI / 2]} material={m.knurl}>
        <cylinderGeometry args={[0.031, 0.031, 0.056, 18]} />
      </mesh>
      <mesh position={[0, 0, 0.032]}>
        <planeGeometry args={[0.046, 0.058]} />
        <meshBasicMaterial map={digitTextures[digit]} toneMapped={false} />
      </mesh>
    </group>
  )
}

function Padlock({ m, opening }: { m: Mats; opening: React.MutableRefObject<number> }) {
  const shackle = useRef<THREE.Group>(null)
  const lock = useRef<THREE.Group>(null)
  const heart = useMemo(() => new THREE.ExtrudeGeometry(heartShape(0.034), { depth: 0.006, bevelEnabled: false, curveSegments: 16 }), [])
  useFrame((_, dt) => {
    if (opening.current < 0) return
    const t = opening.current
    if (shackle.current) shackle.current.position.y = 0.13 + Math.min(t / 0.3, 1) * 0.08
    if (lock.current && t > 0.45) {
      lock.current.position.y -= dt * 1.6 * (t - 0.35)
      lock.current.position.z += dt * 0.4
      lock.current.rotation.z += dt * 1.8
    }
  })
  return (
    <group ref={lock} position={[0, H * 0.48, D / 2 + 0.05]} scale={1.45}>
      <RoundedBox args={[0.36, 0.26, 0.07]} radius={0.028} smoothness={4} material={m.brass} castShadow />
      <mesh position={[0, -0.035, 0.034]} material={m.dark}>
        <boxGeometry args={[0.3, 0.085, 0.006]} />
      </mesh>
      <mesh geometry={heart} position={[0, 0.06, 0.034]} material={m.brassLight} />
      <group ref={shackle} position={[0, 0.13, 0]}>
        <mesh position={[0, 0.07, 0]} material={m.steel} castShadow>
          <torusGeometry args={[0.1, 0.021, 14, 40, Math.PI]} />
        </mesh>
        <mesh position={[0.1, 0.035, 0]} material={m.steel}>
          <cylinderGeometry args={[0.021, 0.021, 0.07, 14]} />
        </mesh>
        <mesh position={[-0.1, 0.035, 0]} material={m.steel}>
          <cylinderGeometry args={[0.021, 0.021, 0.07, 14]} />
        </mesh>
      </group>
      {[0, 1, 2, 3].map((i) => (
        <Dial key={i} i={i} x={-0.105 + i * 0.07} m={m} />
      ))}
    </group>
  )
}

export function GiftBox() {
  const phase = useGame((s) => s.phase)
  const solvedAll = useGame((s) => s.solved.length === 4)
  const go = useGame((s) => s.go)
  const m = useMaterials()
  const root = useRef<THREE.Group>(null)
  const lid = useRef<THREE.Group>(null)
  const glow = useRef<THREE.PointLight>(null)
  const ring = useRef<THREE.Mesh>(null)
  const beam = useRef<THREE.Mesh>(null)
  const opening = useRef(-1)

  useEffect(() => {
    if (phase === 'opening') {
      opening.current = 0
      sfx('fx_chime', 0.7)
      const t = setTimeout(() => go('conclusion'), 3000)
      return () => clearTimeout(t)
    }
    if (phase === 'intro' || phase === 'desk') opening.current = -1
  }, [phase, go])

  const opened = phase === 'conclusion' || phase === 'film'
  useFrame(({ clock }, dt) => {
    if (opening.current >= 0) opening.current += dt
    const t = opened ? 4 : opening.current
    const time = clock.elapsedTime
    if (lid.current) {
      // tutup terangkat sedikit dulu, lalu terbuka ke belakang
      const goal = t > 0.75 ? -2.45 : t > 0.5 ? -0.12 : 0
      lid.current.rotation.x += (goal - lid.current.rotation.x) * (1 - Math.exp(-(t > 0.75 ? 3.5 : 12) * dt))
    }
    if (glow.current) glow.current.intensity = t > 0.75 ? Math.min((t - 0.75) * 6, 9) : 0
    m.inside.emissiveIntensity = t > 0.75 ? Math.min((t - 0.75) * 1.2, 0.9) : 0
    if (beam.current) {
      const mat = beam.current.material as THREE.MeshBasicMaterial
      mat.opacity = t > 0.8 ? Math.min((t - 0.8) * 0.9, 0.55) * (0.9 + Math.sin(time * 3) * 0.1) : 0
      beam.current.rotation.y = time * 0.2
    }
    if (ring.current) {
      const mat = ring.current.material as THREE.MeshBasicMaterial
      mat.opacity = phase === 'desk' && solvedAll ? 0.35 + Math.sin(time * 3) * 0.25 : 0
    }
    if (root.current) {
      // kotak melompat kecil mengajak diketuk setelah semua angka ketemu
      const hop = phase === 'desk' && solvedAll ? Math.pow(Math.max(0, Math.sin(time * 2.6)), 12) : 0
      root.current.position.y = BOX_POS[1] + hop * 0.09
      root.current.scale.set(1 + hop * 0.03, 1 - hop * 0.04, 1 + hop * 0.03)
    }
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (phase !== 'desk') return
    if (!solvedAll) {
      toast(TEXT.boxLocked)
      sfx('fx_paper_tap', 0.4)
      return
    }
    sfx('fx_page_flip', 0.5)
    go('lock')
  }

  return (
    <group ref={root} position={BOX_POS} onClick={onClick}>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
        <ringGeometry args={[0.74, 0.82, 64]} />
        <meshBasicMaterial color="#ffd27a" transparent opacity={0} toneMapped={false} />
      </mesh>
      {/* badan kotak */}
      <RoundedBox args={[W, H, D]} radius={0.03} smoothness={4} position={[0, H / 2, 0]} material={m.paper} castShadow receiveShadow />
      {/* bagian dalam yang kelihatan saat tutup terbuka */}
      <mesh position={[0, H + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} material={m.inside}>
        <planeGeometry args={[W - 0.06, D - 0.06]} />
      </mesh>
      {/* pita hanya di empat sisi luar */}
      {[1, -1].map((s) => (
        <mesh key={'z' + s} position={[0, H / 2, (s * (D + 0.006)) / 2]} material={m.satin}>
          <boxGeometry args={[BAND, H, 0.006]} />
        </mesh>
      ))}
      {[1, -1].map((s) => (
        <mesh key={'x' + s} position={[(s * (W + 0.006)) / 2, H / 2, 0]} material={m.satin}>
          <boxGeometry args={[0.006, H, BAND]} />
        </mesh>
      ))}
      <pointLight ref={glow} position={[0, H * 0.85, 0]} color="#ffcf70" intensity={0} distance={3.5} />
      {/* tutup, berengsel di sisi belakang */}
      <group ref={lid} position={[0, H, -D / 2 - LO]}>
        <group position={[0, LH / 2 - 0.02, D / 2 + LO]}>
          <RoundedBox args={[W + LO * 2, LH, D + LO * 2]} radius={0.025} smoothness={4} material={m.paper} castShadow receiveShadow />
          <mesh position={[0, -LH / 2 - 0.002, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.inside}>
            <planeGeometry args={[W + LO * 2 - 0.02, D + LO * 2 - 0.02]} />
          </mesh>
          <mesh material={m.satin}>
            <boxGeometry args={[BAND, LH + 0.006, D + LO * 2 + 0.008]} />
          </mesh>
          <mesh material={m.satin}>
            <boxGeometry args={[W + LO * 2 + 0.008, LH + 0.006, BAND]} />
          </mesh>
          <group position={[0, LH / 2, 0]}>
            <Bow m={m} />
            <Tag m={m} />
          </group>
        </group>
      </group>
      {/* cahaya dari dalam kotak saat terbuka */}
      <mesh ref={beam} position={[0, H + 0.75, 0]} rotation={[Math.PI, 0, 0]} material={m.beam}>
        <coneGeometry args={[0.55, 1.5, 48, 1, true]} />
      </mesh>
      {(phase === 'opening' || opened) && (
        <Sparkles count={60} position={[0, H + 0.55, 0]} scale={[0.8, 1.3, 0.7]} size={5} speed={1.4} color="#ffd88a" opacity={0.9} />
      )}
      {!opened && <Padlock m={m} opening={opening} />}
    </group>
  )
}
