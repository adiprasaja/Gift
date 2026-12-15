import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { HOOKS } from '../hooks'
import { lapakOpen, weatherNow } from '../lapak'
import { useGame } from '../store'
import { LIVE } from './batch'
import { nav } from './nav'
import { LITE } from './quality'

// Cuaca harian (Fase 1, rencana C2). Cuaca ditentukan tanggal (lapak.ts `weatherOf`), hanya setelah cerita tamat.
//  - berawan: cahaya matahari lebih lembut + langit/kabut sedikit kelabu (parameter lampu yang ada, 0 shader baru)
//  - gerimis: SATU mesh garis hujan tipis yang ikut pemain (1 draw call, ±1,9 rb segitiga), turun lewat geser
//    posisi mesh (tanpa tulis ulang vertex per frame). Mati di mode ringan (LITE) dan di dalam rumah.
// Gerimis juga menyiram kebun otomatis (lapak.ts tickLapak). Tidak ada badai, tidak ada hujan lebat.

export const weatherK = { cloud: 0, rain: 0 }
if (HOOKS) Object.assign(window, { __weatherK: weatherK })

const N = 240 // garis hujan per lapis
const BOX = 22 // m, lebar kotak hujan di sekitar pemain
const H = 9 // m, tinggi satu lapis (dua lapis bertumpuk → turun tanpa sambungan terlihat)
function rainGeometry() {
  const pos: number[] = []
  let s = 9173
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
  for (let layer = 0; layer < 2; layer++)
    for (let i = 0; i < N; i++) {
      const x = (r() - 0.5) * BOX
      const z = (r() - 0.5) * BOX
      const y = r() * H + layer * H
      const len = 0.35 + r() * 0.25
      const w = 0.012
      // dua bidang bersilang (terlihat dari arah mana pun), miring sedikit mengikuti angin
      for (const [dx, dz] of [
        [w, 0],
        [0, w],
      ]) {
        const tx = 0.06 // kemiringan
        pos.push(x - dx, y, z - dz, x + dx, y, z + dz, x + dx + tx, y + len, z + dz, x - dx, y, z - dz, x + dx + tx, y + len, z + dz, x - dx + tx, y + len, z - dz)
      }
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeBoundingSphere()
  return g
}

export function Weather() {
  const ref = useRef<THREE.Mesh>(null)
  const geo = useMemo(rainGeometry, [])
  // material dasar yang sama jenisnya dengan cincin ketuk (MeshBasic transparan) → program shader yang sudah ada
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#dfeaf6', transparent: true, opacity: 0, depthWrite: false }), [])
  const fall = useRef(0)
  useFrame((_, dt) => {
    const g = useGame.getState()
    const open = lapakOpen(g) && g.phase === 'world'
    const w = open ? weatherNow() : 'cerah'
    const k = 1 - Math.exp(-0.8 * Math.min(dt, 0.1))
    weatherK.cloud += ((w === 'gerimis' ? 1 : w === 'berawan' ? 0.6 : 0) - weatherK.cloud) * k
    weatherK.rain += ((w === 'gerimis' && !LITE ? 1 : 0) - weatherK.rain) * k
    const m = ref.current
    if (!m) return
    const on = weatherK.rain > 0.02
    m.visible = on
    if (!on) return
    fall.current = (fall.current + Math.min(dt, 0.1) * 7.5) % H
    // kotak hujan dikunci ke kisi 2 m (tidak bergeser halus mengikuti pemain → garis tidak "ikut jalan")
    m.position.set(Math.round(nav.pos.x / 2) * 2, -fall.current - 0.5, Math.round(nav.pos.z / 2) * 2)
    mat.opacity = 0.42 * weatherK.rain
  })
  if (LITE) return null
  return <mesh ref={ref} geometry={geo} material={mat} visible={false} frustumCulled={false} userData={LIVE} name="gerimis" renderOrder={5} />
}
