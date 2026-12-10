import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { earn } from '../stickers'
import { useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { STORY } from '../content'
import { talking, useDialog } from '../dialog'
import { meow } from '../sfx'
import { useFinale } from '../theater'
import { useGame } from '../store'
import { toast } from '../toast'
import { closeCatMenu, openCatMenu, useCatMenu, type CatAct, type CatId } from '../catmenu'
import { showBanner } from '../banner'
import { snd } from '../audio'
import { Blob, ink as inkHull } from './Chibi'
import { burst } from './fx'
import { HEARTS, MOCHI_HIDE, TOYS, toyFlag, type Scene } from './layout'
import { findPath, nav, resolve, walkTo } from './nav'
import { toon, toonClean } from './toon'
import { ToyModel } from './Toys'

// Kucing dari bentuk dasar. Menghadap +z saat rotation.y = 0.
export type Pose = 'sit' | 'sleep' | 'walk' | 'play' | 'roll' | 'eat' | 'stretch' | 'rub'
interface CatLook {
  fur: string
  dark: string // belang / ujung ekor
  belly: string
  ear: string
  collar: string
  stripes?: boolean
  socks?: boolean // kaki putih
  fluffy?: boolean // bulu dada & ekor mengembang
}
// Choco: kucing oren belang berkalung biru. Cotton: kucing putih berbulu tebal berkalung pink.
export const OYEN: CatLook = { fur: '#f29a3f', dark: '#c96a1f', belly: '#fff1dc', ear: '#ffb7a3', collar: '#4f9fe0', stripes: true, socks: true }
export const MOCHI: CatLook = { fur: '#fbfaf7', dark: '#ece6de', belly: '#ffffff', ear: '#ffb7c5', collar: '#ff7fa8', fluffy: true }

// karakter kini berproporsi anak (±1.3 m): kucing setinggi lutut
const CAT_K = 0.7

function CatBody({ look, pose, speed }: { look: CatLook; pose: Pose; speed: () => number }) {
  const tail = useRef<(THREE.Group | null)[]>([])
  const head = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  const legs = useRef<(THREE.Group | null)[]>([])
  const eyes = useRef<THREE.Group>(null)
  const ph = useRef(Math.random() * 10)
  const fur = toonClean(look.fur)
  const dark = toonClean(look.dark)
  const belly = toonClean(look.belly)
  const ear = toonClean(look.ear)
  const ink = toonClean('#2b1d1a')
  const shine = toon('#ffffff', { emissive: '#ffffff' })
  const nose = toonClean('#f08a9a')
  const collar = toonClean(look.collar)
  const bell = toon('#ffd166', { emissive: '#b8860b' })
  const whisker = toonClean(look.fluffy ? '#d9d2c8' : '#fff6ea')
  const sleep = pose === 'sleep'
  const sit = pose === 'sit' || pose === 'play' || pose === 'eat'
  const roll = useRef<THREE.Group>(null)
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    const w = pose === 'roll' ? 0.7 : speed()
    if (roll.current) {
      // berguling telentang sambil menggeliat
      const on = pose === 'roll'
      // menggeliat (bokong naik, dada rendah) / menggosok (badan miring kiri-kanan)
      const stretch = pose === 'stretch'
      const rub = pose === 'rub'
      roll.current.rotation.z = on ? 2.75 + Math.sin(t * 5) * 0.25 : rub ? Math.sin(t * 4.5) * 0.2 : 0
      roll.current.rotation.x = stretch ? 0.32 + Math.sin(t * 2.5) * 0.04 : 0
      roll.current.rotation.y = rub ? Math.sin(t * 4.5 + 0.6) * 0.35 : 0
      roll.current.position.y = on ? 0.3 : stretch ? 0.05 : 0
    }
    ph.current += dt * (3 + w * 10)
    // ekor melengkung dari beberapa ruas; tiap ruas berayun sedikit terlambat
    tail.current.forEach((g, i) => {
      if (!g) return
      const amp = sleep ? 0.08 : 0.28
      g.rotation.y = Math.sin(t * (sleep ? 0.8 : 2.2) - i * 0.6) * amp
    })
    legs.current.forEach((l, i) => {
      if (!l) return
      if (pose === 'walk' || pose === 'roll') l.rotation.x = Math.sin(ph.current + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.8 * w
      else if (pose === 'stretch') l.rotation.x = i < 2 ? -0.85 : 0.25 // kaki depan menjulur jauh ke depan
      else if (pose === 'rub') l.rotation.x = Math.sin(t * 9 + i * 1.7) * 0.12
      else if (pose === 'play' && i === 1)
        l.rotation.x = -0.9 + Math.sin(t * 7) * 0.5 // menepuk-nepuk
      else l.rotation.x = 0
    })
    if (body.current) {
      const breathe = Math.sin(t * (sleep ? 1.4 : 2)) * 0.015
      body.current.scale.y = 1 + breathe
      body.current.position.y = pose === 'walk' ? Math.abs(Math.sin(ph.current)) * 0.02 * w : 0
    }
    if (head.current && !sleep) {
      head.current.rotation.z = Math.sin(t * 0.9) * 0.08
      head.current.rotation.x =
        pose === 'play'
          ? 0.35
          : pose === 'eat'
            ? 0.75 + Math.abs(Math.sin(t * 11)) * 0.18 // menunduk, mengunyah
            : pose === 'stretch'
              ? -0.35
              : pose === 'rub'
                ? 0.15
                : Math.sin(t * 0.6 + 1) * 0.05
      if (pose === 'rub') head.current.rotation.z = Math.sin(t * 4.5) * 0.35
    }
    if (eyes.current) eyes.current.scale.y = sleep ? 0.12 : (t + look.fur.length) % 4 < 0.12 ? 0.1 : 1
  })
  const headPos: [number, number, number] = sleep ? [0.03, 0.16, 0.2] : sit ? [0, 0.44, 0.07] : [0, 0.37, 0.21]
  const tailBase: [number, number, number] = sleep ? [0, 0.1, -0.16] : [0, sit ? 0.1 : 0.2, sit ? -0.12 : -0.2]
  // ruas ekor: sudut awal tiap ruas (x = naik/turun) sesuai pose
  // ekor tegak saat menggosok/menggeliat (senang)
  const segs = sleep ? [1.55, 0.25, 0.25, 0.2] : sit ? [1.75, 0.45, 0.4, 0.3] : pose === 'rub' || pose === 'stretch' ? [2.75, 0.15, 0.1, -0.35] : [2.0, 0.35, 0.3, 0.2]
  const tailR = look.fluffy ? 0.04 : 0.028
  return (
    <group ref={roll}>
      <group ref={body}>
        {/* badan */}
        <mesh
          material={fur}
          position={[0, sleep ? 0.11 : sit ? 0.18 : 0.21, sit ? -0.04 : 0]}
          rotation={[sit ? -0.75 : 0, 0, 0]}
          scale={sleep ? [1.25, 0.6, 1.15] : [0.9, 0.85, 1.25]}
          castShadow
        >
          <sphereGeometry args={[0.17, 18, 14]} />
        </mesh>
        {/* garis tepi kartun */}
        <mesh
          material={inkHull('#4a2e2a')}
          position={[0, sleep ? 0.11 : sit ? 0.18 : 0.21, sit ? -0.04 : 0]}
          rotation={[sit ? -0.75 : 0, 0, 0]}
          scale={sleep ? [1.32, 0.66, 1.21] : [0.96, 0.91, 1.31]}
        >
          <sphereGeometry args={[0.17, 14, 10]} />
        </mesh>
        {!sleep && (
          <mesh material={belly} position={[0, sit ? 0.19 : 0.17, sit ? 0.08 : 0.07]} scale={[0.62, 0.75, 0.8]}>
            <sphereGeometry args={[0.13, 14, 10]} />
          </mesh>
        )}
        {look.fluffy && !sleep && (
          // bulu dada mengembang
          <group position={[0, sit ? 0.3 : 0.28, sit ? 0.1 : 0.16]}>
            {[
              [0, 0, 0, 0.075],
              [-0.06, -0.02, -0.01, 0.06],
              [0.06, -0.02, -0.01, 0.06],
              [0, -0.06, 0.01, 0.055],
            ].map(([x, y, z, r], i) => (
              <mesh key={i} material={belly} position={[x, y, z]}>
                <icosahedronGeometry args={[r, 1]} />
              </mesh>
            ))}
          </group>
        )}
        {look.stripes &&
          [-0.08, 0, 0.08].map((z, i) => (
            <mesh
              key={i}
              material={dark}
              position={[0, sleep ? 0.2 : sit ? 0.33 : 0.35, z - (sit ? 0.1 : 0)]}
              rotation={[sit ? -0.75 : 0, 0, Math.PI / 2]}
              scale={[1, 1, 0.6]}
            >
              <capsuleGeometry args={[0.018, 0.15, 2, 6]} />
            </mesh>
          ))}
        {/* kaki */}
        {!sleep &&
          (
            [
              [-0.075, 0.09],
              [0.075, 0.09],
              [-0.075, -0.1],
              [0.075, -0.1],
            ] as const
          ).map(([x, z], i) => (
            <group key={i} ref={(g) => void (legs.current[i] = g)} position={[x, 0.12, sit && i > 1 ? -0.07 : z]}>
              <mesh material={fur} position={[0, -0.05, 0]}>
                <capsuleGeometry args={[0.034, sit && i > 1 ? 0.02 : 0.07, 3, 8]} />
              </mesh>
              {/* telapak */}
              <mesh material={look.socks ? belly : fur} position={[0, -0.1, 0.012]} scale={[1, 0.7, 1.2]}>
                <sphereGeometry args={[0.038, 8, 6]} />
              </mesh>
            </group>
          ))}
        {/* kalung + lonceng */}
        {!sleep && (
          <group position={sit ? [0, 0.35, 0.06] : [0, 0.3, 0.15]} rotation={[sit ? 0.15 : 1.0, 0, 0]}>
            <mesh material={collar}>
              <torusGeometry args={[0.085, 0.017, 6, 18]} />
            </mesh>
            <mesh material={bell} position={[0, -0.09, 0.025]}>
              <sphereGeometry args={[0.025, 8, 6]} />
            </mesh>
          </group>
        )}
        {/* kepala */}
        <group ref={head} position={headPos} rotation={[0, sleep ? 0.4 : 0, sleep ? 0.5 : 0]}>
          <mesh material={fur} scale={[1.12, 0.95, 1]} castShadow>
            <sphereGeometry args={[0.14, 18, 14]} />
          </mesh>
          <mesh material={inkHull('#4a2e2a')} scale={[1.18, 1.01, 1.06]}>
            <sphereGeometry args={[0.14, 14, 10]} />
          </mesh>
          {/* pipi berbulu */}
          {[-1, 1].map((sx) => (
            <mesh key={sx} material={look.fluffy ? belly : fur} position={[0.11 * sx, -0.045, 0.03]} scale={[1, 0.8, 0.9]}>
              <icosahedronGeometry args={[0.06, 1]} />
            </mesh>
          ))}
          {/* moncong */}
          {[-1, 1].map((sx) => (
            <mesh key={sx} material={belly} position={[0.026 * sx, -0.045, 0.115]} scale={[1, 0.8, 0.8]}>
              <sphereGeometry args={[0.035, 10, 8]} />
            </mesh>
          ))}
          {[-1, 1].map((s) => (
            <group key={s} position={[0.08 * s, 0.115, -0.005]} rotation={[0, 0, -0.28 * s]}>
              <mesh material={fur}>
                <coneGeometry args={[0.055, 0.11, 4]} />
              </mesh>
              <mesh material={ear} position={[0, -0.008, 0.022]} scale={0.6}>
                <coneGeometry args={[0.055, 0.11, 4]} />
              </mesh>
            </group>
          ))}
          <group ref={eyes} position={[0, 0.015, 0.118]}>
            {[-1, 1].map((s) => (
              <group key={s} position={[0.052 * s, 0, 0]}>
                <mesh material={ink} scale={[0.85, 1.2, 0.5]}>
                  <sphereGeometry args={[0.024, 10, 8]} />
                </mesh>
                <mesh material={shine} position={[0.007, 0.01, 0.011]}>
                  <sphereGeometry args={[0.007, 6, 4]} />
                </mesh>
              </group>
            ))}
          </group>
          <mesh material={nose} position={[0, -0.022, 0.14]} rotation={[Math.PI, 0, 0]} scale={[1, 0.7, 0.6]}>
            <coneGeometry args={[0.016, 0.02, 3]} />
          </mesh>
          {/* kumis */}
          {[-1, 1].map((sx) =>
            [-0.012, 0.01].map((dy, k) => (
              <mesh key={`${sx}${k}`} material={whisker} position={[0.09 * sx, -0.045 + dy, 0.12]} rotation={[0, 0, (k ? 0.12 : -0.12) * sx]}>
                <boxGeometry args={[0.1, 0.004, 0.004]} />
              </mesh>
            )),
          )}
          {look.stripes && (
            <>
              {[-0.035, 0, 0.035].map((x, i) => (
                <mesh key={i} material={dark} position={[x, 0.11, 0.07]} rotation={[0.5, 0, 0]}>
                  <boxGeometry args={[0.016, 0.01, 0.05]} />
                </mesh>
              ))}
            </>
          )}
        </group>
        {/* ekor berruas */}
        <group position={tailBase}>
          {(() => {
            let node: React.ReactNode = (
              <mesh material={look.fluffy ? belly : dark} position={[0, -0.075, 0]}>
                <sphereGeometry args={[tailR * 1.15, 8, 6]} />
              </mesh>
            )
            for (let i = segs.length - 1; i >= 0; i--) {
              node = (
                <group ref={(g) => void (tail.current[i] = g)} rotation={[segs[i], 0, 0]}>
                  <mesh material={fur} position={[0, -0.04, 0]}>
                    <capsuleGeometry args={[tailR * (1 - i * 0.08), 0.06, 3, 6]} />
                  </mesh>
                  <group position={[0, -0.08, 0]}>{node}</group>
                </group>
              )
            }
            return node
          })()}
        </group>
      </group>
    </group>
  )
}

export function Cat({
  look,
  pose = 'sit',
  position,
  rotation = 0,
  scale = 1,
}: {
  look: CatLook
  pose?: Pose
  position: [number, number, number]
  rotation?: number
  scale?: number
}) {
  return (
    <group position={position} rotation={[0, rotation, 0]} scale={scale}>
      <Blob size={0.6} />
      <CatBody look={look} pose={pose} speed={() => 0} />
    </group>
  )
}

// ---------------------------------------------------------------------------
// Gelembung kecil di atas kepala kucing: ! ? ♥ z …

export type BubbleKind = '!' | '?' | '♥' | 'z' | '…' | null
const bubbleTex = new Map<string, THREE.Texture>()
function bubbleTexture(k: string) {
  let t = bubbleTex.get(k)
  if (t) return t
  const c = document.createElement('canvas')
  c.width = c.height = 96
  const x = c.getContext('2d')!
  x.fillStyle = '#ffffff'
  x.strokeStyle = '#3b2a4a'
  x.lineWidth = 5
  x.beginPath()
  x.roundRect(8, 8, 80, 64, 22)
  x.moveTo(40, 70)
  x.lineTo(48, 88)
  x.lineTo(58, 70)
  x.fill()
  x.stroke()
  x.fillStyle = '#ffffff'
  x.fillRect(42, 64, 14, 8)
  x.fillStyle = k === '♥' ? '#ff5c8a' : k === '!' ? '#f59e0b' : '#3b2a4a'
  x.font = `800 ${k === 'z' ? 40 : 46}px "Baloo 2", "Nunito", sans-serif`
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.fillText(k === 'z' ? 'zZ' : k, 48, 42)
  t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  bubbleTex.set(k, t)
  return t
}

// huruf "z" kecil yang melayang naik lalu memudar saat kucing tidur (sprite: tidak pernah terbalik)
let zTex: THREE.Texture | null = null
function zTexture() {
  if (zTex) return zTex
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const x = c.getContext('2d')!
  x.font = '800 48px "Baloo 2", "Nunito", sans-serif'
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.lineWidth = 8
  x.strokeStyle = '#fff8e7'
  x.strokeText('z', 32, 34)
  x.fillStyle = '#3e2723'
  x.fillText('z', 32, 34)
  zTex = new THREE.CanvasTexture(c)
  zTex.colorSpace = THREE.SRGBColorSpace
  return zTex
}

function Bubble({ kind, y }: { kind: () => BubbleKind; y: number }) {
  const ref = useRef<THREE.Sprite>(null)
  const zs = useRef<(THREE.Sprite | null)[]>([])
  const zMats = useMemo(() => [0, 1].map(() => new THREE.SpriteMaterial({ map: zTexture(), transparent: true, depthWrite: false })), [])
  const mat = useMemo(() => new THREE.SpriteMaterial({ transparent: true, depthWrite: false }), [])
  const last = useRef<BubbleKind>(null)
  useFrame(({ clock }) => {
    const sp = ref.current
    if (!sp) return
    const k = kind()
    if (k !== last.current) {
      last.current = k
      if (k) {
        mat.map = bubbleTexture(k)
        mat.needsUpdate = true
      }
    }
    sp.visible = !!k
    const t = clock.elapsedTime
    sp.position.y = y + Math.sin(t * 3) * 0.04
    const pop = k === '!' || k === '♥' ? 1 + Math.max(0, Math.sin(t * 6)) * 0.08 : 1
    sp.scale.setScalar(0.42 * pop)
    zs.current.forEach((z, i) => {
      if (!z) return
      z.visible = k === 'z'
      if (k !== 'z') return
      const f = (t * 0.45 + i * 0.5) % 1
      z.position.set(0.18 + f * 0.16, y + 0.2 + f * 0.45, 0)
      z.scale.setScalar(0.08 + f * 0.1)
      zMats[i].opacity = Math.sin(f * Math.PI)
    })
  })
  return (
    <>
      <sprite ref={ref} material={mat} renderOrder={10} visible={false} />
      {zMats.map((m, i) => (
        <sprite key={i} ref={(r) => (zs.current[i] = r)} material={m} renderOrder={10} visible={false} />
      ))}
    </>
  )
}

// ---------------------------------------------------------------------------
// Agen jalan untuk kucing: memakai pathfinding yang sama dengan pemain.

export interface Agent {
  x: number
  z: number
  heading: number
  v: number
  path: THREE.Vector3[]
  gx: number
  gz: number
  repath: number
  scene: Scene | null
}
const agent = (x: number, z: number): Agent => ({ x, z, heading: 0, v: 0, path: [], gx: NaN, gz: NaN, repath: 0, scene: null })

// Bergerak menuju (gx, gz). Mengembalikan jarak tersisa.
function steer(a: Agent, scene: Scene, gx: number, gz: number, dt: number, maxV: number) {
  a.repath -= dt
  const moved = Math.hypot(gx - a.gx, gz - a.gz)
  if (Number.isNaN(a.gx) || (moved > 0.6 && a.repath < 0) || (a.path.length === 0 && moved > 0.2)) {
    a.path = findPath(scene, new THREE.Vector3(a.x, 0, a.z), new THREE.Vector3(gx, 0, gz))
    a.gx = gx
    a.gz = gz
    a.repath = 0.3
  }
  while (a.path.length && Math.hypot(a.path[0].x - a.x, a.path[0].z - a.z) < 0.12) a.path.shift()
  const rest = Math.hypot(gx - a.x, gz - a.z)
  const next = a.path[0]
  const want = next ? maxV * Math.min(1, rest / 0.7) : 0
  a.v += (want - a.v) * (1 - Math.exp(-7 * dt))
  if (next && a.v > 0.01) {
    const dx = next.x - a.x
    const dz = next.z - a.z
    const d = Math.hypot(dx, dz) || 1
    const step = Math.min(d, a.v * dt)
    a.x += (dx / d) * step
    a.z += (dz / d) * step
    const goal = Math.atan2(dx, dz)
    let diff = goal - a.heading
    diff = Math.atan2(Math.sin(diff), Math.cos(diff))
    a.heading += diff * (1 - Math.exp(-10 * dt))
  }
  return rest
}

function faceTo(a: Agent, x: number, z: number, dt: number) {
  const goal = Math.atan2(x - a.x, z - a.z)
  let diff = goal - a.heading
  diff = Math.atan2(Math.sin(diff), Math.cos(diff))
  a.heading += diff * (1 - Math.exp(-5 * dt))
}

function behindPlayer(side: number, back = 1.0): [number, number] {
  return [nav.pos.x - Math.sin(nav.heading) * back + Math.cos(nav.heading) * side, nav.pos.z - Math.cos(nav.heading) * back - Math.sin(nav.heading) * side]
}

// Keadaan kucing disimpan di luar React supaya tetap ada saat adegan berganti.
interface Fetch {
  phase: 'fly' | 'chase' | 'back'
  t: number
  sx: number
  sz: number
  bx: number
  bz: number
}
export const choco = {
  a: agent(4.5, 6),
  pose: 'sit' as Pose,
  bubble: null as BubbleKind,
  bubbleUntil: 0,
  rollUntil: 0,
  jumpUntil: 0,
  eatUntil: 0,
  fetch: null as Fetch | null,
  idle: 0,
  sniff: -1,
  sniffed: new Map<number, number>(),
}
export const cotton = {
  a: agent(MOCHI_HIDE[0], MOCHI_HIDE[1]),
  pose: 'sit' as Pose,
  bubble: null as BubbleKind,
  bubbleUntil: 0,
  running: false,
  stage: 0,
  playUntil: 0,
  jumpUntil: 0,
  rollUntil: 0,
  eatUntil: 0,
  rubUntil: 0,
  purrUntil: 0,
}

function say1(kind: BubbleKind, ms: number, who: { bubble: BubbleKind; bubbleUntil: number }) {
  who.bubble = kind
  who.bubbleUntil = performance.now() + ms
}

// ---------------------------------------------------------------------------
// Koreografi: baris dialog/narasi tertentu menggerakkan kucing, supaya yang diceritakan benar-benar terlihat.
type Cue = 'toys' | 'sniff' | 'meow' | 'pounce' | 'reel' | 'chocoCome' | 'nuzzle' | 'cling' | 'happy' | 'wiggle' | 'snack'
// dicocokkan per objek baris (bukan teks), karena "meong~" muncul di beberapa adegan berbeda
let cueTable: Map<unknown, Cue> | null = null
function cueOf(line: readonly [string, string]): Cue | null {
  if (!cueTable) {
    const f = STORY.mochiFound
    const t = STORY.floristThanks
    cueTable = new Map<unknown, Cue>([
      [f[0], 'toys'],
      [f[1], 'sniff'],
      [f[2], 'meow'],
      [f[3], 'pounce'],
      [f[4], 'reel'],
      [f[5], 'chocoCome'],
      [f[6], 'nuzzle'],
      [t[0], 'cling'],
      [t[1], 'happy'],
    ])
  }
  const hit = cueTable.get(line)
  if (hit) return hit
  const text = line[1]
  if (text.startsWith('Dielus pun')) return 'wiggle'
  if (text.includes('Choco & Cotton juga dapat camilan')) return 'snack'
  return null
}
const cueState = { lines: null as unknown, i: -1, name: null as Cue | null, t0: 0, jumped: false }
// dipanggil tiap frame oleh kedua kucing; efek sekali-jalan (suara, gelembung) dipicu saat baris berganti
function tickCue(now: number): { name: Cue; t: number } | null {
  const dl = useDialog.getState()
  const line = dl.lines[dl.i]
  if (dl.lines !== cueState.lines || dl.i !== cueState.i) {
    cueState.lines = dl.lines
    cueState.i = dl.i
    cueState.t0 = now
    cueState.jumped = false
    cueState.name = line ? cueOf(line) : null
    switch (cueState.name) {
      case 'sniff':
        say1('…', 1800, cotton)
        break
      case 'meow':
        meow(1.5, 0.15)
        say1('?', 1800, cotton)
        break
      case 'pounce':
        say1('!', 1000, cotton)
        break
      case 'reel':
        burst(MOCHI_HIDE[0], 0.4, MOCHI_HIDE[1])
        snd.sparkle()
        say1('!', 1600, cotton)
        break
      case 'chocoCome':
        meow(1.05, 0.1)
        say1('♥', 1600, choco)
        break
      case 'nuzzle':
        say1('♥', 3000, choco)
        say1('♥', 3000, cotton)
        meow(1.4, 0.2)
        break
      case 'cling':
        say1('♥', 2200, cotton)
        break
      case 'happy':
        cotton.jumpUntil = now + 900
        say1('♥', 1600, cotton)
        meow(1.5, 0.1)
        break
      case 'snack':
        choco.eatUntil = cotton.eatUntil = now + 2800
        say1('♥', 2800, choco)
        say1('♥', 2800, cotton)
        break
    }
  }
  return cueState.name ? { name: cueState.name, t: (now - cueState.t0) / 1000 } : null
}
// letak tiga barang kesukaan yang ditaruh di depan Cotton (antara Cotton dan pemain)
const NAP_TOYS = (() => {
  const st = [32.6, 8] // tempat pemain berdiri saat membangunkan
  const dx = st[0] - MOCHI_HIDE[0]
  const dz = st[1] - MOCHI_HIDE[1]
  const d = Math.hypot(dx, dz)
  const ux = dx / d
  const uz = dz / d
  const at = (k: number, side: number): [number, number] => [MOCHI_HIDE[0] + ux * k - uz * side, MOCHI_HIDE[1] + uz * k + ux * side]
  return { yarn: at(0.5, 0.3), fish: at(0.5, -0.3), feather: at(0.62, 0), face: Math.atan2(dx, dz) }
})()
const WAKE: Cue[] = ['sniff', 'meow', 'pounce', 'reel', 'chocoCome', 'nuzzle']

// Titik yang perlu dibidik kamera selama adegan kucing (dipakai director untuk dialog), atau null.
export function catFocus(): [number, number] | null {
  const n = cueState.name
  if (!n || !useDialog.getState().lines.length) return null
  const c = cotton.a
  const h = choco.a
  if (n === 'toys' || n === 'sniff' || n === 'meow' || n === 'pounce' || n === 'reel' || n === 'happy') return [c.x, c.z]
  if (n === 'chocoCome' || n === 'nuzzle' || n === 'snack') return [(c.x + h.x) / 2, (c.z + h.z) / 2]
  if (n === 'cling') return [(c.x + nav.pos.x) / 2, (c.z + nav.pos.z) / 2]
  return null // 'wiggle': cukup shot biasa
}

export function petChoco() {
  choco.rollUntil = performance.now() + 1700
  choco.idle = 0
  say1('♥', 1800, choco)
  burst(choco.a.x, 0.6, choco.a.z)
  meow(1.05)
  toast(`Choco: ${STORY.oyenPet[Math.floor(Math.random() * STORY.oyenPet.length)]}`)
}
export function petCotton() {
  const now = performance.now()
  const k = Math.floor(Math.random() * STORY.mochiPet.length)
  say1('♥', 1800, cotton)
  burst(cotton.a.x, 0.6, cotton.a.z)
  meow(1.35)
  // gerakannya sesuai teks: menggosok kaki / mendengkur / main benang / mengeong sambil melompat kecil
  if (k === 1) cotton.rubUntil = now + 2200
  else if (k === 2) cotton.purrUntil = now + 2400
  else if (k === 3) cotton.playUntil = now + 2600
  else cotton.jumpUntil = now + 700
  toast(`Cotton: ${STORY.mochiPet[k]}`)
}

// Ketuk kucing: kalau dekat, buka menu interaksi; kalau jauh, jalan ke dekatnya.
function tapCat(e: ThreeEvent<MouseEvent>, a: Agent, cat: CatId) {
  e.stopPropagation()
  if (e.delta > 10 || talking()) return
  const g = useGame.getState()
  if ((g.phase !== 'world' && g.phase !== 'interior') || g.overlay) return
  if (Math.hypot(nav.pos.x - a.x, nav.pos.z - a.z) < 2.4) {
    openCatMenu(cat)
    meow(cat === 'choco' ? 1.1 : 1.4, 0.15)
  } else walkTo(a.x + 0.6, a.z + 0.6)
}

const NAME: Record<CatId, string> = { choco: 'Choco', cotton: 'Cotton' }
// kedekatan bertambah; saat penuh pertama kali, muncul spanduk
function bondUp(cat: CatId, v: number) {
  const g = useGame.getState()
  const before = g.bond[cat]
  g.addBond(cat, v)
  const after = useGame.getState().bond[cat]
  if (Math.floor(after) > Math.floor(before)) {
    snd.sparkle()
    if (after >= 5) {
      showBanner(`Sahabat ${NAME[cat]}`, `${NAME[cat]} sayang banget sama kamu`, '♥')
      earn(cat)
    }
    else if (Math.floor(after) === 2) toast(`${NAME[cat]} makin akrab! trik "lompat" terbuka`, 2600)
    else if (Math.floor(after) === 4) toast(`${NAME[cat]} makin akrab! trik "guling" terbuka`, 2600)
  }
}

// Jalankan perintah dari menu kucing.
function runCat(cat: CatId, act: CatAct) {
  const now = performance.now()
  const c = cat === 'choco' ? choco : cotton
  const g = useGame.getState()
  const pitch = cat === 'choco' ? 1.05 : 1.35
  if (act === 'pet') {
    if (cat === 'choco') petChoco()
    else petCotton()
    bondUp(cat, 0.35)
  } else if (act === 'treat') {
    if (g.treats <= 0) return toast('camilannya habis. dapatkan lagi dari mancing di dermaga', 2600)
    g.addTreat(-1)
    c.eatUntil = now + 1800
    say1('♥', 2200, c)
    meow(pitch, 0.2)
    snd.pickup()
    setTimeout(() => burst(c.a.x, 0.5, c.a.z), 900)
    toast(`${NAME[cat]}: nyam nyam! (sisa camilan ${useGame.getState().treats})`, 2200)
    bondUp(cat, 1)
  } else if (act === 'play') {
    useCatMenu.setState({ busy: true })
    if (cat === 'choco') {
      // lempar bola ke depan pemain
      const fx = Math.sin(nav.heading)
      const fz = Math.cos(nav.heading)
      const p = new THREE.Vector3(nav.pos.x + fx * 3.6, 0, nav.pos.z + fz * 3.6)
      resolve(p, choco.a.scene ?? 'village', 0.2)
      choco.fetch = { phase: 'fly', t: 0, sx: nav.pos.x, sz: nav.pos.z, bx: p.x, bz: p.z }
      snd.whoosh()
      say1('!', 1200, choco)
    } else {
      cotton.playUntil = now + 3800
      say1('!', 1200, cotton)
      meow(1.5, 0.2)
      setTimeout(() => {
        useCatMenu.setState({ busy: false })
        burst(cotton.a.x, 0.5, cotton.a.z)
        toast('Cotton: (puas menerkam benang, lalu mendengkur)', 2400)
        bondUp('cotton', 0.6)
      }, 3800)
    }
  } else if (act === 'jump') {
    c.jumpUntil = now + 900
    meow(pitch * 1.1, 0.1)
    snd.pop()
    setTimeout(() => burst(c.a.x, 0.8, c.a.z), 400)
    bondUp(cat, 0.2)
  } else if (act === 'roll') {
    c.rollUntil = now + 1800
    say1('♥', 1800, c)
    snd.sparkle()
    bondUp(cat, 0.2)
  }
}
let lastCmd = 0
function pollCmd() {
  const cmd = useCatMenu.getState().cmd
  if (cmd && cmd.t !== lastCmd) {
    lastCmd = cmd.t
    runCat(cmd.cat, cmd.act)
  }
}
// tinggi lompatan (0..0.5) selama trik lompat
const hop = (until: number, now: number, dur = 900) => (now < until ? Math.sin(((until - now) / dur) * Math.PI) * 0.5 : 0)

// Choco: teman jalan. Mengikuti pemain, mengendus hati kecil, memimpin pencarian Cotton,
// tidur kalau ditinggal diam, dan berguling kalau dielus.
export function Choco({ scene }: { scene: Scene }) {
  const ref = useRef<THREE.Group>(null)
  const ball = useRef<THREE.Mesh>(null)
  const [pose, setPose] = useState<Pose>('sit')
  useFrame(({ clock }, dtRaw) => {
    const g = ref.current
    if (!g) return
    const dt = Math.min(dtRaw, 0.05)
    const now = performance.now()
    const st = useGame.getState()
    const c = choco
    const a = c.a
    if (a.scene !== scene) {
      // masuk adegan baru: muncul di belakang pemain
      const [bx, bz] = behindPlayer(0.5, 1.1)
      const p = new THREE.Vector3(bx, 0, bz)
      resolve(p, scene, 0.25)
      if (a.scene !== null || scene === 'room' || st.flags.includes('meet')) {
        a.x = p.x
        a.z = p.z
      }
      a.path = []
      a.gx = NaN
      a.scene = scene
    }
    if (c.bubble && now > c.bubbleUntil) c.bubble = null
    pollCmd()
    const pd = Math.hypot(nav.pos.x - a.x, nav.pos.z - a.z)
    // menu tertutup sendiri kalau pemain menjauh
    const menu = useCatMenu.getState()
    if (menu.cat === 'choco' && pd > 3.4 && !c.fetch) closeCatMenu()
    if (menu.cat === 'cotton' && Math.hypot(nav.pos.x - cotton.a.x, nav.pos.z - cotton.a.z) > 3.4 && now > cotton.playUntil) closeCatMenu()
    const playerMoving = nav.speed > 0.1
    let next: Pose = 'sit'
    let rest = 0
    let cuePose: Pose | null = null
    const cinematic = st.phase === 'start' || st.phase === 'intro'
    const f = c.fetch
    const b = ball.current
    if (b) b.visible = !!f
    if (f && b) {
      // main lempar bola: bola terbang → Choco mengejar → dibawa balik ke pemain
      f.t += dt
      if (f.phase === 'fly') {
        const k = Math.min(1, f.t / 0.7)
        b.position.set(f.sx + (f.bx - f.sx) * k, 0.12 + Math.sin(k * Math.PI) * 1.4, f.sz + (f.bz - f.sz) * k)
        if (k >= 1) {
          f.phase = 'chase'
          snd.pop()
        }
        a.v *= 0.9
        faceTo(a, b.position.x, b.position.z, dt)
      } else if (f.phase === 'chase') {
        b.position.set(f.bx, 0.12, f.bz)
        rest = steer(a, scene, f.bx, f.bz, dt, 5)
        if (rest < 0.35 || Math.hypot(a.x - f.bx, a.z - f.bz) < 0.4) {
          f.phase = 'back'
          meow(1.15, 0.1)
        }
        if (f.t > 9) f.phase = 'back'
      } else {
        b.position.set(a.x + Math.sin(a.heading) * 0.42, 0.32, a.z + Math.cos(a.heading) * 0.42)
        const [fx, fz] = behindPlayer(0.4, 0.9)
        rest = steer(a, scene, fx, fz, dt, 4.2)
        if (pd < 1.3) {
          c.fetch = null
          c.rollUntil = now + 1200
          say1('♥', 1800, c)
          burst(a.x, 0.6, a.z)
          meow(1.05)
          toast('Choco membawa bolanya balik! (ekornya bergoyang-goyang)', 2400)
          bondUp('choco', 0.6)
          useCatMenu.setState({ busy: false })
        }
      }
      next = a.v > 0.15 ? 'walk' : 'sit'
    } else if (now < c.eatUntil) {
      next = 'sit'
      a.v = 0
      faceTo(a, nav.pos.x, nav.pos.z, dt)
    } else if (now < c.rollUntil) {
      next = 'roll'
      a.v = 0
    } else if (cinematic) {
      a.v = 0
      next = 'sit'
      faceTo(a, nav.pos.x, nav.pos.z, dt)
    } else if (scene === 'room' && useFinale.getState().step !== 'off') {
      // finale: bangun, duduk di depan kaki kalian, ikut menatap kembang api
      const fs = useFinale.getState().step
      rest = steer(a, scene, 0, -2.25, dt, 2.6)
      if (rest < 0.2) {
        faceTo(a, 0, -8, dt)
        next = 'sit'
      }
      if (c.bubble === 'z') c.bubble = null
      if (fs === 'outro' && c.bubble !== '♥') say1('♥', 99999, c)
      else if (fs === 'show' && !c.bubble && Math.random() < dt * 0.25) say1('!', 900, c)
    } else if (scene === 'room') {
      if (c.bubble === '♥' && c.bubbleUntil > now + 60000) c.bubble = null
      if (st.gave) {
        // tidur di dekat sofa
        rest = steer(a, scene, -1.75, 1.35, dt, 2.2)
        if (rest < 0.2) {
          next = 'sleep'
          if (!c.bubble) say1('z', 99999, c)
        }
      } else {
        const [fx, fz] = behindPlayer(0.45, 0.95)
        rest = pd > 1.4 ? steer(a, scene, fx, fz, dt, pd > 3 ? 3.6 : 2.6) : steer(a, scene, a.x, a.z, dt, 0)
      }
    } else {
      // desa. Tertinggal sangat jauh (misalnya setelah puzzle): muncul lagi di belakang pemain
      if (pd > 14) {
        const [bx, bz] = behindPlayer(0.5, 1.6)
        const p = new THREE.Vector3(bx, 0, bz)
        resolve(p, scene, 0.25)
        a.x = p.x
        a.z = p.z
        a.path = []
        a.gx = NaN
        c.sniff = -1
      }
      const lead = st.mochi === 'lost' && st.flags.includes('oyen')
      const cq = tickCue(now)
      if (cq && (cq.name === 'toys' || cq.name === 'sniff' || cq.name === 'meow' || cq.name === 'pounce' || cq.name === 'reel')) {
        // ikut menonton Cotton bangun: diam di tempat, menatap Cotton
        a.v = 0
        a.path = []
        faceTo(a, cotton.a.x, cotton.a.z, dt)
        cuePose = 'sit'
      } else if (cq && (cq.name === 'chocoCome' || cq.name === 'nuzzle')) {
        // datang ke samping Cotton, lalu saling menyundul
        const dx = a.x - cotton.a.x
        const dz = a.z - cotton.a.z
        const d = Math.hypot(dx, dz) || 1
        rest = steer(a, scene, cotton.a.x + (dx / d) * 0.42, cotton.a.z + (dz / d) * 0.42, dt, 2.6)
        if (rest < 0.25) {
          a.v = 0
          faceTo(a, cotton.a.x, cotton.a.z, dt * 2)
          if (cq.name === 'nuzzle') cuePose = 'rub'
        }
      } else if (lead) {
        // pimpin ke barang kesukaan Cotton terdekat yang belum diambil, lalu ke Cotton yang tertidur
        let cx = cotton.a.x
        let cz = cotton.a.z
        let bd = Infinity
        for (const t of TOYS) {
          if (st.flags.includes(toyFlag(t.id))) continue
          const d = Math.hypot(t.at[0] - nav.pos.x, t.at[1] - nav.pos.z)
          if (d < bd) {
            bd = d
            cx = t.at[0]
            cz = t.at[1]
          }
        }
        const dx = a.x - cx
        const dz = a.z - cz
        const d = Math.hypot(dx, dz) || 1
        const gx = cx + (dx / d) * 1.3
        const gz = cz + (dz / d) * 1.3
        // tunggu hanya kalau Choco sudah lebih dulu (lebih dekat ke Cotton daripada pemain)
        const ahead = Math.hypot(a.x - cx, a.z - cz) < Math.hypot(nav.pos.x - cx, nav.pos.z - cz)
        const far = pd > 3.4 && ahead && Math.hypot(gx - a.x, gz - a.z) > 0.5
        if (far) {
          a.v *= 0.8
          faceTo(a, nav.pos.x, nav.pos.z, dt)
          if (!c.bubble) say1('?', 1200, c)
          if (Math.random() < dt * 0.25) meow(1.1, 0.1)
        } else {
          rest = steer(a, scene, gx, gz, dt, 3.2)
          if (rest < 0.3) {
            faceTo(a, cx, cz, dt)
            if (!c.bubble) say1('!', 1500, c)
          }
        }
      } else {
        // endus hati kecil di dekat pemain
        if (c.sniff < 0 && !talking() && st.flags.includes('meet')) {
          let best = -1
          let bd = 5.5
          HEARTS.forEach(([hx, hz], i) => {
            if (st.hearts.includes(i)) return
            const last = c.sniffed.get(i)
            if (last && now - last < 40000) return
            const d = Math.hypot(hx - nav.pos.x, hz - nav.pos.z)
            if (d < bd && Math.hypot(hx - a.x, hz - a.z) < 8) {
              bd = d
              best = i
            }
          })
          if (best >= 0) c.sniff = best
        }
        if (c.sniff >= 0) {
          const [hx, hz] = HEARTS[c.sniff]
          const gone = st.hearts.includes(c.sniff) || Math.hypot(hx - nav.pos.x, hz - nav.pos.z) > 7
          if (gone) {
            c.sniffed.set(c.sniff, now)
            c.sniff = -1
          } else {
            rest = steer(a, scene, hx + 0.55, hz + 0.45, dt, 3.4)
            if (rest < 0.25) {
              faceTo(a, hx, hz, dt)
              if (c.bubble !== '!') {
                say1('!', 2600, c)
                meow(1.1)
                toast(STORY.oyenSniff[Math.floor(Math.random() * STORY.oyenSniff.length)], 2200)
              }
            }
          }
        } else {
          const following = st.mochi === 'following' || st.mochi === 'home'
          // berjalan di samping pemain (bukan di belakang): tidak menumpuk di depan kamera
          const [fx, fz] = behindPlayer(following ? -1.05 : 1.0, 0.35)
          if (pd > 1.5 || (a.path.length && pd > 1.1)) rest = steer(a, scene, fx, fz, dt, pd > 4 ? 4.2 : 3.0)
          else {
            a.v *= 0.85
            faceTo(a, nav.pos.x, nav.pos.z, dt)
          }
        }
      }
    }
    if (cuePose) next = cuePose
    else if (now < c.eatUntil && !f) {
      a.v = 0
      next = 'eat'
    } else if (next !== 'roll' && next !== 'sleep' && !f) {
      if (a.v > 0.15) {
        next = 'walk'
        c.idle = 0
        if (c.bubble === 'z') c.bubble = null
      } else {
        if (!playerMoving) c.idle += dt
        else {
          c.idle = 0
          if (c.bubble === 'z') c.bubble = null
        }
        if (c.idle > 18 && scene === 'village') {
          next = 'sleep'
          if (!c.bubble) say1('z', 99999, c)
        } else if (c.idle > 6) next = 'play'
        else next = 'sit'
      }
    }
    if (next !== c.pose) {
      c.pose = next
      setPose(next)
    }
    g.position.set(a.x, hop(c.jumpUntil, now), a.z)
    g.rotation.y = a.heading + (now < c.eatUntil ? Math.sin(now / 90) * 0.06 : 0)
    void rest
    void clock
  })
  return (
    <>
      <mesh ref={ball} material={toon('#ff5b7f')} visible={false}>
        <sphereGeometry args={[0.11, 12, 10]} />
      </mesh>
      <group ref={ref} onClick={(e) => tapCat(e, choco.a, 'choco')} scale={1.4 * CAT_K}>
        <Blob size={0.6} />
        <CatBody look={OYEN} pose={pose} speed={() => Math.min(choco.a.v / 2.6, 1)} />
        <Bubble kind={() => choco.bubble} y={pose === 'sleep' ? 0.55 : 0.82} />
        {/* area ketuk yang lebih besar */}
        <mesh position={[0, 0.3, 0]} visible={false}>
          <sphereGeometry args={[0.45, 8, 6]} />
        </mesh>
      </group>
    </>
  )
}

// Cotton: kucing putih adek. Tertidur pulas di pojok taman (mochi = 'lost') sampai dibangunkan
// dengan tiga barang kesukaannya, lalu ikut menemani bersama Choco.
export function Cotton() {
  const state = useGame((s) => s.mochi)
  const ref = useRef<THREE.Group>(null)
  const yarn = useRef<THREE.Mesh>(null)
  const props = useRef<THREE.Group>(null)
  const reel = useRef<THREE.Group>(null)
  const feather = useRef<THREE.Group>(null)
  const [pose, setPose] = useState<Pose>('sit')
  const was = useRef(state)
  useFrame(({ clock }, dtRaw) => {
    const g = ref.current
    if (!g) return
    const dt = Math.min(dtRaw, 0.05)
    const now = performance.now()
    const c = cotton
    const a = c.a
    const st = useGame.getState()
    if (c.bubble && now > c.bubbleUntil) c.bubble = null
    if (!st.flags.includes('meet')) pollCmd() // Choco belum ada: perintah tetap dijalankan
    const cq = tickCue(now)
    // baru dibangunkan (dialog selesai): lompat kecil kegirangan, lalu ikut berjalan
    if (was.current === 'lost' && state !== 'lost') {
      c.jumpUntil = now + 900
      say1('♥', 1600, c)
    }
    was.current = state
    let next: Pose = 'sit'
    let wiggle = 0
    const playing = now < c.playUntil
    // barang kesukaan & gulungan film di depan Cotton selama adegan bangun
    const wakeScene = state === 'lost' && !!cq && (cq.name === 'toys' || WAKE.includes(cq.name))
    if (props.current) props.current.visible = wakeScene
    if (reel.current) reel.current.visible = state === 'lost' && !!cq && ['reel', 'chocoCome', 'nuzzle'].includes(cq.name)
    if (state === 'lost') {
      a.v = 0
      if (cq && WAKE.includes(cq.name)) {
        if (c.bubble === 'z') c.bubble = null
        const n = cq.name
        if (n === 'sniff') {
          // hidung bergerak, telinga berdiri: bangun duduk pelan-pelan
          next = cq.t < 0.9 ? 'sleep' : 'sit'
          a.heading = NAP_TOYS.face
        } else if (n === 'meow') {
          next = 'sit'
          faceTo(a, nav.pos.x, nav.pos.z, dt)
        } else if (n === 'pounce') {
          // menggeliat panjang, lalu menerkam bulu
          const [fx, fz] = NAP_TOYS.feather
          if (cq.t < 1.4) {
            next = 'stretch'
            a.heading = NAP_TOYS.face
          } else {
            if (!cueState.jumped) {
              cueState.jumped = true
              c.jumpUntil = now + 650
              meow(1.6, 0.1)
              snd.pop()
            }
            const k = THREE.MathUtils.clamp((cq.t - 1.4) / 0.6, 0, 1)
            const e = k * k * (3 - 2 * k)
            a.x = MOCHI_HIDE[0] + (fx - MOCHI_HIDE[0]) * e * 0.8
            a.z = MOCHI_HIDE[1] + (fz - MOCHI_HIDE[1]) * e * 0.8
            next = k < 1 ? 'walk' : 'play'
          }
        } else if (n === 'reel') {
          // menoleh ke tempat tidurnya: ada gulungan film
          next = 'sit'
          faceTo(a, MOCHI_HIDE[0], MOCHI_HIDE[1], dt)
        } else {
          // Choco datang, lalu saling menyundul
          next = n === 'nuzzle' && Math.hypot(choco.a.x - a.x, choco.a.z - a.z) < 0.8 ? 'rub' : 'sit'
          faceTo(a, choco.a.x, choco.a.z, dt * 2)
        }
      } else {
        // tidur melingkar di pojok semak, sesekali "z"
        a.x = MOCHI_HIDE[0]
        a.z = MOCHI_HIDE[1]
        a.heading = NAP_TOYS.face + 0.5
        next = 'sleep'
        if (!c.bubble) say1('z', 99999, c)
        // dielus: cuma menggeliat sedikit
        if (cq?.name === 'wiggle' && cq.t < 1.6) wiggle = Math.sin(cq.t * 14) * 0.12 * (1 - cq.t / 1.6)
      }
    } else if (cq?.name === 'cling') {
      // "nempel terus sama kamu": menggosok-gosok kaki pemain
      if (c.bubble === 'z') c.bubble = null
      const fx = nav.pos.x + Math.sin(nav.heading) * 0.35 + Math.cos(nav.heading) * 0.2
      const fz = nav.pos.z + Math.cos(nav.heading) * 0.35 - Math.sin(nav.heading) * 0.2
      const rest = steer(a, 'village', fx, fz, dt, 2.6)
      next = rest > 0.2 ? 'walk' : 'rub'
      if (rest <= 0.2) faceTo(a, nav.pos.x, nav.pos.z, dt)
    } else if (playing || now < c.rollUntil || now < c.eatUntil || now < c.purrUntil) {
      // main benang / guling / makan / mendengkur: diam di tempat, menghadap pemain
      a.v = 0
      if (!playing) faceTo(a, nav.pos.x, nav.pos.z, dt)
      else a.heading += Math.sin(now / 160) * dt * 4
      next = now < c.rollUntil ? 'roll' : playing ? 'play' : now < c.eatUntil ? 'eat' : 'sit'
      if (now < c.purrUntil && !playing) wiggle = Math.sin(now / 90) * 0.03 // badan bergetar halus saat mendengkur
    } else if (now < c.rubUntil) {
      // menggosokkan kepala ke kaki pemain
      const fx = nav.pos.x + Math.sin(nav.heading) * 0.35
      const fz = nav.pos.z + Math.cos(nav.heading) * 0.35
      const rest = steer(a, 'village', fx, fz, dt, 2.4)
      next = rest > 0.2 ? 'walk' : 'rub'
      if (rest <= 0.2) faceTo(a, nav.pos.x, nav.pos.z, dt)
    } else {
      if (c.bubble === 'z') c.bubble = null
      if (a.scene !== 'village') a.scene = 'village'
      const pd = Math.hypot(nav.pos.x - a.x, nav.pos.z - a.z)
      if (pd > 7) {
        const [bx, bz] = behindPlayer(0.5, 1.2)
        const p = new THREE.Vector3(bx, 0, bz)
        resolve(p, 'village', 0.25)
        a.x = p.x
        a.z = p.z
        a.path = []
      }
      const [fx, fz] = behindPlayer(0.55, 1.05)
      if (pd > 1.5 || (a.path.length && pd > 1.1)) steer(a, 'village', fx, fz, dt, pd > 4 ? 4.2 : 3.0)
      else {
        a.v *= 0.85
        faceTo(a, nav.pos.x, nav.pos.z, dt)
      }
      next = a.v > 0.15 ? 'walk' : 'sit'
    }
    if (feather.current) feather.current.rotation.z = 0.6 + (cq?.name === 'pounce' && cq.t > 1.9 ? Math.sin(now / 70) * 0.4 : 0)
    if (yarn.current) {
      const t = clock.elapsedTime
      const k = playing ? 2.4 : 1
      yarn.current.visible = playing
      yarn.current.position.set(
        Math.sin(t * 1.3 * k) * 0.12 * k,
        0.08 + (playing ? Math.abs(Math.sin(t * 6)) * 0.12 : 0),
        0.42 + Math.sin(t * 2.1 * k) * 0.05 * k,
      )
      yarn.current.rotation.x = t * 3 * k
    }
    if (next !== c.pose) {
      c.pose = next
      setPose(next)
    }
    g.position.set(a.x, hop(c.jumpUntil, now) + (playing ? Math.abs(Math.sin(now / 140)) * 0.18 : 0), a.z)
    g.rotation.y = a.heading + wiggle
  })
  if (state === 'unknown') return null
  return (
    <>
    {/* adegan bangun: tiga barang kesukaan di depan Cotton + gulungan film di tempat tidurnya */}
    <group ref={props} visible={false}>
      <group position={[NAP_TOYS.yarn[0], 0.13, NAP_TOYS.yarn[1]]} scale={0.8}>
        <ToyModel id="yarn" />
      </group>
      <group position={[NAP_TOYS.fish[0], 0.08, NAP_TOYS.fish[1]]} scale={0.8} rotation={[0, 0.8, 0]}>
        <ToyModel id="fish" />
      </group>
      <group ref={feather} position={[NAP_TOYS.feather[0], 0.06, NAP_TOYS.feather[1]]} scale={0.8} rotation={[Math.PI / 2 - 0.2, 0, 0.6]}>
        <ToyModel id="feather" />
      </group>
    </group>
    <group ref={reel} position={[MOCHI_HIDE[0], 0.11, MOCHI_HIDE[1]]} rotation={[0.3, 0.5, 0]} visible={false}>
      <mesh material={toon('#3b3440')}>
        <cylinderGeometry args={[0.13, 0.13, 0.05, 20]} />
      </mesh>
      <mesh material={toon('#c9c3cf')} position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.04, 0.04, 0.02, 12]} />
      </mesh>
      <mesh material={toon('#5b5262')} position={[0.11, 0, 0.05]} rotation={[0, 0, Math.PI / 2]}>
        <boxGeometry args={[0.03, 0.12, 0.05]} />
      </mesh>
    </group>
    <group
      ref={ref}
      scale={1.3 * CAT_K}
      onClick={(e) => {
        if (state === 'lost') return
        tapCat(e, cotton.a, 'cotton')
      }}
    >
      <Blob size={0.6} />
      <CatBody look={MOCHI} pose={pose} speed={() => Math.min(cotton.a.v / 2.6, 1)} />
      <Bubble kind={() => cotton.bubble} y={0.8} />
      <mesh ref={yarn} material={toon('#ff8fb1')} visible={false}>
        <icosahedronGeometry args={[0.08, 1]} />
      </mesh>
      <mesh position={[0, 0.3, 0]} visible={false}>
        <sphereGeometry args={[0.45, 8, 6]} />
      </mesh>
    </group>
    </>
  )
}

// Hanya di mode dev: dipakai bot tes untuk membaca posisi kucing.
if (import.meta.env.DEV) Object.assign(window, { __cats: { choco, cotton } })
