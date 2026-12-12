import { useFrame } from '@react-three/fiber'
import { useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Look } from '../content'
import { toast } from '../toast'
import { talking } from '../dialog'
import { Chibi } from './Chibi'
import { nav } from './nav'
import { crowd, placeWalker } from './crowd'
import { toon } from './toon'

// Kehidupan desa: warga yang berjalan santai di jalan setapak (menyapa kalau didekati)
// dan kawanan burung yang melintas di langit.

const WARGA: { look: Look; route: [number, number][]; lines: string[]; name: string }[] = [
  {
    name: 'Bu Sari',
    look: { skin: '#e3b08c', hair: '#3d2b24', hairStyle: 'bun', top: '#d98b6a', bottom: '#7d5a7a', shoes: '#4a3a33', dress: true, acc: ['apron'], accent: '#f3e7cf' },
    route: [[-2.5, 1], [-14, 1], [-16, -2], [-16, -14], [-6, -16], [5.5, -16], [6.6, -10], [3.6, -4.6], [0, -2], [0, 1]],
    lines: ['Selamat ulang tahun, Nak! Seluruh desa tahu, lho.', 'Galih dari pagi sibuk banget, mondar-mandir.', 'Mampir ke kebun, wortelnya lagi bagus-bagusnya.'],
  },
  {
    name: 'Dek Raka',
    look: { skin: '#d9a47c', hair: '#221814', hairStyle: 'short', top: '#7fae6e', bottom: '#4b5d7a', shoes: '#d9574f', acc: ['scarf'], accent: '#f2c14e' },
    route: [[-6, 1], [-6, -4], [-12, -4.4], [-16, -8], [-16, 0], [-8, 1]],
    lines: ['Kak, aku lihat kunang-kunang di bukit candi kemarin malam!', 'Lomba lompat yuk! Eh, Kakak jago banget lompatnya.', 'Choco itu kucing paling gendut se-desa. Hehe.'],
  },
]

function Walker({ w, i }: { w: (typeof WARGA)[number]; i: number }) {
  const ref = useRef<THREE.Group>(null)
  const st = useRef({ seg: 0, k: 0, speed: 0, heading: 0, greet: 0, near: false })
  const off = useRef(crowd())
  const pts = useMemo(() => w.route.map(([x, z]) => new THREE.Vector2(x, z)), [w])
  // berpapasan dengan pemain: melambai sebentar sambil tetap berjalan
  const [waving, setWaving] = useState(false)
  const waveUntil = useRef(0)
  useFrame(({ camera }, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const g = ref.current
    if (!g) return
    const S = st.current
    const a = pts[S.seg]
    const b = pts[(S.seg + 1) % pts.length]
    const len = a.distanceTo(b)
    const px = g.position.x
    const pz = g.position.z
    const dp = Math.hypot(nav.pos.x - px, nav.pos.z - pz)
    const near = dp < 2.5 && nav.scene === 'village'
    // didekati: berhenti, menoleh, menyapa (sekali per pertemuan)
    if (near && !S.near && !talking()) toast(`${w.name}: ${w.lines[S.greet++ % w.lines.length]}`, 3200)
    if (near && !S.near) waveUntil.current = performance.now() + 1800
    const wv = performance.now() < waveUntil.current
    if (wv !== waving) setWaving(wv)
    S.near = near
    const goal = 1 // tetap berjalan (menepi), tidak berhenti menghalangi pemain
    S.speed += (goal - S.speed) * (1 - Math.exp(-5 * dt))
    S.k += (S.speed * 1.05 * dt) / Math.max(len, 0.01)
    if (S.k >= 1) {
      S.k = 0
      S.seg = (S.seg + 1) % pts.length
    }
    const x = THREE.MathUtils.lerp(a.x, b.x, S.k)
    const z = THREE.MathUtils.lerp(a.y, b.y, S.k)
    placeWalker(g, off.current, x, z, b.x - a.x, b.y - a.y, dt, camera)
    const want = Math.atan2(b.x - a.x, b.y - a.y) // kepala yang menoleh ke pemain (attend), badan tetap ke arah jalan
    let d = want - S.heading
    d = Math.atan2(Math.sin(d), Math.cos(d))
    S.heading += d * (1 - Math.exp(-6 * dt))
    g.rotation.y = S.heading
  })
  const start = w.route[0]
  return (
    <group ref={ref} position={[start[0], 0, start[1]]}>
      <Chibi look={w.look} speed={() => st.current.speed * 0.7} wave={waving} attend={() => (st.current.near ? [nav.pos.x, nav.pos.z] : null)} key={i} />
    </group>
  )
}

// burung: sayap dua bilah yang mengepak, terbang berputar lebar. 7 burung × 2 sayap = satu InstancedMesh.
const BIRDS = 7
const birdM = new THREE.Matrix4()
const birdR = new THREE.Matrix4()
const birdE = new THREE.Euler()
const wingGeometry = (() => {
  let g: THREE.BufferGeometry | null = null
  // bilah + sendi kecil di badan; sayap seberang = bilah yang sama diputar 180°
  return () => (g ??= mergeGeometries([new THREE.BoxGeometry(0.06, 0.02, 0.44).translate(0, 0, 0.22), new THREE.BoxGeometry(0.02, 0.02, 0.02)]))
})()
function Birds() {
  const ref = useRef<THREE.InstancedMesh>(null)
  useFrame(({ clock }) => {
    const m = ref.current
    if (!m) return
    const t = clock.elapsedTime
    for (let k = 0; k < BIRDS; k++) {
      const a = t * 0.07 + (k % 4) * 0.12
      const r = 34 + (k % 3) * 2
      const f = Math.sin(t * 9 + k * 1.7) * 0.6
      for (let side = 0; side < 2; side++) {
        birdM.makeRotationY(-a - Math.PI / 2 + side * Math.PI).multiply(birdR.makeRotationFromEuler(birdE.set(f, 0, 0)))
        birdM.setPosition(-4 + Math.cos(a) * r + (k % 2) * 1.2, 15 + Math.sin(t * 0.5 + k) * 0.6 + k * 0.25, -4 + Math.sin(a) * r + k * 0.8)
        m.setMatrixAt(k * 2 + side, birdM)
      }
    }
    m.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[wingGeometry(), toon('#5a5560'), BIRDS * 2]} frustumCulled={false} raycast={() => {}} />
}

export default function Life() {
  return (
    <group>
      {WARGA.map((w, i) => (
        <Walker key={i} w={w} i={i} />
      ))}
      <Birds />
    </group>
  )
}
