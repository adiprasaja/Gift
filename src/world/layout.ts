import { create } from 'zustand'
import type { EvidenceId } from '../content'

// Tata letak desa dan rumah (tanpa three.js, supaya bisa dipakai UI di bundle awal).
// x ke kanan, z ke arah kamera. Satu unit kira-kira satu meter; karakter tingginya ~1.2.

export type Scene = 'village' | 'room'
export type SpotId = EvidenceId | 'house' | 'arcade' | 'photobooth' | 'florist' | 'mochi' | 'roti' | 'laut' | 'kid' | 'in-me' | 'in-letter' | 'in-cake' | 'in-laptop' | 'in-tv' | 'in-door' | 'in-popcorn' | 'in-lemari' | 'bench' | 'ride' | 'antar' | 'rimba' | 'kolam' | 'serangga' | 'bukit' | 'bingkai' | 'layang' | 'festival' | 'kebun' | 'sekar' | 'lapak' | 'papan'

export interface Spot {
  id: SpotId
  at: [number, number] // titik tanda ✦
  stand: [number, number] // titik pemain berdiri saat memeriksa
  face: number // arah hadap saat sampai (radian, 0 = menghadap kamera)
}

export type Circle = { x: number; z: number; r: number }
export type Box = { x0: number; x1: number; z0: number; z1: number }

export interface Layout {
  bounds: Box
  areas?: Box[] // kalau ada: pemain hanya boleh berada di dalam salah satu kotak ini (pulau + jembatan)
  spawn: [number, number]
  circles: Circle[]
  boxes: Box[]
  spots: Spot[]
}

// Pulau desa diperluas ke barat & utara (kotak x,z ∈ [-30, 12.6]) supaya lokasi bukti saling berjauhan
// dan perjalanan antar misi terasa. Panggung, candi, dan motor dipindah utuh (komponennya digeser).
export const STAGE_OFF: [number, number] = [-13.5, 0]
export const TEMPLE_OFF: [number, number] = [-14, -14]
export const SCOOTER_OFF: [number, number] = [0, -27]
export const HILL: [number, number] = [-8.6 + TEMPLE_OFF[0], -8.6 + TEMPLE_OFF[1]]
export const SCOPE: [number, number] = [-6.2 + TEMPLE_OFF[0], -5.9 + TEMPLE_OFF[1]]
export const MOTOR: [number, number] = [8.2 + SCOOTER_OFF[0], 7.4 + SCOOTER_OFF[1]]
export const WINDMILL: [number, number] = [-6.4, -25.6]
export const FIELD = { x0: -9.8, x1: -3.6, z0: -22.8, z1: -19.4 }
// rumah warga: [x, z, rotasi, dinding, atap]
export const COTTAGES: [number, number, number, string, string][] = [
  [-11.8, -19.8, 0, '#fde2e4', '#5a7fb0'],
  [-0.6, -19.8, 0, '#fff1c9', '#e0745e'],
  [-19.8, -5.4, Math.PI / 2, '#e8f4ea', '#c86b8a'],
  [-19.8, -10.4, Math.PI / 2, '#fff3e2', '#7fb7a4'],
  [-12.4, -8.6, -Math.PI / 2, '#e6f0ff', '#f2a65a'],
  [8.7, 7.6, -Math.PI / 2, '#fde2e4', '#8f7fc9'],
]
const COT_W = 2.5
const COT_D = 2.6
export const cottageBox = ([x, z, r]: (typeof COTTAGES)[number]): Box => {
  const side = Math.abs(Math.sin(r)) > 0.5
  const hw = (side ? COT_D : COT_W) / 2 + 0.15
  const hd = (side ? COT_W : COT_D) / 2 + 0.15
  return { x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd }
}
// papan petunjuk arah di persimpangan: [x, z, rotasi, teks]
export const SIGNS: [number, number, number, string][] = [
  [-1.6, -0.2, 0.2, '← PANGGUNG'],
  [-14.6, 2.3, -0.2, 'CANDI ↑'],
  [-14.7, -14.6, 0.3, 'KINCIR →'],
  [7.7, -3.5, -0.3, 'MOTOR ↑'],
  [-6.7, -18.3, 0, 'SAWAH'],
  [-19.0, 5.0, 0.3, '← CEMARA'],
]

// jalan setapak: [x, z, lebar, panjang]
export const PATHS: [number, number, number, number][] = [
  [0, 3.6, 1.7, 17], // utama, dari gerbang ke rumah
  [-6, 1, 30.6, 1.4], // timur-barat, sampai panggung di barat
  [3.8, 7.4, 7.6, 1.3], // ke rumah warga dekat gerbang
  [-16, -7.8, 1.4, 17.6], // jalan barat, ke utara
  [-4.5, -16, 23.4, 1.3], // jalan utara
  [6.6, -11.4, 1.2, 9.2], // dari arcade ke utara (motor)
  [6.6, -18.6, 1.2, 5.2],
  [-8.5 + TEMPLE_OFF[0], -2.2 + TEMPLE_OFF[1], 1.3, 5.6], // naik ke bukit candi
  [-7.1 + TEMPLE_OFF[0], -4.9 + TEMPLE_OFF[1], 2.8, 1.2],
  [-19.2, -13.9, 6.6, 1.2],
  [-2.4, 7.6, 4.8, 1.2], // ke photobooth
  [3.6, -4.6, 6.8, 1.1], // ke arcade
  [11.2, 1, 3.8, 1.4], // ke jembatan taman bunga
  [-6.4, -18.4, 1.1, 3.6], // ke kincir
  // Fase 4: ke Pulau Cemara (barat), dari samping panggung lewat jembatan kayu
  [-19.6, 2.5, 1.2, 3.0],
  [-25.1, 3.8, 11.6, 1.3],
]
export function onPath(x: number, z: number, pad = 0.4) {
  return PATHS.some(([px, pz, w, l]) => Math.abs(x - px) < w / 2 + pad && Math.abs(z - pz) < l / 2 + pad)
}
const inBox = (b: Box, x: number, z: number, pad = 0) => x > b.x0 - pad && x < b.x1 + pad && z > b.z0 - pad && z < b.z1 + pad
// daerah yang harus tetap lapang (bangunan, landmark, tempat berdiri)
export function keepClear(x: number, z: number, pad = 0) {
  return (
    inBox({ x0: -3.9, x1: 3.9, z0: -11, z1: -4.2 }, x, z, pad) || // rumah
    inBox({ x0: -10.2 + STAGE_OFF[0], x1: -6.8 + STAGE_OFF[0], z0: -1.6, z1: 2.6 }, x, z, pad + 0.6) || // panggung
    inBox({ x0: 6.6, x1: 10.6, z0: -4.8, z1: 0.9 }, x, z, pad) || // toko kue
    inBox(FIELD, x, z, pad + 0.4) ||
    COTTAGES.some((c) => inBox(cottageBox(c), x, z, pad + 0.6)) ||
    Math.hypot(x - HILL[0], z - HILL[1]) < 3.6 + pad ||
    Math.hypot(x - SCOPE[0], z - SCOPE[1]) < 1.4 + pad ||
    Math.hypot(x - MOTOR[0], z - MOTOR[1]) < 2.4 + pad ||
    Math.hypot(x - WINDMILL[0], z - WINDMILL[1]) < 2.4 + pad ||
    Math.hypot(x - 4.9, z + 5.8) < 1.4 + pad || // arcade
    Math.hypot(x + 4.8, z - 6.9) < 1.6 + pad || // photobooth
    Math.hypot(x + 9.5, z - 9) < 2.6 + pad || // kolam
    SIGNS.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 0.7 + pad) ||
    (Math.abs(x) < 6.2 && z > 10.4) // gerbang
  )
}

// lampu taman: di luar bibir jalan (≥0.9 m dari tepi) supaya tidak berdiri di depan kamera
export const LAMPS: [number, number][] = [
  [1.95, 9.45], [-2.1, 4.4], [2.1, 1.9], [5, 2.7], [-5, 2.7],
  [-11, 2.7], [-18, -0.3], [-14.3, -4.5], [-17.8, -11], [-10, -14.2], [-3, -17.8], [3.6, -14.2], [8.1, -9], [-21.5, -12],
]

// pohon: pinggir & tengah pulau lama ditaruh manual, wilayah baru (barat & utara) disebar dengan seed tetap
const OLD_TREES: [number, number, number][] = [
  [-12, -12, 1.2], [-9.5, -12.2, 1], [-5.5, -11.8, 1.1], [5, -11.8, 1.15], [8.6, -12, 1], [11.6, -11.4, 1.25],
  [-12.2, -4.5, 1], [-11.8, 2.8, 1.1], [-12, 5.6, 0.95], [-11.6, 12, 1.1], [-6.5, 12.2, 1], [-3.4, 13.1, 0.9],
  [3.7, 13.1, 0.95], [6.4, 12, 1.1], [11.8, 11.8, 1.2], [12.2, 4.4, 1], [12, -4.4, 1.05], [12.3, -8, 0.95],
  [-4.6, -2.8, 0.85], [4.2, -1.2, 0.9], [-3.4, 3.6, 0.8], [3.6, 4.6, 0.85], [10.6, 2.6, 0.8], [-10.8, -1.4, 0.8],
  [4.6, -8.6, 0.9], [-4.4, -8.8, 0.85],
]
function newTrees() {
  let s = 977
  const r = () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
  const out: [number, number, number][] = []
  // lorong pandang kamera (kamera di selatan): jangan ada pohon tepat di depan landmark
  const views: Box[] = [
    { x0: -25, x1: -19, z0: -1, z1: 8 }, // panggung
    { x0: -25, x1: -16.5, z0: -21, z1: -10 }, // bukit candi
    { x0: 4.5, x1: 10.5, z0: -22, z1: -14 }, // motor
  ]
  const ok = (x: number, z: number, gap: number) => !views.some((v) => inBox(v, x, z)) && !onPath(x, z, 1.0) && !keepClear(x, z, 0.6) && out.every(([tx, tz]) => Math.hypot(tx - x, tz - z) > gap) && OLD_TREES.every(([tx, tz]) => Math.hypot(tx - x, tz - z) > gap) && LAMPS.every(([lx, lz]) => Math.hypot(lx - x, lz - z) > 1.2) && Math.hypot(x - HILL[0] + 3.3, z - HILL[1] - 2.4) > 1.4 && Math.hypot(x - 11, z + 27.6) > 1.4
  const add = (x: number, z: number, gap = 1.6) => {
    if (ok(x, z, gap)) out.push([x, z, 0.9 + r() * 0.4])
  }
  // pinggir pulau baru: deretan pohon (sisi barat & utara, sambungan timur & selatan)
  for (let t = -29.4; t <= 11.5; t += 2.3) {
    add(-29.3 + r() * 0.6, t + r() * 0.8)
    add(t + r() * 0.8, -29.3 + r() * 0.6)
    if (t < -13) {
      add(12.1 - r() * 0.5, t + r() * 0.8)
      add(t + r() * 0.8, 12.1 - r() * 0.5)
    }
  }
  // gerombolan pohon di wilayah baru
  for (let k = 0; k < 260 && out.length < 120; k++) {
    const x = -28 + r() * 40
    const z = -28 + r() * 40
    if (x > -12.6 && z > -12.6) continue
    add(x, z, 2.1)
  }
  return out
}
export const TREES: [number, number, number][] = [...OLD_TREES, ...newTrees()]

// Pulau kedua: Taman Bunga, di timur, disambung jembatan kayu di z = 1.
export const GARDEN = { x0: 17.5, x1: 35.5, z0: -9.5, z1: 9.5, cx: 26.5 }
export const BRIDGE = { x0: 12.9, x1: 18, z: 1, w: 2 }
export const SHOP = { x: 26.5, z: -6.4, w: 5.6, d: 3.6 } // toko bunga, pintu menghadap +z
export const FOUNTAIN = { x: 26.5, z: 4.6, r: 1.3 }
export const MOCHI_HIDE: [number, number] = [33.6, 8.1]
// Petak umpet Cotton: dua tempat dia kabur, lalu pojok semak tempat dia tertangkap.
export const COTTON_HIDE: [number, number][] = [[21.5, 7.7], [33.8, -2.5], MOCHI_HIDE]
// "Bangunkan Cotton": Cotton tidur di pojok semak (MOCHI_HIDE); tiga barang kesukaannya tersebar di taman.
export type ToyId = 'yarn' | 'fish' | 'feather'
export const TOYS: { id: ToyId; name: string; icon: string; at: [number, number] }[] = [
  { id: 'yarn', name: 'Bola benang', icon: '🧶', at: [21.5, 7.7] },
  { id: 'fish', name: 'Ikan kecil', icon: '🐟', at: [33.8, -2.5] },
  { id: 'feather', name: 'Bulu burung', icon: '🪶', at: [23.8, -3] },
]
export const toyFlag = (id: ToyId) => `toy-${id}`
export const toysGot = (flags: string[]) => TOYS.filter((t) => flags.includes(toyFlag(t.id))).length
// Pulau ketiga: Pantai Selatan, lewat gerbang desa dan jembatan kayu panjang (dengan tempat istirahat).
export const BEACH = { cx: 0, cz: 31, a: 12, b: 7.6 }
export const SOUTH_BRIDGE = { x0: -0.95, x1: 0.95, z0: 12.6, z1: 24.4 }
export const REST = { x0: -2.3, x1: 2.3, z0: 17.3, z1: 19.7 } // panggung istirahat di tengah jembatan
export const KID: [number, number] = [4.6, 29.2] // Dek Bintang & layang-layangnya
// Pak Roti berdiri di samping lapak kue; Kakek Laut memancing di ujung dermaga Pantai Selatan.
export const ROTI: [number, number] = [10.8, -0.5]
export const PIER = { x0: -15.6, x1: -11.0, z: 31, w: 1.3 }
export const COTTON_HOME: [number, number] = [23.8, -3]
// Bedeng bunga [x, z, lebar, panjang, warna]
export const BEDS: [number, number, number, number, string][] = [
  [20.6, 3.4, 3.2, 1.1, '#ff8fab'],
  [20.6, 6, 3.2, 1.1, '#ffd166'],
  [32.4, 3.4, 3.2, 1.1, '#c3a6ff'],
  [21.6, -3.3, 2.4, 1, '#ff6b6b'],
  [31.4, -3.3, 2.4, 1, '#ffffff'],
  // taman bunga di pulau utama
  [3.05, 10.7, 1.9, 1, '#ff8fab'], // di kiri bingkai titik awal, di belakang lampu
  [-5.9, 4.5, 2.6, 1.1, '#ffd166'],
]
// Semak pagar (kotak) di taman, termasuk sudut persembunyian Cotton.
export const HEDGES: Box[] = [
  { x0: 31.4, x1: 35.2, z0: 6.4, z1: 6.9 },
  { x0: 31.4, x1: 31.9, z0: 6.4, z1: 7.4 },
  { x0: 18.2, x1: 19, z0: -8.6, z1: -4.4 },
]
// Hati kecil yang tersembunyi di seluruh desa.
export const HEARTS: [number, number][] = [
  [0, -11.4], // belakang rumah
  [9.6, 34.8], // ujung Pantai Selatan
  [HILL[0] - 3.3, HILL[1] + 2.4], // di samping bukit candi
  [11, -27.6], // pojok timur laut
  [15.4, 1], // tengah jembatan
  [31.2, -7.6], // samping toko bunga
  [19.4, 8.4], // pojok taman
  [1.7, 18.6], // panggung istirahat di jembatan selatan
]
// posisi pemain untuk UI di luar dunia 3D (peta Jurnal); diisi Stage tiap frame
export const where = { x: 0, z: 9.6, yaw: 0 }

// Amplop rahasia (lihat SECRETS di content.ts), di sudut-sudut yang jarang dilewati.
export const SECRET_AT: [number, number][] = [
  [-6.4, -28.0],
  [-29, 0],
  [-9.4, 35.4],
  [34.2, -6.5],
  [-3.4, -12.0],
  [-26.5, -17],
]
// Jejak kaki Cotton dari toko sampai tempat sembunyinya.
export const PAW_TRAIL: [number, number][] = [
  [24.6, -2.8], [25.6, -1.6], [26.5, -0.4], [26.5, 1.2], [27.4, 2.4], [29, 2.6], [30.2, 3.6], [30.6, 5.2], [30.7, 6.8], [31, 8], [32, 8], [32.9, 8.1],
]

// ---- Fase 4: Pulau Cemara (barat). Dulu pulau latar (Distant WEST); kini bisa didatangi lewat jembatan
// kayu dari belakang panggung. Isinya dimuat/dibongkar per zona (lihat zones.ts), jadi titik lama tidak lebih berat.
export const CEMARA = { cx: -46, cz: 0, a: 9, b: 10.5 }
export const CEMARA_BRIDGE = { x0: -38.9, x1: -30.4, z: 3.8, w: 2 }
export const LIGHTHOUSE: [number, number] = [-49.6, -5.6] // mercusuar kecil di atas gundukan batu
export const RIMBA: [number, number] = [-47.4, -2.6] // Kak Rimba, penjaga mercusuar
export const POND_C = { x: -43.2, z: 6.9, r: 1.75 } // kolam cemara (ikan air tawar)
export const LOOKOUT: [number, number] = [-45.6, -8.4] // bangku bukit, menghadap laut utara
export const BUG_SPOT: [number, number] = [-50.9, 3.8] // tepi hutan: capung / kupu / kunang
export const FRAME_SPOT: [number, number] = [-41.8, -3.4] // bingkai foto kayu (membingkai mercusuar)
export const CEMARA_PATHS: [number, number, number, number][] = [
  [-42.6, 3.8, 8.4, 1.3], // dari jembatan ke tengah pulau
  [-46.6, 0.3, 1.2, 8.2], // ke utara, ke mercusuar
  [-44.2, -3.4, 4.8, 1.1], // ke bingkai foto
  [-45.6, -6.0, 1.0, 4.0], // ke bangku bukit
  [-49.1, 3.8, 3.8, 1.1], // ke tepi hutan
]
export const inCemaraPath = (x: number, z: number, pad: number) => CEMARA_PATHS.some(([px, pz, w, l]) => Math.abs(x - px) < w / 2 + pad && Math.abs(z - pz) < l / 2 + pad)
function cemaraTrees() {
  let s = 4241
  const r = () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
  const out: [number, number, number][] = []
  const clear = (x: number, z: number) =>
    inCemaraPath(x, z, 1.1) ||
    Math.hypot(x - LIGHTHOUSE[0], z - LIGHTHOUSE[1]) < 3.6 ||
    Math.hypot(x - RIMBA[0], z - RIMBA[1]) < 1.8 ||
    Math.hypot(x - POND_C.x, z - POND_C.z) < POND_C.r + 1.6 ||
    Math.hypot(x - LOOKOUT[0], z - LOOKOUT[1]) < 2.4 ||
    Math.hypot(x - BUG_SPOT[0], z - BUG_SPOT[1]) < 2 ||
    Math.hypot(x - FRAME_SPOT[0], z - FRAME_SPOT[1]) < 2.2 ||
    // lorong pandang kamera (kamera di selatan pemain): dari jembatan, ke mercusuar, ke bangku bukit
    (x > -45.5 && z > 0.5 && z < 9) ||
    // (diperlebar: kamera di belakang pemain di titik Kak Rimba / bangku tidak boleh tertutup cemara dekat)
    (x > -51 && x < -40 && z < 3 && z > -7.5)
  for (let k = 0; k < 1200 && out.length < 44; k++) {
    const th = r() * Math.PI * 2
    const q = 0.3 + Math.sqrt(r()) * 0.66
    const x = CEMARA.cx + Math.cos(th) * CEMARA.a * 0.95 * q
    const z = CEMARA.cz + Math.sin(th) * CEMARA.b * 0.93 * q
    if (clear(x, z) || out.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < 1.7)) continue
    out.push([x, z, 0.85 + r() * 0.45])
  }
  return out
}
export const CEMARA_TREES = cemaraTrees()

// ---- Dunia harian Fase 1: Bukit Kincir (tenggara; dulu pulau latar MILL di Distant). Jembatan kayu dari tepi
// selatan Taman Bunga. Isi detail di-stream seperti Pulau Cemara (zones.tsx), dari jauh hanya proxy 1 mesh.
export const KINCIR = { cx: 31, cz: 22.5, a: 7.5, b: 6.5 }
export const KINCIR_BRIDGE = { x: 28.5, z0: 8.4, z1: 16.9, w: 2 }
export const FARM = { cx: 32.1, cz: 22.1, n: 3, size: 1.3, gap: 0.45 } // 3×3 petak (6 terbuka, 9 di level 3)
export const FARM_BOX = { x0: FARM.cx - 2.45, x1: FARM.cx + 2.45, z0: FARM.cz - 2.45, z1: FARM.cz + 2.45 }
export const MILL_AT: [number, number] = [35.4, 25.9]
export const SHED_AT: [number, number] = [25.7, 24.7]
export const SEKAR: [number, number] = [31.6, 18.1] // Mbak Sekar, petani Bukit Kincir
export const KINCIR_PATHS: [number, number, number, number][] = [
  [28.5, 20.6, 1.2, 7.4], // dari jembatan ke selatan, di sisi barat ladang
  [31.0, 18.6, 4.0, 1.0], // ke Mbak Sekar
]
export const KINCIR_TREES: [number, number, number][] = [
  [24.6, 20.4, 1],
  [25.2, 27.0, 0.9],
  [26.3, 18.3, 0.85],
  [37.6, 19.7, 1],
  [37.9, 22.7, 0.9],
  [33.4, 28.0, 0.85],
  [29.6, 27.9, 0.95],
]
// Lapak Bunga + papan pesanan: di Taman, sisi timur toko Bu Melati (pemain menghadap utara ke lapak)
export const LAPAK_AT: [number, number] = [31.6, -5.6]
export const PAPAN_AT: [number, number] = [33.5, -5.7]

const village: Layout = {
  bounds: { x0: -54.6, x1: 38.6, z0: -30.2, z1: 36.6 },
  areas: [
    { x0: -30.2, x1: 12.6, z0: -30.2, z1: 12.6 }, // pulau desa (diperluas ke barat & utara)
    { x0: 12.5, x1: 18.1, z0: BRIDGE.z - BRIDGE.w / 2 + 0.05, z1: BRIDGE.z + BRIDGE.w / 2 - 0.05 }, // jembatan timur
    { x0: 17.5, x1: 34.8, z0: GARDEN.z0 + 0.9, z1: GARDEN.z1 - 0.9 }, // taman bunga
    SOUTH_BRIDGE,
    REST,
    { x0: -10.6, x1: 10.6, z0: 24.3, z1: 36.6 }, // pantai
    // Fase 4: jembatan & Pulau Cemara (dua kotak di dalam garis tebing superelips)
    { x0: CEMARA_BRIDGE.x0 - 0.3, x1: CEMARA_BRIDGE.x1 + 0.3, z0: CEMARA_BRIDGE.z - CEMARA_BRIDGE.w / 2 + 0.05, z1: CEMARA_BRIDGE.z + CEMARA_BRIDGE.w / 2 - 0.05 },
    { x0: CEMARA.cx - 7.6, x1: CEMARA.cx + 7.6, z0: CEMARA.cz - 5, z1: CEMARA.cz + 5 },
    { x0: CEMARA.cx - 5, x1: CEMARA.cx + 5, z0: CEMARA.cz - 9.2, z1: CEMARA.cz + 9.2 },
    // Fase 1 harian: jembatan selatan taman & Bukit Kincir (dua kotak di dalam garis tebing superelips)
    { x0: KINCIR_BRIDGE.x - KINCIR_BRIDGE.w / 2 + 0.05, x1: KINCIR_BRIDGE.x + KINCIR_BRIDGE.w / 2 - 0.05, z0: KINCIR_BRIDGE.z0, z1: KINCIR_BRIDGE.z1 + 0.4 },
    { x0: KINCIR.cx - 6.4, x1: KINCIR.cx + 6.4, z0: KINCIR.cz - 3.9, z1: KINCIR.cz + 3.9 },
    { x0: KINCIR.cx - 4.2, x1: KINCIR.cx + 4.2, z0: KINCIR.cz - 5.7, z1: KINCIR.cz + 5.5 },
  ],
  spawn: [0, 9.6],
  circles: [
    ...TREES.map(([x, z, s]) => ({ x, z, r: 0.45 * s })),
    ...LAMPS.map(([x, z]) => ({ x, z, r: 0.18 })),
    { x: HILL[0], z: HILL[1], r: 2.7 }, // bukit candi
    { x: SCOPE[0], z: SCOPE[1], r: 0.35 }, // teropong
    { x: MOTOR[0], z: MOTOR[1], r: 0.85 }, // motor
    { x: 9.9 + SCOOTER_OFF[0], z: 6 + SCOOTER_OFF[1], r: 0.3 }, // papan peta
    { x: WINDMILL[0], z: WINDMILL[1], r: 1.5 }, // kincir angin
    ...SIGNS.map(([x, z]) => ({ x, z, r: 0.15 })),
    { x: 4.9, z: -5.8, r: 0.55 }, // arcade
    { x: -9.5, z: 9, r: 2 }, // kolam
    { x: 1.4, z: 11.2, r: 0.25 }, // kotak surat
    { x: -0.8, z: -4.15, r: 0.1 }, // tiang teras rumah
    { x: 0.8, z: -4.15, r: 0.1 },
    { x: -2.45, z: -3.25, r: 0.4 }, // Fase 3: titik hias kursi teras (rumput kiri teras)
    { x: FOUNTAIN.x, z: FOUNTAIN.z, r: FOUNTAIN.r }, // air mancur
    { x: ROTI[0], z: ROTI[1], r: 0.3 }, // Pak Roti
    { x: 27.4, z: -3.7, r: 0.3 }, // Bu Melati
    { x: KID[0], z: KID[1], r: 0.3 }, // Dek Bintang
    { x: -2.05, z: 11.3, r: 0.18 }, // papan petunjuk ke pantai
    { x: -1.6, z: 18.9, r: 0.45 }, // bangku di panggung istirahat
    // pantai: payung, pondok kelapa, istana pasir, pohon kelapa
    { x: -5.2, z: 28.6, r: 0.35 },
    { x: 2.4, z: 33.6, r: 0.35 },
    { x: 7.6, z: 27.4, r: 1.6 },
    { x: -2.6, z: 33.2, r: 0.5 },
    { x: -8.6, z: 26.2, r: 0.4 },
    { x: 9.4, z: 31.2, r: 0.4 },
    { x: -6.8, z: 35.2, r: 0.4 },
    // pohon di taman
    { x: 19.2, z: -0.9, r: 0.45 },
    { x: 34, z: -1.5, r: 0.45 },
    { x: 34.2, z: 3.4, r: 0.4 },
    { x: 22.6, z: 8.6, r: 0.4 },
    { x: FOUNTAIN.x - 2.9, z: FOUNTAIN.z, r: 0.5 }, // bangku
    { x: FOUNTAIN.x + 2.9, z: FOUNTAIN.z, r: 0.5 },
    { x: 19.6, z: BRIDGE.z - 1.05, r: 0.12 }, // gapura mawar
    { x: 19.6, z: BRIDGE.z + 1.05, r: 0.12 },
    // Pulau Cemara
    ...CEMARA_TREES.map(([x, z, s]) => ({ x, z, r: 0.4 * s })),
    { x: LIGHTHOUSE[0], z: LIGHTHOUSE[1], r: 2.1 }, // gundukan batu + mercusuar
    { x: RIMBA[0], z: RIMBA[1], r: 0.3 },
    { x: POND_C.x, z: POND_C.z, r: POND_C.r },
    { x: LOOKOUT[0], z: LOOKOUT[1] - 0.15, r: 0.55 }, // bangku bukit
    { x: FRAME_SPOT[0], z: FRAME_SPOT[1], r: 0.3 }, // bingkai foto
    // Bukit Kincir
    ...KINCIR_TREES.map(([x, z, s]) => ({ x, z, r: 0.42 * s })),
    { x: MILL_AT[0], z: MILL_AT[1], r: 1.6 }, // kincir tepung
    { x: SEKAR[0], z: SEKAR[1], r: 0.3 },
    { x: PAPAN_AT[0], z: PAPAN_AT[1], r: 0.35 }, // papan pesanan (taman)
  ],
  boxes: [
    { x0: -3.2, x1: 3.2, z0: -10.4, z1: -4.9 }, // rumah
    { x0: -10.2 + STAGE_OFF[0], x1: -6.8 + STAGE_OFF[0], z0: -0.9, z1: 1.2 }, // panggung
    ...COTTAGES.map(cottageBox), // rumah warga
    FIELD, // ladang
    { x0: 7, x1: 10.1, z0: -4.4, z1: -0.1 }, // toko kue + bangunannya
    { x0: -5.6, x1: -4, z0: 6.2, z1: 7.6 }, // photobooth
    // laut di antara dua pulau, kecuali jembatan
    { x0: 12.9, x1: 18, z0: -13, z1: BRIDGE.z - BRIDGE.w / 2 + 0.05 },
    { x0: 12.9, x1: 18, z0: BRIDGE.z + BRIDGE.w / 2 - 0.05, z1: 13 },
    { x0: 18, x1: 36, z0: -13, z1: GARDEN.z0 + 0.9 },
    // (laut selatan taman, kecuali jembatan Bukit Kincir)
    { x0: 18, x1: KINCIR_BRIDGE.x - KINCIR_BRIDGE.w / 2 + 0.05, z0: GARDEN.z1 - 0.9, z1: 13 },
    { x0: KINCIR_BRIDGE.x + KINCIR_BRIDGE.w / 2 - 0.05, x1: 36, z0: GARDEN.z1 - 0.9, z1: 13 },
    FARM_BOX, // ladang (diurus lewat panel Kebun)
    { x0: SHED_AT[0] - 1.05, x1: SHED_AT[0] + 1.05, z0: SHED_AT[1] - 0.8, z1: SHED_AT[1] + 0.8 }, // gudang panen
    { x0: LAPAK_AT[0] - 0.95, x1: LAPAK_AT[0] + 0.95, z0: LAPAK_AT[1] - 0.45, z1: LAPAK_AT[1] + 0.45 }, // lapak bunga
    { x0: SHOP.x - SHOP.w / 2, x1: SHOP.x + SHOP.w / 2, z0: SHOP.z - SHOP.d / 2, z1: SHOP.z + SHOP.d / 2 }, // toko bunga
    { x0: -5.75, x1: -1.45, z0: 12.15, z1: 12.5 }, // pagar gerbang
    { x0: 1.45, x1: 5.75, z0: 12.15, z1: 12.5 },
    { x0: SHOP.x - SHOP.w / 2 - 0.3, x1: SHOP.x + SHOP.w / 2 + 0.3, z0: -10, z1: SHOP.z - SHOP.d / 2 + 0.1 }, // belakang toko (tertutup atap)
    ...BEDS.map(([x, z, w, l]) => ({ x0: x - w / 2, x1: x + w / 2, z0: z - l / 2, z1: z + l / 2 })),
    ...HEDGES,
  ],
  spots: [
    { id: 'ticket', at: [-8.5 + STAGE_OFF[0], 0.2], stand: [-8.5 + STAGE_OFF[0], 2.1], face: Math.PI },
    { id: 'prambanan', at: SCOPE, stand: [SCOPE[0] + 0.7, SCOPE[1] + 0.9], face: Math.PI * 1.25 },
    { id: 'cake', at: [8.55, -1.2], stand: [8.55, 0.8], face: Math.PI },
    { id: 'route', at: MOTOR, stand: [MOTOR[0] - 1.4, MOTOR[1]], face: Math.PI / 2 },
    { id: 'house', at: [0, -4.9], stand: [0, -4.1], face: Math.PI },
    { id: 'arcade', at: [4.9, -5.8], stand: [4.9, -4.9], face: Math.PI },
    { id: 'photobooth', at: [-4.8, 6.9], stand: [-4.8, 8.3], face: Math.PI },
    { id: 'florist', at: [27.4, -3.7], stand: [27.4, -2.3], face: Math.PI },
    { id: 'mochi', at: MOCHI_HIDE, stand: [32.6, 8], face: Math.PI / 2 },
    { id: 'roti', at: ROTI, stand: [ROTI[0], ROTI[1] + 1.4], face: Math.PI },
    { id: 'laut', at: [PIER.x1 + 0.05, PIER.z], stand: [PIER.x1 + 1.4, PIER.z], face: -Math.PI / 2 },
    { id: 'kid', at: KID, stand: [KID[0] - 1.35, KID[1] + 0.3], face: Math.PI / 2 },
    // Fase 2 (mekanik santai): bangku di panggung istirahat jembatan selatan (C1) & motor bebas (C3)
    { id: 'bench', at: [-1.6, 18.9], stand: [-0.55, 18.9], face: -Math.PI / 2 },
    { id: 'ride', at: MOTOR, stand: [MOTOR[0] - 1.4, MOTOR[1]], face: Math.PI / 2 },
    // Fase 4: Pulau Cemara
    { id: 'rimba', at: RIMBA, stand: [RIMBA[0] + 0.15, RIMBA[1] + 1.3], face: Math.PI },
    { id: 'kolam', at: [POND_C.x, POND_C.z], stand: [POND_C.x, POND_C.z - POND_C.r - 0.75], face: 0 },
    { id: 'serangga', at: BUG_SPOT, stand: [BUG_SPOT[0] + 1.2, BUG_SPOT[1]], face: -Math.PI / 2 },
    { id: 'bukit', at: LOOKOUT, stand: [LOOKOUT[0], LOOKOUT[1] + 0.8], face: Math.PI },
    { id: 'bingkai', at: FRAME_SPOT, stand: [FRAME_SPOT[0], FRAME_SPOT[1] + 1.2], face: Math.PI },
    // Fase 4: layang-layang Dek Bintang (C7) & lapak lentera festival (C6) di Pantai Selatan
    { id: 'layang', at: [KID[0] + 1.0, KID[1] - 1.2], stand: [KID[0] + 1.0, KID[1] + 0.25], face: Math.PI },
    { id: 'festival', at: [-3.4, 26.4], stand: [-3.4, 27.8], face: Math.PI },
    // Fase 1 harian (setelah tamat): kebun Bukit Kincir, Mbak Sekar, Lapak Bunga, papan pesanan
    { id: 'kebun', at: [FARM_BOX.x0 + 0.2, FARM.cz], stand: [FARM_BOX.x0 - 0.75, FARM.cz], face: Math.PI / 2 },
    { id: 'sekar', at: SEKAR, stand: [SEKAR[0] - 1.3, SEKAR[1] + 0.2], face: Math.PI / 2 },
    { id: 'lapak', at: LAPAK_AT, stand: [LAPAK_AT[0], LAPAK_AT[1] + 1.25], face: Math.PI },
    { id: 'papan', at: PAPAN_AT, stand: [PAPAN_AT[0], PAPAN_AT[1] + 1.3], face: Math.PI },
  ],
}

// Ruang nonton: layar besar di dinding belakang, sofa berdua menghadap layar, proyektor di belakang sofa.
export const SEATS: [number, number][] = [
  [-0.48, 0.72], // dia
  [0.48, 0.72], // Galih
]
export const GALIH_WAIT: [number, number] = [1.9, -2.2]
// Fase 5b: lemari Putri menempel dinding kiri, di antara menara kucing (z -1,75) dan gerobak popcorn (z 1,1-1,9).
// Pintunya menghadap +x. Saat lemari dibuka Putri berdiri di LEMARI_STAND menghadap kamera.
export const LEMARI = { x: -3.82, z: -0.3 }
export const LEMARI_STAND: [number, number] = [-2.55, 0.0]
export const DOOR_Z = 2.3 // pintu keluar di dinding kanan ruang nonton
const room: Layout = {
  bounds: { x0: -4.1, x1: 4.3, z0: -3.0, z1: 4.7 },
  spawn: [3.0, 2.6],
  circles: [
    { x: 2.5, z: 0.2, r: 0.6 }, // meja kue
    { x: 0, z: 2.35, r: 0.32 }, // proyektor
    { x: -3.85, z: -2.75, r: 0.4 }, // tanaman
    { x: -4.0, z: 3.05, r: 0.4 }, // tumpukan kado
    { x: -1.4, z: 4.2, r: 0.32 }, // bantal duduk
    { x: 4.42, z: DOOR_Z + 1.25, r: 0.35 }, // rak sepatu
    // Fase 3 titik hias tetap (pojok, selalu jauh dari sofa/layar/finale): menara kucing & tanaman pojok
    { x: -4.05, z: -1.75, r: 0.38 },
    { x: 2.95, z: -2.6, r: 0.25 },
  ],
  boxes: [
    { x0: -2.8, x1: 2.8, z0: -3.8, z1: -3.1 }, // panggung layar
    { x0: -1.25, x1: 1.25, z0: 0.3, z1: 1.2 }, // sofa
    { x0: -0.75, x1: 0.75, z0: -0.9, z1: -0.2 }, // meja tamu
    { x0: 3.2, x1: 4.5, z0: -2, z1: -0.4 }, // meja kerja
    { x0: -4.2, x1: -3.1, z0: 1.1, z1: 1.9 }, // gerobak popcorn
    { x0: -4.2, x1: -3.45, z0: LEMARI.z - 0.55, z1: LEMARI.z + 0.55 }, // Fase 5b: lemari Putri (dinding kiri)
  ],
  spots: [
    { id: 'in-me', at: GALIH_WAIT, stand: [GALIH_WAIT[0], GALIH_WAIT[1] + 1.05], face: Math.PI },
    { id: 'in-tv', at: [0, 0.75], stand: [-1.65, 0.45], face: Math.PI / 2 },
    { id: 'in-cake', at: [2.5, 0.2], stand: [2.5, 1.3], face: Math.PI },
    { id: 'in-letter', at: [0.35, -0.55], stand: [1.2, -0.55], face: -Math.PI / 2 },
    { id: 'in-laptop', at: [3.85, -1.2], stand: [2.75, -1.2], face: Math.PI / 2 },
    { id: 'in-popcorn', at: [-3.65, 1.5], stand: [-2.72, 1.5], face: -Math.PI / 2 },
    { id: 'in-door', at: [4.55, DOOR_Z], stand: [3.8, DOOR_Z], face: Math.PI / 2 },
    { id: 'in-lemari', at: [LEMARI.x + 0.3, LEMARI.z], stand: [LEMARI.x + 1.05, LEMARI.z], face: -Math.PI / 2 },
  ],
}

export const LAYOUT: Record<Scene, Layout> = { village, room }

export function spotOf(id: SpotId) {
  return [...LAYOUT.village.spots, ...LAYOUT.room.spots].find((s) => s.id === id)!
}

// UI yang perlu tahu spot terdekat (tombol "periksa").
export const useNear = create<{ near: SpotId | null }>(() => ({ near: null }))
export const NEAR_DIST = 1.7
