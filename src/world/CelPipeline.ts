import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

// Post-process ringkas (B1): satu target MSAA (warna + depth) → bloom 1/4 resolusi, 3 tingkat → SATU pass
// layar penuh berisi garis tepi, bloom, tone mapping, sRGB, dan grade. Urutan hitungannya sama dengan rantai
// EffectComposer yang lama (ink → bloom → OutputPass → grade), hanya tanpa tekstur perantara ukuran penuh.

const VS = /* glsl */ `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }`

const FINAL_FS = /* glsl */ `
precision highp float;
uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform sampler2D tBloom;
uniform float uBloom;
// garis tepi
uniform vec2 uTexel;
uniform float uNear;
uniform float uFar;
uniform float uStrength;
uniform float uPx;
uniform vec3 uInk;
// grade
uniform float uWarm;
uniform vec3 uShadow;
uniform vec3 uHigh;
uniform float uTint;
uniform float uVig;
uniform float uCozy;
varying vec2 vUv;
#include <tonemapping_pars_fragment>
#include <colorspace_pars_fragment>

// Garis tepi cel dari depth buffer. Laplacian dari 1/z: bidang datar (tanah, lantai) linear di 1/z → nol,
// jadi tanah miring tidak bergaris; garis hanya di siluet & lipatan tajam, di sisi benda yang lebih dekat.
// Warna garis = warna benda digelapkan ke cokelat-ungu (garis berwarna ala anime, bukan hitam pekat).
// Garis kedua untuk LIPATAN cembung (sudut kotak, papan, batu): Laplacian dibagi sudut per piksel = selisih
// tangen kemiringan dua bidang, jadi ambangnya sama di semua jarak & resolusi.
// Alpha adegan: 0.8 dedaunan (INK_MASK) → hanya siluet; 0 rumput (INK_NONE) → tanpa garis.
float W(vec2 uv) {
  float d = texture2D(tDepth, uv).r;
  // 1 / jarak pandang, langsung dari depth perspektif
  return (uFar - (uFar - uNear) * d) / (uNear * uFar);
}
vec3 ink(vec4 col) {
  float w = W(vUv);
  vec2 dx = vec2(uTexel.x, 0.0);
  vec2 dy = vec2(0.0, uTexel.y);
  float l = W(vUv - dx), r = W(vUv + dx), u = W(vUv + dy), d = W(vUv - dy);
  // positif bila piksel ini lebih dekat dari rata-rata tetangganya (sisi dalam siluet)
  float e = max(w - 0.5 * (l + r), w - 0.5 * (u + d));
  float rel = e / w;
  float solid = step(0.9, col.a); // 0 = dedaunan
  float edge = smoothstep(mix(0.07, 0.03, solid), mix(0.17, 0.085, solid), rel);
  // garis memudar di kejauhan (latar & rumpun jauh tidak jadi coretan/bintik)
  float z = 1.0 / w;
  edge *= 1.0 - smoothstep(10.0, 50.0, z);
  float crease = smoothstep(0.6, 1.15, rel / uPx) * solid * (1.0 - smoothstep(7.0, 24.0, z));
  edge = max(edge, crease * 0.62) * smoothstep(0.7, 0.78, col.a); // piksel campuran MSAA di tepi helai rumput ikut dilewati
  if (z > uFar * 0.99) edge = 0.0; // langit tidak pernah diberi garis
  return mix(col.rgb, col.rgb * uInk * 2.2, edge * uStrength);
}
// cel anime bersih: kontras kecil, hitam TIDAK diangkat (tanpa kabut ungu), saturasi sedang
vec3 grade(vec3 c) {
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.06);
  c = mix(c, max(c - 0.055, 0.0) * 1.06, uCozy);
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, 1.02 + 0.2 * uCozy + 0.04 * (1.0 - abs(l * 2.0 - 1.0)));
  // highlight sedikit hangat, bayangan sedikit dingin (tipis, warna asli tetap bersih)
  c *= mix(vec3(1.0), vec3(1.025, 1.0, 0.96), uWarm * smoothstep(0.45, 1.0, l));
  c *= mix(vec3(0.97, 0.98, 1.04), vec3(1.0), smoothstep(0.05, 0.35, l));
  c = clamp(c, 0.0, 1.0);
  // split-tone waktu hari: bayangan & highlight diwarnai
  c = mix(c, c * (uShadow * 2.0), uTint * (1.0 - smoothstep(0.0, 0.55, l)) * 0.5);
  c = mix(c, c * (uHigh * 1.08), uTint * smoothstep(0.45, 1.0, l) * 0.6);
  // vinyet lembut
  vec2 q = vUv - 0.5;
  float v = smoothstep(0.85, 0.25, length(q * vec2(1.0, 1.25)));
  c *= mix(1.0 - uVig, 1.0, v);
  // dither ±0.5/255 statis anti-banding
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  return c + (n - 0.5) / 255.0;
}
void main() {
  vec3 c = ink(texture2D(tDiffuse, vUv));
  if (uBloom > 0.0) c += texture2D(tBloom, vUv).rgb * uBloom;
  c = NeutralToneMapping(c);
  c = sRGBTransferOETF(vec4(c, 1.0)).rgb;
  gl_FragColor = vec4(grade(c), 1.0);
}`

// hanya yang benar-benar terang (lampu, lilin, emisif); ambang dites per sampel supaya tidak berkelip
const BRIGHT_FS = /* glsl */ `
precision highp float;
uniform sampler2D tSrc;
uniform vec2 uStep;
uniform float uThreshold;
varying vec2 vUv;
vec3 hot(vec2 o) {
  vec3 c = min(texture2D(tSrc, vUv + o * uStep).rgb, vec3(16.0));
  return c * smoothstep(uThreshold, uThreshold + 0.01, dot(c, vec3(0.299, 0.587, 0.114)));
}
void main() { gl_FragColor = vec4((hot(vec2(-1.0)) + hot(vec2(1.0, -1.0)) + hot(vec2(-1.0, 1.0)) + hot(vec2(1.0))) * 0.25, 1.0); }`
const DOWN_FS = /* glsl */ `
precision highp float;
uniform sampler2D tSrc;
uniform vec2 uStep;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
  c += texture2D(tSrc, vUv + uStep * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + uStep * vec2(1.0, -1.0)).rgb;
  c += texture2D(tSrc, vUv + uStep * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + uStep * vec2(1.0, 1.0)).rgb;
  gl_FragColor = vec4(c / 8.0, 1.0);
}`
const UP_FS = /* glsl */ `
precision highp float;
uniform sampler2D tSrc;
uniform vec2 uStep;
uniform float uGain;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv + uStep * vec2(-2.0, 0.0)).rgb + texture2D(tSrc, vUv + uStep * vec2(2.0, 0.0)).rgb;
  c += texture2D(tSrc, vUv + uStep * vec2(0.0, -2.0)).rgb + texture2D(tSrc, vUv + uStep * vec2(0.0, 2.0)).rgb;
  c += 2.0 * (texture2D(tSrc, vUv + uStep * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + uStep * vec2(1.0, -1.0)).rgb);
  c += 2.0 * (texture2D(tSrc, vUv + uStep * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + uStep * vec2(1.0, 1.0)).rgb);
  gl_FragColor = vec4(c * uGain / 12.0, 1.0);
}`

const raw = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, add = false) =>
  new THREE.RawShaderMaterial({
    vertexShader: VS,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    ...(add ? { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } : {}),
  })

export class CelPipeline {
  readonly uniforms = {
    tDiffuse: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    tBloom: { value: null as THREE.Texture | null },
    uBloom: { value: 0 },
    toneMappingExposure: { value: 1 },
    uTexel: { value: new THREE.Vector2(1, 1) },
    uNear: { value: 0.1 },
    uFar: { value: 170 },
    uStrength: { value: 0.92 },
    uPx: { value: 0.001 }, // sudut (tangen) per langkah sampel
    uInk: { value: new THREE.Color('#3a2630') },
    uWarm: { value: 1 },
    uShadow: { value: new THREE.Color('#2b1d3a') }, // warna bayangan terangkat
    uHigh: { value: new THREE.Color('#fff2dc') }, // warna highlight
    uTint: { value: 0 }, // kekuatan split-tone
    uVig: { value: 0.22 },
    uCozy: { value: 0 }, // ruang nonton: hitam lebih dalam & warna lebih pekat (lampu hangat di malam hari)
  }
  /** kekuatan bloom; 0 = semua pass bloom dilewati */
  bloom = 1
  private quad = new FullScreenQuad()
  private final = raw(FINAL_FS, this.uniforms)
  private bright = raw(BRIGHT_FS, { tSrc: { value: null }, uStep: { value: new THREE.Vector2() }, uThreshold: { value: 0.95 } })
  private down = raw(DOWN_FS, { tSrc: { value: null }, uStep: { value: new THREE.Vector2() } })
  private up = raw(UP_FS, { tSrc: { value: null }, uStep: { value: new THREE.Vector2() }, uGain: { value: 1 } }, true)
  private mips: THREE.WebGLRenderTarget[]

  constructor(type: THREE.TextureDataType) {
    this.mips = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false }))
  }

  /** w, h = piksel buffer gambar; dpr untuk tebal garis (±1 px CSS) */
  setSize(w: number, h: number, dpr: number) {
    this.mips.forEach((t, i) => t.setSize(Math.max(1, Math.round(w / (4 << i))), Math.max(1, Math.round(h / (4 << i)))))
    const k = Math.max(1, dpr * 0.9)
    this.uniforms.uTexel.value.set(k / w, k / h)
  }

  private blit(gl: THREE.WebGLRenderer, mat: THREE.RawShaderMaterial, src: THREE.Texture, sw: number, sh: number, to: THREE.WebGLRenderTarget) {
    mat.uniforms.tSrc.value = src
    mat.uniforms.uStep.value.set(1 / sw, 1 / sh)
    this.quad.material = mat
    gl.setRenderTarget(to)
    this.quad.render(gl)
  }

  /** adegan (HDR linear + depth) → `out` (null = layar) */
  compose(gl: THREE.WebGLRenderer, color: THREE.Texture, depth: THREE.Texture | null, cam: THREE.PerspectiveCamera, out: THREE.WebGLRenderTarget | null) {
    const u = this.uniforms
    u.tDiffuse.value = color
    u.tDepth.value = depth
    u.uNear.value = cam.near
    u.uFar.value = cam.far
    u.uPx.value = 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * u.uTexel.value.y
    u.toneMappingExposure.value = gl.toneMappingExposure
    u.uBloom.value = this.bloom
    const auto = gl.autoClear
    gl.autoClear = false
    if (this.bloom > 0) {
      const [a, b, c] = this.mips
      const img = color.image as { width: number; height: number }
      this.blit(gl, this.bright, color, img.width, img.height, a)
      this.blit(gl, this.down, a.texture, a.width, a.height, b)
      this.blit(gl, this.down, b.texture, b.width, b.height, c)
      // naik lagi: tingkat terlebar dijumlahkan ke yang lebih halus
      this.up.uniforms.uGain.value = 1.15
      this.blit(gl, this.up, c.texture, c.width / 1.6, c.height / 1.6, b)
      this.blit(gl, this.up, b.texture, b.width / 1.25, b.height / 1.25, a)
      u.tBloom.value = a.texture
    }
    this.quad.material = this.final
    gl.setRenderTarget(out)
    this.quad.render(gl)
    gl.autoClear = auto
  }

  dispose() {
    for (const t of this.mips) t.dispose()
    for (const m of [this.final, this.bright, this.down, this.up]) m.dispose()
    this.quad.dispose()
  }
}
