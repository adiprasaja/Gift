import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { BEDS, inCemaraPath, keepClear, LAYOUT, nav, onPath } from './nav'
import { islandRadius, rng, type IslandSpec } from './Terrain'
import { daytime, mix3 } from './daytime'
import { grassQuality } from './grassQuality'
import { useCull } from './cull'
import { LITE, TOUCH } from './quality'
import { shadowSize } from './tier'
import { INK_NONE } from './toon'

// Padang rumput ala film animasi: ribuan helai yang bergoyang tertiup angin,
// dengan gelombang embusan yang menyapu padang dan helai yang tersibak saat dilewati.
// Dibagi per petak supaya petak di luar layar tidak digambar. Helai jauh mengecil lalu hilang.

const U = {
  uTime: { value: 0 },
  uPlayer: { value: new THREE.Vector3() },
  uCam: { value: new THREE.Vector3() },
  // konsep #3: rumpun sedikit LEBIH TUA dari tanahnya (bukan kuning neon): pangkal hijau tua → ujung segar
  uBase: { value: new THREE.Color('#3f8a4a') },
  uTip: { value: new THREE.Color('#8cc65c') },
  uLight: { value: new THREE.Color('#ffffff') },
  uFar: { value: 34 },
  uInkMask: INK_NONE,
  uShadowSize: { value: new THREE.Vector2().setScalar(shadowSize(false)) },
}

const VS = /* glsl */ `
attribute float aH;
uniform float uTime;
uniform vec3 uPlayer;
uniform vec3 uCam;
uniform float uFar;
varying float vH;
varying float vGust;
varying vec3 vW;
varying float vLit;
#include <common>
#include <packing>
#include <fog_pars_vertex>
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
  uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
  uniform vec2 uShadowSize;
#endif
void main() {
  mat4 m = modelMatrix * instanceMatrix;
  vec3 base = (m * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec4 w = m * vec4(position, 1.0);
  float d = distance(base.xz, uCam.xz);
  // jauh: memudar; sangat dekat kamera: helai menyusut supaya tidak menutupi layar
  float fade = (1.0 - smoothstep(uFar - 10.0, uFar, d)) * smoothstep(0.6, 2.4, distance(base, uCam));
  w.xyz = base + (w.xyz - base) * fade;
  float ph = dot(base.xz, vec2(0.37, 0.23));
  float gust = smoothstep(0.2, 1.0, sin(uTime * 0.55 - base.x * 0.12 - base.z * 0.07));
  float sway = sin(uTime * 1.9 + ph) * 0.5 + sin(uTime * 1.1 + ph * 1.7) * 0.5;
  float bend = aH * aH * (0.05 + 0.05 * sway + 0.16 * gust);
  w.x += bend;
  w.z += bend * 0.45;
  // tersibak saat pemain lewat
  vec2 pd = w.xz - uPlayer.xz;
  float pl = length(pd);
  float push = (1.0 - smoothstep(0.0, 0.75, pl)) * aH * 0.28;
  w.xz += (pd / max(pl, 1e-3)) * push;
  w.y -= push * 0.45;
  vH = aH;
  vGust = gust;
  vW = w.xyz;
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
  // bayangan dibaca sekali per verteks di pangkal rumpun (bukan 17 sampel per piksel): semua helai satu
  // rumpun memakai titik yang sama, jadi hasilnya sama dan helai di tempat teduh ikut teduh
  vLit = 1.0;
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    vec4 sc = directionalShadowMatrix[ 0 ] * vec4(base + vec3(0.0, 0.12, 0.0), 1.0);
    if (all(greaterThan(sc.xyz, vec3(0.0))) && all(lessThan(sc.xyz, vec3(1.0)))) {
      // 2x2 berbobot: teduh bergeser halus saat bayangan lewat, tidak meloncat
      vec2 st = sc.xy * uShadowSize - 0.5;
      vec2 f = fract(st);
      vec2 o = (floor(st) + 0.5) / uShadowSize;
      vec2 e = 1.0 / uShadowSize;
      float z = sc.z - 0.0005;
      vec4 s4 = step(vec4(z), vec4(
        unpackRGBAToDepth(texture2D(directionalShadowMap[ 0 ], o)), unpackRGBAToDepth(texture2D(directionalShadowMap[ 0 ], o + vec2(e.x, 0.0))),
        unpackRGBAToDepth(texture2D(directionalShadowMap[ 0 ], o + vec2(0.0, e.y))), unpackRGBAToDepth(texture2D(directionalShadowMap[ 0 ], o + e))));
      vLit = mix(mix(s4.x, s4.y, f.x), mix(s4.z, s4.w, f.x), f.y);
    }
  #endif
}`
const FS = /* glsl */ `
uniform vec3 uBase;
uniform vec3 uTip;
uniform vec3 uLight;
uniform float uInkMask;
varying float vH;
varying float vGust;
varying vec3 vW;
varying float vLit;
#include <common>
#include <fog_pars_fragment>
float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  // cel: gradasi helai jadi dua pita tegas (pangkal gelap / ujung terang), bukan gradasi berlumpur
  float hb = smoothstep(0.3, 0.36, vH) * 0.5 + smoothstep(0.66, 0.72, vH) * 0.5;
  vec3 col = mix(uBase, uTip, hb);
  // petak warna besar bertepi jelas (padang tidak seragam) + kilau saat embusan angin lewat
  float n = gNoise(vW.xz * 0.12);
  col *= 0.94 + smoothstep(0.45, 0.55, n) * 0.1;
  col = mix(col, col * vec3(1.1, 1.08, 0.88), smoothstep(0.62, 0.68, gNoise(vW.xz * 0.05 + 7.0)) * 0.5);
  col += vec3(0.05, 0.06, 0.02) * vGust * vH * vH;
  col *= mix(vec3(0.51, 0.59, 0.72), vec3(1.0), vLit);
  col *= uLight;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
  gl_FragColor.a = uInkMask;
}`

let material: THREE.ShaderMaterial | null = null
function grassMaterial() {
  if (material) return material
  material = new THREE.ShaderMaterial({
    vertexShader: VS,
    fragmentShader: FS,
    side: THREE.DoubleSide,
    fog: true,
    lights: true, // hanya untuk membaca shadow map matahari
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...U },
  })
  // uniform bersama tetap objek yang sama (diperbarui tiap frame)
  Object.assign(material.uniforms, U)
  return material
}

// satu rumpun: helai ramping tegak yang mengipas dari satu pangkal (rapi, bukan acak menyebar)
let clump: THREE.BufferGeometry | null = null
function clumpGeometry() {
  if (clump) return clump
  const r = rng(77)
  const pos: number[] = []
  const hs: number[] = []
  const idx: number[] = []
  const N = LITE ? 6 : 8
  for (let b = 0; b < N; b++) {
    const a = (b / N) * Math.PI * 2 + (r() - 0.5) * 0.5
    const rr = b % 2 ? 0.03 : 0.075
    const ox = Math.cos(a) * rr
    const oz = Math.sin(a) * rr
    // muka helai kira-kira tegak lurus arah condong, supaya kipasnya terbaca dari depan
    const face = a + Math.PI / 2 + (r() - 0.5) * 0.8
    const fx = Math.cos(face)
    const fz = Math.sin(face)
    const h = (b % 2 ? 0.44 : 0.27) + r() * 0.12
    const w = 0.036 + r() * 0.014
    const lean = (b % 2 ? 0.05 : 0.13) + r() * 0.05
    const la = a
    const v0 = pos.length / 3
    // 2 ruas (3 segitiga per helai): helai konsep lurus ramping, ruas ketiga tidak terlihat bedanya
    const seg = [0, 0.55, 1]
    for (let k = 0; k < seg.length; k++) {
      const t = seg[k]
      const ww = w * (1 - t)
      const bx = ox + Math.cos(la) * lean * t * t
      const bz = oz + Math.sin(la) * lean * t * t
      if (k < seg.length - 1) {
        pos.push(bx - fx * ww, h * t, bz - fz * ww, bx + fx * ww, h * t, bz + fz * ww)
        hs.push(t, t)
      } else {
        pos.push(bx, h, bz)
        hs.push(1)
      }
    }
    idx.push(v0, v0 + 1, v0 + 2, v0 + 1, v0 + 3, v0 + 2, v0 + 2, v0 + 3, v0 + 4)
  }
  clump = new THREE.BufferGeometry()
  clump.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  clump.setAttribute('aH', new THREE.Float32BufferAttribute(hs, 1))
  clump.setIndex(idx)
  return clump
}

export type GrassArea = { spec?: IslandSpec; box?: { x0: number; x1: number; z0: number; z1: number }; count: number; seed: number; edge?: number }

function blocked(x: number, z: number) {
  const L = LAYOUT.village
  if (onPath(x, z, 0.1) || inCemaraPath(x, z, 0.1) || keepClear(x, z, -0.3)) return true
  if (BEDS.some(([bx, bz, w, l]) => Math.abs(x - bx) < w / 2 + 0.1 && Math.abs(z - bz) < l / 2 + 0.1)) return true
  if (L.boxes.some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1)) return true
  return L.circles.some((c) => c.r > 0.3 && Math.hypot(x - c.x, z - c.z) < c.r * 0.9)
}

// Fase 0 harian: 8 → 12 m. Culling per-instance (cull.ts) tetap membuang rumpun di luar layar di dalam tiap petak,
// jadi segitiga hampir sama, tapi petak yang tampil (= draw call rumput) berkurang ±40%.
const CHUNK = 12
const ONE = true // grafik-ringan: satu mesh per padang (lihat Meadow)
export function Meadow({ areas }: { areas: GrassArea[] }) {
  const chunks = useMemo(() => {
    const cells = new Map<string, THREE.Matrix4[]>()
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    for (const A of areas) {
      const r = rng(A.seed)
      let made = 0
      let tries = 0
      const count = Math.round(A.count * (LITE ? 0.35 : TOUCH ? 0.7 : 1))
      while (made < count && tries < count * 8) {
        tries++
        let x: number
        let z: number
        if (A.spec) {
          const th = r() * Math.PI * 2
          const R = (islandRadius(A.spec, th) - (A.edge ?? 1.1)) * Math.sqrt(r())
          x = A.spec.cx + Math.cos(th) * R
          z = A.spec.cz + Math.sin(th) * R
        } else {
          const b = A.box!
          x = b.x0 + r() * (b.x1 - b.x0)
          z = b.z0 + r() * (b.z1 - b.z0)
        }
        if (blocked(x, z)) continue
        made++
        // padang lebih tinggi di tempat yang jauh dari jalan
        const s = 0.55 + r() * 0.4 + (onPath(x, z, 1.6) ? 0 : 0.22)
        e.set(0, r() * Math.PI * 2, 0)
        q.setFromEuler(e)
        m.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s * (0.85 + r() * 0.4), s))
        // Grafik-ringan: satu InstancedMesh per padang (dulu petak 12 m = 9 call di desa tengah). Culling
        // per-instance (useCull) sudah membuang rumpun di luar layar/lewat uFar, jadi segitiganya sama persis.
        const key = ONE ? 'all' : `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`
        let list = cells.get(key)
        if (!list) cells.set(key, (list = []))
        list.push(m.clone())
      }
    }
    return [...cells.entries()].map(([key, list]) => {
      const mesh = new THREE.InstancedMesh(clumpGeometry(), grassMaterial(), list.length)
      mesh.receiveShadow = true
      list.forEach((mm, i) => mesh.setMatrixAt(i, mm))
      mesh.computeBoundingSphere()
      mesh.name = 'grass-' + key
      const [cx, cz] = ONE ? [0, 0] : key.split(',').map((v) => (+v + 0.5) * CHUNK)
      return { mesh, cx, cz }
    })
  }, [areas])
  // Fase 4 (perf malam): di dalam petak yang tampil, rumpun di luar layar atau lewat uFar (shader sudah
  // menyusutkannya jadi nol) juga tidak dikirim — culling per-instance yang sama dengan pohon (cull.ts).
  // Rumput tidak membuat bayangan, jadi bantalan cukup 1 m (goyangan angin/dorongan pemain).
  const refs = useMemo(() => chunks.map((c) => ({ current: c.mesh })), [chunks])
  useCull(refs, chunks, { pad: 1, far: grassQuality.far + 0.5, fase4: true })
  // petak yang seluruhnya di luar jarak pudar tidak dikirim ke GPU. Jaraknya persis uFar milik shader (helai di
  // sana sudah menyusut habis), jadi tidak ada petak yang muncul mendadak.
  useFrame(({ camera }) => {
    const { x, z } = camera.position
    for (const c of chunks) {
      if (ONE) {
        c.mesh.visible = c.mesh.count > 0
        continue
      }
      const dx = Math.max(0, Math.abs(x - c.cx) - CHUNK / 2)
      const dz = Math.max(0, Math.abs(z - c.cz) - CHUNK / 2)
      c.mesh.visible = dx * dx + dz * dz < grassQuality.far * grassQuality.far && c.mesh.count > 0
    }
  })
  return (
    <group>
      {chunks.map((c) => (
        <primitive key={c.mesh.name} object={c.mesh} />
      ))}
    </group>
  )
}

// uniform rumput diperbarui sekali per frame (dipasang di Stage)
export function GrassTicker() {
  useFrame(({ clock, camera }) => {
    U.uTime.value = clock.elapsedTime
    U.uPlayer.value.copy(nav.pos)
    U.uCam.value.copy(camera.position)
    U.uFar.value = grassQuality.far
    U.uLight.value.copy(mix3('#ffffff', '#ffc2a0', '#6a76b4', daytime.v))
  })
  return null
}
