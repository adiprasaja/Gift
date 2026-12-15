import { useFrame } from '@react-three/fiber'
import { useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { HOOKS } from '../hooks'
import { LIVE } from './batch'
import { CEMARA, CEMARA_BRIDGE, GARDEN, BEACH, PIER, KINCIR, KINCIR_BRIDGE } from './layout'
import { nav } from './nav'

// Fase 4 — render hanya yang terlihat. Dunia dibagi beberapa ZONA (kotak di denah). Tiap frame, per zona:
//   tampil  = pemain dekat zona (≤ near)  ATAU  (kotak zona masuk frustum kamera [+bantalan bayangan] DAN ≤ far dari kamera)
//   dimuat  = (khusus zona `stream`) pemain ≤ load m dari zona; dibongkar lagi saat > unload m (histeresis).
//             Saat belum dimuat, zona menggambar `proxy` (LOD jauh: 1-2 mesh siluet) bila tampil.
// Zona yang disembunyikan = group.visible=false: seluruh isinya dilewati renderer (gambar, bayangan, traverse),
// termasuk benda yang frustumCulled=false. Di dalam zona yang tampil, petak 14/30 m dari StaticBatch dan
// culling per-instance (cull.ts) tetap bekerja seperti sebelumnya.

export type ZoneId = 'desa' | 'taman' | 'pantai' | 'cemara' | 'kincir' | 'jauh'
interface ZoneDef {
  box: { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }
  near: number // jarak pemain → kotak: di bawah ini selalu tampil (kamera berputar cepat, bayangan)
  far: number // jarak kamera → kotak: di atas ini tidak digambar (kabut desa habis di 125 m)
  pad: number // bantalan frustum (m): bayangan & benda yang menonjol keluar kotak
  stream?: { load: number; unload: number }
}
export const ZONES: Record<ZoneId, ZoneDef> = {
  // pulau desa (diperluas ke barat & utara) + gerbang + pangkal jembatan
  desa: { box: { x0: -31.8, x1: 13.4, z0: -31.8, z1: 13.4, y0: -1.5, y1: 9 }, near: 6, far: 150, pad: 4 },
  // Taman Bunga di timur + jembatannya
  taman: { box: { x0: 12.8, x1: GARDEN.x1 + 1.2, z0: GARDEN.z0 - 1, z1: GARDEN.z1 + 1, y0: -1.5, y1: 6 }, near: 6, far: 150, pad: 4 },
  // Pantai Selatan + jembatan selatan + dermaga Kakek Laut
  pantai: { box: { x0: PIER.x0 - 1.5, x1: BEACH.cx + BEACH.a + 1.5, z0: 12.4, z1: BEACH.cz + BEACH.b + 1.5, y0: -1.5, y1: 7 }, near: 6, far: 150, pad: 4 },
  // Pulau Cemara (baru) + jembatan baratnya. Isi detail di-stream.
  cemara: {
    box: { x0: CEMARA.cx - CEMARA.a - 1.5, x1: CEMARA_BRIDGE.x1, z0: CEMARA.cz - CEMARA.b - 1.5, z1: CEMARA.cz + CEMARA.b + 1.5, y0: -1.5, y1: 9 },
    near: 6,
    far: 150,
    pad: 4,
    stream: { load: 26, unload: 36 },
  },
  // Dunia harian Fase 1: Bukit Kincir (tenggara) + jembatan dari Taman. Isi detail di-stream; dimuat saat pemain
  // ≤ 16 m (praktis: di Taman bagian selatan / di jembatan), dibongkar > 24 m. Dari desa hanya proxy 1 mesh.
  kincir: {
    box: { x0: KINCIR.cx - KINCIR.a - 1.5, x1: KINCIR.cx + KINCIR.a + 1.5, z0: KINCIR_BRIDGE.z0 + 0.6, z1: KINCIR.cz + KINCIR.b + 1.5, y0: -1.5, y1: 8 },
    near: 6,
    far: 150,
    pad: 4,
    stream: { load: 16, unload: 24 },
  },
  // pulau-pulau latar (tidak bisa didatangi)
  jauh: { box: { x0: -50, x1: 66, z0: -55, z1: 50, y0: -1.5, y1: 14 }, near: 0, far: 400, pad: 0 },
}

/** keadaan tiap zona (dibaca overlay ?perf dan skrip tes) */
export const zoneState = Object.fromEntries(Object.keys(ZONES).map((k) => [k, { visible: true, loaded: true, dist: 0 }])) as Record<ZoneId, { visible: boolean; loaded: boolean; dist: number }>
if (HOOKS) Object.assign(window, { __zones: zoneState })

/** jarak datar titik → kotak zona (0 di dalam) */
export function zoneDist(id: ZoneId, x: number, z: number) {
  const b = ZONES[id].box
  const dx = Math.max(b.x0 - x, 0, x - b.x1)
  const dz = Math.max(b.z0 - z, 0, z - b.z1)
  return Math.hypot(dx, dz)
}

const frustum = new THREE.Frustum()
const M = new THREE.Matrix4()
const B = new THREE.Box3()
let frameKey = -1
function frustumOf(cam: THREE.Camera, key: number) {
  if (key !== frameKey) {
    frameKey = key
    cam.updateMatrixWorld()
    frustum.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
  }
  return frustum
}

export function Zone({ id, children, proxy }: { id: ZoneId; children: ReactNode; proxy?: ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  const def = ZONES[id]
  const [loaded, setLoaded] = useState(() => !def.stream || zoneDist(id, nav.pos.x, nav.pos.z) < def.stream.load)
  useFrame(({ camera, clock }) => {
    const g = ref.current
    if (!g) return
    const dp = zoneDist(id, nav.pos.x, nav.pos.z)
    const dc = zoneDist(id, camera.position.x, camera.position.z)
    let vis = dp <= def.near
    if (!vis && dc <= def.far) {
      const b = def.box
      B.min.set(b.x0 - def.pad, b.y0, b.z0 - def.pad)
      B.max.set(b.x1 + def.pad, b.y1, b.z1 + def.pad)
      vis = frustumOf(camera, clock.elapsedTime).intersectsBox(B)
    }
    g.visible = vis
    const st = zoneState[id]
    st.visible = vis
    st.dist = dp
    if (def.stream) {
      if (!loaded && dp < def.stream.load) setLoaded(true)
      else if (loaded && dp > def.stream.unload) setLoaded(false)
    }
    st.loaded = def.stream ? loaded : true
  })
  return (
    <group ref={ref} userData={LIVE} name={'zona-' + id}>
      {loaded ? children : proxy}
    </group>
  )
}
