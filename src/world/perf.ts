import type * as THREE from 'three'
import { useGame } from '../store'
import { daytime } from './daytime'
import { nav } from './nav'
import { put } from '../lapak'
import { tick, waitingOf } from '../shop'
import { BAKE_SEC, MENU, ROTI_MENU, SHELF_CAP, SHOP_DECOR, type ShopId } from '../shopData'
import { dropToko, enterToko, useToko } from './tokoView'

/** keadaan terberat toko untuk diukur (simpanan sudah dilepas oleh goPoint) */
function tokoWorst(shop: ShopId) {
  const g = useGame.getState()
  const decor: Record<string, string> = {}
  const owned: string[] = []
  for (const sl of SHOP_DECOR[shop]) {
    // pilihan termahal (piala level 10 dihitung termahal untuk pajangan: paling banyak potongan)
    const o = sl.opts.reduce((a, x) => (x.price > a.price || x.level === 10 ? x : a), sl.opts[0])
    decor[sl.id] = o.id
    owned.push(`${sl.id}:${o.id}`)
  }
  if (shop === 'roti') {
    // etalase 8 roti bertabur + oven 4 slot (2 memanggang, 2 matang), level 10
    const stock = Array.from({ length: SHELF_CAP }, (_, i) => {
      const m = ROTI_MENU[i % ROTI_MENU.length]
      return { f: m.id, big: false as const, stars: 3, top: m.top, fresh: i % 2 === 0 }
    })
    const oven = [0, 1, 2, 3].map((i) => ({ f: ROTI_MENU[(i * 2 + 1) % ROTI_MENU.length].id, fresh: i % 2 === 0, left: i < 2 ? BAKE_SEC : 0 }))
    useGame.setState({ shop: { ...g.shop, roti: { served: 800, regs: {}, decor, owned, recipes: ROTI_MENU.map((m) => m.id), stock, oven, flour: 9 } } })
    put({ started: true })
    return
  }
  useGame.setState({ shop: { ...g.shop, bunga: { served: 800, regs: {}, decor, owned, recipes: MENU.map((m) => m.id) } } })
  const shelf = Array.from({ length: SHELF_CAP }, (_, i) => {
    const m = MENU[i % MENU.length]
    return { f: m.id, big: i % 3 === 0, stars: 3, paper: m.match[0], ribbon: m.match[1], fresh: i % 2 === 0 }
  })
  // etalase penuh; tidak ada yang dilayani saat mengukur, jadi pelanggan tetap menunggu (kasus terberat)
  put({ started: true, shelf })
}

// Pengukur untuk `?perf` (B0). Mati secara bawaan: tanpa `?perf` tidak ada satu pun angka yang dikumpulkan.
export const PERF = new URLSearchParams(location.search).has('perf')

const N = 600 // ±10 detik pada 60 fps
const ms = new Float32Array(N)
let n = 0
let last = 0
let gl: THREE.WebGLRenderer | null = null
// frame dengan & tanpa pembaruan peta bayangan dicatat terpisah: angka 30 Hz tidak boleh terlihat lebih bagus
const draws = { min: [Infinity, Infinity], max: [0, 0] }

export function perfReset() {
  n = 0
  last = 0
  draws.min = [Infinity, Infinity]
  draws.max = [0, 0]
}

/** dipanggil Post setelah semua pass satu frame selesai */
export function perfFrame(renderer: THREE.WebGLRenderer, now: number) {
  gl = renderer
  const r = renderer.info.render
  if (renderer.info.autoReset) renderer.info.autoReset = false // dijumlahkan untuk semua pass, bukan pass terakhir saja
  else if (last) {
    const dt = now - last
    if (dt < 1000) ms[n++ % N] = dt
    if (r.calls < draws.min[0]) draws.min = [r.calls, r.triangles]
    if (r.calls > draws.max[0]) draws.max = [r.calls, r.triangles]
  }
  renderer.info.reset()
  last = now
}

export interface PerfRow {
  fps: number
  p50: number
  p95: number
  calls: [number, number] // tanpa bayangan, dengan bayangan
  tris: [number, number]
  textures: number
  geometries: number
  programs: number
  dpr: number
  size: string
  frames: number
}
export function perfRead(): PerfRow | null {
  const k = Math.min(n, N)
  if (!gl || k < 10) return null
  const a = Array.from(ms.subarray(0, k)).sort((x, y) => x - y)
  const c = gl.domElement
  return {
    fps: (k * 1000) / a.reduce((s, v) => s + v, 0),
    p50: a[k >> 1],
    p95: a[Math.min(k - 1, Math.floor(k * 0.95))],
    calls: [draws.min[0], draws.max[0]],
    tris: [draws.min[1], draws.max[1]],
    textures: gl.info.memory.textures,
    geometries: gl.info.memory.geometries,
    programs: gl.info.programs?.length ?? 0,
    dpr: gl.getPixelRatio(),
    size: `${c.width}×${c.height}`,
    frames: k,
  }
}

// 5 titik ukur tetap: posisi pemain, putaran kamera (0 = kamera di selatan, melihat ke utara)
export const POINTS = {
  awal: { at: [0, 9.6], yaw: Math.PI },
  utara: { at: [-3, -14.6], yaw: 0.5 },
  kebun: { at: [26.5, 1.2], yaw: 0 },
  malam: { at: [0, 2.2], yaw: 0, night: true },
  interior: { room: true },
  // Toko Bunga terburuk: level 10 (etalase 8 penuh), 3 pelanggan menunggu (berdiri + bangku), dekor termahal
  toko: { toko: 'bunga' },
  // Toko Roti terburuk (Fase 5a): level 10, etalase 8 + oven 4 penuh, 3 pelanggan, dekor termahal
  roti: { toko: 'roti' },
} as const
export type PointId = keyof typeof POINTS

// Pindah ke titik ukur mengubah fase & penanda cerita di memori, jadi mulai saat itu simpanan TIDAK ditulis
// lagi sampai halaman dimuat ulang. Progres pemain di perangkat tetap seperti sebelum mengukur.
let detached = false
export function goPoint(id: PointId) {
  if (!detached) {
    detached = true
    useGame.persist.setOptions({ storage: { getItem: () => null, setItem: () => {}, removeItem: () => {} } })
  }
  const P = POINTS[id]
  const quiet = ['ch1', 'meet', 'dusk', 'night', 'ch4', 'visit-taman', 'visit-pantai', 'visit-candi', 'visit-kebun']
  const g = useGame.getState()
  if (useToko.getState().on && !('toko' in P)) dropToko()
  useGame.setState({ phase: 'room' in P ? 'interior' : 'world', overlay: null, flags: [...new Set([...g.flags, ...quiet])] })
  daytime.force = 'night' in P ? 2 : 0
  if ('toko' in P) {
    tokoWorst(P.toko)
    setTimeout(() => {
      enterToko(null, P.toko)
      // pelanggan datang sampai 3 menunggu (jam sesi dimajukan; tidak ada jam dinding)
      setTimeout(() => {
        for (let i = 0; i < 400 && waitingOf().length < 3; i++) tick(0.25)
        for (let i = 0; i < 16; i++) tick(0.25)
      }, 900)
    }, 400)
  }
  if ('at' in P) {
    // adegan bisa baru dipasang: posisi ditaruh setelah penempatan bawaan
    setTimeout(() => {
      nav.pos.set(P.at[0], 0, P.at[1])
      nav.target = null
      nav.path = []
      nav.heading = Math.PI
      nav.camSnap = P.yaw
    }, 400)
  }
}
