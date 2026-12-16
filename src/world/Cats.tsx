import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { earn } from '../stickers'
import { HOOKS } from '../hooks'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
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
import { catModel, type CatLook, type CatPart } from './catModel'
import { Blob, outline } from './Chibi'
import { skinRigid } from './batch'
import { announceGifts, type WearId } from '../bond'
import { progress } from '../daily'
import { wearPart } from './catWear'
import { eatSalmon, lemariOpen } from '../lemari'
import { burst } from './fx'
import { HEARTS, MOCHI_HIDE, TOYS, toyFlag, type Scene } from './layout'
import { findPath, nav, resolve, walkTo } from './nav'
import { INK_NONE, toon, toonClean } from './toon'
import { ToyModel } from './Toys'
import { hideHold as hideAt } from './Cozy'
import { BED, hasDecor, TOWER } from '../decor'

// Fase 3: Choco di puncak menara kucing (0 = di lantai, 1 = di puncak). want diisi tiap frame oleh logika tidur.
const perch = { k: 0, want: 0 }

// Kucing dari bentuk dasar. Menghadap +z saat rotation.y = 0.
export type Pose = 'sit' | 'sleep' | 'walk' | 'play' | 'roll' | 'eat' | 'stretch' | 'rub'
// Choco: kucing oren belang berkalung biru. Cotton: kucing putih berbulu tebal berkalung pink.
export const OYEN: CatLook = { fur: '#f3b467', dark: '#bd6c2c', belly: '#fff0d6', ear: '#f59a90', collar: '#4f9fe0', iris: '#e8a51e', stripes: true, socks: true }
export const MOCHI: CatLook = { fur: '#e8eeff', dark: '#d3daee', belly: '#eff3ff', ear: '#f7a3ad', collar: '#ff7fa8', iris: '#3f9fe2', fluffy: true }

// skala kucing terhadap tokoh (±1.3 m): mengikuti konsep #3, kucing duduk ±58% tinggi tokoh supaya
// Choco & Cotton terbaca jelas di sampingnya (dulu setinggi lutut dan hilang di balik gaun)
const CAT_SCALE = { choco: 1.12, cotton: 1.08 }

// Fase 2 (A1): kucing hidup menoleh & mendongak ke kepala pemain (dulu tatapannya lurus ke bawah)
const GAZE_POSES: Pose[] = ['sit', 'walk', 'play']
const gazeTmp = new THREE.Vector3()
function CatBody({ look, pose, speed, wear = null, gaze = false }: { look: CatLook; pose: Pose; speed: () => number; wear?: WearId | null; gaze?: boolean }) {
  const gz = useRef({ yaw: 0, pitch: 0 })
  const tail = useRef<(THREE.Group | null)[]>([])
  const head = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  const legs = useRef<(THREE.Group | null)[]>([])
  const eyes = useRef<THREE.Group>(null)
  const ph = useRef(Math.random() * 10)
  const sleep = pose === 'sleep'
  const sit = pose === 'sit' || pose === 'play' || pose === 'eat'
  const m = catModel(look, sleep ? 'sleep' : sit ? 'sit' : 'stand')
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
      // tatapan: arah kepala pemain dalam ruang badan kucing, dibatasi supaya leher tidak terpelintir
      let yaw = 0
      let pitch = 0
      if (gaze && body.current && GAZE_POSES.includes(pose)) {
        const hp = m.headPos
        body.current.worldToLocal(gazeTmp.set(nav.pos.x, nav.pos.y + 1.05, nav.pos.z))
        const dx = gazeTmp.x - hp[0]
        const dy = gazeTmp.y - hp[1]
        const dz = gazeTmp.z - hp[2]
        const flat = Math.hypot(dx, dz)
        const raw = Math.atan2(dx, dz)
        // pemain di belakang / jauh → kembali lurus pelan-pelan
        const k = THREE.MathUtils.clamp((2.2 - Math.abs(raw)) / 0.6, 0, 1) * THREE.MathUtils.clamp((7 - flat) / 2, 0, 1)
        yaw = THREE.MathUtils.clamp(raw, -0.85, 0.85) * k * (pose === 'walk' ? 0.5 : 1)
        pitch = THREE.MathUtils.clamp(-Math.atan2(dy, Math.max(flat, 0.3)), -0.55, 0.1) * k * (pose === 'play' ? 0.4 : 1)
      }
      const e = 1 - Math.exp(-4 * dt)
      gz.current.yaw += (yaw - gz.current.yaw) * e
      gz.current.pitch += (pitch - gz.current.pitch) * e
      head.current.rotation.order = 'YXZ'
      head.current.rotation.y = gz.current.yaw
      head.current.rotation.x += gz.current.pitch
    }
    if (eyes.current) eyes.current.scale.y = sleep ? 0.12 : (t + (look.fluffy ? 1.7 : 0)) % 4 < 0.12 ? 0.1 : 1
  })
  // ekor tegak saat menggosok/menggeliat (senang)
  const segs = pose === 'rub' || pose === 'stretch' ? [2.75, 0.15, 0.1, -0.35] : m.tailAngles
  // badan, kaki, kepala & ruas ekor digambar sebagai satu kulit (bulu) + satu garis tepi; mata & kumis tetap sendiri
  useLayoutEffect(() => {
    const root = roll.current!
    const skin = skinRigid(root, m, new THREE.Sphere(new THREE.Vector3(0, 0.3, 0), 0.75), (x) => x.material === eyeMaterial() || !!x.userData.wear)
    for (const s of skin.sources) s.visible = false
    root.add(...skin.meshes)
    return () => {
      root.remove(...skin.meshes)
      for (const s of skin.sources) s.visible = true
      skin.dispose()
    }
  }, [m])
  let tailNode: React.ReactNode = null
  for (let i = segs.length - 1; i >= 0; i--) {
    tailNode = (
      <group ref={(g) => void (tail.current[i] = g)} rotation={[segs[i], 0, 0]}>
        <CatMesh part={m.tail[i]} />
        {tailNode && <group position={[0, -0.09, 0]}>{tailNode}</group>}
      </group>
    )
  }
  return (
    <group ref={roll}>
      <group ref={body}>
        <CatMesh part={m.body} shadow />
        {m.legs.map((l, i) => (
          <group key={i} ref={(g) => void (legs.current[i] = g)} position={m.legPos[i]}>
            <CatMesh part={l} />
          </group>
        ))}
        <group ref={head} position={m.headPos} rotation={[0, sleep ? 0.4 : 0, sleep ? 0.5 : 0]}>
          <CatMesh part={m.head} shadow />
          {/* hadiah bond: hanya ada kalau dipakaikan pemain */}
          {wear && <mesh geometry={wearPart(wear).g} material={furMaterial()} userData={WEAR} castShadow raycast={noRay} />}
          {wear && wearPart(wear).ink && <mesh geometry={wearPart(wear).ink} material={outline()} userData={WEAR} raycast={noRay} />}
          <mesh geometry={m.whiskers} material={whiskerMaterial()} renderOrder={1} raycast={noRay} />
          <group ref={eyes} position={[0, 0.005, 0.146]}>
            <mesh geometry={m.eyes.g} material={eyeMaterial()} />
          </group>
        </group>
        <group position={m.tailPos}>{tailNode}</group>
      </group>
    </group>
  )
}

// satu bagian kucing = mesh berwarna per-verteks + garis tepi (hull) tanpa bayangan
let furMat: THREE.MeshToonMaterial | null = null
function furMaterial() {
  if (furMat) return furMat
  furMat = toonClean('#ffffff').clone()
  furMat.vertexColors = true
  furMat.userData.noCrease = true // sudah punya hull; pass layar cukup menandai siluet luarnya
  return furMat
}
let eyeMat: THREE.MeshBasicMaterial | null = null
const eyeMaterial = () => (eyeMat ??= new THREE.MeshBasicMaterial({ vertexColors: true }))
let whiskerMat: THREE.MeshBasicMaterial | null = null
const whiskerMaterial = () => (whiskerMat ??= new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, opacity: 0.8 }))
const noRay = () => null
const WEAR = { wear: true } // tidak ikut digabung ke kulit kucing
function CatMesh({ part, shadow = false }: { part: CatPart; shadow?: boolean }) {
  return (
    <>
      <mesh geometry={part.g} material={furMaterial()} castShadow={shadow} />
      {part.ink && <mesh geometry={part.ink} material={outline()} raycast={noRay} />}
    </>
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
      <Blob size={0.66} h={0.5} />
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
  useMemo(() => {
    for (const m of [mat, ...zMats]) {
      m.blendSrc = THREE.SrcAlphaFactor
      m.blendDst = THREE.OneMinusSrcAlphaFactor
      m.blendSrcAlpha = THREE.ZeroFactor
      m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor
    }
  }, [mat, zMats])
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
    // alpha layar dibuat 0 di balik balon = pass garis tepi tidak menggambar garis benda di belakangnya
    // (hanya saat pass itu jalan; mode ringan menggambar langsung ke kanvas)
    const masked = INK_NONE.value === 0
    for (const m of [mat, ...zMats]) m.blending = masked ? THREE.CustomBlending : THREE.NormalBlending
    const t = clock.elapsedTime
    sp.position.y = y + Math.sin(t * 3) * 0.04
    const pop = k === '!' || k === '♥' ? 1 + Math.max(0, Math.sin(t * 6)) * 0.08 : 1
    sp.scale.setScalar(0.36 * pop)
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

// Pemain berhenti: kucing menyusul lalu duduk mengapit pemain, sedikit di depannya & menoleh ke arah
// yang sama (komposisi konsep #3), bukan menumpuk di belakang gaun. Mengembalikan true kalau sedang
// ditangani di sini; false = pemain berjalan, pakai logika ikut biasa.
// Desa: dilihat dari depan, Choco di kiri & Cotton di kanan (persis konsep). Rumah: sisi dibalik,
// mengikuti titik masuknya di pintu supaya tidak terdorong ke dinding.
const SIDE = { village: { choco: -1, cotton: 1 }, room: { choco: 1, cotton: -1 } }
const spot = new THREE.Vector3()
function sitBeside(a: Agent, scene: Scene, who: CatId, dt: number) {
  if (nav.speed > 0.1) return false
  const [x, z] = behindPlayer(SIDE[scene][who] * 0.84, -0.22)
  spot.set(x, 0, z)
  resolve(spot, scene, 0.22)
  const d = Math.hypot(spot.x - a.x, spot.z - a.z)
  if (d > 0.3 || (a.path.length && d > 0.1)) steer(a, scene, spot.x, spot.z, dt, d > 3 ? 4 : 2.4)
  else {
    a.v *= 0.8
    a.path = []
    faceTo(a, nav.pos.x + Math.sin(nav.heading) * 1.15, nav.pos.z + Math.cos(nav.heading) * 1.15, dt)
  }
  return true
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
  // finale berjalan (lampu padam, kembang api): kucing hanya ikut menonton, tidak bisa diajak main
  if (useFinale.getState().step !== 'off') return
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
  announceGifts(cat, g.bondMax[cat], useGame.getState().bondMax[cat])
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
    progress('camilan')
    c.eatUntil = now + 1800
    say1('♥', 2200, c)
    meow(pitch, 0.2)
    snd.pickup()
    setTimeout(() => burst(c.a.x, 0.5, c.a.z), 900)
    toast(`${NAME[cat]}: nyam nyam! (sisa camilan ${useGame.getState().treats})`, 2200)
    bondUp(cat, 1)
  } else if (act === 'salmon') {
    // Fase 5b: camilan salmon dari lemari. Kucing senang (makan + ♥ + dengkur) TANPA bondUp: bond tidak bisa dibeli.
    if (!eatSalmon()) return toast('salmonnya habis. bisa dibeli lagi di lemari', 2400)
    c.eatUntil = now + 2200
    say1('♥', 2400, c)
    meow(pitch * 0.95, 0.25)
    snd.pickup()
    setTimeout(() => burst(c.a.x, 0.5, c.a.z), 900)
    toast(`${NAME[cat]}: nyam salmon! (sisa ${useGame.getState().lemari.salmon})`, 2200)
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
        progress('main')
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
  const wear = useGame((s) => s.wear.choco)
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
      // main lempar bola tidak dibawa ke adegan lain (bolanya tertinggal di adegan lama): batalkan,
      // dan lepaskan kunci menu supaya tombol main tidak macet "sibuk"
      if (a.scene !== null) {
        c.fetch = null
        cotton.playUntil = 0
        const m = useCatMenu.getState()
        if (m.busy || m.cat) useCatMenu.setState({ busy: false, cat: null })
      }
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
          progress('main')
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
    } else if (hideAt('choco')) {
      // petak umpet (Fase 2 C2): duduk diam di tempat sembunyi sampai ditemukan
      const [hx, hz] = hideAt('choco')!
      a.x = hx
      a.z = hz
      a.v = 0
      a.path = []
      next = 'sit'
      faceTo(a, nav.pos.x, nav.pos.z, dt)
    } else if (scene === 'room' && lemariOpen()) {
      // Fase 5b lemari: duduk di samping kanan Putri (tidak menutupi gaun di bidikan kamera dekat)
      rest = steer(a, scene, nav.pos.x + 0.95, nav.pos.z + 0.2, dt, 2.4)
      if (rest < 0.2) {
        faceTo(a, nav.pos.x + 0.6, nav.pos.z + 3, dt)
        next = 'sit'
      }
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
        // tidur di kasurnya dekat sofa; Fase 3: kalau ada menara kucing, naik & tidur di puncaknya
        const tower = hasDecor('menara')
        rest = tower ? steer(a, scene, TOWER.x + 0.8, TOWER.z + 0.15, dt, 2.2) : steer(a, scene, BED.x, BED.z, dt, 2.2)
        if (rest < 0.2) {
          next = 'sleep'
          if (!c.bubble) say1('z', 99999, c)
          if (tower) perch.want = 1
        }
      } else {
        const [fx, fz] = behindPlayer(0.45, 0.95)
        if (!sitBeside(a, scene, 'choco', dt)) rest = pd > 1.4 ? steer(a, scene, fx, fz, dt, pd > 3 ? 3.6 : 2.6) : steer(a, scene, a.x, a.z, dt, 0)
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
        rest = steer(a, scene, cotton.a.x + (dx / d) * 0.56, cotton.a.z + (dz / d) * 0.56, dt, 2.6)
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
          // berjalan di samping pemain (bukan di belakang): tidak menumpuk di depan kamera.
          const [fx, fz] = behindPlayer(SIDE.village.choco, 0.35)
          if (sitBeside(a, scene, 'choco', dt)) rest = 0
          else if (pd > 1.5 || (a.path.length && pd > 1.1)) rest = steer(a, scene, fx, fz, dt, pd > 4 ? 4.2 : 3.0)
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
    // menara kucing: melompat pelan ke puncak (k 0→1), turun lagi begitu ada yang lain
    perch.k += ((perch.want && nav.scene === 'room' ? 1 : 0) - perch.k) * (1 - Math.exp(-3 * dt))
    perch.want = 0
    const pk = THREE.MathUtils.smoothstep(perch.k, 0, 1)
    g.position.set(a.x + (TOWER.x - a.x) * pk, hop(c.jumpUntil, now) + TOWER.top * pk + Math.sin(pk * Math.PI) * 0.25, a.z + (TOWER.z - a.z) * pk)
    g.rotation.y = a.heading + (now < c.eatUntil ? Math.sin(now / 90) * 0.06 : 0)
    void rest
    void clock
  })
  return (
    <>
      <mesh ref={ball} material={toon('#ff5b7f')} visible={false}>
        <sphereGeometry args={[0.11, 12, 10]} />
      </mesh>
      <group ref={ref} onClick={(e) => tapCat(e, choco.a, 'choco')} scale={CAT_SCALE.choco}>
        <Blob size={0.66} h={0.5} />
        <CatBody look={OYEN} pose={pose} speed={() => Math.min(choco.a.v / 2.6, 1)} wear={wear} gaze />
        <Bubble kind={() => choco.bubble} y={pose === 'sleep' ? 0.58 : 0.98} />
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
export function Cotton({ scene }: { scene: Scene }) {
  const state = useGame((s) => s.mochi)
  // di dalam rumah Cotton hanya ada kalau sudah ikut menemani (bukan saat masih tidur di taman)
  const shown = scene === 'village' ? state !== 'unknown' : state === 'following' || state === 'home'
  const ref = useRef<THREE.Group>(null)
  const yarn = useRef<THREE.Mesh>(null)
  const props = useRef<THREE.Group>(null)
  const reel = useRef<THREE.Group>(null)
  const feather = useRef<THREE.Group>(null)
  const [pose, setPose] = useState<Pose>('sit')
  const was = useRef(state)
  const wear = useGame((s) => s.wear.cotton)
  useFrame(({ clock }, dtRaw) => {
    const g = ref.current
    if (!g) return
    const dt = Math.min(dtRaw, 0.05)
    const now = performance.now()
    const c = cotton
    const a = c.a
    const st = useGame.getState()
    if (a.scene !== scene) {
      // pindah adegan: kalau sedang ikut menemani, muncul di dekat pemain (sisi seberang Choco).
      // Di rumah kamera menghadap pemain dari arah pintu: "belakang pemain" = tepi bawah layar
      // (Cotton terpotong), jadi di sana muncul di samping & sedikit di depan pemain.
      if (st.mochi === 'following' || st.mochi === 'home') {
        const [bx, bz] = scene === 'room' ? behindPlayer(-0.6, -0.25) : behindPlayer(0.8, 1.2)
        const p = new THREE.Vector3(bx, 0, bz)
        resolve(p, scene, 0.25)
        a.x = p.x
        a.z = p.z
        a.v = 0
      }
      a.path = []
      a.gx = NaN
      // main benang / menggosok kaki tidak berlanjut di adegan baru
      c.playUntil = 0
      c.rubUntil = 0
      a.scene = scene
    }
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
          next = n === 'nuzzle' && Math.hypot(choco.a.x - a.x, choco.a.z - a.z) < 0.95 ? 'rub' : 'sit'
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
    } else if (state === 'home' && hideAt('cotton')) {
      const [hx, hz] = hideAt('cotton')!
      a.x = hx
      a.z = hz
      a.v = 0
      a.path = []
      next = 'sit'
      faceTo(a, nav.pos.x, nav.pos.z, dt)
    } else if (scene === 'room' && lemariOpen()) {
      // Fase 5b lemari: duduk di samping kanan Choco (kedalaman sama; titik di belakangnya terhalang panggung). Didahulukan dari "cling"/gosok kaki
      // supaya Cotton tidak duduk di depan kaki Putri dan menutupi gaun di bidikan kamera dekat.
      const rest = steer(a, scene, nav.pos.x + 1.75, nav.pos.z + 0.15, dt, 2.4)
      if (rest < 0.2) faceTo(a, nav.pos.x + 0.6, nav.pos.z + 3, dt)
      next = a.v > 0.15 ? 'walk' : 'sit'
    } else if (cq?.name === 'cling') {
      // "nempel terus sama kamu": menggosok-gosok kaki pemain
      if (c.bubble === 'z') c.bubble = null
      const fx = nav.pos.x + Math.sin(nav.heading) * 0.35 + Math.cos(nav.heading) * 0.2
      const fz = nav.pos.z + Math.cos(nav.heading) * 0.35 - Math.sin(nav.heading) * 0.2
      const rest = steer(a, scene, fx, fz, dt, 2.6)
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
      const rest = steer(a, scene, fx, fz, dt, 2.4)
      next = rest > 0.2 ? 'walk' : 'rub'
      if (rest <= 0.2) faceTo(a, nav.pos.x, nav.pos.z, dt)
    } else if (scene === 'room' && useFinale.getState().step !== 'off') {
      // finale: duduk di samping Choco (Choco di 0,-2.25), ikut menatap layar/kembang api
      // dan bereaksi seperti Choco: "!" sesekali saat kembang api, hati saat penutup
      const fs = useFinale.getState().step
      if (c.bubble === 'z') c.bubble = null
      if (fs === 'outro' && c.bubble !== '♥') say1('♥', 99999, c)
      else if (fs === 'show' && !c.bubble && Math.random() < dt * 0.25) say1('!', 900, c)
      const rest = steer(a, scene, -0.85, -2.2, dt, 2.4)
      if (rest < 0.2) faceTo(a, -0.3, -8, dt)
      next = a.v > 0.15 ? 'walk' : 'sit'
    } else if (scene === 'room' && st.gave) {
      // hati "selamanya" dari penutup finale dilepas dulu, baru tidur
      if (c.bubble === '♥' && c.bubbleUntil > now + 60000) c.bubble = null
      // sesudah hadiah diberikan: tidur melingkar di samping kasur Choco (Fase 3: Choco di menara → Cotton di kasur)
      const rest = hasDecor('menara') ? steer(a, scene, BED.x, BED.z, dt, 2.2) : steer(a, scene, -2.45, 1.85, dt, 2.2)
      if (rest < 0.2) {
        next = 'sleep'
        if (!c.bubble) say1('z', 99999, c)
      } else next = a.v > 0.15 ? 'walk' : 'sit'
    } else {
      if (c.bubble === 'z') c.bubble = null
      if (c.bubble === '♥' && c.bubbleUntil > now + 60000) c.bubble = null
      const pd = Math.hypot(nav.pos.x - a.x, nav.pos.z - a.z)
      // sisi jalan Cotton: selalu seberang Choco, di desa maupun di rumah
      const side = SIDE[scene].cotton * (scene === 'room' ? 0.5 : 0.9)
      if (pd > 7) {
        // tertinggal jauh: muncul lagi di sisi jalannya sendiri (seberang Choco), bukan di sisi Choco
        const [bx, bz] = behindPlayer(side, 1.2)
        const p = new THREE.Vector3(bx, 0, bz)
        resolve(p, scene, 0.25)
        a.x = p.x
        a.z = p.z
        a.path = []
      }
      // di rumah Choco berjalan di sisi kanan-belakang pemain: Cotton di sisi kiri supaya tidak menumpuk
      const [fx, fz] = behindPlayer(side, scene === 'room' ? 1.05 : 0.45)
      if (sitBeside(a, scene, 'cotton', dt)) {
        // sudah duduk mengapit pemain
      } else if (pd > 1.5 || (a.path.length && pd > 1.1)) steer(a, scene, fx, fz, dt, pd > 4 ? 4.2 : 3.0)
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
  if (!shown) return null
  return (
    <>
    {/* adegan bangun (hanya di taman): tiga barang kesukaan di depan Cotton + gulungan film di tempat tidurnya */}
    {scene === 'village' && (
    <>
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
    </>
    )}
    <group
      ref={ref}
      scale={CAT_SCALE.cotton}
      onClick={(e) => {
        if (state === 'lost') return
        tapCat(e, cotton.a, 'cotton')
      }}
    >
      <Blob size={0.66} h={0.5} />
      <CatBody look={MOCHI} pose={pose} speed={() => Math.min(cotton.a.v / 2.6, 1)} wear={wear} gaze />
      <Bubble kind={() => cotton.bubble} y={0.98} />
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
if (HOOKS) Object.assign(window, { __cats: { choco, cotton } })
