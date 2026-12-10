import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { LOOKS, STORY, type EvidenceId } from '../content'
import { Chibi } from './Chibi'
import { say, talking } from '../dialog'
import { snd } from '../audio'
import { sfx } from '../sfx'
import { toast } from '../toast'
import { earn } from '../stickers'
import { useGame } from '../store'
import { cue } from '../theater'
import { burst } from './fx'
import { daytime } from './daytime'
import { lookShot } from './director'
import { HILL, jumpY, MOTOR, nav, resolve, STAGE_OFF } from './nav'
import { toon } from './toon'

// Tantangan aksi di dunia (pengganti panel puzzle): tiap angka kode didapat dengan bergerak,
// melompat, mengejar, dan berkendara di desa — bukan mengisi lembar puzzle.
//  ticket    → Tiket Tertiup Angin: kejar 6 sobekan tiket (lalu gosok nodanya di panel singkat)
//  prambanan → Kunang-kunang: langit gelap, tangkap 8 kunang-kunang yang lalu membentuk angka 6
//  cake      → Balon Huruf: ambil 4 balon S-A-T-U yang tersangkut tinggi
//  route     → Boncengan: naik motor, lewati 8 gerbang hati sebelum waktu habis

import { CH_INFO, chApi, useCh, type ChId } from './chState'
import { gameNow } from '../settings'

// ── posisi ──────────────────────────────────────────────────────────────────────
const STAGE_C: [number, number] = [-8.5 + STAGE_OFF[0], 0.2]
// [x, z, tinggi]; tinggi > 1 harus dilompati
const TICKET_AT: [number, number, number][] = [
  [-25.6, 3.6, 0.55],
  [-18.0, 4.9, 1.32],
  [-26.6, -3.4, 0.6],
  [-17.6, -2.9, 1.3],
  [-21.4, 7.0, 0.6],
  [-24.4, -6.2, 1.35],
]
// kunang-kunang di sisi bukit yang menghadap desa
const FIRE_AT: [number, number, number][] = Array.from({ length: 8 }, (_, i) => {
  const a = Math.PI / 4 + ((i / 7) - 0.5) * 2.6
  const r = 4.6 + (i % 3) * 1.3
  return [HILL[0] + Math.cos(a) * r, HILL[1] + Math.sin(a) * r, i % 2 ? 1.3 : 0.65]
})
// titik angka "6" raksasa di langit di atas candi (bidang menghadap ke desa)
const SIX: [number, number][] = [
  [0.55, 1.0],
  [0.0, 0.92],
  [-0.42, 0.45],
  [-0.5, -0.2],
  [-0.22, -0.78],
  [0.32, -0.74],
  [0.5, -0.22],
  [-0.05, -0.02],
]
const BALLOON_AT: [number, number, number, string, string][] = [
  [-4.7, -3.4, 1.32, 'S', '#e8697d'],
  [6.3, -7.4, 1.3, 'A', '#f2b84b'],
  [-6.6, 5.4, 0.62, 'T', '#6fb0d9'],
  [5.8, 9.2, 1.35, 'U', '#8cc97a'],
]
// gerbang hati, berurutan: keliling desa lewat jalan setapak
const GATES: [number, number, number][] = [
  [6.6, -14.4, 0],
  [6.6, -8.0, 0],
  [2.6, -4.6, Math.PI / 2],
  [0, 0.4, 0],
  [-9.5, 1, Math.PI / 2],
  [-16, -3.4, 0],
  [-16, -12.6, 0],
  [-6.5, -16, Math.PI / 2],
]

// keadaan benda-benda tantangan (di luar React, dibaca tiap frame)
interface Item {
  home: THREE.Vector3
  pos: THREE.Vector3
  got: boolean
  gotAt: number
  fled: number
}
const items: Item[] = []
const fix = (x: number, z: number) => {
  const p = new THREE.Vector3(x, 0, z)
  resolve(p, 'village', 0.45)
  return p
}

// ── alur ────────────────────────────────────────────────────────────────────────
function startChallenge(id: ChId) {
  const g = useGame.getState()
  if (useCh.getState().id) return
  const intro = id === 'ticket' ? STORY.chTicket : id === 'prambanan' ? STORY.chFirefly : id === 'cake' ? STORY.chBalloon : STORY.chRide
  // langit gelap dulu supaya kunang-kunang terlihat saat dialog
  if (id === 'prambanan') daytime.force = 2
  say(intro, () => begin(id))
  g.flag('ch-seen-' + id)
}

function begin(id: ChId) {
  items.length = 0
  const now = gameNow()
  const info = CH_INFO[id]
  if (id === 'ticket') {
    for (const [x, z, h] of TICKET_AT) {
      const p = fix(x, z)
      items.push({ home: new THREE.Vector3(p.x, h, p.z), pos: new THREE.Vector3(STAGE_C[0], 1.6, STAGE_C[1]), got: false, gotAt: 0, fled: 0 })
    }
    snd.whoosh()
    lookAt([STAGE_C[0] + 2, 4.2, STAGE_C[1] + 9], [STAGE_C[0], 1, STAGE_C[1] + 1], 3200)
  } else if (id === 'prambanan') {
    for (const [x, z, h] of FIRE_AT) {
      const p = fix(x, z)
      items.push({ home: new THREE.Vector3(p.x, h, p.z), pos: new THREE.Vector3(p.x, h, p.z), got: false, gotAt: 0, fled: 0 })
    }
    daytime.force = 2
  } else if (id === 'cake') {
    for (const [x, z, h] of BALLOON_AT) {
      const p = fix(x, z)
      items.push({ home: new THREE.Vector3(p.x, h, p.z), pos: new THREE.Vector3(p.x, h, p.z), got: false, gotAt: 0, fled: 0 })
    }
  } else {
    for (const [x, z] of GATES) items.push({ home: new THREE.Vector3(x, 0, z), pos: new THREE.Vector3(x, 0, z), got: false, gotAt: 0, fled: 0 })
    nav.ride = true
    nav.pos.set(MOTOR[0] - 1.4, 0, MOTOR[1])
    nav.heading = Math.PI
    nav.camSnap = 0
    nav.path = []
    nav.target = null
    snd.door()
  }
  useCh.setState({ id, got: 0, total: info.total, t0: now, limit: info.limit, done: false })
}

function lookAt(pos: [number, number, number], look: [number, number, number], ms: number, fov = 50) {
  lookShot.pos.set(...pos)
  lookShot.look.set(...look)
  lookShot.fov = fov
  cue('look', ms)
}

function cancelChallenge(silent = false) {
  const id = useCh.getState().id
  if (!id) return
  items.length = 0
  if (id === 'route') endRide()
  if (id === 'prambanan') daytime.force = null
  useCh.setState({ id: null, got: 0, done: false })
  if (!silent) toast('tantangan dihentikan. datangi tandanya lagi kapan saja')
}

function endRide() {
  nav.ride = false
  nav.pos.set(MOTOR[0] - 1.4, 0, MOTOR[1])
  nav.heading = Math.PI / 2
  nav.camSnap = Math.PI / 2 + Math.PI
  nav.path = []
  nav.target = null
}

// angka didapat: tandai bukti terpecahkan (kartu "terpecahkan" + foto kenangan muncul)
// sebelum kartu muncul: "gema kenangan" — siluet bercahaya kita berdua muncul sebentar di dekatmu
export const echo = { t0: -1, x: 0, z: 0, yaw: 0 }
function award(id: EvidenceId) {
  const yaw = nav.camYaw
  // di depan pemain, agak ke kanan layar (tidak tertutup badan pemain)
  const fx = -Math.sin(yaw)
  const fz = -Math.cos(yaw)
  const rx = Math.cos(yaw)
  const rz = -Math.sin(yaw)
  // kanan dulu; kalau terhalang bangunan/pohon, pindah ke kiri
  let side = 1
  for (const sd of [1, -1]) {
    const v = new THREE.Vector3(nav.pos.x + fx * 1.8 + rx * 1.5 * sd, 0, nav.pos.z + fz * 1.8 + rz * 1.5 * sd)
    const before = v.clone()
    resolve(v, 'village', 0.8)
    if (v.distanceTo(before) < 0.05) {
      side = sd
      break
    }
    side = -1
  }
  const ev = new THREE.Vector3(nav.pos.x + fx * 1.8 + rx * 1.5 * side, 0, nav.pos.z + fz * 1.8 + rz * 1.5 * side)
  resolve(ev, 'village', 0.6)
  echo.x = ev.x
  echo.z = ev.z
  echo.yaw = yaw
  echo.t0 = gameNow()
  useCh.setState({ busy: true })
  snd.sparkle()
  lookAt([nav.pos.x - fx * 3.0 - rx * 1.1 * side, 1.45, nav.pos.z - fz * 3.0 - rz * 1.1 * side], [(echo.x + nav.pos.x) / 2, 0.75, (echo.z + nav.pos.z) / 2], 3800, 50)
  setTimeout(() => {
    const g = useGame.getState()
    useGame.setState({ active: id })
    g.solve()
    useCh.setState({ busy: false })
  }, 3400)
}

function finish(id: ChId) {
  useCh.setState({ done: true })
  snd.fanfare()
  burst(nav.pos.x, 1, nav.pos.z)
  if (id === 'ticket') {
    useGame.getState().flag('ch-ticket')
    setTimeout(() => {
      useCh.setState({ id: null })
      say(STORY.chTicketDone, () => useGame.getState().open('ticket'))
    }, 900)
  } else if (id === 'prambanan') {
    // kunang-kunang terbang ke langit membentuk angka; kamera mendongak
    const [cx, cz] = HILL
    lookAt([cx + 9, 2.2, cz + 9], [cx - 1.5, 8.5, cz - 1.5], 6200, 56)
    setTimeout(() => {
      say(STORY.chFireflyDone, () => {
        useCh.setState({ id: null })
        daytime.force = null
        award('prambanan')
      })
    }, 4200)
  } else if (id === 'cake') {
    setTimeout(() => {
      say(STORY.chBalloonDone, () => {
        useCh.setState({ id: null })
        award('cake')
      })
    }, 700)
  } else {
    const sec = (gameNow() - useCh.getState().t0) / 1000
    const stars = sec < 30 ? 3 : sec < 40 ? 2 : 1
    if (stars >= 3) earn('rider')
    toast(`sampai dalam ${sec.toFixed(1)} detik · ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`, 3600)
    setTimeout(() => {
      endRide()
      useCh.setState({ id: null })
      say(STORY.chRideDone(stars), () => award('route'))
    }, 900)
  }
}

// ── tampilan & logika per frame ─────────────────────────────────────────────────
let glow: THREE.Texture | null = null
function glowTex() {
  if (glow) return glow
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.25, 'rgba(255,255,255,.55)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 64, 64)
  glow = new THREE.CanvasTexture(c)
  return glow
}

function letterTex(ch: string, color: string) {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const x = c.getContext('2d')!
  x.fillStyle = color
  x.beginPath()
  x.arc(64, 64, 60, 0, Math.PI * 2)
  x.fill()
  x.fillStyle = '#fffaf0'
  x.font = '900 84px "Baloo 2", system-ui, sans-serif'
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.fillText(ch, 64, 70)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

const reach = (it: Item) => {
  const d = Math.hypot(it.pos.x - nav.pos.x, it.pos.z - nav.pos.z)
  // tinggi > 1 hanya terjangkau sambil melompat
  return d < (useCh.getState().id === 'prambanan' ? 1.05 : 0.85) && it.pos.y < 0.95 + jumpY() * 1.6
}

function collect(i: number) {
  const it = items[i]
  it.got = true
  it.gotAt = gameNow()
  const n = items.filter((x) => x.got).length
  useCh.setState({ got: n })
  snd.pickup()
  sfx('fx_ting_1.26', 0.4)
  burst(it.pos.x, it.pos.y, it.pos.z)
}

export function Challenges() {
  const id = useCh((s) => s.id)
  return (
    <group>
      <ChLogic />
      {id === 'ticket' && <TicketPieces />}
      {id === 'prambanan' && <Fireflies />}
      {id === 'cake' && <Balloons />}
      {id === 'route' && <Gates />}
      <Scooterette />
      <Echo />
    </group>
  )
}

// pengambilan benda, kabur kecil, batas waktu
function ChLogic() {
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const S = useCh.getState()
    if (!S.id || S.done) return
    const g = useGame.getState()
    if (g.phase !== 'world') return
    if (talking()) return
    if (S.id === 'route') {
      const next = items.findIndex((x) => !x.got)
      const gt = items[next]
      if (gt && Math.hypot(gt.pos.x - nav.pos.x, gt.pos.z - nav.pos.z) < 1.5) {
        collect(next)
        if (next === items.length - 1) finish('route')
      }
      if ((gameNow() - S.t0) / 1000 > S.limit) {
        items.length = 0
        endRide()
        useCh.setState({ id: null, got: 0 })
        snd.bad()
        say(STORY.chRideFail)
      }
      return
    }
    for (let i = 0; i < items.length; i++) {
      const it = items[i]
      if (it.got) continue
      if (S.id === 'ticket') {
        // sobekan kabur sedikit saat didekati (tiap sobekan cuma bisa kabur ±3 m, lalu "lelah")
        const dx = it.home.x - nav.pos.x
        const dz = it.home.z - nav.pos.z
        const d = Math.hypot(dx, dz)
        if (d < 1.9 && it.fled < 3) {
          const k = (1 - d / 1.9) * 1.25 * dt
          const nx = it.home.x + (dx / Math.max(d, 0.01)) * k
          const nz = it.home.z + (dz / Math.max(d, 0.01)) * k
          const p = new THREE.Vector3(nx, 0, nz)
          resolve(p, 'village', 0.3)
          it.fled += Math.hypot(p.x - it.home.x, p.z - it.home.z)
          it.home.x = p.x
          it.home.z = p.z
        }
      }
      if (reach(it)) {
        collect(i)
        if (items.every((x) => x.got)) finish(S.id)
        break
      }
    }
  })
  return null
}

const BEAM_MAT = new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide, fog: false })
// tiang cahaya tipis: membantu menemukan benda dari jauh di dunia yang luas (hilang setelah diambil)
function Beam({ i }: { i: number }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const m = ref.current
    const it = items[i]
    if (!m || !it) return
    m.visible = !it.got
    m.position.set(it.home.x, 4, it.home.z)
  })
  return (
    <mesh ref={ref} material={BEAM_MAT} name="ch-beam">
      <cylinderGeometry args={[0.12, 0.12, 8, 8, 1, true]} />
    </mesh>
  )
}

function TicketPieces() {
  const refs = useRef<(THREE.Group | null)[]>([])
  const mat = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 64
    c.height = 40
    const x = c.getContext('2d')!
    x.fillStyle = '#fbf1dc'
    x.fillRect(0, 0, 64, 40)
    x.strokeStyle = '#b0353d'
    x.lineWidth = 4
    x.strokeRect(3, 3, 58, 34)
    x.fillStyle = '#b0353d'
    x.fillRect(10, 12, 30, 5)
    x.fillRect(10, 22, 20, 4)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide })
  }, [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const now = gameNow()
    const age = (now - useCh.getState().t0) / 1000
    items.forEach((it, i) => {
      const g = refs.current[i]
      if (!g) return
      if (it.got) {
        g.visible = false
        return
      }
      // terbang dari panggung ke tempatnya (1.6 detik pertama), lalu melayang-layang
      const k = Math.min(1, age / 1.6)
      const e = 1 - (1 - k) * (1 - k)
      it.pos.set(
        THREE.MathUtils.lerp(STAGE_C[0], it.home.x, e),
        THREE.MathUtils.lerp(1.6, it.home.y, e) + Math.sin(k * Math.PI) * 3 + Math.sin(t * 2.2 + i) * 0.1,
        THREE.MathUtils.lerp(STAGE_C[1], it.home.z, e),
      )
      g.position.copy(it.pos)
      g.rotation.set(Math.sin(t * 3 + i) * 0.6, t * 1.5 + i, Math.cos(t * 2.4 + i) * 0.5)
    })
  })
  return (
    <group>
      {items.map((_, i) => (
        <group key={i}>
          <group ref={(g) => void (refs.current[i] = g)}>
            <mesh material={mat}>
              <planeGeometry args={[0.36, 0.22]} />
            </mesh>
            <sprite scale={[0.9, 0.9, 1]}>
              <spriteMaterial map={glowTex()} color="#fff2b8" transparent depthWrite={false} opacity={0.6} />
            </sprite>
          </group>
          <Beam i={i} />
        </group>
      ))}
    </group>
  )
}

function Fireflies() {
  const refs = useRef<(THREE.Group | null)[]>([])
  const right = useMemo(() => {
    // bidang angka menghadap ke arah desa (pusat pulau)
    const f = new THREE.Vector2(-8.8 - HILL[0], -8.8 - HILL[1]).normalize()
    return new THREE.Vector2(f.y, -f.x).multiplyScalar(-1)
  }, [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const now = gameNow()
    items.forEach((it, i) => {
      const g = refs.current[i]
      if (!g) return
      if (it.got) {
        // terbang ke titik angka 6 di langit
        const k = Math.min(1, (now - it.gotAt) / 2200)
        const e = k * k * (3 - 2 * k)
        const [sx, sy] = SIX[i]
        const tx = HILL[0] + right.x * sx * 3.2
        const tz = HILL[1] + right.y * sx * 3.2
        const ty = 9.5 + sy * 3.2
        g.position.set(THREE.MathUtils.lerp(it.pos.x, tx, e), THREE.MathUtils.lerp(it.pos.y, ty, e) + Math.sin(k * Math.PI) * 1.5, THREE.MathUtils.lerp(it.pos.z, tz, e))
        g.scale.setScalar(1 + e * 2.2 + Math.sin(t * 5 + i) * 0.15)
        return
      }
      it.pos.set(it.home.x + Math.sin(t * 0.7 + i * 1.3) * 0.7, it.home.y + Math.sin(t * 1.6 + i) * 0.18, it.home.z + Math.cos(t * 0.55 + i * 2.1) * 0.7)
      g.position.copy(it.pos)
      g.scale.setScalar(0.85 + Math.sin(t * 6 + i * 2) * 0.25)
    })
  })
  const body = toon('#f3ff9a', { emissive: '#d8ff6a' })
  return (
    <group>
      {items.map((_, i) => (
        <group key={i}>
          <group ref={(g) => void (refs.current[i] = g)}>
            <mesh material={body}>
              <sphereGeometry args={[0.07, 10, 8]} />
            </mesh>
            <sprite scale={[0.5, 0.5, 1]}>
              <spriteMaterial map={glowTex()} color="#e4ff7a" transparent depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
            </sprite>
          </group>
          <Beam i={i} />
        </group>
      ))}
    </group>
  )
}

function Balloons() {
  const refs = useRef<(THREE.Group | null)[]>([])
  const tex = useMemo(() => BALLOON_AT.map(([, , , ch, c]) => letterTex(ch, c)), [])
  const string = toon('#f4efe6')
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    let held = 0
    items.forEach((it, i) => {
      const g = refs.current[i]
      if (!g) return
      if (it.got) {
        // balon yang sudah diambil ikut melayang di atas pemain
        const a = held * 1.3 + t * 0.4
        held++
        const goal = new THREE.Vector3(nav.pos.x + Math.cos(a) * 0.35, 2.3 + held * 0.12 + Math.sin(t * 1.4 + i) * 0.06, nav.pos.z + Math.sin(a) * 0.35)
        g.position.lerp(goal, 0.08)
        g.rotation.z = Math.sin(t * 1.2 + i) * 0.1
        return
      }
      it.pos.copy(it.home)
      g.position.set(it.home.x + Math.sin(t * 0.9 + i) * 0.08, it.home.y + 1.0 + Math.sin(t * 1.3 + i) * 0.06, it.home.z)
      g.rotation.z = Math.sin(t * 1.1 + i) * 0.12
    })
  })
  return (
    <group>
      {items.map((it, i) => (
        <group key={i}>
          <group ref={(g) => void (refs.current[i] = g)} position={[it.home.x, it.home.y + 1, it.home.z]}>
            <mesh material={toon(BALLOON_AT[i][4])} scale={[1, 1.18, 1]}>
              <sphereGeometry args={[0.32, 20, 16]} />
            </mesh>
            <sprite position={[0, 0, 0.36]} scale={[0.42, 0.42, 1]}>
              <spriteMaterial map={tex[i]} depthWrite={false} />
            </sprite>
            {/* tali menjuntai sampai ketinggian yang harus diraih */}
            <mesh material={string} position={[0, -0.75, 0]}>
              <cylinderGeometry args={[0.008, 0.008, 1.0, 4]} />
            </mesh>
          </group>
          <Beam i={i} />
        </group>
      ))}
    </group>
  )
}

function Gates() {
  const refs = useRef<(THREE.Group | null)[]>([])
  const on = toon('#ff7fa6', { emissive: '#ff4f86' })
  const off = toon('#f7c6d6', { transparent: true, opacity: 0.45 })
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const next = items.findIndex((x) => !x.got)
    items.forEach((it, i) => {
      const g = refs.current[i]
      if (!g) return
      const mesh = g.children[0] as THREE.Mesh
      mesh.material = i === next ? on : off
      g.visible = !it.got
      const s = i === next ? 1 + Math.sin(t * 5) * 0.06 : 0.85
      g.scale.setScalar(s)
    })
  })
  return (
    <group>
      {items.map((it, i) => (
        <group key={i}>
          <group ref={(g) => void (refs.current[i] = g)} position={[it.home.x, 1.15, it.home.z]} rotation={[0, GATES[i][2], 0]}>
            <mesh>
              <torusGeometry args={[1.05, 0.09, 10, 36]} />
            </mesh>
          </group>
          <Beam i={i} />
        </group>
      ))}
    </group>
  )
}

// motor kecil di bawah pemain saat tantangan Boncengan
function Scooterette() {
  const ref = useRef<THREE.Group>(null)
  const body = toon('#7fc8b8')
  const dark = toon('#3a3a44')
  const seat = toon('#6b4a3a')
  const chrome = toon('#dfe6ea')
  useFrame(({ clock }) => {
    const g = ref.current
    if (!g) return
    g.visible = nav.ride
    if (!nav.ride) return
    g.position.set(nav.pos.x, Math.sin(clock.elapsedTime * 18) * 0.01 * nav.speed, nav.pos.z)
    g.rotation.y = nav.heading
  })
  return (
    <group ref={ref} visible={false}>
      <mesh material={body} position={[0, 0.3, 0.05]}>
        <boxGeometry args={[0.36, 0.16, 0.9]} />
      </mesh>
      <mesh material={seat} position={[0, 0.4, -0.12]}>
        <boxGeometry args={[0.32, 0.08, 0.46]} />
      </mesh>
      <mesh material={body} position={[0, 0.55, 0.46]} rotation={[0.25, 0, 0]}>
        <boxGeometry args={[0.32, 0.5, 0.1]} />
      </mesh>
      <mesh material={chrome} position={[0, 0.84, 0.5]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.025, 0.025, 0.6, 6]} />
      </mesh>
      {[0.48, -0.38].map((z) => (
        <mesh key={z} material={dark} position={[0, 0.17, z]} rotation={[0, 0, Math.PI / 2]}>
          <torusGeometry args={[0.13, 0.055, 8, 16]} />
        </mesh>
      ))}
    </group>
  )
}

chApi.start = startChallenge
chApi.cancel = cancelChallenge

const GHOST = new THREE.MeshBasicMaterial({ color: '#ffd59a', transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
function ghostify(o: THREE.Object3D | null) {
  o?.traverse((m) => {
    const mesh = m as THREE.Mesh
    if (mesh.isMesh) {
      const mat = mesh.material as THREE.Material
      // garis tepi disembunyikan, sisanya jadi cahaya lembut
      if ((mat as THREE.MeshBasicMaterial).side === THREE.BackSide) mesh.visible = false
      else mesh.material = GHOST
    }
  })
}
function Echo() {
  const ref = useRef<THREE.Group>(null)
  const pair = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const g = ref.current
    if (!g) return
    const k = (gameNow() - echo.t0) / 3800
    const on = echo.t0 > 0 && k < 1
    g.visible = on
    if (!on) return
    ghostify(pair.current)
    g.position.set(echo.x, 0.05 + Math.sin(clock.elapsedTime * 1.4) * 0.05, echo.z)
    // berdua saling berhadapan sedikit ke arah kamera
    g.rotation.y = echo.yaw
    GHOST.opacity = 0.62 * Math.min(1, k * 4) * Math.min(1, (1 - k) * 4)
  })
  return (
    <group ref={ref} visible={false}>
      <group ref={pair}>
        <Chibi look={LOOKS.her} position={[-0.32, 0, 0]} rotation={0.7} wave />
        <Chibi look={LOOKS.me} position={[0.32, 0, 0]} rotation={-0.7} />
      </group>
      <sprite scale={[3.2, 3.2, 1]} position={[0, 1, 0]}>
        <spriteMaterial map={glowTex()} color="#ffd9a0" transparent depthWrite={false} opacity={0.35} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  )
}
