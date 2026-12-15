import * as THREE from 'three'
import { LAYOUT, type Scene, type SpotId } from './layout'

export * from './layout'

// Tabrakan sederhana, pathfinding, dan state gerak pemain yang dibaca tiap frame.

// State gerak pemain. Sengaja di luar React supaya tiap frame tidak merender ulang.
export const nav = {
  scene: 'village' as Scene,
  pos: new THREE.Vector3(LAYOUT.village.spawn[0], 0, LAYOUT.village.spawn[1]),
  heading: Math.PI, // baru tiba lewat gerbang: menghadap ke desa (utara)
  speed: 0, // 0..1, dipakai animasi jalan
  target: null as THREE.Vector3 | null, // tujuan akhir (untuk lingkaran di tanah)
  path: [] as THREE.Vector3[], // titik-titik jalan menuju tujuan
  pending: null as SpotId | null, // spot yang akan diperiksa begitu sampai
  stick: new THREE.Vector2(), // arah joystick, panjang 0..1
  keys: new Set<string>(),
  stuck: 0,
  jumpT: -1, // detik sejak mulai lompat; -1 = di tanah
  jumpReq: false, // tombol lompat ditekan (diproses Mover)
  sprint: 0, // 0..1, lari
  full: 0, // lama joystick ditarik penuh
  puff: 0, // naik 1 tiap mendarat (Dust membuat kepulan)
  ride: false, // sedang naik motor (tantangan Boncengan): lebih cepat, duduk di motor
  sit: false, // Fase 4: duduk santai di bangku (Pulau Cemara, festival); lepas sendiri begitu pemain bergerak
  camSnap: null as number | null, // diisi = kamera langsung diputar ke yaw ini (pindah adegan, teleport)
  camDrag: 0, // putaran kamera dari seretan layar (radian, dihabiskan kamera tiap frame)
  camYaw: 0, // arah kamera mengelilingi pemain (0 = kamera di selatan, menghadap utara); joystick relatif ke sini
}
export const JUMP_TIME = 0.46
export const JUMP_H = 0.55
// tinggi lompatan sekarang
export const jumpY = () => (nav.jumpT < 0 ? 0 : 4 * JUMP_H * (nav.jumpT / JUMP_TIME) * (1 - nav.jumpT / JUMP_TIME))

export function placePlayer(scene: Scene, at?: [number, number], heading = 0) {
  const p = at ?? LAYOUT[scene].spawn
  nav.scene = scene
  nav.sit = false
  nav.pos.set(p[0], 0, p[1])
  nav.heading = heading
  nav.camSnap = heading + Math.PI
  nav.target = null
  nav.path = []
  nav.pending = null
  nav.speed = 0
}

export function walkTo(x: number, z: number, pending: SpotId | null = null) {
  nav.target = new THREE.Vector3(x, 0, z)
  nav.path = findPath(nav.scene, nav.pos, nav.target)
  nav.pending = pending
  nav.stuck = 0
}

// Dorong titik keluar dari semua penghalang.
export function resolve(p: THREE.Vector3, scene: Scene, radius = 0.32) {
  const L = LAYOUT[scene]
  for (const c of L.circles) {
    const dx = p.x - c.x
    const dz = p.z - c.z
    const d = Math.hypot(dx, dz)
    const min = c.r + radius
    if (d < min && d > 1e-4) {
      p.x = c.x + (dx / d) * min
      p.z = c.z + (dz / d) * min
    }
  }
  for (const b of L.boxes) {
    const x0 = b.x0 - radius
    const x1 = b.x1 + radius
    const z0 = b.z0 - radius
    const z1 = b.z1 + radius
    if (p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1) {
      const push = [p.x - x0, x1 - p.x, p.z - z0, z1 - p.z]
      const m = Math.min(...push)
      if (m === push[0]) p.x = x0
      else if (m === push[1]) p.x = x1
      else if (m === push[2]) p.z = z0
      else p.z = z1
    }
  }
  p.x = THREE.MathUtils.clamp(p.x, L.bounds.x0, L.bounds.x1)
  p.z = THREE.MathUtils.clamp(p.z, L.bounds.z0, L.bounds.z1)
  // pulau + jembatan: kalau di luar semua area (di laut), tarik ke titik area terdekat
  if (L.areas && !L.areas.some((a) => p.x >= a.x0 && p.x <= a.x1 && p.z >= a.z0 && p.z <= a.z1)) {
    let bx = p.x
    let bz = p.z
    let best = Infinity
    for (const a of L.areas) {
      const cx = THREE.MathUtils.clamp(p.x, a.x0, a.x1)
      const cz = THREE.MathUtils.clamp(p.z, a.z0, a.z1)
      const d = (cx - p.x) ** 2 + (cz - p.z) ** 2
      if (d < best) {
        best = d
        bx = cx
        bz = cz
      }
    }
    p.x = bx
    p.z = bz
  }
}

// ---- Pathfinding: A* di grid 0.25 m, lalu dirapikan dengan cek garis pandang ----
const CELL = 0.25
const RADIUS = 0.34
interface Grid {
  x0: number
  z0: number
  w: number
  h: number
  blocked: Uint8Array
}
const grids: Partial<Record<Scene, Grid>> = {}

function blockedAt(scene: Scene, x: number, z: number) {
  const p = new THREE.Vector3(x, 0, z)
  resolve(p, scene, RADIUS)
  return Math.abs(p.x - x) > 1e-3 || Math.abs(p.z - z) > 1e-3
}

function gridOf(scene: Scene): Grid {
  const cached = grids[scene]
  if (cached) return cached
  const b = LAYOUT[scene].bounds
  const w = Math.ceil((b.x1 - b.x0) / CELL) + 1
  const h = Math.ceil((b.z1 - b.z0) / CELL) + 1
  const blocked = new Uint8Array(w * h)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) blocked[j * w + i] = blockedAt(scene, b.x0 + i * CELL, b.z0 + j * CELL) ? 1 : 0
  const g = { x0: b.x0, z0: b.z0, w, h, blocked }
  grids[scene] = g
  return g
}

function clear(scene: Scene, ax: number, az: number, bx: number, bz: number) {
  const d = Math.hypot(bx - ax, bz - az)
  const n = Math.ceil(d / (CELL * 0.5))
  for (let k = 1; k < n; k++) {
    const t = k / n
    if (blockedAt(scene, ax + (bx - ax) * t, az + (bz - az) * t)) return false
  }
  return true
}

// Grid dibangun sekali; dipanggil saat menganggur supaya ketukan pertama tidak tersendat.
export function warmNav(scene: Scene) {
  gridOf(scene)
}

export function findPath(scene: Scene, from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] {
  if (clear(scene, from.x, from.z, to.x, to.z)) return [to.clone()]
  const g = gridOf(scene)
  const idx = (x: number, z: number) => {
    const i = THREE.MathUtils.clamp(Math.round((x - g.x0) / CELL), 0, g.w - 1)
    const j = THREE.MathUtils.clamp(Math.round((z - g.z0) / CELL), 0, g.h - 1)
    return j * g.w + i
  }
  // titik tujuan yang terhalang: cari sel bebas terdekat
  const nearestFree = (k: number) => {
    if (!g.blocked[k]) return k
    const ci = k % g.w
    const cj = Math.floor(k / g.w)
    for (let r = 1; r < 12; r++)
      for (let dj = -r; dj <= r; dj++)
        for (let di = -r; di <= r; di++) {
          const i = ci + di
          const j = cj + dj
          if (i < 0 || j < 0 || i >= g.w || j >= g.h) continue
          if (!g.blocked[j * g.w + i]) return j * g.w + i
        }
    return k
  }
  const start = nearestFree(idx(from.x, from.z))
  const goal = nearestFree(idx(to.x, to.z))
  const N = g.w * g.h
  const cost = new Float32Array(N).fill(Infinity)
  const came = new Int32Array(N).fill(-1)
  const closed = new Uint8Array(N)
  const gi = goal % g.w
  const gj = Math.floor(goal / g.w)
  const hfn = (k: number) => {
    const dx = Math.abs((k % g.w) - gi)
    const dz = Math.abs(Math.floor(k / g.w) - gj)
    return Math.max(dx, dz) + 0.414 * Math.min(dx, dz)
  }
  // antrean prioritas sederhana (heap biner)
  const heap: [number, number][] = []
  const push = (k: number, f: number) => {
    heap.push([f, k])
    let i = heap.length - 1
    while (i > 0) {
      const p = (i - 1) >> 1
      if (heap[p][0] <= heap[i][0]) break
      ;[heap[p], heap[i]] = [heap[i], heap[p]]
      i = p
    }
  }
  const pop = () => {
    const top = heap[0]
    const last = heap.pop()!
    if (heap.length) {
      heap[0] = last
      let i = 0
      for (;;) {
        const l = i * 2 + 1
        const r = l + 1
        let m = i
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r
        if (m === i) break
        ;[heap[m], heap[i]] = [heap[i], heap[m]]
        i = m
      }
    }
    return top[1]
  }
  cost[start] = 0
  push(start, hfn(start))
  const DIRS = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414],
  ]
  let found = false
  while (heap.length) {
    const k = pop()
    if (closed[k]) continue
    if (k === goal) {
      found = true
      break
    }
    closed[k] = 1
    const ci = k % g.w
    const cj = Math.floor(k / g.w)
    for (const [di, dj, c] of DIRS) {
      const i = ci + di
      const j = cj + dj
      if (i < 0 || j < 0 || i >= g.w || j >= g.h) continue
      const n = j * g.w + i
      if (g.blocked[n] || closed[n]) continue
      // jangan memotong sudut penghalang
      if (di && dj && (g.blocked[cj * g.w + i] || g.blocked[j * g.w + ci])) continue
      const nc = cost[k] + c
      if (nc < cost[n]) {
        cost[n] = nc
        came[n] = k
        push(n, nc + hfn(n))
      }
    }
  }
  if (!found) return [to.clone()]
  const cells: THREE.Vector3[] = []
  for (let k = goal; k !== -1; k = came[k]) cells.push(new THREE.Vector3(g.x0 + (k % g.w) * CELL, 0, g.z0 + Math.floor(k / g.w) * CELL))
  cells.reverse()
  cells[cells.length - 1] = blockedAt(scene, to.x, to.z) ? cells[cells.length - 1] : to.clone()
  // rapikan: lompat ke titik terjauh yang masih terlihat lurus
  const out: THREE.Vector3[] = []
  let cur = from.clone()
  let i = 0
  while (i < cells.length) {
    let j = cells.length - 1
    while (j > i && !clear(scene, cur.x, cur.z, cells[j].x, cells[j].z)) j--
    out.push(cells[j])
    cur = cells[j]
    i = j + 1
  }
  return out
}
