import * as THREE from 'three'
import { mergeTinted } from './batch'
import { toon } from './toon'

// Fase 3: pembangun benda kecil dari bentuk dasar (kotak, tabung, bola, donat, kerucut),
// digabung jadi SATU mesh warna-verteks (lihat batch.mergeParts). Bentuk sengaja bulat & sederhana
// supaya cocok dengan gaya cel anime yang ada (garis tepi & shading toon yang sama dengan perabot lain).

export type Shape =
  | ['box', number, number, number]
  | ['cyl', number, number, number, number?] // atas, bawah, tinggi, segmen
  | ['ball', number, number?] // jari-jari, segmen
  | ['torus', number, number]
  | ['cone', number, number, number?]
export interface Part {
  s: Shape
  c: string // warna
  p: [number, number, number]
  r?: [number, number, number]
  k?: [number, number, number] // skala
}

const geos = new Map<string, THREE.BufferGeometry>()
function geoOf(s: Shape): THREE.BufferGeometry {
  const key = s.join(',')
  let g = geos.get(key)
  if (g) return g
  switch (s[0]) {
    case 'box':
      g = new THREE.BoxGeometry(s[1], s[2], s[3])
      break
    case 'cyl':
      g = new THREE.CylinderGeometry(s[1], s[2], s[3], s[4] ?? 16)
      break
    case 'ball':
      g = new THREE.SphereGeometry(s[1], s[2] ?? 12, Math.max(6, Math.round((s[2] ?? 12) * 0.7)))
      break
    case 'torus':
      g = new THREE.TorusGeometry(s[1], s[2], 8, 20)
      break
    case 'cone':
      g = new THREE.ConeGeometry(s[1], s[2], s[3] ?? 12)
      break
  }
  // atribut sama untuk semua (mergeSources menyalin posisi/normal saja + warna)
  geos.set(key, g)
  return g
}

const m4 = new THREE.Matrix4()
const q = new THREE.Quaternion()
const e = new THREE.Euler()
const v = new THREE.Vector3()
const k = new THREE.Vector3()
/** gabungkan potongan (koordinat lokal) + geser seluruhnya ke `at` dengan rotasi y `ry` */
export function build(parts: Part[], at: [number, number, number] = [0, 0, 0], ry = 0) {
  const root = new THREE.Matrix4().makeRotationY(ry).setPosition(at[0], at[1], at[2])
  return parts.map((p) => {
    e.set(...(p.r ?? [0, 0, 0]))
    q.setFromEuler(e)
    v.set(...p.p)
    k.set(...(p.k ?? [1, 1, 1]))
    m4.compose(v, q, k)
    return { geo: geoOf(p.s), mat: toon(p.c), at: root.clone().multiply(m4) }
  })
}
export function mergeAll(list: ReturnType<typeof build>[]) {
  const flat = list.flat()
  if (!flat.length) return null
  return mergeTinted(flat)
}
