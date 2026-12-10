import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { LITE, TOUCH } from './quality'
import { toon, toonSoft } from './toon'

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
  puff: ['#6fb85c', '#83c766', '#5ea852', '#94d070'],
  oak: ['#5f9f50', '#6fb15a', '#4f8e47', '#7fbf62'],
  fruit: ['#72b95e', '#86c76a', '#63ab55'],
  blossom: ['#f6b6cb', '#f9c8d8', '#f2a3bd', '#fde0ea'],
}

let leafTex: THREE.Texture | null = null
function leafTexture() {
  if (leafTex) return leafTex
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const x = c.getContext('2d')!
  x.fillStyle = '#ffffff'
  // gerombolan daun bulat-lonjong (siluet mahkota bergerigi lembut)
  const leaves: [number, number, number, number][] = [
    [64, 64, 34, 0],
    [36, 52, 22, -0.6],
    [92, 50, 22, 0.6],
    [44, 90, 22, 0.5],
    [86, 90, 22, -0.5],
    [64, 28, 20, 0],
    [64, 102, 18, 0],
    [22, 76, 15, -1],
    [106, 76, 15, 1],
  ]
  for (const [cx, cy, r, a] of leaves) {
    x.save()
    x.translate(cx, cy)
    x.rotate(a)
    x.beginPath()
    x.ellipse(0, 0, r * 0.8, r, 0, 0, Math.PI * 2)
    x.fill()
    x.restore()
  }
  leafTex = new THREE.CanvasTexture(c)
  leafTex.colorSpace = THREE.SRGBColorSpace
  return leafTex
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
    blobs.push([new THREE.Vector3(Math.cos(a) * 0.62, center.y + (r() - 0.35) * 0.55, Math.sin(a) * 0.62), 0.6 + r() * 0.2])
  }
  blobs.push([new THREE.Vector3((r() - 0.5) * 0.3, center.y + 0.65, (r() - 0.5) * 0.3), 0.6])
  const cards: Card[] = []
  const n = Math.round((kind === 'oak' ? 74 : 64) * dense)
  for (let i = 0; i < n; i++) {
    const [bc, br] = blobs[i % blobs.length]
    // titik di dalam bola, condong ke permukaan supaya siluet penuh
    const u = r() * 2 - 1
    const a = r() * Math.PI * 2
    const rr = br * (0.55 + 0.45 * Math.sqrt(r()))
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
      // inti mahkota padat (gelap) supaya mahkota tidak tembus pandang di sela kartu
      for (const [bc, br] of blobs) cores.push({ m: new THREE.Matrix4().compose(bc.clone().applyMatrix4(base), tmpQ.identity(), tmpS.setScalar(br * 0.78 * t.s)), c: new THREE.Color(LEAF_COLORS[t.kind][0]).multiplyScalar(0.68) })
      const wc = center.clone().applyMatrix4(base)
      const pal = LEAF_COLORS[t.kind]
      const rr = rng(t.x * 3.3 + t.z * 1.9 + 0.5)
      for (const cd of cards) {
        tmpP.copy(cd.p).applyMatrix4(base)
        tmpQ.setFromEuler(tmpE.set(rr() * Math.PI, rr() * Math.PI * 2, rr() * Math.PI))
        const m = new THREE.Matrix4().compose(tmpP.clone(), tmpQ.clone(), tmpS.setScalar(cd.s * t.s))
        // warna: dalam lebih gelap & dingin, tepi lebih terang
        const c = new THREE.Color(pal[Math.floor(rr() * pal.length)]).multiplyScalar(0.72 + cd.shade * 0.4)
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
    const m = new THREE.MeshToonMaterial({ map: leafTexture(), alphaTest: 0.5, side: THREE.DoubleSide, color: '#ffffff', gradientMap: toonSoft('#ffffff').gradientMap })
    m.userData.clean = true
    patchLeaves(m, uniforms, 0.06)
    return m
  }, [uniforms])
  const depthMat = useMemo(() => {
    const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafTexture(), alphaTest: 0.5, side: THREE.DoubleSide })
    return d
  }, [])
  const trunkMat = useMemo(() => {
    const m = new THREE.MeshToonMaterial({ color: '#8a6243', gradientMap: toon('#ffffff').gradientMap })
    return m
  }, [])
  const fruitMat = useMemo(() => new THREE.MeshToonMaterial({ color: '#ff7a5c', emissive: '#7a2010', emissiveIntensity: 0.2, gradientMap: toon('#ffffff').gradientMap }), [])

  const leafRef = useRef<THREE.InstancedMesh>(null)
  const trunkRef = useRef<THREE.InstancedMesh>(null)
  const fruitRef = useRef<THREE.InstancedMesh>(null)
  const coreRef = useRef<THREE.InstancedMesh>(null)
  const coreGeo = useMemo(() => new THREE.IcosahedronGeometry(1, 2), [])
  const coreMat = useMemo(() => {
    const m = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: toonSoft('#ffffff').gradientMap })
    m.userData.clean = true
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
  useFrame(({ clock }) => {
    uniforms.uTime.value = clock.elapsedTime
  })
  const fruitGeo = useMemo(() => new THREE.SphereGeometry(0.09, 8, 6), [])
  return (
    <group>
      <instancedMesh ref={trunkRef} args={[trunk(), trunkMat, data.trunks.length]} castShadow={shadows} receiveShadow />
      <instancedMesh ref={coreRef} args={[coreGeo, coreMat, data.cores.length]} castShadow={shadows} receiveShadow />
      <instancedMesh ref={leafRef} args={[leafGeo, leafMat, data.leaves.length]} castShadow={shadows && !TOUCH} receiveShadow customDepthMaterial={depthMat} />
      {data.fruits.length > 0 && <instancedMesh ref={fruitRef} args={[fruitGeo, fruitMat, data.fruits.length]} />}
    </group>
  )
}
