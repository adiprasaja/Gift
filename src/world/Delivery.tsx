import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { DELIVER_DIST, destOf, useDeliveryOffer, wobble } from '../delivery'
import { setDecor } from '../decor'
import { talking } from '../dialog'
import { HOOKS } from '../hooks'
import { photoApi, usePhotoMode, usePhotos } from '../photo'
import { useGame } from '../store'
import { useFinale, useTheater } from '../theater'
import { openJournal } from '../ui/journalTab'
import { finishDelivery, finishOrder, giveToPost } from './actions'
import { useCh } from './chState'
import { nav } from './nav'
import { build, mergeAll, type Part } from './pieces'

// C3: kotak kue / buket yang dibawa pemain (jalan kaki: dipeluk di depan; motor: di boncengan belakang).
// Goyangan = pegas sederhana yang didorong belokan tajam & benturan. MURNI visual: tidak mengubah hadiah.
// Satu mesh warna-verteks (1 draw call), tanpa bayangan, hanya tampil saat ada antaran.

if (HOOKS) Object.assign(window, { __f3: { finishOrder, giveToPost, setDecor, photoApi, usePhotos, usePhotoMode, useDeliveryOffer, wobble, openJournal } })

const CAKE: Part[] = [
  { s: ['box', 0.34, 0.24, 0.34], c: '#ffd0dc', p: [0, 0.12, 0] },
  { s: ['box', 0.36, 0.03, 0.06], c: '#ffffff', p: [0, 0.245, 0] },
  { s: ['box', 0.06, 0.03, 0.36], c: '#ffffff', p: [0, 0.245, 0] },
  { s: ['box', 0.36, 0.245, 0.05], c: '#ffffff', p: [0, 0.12, 0] },
  { s: ['torus', 0.05, 0.022], c: '#ff6b8a', p: [-0.05, 0.28, 0], r: [0, 0, 0.5] },
  { s: ['torus', 0.05, 0.022], c: '#ff6b8a', p: [0.05, 0.28, 0], r: [0, 0, -0.5] },
  { s: ['ball', 0.03, 8], c: '#ff6b8a', p: [0, 0.27, 0] },
]
const BOUQUET: Part[] = [
  { s: ['cone', 0.14, 0.36, 10], c: '#f6e7cf', p: [0, 0.14, 0], r: [Math.PI, 0, 0] },
  { s: ['ball', 0.085, 10], c: '#ff8fab', p: [-0.06, 0.34, 0.02] },
  { s: ['ball', 0.08, 10], c: '#ffd166', p: [0.07, 0.35, -0.01] },
  { s: ['ball', 0.08, 10], c: '#c3a6ff', p: [0, 0.37, -0.07] },
  { s: ['ball', 0.07, 10], c: '#ffffff', p: [0.01, 0.36, 0.08] },
  { s: ['ball', 0.06, 8], c: '#7ccf6c', p: [-0.1, 0.28, -0.06] },
  { s: ['torus', 0.07, 0.02], c: '#e0527a', p: [0, 0.12, 0], r: [Math.PI / 2, 0, 0] },
]

export function DeliveryBox() {
  const kind = useGame((s) => s.delivery?.kind ?? null)
  const mesh = useRef<THREE.Mesh>(null)
  const merged = useMemo(() => (kind ? mergeAll([build(kind === 'kue' ? CAKE : BOUQUET)]) : null), [kind])
  const st = useRef({ head: nav.heading, speed: 0, th: 0, w: 0, side: 0 })
  useFrame((_, dtRaw) => {
    const m = mesh.current
    const g = useGame.getState()
    const d = g.delivery
    const on = !!d && g.phase === 'world' && nav.scene === 'village' && useFinale.getState().step === 'off'
    if (!m) return
    m.visible = on
    if (!on || !d) {
      wobble.v = 0
      return
    }
    const dt = Math.min(dtRaw, 0.05)
    const s = st.current
    // dorongan: laju belok × kecepatan (motor lebih terasa) + rem/benturan mendadak
    let dh = nav.heading - s.head
    dh = Math.atan2(Math.sin(dh), Math.cos(dh))
    s.head = nav.heading
    const turn = dt > 0 ? dh / dt : 0
    const k = nav.ride ? 1 : 0.35
    const brake = Math.max(0, s.speed - nav.speed) / Math.max(dt, 1e-3)
    s.speed = nav.speed
    const push = turn * nav.speed * 0.9 * k + (brake > 4 ? brake * 0.02 * k : 0) * Math.sign(s.th || 1) + wobble.kick
    wobble.kick = 0
    // pegas teredam: kembali tegak dengan sendirinya
    s.w += (push - 60 * s.th - 7 * s.w) * dt
    s.th = THREE.MathUtils.clamp(s.th + s.w * dt, -0.5, 0.5)
    wobble.v = Math.min(1, Math.abs(s.th) / 0.35)
    wobble.peak = Math.max(wobble.peak, wobble.v)
    // posisi: dipeluk di depan dada saat jalan, di boncengan saat naik motor
    const fx = Math.sin(nav.heading)
    const fz = Math.cos(nav.heading)
    const fwd = nav.ride ? -0.5 : 0.27
    const y = nav.ride ? 0.72 : 0.5
    m.position.set(nav.pos.x + fx * fwd, y, nav.pos.z + fz * fwd)
    m.rotation.set(0, nav.heading, 0)
    m.rotateZ(s.th)
    m.rotateX(s.th * 0.4)
    // sampai di penerima: serahkan (tanpa batas waktu; percakapan & tantangan lain tidak diganggu)
    const [tx, tz] = destOf(d.who)
    if (Math.hypot(nav.pos.x - tx, nav.pos.z - tz) < DELIVER_DIST && !talking() && !g.overlay && !useCh.getState().id && useTheater.getState().stage === 'idle') {
      finishDelivery(wobble.peak)
      wobble.peak = 0
    }
  })
  if (!merged) return null
  return <mesh ref={mesh} geometry={merged.geometry} material={merged.material} visible={false} castShadow={false} name="antar-kotak" />
}
