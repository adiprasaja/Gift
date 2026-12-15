import * as THREE from 'three'
import { archShape, heartShape, Kit } from './build'

// Potongan bangunan bergaya pondok hangat. Semua fungsi menambah geometri ke Kit dengan kunci
// material standar (lihat MAT_KEYS di KitMesh.tsx). Arah depan = +z, alas di y = 0.

const FLOWERS = ['flowerA', 'flowerB', 'flowerC'] as const

/** dinding plester berbingkai kayu + alas batu */
export function cottageWalls(k: Kit, w: number, d: number, h: number, o: { plinth?: number; frame?: boolean; beamY?: number } = {}) {
  const pl = o.plinth ?? 0.42
  k.box('stone', w + 0.16, pl, d + 0.16, { y: 0, base: true, r: 0.06, tile: 0.9 })
  k.box('plaster', w, h - pl, d, { y: pl, base: true, r: 0.05, tile: 1.6 })
  if (o.frame !== false) {
    const t = 0.16
    // tiang sudut
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('wood', t, h - pl + 0.04, t, { x: sx * (w / 2 - t / 2 + 0.04), z: sz * (d / 2 - t / 2 + 0.04), y: pl - 0.02, base: true, r: 0.03, tile: 0.8 })
    // balok horizontal: tengah & atas, keliling
    for (const y of [o.beamY ?? pl + (h - pl) * 0.46, h - 0.06]) {
      k.box('wood', w + 0.1, 0.12, 0.1, { y, z: d / 2 + 0.02, r: 0.025, tile: 0.8 })
      k.box('wood', w + 0.1, 0.12, 0.1, { y, z: -d / 2 - 0.02, r: 0.025, tile: 0.8 })
      k.box('wood', 0.1, 0.12, d + 0.1, { y, x: w / 2 + 0.02, r: 0.025, tile: 0.8 })
      k.box('wood', 0.1, 0.12, d + 0.1, { y, x: -w / 2 - 0.02, r: 0.025, tile: 0.8 })
    }
  }
}

/** atap pelana bergenteng: punggung sepanjang x, kemiringan ke depan/belakang (z) */
export function gableRoof(k: Kit, w: number, d: number, h: number, y: number, o: { over?: number; thick?: number; gableKey?: string; attic?: boolean } = {}) {
  const over = o.over ?? 0.38
  const t = o.thick ?? 0.16
  const half = d / 2 + over
  const ang = Math.atan2(h, d / 2)
  const len = half / Math.cos(ang)
  // segitiga ujung (dinding pelana)
  k.gable(o.gableKey ?? 'plaster', d, h, w, { y })
  for (const sd of [-1, 1]) {
    k.group({ y: y + h - (len / 2) * Math.sin(ang) + t * 0.45, z: (sd * len * Math.cos(ang)) / 2, rx: sd * ang }, () => {
      k.box('tile', w + over * 2, t, len, { r: 0.05, tile: 0.9 })
      // papan lis di tepi bawah atap
      k.box('woodDark', w + over * 2 + 0.04, 0.12, 0.1, { z: (sd * len) / 2, y: -0.04, r: 0.03 })
    })
    // papan lis miring di ujung pelana
    for (const ex of [-1, 1])
      k.group({ x: ex * (w / 2 + over - 0.02), y: y + h - (len / 2) * Math.sin(ang) + t * 0.1, z: (sd * len * Math.cos(ang)) / 2, rx: sd * ang }, () => {
        k.box('woodDark', 0.1, 0.14, len + 0.06, { r: 0.03 })
      })
  }
  // bubungan
  k.cyl('tileDark', 0.11, 0.11, w + over * 2 + 0.08, { y: y + h + t * 0.55, rz: Math.PI / 2, seg: 10 })
  if (o.attic)
    for (const ex of [-1, 1]) {
      // jendela loteng bulat di dinding pelana
      k.cyl('wood', 0.26, 0.26, 0.08, { x: ex * (w / 2 + 0.02), y: y + h * 0.42, rz: Math.PI / 2, seg: 18 })
      k.cyl('glass', 0.2, 0.2, 0.1, { x: ex * (w / 2 + 0.03), y: y + h * 0.42, rz: Math.PI / 2, seg: 18 })
      k.box('wood', 0.12, 0.4, 0.04, { x: ex * (w / 2 + 0.06), y: y + h * 0.42 })
      k.box('wood', 0.12, 0.04, 0.4, { x: ex * (w / 2 + 0.06), y: y + h * 0.42 })
    }
}

/** jendela berkusen + kaca berpalang + ambang + daun jendela + kotak bunga (menghadap +z) */
export function cottageWindow(k: Kit, at: { x: number; y: number; z: number; ry?: number }, w = 0.95, h = 0.95, o: { shutters?: boolean; flowers?: boolean; arch?: boolean } = {}) {
  k.group({ x: at.x, y: at.y, z: at.z, ry: at.ry ?? 0 }, () => {
    const fw = 0.09
    if (o.arch) {
      const outer = archShape(w + fw * 2, h + fw)
      k.shape('trim', outer, 0.08, { y: -h / 2 - fw / 2, z: 0.03 })
      k.shape('glass', archShape(w, h), 0.06, { y: -h / 2, z: 0.06 })
    } else {
      k.box('trim', w + fw * 2, h + fw * 2, 0.1, { z: 0.03, r: 0.035 })
      k.box('glass', w, h, 0.06, { z: 0.06, r: 0.01 })
    }
    // palang kaca
    k.box('trim', 0.05, h - 0.02, 0.05, { z: 0.1 })
    k.box('trim', w - 0.02, 0.05, 0.05, { z: 0.1, y: o.arch ? -0.05 : 0 })
    // ambang
    k.box('trim', w + fw * 2 + 0.14, 0.08, 0.2, { y: -h / 2 - fw - 0.02, z: 0.1, r: 0.03 })
    if (o.shutters !== false)
      for (const sd of [-1, 1]) {
        const sx = sd * (w / 2 + fw + 0.2)
        k.box('shutter', 0.36, h + fw * 1.4, 0.05, { x: sx, z: 0.04, r: 0.02 })
        for (let i = 0; i < 4; i++) k.box('shutterD', 0.28, 0.035, 0.03, { x: sx, z: 0.075, y: -h / 2 + 0.16 + (i * (h - 0.2)) / 3.4 })
        k.shape('shutterD', heartShape(0.13), 0.03, { x: sx, y: h * 0.32, z: 0.07, curve: 6 }) // hati 13 cm: 6 segmen/kurva cukup
      }
    if (o.flowers !== false) {
      const by = -h / 2 - fw - 0.16
      k.box('woodDark', w + 0.2, 0.2, 0.22, { y: by, z: 0.18, r: 0.03, tile: 0.6 })
      k.box('soil', w + 0.1, 0.03, 0.15, { y: by + 0.1, z: 0.18 })
      const n = Math.max(4, Math.round(w / 0.16))
      for (let i = 0; i < n; i++) {
        const fx = -w / 2 + 0.06 + (i * (w - 0.12)) / (n - 1)
        k.sphere('leaf', 0.075, { x: fx, y: by + 0.15, z: 0.2 + (i % 2) * 0.04, sy: 0.7, seg: 7 })
        k.sphere(FLOWERS[i % 3], 0.06, { x: fx + 0.02, y: by + 0.22 + (i % 2) * 0.04, z: 0.24 - (i % 2) * 0.05, seg: 7 })
      }
      // daun menjuntai
      for (const sd of [-1, 1]) k.sphere('leaf', 0.06, { x: sd * (w / 2 + 0.06), y: by - 0.12, z: 0.25, sy: 1.6, seg: 6 })
    }
  })
}

/** pintu panel (statis: kusen & ambang). Daun pintu bergerak dibuat terpisah oleh pemanggil. */
export function doorFrame(k: Kit, at: { x: number; z: number; ry?: number }, w = 1.1, h = 1.95, arch = true) {
  k.group({ x: at.x, z: at.z, ry: at.ry ?? 0 }, () => {
    if (arch) k.shape('trim', archShape(w + 0.26, h + 0.16), 0.12, { z: 0.02 })
    else k.box('trim', w + 0.26, h + 0.14, 0.12, { y: (h + 0.14) / 2, z: 0.02, r: 0.03 })
    k.shape('doorDark', archShape(w, h), 0.08, { z: 0.05 })
    // anak tangga batu
    k.box('stone', w + 0.7, 0.14, 0.55, { y: 0, z: 0.32, base: true, r: 0.05, tile: 0.7 })
  })
}

/** daun pintu panel (pusat engsel di x=0, terbuka ke -y rotasi) — geometri terpisah */
export function doorLeaf(w = 1.0, h = 1.88, arch = true) {
  const k = new Kit()
  k.shape('door', arch ? archShape(w, h) : new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(w / 2, h), new THREE.Vector2(-w / 2, h)]), 0.08, { x: w / 2, tile: 0.6 })
  // panel timbul
  for (const [py, ph] of [[0.25, 0.6], [1.0, 0.5]] as const) for (const sd of [-1, 1]) k.box('doorDark', w * 0.34, ph, 0.03, { x: w / 2 + sd * w * 0.21, y: py + ph / 2, z: 0.05, r: 0.02 })
  // jendela bulat kecil
  k.cyl('trim', 0.13, 0.13, 0.04, { x: w / 2, y: h - w * 0.5 + 0.02, z: 0.05, rx: Math.PI / 2, seg: 16 })
  k.cyl('glass', 0.1, 0.1, 0.05, { x: w / 2, y: h - w * 0.5 + 0.02, z: 0.06, rx: Math.PI / 2, seg: 16 })
  k.sphere('gold', 0.05, { x: w * 0.85, y: 0.95, z: 0.07 })
  return k
}

/** cerobong batu bertopi */
export function chimney(k: Kit, x: number, y0: number, z: number, h: number) {
  k.box('stone', 0.55, h, 0.55, { x, y: y0, z, base: true, r: 0.05, tile: 0.7 })
  k.box('woodDark', 0.7, 0.1, 0.7, { x, y: y0 + h, z, r: 0.03 })
  k.box('stone', 0.4, 0.14, 0.4, { x, y: y0 + h + 0.05, z, base: true, r: 0.03 })
}

/** lentera dinding / teras: kotak kaca berbingkai besi dengan topi */
export function lantern(k: Kit, x: number, y: number, z: number) {
  k.box('metal', 0.04, 0.04, 0.22, { x, y: y + 0.18, z: z - 0.1 })
  k.box('lamp', 0.13, 0.18, 0.13, { x, y, z, r: 0.02 })
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('metal', 0.02, 0.2, 0.02, { x: x + sx * 0.07, y, z: z + sz * 0.07 })
  k.cyl('metal', 0.0, 0.12, 0.1, { x, y: y + 0.14, z, seg: 4, ry: Math.PI / 4 })
}

/** pot bunga bulat di lantai */
export function planter(k: Kit, x: number, z: number, s = 1, y = 0) {
  k.cyl('pot', 0.18 * s, 0.13 * s, 0.26 * s, { x, y: y + 0.13 * s, z, seg: 12 })
  k.cyl('soil', 0.16 * s, 0.16 * s, 0.02 * s, { x, y: y + 0.25 * s, z, seg: 12 })
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    k.sphere('leaf', 0.09 * s, { x: x + Math.cos(a) * 0.09 * s, y: y + 0.33 * s, z: z + Math.sin(a) * 0.09 * s, seg: 7 })
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4
    k.sphere(FLOWERS[i], 0.07 * s, { x: x + Math.cos(a) * 0.06 * s, y: y + 0.42 * s, z: z + Math.sin(a) * 0.06 * s, seg: 7 })
  }
}

/** tanaman rambat: daun-daun kecil memanjat dinding dari sudut (menghadap +z) */
export function ivy(k: Kit, x: number, z: number, h: number, seed = 1) {
  let s = seed * 9973
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  let px = x
  for (let y = 0.3; y < h; y += 0.11) {
    px += (r() - 0.5) * 0.12
    const n = 1 + Math.floor(r() * 2)
    for (let i = 0; i < n; i++) k.sphere(r() < 0.5 ? 'leaf' : 'leafD', 0.07 + r() * 0.04, { x: px + (r() - 0.5) * 0.3, y, z: z + 0.02 + r() * 0.04, sz: 0.45, seg: 6 })
  }
}

/** papan nama bergantung dua tali (papan bertekstur dibuat terpisah) */
export function signHangers(k: Kit, x: number, y: number, z: number, w: number) {
  for (const sd of [-1, 1]) k.cyl('metal', 0.012, 0.012, 0.22, { x: x + sd * w * 0.38, y: y + 0.11, z })
}

/** tenda bergaris melengkung (atap kecil toko) */
export function awning(k: Kit, w: number, depth: number, y: number, z: number, scallop = true) {
  const ang = 0.42
  const len = depth / Math.cos(ang)
  k.box('awning', w, 0.05, len, { y: y - (len / 2) * Math.sin(ang), z: z + (len / 2) * Math.cos(ang), rx: ang, r: 0.02, tile: w })
  if (scallop) {
    const n = Math.round(w / 0.25)
    for (let i = 0; i < n; i++) k.sphere(i % 2 ? 'awningA' : 'awningB', 0.125, { x: -w / 2 + 0.125 + (i * (w - 0.25)) / (n - 1), y: y - len * Math.sin(ang) - 0.02, z: z + depth + 0.01, sz: 0.25, seg: 10 })
  }
}

/** bangku kayu */
export function bench(k: Kit, x: number, z: number, ry = 0, w = 1.2) {
  k.group({ x, z, ry }, () => {
    k.box('wood', w, 0.07, 0.36, { y: 0.42, r: 0.025, tile: 0.6 })
    k.box('wood', w, 0.28, 0.06, { y: 0.66, z: -0.17, r: 0.025, tile: 0.6 })
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('woodDark', 0.07, 0.42, 0.07, { x: sx * (w / 2 - 0.08), z: sz * 0.13, base: true, r: 0.02 })
  })
}
