import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { daytime } from './daytime'
import { sparks } from './fx'
import { nav } from './nav'
import { LITE } from './quality'

// Efek partikel tambahan (satu InstancedMesh per jenis, tanpa alokasi per frame):
//  • Kilau: bintang kecil + gelombang cincin setiap ada burst() (ambil hati, mainan, rahasia, tantangan)
//  • Kelopak & daun melayang turun di sekitar pemain (siang/senja), lebih banyak di taman
//  • Serbuk sari keemasan berkilau di cahaya matahari
// Semua material additive / tanpa depthWrite, mengikuti kamera (billboard).

const tmpM = new THREE.Matrix4()
const tmpQ = new THREE.Quaternion()
const tmpS = new THREE.Vector3()
const tmpP = new THREE.Vector3()
const tmpE = new THREE.Euler()
const tmpC = new THREE.Color()

// tekstur kecil dari kanvas (sekali saja)
function tex(draw: (c: CanvasRenderingContext2D, s: number) => void, s = 64) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = s
  draw(cv.getContext('2d')!, s)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
let starTex: THREE.Texture | null = null
let ringTex: THREE.Texture | null = null
let petalTex: THREE.Texture | null = null
let dotTex: THREE.Texture | null = null
function textures() {
  if (starTex) return { starTex, ringTex: ringTex!, petalTex: petalTex!, dotTex: dotTex! }
  starTex = tex((c, s) => {
    const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.25, 'rgba(255,255,255,0.6)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = g
    c.fillRect(0, 0, s, s)
    // bintang 4 sudut di tengah
    c.fillStyle = '#fff'
    c.beginPath()
    const m = s / 2
    c.moveTo(m, 2)
    c.quadraticCurveTo(m, m, s - 2, m)
    c.quadraticCurveTo(m, m, m, s - 2)
    c.quadraticCurveTo(m, m, 2, m)
    c.quadraticCurveTo(m, m, m, 2)
    c.fill()
  })
  ringTex = tex((c, s) => {
    c.strokeStyle = '#fff'
    c.lineWidth = s * 0.06
    c.beginPath()
    c.arc(s / 2, s / 2, s * 0.42, 0, Math.PI * 2)
    c.stroke()
  }, 128)
  petalTex = tex((c, s) => {
    c.fillStyle = '#fff'
    c.beginPath()
    c.ellipse(s / 2, s / 2, s * 0.22, s * 0.42, 0, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = 'rgba(0,0,0,0.12)'
    c.fillRect(s / 2 - 1, s * 0.2, 2, s * 0.6)
  })
  dotTex = tex((c, s) => {
    const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.4, 'rgba(255,255,255,0.35)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = g
    c.fillRect(0, 0, s, s)
  }, 32)
  return { starTex, ringTex, petalTex, dotTex }
}

const SPARK_COLORS = ['#fff6c8', '#ffd166', '#ff9fb5', '#bfe6ff', '#ffffff']

// ---------------------------------------------------------------------------
// Kilau + cincin

function Bursts() {
  const N = 72
  const R = 8
  const { starTex: st, ringTex: rt } = textures()
  const sp = useMemo(() => Array.from({ length: N }, () => ({ life: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 1 })), [])
  const rg = useMemo(() => Array.from({ length: R }, () => ({ life: 0, p: new THREE.Vector3() })), [])
  const ip = useRef(0)
  const ir = useRef(0)
  const stars = useRef<THREE.InstancedMesh>(null)
  const rings = useRef<THREE.InstancedMesh>(null)
  const geo = useMemo(() => new THREE.PlaneGeometry(1, 1), [])
  const camera = useThree((s) => s.camera)
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    // burst baru dari antrean bersama (fx.ts)
    while (sparks.length) {
      const b = sparks.shift()!
      for (let k = 0; k < 14; k++) {
        const p = sp[ip.current]
        ip.current = (ip.current + 1) % N
        p.life = 0
        p.max = 0.6 + Math.random() * 0.5
        p.p.set(b.x, b.y + 0.4, b.z)
        const a = Math.random() * Math.PI * 2
        const up = 1.4 + Math.random() * 2.2
        const out = 1 + Math.random() * 1.6
        p.v.set(Math.cos(a) * out, up, Math.sin(a) * out)
        p.s = 0.12 + Math.random() * 0.14
        stars.current?.setColorAt((ip.current + N - 1) % N, tmpC.set(SPARK_COLORS[k % SPARK_COLORS.length]))
      }
      const r = rg[ir.current]
      ir.current = (ir.current + 1) % R
      r.life = 0.0001
      r.p.set(b.x, 0.06, b.z)
    }
    const m = stars.current
    if (m) {
      tmpQ.copy(camera.quaternion)
      for (let i = 0; i < N; i++) {
        const p = sp[i]
        if (p.life < p.max && p.max > 0) {
          p.life += dt
          p.v.y -= 5.5 * dt
          p.v.multiplyScalar(1 - 1.5 * dt)
          p.p.addScaledVector(p.v, dt)
          const k = 1 - p.life / p.max
          const s = p.s * (k > 0.8 ? (1 - k) * 5 : k) * 1.4
          tmpS.setScalar(Math.max(0.0001, s))
          tmpM.compose(p.p, tmpQ, tmpS)
        } else tmpM.makeScale(0, 0, 0)
        m.setMatrixAt(i, tmpM)
      }
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
    const rr = rings.current
    if (rr) {
      tmpQ.setFromEuler(tmpE.set(-Math.PI / 2, 0, 0))
      for (let i = 0; i < R; i++) {
        const r = rg[i]
        if (r.life > 0 && r.life < 0.6) {
          r.life += dt
          const k = r.life / 0.6
          tmpS.setScalar(0.4 + k * 2.6)
          tmpM.compose(r.p, tmpQ, tmpS)
          rr.setColorAt(i, tmpC.setScalar(1 - k))
        } else tmpM.makeScale(0, 0, 0)
        rr.setMatrixAt(i, tmpM)
      }
      rr.instanceMatrix.needsUpdate = true
      if (rr.instanceColor) rr.instanceColor.needsUpdate = true
    }
  })
  return (
    <>
      <instancedMesh ref={stars} args={[geo, undefined, N]} frustumCulled={false} renderOrder={20}>
        <meshBasicMaterial map={st} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={rings} args={[geo, undefined, R]} frustumCulled={false} renderOrder={19}>
        <meshBasicMaterial map={rt} color="#fff2c0" transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </instancedMesh>
    </>
  )
}

// ---------------------------------------------------------------------------
// Kelopak & daun melayang di sekitar pemain

const PETAL_COLORS = ['#ffc2d6', '#ffd9e6', '#ffffff', '#ffb3c7', '#b9de8a', '#e6d27a']
function Petals() {
  const N = LITE ? 18 : 42
  const { petalTex: pt } = textures()
  const ref = useRef<THREE.InstancedMesh>(null)
  const geo = useMemo(() => new THREE.PlaneGeometry(0.11, 0.11), [])
  const ps = useMemo(
    () =>
      Array.from({ length: N }, (_, i) => ({
        p: new THREE.Vector3(0, -99, 0),
        ph: Math.random() * 10,
        sp: 0.25 + Math.random() * 0.35,
        sw: 0.3 + Math.random() * 0.5,
        rot: new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6),
        rv: new THREE.Vector3(1 + Math.random() * 3, 1 + Math.random() * 3, Math.random() * 2),
        c: i,
      })),
    [N],
  )
  const inited = useRef(false)
  useFrame(({ clock }, dtRaw) => {
    const m = ref.current
    if (!m) return
    const dt = Math.min(dtRaw, 0.05)
    if (!inited.current) {
      inited.current = true
      ps.forEach((_, i) => m.setColorAt(i, tmpC.set(PETAL_COLORS[i % PETAL_COLORS.length])))
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
    const t = clock.elapsedTime
    // malam: kelopak berhenti; taman: lebih banyak (yang aktif sesuai densitas)
    const night = daytime.v > 1.6
    const garden = nav.pos.x > 17.2
    const active = night || nav.scene !== 'village' ? 0 : garden ? N : Math.floor(N * 0.55)
    const wind = Math.sin(t * 0.3) * 0.4 + 0.6
    for (let i = 0; i < N; i++) {
      const q = ps[i]
      if (i >= active) {
        tmpM.makeScale(0, 0, 0)
        m.setMatrixAt(i, tmpM)
        continue
      }
      // lahir kembali di atas sekitar pemain bila jatuh ke tanah / terlalu jauh
      const dx = q.p.x - nav.pos.x
      const dz = q.p.z - nav.pos.z
      if (q.p.y < 0.05 || dx * dx + dz * dz > 120) {
        const a = Math.random() * Math.PI * 2
        const r = 2 + Math.random() * 8
        q.p.set(nav.pos.x + Math.cos(a) * r, 3 + Math.random() * 3.5, nav.pos.z + Math.sin(a) * r)
      }
      q.p.y -= q.sp * dt
      q.p.x += (Math.sin(t * q.sw + q.ph) * 0.35 + wind * 0.45) * dt
      q.p.z += Math.cos(t * q.sw * 0.8 + q.ph) * 0.25 * dt
      q.rot.addScaledVector(q.rv, dt)
      tmpQ.setFromEuler(tmpE.set(q.rot.x, q.rot.y, q.rot.z))
      tmpS.setScalar(q.p.y < 0.4 ? Math.max(0.0001, q.p.y / 0.4) : 1)
      tmpM.compose(q.p, tmpQ, tmpS)
      m.setMatrixAt(i, tmpM)
    }
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[geo, undefined, N]} frustumCulled={false}>
      <meshBasicMaterial map={pt} alphaTest={0.4} side={THREE.DoubleSide} toneMapped={false} />
    </instancedMesh>
  )
}

// ---------------------------------------------------------------------------
// Serbuk sari keemasan di cahaya matahari (siang), berkelip lembut

function Motes() {
  const N = LITE ? 20 : 48
  const { dotTex: dt0 } = textures()
  const ref = useRef<THREE.InstancedMesh>(null)
  const mat = useRef<THREE.MeshBasicMaterial>(null)
  const geo = useMemo(() => new THREE.PlaneGeometry(1, 1), [])
  const ps = useMemo(() => Array.from({ length: N }, () => ({ o: new THREE.Vector3((Math.random() - 0.5) * 16, 0.4 + Math.random() * 3.2, (Math.random() - 0.5) * 16), ph: Math.random() * 10, s: 0.05 + Math.random() * 0.06 })), [N])
  const camera = useThree((s) => s.camera)
  useFrame(({ clock }) => {
    const m = ref.current
    if (!m || !mat.current) return
    const t = clock.elapsedTime
    const v = daytime.v
    // siang terang, senja keemasan, malam hilang (kunang-kunang sudah ada)
    mat.current.opacity = nav.scene === 'village' ? Math.max(0, 1 - Math.max(0, v - 1)) * 0.85 : 0
    mat.current.color.set(v > 0.6 ? '#ffc98a' : '#fff4c2')
    tmpQ.copy(camera.quaternion)
    for (let i = 0; i < N; i++) {
      const q = ps[i]
      // posisi relatif pemain, dibungkus dalam kotak 16 m supaya selalu ada di sekitar
      const wx = ((((q.o.x + Math.sin(t * 0.13 + q.ph) * 1.2 - nav.pos.x) % 16) + 24) % 16) - 8 + nav.pos.x
      const wz = ((((q.o.z + Math.cos(t * 0.11 + q.ph) * 1.2 - nav.pos.z) % 16) + 24) % 16) - 8 + nav.pos.z
      tmpP.set(wx, q.o.y + Math.sin(t * 0.4 + q.ph) * 0.3, wz)
      const tw = 0.55 + 0.45 * Math.sin(t * 2.2 + q.ph * 3)
      tmpS.setScalar(q.s * tw)
      tmpM.compose(tmpP, tmpQ, tmpS)
      m.setMatrixAt(i, tmpM)
    }
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[geo, undefined, N]} frustumCulled={false} renderOrder={18}>
      <meshBasicMaterial ref={mat} map={dt0} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </instancedMesh>
  )
}

export function Fx({ scene }: { scene: 'village' | 'room' }) {
  return (
    <>
      <Bursts />
      {scene === 'village' && <Petals />}
      {scene === 'village' && <Motes />}
    </>
  )
}
