import * as THREE from 'three'
import { nav } from './nav'

// Warga yang berjalan di jalan setapak tidak boleh "menempel" di belakang pemain:
// - menepi ke samping saat dekat pemain (posisi tampil digeser, rute tetap)
// - disembunyikan kalau berdiri di antara kamera dan pemain (tidak menutupi layar)

export interface Crowd {
  ox: number
  oz: number
}
export const crowd = (): Crowd => ({ ox: 0, oz: 0 })

const tmp = new THREE.Vector3()

// x,z = posisi rute; hx,hz = arah jalan (boleh 0). Mengisi c.ox/c.oz (halus) lalu memasang posisi g.
export function placeWalker(g: THREE.Object3D, c: Crowd, x: number, z: number, hx: number, hz: number, dt: number, camera: THREE.Camera) {
  let tx = 0
  let tz = 0
  if (nav.scene === 'village') {
    const dx = x - nav.pos.x
    const dz = z - nav.pos.z
    const d = Math.hypot(dx, dz)
    const R = 2.2
    if (d < R) {
      // menepi tegak lurus arah jalan, ke sisi yang menjauhi pemain
      const hl = Math.hypot(hx, hz)
      let px = hl > 1e-3 ? -hz / hl : dx / (d || 1)
      let pz = hl > 1e-3 ? hx / hl : dz / (d || 1)
      if (px * dx + pz * dz < 0) {
        px = -px
        pz = -pz
      }
      const k = (R - d) / R
      tx = px * 1.3 * k + (dx / (d || 1)) * 0.4 * k
      tz = pz * 1.3 * k + (dz / (d || 1)) * 0.4 * k
    }
  }
  const a = 1 - Math.exp(-4 * dt)
  c.ox += (tx - c.ox) * a
  c.oz += (tz - c.oz) * a
  const wx = x + c.ox
  const wz = z + c.oz
  g.position.set(wx, 0, wz)
  // di antara kamera dan pemain? (dekat garis pandang & lebih dekat ke kamera daripada pemain)
  camera.getWorldPosition(tmp)
  const cx = tmp.x
  const cz = tmp.z
  const vx = nav.pos.x - cx
  const vz = nav.pos.z - cz
  const L2 = vx * vx + vz * vz || 1
  const t = ((wx - cx) * vx + (wz - cz) * vz) / L2
  const lx = cx + vx * t - wx
  const lz = cz + vz * t - wz
  const between = nav.scene === 'village' && t > -0.15 && t < 0.9 && Math.hypot(lx, lz) < 0.9
  g.visible = !between && Math.hypot(wx - cx, wz - cz) > 1.2
}
