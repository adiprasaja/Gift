import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { LITE, TOUCH } from './quality'
import { toon, toonClean } from './toon'
import { useCull } from './cull'

// Pohon "mengembang" bergaya film animasi: mahkota dari puluhan kartu daun (tekstur alfa) yang
// normalnya dibulatkan ke pusat mahkota, sehingga cahaya terbaca sebagai satu gumpalan lembut
// (teknik "fluffy tree"). Semua pohon = 3 draw call (batang, daun, buah), tertiup angin di shader.

export type FluffyKind = 'puff' | 'fruit' | 'blossom' | 'oak'
export interface FluffyAt {
  x: number
  z: number
  s: number // skala
  r: number // putaran
  kind: FluffyKind
}

const LEAF_COLORS: Record<FluffyKind, string[]> = {
  // cel: hijau daun lebih jenuh & segar (dulu sedikit keabuan)
  puff: ['#69b04c', '#7cbc54', '#5ea648', '#8fc95c'],
  oak: ['#5aa348', '#6bb04e', '#4f9844', '#80be57'],
  fruit: ['#70b44c', '#86c255', '#62a848'],
  blossom: ['#f6b6cb', '#f9c8d8', '#f2a3bd', '#fde0ea'],
}

// satu helai daun lonjong berujung runcing + tulang daun, menunjuk ke -y (bawah)
function drawLeaf(x: CanvasRenderingContext2D, cx: number, cy: number, len: number, a: number, g: number) {
  const tone = (k: number) => `rgb(${Math.round(255 * k)},${Math.round(255 * k)},${Math.round(255 * Math.min(1, k * 1.02))})`
  x.save()
  x.translate(cx, cy)
  x.rotate(a)
  const w = len * 0.36
  const shape = (k: number) => {
    x.beginPath()
    x.moveTo(0, -len * 0.5 * k)
    x.bezierCurveTo(w * 1.35 * k, -len * 0.3 * k, w * 1.1 * k, len * 0.22 * k, 0, len * 0.5 * k)
    x.bezierCurveTo(-w * 1.1 * k, len * 0.22 * k, -w * 1.35 * k, -len * 0.3 * k, 0, -len * 0.5 * k)
    x.closePath()
  }
  // tepi gelap (garis antar-daun), isi, lalu separuh sisi lebih terang
  shape(1)
  x.fillStyle = tone(g * 0.74)
  x.fill()
  shape(0.88)
  x.fillStyle = tone(g * 0.93)
  x.fill()
  x.save()
  x.clip()
  x.fillStyle = tone(g)
  x.fillRect(-w * 1.5, -len, w * 1.5, len * 2)
  x.restore()
  x.restore()
}

// kartu daun: segerombol ±16 helai yang saling menindih, siluet bergerigi daun (bukan cakram polos)
let leafTex: THREE.Texture | null = null
function leafTexture() {
  if (leafTex) return leafTex
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const x = c.getContext('2d')!
  const r = rng(0.317)
  for (const [n, rad, g] of [[10, 84, 0.86], [8, 54, 0.94], [4, 22, 1]] as const)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.4
      drawLeaf(x, 128 + Math.cos(a) * rad, 128 + Math.sin(a) * rad, 76 + r() * 14, a - Math.PI / 2 + (r() - 0.5) * 0.5, g * (0.94 + r() * 0.06))
    }
  leafTex = new THREE.CanvasTexture(c)
  leafTex.colorSpace = THREE.SRGBColorSpace
  leafTex.anisotropy = 4
  return leafTex
}

// kulit inti mahkota: daun tersusun seperti sisik, berulang mulus
let shingleTex: THREE.Texture | null = null
function shingleTexture() {
  if (shingleTex) return shingleTex
  const S = 256
  const c = document.createElement('canvas')
  c.width = c.height = S
  const x = c.getContext('2d')!
  x.fillStyle = '#a8a8a8'
  x.fillRect(0, 0, S, S)
  const cell = S / 4
  for (let row = -1; row <= 8; row++)
    for (let k = -1; k <= 4; k++) {
      const g = 0.8 + ((row * 7 + ((k + 4) % 4) * 5 + 70) % 8) * 0.035
      drawLeaf(x, (k + (row % 2 ? 0.5 : 0)) * cell + cell / 2, (row * S) / 8 + 10, cell * 1.3, (((row + 8) % 8) % 3) * 0.16 - 0.16, g)
    }
  shingleTex = new THREE.CanvasTexture(c)
  shingleTex.colorSpace = THREE.SRGBColorSpace
  shingleTex.wrapS = shingleTex.wrapT = THREE.RepeatWrapping
  shingleTex.repeat.set(3, 1.6)
  shingleTex.anisotropy = 4
  return shingleTex
}

// angin & mahkota bulat: dipasang setelah shader lukisan toon.ts
const WIND_VERT = /* glsl */ `
attribute vec3 aCenter;
attribute float aLift;
`
function patchLeaves(m: THREE.MeshToonMaterial, uniforms: { uTime: { value: number } }, sway: number) {
  const paint = THREE.MeshToonMaterial.prototype.onBeforeCompile
  m.onBeforeCompile = (shader, renderer) => {
    paint.call(m, shader, renderer)
    shader.uniforms.uTime = uniforms.uTime
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + WIND_VERT + 'uniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
	{
		// angin: seluruh kartu bergeser mengikuti hembusan yang berjalan melintasi pulau
		vec3 ip = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
		float gust = 0.6 + 0.4 * sin(uTime * 0.45 - ip.x * 0.08 - ip.z * 0.05);
		float k = aLift * ${sway.toFixed(3)} * gust;
		transformed.x += sin(uTime * 1.7 + ip.x * 0.9 + ip.z * 0.4) * k;
		transformed.z += cos(uTime * 1.3 + ip.z * 0.8) * k * 0.7;
	}`,
      )
      .replace(
        '#include <defaultnormal_vertex>',
        `#include <defaultnormal_vertex>
	{
		// normal dibulatkan ke pusat mahkota (dalam ruang instance → objek)
		vec3 wp = (instanceMatrix * vec4(position, 1.0)).xyz;
		vec3 n = normalize(wp - aCenter + vec3(0.0, 0.25, 0.0));
		transformedNormal = normalize(normalMatrix * n);
	}`,
      )
  }
  m.customProgramCacheKey = () => 'fluffy' + sway
}

const tmpQ = new THREE.Quaternion()
const tmpE = new THREE.Euler()
const tmpS = new THREE.Vector3()
const tmpP = new THREE.Vector3()
const tmpC = new THREE.Color()
const tmpN = new THREE.Vector3()
const tmpQ2 = new THREE.Quaternion()
const Z = new THREE.Vector3(0, 0, 1)

function rng(seed: number) {
  let s = Math.abs(Math.floor(seed * 1e6)) % 2147483646 || 7
  return () => ((s = (s * 16807) % 2147483647) / 2147483647)
}

// batang + cabang (geometri satu pohon setinggi 1 unit skala)
let trunkGeo: THREE.BufferGeometry | null = null
function trunk() {
  if (trunkGeo) return trunkGeo
  const parts: THREE.BufferGeometry[] = []
  const main = new THREE.CylinderGeometry(0.1, 0.17, 1.7, 9)
  main.translate(0, 0.85, 0)
  parts.push(main)
  const root = new THREE.CylinderGeometry(0.17, 0.26, 0.22, 9)
  root.translate(0, 0.11, 0)
  parts.push(root)
  for (const [a, tilt, len, y] of [
    [0.4, 0.75, 0.75, 1.15],
    [2.6, 0.8, 0.7, 1.3],
    [4.4, 0.7, 0.6, 1.05],
  ]) {
    const b = new THREE.CylinderGeometry(0.035, 0.065, len, 6)
    b.translate(0, len / 2, 0)
    b.rotateZ(tilt)
    b.rotateY(a)
    b.translate(0, y, 0)
    parts.push(b)
  }
  trunkGeo = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))!
  return trunkGeo
}

interface Card {
  p: THREE.Vector3
  s: number
  shade: number // 0 = dalam (gelap) .. 1 = tepi (terang)
}
// sebaran kartu daun dalam 3-4 gumpalan yang membentuk mahkota awan
function crown(kind: FluffyKind, seed: number, dense: number): { cards: Card[]; center: THREE.Vector3; fruit: THREE.Vector3[]; blobs: [THREE.Vector3, number][] } {
  const r = rng(seed)
  const center = new THREE.Vector3(0, kind === 'oak' ? 2.35 : 2.25, 0)
  const blobs: [THREE.Vector3, number][] = [[center.clone(), 0.95]]
  const nb = 3 + Math.floor(r() * 2)
  for (let i = 0; i < nb; i++) {
    const a = (i / nb) * Math.PI * 2 + r()
    blobs.push([new THREE.Vector3(Math.cos(a) * 0.55, center.y - 0.08 + (r() - 0.5) * 0.36, Math.sin(a) * 0.55), 0.68 + r() * 0.14])
  }
  blobs.push([new THREE.Vector3((r() - 0.5) * 0.3, center.y + 0.52, (r() - 0.5) * 0.3), 0.68])
  const cards: Card[] = []
  const n = Math.round((kind === 'oak' ? 74 : 64) * dense)
  for (let i = 0; i < n; i++) {
    const [bc, br] = blobs[i % blobs.length]
    // titik di dalam bola, condong ke permukaan supaya siluet penuh
    const u = r() * 2 - 1
    const a = r() * Math.PI * 2
    const rr = br * (0.84 + 0.2 * Math.sqrt(r()))
    const q = Math.sqrt(1 - u * u)
    const p = new THREE.Vector3(Math.cos(a) * q * rr, u * rr * 0.85, Math.sin(a) * q * rr).add(bc)
    const d = p.distanceTo(center) / 1.5
    cards.push({ p, s: 0.55 + r() * 0.28, shade: Math.min(1, d) })
  }
  const fruit: THREE.Vector3[] = []
  if (kind === 'fruit')
    for (let i = 0; i < 7; i++) {
      const c = cards[Math.floor(r() * cards.length)].p
      fruit.push(c.clone().sub(center).multiplyScalar(1.12).add(center))
    }
  return { cards, center, fruit, blobs }
}

export function FluffyTrees({ items, shadows = true }: { items: FluffyAt[]; shadows?: boolean }) {
  // HP: kartu daun lebih sedikit & tidak ikut menggambar bayangan (inti mahkota yang membayang)
  const dense = LITE ? 0.5 : TOUCH ? 0.7 : 1
  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), [])
  const data = useMemo(() => {
    const leaves: { m: THREE.Matrix4; c: THREE.Color; center: THREE.Vector3; lift: number }[] = []
    const trunks: THREE.Matrix4[] = []
    const fruits: THREE.Matrix4[] = []
    const cores: { m: THREE.Matrix4; c: THREE.Color }[] = []
    for (const t of items) {
      const base = new THREE.Matrix4().compose(new THREE.Vector3(t.x, 0, t.z), tmpQ.setFromEuler(tmpE.set(0, t.r, 0)), tmpS.setScalar(t.s))
      trunks.push(base.clone())
      const { cards, center, fruit, blobs } = crown(t.kind, t.x * 13.1 + t.z * 7.7, dense)
      // inti mahkota padat bersisik daun: mahkota tidak tembus pandang & tetap berdaun dilihat dari bawah
      for (const [bc, br] of blobs) cores.push({ m: new THREE.Matrix4().compose(bc.clone().applyMatrix4(base), tmpQ.identity(), tmpS.setScalar(br * 0.92 * t.s)), c: new THREE.Color(LEAF_COLORS[t.kind][0]).multiplyScalar(t.kind === 'blossom' ? 1.35 : 1.2) })
      const wc = center.clone().applyMatrix4(base)
      const pal = LEAF_COLORS[t.kind]
      const rr = rng(t.x * 3.3 + t.z * 1.9 + 0.5)
      for (const cd of cards) {
        tmpP.copy(cd.p).applyMatrix4(base)
        // kartu menghadap keluar dari pusat mahkota dengan sedikit miring acak: daun tersusun rapi
        // seperti sisik, siluet tetap bergerigi oleh kartu di tepi
        tmpN.copy(tmpP).sub(wc).normalize()
        tmpQ.setFromUnitVectors(Z, tmpN).multiply(tmpQ2.setFromEuler(tmpE.set((rr() - 0.5) * 1.1, (rr() - 0.5) * 1.1, rr() * Math.PI * 2)))
        const m = new THREE.Matrix4().compose(tmpP.clone(), tmpQ.clone(), tmpS.setScalar(cd.s * t.s))
        // warna: dalam lebih gelap & dingin, tepi lebih terang
        // + gradasi tinggi: puncak kekuningan terang, bawah mahkota hijau tua (volume bulat terbaca)
        const up = THREE.MathUtils.smoothstep(cd.p.y - center.y, -0.8, 1.1)
        const c = new THREE.Color(pal[Math.floor(rr() * pal.length)]).multiplyScalar(0.8 + cd.shade * 0.14 + up * 0.42)
        if (t.kind !== 'blossom') c.lerp(tmpC.set('#b9dc6a'), up * up * 0.3)
        leaves.push({ m, c, center: wc, lift: Math.max(0, cd.p.y - 1.2) * t.s })
      }
      for (const f of fruit) fruits.push(new THREE.Matrix4().compose(f.clone().applyMatrix4(base), tmpQ.identity(), tmpS.setScalar(t.s)))
    }
    return { leaves, trunks, fruits, cores }
  }, [items, dense])

  const leafGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1)
    const n = data.leaves.length
    const center = new Float32Array(n * 3)
    const lift = new Float32Array(n)
    data.leaves.forEach((l, i) => {
      center[i * 3] = l.center.x
      center[i * 3 + 1] = l.center.y
      center[i * 3 + 2] = l.center.z
      lift[i] = l.lift
    })
    g.setAttribute('aCenter', new THREE.InstancedBufferAttribute(center, 3))
    g.setAttribute('aLift', new THREE.InstancedBufferAttribute(lift, 1))
    return g
  }, [data])
  const leafMat = useMemo(() => {
    // ramp cel tegas (bukan ramp kulit yang lembut): mahkota terbaca sebagai gumpalan terang/bayangan jelas
    const m = new THREE.MeshToonMaterial({ map: leafTexture(), alphaTest: 0.5, side: THREE.DoubleSide, color: '#ffffff', gradientMap: toonClean('#ffffff').gradientMap })
    m.userData.clean = true
    m.userData.noCrease = true
    patchLeaves(m, uniforms, 0.06)
    return m
  }, [uniforms])
  const depthMat = useMemo(() => {
    const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafTexture(), alphaTest: 0.5, side: THREE.DoubleSide })
    return d
  }, [])
  const trunkMat = useMemo(() => {
    const m = new THREE.MeshToonMaterial({ color: '#94603a', gradientMap: toon('#ffffff').gradientMap })
    return m
  }, [])
  const fruitMat = useMemo(() => new THREE.MeshToonMaterial({ color: '#ff7a5c', emissive: '#7a2010', emissiveIntensity: 0.2, gradientMap: toon('#ffffff').gradientMap }), [])

  const leafRef = useRef<THREE.InstancedMesh>(null)
  const trunkRef = useRef<THREE.InstancedMesh>(null)
  const fruitRef = useRef<THREE.InstancedMesh>(null)
  const coreRef = useRef<THREE.InstancedMesh>(null)
  // (tertutup kartu daun, jadi siluetnya boleh lebih kasar; bola 12x8 → 10x6: 168 → 100 segitiga, pulau jauh 60)
  const coreGeo = useMemo(() => (shadows ? new THREE.SphereGeometry(1, 10, 6) : new THREE.SphereGeometry(1, 8, 5)), [shadows])
  const coreMat = useMemo(() => {
    const m = new THREE.MeshToonMaterial({ color: '#ffffff', map: shingleTexture(), gradientMap: toonClean('#ffffff').gradientMap })
    m.userData.clean = true
    m.userData.noCrease = true
    return m
  }, [])
  useLayoutEffect(() => {
    const L = leafRef.current
    if (L) {
      data.leaves.forEach((l, i) => {
        L.setMatrixAt(i, l.m)
        L.setColorAt(i, tmpC.copy(l.c))
      })
      L.instanceMatrix.needsUpdate = true
      if (L.instanceColor) L.instanceColor.needsUpdate = true
      L.computeBoundingSphere()
    }
    const T = trunkRef.current
    if (T) {
      data.trunks.forEach((m, i) => T.setMatrixAt(i, m))
      T.instanceMatrix.needsUpdate = true
      T.computeBoundingSphere()
    }
    const C = coreRef.current
    if (C) {
      data.cores.forEach((o, i) => {
        C.setMatrixAt(i, o.m)
        C.setColorAt(i, o.c)
      })
      C.instanceMatrix.needsUpdate = true
      if (C.instanceColor) C.instanceColor.needsUpdate = true
      C.computeBoundingSphere()
    }
    const F = fruitRef.current
    if (F) {
      data.fruits.forEach((m, i) => F.setMatrixAt(i, m))
      F.instanceMatrix.needsUpdate = true
      F.computeBoundingSphere()
    }
  }, [data])
  // pembuat bayangan butuh bantalan ±5 m: bayangan pohon di luar layar tetap jatuh ke dalam layar
  useCull([trunkRef, coreRef, fruitRef], data, { pad: shadows ? 5 : 1 })
  useCull([leafRef], data, { pad: shadows && !TOUCH ? 5 : 1 })
  useFrame(({ clock }) => {
    uniforms.uTime.value = clock.elapsedTime
  })
  const fruitGeo = useMemo(() => new THREE.SphereGeometry(0.09, 8, 6), [])
  if (!items.length) return null
  return (
    <group>
      <instancedMesh ref={trunkRef} args={[trunk(), trunkMat, data.trunks.length]} castShadow={shadows} receiveShadow />
      <instancedMesh ref={coreRef} args={[coreGeo, coreMat, data.cores.length]} castShadow={shadows} receiveShadow />
      <instancedMesh ref={leafRef} args={[leafGeo, leafMat, data.leaves.length]} castShadow={shadows && !TOUCH} receiveShadow customDepthMaterial={depthMat} />
      {data.fruits.length > 0 && <instancedMesh ref={fruitRef} args={[fruitGeo, fruitMat, data.fruits.length]} />}
    </group>
  )
}

// ---------------------------------------------------------------------------------------------
// Cemara berlapis & membulat (pass cel 4, mengikuti konsep #3): lima kubah daun bertumpuk. Tiap kubah
// tersusun dari pelepah gemuk berujung bulat yang saling menindih dan menjuntai; tepi pelepah gelap,
// ujungnya terang, sisi bawah gelap. Normal dibulatkan ke pusat kubah (teknik yang sama dengan pohon
// daun), jadi cahaya cel terbaca sebagai gumpalan, bukan kerucut. Satu geometri → semua cemara 1 draw call.
export interface ConiferAt {
  x: number
  z: number
  s: number
  r: number
}
const CONIFER_H = 4.6
// satu pelepah cemara: pangkal di atas, ujung membulat di bawah; tepi gelap, badan hijau, ujung terang
// (semua bidang datar bertepi tegas). Strip kanan putih polos dipakai inti kubah & batang.
let frondTex: THREE.Texture | null = null
function frondTexture() {
  if (frondTex) return frondTex
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 256
  const x = c.getContext('2d')!
  const shape = (k: number) => {
    const w = 56 * k
    const b = 252 - (1 - k) * 70
    x.beginPath()
    x.moveTo(60 - w * 0.74, 0)
    x.bezierCurveTo(60 - w * 0.95, 70, 60 - w * 1.02, 130, 60 - w, b - 58)
    x.bezierCurveTo(60 - w * 0.96, b - 18, 60 - w * 0.5, b, 60, b)
    x.bezierCurveTo(60 + w * 0.5, b, 60 + w * 0.96, b - 18, 60 + w, b - 58)
    x.bezierCurveTo(60 + w * 1.02, 130, 60 + w * 0.95, 70, 60 + w * 0.74, 0)
    x.closePath()
  }
  shape(1)
  x.fillStyle = '#3f8f4d'
  x.fill()
  shape(0.87)
  x.fillStyle = '#5cad52'
  x.fill()
  x.save()
  x.clip()
  // pangkal tertutup pelepah di atasnya: lebih gelap, batasnya melengkung
  x.fillStyle = '#4b9c4e'
  x.beginPath()
  x.ellipse(60, 0, 78, 92, 0, 0, Math.PI * 2)
  x.fill()
  // ujung terang melengkung
  x.fillStyle = '#86c95f'
  x.beginPath()
  x.rect(0, 150, 120, 110)
  x.ellipse(60, 150, 74, 50, 0, 0, Math.PI * 2)
  x.fill('evenodd')
  x.beginPath()
  x.rect(0, 200, 120, 60)
  x.fill()
  // alur jarum halus
  x.strokeStyle = 'rgba(52,128,70,0.5)'
  x.lineWidth = 3
  x.lineCap = 'round'
  for (const [o, y0, y1] of [[-26, 96, 176], [0, 60, 206], [27, 110, 186]]) {
    x.beginPath()
    x.moveTo(60 + o * 0.9, y0)
    x.quadraticCurveTo(60 + o * 1.08, (y0 + y1) / 2, 60 + o, y1)
    x.stroke()
  }
  x.restore()
  x.fillStyle = '#ffffff'
  x.fillRect(119, 0, 9, 256)
  frondTex = new THREE.CanvasTexture(c)
  frondTex.colorSpace = THREE.SRGBColorSpace
  frondTex.anisotropy = 4
  return frondTex
}
const coniferGeos = new Map<boolean, THREE.BufferGeometry>()
function coniferGeometry(lite: boolean) {
  const hit = coniferGeos.get(lite)
  if (hit) return hit
  const pos: number[] = []
  const col: number[] = []
  const nor: number[] = []
  const uvs: number[] = []
  type P = { p: THREE.Vector3; n: THREE.Vector3; uv?: [number, number]; k?: THREE.Color }
  const e1 = new THREE.Vector3()
  const e2 = new THREE.Vector3()
  const tri = (a: P, b: P, c: P, k: THREE.Color) => {
    // arah sisi depan disamakan dengan normal
    e1.subVectors(b.p, a.p).cross(e2.subVectors(c.p, a.p))
    const list = e1.dot(a.n) + e1.dot(b.n) + e1.dot(c.n) < 0 ? [a, c, b] : [a, b, c]
    for (const { p, n, uv, k: own } of list) {
      pos.push(p.x, p.y, p.z)
      nor.push(n.x, n.y, n.z)
      const c = own ?? k
      col.push(c.r, c.g, c.b)
      uvs.push(...(uv ?? [0.97, 0.5]))
    }
  }
  const quad = (a: P, b: P, c: P, d: P, k: THREE.Color) => {
    tri(a, b, c, k)
    tri(a, c, d, k)
  }
  const r = rng(0.137)
  const ring = (a: number, y: number, rad: number): P => ({ p: new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad), n: new THREE.Vector3(Math.cos(a), 0, Math.sin(a)) })
  const bark = new THREE.Color('#8a5535')
  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI * 2
    const a1 = ((i + 1) / 8) * Math.PI * 2
    quad(ring(a0, 1.2, 0.15), ring(a1, 1.2, 0.15), ring(a1, 0, 0.23), ring(a0, 0, 0.23), bark)
  }
  const TIERS = 5
  const down = new THREE.Vector3(0, -1, 0)
  for (let t = 0; t < TIERS; t++) {
    const k = t / (TIERS - 1)
    const R = THREE.MathUtils.lerp(1.66, 0.64, Math.pow(k, 0.95)) // jari-jari kubah
    const yb = 0.5 + k * 2.95 // tepi bawah
    const H = t === TIERS - 1 ? CONIFER_H - yb : 1.22 - k * 0.2 // tinggi kubah
    // kubah bawah hijau tua, pucuk terang kekuningan (pengali warna pelepah)
    const tone = new THREE.Color(THREE.MathUtils.lerp(0.84, 1.28, k), THREE.MathUtils.lerp(0.94, 1.14, k), THREE.MathUtils.lerp(0.94, 0.86, k))
    const edge = new THREE.Color('#48964f').multiply(tone)
    const under = new THREE.Color('#2b6a45')
    const centre = new THREE.Vector3(0, yb + H * 0.2, 0)
    const round = (p: THREE.Vector3) => p.clone().sub(centre).divide(new THREE.Vector3(R, H * 0.9, R)).normalize()
    // profil kubah: landai di puncak, makin curam ke tepi
    const domeY = (q: number) => yb + H * (1 - Math.pow(Math.min(1.1, q), 1.45))
    const at = (a: number, q: number, out = 0, dy = 0): P => {
      const p = new THREE.Vector3(Math.cos(a) * R * q, domeY(q) + dy, Math.sin(a) * R * q)
      const n = round(p)
      return { p: p.addScaledVector(n, out), n }
    }
    // inti kubah gelap: mengisi sela pelepah + alas
    const CS = lite ? 8 : 12
    for (let i = 0; i < CS; i++) {
      const a0 = (i / CS) * Math.PI * 2
      const a1 = ((i + 1) / CS) * Math.PI * 2
      const qs = [0, 0.45, 0.9]
      for (let j = 0; j < 2; j++) quad(at(a0, qs[j], -0.015), at(a1, qs[j], -0.015), at(a1, qs[j + 1], -0.015), at(a0, qs[j + 1], -0.015), edge)
      const u0 = at(a0, 0.9, -0.05)
      const u1 = at(a1, 0.9, -0.05)
      tri({ p: u0.p, n: down }, { p: u1.p, n: down }, { p: new THREE.Vector3(0, yb + H * 0.45, 0), n: down }, under)
    }
    // pelepah: barisan luar dulu, barisan dalam menindih di atasnya
    const rows: [number, number, number, number][] = lite
      ? [[0.2, 1.0, 1, 0]]
      : [
          [0.45, 1.04, 1, 0.0],
          [0.12, 0.74, 0.72, 0.045],
        ]
    for (const [q0, q1, dens, lift] of rows) {
      const n = Math.max(6, Math.round((lite ? 10 : 19) * dens * (0.42 + 0.58 * (R / 1.62))))
      const off = r() * 6
      const us = lite ? [0, 0.55, 1] : [0, 0.4, 0.72, 1]
      const vs = lite ? [-1, 1] : [-1, 0, 1]
      for (let i = 0; i < n; i++) {
        const a = ((i + (r() - 0.5) * 0.3) / n) * Math.PI * 2 + off
        const len = 0.92 + r() * 0.14
        const half = (Math.PI / n) * 1.32 * q1 * R // setengah lebar (m), saling menindih
        const c = tone.clone().multiplyScalar(0.95 + r() * 0.1)
        const side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a))
        const pt = (u: number, v: number): P => {
          const q = q0 + (q1 * len - q0) * u
          // ujung menjuntai; tengah pelepah menggembung, tepinya merapat ke kubah
          const g: P = at(a, q, lift + (i % 2) * 0.03, -0.17 * R * u * u * u)
          g.k = c.clone().multiplyScalar(u === 0 ? 0.66 : u < 0.5 && lift ? 0.9 : 1) // teduh di bawah kubah di atasnya
          g.p.addScaledVector(side, v * half * (0.72 + 0.28 * Math.min(1, u * 1.8))).addScaledVector(g.n, -0.1 * half * v * v)
          g.n.addScaledVector(side, v * 0.42).normalize()
          g.uv = [((v * 58 + 60) / 128), 1 - u]
          return g
        }
        for (let ui = 0; ui < us.length - 1; ui++) for (let vi = 0; vi < vs.length - 1; vi++) quad(pt(us[ui], vs[vi]), pt(us[ui], vs[vi + 1]), pt(us[ui + 1], vs[vi + 1]), pt(us[ui + 1], vs[vi]), c)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.computeBoundingSphere()
  coniferGeos.set(lite, g)
  return g
}

export function Conifers({ items, shadows = true }: { items: ConiferAt[]; shadows?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geo = useMemo(() => coniferGeometry(LITE || !shadows), [shadows]) // pulau jauh (tanpa bayangan): versi ringan
  const mat = useMemo(() => {
    const m = new THREE.MeshToonMaterial({ vertexColors: true, map: frondTexture(), alphaTest: 0.5, gradientMap: toonClean('#ffffff').gradientMap })
    m.userData.clean = true
    m.userData.wind = 0.006
    m.userData.noCrease = true // cukup siluet yang digaris; sela pelepah sudah dilukis gelap
    return m
  }, [])
  useLayoutEffect(() => {
    const im = ref.current
    if (!im) return
    items.forEach((t, i) => {
      const k = rng(t.x * 5.1 + t.z * 2.3)
      const sy = t.s * (0.92 + k() * 0.16)
      im.setMatrixAt(i, new THREE.Matrix4().compose(tmpP.set(t.x, 0, t.z), tmpQ.setFromEuler(tmpE.set(0, t.r, 0)), tmpS.set(t.s, sy, t.s)))
      // variasi warna per pohon tipis (sedikit lebih kuning / lebih biru)
      const j = (k() - 0.5) * 0.12
      im.setColorAt(i, tmpC.setRGB(1 + j * 0.6, 1, 1 - j))
    })
    im.instanceMatrix.needsUpdate = true
    if (im.instanceColor) im.instanceColor.needsUpdate = true
    im.computeBoundingSphere()
  }, [items])
  useCull([ref], items, { pad: shadows ? 5 : 1 })
  if (!items.length) return null
  return <instancedMesh ref={ref} args={[geo, mat, items.length]} castShadow={shadows} receiveShadow />
}
