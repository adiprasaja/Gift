import { LAYOUT, TREES, type Box } from './nav'

// Apakah badan pemain mungkin tertutup benda dari sudut kamera sekarang? (B4: siluet tembus hanya digambar
// saat perlu.) Uji garis pandang di denah, memakai tapak tabrakan yang sudah ada + lebar mahkota pohon.
// Sengaja longgar: salah "ya" hanya berarti beberapa draw call, salah "tidak" berarti pemain hilang di balik atap.
const V = LAYOUT.village
const CROWN = TREES.map(([x, z, s]) => ({ x, z, r: 1.35 * s }))
// kotak laut di antara pulau dibuang (tidak menghalangi pandangan); papan gerbang & kanopi toko kue ditambahkan
const BOXES: Box[] = [...V.boxes.filter((b) => (b.x1 - b.x0) * (b.z1 - b.z0) < 45), { x0: -1.5, x1: 1.5, z0: 12.05, z1: 12.55 }, { x0: 6.7, x1: 10.4, z0: -4.6, z1: 0.5 }]
const PAD = 0.45 // ±setengah lebar badan + teritisan
const STEP = 0.3

const inBox = (b: Box, x: number, z: number) => x > b.x0 - PAD && x < b.x1 + PAD && z > b.z0 - PAD && z < b.z1 + PAD

export function maybeHidden(px: number, pz: number, cx: number, cz: number) {
  const dx = cx - px
  const dz = cz - pz
  const L = Math.hypot(dx, dz)
  const mx = (px + cx) / 2
  const mz = (pz + cz) / 2
  const near = (x: number, z: number, r: number) => {
    // jarak titik ke ruas garis pemain → kamera
    const t = Math.max(0, Math.min(1, ((x - px) * dx + (z - pz) * dz) / (L * L || 1)))
    return Math.hypot(px + dx * t - x, pz + dz * t - z) < r
  }
  for (const c of CROWN) if (near(c.x, c.z, c.r + PAD)) return true
  for (const c of V.circles) if (near(c.x, c.z, c.r + PAD)) return true
  for (const b of BOXES) {
    if (mx < b.x0 - L || mx > b.x1 + L || mz < b.z0 - L || mz > b.z1 + L) continue
    for (let d = 0; d <= L; d += STEP) if (inBox(b, px + (dx * d) / L, pz + (dz * d) / L)) return true
  }
  return false
}
