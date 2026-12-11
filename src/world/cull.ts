import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useRef, type RefObject } from 'react'
import * as THREE from 'three'

// Culling per-instance (iter5). InstancedMesh hanya dibuang sebagai satu kesatuan, jadi 70 pohon di
// belakang kamera tetap diproses GPU (dua kali: gambar + bayangan). Di sini instance yang tidak mungkin
// terlihat dibuang dari daftar: tetap SATU draw call, tetapi hanya segitiga yang perlu yang dikirim.
// Daftar hanya disusun ulang kalau kamera bergerak/berputar cukup jauh dan isinya memang berubah.

export interface CullOpts {
  /** bantalan (m) di luar pandangan kamera. Benda pembuat bayangan perlu ±5 supaya bayangannya tidak hilang */
  pad?: number
  /** jarak terjauh yang masih digambar (m) */
  far?: number
}

interface Full {
  mesh: THREE.InstancedMesh
  n: number
  attrs: { live: THREE.InstancedBufferAttribute; all: Float32Array }[]
  ball: Float32Array // x, y, z, jari-jari tiap instance (ruang dunia)
  shown: Int32Array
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
  return { mesh, n, ball, shown: new Int32Array(n).fill(-1), attrs: live.map((a) => ({ live: a, all: new Float32Array(a.array) })) }
}

const frustum = new THREE.Frustum()
let next = new Int32Array(4096)
function apply(f: Full, eye: THREE.Vector3, pad: number, far: number) {
  if (next.length < f.n) next = new Int32Array(f.n)
  let k = 0
  for (let i = 0; i < f.n; i++) {
    const x = f.ball[i * 4]
    const y = f.ball[i * 4 + 1]
    const z = f.ball[i * 4 + 2]
    const r = f.ball[i * 4 + 3]
    if (far < Infinity && Math.hypot(x - eye.x, z - eye.z) - r > far) continue
    let inside = true
    for (let p = 0; p < 6 && inside; p++) {
      const pl = frustum.planes[p]
      inside = pl.normal.x * x + pl.normal.y * y + pl.normal.z * z + pl.constant > -(r + pad)
    }
    if (inside) next[k++] = i
  }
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
export function useCull(refs: RefObject<THREE.InstancedMesh | null>[], rev: unknown, { pad = 1, far = Infinity }: CullOpts = {}) {
  const full = useRef<Full[]>([])
  const last = useRef({ p: new THREE.Vector3(1e9, 0, 0), q: new THREE.Quaternion(), fov: 0 })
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
      }
    }
    // refs = daftar ref tetap; rev mewakili isinya
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rev])
  // (prioritas 0 seperti yang lain: prioritas > 0 mematikan render otomatis R3F di mode ringan. Daftar bisa
  // tertinggal satu frame dari kamera; tertutup oleh `pad`)
  useFrame(({ camera }) => {
    const L = last.current
    const cam = camera as THREE.PerspectiveCamera
    if (L.p.distanceToSquared(cam.position) < 0.04 && Math.abs(L.q.dot(cam.quaternion)) > 0.99995 && Math.abs(L.fov - cam.fov) < 0.5) return
    L.p.copy(cam.position)
    L.q.copy(cam.quaternion)
    L.fov = cam.fov
    cam.updateMatrixWorld()
    frustum.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    for (const f of full.current) apply(f, cam.position, pad, far)
  })
}
