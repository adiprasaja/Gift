import { Instance, Instances } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { BEND_ON } from './bend'
import { canvasTexture, grassCanvas, toon, toonMap, toonVC } from './toon'

// Pulau organik: atas rumput (dipecah jadi banyak segitiga supaya ikut melengkung),
// tebing berlapis tanah, pantai pasir, air dangkal, dan busa ombak.

export const WATER_Y = -1.15

export interface IslandSpec {
  cx: number
  cz: number
  a: number // setengah lebar (x)
  b: number // setengah panjang (z)
  n?: number // kotak-nya superelips (2 = elips, makin besar makin kotak)
  wob?: number // gelombang tepi (keluar saja)
  seed?: number
  top?: number // tinggi permukaan
}

export function rng(seed: number) {
  let s = Math.max(1, Math.floor(seed)) % 2147483647
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

export function islandRadius(sp: IslandSpec, th: number) {
  const n = sp.n ?? 8
  const c = Math.abs(Math.cos(th)) / sp.a
  const s = Math.abs(Math.sin(th)) / sp.b
  const r = Math.pow(Math.pow(c, n) + Math.pow(s, n), -1 / n)
  const seed = sp.seed ?? 1
  const w = sp.wob ?? 0.35
  return r + w * (0.5 + 0.3 * Math.sin(th * 3 + seed) + 0.2 * Math.sin(th * 7 + seed * 2.3))
}

interface Ring {
  pts: { x: number; z: number; ux: number; uz: number }[]
}
function ringOf(sp: IslandSpec, M: number): Ring {
  const pts = []
  for (let i = 0; i < M; i++) {
    const th = (i / M) * Math.PI * 2
    const r = islandRadius(sp, th)
    const ux = Math.cos(th)
    const uz = Math.sin(th)
    pts.push({ x: sp.cx + ux * r, z: sp.cz + uz * r, ux, uz })
  }
  return { pts }
}

// Permukaan atas: cincin konsentris dari pusat ke tepi.
function topGeometry(sp: IslandSpec, ring: Ring, uvScale: number) {
  const M = ring.pts.length
  const maxR = Math.max(sp.a, sp.b)
  const N = Math.max(3, Math.ceil(maxR / (BEND_ON ? 0.7 : 4))) // datar tanpa lengkungan: cincin rapat tidak menambah bentuk
  const y = sp.top ?? 0
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  pos.push(sp.cx, y, sp.cz)
  uv.push(sp.cx / uvScale, sp.cz / uvScale)
  for (let j = 1; j <= N; j++) {
    const s = j / N
    for (let i = 0; i < M; i++) {
      const p = ring.pts[i]
      const x = sp.cx + (p.x - sp.cx) * s
      const z = sp.cz + (p.z - sp.cz) * s
      pos.push(x, y, z)
      uv.push(x / uvScale, -z / uvScale)
    }
  }
  const at = (j: number, i: number) => (j === 0 ? 0 : 1 + (j - 1) * M + (i % M))
  for (let i = 0; i < M; i++) idx.push(0, at(1, i + 1), at(1, i))
  for (let j = 1; j < N; j++)
    for (let i = 0; i < M; i++) {
      const a = at(j, i)
      const b = at(j, i + 1)
      const c = at(j + 1, i)
      const d = at(j + 1, i + 1)
      idx.push(a, b, d, a, d, c)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// Pita di sekeliling tepi pulau mengikuti profil [jarak keluar, tinggi, warna, alfa].
export type Row = [number, number, string, number?]
function bandGeometry(ring: Ring, rows: Row[], y0 = 0) {
  const M = ring.pts.length
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const c = new THREE.Color()
  const alpha = rows.some((r) => r[3] !== undefined)
  for (const [off, y, hex, a] of rows) {
    c.set(hex)
    for (const p of ring.pts) {
      pos.push(p.x + p.ux * off, y0 + y, p.z + p.uz * off)
      col.push(c.r, c.g, c.b)
      if (alpha) col.push(a ?? 1)
    }
  }
  for (let r = 0; r < rows.length - 1; r++)
    for (let i = 0; i < M; i++) {
      const a = r * M + i
      const b = r * M + ((i + 1) % M)
      const d = (r + 1) * M + ((i + 1) % M)
      const e = (r + 1) * M + i
      idx.push(a, b, d, a, d, e)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, alpha ? 4 : 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// profil tebing + pantai untuk pulau setinggi 0 di atas permukaan air
export const CLIFF: Row[] = [
  // cel: bibir rumput hijau segar, tebing tanah hangat, pasir krem bersih
  [0, 0, '#82c44f'],
  [0.12, -0.14, '#6fb24a'],
  [0.12, -0.14, '#d39a5e'],
  [0.2, -0.42, '#c48852'],
  [0.2, -0.42, '#ad7444'],
  [0.3, -0.93, '#94603a'],
  [0.3, -0.93, '#f7e2b2'],
  [1.2, -1.03, '#f3dcaa'],
  [1.9, -1.5, '#d9bc86'],
]
const SHALLOW: Row[] = [
  [1.5, 0, '#e4f7ff', 0.6],
  [2.2, 0, '#9ddcf7', 0.55],
  [5.5, 0, '#6cc4f2', 0],
]
const FOAM: Row[] = [
  [1.25, 0, '#ffffff', 0.85],
  [1.7, 0, '#ffffff', 0.35],
  [2.1, 0, '#ffffff', 0],
]

// Buih pantai beranimasi: garis putih di bibir pantai yang pecah-pecah oleh noise, plus dua
// riak yang bergulir keluar dari pantai lalu memudar (ombak datang & surut). Satu material
// shader untuk semua pulau; aBand.x = 0 di pantai → 1 di tepi luar, aBand.y = jarak keliling.
function foamGeometry(ring: Ring, off0: number, y0: number) {
  const M = ring.pts.length
  const ROWS = 7
  const pos: number[] = []
  const band: number[] = []
  const idx: number[] = []
  let per = 0
  const along: number[] = [0]
  for (let i = 1; i <= M; i++) {
    const a = ring.pts[i - 1]
    const b = ring.pts[i % M]
    per += Math.hypot(b.x - a.x, b.z - a.z)
    along.push(per)
  }
  for (let r = 0; r < ROWS; r++) {
    const f = r / (ROWS - 1)
    const off = off0 + f * 2.0
    for (let i = 0; i <= M; i++) {
      const p = ring.pts[i % M]
      pos.push(p.x + p.ux * off, y0, p.z + p.uz * off)
      band.push(f, along[i])
    }
  }
  const W = M + 1
  for (let r = 0; r < ROWS - 1; r++)
    for (let i = 0; i < M; i++) {
      const a = r * W + i
      idx.push(a, a + 1, a + W + 1, a, a + W + 1, a + W)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aBand', new THREE.Float32BufferAttribute(band, 2))
  g.setIndex(idx)
  return g
}
export const foamUniforms = { uTime: { value: 0 } }
let foamShader: THREE.ShaderMaterial | null = null
function foamMaterial() {
  if (foamShader) return foamShader
  foamShader = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]),
    vertexShader: /* glsl */ `
attribute vec2 aBand;
varying vec2 vBand;
#include <fog_pars_vertex>
void main() {
  vBand = aBand;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: /* glsl */ `
uniform float uTime;
varying vec2 vBand;
#include <fog_pars_fragment>
float h1(float n) { return fract(sin(n) * 43758.5453); }
float n1(float x) { float i = floor(x); float f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
void main() {
  float v = vBand.x;
  float s = vBand.y;
  // garis bibir pantai: bergerak maju-mundur sedikit, dipecah noise
  // Fase 2 (A6): v = 0.14 tepat di garis air, jadi bibir lama hanya ~0.1 m di atas air (sub-piksel dari
  // kamera iPad). Bibir dilebarkan ke ~0.5 m + pita basah tipis supaya garis pantai terbaca dari jauh.
  float swash = 0.4 + 0.05 * sin(uTime * 1.3 + s * 0.35);
  float lip = (1.0 - smoothstep(swash - 0.04, swash + 0.02, v)) * (0.7 + 0.3 * n1(s * 1.7 + uTime * 0.6));
  lip = max(lip, (1.0 - smoothstep(0.4, 0.62, v)) * 0.4);
  // dua riak yang menjauh dari pantai dan memudar
  float a = 0.0;
  for (int k = 0; k < 2; k++) {
    float ph = fract(uTime * 0.16 + float(k) * 0.5 + n1(s * 0.08 + float(k) * 7.0) * 0.25);
    float w = 0.05 + ph * 0.07;
    float line = smoothstep(w, w * 0.3, abs(v - (0.12 + ph * 0.75)));
    float broken = smoothstep(0.25, 0.65, n1(s * 1.6 - uTime * 0.4 + float(k) * 13.0));
    a += line * (1.0 - ph) * broken * 0.85;
  }
  a = max(a, lip);
  a = min(1.0, a) * smoothstep(1.0, 0.8, v) * 0.92;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vec3(1.0), a);
  #include <fog_fragment>
}`,
  })
  foamShader.uniforms.uTime = foamUniforms.uTime
  return foamShader
}

const grassMat = (() => {
  let m: THREE.MeshToonMaterial | null = null
  return () => {
    if (!m) {
      const t = canvasTexture(grassCanvas())
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      m = toonMap(t)
    }
    return m
  }
})()

const alphaVC = (() => {
  let m: THREE.MeshBasicMaterial | null = null
  return () => (m ??= new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }))
})()

export function Island({
  spec,
  rows = CLIFF,
  grass = true,
  topColor,
  rocks = 18,
  M = 160,
}: {
  spec: IslandSpec
  rows?: Row[]
  grass?: boolean
  topColor?: string
  rocks?: number
  M?: number
}) {
  const ring = useMemo(() => ringOf(spec, M), [spec, M])
  const top = useMemo(() => topGeometry(spec, ring, 4.5), [spec, ring])
  const band = useMemo(() => bandGeometry(ring, rows, spec.top ?? 0), [ring, rows, spec.top])
  const shallow = useMemo(() => bandGeometry(ring, SHALLOW.map(([o, , c, a]) => [o + (rows[rows.length - 1][0] - 1.9), 0, c, a] as Row), WATER_Y + 0.02), [ring, rows])
  // garis air: titik di profil tepi tempat permukaan pasir/tebing menembus permukaan laut
  const foam = useMemo(() => {
    const y0 = spec.top ?? 0
    let wl = FOAM[0][0] + (rows[rows.length - 1][0] - 1.9) + 0.13
    for (let i = 1; i < rows.length; i++) {
      const [o0, a] = rows[i - 1]
      const [o1, b] = rows[i]
      if (y0 + a > WATER_Y && y0 + b <= WATER_Y) {
        wl = o0 + ((o1 - o0) * (y0 + a - WATER_Y)) / (a - b)
        break
      }
    }
    // v = 0.14 tepat di garis air (bibir buih), sisanya ke laut
    return foamGeometry(ring, wl - 0.28, WATER_Y + 0.03)
  }, [ring, rows, spec.top])
  const foamMat = foamMaterial()
  useFrame(({ clock }) => {
    foamUniforms.uTime.value = clock.elapsedTime
  })
  const stones = useMemo(() => {
    const r = rng((spec.seed ?? 1) * 977 + 3)
    const out: { p: [number, number, number]; s: number; rot: number }[] = []
    for (let k = 0; k < rocks; k++) {
      const p = ring.pts[Math.floor(r() * ring.pts.length)]
      const off = 0.45 + r() * 0.7
      out.push({ p: [p.x + p.ux * off, (spec.top ?? 0) - 0.98, p.z + p.uz * off], s: 0.18 + r() * 0.32, rot: r() * 6 })
    }
    return out
  }, [ring, rocks, spec])
  return (
    <group>
      <mesh geometry={top} material={grass ? grassMat() : toon(topColor ?? '#95c262')} receiveShadow />
      <mesh geometry={band} material={toonVC()} receiveShadow />
      <mesh geometry={shallow} material={alphaVC()} renderOrder={-1} />
      <mesh geometry={foam} material={foamMat} />
      {stones.length > 0 && (
        <Instances material={toon('#b8b2a6')} limit={stones.length}>
          <dodecahedronGeometry args={[1, 0]} />
          {stones.map((s, i) => (
            <Instance key={i} position={s.p} rotation={[s.rot, s.rot * 2, 0]} scale={[s.s * 1.3, s.s * 0.8, s.s]} />
          ))}
        </Instances>
      )}
    </group>
  )
}

// Bukit kecil (kubah) berwarna per-vertex untuk pulau-pulau jauh.
export function hillGeometry(r: number, h: number, seed = 1, seg = 28) {
  const g = new THREE.SphereGeometry(r, seg, 10, 0, Math.PI * 2, 0, Math.PI / 2)
  g.scale(1, h / r, 1)
  const pos = g.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const x0 = pos.getX(i)
    const z0 = pos.getZ(i)
    // tonjolan halus dari posisi (bukan acak) supaya sambungan bola tetap rapat
    const k = 1 + (y > 0.01 && y < h * 0.95 ? Math.sin(x0 * 1.7 + seed) * Math.cos(z0 * 1.3 + seed) * 0.06 : 0)
    pos.setXYZ(i, pos.getX(i) * k, y, pos.getZ(i) * k)
  }
  g.computeVertexNormals()
  return g
}
