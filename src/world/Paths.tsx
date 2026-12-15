import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { LITE } from './quality'
import { rng } from './Terrain'
import { toonClean } from './toon'
import { useCull } from './cull'

// Tepi jalan bergaya konsep #3: jumbai rumput pendek bergerigi yang menjorok ke jalan (menggantikan
// bingkai krem lurus) + batu abu hangat membulat: besar-kecil di tepi, kerikil kecil tersebar di jalan.
// Tiga InstancedMesh = 3 draw call untuk semua jalan di satu pulau.

type Path = [number, number, number, number]
type OnPath = (x: number, z: number, pad?: number) => boolean

// satu jumbai: kipas helai daun pendek yang rebah ke arah +z lokal
function fringeGeometry() {
  const pos: number[] = []
  const nor: number[] = []
  const col: number[] = []
  const base = new THREE.Color('#8bbb56') // sama dengan tanah: jumbai menyatu dengan padang, hanya ujungnya menjorok
  const tip = new THREE.Color('#a0cf66')
  const r = rng(91)
  const N = LITE ? 4 : 6
  for (let i = 0; i < N; i++) {
    const k = (i / (N - 1)) * 2 - 1
    const a = k * 0.75 + (r() - 0.5) * 0.2
    const len = 0.13 + r() * 0.09
    const w = 0.032 + r() * 0.012
    const x0 = k * 0.15
    const dx = Math.sin(a)
    const dz = Math.cos(a)
    const y0 = 0.02
    const y1 = 0.05 + r() * 0.035
    // daun: pangkal → perut lebar → ujung runcing (3 segitiga)
    const L = [x0 - w * 0.7, y0, -0.05]
    const R = [x0 + w * 0.7, y0, -0.05]
    const ml = [x0 + dx * len * 0.45 - dz * w, y1, dz * len * 0.45 + dx * w]
    const mr = [x0 + dx * len * 0.45 + dz * w, y1, dz * len * 0.45 - dx * w]
    const T = [x0 + dx * len, 0.022, dz * len]
    pos.push(...L, ...ml, ...R, ...R, ...ml, ...mr, ...ml, ...T, ...mr)
    for (let v = 0; v < 9; v++) {
      nor.push(0, 1, 0)
      const c = v < 3 || v === 3 ? base : tip
      col.push(c.r, c.g, c.b)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  return g
}

// batu membulat bersisi lembut: ikosahedron yang digepengkan & dipahat sedikit
function stoneGeometry(detail: number) {
  const g = new THREE.IcosahedronGeometry(1, detail)
  const p = g.getAttribute('position') as THREE.BufferAttribute
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const k = 1 + 0.09 * Math.sin(v.x * 2.6 + v.z * 1.9) + 0.05 * Math.cos(v.z * 3.7 - v.y * 2.9)
    p.setXYZ(i, v.x * k, Math.min(v.y * k, 0.82), v.z * k) // puncak sedikit rata
  }
  // normal bulat (geometri tak berindeks: computeVertexNormals akan menghasilkan sisi-sisi datar)
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(p.array.length), 3))
  const nrm = g.getAttribute('normal') as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize()
    nrm.setXYZ(i, v.x, v.y, v.z)
  }
  return g
}

const STONE_LOD = 10 // m
const STONES = ['#c3b7ac', '#b1a69f', '#d2c6b9', '#a49a96']
const BLOOMS = ['#fffaf0', '#ffe27a', '#ffc4d6', '#fffaf0', '#f7b2c8']

// garis tepi batu: hull terbalik ber-instance (1 draw call per jenis batu). Tebalnya dalam satuan batu,
// jadi kerikil kecil otomatis bergaris lebih tipis.
let stoneInk: THREE.MeshBasicMaterial | null = null
function stoneOutline() {
  if (stoneInk) return stoneInk
  stoneInk = new THREE.MeshBasicMaterial({ color: '#5a463f', side: THREE.BackSide })
  stoneInk.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position * 1.11;')
  }
  stoneInk.customProgramCacheKey = () => 'stoneInk'
  return stoneInk
}

export function PathEdges({ paths, onPath, seed = 17 }: { paths: Path[]; onPath: OnPath; seed?: number }) {
  const fringe = useRef<THREE.InstancedMesh>(null)
  const stone = useRef<THREE.InstancedMesh>(null)
  const pebble = useRef<THREE.InstancedMesh>(null)
  const stoneFar = useRef<THREE.InstancedMesh>(null)
  const stoneInkRef = useRef<THREE.InstancedMesh>(null)
  const pebbleInkRef = useRef<THREE.InstancedMesh>(null)
  const { tufts, stones, pebbles } = useMemo(() => {
    const r = rng(seed)
    const tufts: [number, number, number, number][] = [] // x, z, putaran, skala
    const stones: [number, number, number, number, number?][] = [] // x, z, ukuran, acak, 1 = bunga kecil
    const pebbles: typeof stones = [] // kerikil: geometri 20 segitiga saja
    for (const [x, z, w, l] of paths) {
      const along = l > w
      const len = along ? l : w
      const half = (along ? w : l) / 2
      const put = (d: number, off: number) => [along ? x + off : x + d, along ? z + d : z + off] as const
      for (const sd of [-1, 1]) {
        const yaw = along ? (sd > 0 ? -Math.PI / 2 : Math.PI / 2) : sd > 0 ? Math.PI : 0
        for (let d = -len / 2; d < len / 2; d += LITE ? 0.34 : 0.21) {
          const [px, pz] = put(d + (r() - 0.5) * 0.08, sd * (half + 0.03 + r() * 0.06))
          if (onPath(px, pz, -0.03)) continue // persimpangan: tanpa rumput di tengah jalan
          tufts.push([px, pz, yaw + (r() - 0.5) * 0.5, 0.85 + r() * 0.5])
        }
        // Fase 2 (A4): bunga kecil di tepi jalan, masuk batch kerikil yang sudah ada (20 segitiga, tanpa draw call baru)
        for (let d = -len / 2 + r() * 1.2; d < len / 2; d += 1.1 + r() * 1.6) {
          const [px, pz] = put(d, sd * (half + 0.1 + r() * 0.12))
          if (onPath(px, pz, -0.05)) continue
          const n = 1 + Math.floor(r() * 3)
          for (let i = 0; i < n; i++) pebbles.push([px + (r() - 0.5) * 0.22, pz + (r() - 0.5) * 0.22, 0.032 + r() * 0.014, r(), 1])
        }
        // batu tepi: bergerombol 1–3, berselang-seling
        for (let d = -len / 2 + r(); d < len / 2; d += 0.75 + r() * 1.0) {
          const n = 1 + Math.floor(r() * 2.6)
          for (let i = 0; i < n; i++) {
            const size = i === 0 ? 0.07 + r() * 0.055 : 0.035 + r() * 0.03
            const [px, pz] = put(d + i * 0.17 + (r() - 0.5) * 0.06, sd * (half - 0.03 + (r() - 0.5) * 0.24))
            if (onPath(px, pz, -0.16)) continue
            stones.push([px, pz, size, r()])
          }
        }
      }
      // ujung jalan yang tidak bersambung: jumbai menutup sudut siku-sikunya
      for (const e of [-1, 1])
        for (let o = -half; o <= half; o += 0.18) {
          const [px, pz] = put(e * (len / 2 + 0.02), o)
          const [qx, qz] = put(e * (len / 2 + 0.3), o)
          if (onPath(qx, qz, 0)) continue
          const yaw = along ? (e > 0 ? Math.PI : 0) : e > 0 ? -Math.PI / 2 : Math.PI / 2
          tufts.push([px, pz, yaw + (r() - 0.5) * 0.5, 0.85 + r() * 0.5])
        }
      // kerikil kecil di badan jalan
      // (berjarak minimum: tersebar rapi, tidak menumpuk; lebih rapat ke tepi, tengah jalan lega)
      for (let i = 0; i < len * half * (LITE ? 3 : 11); i++) {
        const u = r() * 2 - 1
        const [px, pz] = put((r() - 0.5) * len, Math.sign(u) * Math.pow(Math.abs(u), 0.6) * (half - 0.1))
        const size = 0.02 + Math.pow(r(), 2) * 0.042
        if (pebbles.some(([qx, qz, qs]) => Math.abs(qx - px) < 0.5 && Math.hypot(qx - px, qz - pz) < 0.14 + (qs + size) * 1.6)) continue
        pebbles.push([px, pz, size, r()])
      }
    }
    return { tufts, stones, pebbles }
  }, [paths, onPath, seed])
  const fg = useMemo(fringeGeometry, [])
  const sg = useMemo(() => stoneGeometry(LITE ? 0 : 1), [])
  const pg = useMemo(() => stoneGeometry(0), []) // 20 segitiga: normal bulat menyamarkan siluetnya di ukuran ini
  const fm = useMemo(() => {
    const m = toonClean('#ffffff').clone()
    m.vertexColors = true
    m.side = THREE.DoubleSide
    m.userData.noInk = true // pass garis melewati jumbai (tipis → bintik)
    return m
  }, [])
  const sm = useMemo(() => {
    const m = toonClean('#ffffff').clone()
    m.userData.noInk = true // garisnya dari hull sendiri, jangan dobel
    return m
  }, [])
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const c = new THREE.Color()
    const F = fringe.current
    if (F) {
      tufts.forEach(([x, z, a, s], i) => F.setMatrixAt(i, m.compose(new THREE.Vector3(x, 0, z), q.setFromEuler(e.set(0, a, 0)), new THREE.Vector3(s, s, s))))
      F.instanceMatrix.needsUpdate = true
      F.computeBoundingSphere()
    }
    for (const [S, list] of [[stone.current, stones], [stoneFar.current, stones], [pebble.current, pebbles], [stoneInkRef.current, stones], [pebbleInkRef.current, pebbles]] as const) {
      if (!S) continue
      list.forEach(([x, z, s, h, bloom], i) => {
        if (bloom) {
          // kuntum bulat pipih di atas jumbai rumput: putih / kuning / merah muda
          S.setMatrixAt(i, m.compose(new THREE.Vector3(x, 0.085 + h * 0.03, z), q.setFromEuler(e.set(0, h * 40, 0)), new THREE.Vector3(s, s * 0.6, s)))
          S.setColorAt(i, c.set(BLOOMS[Math.floor(h * 89) % BLOOMS.length]))
          return
        }
        S.setMatrixAt(i, m.compose(new THREE.Vector3(x, 0.018 + s * 0.36, z), q.setFromEuler(e.set(0, h * 40, 0)), new THREE.Vector3(s * (1.05 + h * 0.3), s * 0.82, s)))
        S.setColorAt(i, c.set(STONES[Math.floor(h * 97) % STONES.length]))
      })
      S.instanceMatrix.needsUpdate = true
      if (S.instanceColor) S.instanceColor.needsUpdate = true
      S.computeBoundingSphere()
    }
  }, [tufts, stones, pebbles])
  // Fase 0 harian (diet perf): jarak gambar detail kecil dipersingkat. Batu tepi 7-12 cm di 22 m ≈ 8 px dan sudah
  // dalam kabut tipis; jumbai rumput tepi menyatu dengan padang di 26 m; garis tepi batu (hull) < 1 px setelah 14 m.
  useCull([fringe], tufts, { pad: 0.5, far: 26 })
  // Grafik-ringan LOD jarak: batu tepi 7-12 cm lewat 10 m (±10 px) memakai ikosahedron detail-0 (20 vs 80 segitiga);
  // normal bulat yang sama menyamarkan faset, warnanya sama. Tiap batu digambar tepat oleh salah satu mesh.
  useCull([stone], tufts, { pad: 0.5, far: LITE ? 22 : STONE_LOD })
  useCull([stoneFar], tufts, { pad: 0.5, far: 22, near: STONE_LOD })
  useCull([stoneInkRef], tufts, { pad: 0.5, far: LITE ? 14 : STONE_LOD }) // hull detail-1 hanya untuk batu detail-1 (lewat 10 m garis ±1 px)
  useCull([pebble], tufts, { pad: 0.5, far: 12 }) // kerikil ≤6 cm: lebih jauh dari ini < 2 px
  useCull([pebbleInkRef], tufts, { pad: 0.5, far: 9 })
  return (
    <>
      <instancedMesh ref={fringe} args={[fg, fm, tufts.length]} receiveShadow />
      <instancedMesh ref={stone} args={[sg, sm, stones.length]} receiveShadow />
      {!LITE && <instancedMesh ref={stoneFar} args={[pg, sm, stones.length]} receiveShadow />}
      <instancedMesh ref={pebble} args={[pg, sm, pebbles.length]} receiveShadow />
      {!LITE && <instancedMesh ref={stoneInkRef} args={[sg, stoneOutline(), stones.length]} />}
      {!LITE && <instancedMesh ref={pebbleInkRef} args={[pg, stoneOutline(), pebbles.length]} />}
    </>
  )
}
