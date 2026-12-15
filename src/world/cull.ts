import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { HOOKS } from '../hooks'

// Culling per-instance (iter5). InstancedMesh hanya dibuang sebagai satu kesatuan, jadi 70 pohon di
// belakang kamera tetap diproses GPU (dua kali: gambar + bayangan). Di sini instance yang tidak mungkin
// terlihat dibuang dari daftar: tetap SATU draw call, tetapi hanya segitiga yang perlu yang dikirim.
// Daftar hanya disusun ulang kalau kamera bergerak/berputar cukup jauh dan isinya memang berubah.

export interface CullOpts {
  /** bantalan (m) di luar pandangan kamera. Benda pembuat bayangan perlu ±5 supaya bayangannya tidak hilang */
  pad?: number
  /** jarak terjauh yang masih digambar (m) */
  far?: number
  /** grafik-ringan (LOD jarak): instance yang lebih DEKAT dari ini (m, tepi bola) tidak digambar — pasangan dari
   *  mesh detail-tinggi ber-`far` sama, jadi tiap instance digambar tepat oleh salah satunya */
  near?: number
  /** culling baru Fase 4 (rumput): dimatikan oleh perfOpt.on=false untuk uji A/B */
  fase4?: boolean
}

/** saklar uji A/B optimasi perf malam Fase 4 (hanya diubah lewat hook tes window.__perfOpt) */
export const perfOpt = { on: true }
const reapply = new Set<() => void>()
if (HOOKS)
  Object.assign(window, {
    __perfOpt: (on: boolean) => {
      perfOpt.on = on
      for (const f of reapply) f()
    },
  })

interface Full {
  mesh: THREE.InstancedMesh
  n: number
  attrs: { live: THREE.InstancedBufferAttribute; all: Float32Array }[]
  ball: Float32Array // x, y, z, jari-jari tiap instance (ruang dunia)
  shown: Int32Array
  k: number // instance yang digambar di layar
  kS: number // dari jumlah itu, berapa yang (di urutan depan) masuk kotak kamera bayangan
}

// Fase 4 (perf malam): kamera bayangan matahari/bulan (diisi Sun di Stage.tsx). Daftar instance diurutkan:
// [masuk kotak bayangan][sisanya]. Pass bayangan hanya menggambar bagian depan (mesh.count = kS selama
// shadowMap.render) — instance di luar kotak ortografis bayangan memang tidak bisa menulis satu texel pun,
// jadi peta bayangannya identik; layar tetap menggambar seluruh daftar seperti sebelumnya.
export const shadowView: { cam: THREE.OrthographicCamera | null } = { cam: null }

/**
 * Grafik-ringan: di desa tokoh & kucing (benda yang selalu bergerak) TIDAK masuk peta bayangan, supaya peta
 * bayangan benda diam bisa di-cache (Stage Sun). Gantinya bayangan kontak berarah (Chibi Blob) yang membaca
 * arah jatuh bayangan (x,z, satuan), panjang per meter tinggi (len) & kekuatan cahaya (k) dari sini.
 * on=false (ruangan / uji A/B) = cara lama: tokoh membuat bayangan di peta, kontak bulat.
 */
export const sunShadow = { on: false, x: -0.6, z: -0.5, len: 0.8, k: 1 }
/** akar tokoh/kucing; semua mesh di bawahnya dikeluarkan dari peta bayangan selama sunShadow.on */
export const DYN_CASTERS = new Set<THREE.Object3D>()
const SHADOW_PAD = 2.5 // m: kotak bayangan bergeser sedikit tiap frame mengikuti pemain/kamera
const sFrustum = new THREE.Frustum()
const sLast = new THREE.Matrix4()
let sKey = 0 // naik tiap kali kotak bayangan berubah
let sFrame = -1
function shadowFrustum(frame: number) {
  const c = shadowView.cam
  if (!c) return null
  if (frame !== sFrame) {
    sFrame = frame
    M.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
    let moved = false
    for (let i = 0; i < 16 && !moved; i++) moved = Math.abs(M.elements[i] - sLast.elements[i]) > 1e-4
    if (moved) {
      sLast.copy(M)
      sFrustum.setFromProjectionMatrix(M)
      sKey++
    }
  }
  return sFrustum
}

const V = new THREE.Vector3()
const M = new THREE.Matrix4()
const S = new THREE.Vector3()
function snapshot(mesh: THREE.InstancedMesh): Full {
  const n = mesh.instanceMatrix.count
  const g = mesh.geometry
  if (!g.boundingSphere) g.computeBoundingSphere()
  const bs = g.boundingSphere!
  mesh.updateWorldMatrix(true, false)
  const ball = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    mesh.getMatrixAt(i, M)
    M.premultiply(mesh.matrixWorld)
    V.copy(bs.center).applyMatrix4(M).toArray(ball, i * 4)
    S.setFromMatrixScale(M)
    ball[i * 4 + 3] = bs.radius * Math.max(S.x, S.y, S.z)
  }
  const live = [mesh.instanceMatrix, mesh.instanceColor, ...Object.values(g.attributes)].filter((a): a is THREE.InstancedBufferAttribute => !!a && (a as THREE.InstancedBufferAttribute).isInstancedBufferAttribute)
  const f: Full = { mesh, n, ball, shown: new Int32Array(n).fill(-1), attrs: live.map((a) => ({ live: a, all: new Float32Array(a.array) })), k: n, kS: n }
  mesh.onBeforeShadow = () => {
    mesh.count = f.kS
  }
  mesh.onAfterShadow = () => {
    mesh.count = f.k
  }
  return f
}

const inFrustum = (fr: THREE.Frustum, x: number, y: number, z: number, r: number) => {
  for (let p = 0; p < 6; p++) {
    const pl = fr.planes[p]
    if (pl.normal.x * x + pl.normal.y * y + pl.normal.z * z + pl.constant <= -r) return false
  }
  return true
}

const frustum = new THREE.Frustum()
let next = new Int32Array(4096)
let rest = new Int32Array(4096)
function apply(f: Full, eye: THREE.Vector3, pad: number, far: number, sh: THREE.Frustum | null, near = 0) {
  if (next.length < f.n) {
    next = new Int32Array(f.n)
    rest = new Int32Array(f.n)
  }
  const split = !!sh && f.mesh.castShadow && perfOpt.on
  let k = 0
  let kr = 0
  for (let i = 0; i < f.n; i++) {
    const x = f.ball[i * 4]
    const y = f.ball[i * 4 + 1]
    const z = f.ball[i * 4 + 2]
    const r = f.ball[i * 4 + 3]
    if (far < Infinity && Math.hypot(x - eye.x, z - eye.z) - r > far) continue
    if (near > 0 && Math.hypot(x - eye.x, z - eye.z) - r <= near) continue
    if (!inFrustum(frustum, x, y, z, r + pad)) continue
    if (!split || inFrustum(sh!, x, y, z, r + SHADOW_PAD)) next[k++] = i
    else rest[kr++] = i
  }
  const kS = k
  for (let j = 0; j < kr; j++) next[k++] = rest[j]
  f.k = k
  f.kS = kS
  let same = f.mesh.count === k
  for (let j = 0; j < k && same; j++) same = f.shown[j] === next[j]
  if (same) return
  for (const { live, all } of f.attrs) {
    const s = live.itemSize
    const out = live.array as Float32Array
    for (let j = 0; j < k; j++) {
      if (f.shown[j] === next[j]) continue
      const o = next[j] * s
      for (let c = 0; c < s; c++) out[j * s + c] = all[o + c]
    }
    live.needsUpdate = true
  }
  f.shown.set(next.subarray(0, k))
  f.shown.fill(-1, k)
  f.mesh.count = k
  f.mesh.visible = k > 0
}

/** dipanggil di komponen yang mengisi InstancedMesh; `rev` = data sumber (efek pengisian harus ditulis LEBIH DULU) */
export function useCull(refs: RefObject<THREE.InstancedMesh | null>[], rev: unknown, { pad = 1, far = Infinity, near = 0, fase4 = false }: CullOpts = {}) {
  const full = useRef<Full[]>([])
  const last = useRef({ p: new THREE.Vector3(1e9, 0, 0), q: new THREE.Quaternion(), fov: 0, sKey: -1 })
  useLayoutEffect(() => {
    full.current = refs.flatMap((r) => (r.current ? [snapshot(r.current)] : []))
    last.current.p.set(1e9, 0, 0)
    const list = full.current
    return () => {
      // kembalikan daftar lengkap (komponen bisa mengisi ulang mesh yang sama)
      for (const f of list) {
        for (const { live, all } of f.attrs) (live.array as Float32Array).set(all)
        f.mesh.count = f.n
        f.mesh.visible = true
        f.mesh.onBeforeShadow = () => {}
        f.mesh.onAfterShadow = () => {}
      }
    }
    // refs = daftar ref tetap; rev mewakili isinya
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rev])
  // (prioritas 0 seperti yang lain: prioritas > 0 mematikan render otomatis R3F di mode ringan. Daftar bisa
  // tertinggal satu frame dari kamera; tertutup oleh `pad`)
  const camRef = useRef<THREE.Camera | null>(null)
  const run = (cam: THREE.Camera) => {
    cam.updateMatrixWorld()
    frustum.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    const off = fase4 && !perfOpt.on
    const sh = sFrame >= 0 ? sFrustum : null
    for (const f of full.current) apply(f, cam.position, off ? 1e6 : pad, off ? Infinity : far, sh && shadowView.cam ? sh : null, near)
  }
  const runRef = useRef(run)
  runRef.current = run
  useLayoutEffect(() => {
    if (!HOOKS) return
    const f = () => camRef.current && runRef.current(camRef.current)
    reapply.add(f)
    return () => void reapply.delete(f)
  }, [])
  useFrame(({ camera, clock }) => {
    const L = last.current
    const cam = camera as THREE.PerspectiveCamera
    camRef.current = cam
    shadowFrustum(clock.elapsedTime)
    if (L.p.distanceToSquared(cam.position) < 0.04 && Math.abs(L.q.dot(cam.quaternion)) > 0.99995 && Math.abs(L.fov - cam.fov) < 0.5 && L.sKey === sKey) return
    L.p.copy(cam.position)
    L.q.copy(cam.quaternion)
    L.fov = cam.fov
    L.sKey = sKey
    run(cam)
  })
}
