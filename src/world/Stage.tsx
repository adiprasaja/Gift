import { Canvas, useFrame, useStore, useThree, type ThreeEvent } from '@react-three/fiber'
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { HOOKS } from '../hooks'
import { installBoxCull, shadowOnlyPass } from './batch'
import { perfOpt, shadowView, sunShadow } from './cull'
import { LOOKS } from '../content'
import { useGame, type Phase } from '../store'
import { talking, useDialog } from '../dialog'
import { interact, spotLive, spotMarked } from './actions'
import { groundUnderRay } from './bend'
import { audioWorld, snd } from '../audio'
import { Fx } from './Fx'
import { camShake } from './fx'
import { Bouquet } from './Flowers'
import { Bursts, Pickups } from './Pickups'
import { Butterflies, Clouds, Dust, JumpingFish, NightSparkles, Petals, Sea, Sky } from './Ambient'
import { Chibi, holdLook } from './Chibi'
import { umbrellaOn, useHerLook } from './outfit'
import { Payung } from './Payung'
import { useLemari } from '../lemari'
import Distant from './Distant'
import { choco, Choco, Cotton } from './Cats'
import { earn } from '../stickers'
import { cue, dim, input, PROLOGUE_SECONDS, useFinale, usePrologue, useShot, useTheater } from '../theater'
import { direct, FINALE_PAIR, regionShot, speakerAt } from './director'
import { showBanner } from '../banner'
import { daytime, mix3, num3, tickDaytime } from './daytime'
import Interior from './Interior'
import { TREES, BRIDGE, COTTAGES, cottageBox, HILL, SHOP, STAGE_OFF, WINDMILL, where, SOUTH_BRIDGE, REST, findPath, JUMP_TIME, jumpY, PIER, LAYOUT, nav, NEAR_DIST, placePlayer, resolve, SEATS, warmNav, useNear, walkTo, type Scene, type Spot } from './nav'
import { PAINT, toon } from './toon'
import Village, { GardenZone, PierZone } from './Village'
import { Zone } from './zones'
import Cemara, { CemaraProxy } from './Cemara'
import Kincir, { KincirProxy } from './Kincir'
import { Weather, weatherK } from './Weather'
import { LapakStall } from './LapakStall'
import { Festival } from './Festival'
import Beach from './Beach'
import { Post } from './Post'
import { useReady } from './ready'
import { maybeHidden } from './occlusion'
import { fallbackToLite, LITE, TOUCH } from './quality'
import { shadowSize, tier, useTier } from './tier'
import { Challenges } from './Challenges'
import { Cozy } from './Cozy'
import { DeliveryBox } from './Delivery'
import { FavFrame, HomeDecor } from './Decor'
import { PhotoMode } from './Photo'
import Secrets from './Secrets'
import Life from './Life'
import { useCh } from './chState'
import { usePause } from '../settings'
import { Waypoint } from './Waypoint'
import { live, PLACE_NAME } from './objective'
import { dropToko, useToko } from './tokoView'
// adegan Toko Bunga dimuat malas: bundle desa tidak bertambah
const TokoWorld = lazy(() => import('./Toko'))

// jalan santai (tanpa lari): dunia lebih luas terasa sebagai perjalanan
const SPEED = 2.15
// Tone mapping "Neutral" (Khronos PBR Neutral), bukan ACES: ACES menggeser hue & memudarkan warna
// jenuh (hijau → kuning kusam, pink → salem). Neutral menjaga warna cel tetap bersih & jenuh,
// highlight lampu tetap meluruh lembut.
const TONE_MAPPING = THREE.NeutralToneMapping
const TONE_EXPOSURE = 1.0
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches

export const sceneOf = (p: Phase): Scene => (p === 'interior' || p === 'conclusion' ? 'room' : 'village')
const canWalk = (p: Phase, overlay: unknown) => (p === 'world' || p === 'interior') && !overlay && !talking() && !useLemari.getState().on && useTheater.getState().stage === 'idle' && useFinale.getState().step === 'off'

function angleLerp(a: number, b: number, k: number) {
  const d = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI
  return a + d * k
}

const breathK = { v: 0 }
const finRoute = { t0: -1, pts: [] as [number, number][] }

function startJump() {
  nav.jumpT = 0
  snd.hop()
  const g = useGame.getState()
  const jumps = g.stats.jumps + 1
  g.stat({ jumps })
  if (jumps >= 30) earn('bunny')
  // Choco ikut melompat kalau dekat
  if (Math.hypot(choco.a.x - nav.pos.x, choco.a.z - nav.pos.z) < 2.6 && choco.jumpUntil < performance.now()) setTimeout(() => (choco.jumpUntil = performance.now() + 650), 120)
}
// posisi pemain untuk efek stiker (stickers.ts tidak mengimpor three.js)
Object.assign(window, { __navPos: nav.pos, __input: input })

// Gerak pemain: keyboard, joystick (geser jari), atau jalan ke titik yang diketuk.
// di atas papan kayu (jembatan timur, jembatan selatan, panggung istirahat): langkah berbunyi kayu
function onBoards() {
  if (nav.scene !== 'village') return false
  const { x, z } = nav.pos
  if (x > BRIDGE.x0 && x < BRIDGE.x1 && Math.abs(z - BRIDGE.z) < 1.2) return true
  if (z > SOUTH_BRIDGE.z0 + 0.6 && z < SOUTH_BRIDGE.z1 - 0.3 && Math.abs(x) < 1.1) return true
  return x > REST.x0 && x < REST.x1 && z > REST.z0 && z < REST.z1
}
// permukaan di bawah kaki (bunyi langkah)
function surface(): 'wood' | 'grass' | 'sand' {
  if (nav.scene === 'room' || onBoards()) return 'wood'
  const { x, z } = nav.pos
  if (x > PIER.x0 && x < PIER.x1 && Math.abs(z - PIER.z) < 1) return 'wood'
  if (z > 24.2 && x < 17.2) return 'sand'
  return 'grass'
}

const moveDir = new THREE.Vector2()
function Mover() {
  const lastNear = useRef<string | null>(null)
  const stepAcc = useRef(0)
  const prev = useMemo(() => new THREE.Vector3(), [])
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const g = useGame.getState()
    const walk = canWalk(g.phase, g.overlay)
    const dir = moveDir.set(0, 0)
    // sedang nonton: pemain duduk di kursi kiri sofa, menghadap layar
    if (nav.scene === 'room' && useTheater.getState().stage !== 'idle') {
      nav.pos.set(SEATS[0][0], 0, SEATS[0][1])
      nav.heading = Math.PI
      nav.target = null
      nav.path = []
      nav.pending = null
      nav.speed = 0
    }
    // finale: berdiri di tengah karpet di samping Galih
    const fin = useFinale.getState().step
    if (nav.scene === 'room' && fin !== 'off') {
      // jalan ke samping Galih lewat jalur yang menghindari perabot
      const t0 = useFinale.getState().t0
      if (finRoute.t0 !== t0 && fin === 'dim') {
        finRoute.t0 = t0
        finRoute.pts = findPath('room', nav.pos.clone(), new THREE.Vector3(FINALE_PAIR.her[0], 0, FINALE_PAIR.her[1])).map((v) => [v.x, v.z] as [number, number])
        finRoute.pts.push(FINALE_PAIR.her)
      }
      while (finRoute.pts.length > 1 && Math.hypot(finRoute.pts[0][0] - nav.pos.x, finRoute.pts[0][1] - nav.pos.z) < 0.12) finRoute.pts.shift()
      const [fx, fz] = finRoute.pts[0] ?? FINALE_PAIR.her
      const d = Math.hypot(fx - nav.pos.x, fz - nav.pos.z)
      if (d > 0.05) {
        const step = Math.min(d, SPEED * 0.8 * dt)
        nav.pos.x += ((fx - nav.pos.x) / d) * step
        nav.pos.z += ((fz - nav.pos.z) / d) * step
        nav.heading = angleLerp(nav.heading, Math.atan2(fx - nav.pos.x, fz - nav.pos.z), 1 - Math.exp(-10 * dt))
        nav.speed = 0.6
      } else {
        nav.speed += (0 - nav.speed) * (1 - Math.exp(-10 * dt))
        nav.heading = angleLerp(nav.heading, fin === 'talk' || fin === 'outro' ? Math.PI / 2 : Math.PI, 1 - Math.exp(-4 * dt))
      }
      nav.target = null
      nav.path = []
      nav.pending = null
      return
    }
    if (walk) {
      const k = nav.keys
      if (k.has('ArrowLeft') || k.has('a')) dir.x -= 1
      if (k.has('ArrowRight') || k.has('d')) dir.x += 1
      if (k.has('ArrowUp') || k.has('w')) dir.y -= 1
      if (k.has('ArrowDown') || k.has('s')) dir.y += 1
      if (dir.lengthSq() === 0 && nav.stick.lengthSq() > 0.01) dir.copy(nav.stick)
      // Fase 4: duduk di bangku → berdiri lagi begitu ada gerakan (joystick/tombol/ketuk tanah)
      if (nav.sit && (dir.lengthSq() > 0 || nav.target || nav.jumpReq || g.overlay)) nav.sit = false
      if (nav.sit) nav.speed = 0
      if (dir.lengthSq() > 0) {
        // arah layar → arah dunia, relatif terhadap kamera yang bisa berputar
        const cy = Math.cos(nav.camYaw)
        const sy = Math.sin(nav.camYaw)
        dir.set(dir.x * cy + dir.y * sy, -dir.x * sy + dir.y * cy)
        nav.target = null
        nav.path = []
        nav.pending = null
      } else if (nav.target) {
        // ikuti titik jalan; lewati titik yang sudah tercapai
        while (nav.path.length > 1 && Math.hypot(nav.path[0].x - nav.pos.x, nav.path[0].z - nav.pos.z) < 0.2) nav.path.shift()
        const wp = nav.path[0] ?? nav.target
        dir.set(wp.x - nav.pos.x, wp.z - nav.pos.z)
        const last = nav.path.length <= 1
        const d = last ? Math.hypot(nav.target.x - nav.pos.x, nav.target.z - nav.pos.z) : dir.length()
        if (last && d < 0.12) {
          nav.target = null
          nav.path = []
          const p = nav.pending
          nav.pending = null
          if (p) {
            const spot = LAYOUT[nav.scene].spots.find((s) => s.id === p)
            if (spot) nav.heading = spot.face
            interact(p)
          }
          dir.set(0, 0)
        } else if (last && d < 0.5) dir.multiplyScalar(Math.max(d / 0.5, 0.4) / dir.length())
        else dir.normalize()
      }
    }
    const len = Math.min(dir.length(), 1)
    nav.sprint = 0 // tidak ada lari: karakter selalu berjalan
    // lompat (Spasi / tombol ⤴)
    if (input.jump) {
      input.jump = false
      nav.jumpReq = true
    }
    // buffer: tekan sedikit sebelum mendarat tetap terhitung (lompat beruntun terasa responsif)
    if (nav.jumpReq) {
      if (walk && nav.jumpT < 0) {
        nav.jumpReq = false
        startJump()
      } else if (!walk || nav.jumpT < JUMP_TIME - 0.18) nav.jumpReq = false
    }
    if (nav.jumpT >= 0) {
      nav.jumpT += dt
      if (nav.jumpT >= JUMP_TIME) {
        nav.jumpT = -1
        nav.puff++
        snd.land(surface())
        // mendarat di jembatan / dermaga: cipratan kecil
        const onBridge = onBoards()
        const onPier = nav.scene === 'village' && nav.pos.x > PIER.x0 && nav.pos.x < PIER.x1 && Math.abs(nav.pos.z - PIER.z) < 1
        if (onBridge || onPier) snd.splash()
      }
    }
    prev.copy(nav.pos)
    if (len > 0.01) {
      dir.normalize().multiplyScalar(len * SPEED * (nav.ride ? 2.3 : 1) * dt)
      nav.pos.x += dir.x
      nav.pos.z += dir.y
      resolve(nav.pos, nav.scene)
      nav.heading = angleLerp(nav.heading, Math.atan2(dir.x, dir.y), 1 - Math.exp(-9 * dt)) // berbelok lebih halus
      // kalau tertahan penghalang terlalu lama, berhenti (dan tetap periksa kalau spotnya sudah dekat)
      const moved = prev.distanceTo(nav.pos)
      // langkah kaki: kayu di dalam rumah & jembatan, rumput di luar
      stepAcc.current += moved
      if (stepAcc.current > 0.5) {
        stepAcc.current = 0
        snd.step(surface())
      }
      if (nav.target && moved < SPEED * dt * 0.15) {
        nav.stuck += dt
        if (nav.stuck > 0.6) {
          const p = nav.pending
          const spot = p && LAYOUT[nav.scene].spots.find((s) => s.id === p)
          nav.target = null
          nav.path = []
          nav.pending = null
          if (spot && Math.hypot(nav.pos.x - spot.at[0], nav.pos.z - spot.at[1]) < NEAR_DIST + 0.6) interact(spot.id)
        }
      } else nav.stuck = 0
    }
    const goal = len > 0.01 ? len : 0
    nav.speed += (goal - nav.speed) * (1 - Math.exp(-12 * dt))

    // spot terdekat untuk tombol "periksa"
    let near: string | null = null
    if (walk) {
      let best = NEAR_DIST
      for (const s of LAYOUT[nav.scene].spots) {
        if (!spotLive(s.id, g) && s.id !== 'house') continue
        const d = Math.min(Math.hypot(nav.pos.x - s.stand[0], nav.pos.z - s.stand[1]), Math.hypot(nav.pos.x - s.at[0], nav.pos.z - s.at[1]))
        if (d < best) {
          best = d
          near = s.id
        }
      }
    }
    if (near !== lastNear.current) {
      lastNear.current = near
      useNear.setState({ near: near as never })
    }
  }, -1)
  return null
}

export const SEAT_Y = 0.16
const seated = () => nav.scene === 'room' && useTheater.getState().stage !== 'idle'

// Lampu ruangan meredup saat film akan diputar.
export const dimOf = () => (useTheater.getState().stage !== 'idle' || useFinale.getState().step !== 'off' ? 1 : 0)
const dimNow = dim
const MOON = new THREE.Color('#8f7dff')
const CLOUD_SKY = new THREE.Color('#dfe6ee')
const CLOUD_FOG = new THREE.Color('#cfd8e2')
const fogRef: { fog: THREE.Fog | null } = { fog: null }
const moonK = { v: 0 }
function Hemi({ scene }: { scene: Scene }) {
  const ref = useRef<THREE.HemisphereLight>(null)
  const skyCol = useMemo(() => new THREE.Color(scene === 'room' ? '#fff1e2' : '#f2fbff'), [scene])
  // ambient/hemi sengaja lebih rendah dari dulu: shading toon & bayangan dari key light yang lebih kuat
  // jadi terbaca (sebelumnya hemi besar mencuci sisi gelap sehingga gambar terasa flat)
  const base = scene === 'room' ? 0.6 : 1.3
  useFrame((_, dt) => {
    // finale: lampu padam cepat ("klik"), nonton: meredup pelan
    const rate = useFinale.getState().step !== 'off' ? 6 : 2
    dimNow.v += ((scene === 'room' ? dimOf() : 0) - dimNow.v) * (1 - Math.exp(-rate * dt))
    // finale: lampu padam, hanya cahaya bulan ungu dari jendela besar (menggantikan pointLight)
    const fs = useFinale.getState().step
    const moon = scene === 'room' && fs !== 'off' && fs !== 'dim'
    moonK.v += ((moon ? 1 : 0) - moonK.v) * (1 - Math.exp(-1.5 * dt))
    const deep = fs !== 'off' ? 0.86 : 0.72
    if (ref.current) {
      if (scene === 'village') {
        // desa: warna langit & tanah mengikuti waktu (siang → senja → malam)
        tickDaytime(dt)
        const v = daytime.v
        audioWorld.day = v
        ref.current.intensity = num3(1.3, 1.05, 1.0, v) * (1 + weatherK.cloud * 0.06)
        ref.current.color.copy(mix3('#f2fbff', '#ffc49c', '#9fb0ff', v)).lerp(CLOUD_SKY, weatherK.cloud * 0.35)
        ref.current.groundColor.copy(mix3('#9cc874', '#c88a64', '#46557a', v))
        // cel: kabut jauh biru-udara bersih (bukan krem kusam), menyatu dengan cakrawala langit
        if (fogRef.fog) fogRef.fog.color.copy(mix3('#d6ecfb', '#f6b9a0', '#2f3166', v)).lerp(CLOUD_FOG, weatherK.cloud * 0.4 * Math.max(0, 1 - v))
      } else {
        ref.current.intensity = base * (1 - dimNow.v * deep) + moonK.v * 0.45
        ref.current.color.copy(skyCol).lerp(MOON, moonK.v)
      }
    }
  })
  return <hemisphereLight ref={ref} args={[scene === 'room' ? '#fff1e2' : '#f2fbff', scene === 'room' ? '#d9a77f' : '#9cc77e', base]} />
}

// Siluet "tembus pandang": bagian tubuh pemain yang tertutup pohon/atap tetap terlihat samar.
// Siluet digambar SEBELUM tubuh asli (renderOrder) dengan depthFunc Greater, jadi hanya muncul
// di bagian yang tertutup benda lain, bukan oleh tubuhnya sendiri.
const XRAY = new THREE.MeshBasicMaterial({
  color: '#ff6f9a',
  opacity: 0.6,
  depthFunc: THREE.GreaterDepth,
  depthWrite: false,
  fog: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.SrcAlphaFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
})
function addXray(root: THREE.Object3D) {
  const meshes: THREE.Mesh[] = []
  let hull: THREE.SkinnedMesh | null = null
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh || m.userData.xray || m.userData.xrayed) return
    const mat = m.material as THREE.Material
    if (Array.isArray(mat) || mat.transparent) return
    if (mat.side === THREE.BackSide) {
      // garis tepi (inverted hull) digambar bersama tubuh, bukan sebelum siluet
      m.userData.xrayed = true
      m.renderOrder = 10
      const sk = m as THREE.SkinnedMesh
      if (sk.isSkinnedMesh) {
        // hull berisi seluruh tubuh: cukup satu salinan ini sebagai siluet
        hull = new THREE.SkinnedMesh(sk.geometry, XRAY)
        hull.bind(sk.skeleton, sk.bindMatrix)
        hull.frustumCulled = false
        hull.userData.xray = true
        hull.renderOrder = 9
        hull.raycast = () => {}
        sk.parent!.add(hull)
      }
      return
    }
    meshes.push(m)
  })
  for (const m of meshes) {
    m.userData.xrayed = true
    m.renderOrder = 10
    const sm = m as THREE.SkinnedMesh
    if (sm.isSkinnedMesh && hull) continue
    let x: THREE.Mesh
    if (sm.isSkinnedMesh) {
      // mesh bertulang: siluet ikut kerangka yang sama (pose jalan, bukan T-pose)
      const xs = new THREE.SkinnedMesh(sm.geometry, XRAY)
      xs.bind(sm.skeleton, sm.bindMatrix)
      xs.frustumCulled = false
      x = xs
    } else x = new THREE.Mesh(m.geometry, XRAY)
    x.userData.xray = true
    x.renderOrder = 9
    x.raycast = () => {}
    m.add(x)
  }
}

let xrayTick = 0
// siluet hanya digambar saat pemain mungkin terhalang (B4): muncul cepat, hilang setelah jeda supaya tidak
// berkedip saat melewati pagar/tiang. Di dalam rumah selalu mati (kamera tidak pernah terhalang).
const XRAY_ALPHA = 0.6
const xray = { hold: 0, a: 0 }
function tickXray(cam: THREE.Vector3, dt: number) {
  if (nav.scene === 'room') xray.hold = xray.a = 0
  else {
    xray.hold -= dt
    if (xrayTick % 5 === 0 && maybeHidden(nav.pos.x, nav.pos.z, cam.x, cam.z)) xray.hold = 0.6
    const goal = xray.hold > 0 ? XRAY_ALPHA : 0
    xray.a += (goal - xray.a) * (1 - Math.exp(-(goal ? 14 : 6) * dt))
    if (!goal && xray.a < 0.02) xray.a = 0
  }
  XRAY.opacity = xray.a
  XRAY.visible = xray.a > 0
}
// pemain menatap lawan bicara saat dialog (sebelum/ sesudahnya melihat sekeliling sendiri)
const herAttend = (): [number, number] | null => {
  const line = useDialog.getState().lines[useDialog.getState().i]
  return line ? speakerAt(line[0], nav.scene) : null
}
function Player() {
  const ref = useRef<THREE.Group>(null)
  const landed = useRef({ puff: nav.puff, at: 0 })
  useFrame(({ camera }, dt) => {
    if (!ref.current) return
    if ((xrayTick = (xrayTick + 1) % 30) === 0) addXray(ref.current) // tiap 30 frame: tangkap mesh baru (mis. buket)
    tickXray(camera.position, Math.min(dt, 0.05))
    ref.current.position.copy(nav.pos)
    ref.current.position.y = seated() ? SEAT_Y : nav.ride ? 0.34 : nav.sit ? 0.3 : jumpY()
    // squash & stretch: memanjang saat melompat, gepeng sebentar saat mendarat
    const now = performance.now()
    if (nav.puff !== landed.current.puff) landed.current = { puff: nav.puff, at: now }
    let sy = 1
    if (nav.jumpT >= 0) {
      const k = nav.jumpT / JUMP_TIME
      sy = k < 0.2 ? 0.85 + k * 1.6 : 1.17 - k * 0.17
    } else if (now - landed.current.at < 160) sy = 0.8 + ((now - landed.current.at) / 160) * 0.2
    ref.current.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy))
    ref.current.rotation.y = nav.heading
  })
  const flower = useGame((s) => (s.gave && s.phase !== 'world' ? null : s.flower))
  // Fase 5b: pakaian lemari di luar cerita; gaun cerita (dipin) selama cerita/cutscene/main ulang
  const look = useHerLook()
  // payung (slot "bawa") terbuka saat gerimis di luar rumah, atau saat payung dipilih di lemari
  const lemari = useLemari((s) => s.on)
  const [rain, setRain] = useState(false)
  useFrame(() => {
    const r = nav.scene !== 'room' && weatherK.rain > 0.3
    if (r !== rain) setRain(r)
  })
  const brolly = look !== LOOKS.her && umbrellaOn() && (rain || lemari) && !nav.ride
  // gaun cerita dibangun & dipin sejak awal (prewarm), supaya pergantian ke cerita tidak membangun di frame terbuka
  useEffect(() => holdLook(LOOKS.her), [])
  return (
    <Chibi
      ref={ref}
      look={look}
      attend={herAttend}
      speed={() => nav.speed}
      sit={() => seated() || nav.ride || nav.sit}
      hold={flower ? <Bouquet id={flower} scale={flower === 'mawar' && !useGame.getState().bouquet ? 0.9 : 1.15} design={useGame.getState().bouquet} /> : brolly ? <Payung /> : undefined}
    />
  )
}

// Area di belakang bangunan tinggi: kamera naik supaya pemain tidak tertutup atap.
// wilayah dunia (untuk nama tempat & establishing shot)
type Region = 'desa' | 'taman' | 'jembatan' | 'pantai' | 'candi' | 'kebun' | 'cemara'
function regionOf(x: number, z: number): Region {
  if (x > 17.2) return 'taman'
  if (x < -37.6) return 'cemara'
  if (x < -17.5 && z < -12.5) return 'candi'
  if (z < -17 && x > -14 && x < 4) return 'kebun'
  if (z > 24.2) return 'pantai'
  if (z > 12.8) return 'jembatan'
  return 'desa'
}
const REGION_INFO: Partial<Record<Region, { title: string; sub: string; icon: string; center: [number, number]; from: [number, number, number] }>> = {
  taman: { title: 'Taman Bunga', sub: 'pulau Bu Melati', icon: '✿', center: [26.5, 0], from: [12, 10, 16] },
  pantai: { title: 'Pantai Selatan', sub: 'dermaga Kakek Laut', icon: '≋', center: [0, 31], from: [-15, 9, 46] },
  candi: { title: 'Bukit Candi', sub: 'teropong di kaki bukit', icon: '△', center: [-21.5, -20.5], from: [-12.5, 6.5, -7.5] },
  kebun: { title: 'Kebun Utara', sub: 'kincir angin & rumah warga', icon: '✲', center: [-5, -21], from: [8, 9, -9] },
  cemara: { title: 'Pulau Cemara', sub: 'hutan, kolam & mercusuar Kak Rimba', icon: '▲', center: [-46.5, -2], from: [-33, 8.5, 12] },
}
function enterRegion(r: Region) {
  const info = REGION_INFO[r]
  if (!info) return
  const g = useGame.getState()
  const key = `visit-${r}`
  if (g.flags.includes(key)) return
  g.flag(key)
  showBanner(info.title, info.sub, info.icon, 'tempat baru')
  regionShot.center = info.center
  regionShot.from = info.from
  cue('region', 4200)
}

// Bangunan & benda tinggi yang tidak boleh menghalangi kamera (kamera maju mendekat seperti "spring arm").
const OCC_BOX = [
  { x0: -3.2, x1: 3.2, z0: -10.4, z1: -4.9 }, // rumah
  { x0: -10.2 + STAGE_OFF[0], x1: -6.8 + STAGE_OFF[0], z0: -0.9, z1: 1.2 }, // panggung
  ...COTTAGES.map(cottageBox),
  { x0: 6.7, x1: 10.4, z0: -4.6, z1: 0.5 }, // toko kue (termasuk kanopi)
  { x0: -5.6, x1: -4, z0: 6.2, z1: 7.6 }, // photobooth
  { x0: -1.5, x1: 1.5, z0: 12.05, z1: 12.55 }, // papan gerbang desa
  { x0: SHOP.x - SHOP.w / 2, x1: SHOP.x + SHOP.w / 2, z0: SHOP.z - SHOP.d / 2, z1: SHOP.z + SHOP.d / 2 }, // toko bunga
]
const OCC_CIRC = [
  { x: WINDMILL[0], z: WINDMILL[1], r: 1.5 },
  { x: HILL[0], z: HILL[1], r: 2.6 },
]
// mahkota pohon (model sekarang lebih rimbun): kamera tidak boleh masuk ke dalam daun
const OCC_TREE = TREES.map(([x, z, s]) => ({ x, z, r: 1.05 * s }))
const occluded = (x: number, z: number) =>
  OCC_BOX.some((b) => x > b.x0 - 0.25 && x < b.x1 + 0.25 && z > b.z0 - 0.25 && z < b.z1 + 0.25) ||
  OCC_CIRC.some((c) => Math.hypot(x - c.x, z - c.z) < c.r) ||
  OCC_TREE.some((c) => Math.abs(x - c.x) < c.r && Math.abs(z - c.z) < c.r && Math.hypot(x - c.x, z - c.z) < c.r)
// jarak aman pertama dari pemain ke arah kamera (1 = tidak terhalang)
function armFree(px: number, pz: number, dx: number, dz: number) {
  const L = Math.hypot(dx, dz)
  const n = Math.ceil(L / 0.35)
  for (let i = 1; i <= n; i++) {
    const k = i / n
    if (k * L < 1.3) continue // pohon tepat di samping pemain tidak menarik kamera ke punggungnya
    if (occluded(px + dx * k, pz + dz * k)) return Math.max(0, (i - 1) / n)
  }
  return 1
}

// dipakai ulang tiap frame (tanpa sampah memori per frame)
const camWant = new THREE.Vector2()
const camVel = new THREE.Vector2()
const camTarget = new THREE.Vector3()
const camOff = new THREE.Vector3()
const camGoal = new THREE.Vector3()
function CameraRig({ scene }: { scene: Scene }) {
  const { camera, size } = useThree()
  const phase = useGame((s) => s.phase)
  const look = useRef(new THREE.Vector3(nav.pos.x, 0.6, nav.pos.z))
  const ahead = useRef(new THREE.Vector2())
  const fovNow = useRef(40)
  const first = useRef(true)
  // kamera sinematik: kecepatan pemain yang dihaluskan (ayunan samping), lama diam (push-in),
  // dan faktor "di jembatan" (shot profil panjang)
  const cine = useRef({ vel: new THREE.Vector2(), last: new THREE.Vector2(nav.pos.x, nav.pos.z), idle: 0, rest: 0, region: '', yaw: nav.heading + Math.PI, arm: 1, walk: 0 })
  if (HOOKS) Object.assign(window, { __cam: camera })
  useFrame(({ clock }, dt) => {
    PAINT.uWindT.value = clock.elapsedTime
    // bayangan desa biru-ungu segar; di ruang nonton mawar-cokelat hangat supaya lantai kayu tidak keabuan
    if (scene === 'room') PAINT.uShade.value.setRGB(0.95, 0.76, 0.8, THREE.LinearSRGBColorSpace)
    else PAINT.uShade.value.setRGB(0.74, 0.86, 1.12, THREE.LinearSRGBColorSpace)
    PAINT.uCloud.value = scene === 'village' && !TOUCH ? Math.max(0, 1 - Math.max(0, daytime.v - 0.8)) : 0
    const portrait = size.width / size.height < 0.8
    let fov = portrait ? 50 : 40
    if (scene === 'village') fov = portrait ? 60 : 52
    const cam = camera as THREE.PerspectiveCamera
    let target: THREE.Vector3
    let off: THREE.Vector3
    // pandang sedikit ke arah jalan, kamera terasa "mengikuti" gerak
    const want = camWant.set(Math.sin(nav.heading), Math.cos(nav.heading)).multiplyScalar(nav.speed * (scene === 'room' ? 0.5 : 1.3))
    ahead.current.lerp(want, 1 - Math.exp(-2.2 * dt))
    if (phase === 'lock' || phase === 'opening') {
      target = new THREE.Vector3(0, 1.2, -4.9)
      off = new THREE.Vector3(0, 2.2, portrait ? 7.5 : 5.5)
    } else if (scene === 'room') {
      nav.camYaw = 0
      const fx = portrait ? 0.85 : 0.5
      // kamera lebih rendah & dekat: dinding mengisi bingkai atas, lantai mengisi bingkai bawah
      target = camTarget.set(THREE.MathUtils.clamp((nav.pos.x + ahead.current.x) * fx, -2.4, 2.6), 0.95, THREE.MathUtils.clamp(nav.pos.z * 0.35, -0.7, 0.9) - (portrait ? 0.9 : 0))
      off = portrait ? camOff.set(0, 7.6, 8.6) : camOff.set(0, 4.3, 7.4)
      if (!REDUCED) {
        // sedikit menyamping mengikuti posisi pemain (kesan 3/4), plus napas kamera yang sangat halus
        off.x += THREE.MathUtils.clamp(nav.pos.x, -3, 3) * 0.18
        off.x += Math.sin(clock.elapsedTime * 0.25) * 0.12
        off.y += Math.sin(clock.elapsedTime * 0.37) * 0.04
      }
    } else {
      const C = cine.current
      // kecepatan nyata (bukan input) supaya kamera ikut tertinggal sedikit saat berbelok
      if (dt > 0) {
        const vx = (nav.pos.x - C.last.x) / dt
        const vz = (nav.pos.z - C.last.y) / dt
        C.vel.lerp(camVel.set(THREE.MathUtils.clamp(vx, -4, 4), THREE.MathUtils.clamp(vz, -4, 4)), 1 - Math.exp(-1.6 * dt))
      }
      C.last.set(nav.pos.x, nav.pos.z)
      C.idle = nav.speed < 0.05 && !talking() ? C.idle + dt : 0
      // diam beberapa detik: kamera pelan mendekat & NAIK sedikit, menunduk ke tokoh + kedua kucing
      // yang duduk mengapit (sudut pandang konsep #3)
      const restGoal = REDUCED ? 0 : THREE.MathUtils.smoothstep(C.idle, 2.5, 7)
      C.rest += (restGoal - C.rest) * (1 - Math.exp(-(restGoal > C.rest ? 0.6 : 3) * dt))
      // kamera orang-ketiga yang rendah: pelan-pelan berputar ke belakang arah jalan.
      // Saat berjalan MENUJU kamera, kamera tidak ikut berputar (tidak bikin pusing).
      // Mulai mengikuti setelah ±0.4 s berjalan (belokan kecil tidak langsung memutar kamera).
      C.walk = nav.speed > 0.2 ? Math.min(1, C.walk + dt * 2.5) : Math.max(0, C.walk - dt * 4)
      if (C.walk > 0 && !talking() && phase === 'world') {
        let d = nav.heading + Math.PI - C.yaw
        d = Math.atan2(Math.sin(d), Math.cos(d))
        const w = (1 - THREE.MathUtils.smoothstep(Math.abs(d), 1.9, 2.6)) * THREE.MathUtils.smoothstep(C.walk, 0, 1)
        C.yaw += d * (1 - Math.exp(-1.15 * nav.speed * w * dt))
      }
      // seretan pemain memutar kamera (lalu kamera tetap di sana sampai berjalan lagi)
      if (nav.camDrag !== 0) {
        C.yaw -= nav.camDrag
        nav.camDrag = 0
      }
      if (nav.camSnap !== null) {
        C.yaw = nav.camSnap
        nav.camSnap = null
      }
      nav.camYaw = C.yaw
      const sy = Math.sin(C.yaw)
      const cy = Math.cos(C.yaw)
      // titik pandang: kepala pemain + sedikit ke depan, supaya cakrawala & bangunan terlihat megah
      const lead = (portrait ? 1.5 : 2.1) * (1 - C.rest * 0.6)
      target = camTarget.set(nav.pos.x - sy * lead + ahead.current.x * 0.5, 1.12 + jumpY() * 0.3 - C.rest * 0.14, nav.pos.z - cy * lead + ahead.current.y * 0.5)
      const back = (portrait ? 7.3 : 5.3) * (1 - C.rest * 0.2)
      const up = (portrait ? 1.8 : 1.6) + C.rest * (portrait ? 0.3 : 1.15)
      off = camOff.set(sy * back, up, cy * back)
      // diam: sudut 3/4 dari atas (konsep #3). Hanya geser kamera; arah kendali (camYaw) tidak ikut berputar
      if (!portrait && C.rest > 0.001) {
        const a = C.rest * 0.2
        off.x = Math.sin(C.yaw + a) * back
        off.z = Math.cos(C.yaw + a) * back
      }
      // ayunan samping: kamera tertinggal dari arah gerak, memberi paralaks
      if (!REDUCED) {
        off.x -= C.vel.x * 0.22
        off.z -= C.vel.y * 0.22
        // "napas" kamera genggam, sangat halus
        off.x += Math.sin(clock.elapsedTime * 0.25) * 0.14 * cy
        off.z -= Math.sin(clock.elapsedTime * 0.25) * 0.14 * sy
        off.y += Math.sin(clock.elapsedTime * 0.37) * 0.05
      }
      // saat berjalan kamera sedikit mundur
      off.multiplyScalar(1 + nav.speed * 0.06)
      // spring arm: kalau bangunan menghalangi, kamera maju mendekat & sedikit naik
      const free = armFree(nav.pos.x, nav.pos.z, off.x + (target.x - nav.pos.x), off.z + (target.z - nav.pos.z))
      C.arm += (free - C.arm) * (1 - Math.exp(-(free < C.arm ? 9 : 2.5) * dt))
      if (C.arm < 0.999) {
        const k = THREE.MathUtils.clamp(C.arm, 0.18, 1)
        off.x = (off.x + target.x - nav.pos.x) * k - (target.x - nav.pos.x)
        off.z = (off.z + target.z - nav.pos.z) * k - (target.z - nav.pos.z)
        off.y += (1 - k) * 0.5 // naik sedikit saja: naik tinggi malah masuk ke atap/kanopi
      }
      // jangan sampai kamera masuk ke bukit candi / di bawah tanah
      const cxp = target.x + off.x
      const czp = target.z + off.z
      const hd = Math.hypot(cxp - HILL[0], czp - HILL[1])
      if (hd < 4.2) off.y += (4.2 - hd) * 0.6
      // masuk wilayah baru pertama kali: establishing shot + nama tempat
      const reg = regionOf(nav.pos.x, nav.pos.z)
      if (reg !== C.region) {
        if (C.region && phase === 'world') enterRegion(reg)
        C.region = reg
        audioWorld.region = reg
      }
    }
    let goal = camGoal.copy(target).add(off)
    let speed = 3
    const theater = useTheater.getState()
    if (scene === 'village' && phase === 'start') {
      // layar judul: kamera berputar pelan mengelilingi kepulauan
      const a = clock.elapsedTime * 0.045 + 0.6
      goal = new THREE.Vector3(11 + Math.cos(a) * 30, 12, Math.sin(a) * 30)
      target = new THREE.Vector3(11, 0, 0)
      speed = 1.2
    } else if (scene === 'village' && phase === 'intro') {
      // prolog: kamera terbang melewati desa, lalu turun ke belakang pemain
      const t0 = usePrologue.getState().t0 || performance.now()
      const sec = Math.min((performance.now() - t0) / 1000, PROLOGUE_SECONDS)
      const end = target.clone().add(off)
      const [p, l] = prologueAt(sec, end, target)
      goal = p
      target = l
      speed = first.current ? 999 : 6
    } else if (phase === 'lock') {
      // gembok: sudut rendah dari samping, pintu terasa megah
      // dari kanan supaya lampu taman (-1.25, -3.2) tidak memenuhi frame
      goal = portrait ? new THREE.Vector3(1.9, 0.9, -0.7) : new THREE.Vector3(2.3, 0.65, -2.4)
      target = new THREE.Vector3(0, 1.55, -4.9)
      speed = 1.6
      fov = portrait ? 56 : 44
    } else if (phase === 'opening') {
      // pintu terbuka: dorong masuk ke cahaya
      goal = new THREE.Vector3(0, 1.4, -3.9)
      target = new THREE.Vector3(0, 1.3, -6)
      speed = 1.4
      fov = 34
    } else if (scene === 'room' && useLemari.getState().on) {
      // Fase 5b lemari: kamera dekat ke Putri (Canvas utama). Landscape: panel di kanan → Putri di sepertiga kiri.
      // Portrait: panel di bawah → Putri di separuh atas. Lemari terlihat di belakang-kiri.
      const px = nav.pos.x
      const pz = nav.pos.z
      goal = portrait ? new THREE.Vector3(px + 1.05, 1.45, pz + 4.4) : new THREE.Vector3(px + 0.85, 1.25, pz + 2.85)
      target = portrait ? new THREE.Vector3(px + 0.25, -0.3, pz) : new THREE.Vector3(px + 0.66, 0.7, pz)
      speed = 2.6
      fov = portrait ? 46 : 40
    } else if (scene === 'room' && theater.stage !== 'idle') {
      // nonton: kamera di belakang sofa, menghadap layar; saat hitung mundur maju pelan
      const push = theater.stage === 'countdown' ? Math.min(1, (performance.now() - theater.at) / 4200) : 0
      goal = new THREE.Vector3(0, (portrait ? 3.4 : 2.7) - push * 0.5, (portrait ? 9.5 : 4.6) - push * (portrait ? 2.5 : 1.4))
      target = new THREE.Vector3(0, portrait ? 1.95 : 1.75, -3.2)
      speed = 1.4
    } else {
      const shot = direct(scene, portrait, performance.now(), goal, target)
      if (shot) {
        goal = shot.pos
        target = shot.look
        speed = shot.speed
        if (shot.fov) fov = shot.fov
      }
    }
    // FOV berubah halus (zoom sinematik)
    fovNow.current += (fov + nav.speed * 2 - fovNow.current) * (first.current ? 1 : 1 - Math.exp(-2.5 * dt))
    if (Math.abs(cam.fov - fovNow.current) > 0.01) {
      cam.fov = fovNow.current
      cam.updateProjectionMatrix()
    }
    const k = first.current ? 1 : 1 - Math.exp(-speed * dt)
    // titik pandang sedikit lebih cepat dari posisi kamera: gerak terasa "dioperasikan juru kamera"
    const kl = first.current ? 1 : 1 - Math.exp(-speed * 1.35 * dt)
    first.current = false
    camera.position.lerp(goal, k)
    look.current.lerp(target, kl)
    camera.lookAt(look.current)
    // guncangan (kembang api, pintu terbuka): putaran kecil di atas arah pandang, meluruh cepat
    if (camShake.amp > 0.0005) {
      const t = performance.now() / 1000
      const a = camShake.amp
      camera.rotateX(Math.sin(t * 31 + 1.3) * a)
      camera.rotateY(Math.sin(t * 39 + 2.1) * a * 0.7)
      camera.rotateZ(Math.sin(t * 47) * a * 0.5)
      camShake.amp *= Math.exp(-7 * dt)
    }
    // kamera "bernapas" pelan saat pemain diam (seperti juru kamera memegang kamera)
    if (!REDUCED && nav.speed < 0.05) {
      const tt = performance.now() / 1000
      breathK.v = Math.min(1, breathK.v + dt * 0.5)
      camera.rotateX(Math.sin(tt * 0.55) * 0.004 * breathK.v)
      camera.rotateY(Math.sin(tt * 0.37 + 1) * 0.005 * breathK.v)
    } else breathK.v = 0
    // benda di antara dibuat tembus pandang berpola
    PAINT.uPlayer.value.set(nav.pos.x, 0.85 + jumpY(), nav.pos.z)
    if (scene === 'village') Object.assign(where, { x: nav.pos.x, z: nav.pos.z, yaw: nav.heading })
    PAINT.uCut.value = 0 // cutout dither dimatikan: penghalang ditangani spring arm kamera
  })
  return null
}

// Jalur kamera prolog: [detik, posisi, titik pandang]. Titik terakhir = kamera permainan.
const PRO_KEYS: [number, [number, number, number], [number, number, number]][] = [
  [0, [-24, 36, 40], [11, 0, -2]],
  [4.5, [-6, 12, 22], [6, 0, 0]],
  [8, [31, 8, 15], [27, 0.5, -3]],
  [11.5, [22, 6, 5], [10, 0.5, -1]],
  [15, [7, 6, 0], [0, 2, -7.6]],
  [19, [0, 3.6, -1.2], [0, 2.4, -7.6]],
]
const proPos = new THREE.CatmullRomCurve3([], false, 'centripetal')
const proLook = new THREE.CatmullRomCurve3([], false, 'centripetal')
function prologueAt(sec: number, endPos: THREE.Vector3, endLook: THREE.Vector3): [THREE.Vector3, THREE.Vector3] {
  const keys = [...PRO_KEYS.map(([t, p, l]) => [t, new THREE.Vector3(...p), new THREE.Vector3(...l)] as const), [PROLOGUE_SECONDS - 1, endPos, endLook] as const]
  proPos.points = keys.map((k) => k[1])
  proLook.points = keys.map((k) => k[2])
  // waktu → posisi di kurva (tiap ruas punya lama sendiri)
  let i = 0
  while (i < keys.length - 2 && sec > keys[i + 1][0]) i++
  const a = keys[i][0]
  const b = keys[i + 1][0]
  const f = THREE.MathUtils.clamp((sec - a) / (b - a), 0, 1)
  // linear di tengah supaya tidak berhenti di tiap titik; melambat di akhir
  const e = i === keys.length - 2 ? 1 - (1 - f) * (1 - f) : f
  const u = (i + e) / (keys.length - 1)
  return [proPos.getPoint(u), proLook.getPoint(u)]
}

// kotak bayangan (setengah lebar, m): ruangan ±7, desa ±14 di depan kamera
// (desa +1 m: pusat kotak kini bergeser per langkah kisi 2 m, bukan per texel — lihat Sun)
const SHADOW_HALF = { room: 7, village: 15 }
const SHADOW_SAFETY = 1.5 // s: gambar ulang paling jarang, untuk benda yang tumbuh/dipasang tanpa memindah kotak
const sunDir = new THREE.Vector3()
const sunR = new THREE.Vector3()
const sunU = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)
function Sun({ scene }: { scene: Scene }) {
  const light = useRef<THREE.DirectionalLight>(null)
  const { scene: root, gl } = useThree()
  const since = useRef(Infinity) // detik sejak peta bayangan terakhir digambar
  const size = shadowSize(scene === 'room')
  useEffect(() => shadowOnlyPass(gl), [gl])
  // Fase 0 harian: mesh gabungan per petak di-cull pakai kotak (bukan bola) — lihat batch.ts boxCull
  useEffect(() => installBoxCull(root), [root])
  useEffect(() => {
    const l = light.current
    if (!l) return
    root.add(l.target)
    shadowView.cam = l.shadow.camera
    return () => {
      if (shadowView.cam === l.shadow.camera) shadowView.cam = null
      root.remove(l.target)
    }
  }, [root])
  const lastKey = useRef('')
  useEffect(() => {
    // desa: tokoh & kucing tidak masuk peta bayangan (diganti bayangan kontak berarah, lihat Chibi Blob)
    sunShadow.on = scene === 'village' && !!perfOpt.on
    return () => void (sunShadow.on = false)
  }, [scene])
  useFrame((_, dt) => {
    const l = light.current
    if (!l) return
    gl.shadowMap.autoUpdate = false
    since.current += dt
    const finaleOff = useFinale.getState().step === 'off'
    if (scene !== 'village' || !perfOpt.on) {
      // Ruangan: peta bayangan digambar 30x per detik (15x saat HP berat), bukan tiap frame. Di antaranya peta &
      // matriks lama dipakai bersama, jadi bayangan tetap menempel di tempatnya. Finale: matahari hampir mati.
      const period = 1 / tier.shadowHz
      if (since.current >= period - 0.004 && (since.current === Infinity || finaleOff)) {
        since.current = since.current > period * 2 ? 0 : since.current - period
        gl.shadowMap.needsUpdate = true
      }
    }
    // desa: kotak bayangan digeser ke depan kamera, karena kamera rendah melihat jauh ke depan
    let cx = 0
    let cy = 0
    let cz = 0
    if (scene === 'village') {
      cx = nav.pos.x - Math.sin(nav.camYaw) * 7
      cz = nav.pos.z - Math.cos(nav.camYaw) * 7
      // matahari turun & memerah saat senja; malam jadi cahaya bulan biru lembut
      const v = daytime.v
      // siang ±51° (dulu ±35°: bayangan pohon memanjang dan menutupi separuh tanah); senja tetap rendah, tapi tidak bergaris panjang
      sunDir.set(num3(6.5, 9, -5, v), num3(11, 7, 11, v), num3(6, 6.5, 6.5, v))
      // cuaca harian (Fase 1): berawan/gerimis = matahari lebih lembut (hanya parameter cahaya, tanpa shader baru)
      l.intensity = num3(2.3, 2.0, 0.95, v) * (1 - weatherK.cloud * 0.38)
      l.color.copy(mix3('#ffe6bd', '#ff9a5c', '#a9bcff', v))
      sunR.crossVectors(UP, sunDir).normalize()
      sunU.crossVectors(sunDir, sunR).normalize()
      const r = cx * sunR.x + cz * sunR.z
      const u = cx * sunU.x + cz * sunU.z
      // bayangan kontak berarah untuk tokoh: arah jatuh bayangan di tanah (berlawanan matahari) + panjang per m tinggi
      const hz = Math.hypot(sunDir.x, sunDir.z)
      sunShadow.x = -sunDir.x / hz
      sunShadow.z = -sunDir.z / hz
      sunShadow.len = Math.min(1.4, hz / Math.max(0.1, sunDir.y))
      sunShadow.k = THREE.MathUtils.clamp(l.intensity / 2.3, 0.35, 1)
      if (perfOpt.on) {
        // Grafik-ringan: peta bayangan dunia DI-CACHE. Isinya kini hanya benda diam (tokoh & kucing digambar
        // sebagai bayangan kontak), jadi cukup digambar ulang saat kotak bayangan berpindah satu langkah kisi
        // (STEP m di bidang cahaya, bukan tiap texel), arah matahari berubah (senja/malam/cuaca), atau sekali
        // per SAFETY detik untuk benda yang tumbuh/dipasang (tanaman kebun, hiasan). Frame biasa: 0 call bayangan.
        const STEP = 2
        const sr = Math.round(r / STEP) * STEP
        const su = Math.round(u / STEP) * STEP
        cx += sunR.x * (sr - r) + sunU.x * (su - u)
        cy += sunU.y * (su - u)
        cz += sunR.z * (sr - r) + sunU.z * (su - u)
        const key = `${sr},${su},${sunDir.x.toFixed(2)},${sunDir.y.toFixed(2)},${sunDir.z.toFixed(2)}`
        const due = since.current >= 1 / tier.shadowHz - 0.004 // paling sering = laju lama (30/15 Hz)
        if (due && (key !== lastKey.current || since.current >= SHADOW_SAFETY) && (finaleOff || since.current === Infinity)) {
          lastKey.current = key
          since.current = 0
          gl.shadowMap.needsUpdate = true
        }
        // kotak hanya digeser bersama penggambaran ulang (matriks peta = matriks saat digambar)
        if (!gl.shadowMap.needsUpdate) return
      } else {
        // pusat kotak dikunci ke kisi texel (di bidang cahaya): tepi bayangan tidak merayap saat kamera jalan
        const texel = (SHADOW_HALF.village * 2) / size
        const dr = Math.round(r / texel) * texel - r
        const du = Math.round(u / texel) * texel - u
        cx += sunR.x * dr + sunU.x * du
        cy += sunU.y * du
        cz += sunR.z * dr + sunU.z * du
      }
    } else {
      // cahaya "jendela" hangat dari kanan-belakang (sisi jendela): bayangan perabot jatuh ke kiri &
      // sedikit ke arah kamera, jadi bayangan kontak di bawah sofa/meja/kue terlihat dari sudut kamera
      sunDir.set(6, 10, -1.5)
      l.intensity = 1.9 * (1 - dimNow.v * (useFinale.getState().step !== 'off' ? 0.95 : 0.8))
    }
    l.position.set(cx + sunDir.x, cy + sunDir.y, cz + sunDir.z)
    l.target.position.set(cx, cy, cz)
  })
  const half = SHADOW_HALF[scene === 'room' ? 'room' : 'village']
  return (
    <directionalLight
      ref={light}
      intensity={scene === 'room' ? 1.3 : 1.5}
      color="#fff4e0"
      castShadow
      shadow-mapSize={[size, size]}
      // kotak bayangan lebih rapat (ruangan ±7, desa ±14 di depan kamera): texel ±2x lebih tajam
      // dengan ukuran map yang sama, jadi bayangan kontak di kaki/perabot terbaca tanpa biaya tambahan
      shadow-camera-left={-half}
      shadow-camera-right={half}
      shadow-camera-top={half}
      shadow-camera-bottom={-half}
      shadow-camera-near={1}
      shadow-camera-far={40}
      shadow-bias={-0.0005}
      shadow-normalBias={scene === 'room' ? 0.06 : 0.025} // ruangan: perabot bersudut bulat (sofa) tidak berarsir oleh bayangannya sendiri
      shadow-intensity={scene === 'room' ? 0.85 : 0.5} // tetap berwarna (bukan hitam), tapi kini terbaca jelas
    />
  )
}

// Tanda berkilau di atas spot yang bisa diperiksa.
function Marker({ spot }: { spot: Spot }) {
  const showing = useTheater((t) => t.stage !== 'idle')
  // selama dialog tanda disembunyikan, supaya tidak menutupi adegan
  const chatting = useDialog((d) => d.lines.length > 0)
  // di dalam rumah layar & perabot berdekatan: permata kecil saja, tanpa cincin lantai
  const room = spot.id.startsWith('in-')
  const live = useGame((s) => spotMarked(spot.id, s) && (s.phase === 'world' || s.phase === 'interior')) && !showing && !chatting
  const ref = useRef<THREE.Group>(null)
  const ring = useRef<THREE.Mesh>(null)
  const special = spot.id === 'arcade' || spot.id === 'photobooth' || spot.id === 'in-door'
  const story = spot.id === 'florist' || spot.id === 'mochi' || spot.id === 'roti' || spot.id === 'laut' || spot.id === 'in-me' || spot.id === 'in-tv'
  const mat = toon(story ? '#8fe3b0' : special ? '#ff8fb1' : '#ffd166', { emissive: story ? '#2f9e62' : special ? '#c2456f' : '#c98a12' })
  const h = spot.id === 'house' ? 2.9 : spot.id === 'in-door' ? 1 : spot.id === 'mochi' ? 1 : spot.id === 'laut' ? 1.3 : spot.id === 'florist' || spot.id === 'roti' || spot.id === 'in-me' ? 1.75 : spot.id.startsWith('in-') ? 1.7 : spot.id === 'prambanan' ? 1.8 : 2.1
  useFrame(({ clock }) => {
    if (!ref.current) return
    const t = clock.elapsedTime
    ref.current.position.y = h + Math.sin(t * 2.4 + spot.at[0]) * 0.12
    ref.current.rotation.y = t * 1.6
    if (ring.current) {
      const k = (t * 0.8 + spot.at[0] * 0.1) % 1
      ring.current.scale.setScalar(0.6 + k * 0.9)
      ;(ring.current.material as THREE.MeshBasicMaterial).opacity = 0.75 * (1 - k)
    }
  })
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (e.delta > 10) return
    const g = useGame.getState()
    if (!canWalk(g.phase, g.overlay)) return
    // arkade & photobooth: cuma berjalan ke sana; minigame dibuka lewat tombol "periksa" (tidak menjebak)
    walkTo(spot.stand[0], spot.stand[1], spot.id === 'arcade' || spot.id === 'photobooth' ? null : spot.id)
  }
  return (
    <group position={[spot.at[0], 0, spot.at[1]]}>
      {/* area ketuk yang lebih besar dari tandanya, supaya gampang diketuk di HP */}
      <mesh position={[0, 1, 0]} onClick={onClick} visible={false}>
        <cylinderGeometry args={[0.9, 0.9, 2, 10]} />
        <meshBasicMaterial />
      </mesh>
      {live && (
        <>
          <group ref={ref} scale={room ? 0.55 : 1}>
            <mesh material={mat} scale={[1, 1.45, 1]}>
              <octahedronGeometry args={[0.27, 0]} />
            </mesh>
            <mesh scale={[1, 1.45, 1]}>
              <octahedronGeometry args={[0.36, 0]} />
              <meshBasicMaterial color={story ? '#c9f5da' : special ? '#ffc2d4' : '#fff1b8'} transparent opacity={0.35} depthWrite={false} />
            </mesh>
          </group>
          {!room && (
            <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[spot.stand[0] - spot.at[0], 0.04, spot.stand[1] - spot.at[1]]}>
              <ringGeometry args={[0.42, 0.52, 32]} />
              <meshBasicMaterial color={story ? '#5fd08f' : special ? '#ff8fb1' : '#ffd166'} transparent opacity={0.7} depthWrite={false} />
            </mesh>
          )}
        </>
      )}
    </group>
  )
}

function TapRing() {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    const m = ref.current
    if (!m) return
    m.visible = !!nav.target
    if (nav.target) {
      m.position.set(nav.target.x, 0.03, nav.target.z)
      m.scale.setScalar(1 + Math.sin(clock.elapsedTime * 8) * 0.12)
    }
  })
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
      <ringGeometry args={[0.16, 0.24, 24]} />
      <meshBasicMaterial color="#ffffff" transparent opacity={0.85} depthWrite={false} />
    </mesh>
  )
}

function Floor({ scene }: { scene: Scene }) {
  const camera = useThree((s) => s.camera)
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 10) return
    const g = useGame.getState()
    if (!canWalk(g.phase, g.overlay)) return
    // dunia melengkung: cari titik tanah yang benar-benar terlihat di bawah jari
    const p = groundUnderRay(e.ray, camera) ?? e.point.clone()
    // ketukan dekat tanda ✦ (yang jauh dan ikut melengkung) dianggap memilih spot itu
    const hit = LAYOUT[scene].spots.find((sp) => Math.hypot(sp.at[0] - p.x, sp.at[1] - p.z) < 1.1 && spotMarked(sp.id, g))
    if (hit) return walkTo(hit.stand[0], hit.stand[1], hit.id)
    resolve(p, scene)
    walkTo(p.x, p.z)
  }
  const b = LAYOUT[scene].bounds
  const m = 3
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(b.x0 + b.x1) / 2, 0.02, (b.z0 + b.z1) / 2]} onClick={onClick} visible={false}>
      <planeGeometry args={[b.x1 - b.x0 + m * 2, b.z1 - b.z0 + m * 2]} />
      <meshBasicMaterial />
    </mesh>
  )
}

function World({ scene }: { scene: Scene }) {
  const spots = LAYOUT[scene].spots
  const gl = useThree((s) => s.gl)
  const sceneObj = useThree((s) => s.scene)
  if (HOOKS) Object.assign(window, { __gl: gl, __scene: sceneObj, __THREE: THREE })
  return (
    <>
      <Sky room={scene === 'room'} />
      {scene === 'village' && <fog ref={(f) => void (fogRef.fog = f)} attach="fog" args={['#d6ecfb', 40, 125]} />}
      {scene === 'village' && (
        <>
          <Sea />
          <Zone id="jauh">
            <Distant />
          </Zone>
          <JumpingFish />
          <Petals trees={[[19.2, -0.9], [34, -1.5], [34.2, 3.4], [22.6, 8.6]]} />
          <Clouds />
          <Butterflies />
          <NightSparkles />
        </>
      )}
      <Dust color={scene === 'room' ? '#fff0e0' : '#fffaf0'} />
      {scene === 'village' && <Pickups />}
      <Fx scene={scene} />
      {scene === 'village' && <Challenges />}
      {scene === 'village' && <Cozy />}
      {scene === 'village' && <DeliveryBox />}
      <HomeDecor scene={scene} />
      <PhotoMode />
      {scene === 'room' && <FavFrame />}
      {scene === 'village' && <Secrets />}
      {scene === 'village' && <Life />}
      <Bursts />
      <Hemi scene={scene} />
      <Sun scene={scene} />
      <Choco scene={scene} />
      {/* Cotton dirender di sini (bukan di Garden) supaya bisa ikut masuk rumah */}
      <Cotton scene={scene} />
      {scene === 'village' ? (
        <>
          {/* Fase 4: tiap pulau satu zona; hanya zona dekat pemain / dalam frustum yang digambar */}
          <Zone id="desa">
            <Village />
          </Zone>
          <Zone id="taman">
            <GardenZone />
            <LapakStall />
          </Zone>
          <Zone id="pantai">
            <Beach />
            <PierZone />
            <Festival />
          </Zone>
          <Zone id="cemara" proxy={<CemaraProxy />}>
            <Cemara />
          </Zone>
          {/* Dunia harian Fase 1: Bukit Kincir (kebun), di-stream seperti Pulau Cemara */}
          <Zone id="kincir" proxy={<KincirProxy />}>
            <Kincir />
          </Zone>
          <Weather />
        </>
      ) : (
        <Interior />
      )}
      <Floor scene={scene} />
      {spots.map((s) => (
        <Marker key={s.id} spot={s} />
      ))}
      <Player />
      <TapRing />
      <Waypoint names={PLACE_NAME} />
      <Mover />
      <CameraRig scene={scene} />
      <Post />
    </>
  )
}

// Pindah adegan: taruh pemain di tempat yang masuk akal.
function useScenePlacement(scene: Scene) {
  const last = useRef<Scene | null>(null)
  // posisi ditaruh saat render (dunia yang baru dipasang langsung membacanya); shot kamera mengubah store yang
  // didengar Letterbox, jadi harus menunggu efek: setState saat render memicu peringatan React
  const shot = useRef<['enter' | 'exit', number] | null>(null)
  if (last.current !== scene) {
    // balik dari film: berdiri di samping sofa
    if (scene === 'room') {
      placePlayer('room', useGame.getState().gave ? [-1.65, 0.2] : undefined, useGame.getState().gave ? Math.PI / 2 : Math.PI)
      shot.current = ['enter', 2600]
    } else if (last.current === 'room') {
      placePlayer('village', [0, -3.7], 0)
      shot.current = ['exit', 2200]
    } else if (last.current === null && nav.scene !== 'village') placePlayer('village', undefined, Math.PI)
    last.current = scene
  }
  useLayoutEffect(() => {
    if (shot.current) cue(...shot.current)
    shot.current = null
  }, [scene])
  // grid pathfinding desa (pulau besar) dibangun saat menganggur, bukan saat ketukan pertama
  useEffect(() => {
    const id = setTimeout(() => warmNav(scene), 1200)
    return () => clearTimeout(id)
  }, [scene])
}

// Joystick: geser jari di mana saja. Ketukan singkat diteruskan ke kanvas (jalan ke titik itu).
function useStick(el: React.RefObject<HTMLDivElement | null>) {
  const [ui, setUi] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null)
  useEffect(() => {
    const node = el.current
    if (!node) return
    let start: { x: number; y: number; id: number } | null = null
    let dragging = false
    const R = 56
    // jari kedua / setengah kanan layar / mouse: seret untuk memutar kamera
    let orbit: { x: number; id: number } | null = null
    const down = (e: PointerEvent) => {
      const right = e.pointerType !== 'touch' || e.clientX > window.innerWidth * 0.5
      if (right || start) {
        if (!orbit && nav.scene === 'village') orbit = { x: e.clientX, id: e.pointerId }
        if (right) return
      }
      if (start) return
      start = { x: e.clientX, y: e.clientY, id: e.pointerId }
    }
    const move = (e: PointerEvent) => {
      if (orbit && e.pointerId === orbit.id) {
        const dx = e.clientX - orbit.x
        orbit.x = e.clientX
        nav.camDrag += dx * 0.008
        live.drag += Math.abs(dx * 0.008)
        return
      }
      if (!start || e.pointerId !== start.id) return
      const dx = e.clientX - start.x
      const dy = e.clientY - start.y
      const d = Math.hypot(dx, dy)
      if (d < 12 && !dragging) return
      dragging = true
      const k = Math.min(d, R) / (d || 1)
      nav.stick.set((dx * k) / R, (dy * k) / R)
      setUi({ x: start.x, y: start.y, dx: dx * k, dy: dy * k })
    }
    const up = (e: PointerEvent) => {
      if (orbit && e.pointerId === orbit.id) orbit = null
      if (!start || e.pointerId !== start.id) return
      start = null
      dragging = false
      nav.stick.set(0, 0)
      setUi(null)
    }
    const kd = (e: KeyboardEvent) => {
      // Spasi = lompat; dicatat langsung supaya ketukan singkat tidak hilang di antara frame
      const g = useGame.getState()
      const free = (g.phase === 'world' || g.phase === 'interior') && !g.overlay
      if (e.key === ' ' && free && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        // jangan sampai Spasi "mengklik" tombol yang sedang fokus
        e.preventDefault()
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
        if (!e.repeat) input.jump = true
        return
      }
      nav.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key)
    }
    const ku = (e: KeyboardEvent) => nav.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key)
    const blur = () => nav.keys.clear()
    node.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    window.addEventListener('keydown', kd)
    window.addEventListener('keyup', ku)
    window.addEventListener('blur', blur)
    return () => {
      node.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      window.removeEventListener('keydown', kd)
      window.removeEventListener('keyup', ku)
      window.removeEventListener('blur', blur)
    }
  }, [el])
  return ui
}

// Pita hitam atas-bawah (letterbox) saat adegan: dialog, shot peristiwa, finale.
function Letterbox() {
  const talk = useDialog((d) => d.lines.length > 0)
  const shot = useShot((x) => !!x.kind)
  const fin = useFinale((f) => f.step !== 'off')
  const show = useTheater((t) => t.stage !== 'idle')
  // Fase 5b: lemari = mode UI dengan kamera sendiri; shot peristiwa tidak mengambil alih kamera di sana
  const lemari = useLemari((l) => l.on)
  const on = (talk || shot || fin) && !show && !lemari
  return <div className={'letterbox' + (on ? ' on' : '')} aria-hidden />
}

// frameloop 'never' di R3F masih menggambar sisa antrean invalidate() (internal.frames 1–2) pada rAF berikutnya.
// Saat layar tertutup panel, antrean itu dikosongkan supaya benar-benar 0 frame 3D (invalidate() sesudahnya
// sudah ditolak R3F selama frameloop 'never').
function FreezeFrames() {
  const store = useStore()
  useEffect(
    () =>
      store.subscribe((s) => {
        if (s.frameloop === 'never' && s.internal.frames > 0) s.internal.frames = 0
      }),
    [store],
  )
  return null
}

export default function Stage() {
  const phase = useGame((s) => s.phase)
  const overlay = useGame((s) => s.overlay)
  const scene = sceneOf(phase)
  useScenePlacement(scene)
  const wrap = useRef<HTMLDivElement>(null)
  const stick = useStick(wrap)
  // lembar puzzle/jendela menutupi dunia: berhenti menggambar supaya tidak berat
  const paused = usePause((p) => p.paused)
  const dpr = useTier((t) => t.dpr)
  const ready = useReady((r) => r.ready)
  // Semua jendela overlay (RetroWindow) punya latar gelap + blur penuh layar: dunia di belakangnya cukup dibekukan
  // di frame terakhir. Dulu hanya 4 jendela; florist, jurnal, layangan, festival, surat, lapak, kabar desa ikut berhenti.
  const covered = phase === 'puzzle' || overlay !== null
  // Toko Bunga (Fase 3): adegan sendiri menggantikan dunia desa; keluar otomatis kalau fase berganti
  const toko = useToko((t) => t.on)
  useEffect(() => {
    if (phase !== 'world' && useToko.getState().on) dropToko()
  }, [phase])
  return (
    // "graded": color grade dikerjakan shader GRADE (Post), jadi filter CSS kanvas dimatikan supaya
    // saturasi/kontras tidak ditumpuk dua kali. Mode ringan (tanpa post) tetap memakai filter CSS.
    <div ref={wrap} className={LITE ? 'stage3d' : 'stage3d graded'}>
      <Canvas
        frameloop={covered || paused ? 'never' : 'always'}
        // PCF (bukan PCFSoft): tepi bayangan lebih tegas ala cel, biaya sama/lebih murah
        shadows="percentage"
        dpr={dpr}
        onCreated={({ gl }) => {
          // tone mapping Neutral: highlight lampu/pintu meluruh lembut, warna cel tetap jenuh.
          // Dengan post: diterapkan oleh CelPipeline; mode ringan (tanpa post): langsung oleh renderer.
          gl.toneMapping = TONE_MAPPING
          gl.toneMappingExposure = TONE_EXPOSURE
          // konteks WebGL hilang (GPU HP kewalahan): pindah ke mode ringan
          // Catatan: R3F juga sengaja mematikan konteks saat kanvas dilepas (mis. masuk film),
          // jadi tunggu sebentar: kalau kanvas sudah tidak di halaman atau konteksnya pulih, abaikan.
          const el = gl.domElement
          let restored = false
          el.addEventListener('webglcontextrestored', () => (restored = true))
          el.addEventListener('webglcontextlost', (e) => {
            e.preventDefault()
            restored = false
            setTimeout(() => {
              if (el.isConnected && !restored) fallbackToLite('webglcontextlost')
            }, 2500)
          })
        }}
        camera={{ fov: 40, position: [0, 12, 20], near: 0.1, far: 170 }}
        // dengan post, adegan digambar ke target MSAA sendiri: kanvas cukup warna saja
        gl={{ antialias: LITE, depth: LITE, stencil: false, toneMapping: TONE_MAPPING, toneMappingExposure: TONE_EXPOSURE }}
      >
        <FreezeFrames />
        {toko && phase === 'world' ? (
          <Suspense fallback={null}>
            <TokoWorld />
          </Suspense>
        ) : (
          <World key={scene} scene={scene} />
        )}
      </Canvas>
      {/* fade lembut tiap pindah adegan (desa ↔ rumah) */}
      <div key={scene} className={'scene-fade' + (ready ? '' : ' hold')} aria-hidden />
      {/* gradasi warna sinematik: vinyet lembut di tepi layar */}
      <div className="cine-vignette" aria-hidden />
      <Letterbox />
      {stick && (
        <div className="stick" style={{ left: stick.x, top: stick.y }} aria-hidden>
          <i style={{ transform: `translate(${stick.dx}px, ${stick.dy}px)` }} />
        </div>
      )}
    </div>
  )
}

// Hanya di mode dev: dipakai bot tes untuk membaca posisi pemain.
if (HOOKS) Object.assign(window, { __nav: { nav, walkTo, interact }, __ch: useCh })
