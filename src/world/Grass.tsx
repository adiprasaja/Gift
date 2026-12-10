import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { BEDS, keepClear, LAYOUT, nav, onPath } from './nav'
import { islandRadius, rng, type IslandSpec } from './Terrain'
import { daytime, mix3 } from './daytime'
import { LITE, TOUCH } from './quality'

// Padang rumput ala film animasi: ribuan helai yang bergoyang tertiup angin,
// dengan gelombang embusan yang menyapu padang dan helai yang tersibak saat dilewati.
// Dibagi per petak supaya petak di luar layar tidak digambar. Helai jauh mengecil lalu hilang.

const U = {
  uTime: { value: 0 },
  uPlayer: { value: new THREE.Vector3() },
  uCam: { value: new THREE.Vector3() },
  uBase: { value: new THREE.Color('#4f7d4c') },
  uTip: { value: new THREE.Color('#c6dc7e') },
  uLight: { value: new THREE.Color('#ffffff') },
  uFar: { value: 34 },
}
// kualitas turun saat HP berat (dipakai PerformanceMonitor)
export const grassQuality = { far: LITE ? 20 : TOUCH ? 28 : 34 }

const VS = /* glsl */ `
attribute float aH;
uniform float uTime;
uniform vec3 uPlayer;
uniform vec3 uCam;
uniform float uFar;
varying float vH;
varying float vGust;
varying vec3 vW;
#include <common>
#include <fog_pars_vertex>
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
}`
const FS = /* glsl */ `
uniform vec3 uBase;
uniform vec3 uTip;
uniform vec3 uLight;
varying float vH;
varying float vGust;
varying vec3 vW;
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
  vec3 col = mix(uBase, uTip, smoothstep(0.0, 1.0, vH));
  // petak warna besar (padang tidak seragam) + kilau saat embusan angin lewat
  float n = gNoise(vW.xz * 0.12);
  col *= 0.86 + n * 0.28;
  col = mix(col, col * vec3(1.12, 1.1, 0.86), smoothstep(0.55, 0.9, gNoise(vW.xz * 0.05 + 7.0)) * 0.6);
  col += vec3(0.16, 0.17, 0.08) * vGust * vH * vH;
  col *= uLight;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`

let material: THREE.ShaderMaterial | null = null
function grassMaterial() {
  if (material) return material
  material = new THREE.ShaderMaterial({
    vertexShader: VS,
    fragmentShader: FS,
    side: THREE.DoubleSide,
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...U },
  })
  // uniform bersama tetap objek yang sama (diperbarui tiap frame)
  Object.assign(material.uniforms, U)
  return material
}

// satu rumpun: 6 helai pipih melengkung dengan tinggi berbeda
let clump: THREE.BufferGeometry | null = null
function clumpGeometry() {
  if (clump) return clump
  const r = rng(77)
  const pos: number[] = []
  const hs: number[] = []
  const idx: number[] = []
  for (let b = 0; b < 6; b++) {
    const a = r() * Math.PI * 2
    const ox = Math.cos(a) * r() * 0.16
    const oz = Math.sin(a) * r() * 0.16
    const face = r() * Math.PI
    const fx = Math.cos(face)
    const fz = Math.sin(face)
    const h = 0.28 + r() * 0.26
    const w = 0.035 + r() * 0.02
    const lean = 0.06 + r() * 0.08
    const la = r() * Math.PI * 2
    const v0 = pos.length / 3
    // 3 ruas: lebar mengecil ke ujung, melengkung ke satu arah
    const seg = [0, 0.45, 0.8, 1]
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
    for (let k = 0; k < 2; k++) {
      const i = v0 + k * 2
      idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2)
    }
    idx.push(v0 + 4, v0 + 5, v0 + 6)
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
  if (onPath(x, z, 0.1) || keepClear(x, z, -0.3)) return true
  if (BEDS.some(([bx, bz, w, l]) => Math.abs(x - bx) < w / 2 + 0.1 && Math.abs(z - bz) < l / 2 + 0.1)) return true
  if (L.boxes.some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1)) return true
  return L.circles.some((c) => c.r > 0.3 && Math.hypot(x - c.x, z - c.z) < c.r * 0.9)
}

const CHUNK = 8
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
        const key = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`
        let list = cells.get(key)
        if (!list) cells.set(key, (list = []))
        list.push(m.clone())
      }
    }
    return [...cells.entries()].map(([key, list]) => {
      const mesh = new THREE.InstancedMesh(clumpGeometry(), grassMaterial(), list.length)
      list.forEach((mm, i) => mesh.setMatrixAt(i, mm))
      mesh.computeBoundingSphere()
      mesh.name = 'grass-' + key
      return mesh
    })
  }, [areas])
  return (
    <group>
      {chunks.map((c) => (
        <primitive key={c.name} object={c} />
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
