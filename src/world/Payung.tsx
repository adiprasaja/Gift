import * as THREE from 'three'
import { mergeTinted } from './batch'
import { toon } from './toon'

// Payung Putri (lemari Fase 5b, slot "bawa"): terbuka saat gerimis di luar rumah & saat dipilih di lemari.
// Semua potongan digabung jadi SATU mesh warna-verteks (material gabungan yang sudah ada) → +1 call (+1 bayangan),
// 0 program shader baru. Dibangun sekali, dipakai ulang (tidak pernah di-dispose: ukurannya tetap & kecil).
let cached: { geometry: THREE.BufferGeometry; material: THREE.Material } | null = null
function payung() {
  if (cached) return cached
  const parts: { geo: THREE.BufferGeometry; mat: THREE.Material; at: THREE.Matrix4 }[] = []
  const at = (x = 0, y = 0, z = 0) => new THREE.Matrix4().makeTranslation(x, y, z)
  const R = 0.52
  const N = 8
  // kanopi: 8 panel bergantian pink/krem, tepi bergelombang (scallop) — lathe per panel
  for (let i = 0; i < N; i++) {
    const pts = [new THREE.Vector2(0.001, 0.27), new THREE.Vector2(R * 0.3, 0.25), new THREE.Vector2(R * 0.62, 0.17), new THREE.Vector2(R * 0.88, 0.06), new THREE.Vector2(R, -0.03)]
    const g = new THREE.LatheGeometry(pts, 6, (i / N) * Math.PI * 2, (Math.PI * 2) / N)
    // tepi panel melengkung ke dalam di antara rusuk (scallop)
    const p = g.attributes.position as THREE.BufferAttribute
    for (let k = 0; k < p.count; k++) {
      const a = Math.atan2(p.getX(k), p.getZ(k)) - (i / N) * Math.PI * 2
      const u = ((a % ((Math.PI * 2) / N)) + (Math.PI * 2) / N) % ((Math.PI * 2) / N) / ((Math.PI * 2) / N)
      const r = Math.hypot(p.getX(k), p.getZ(k))
      const dip = Math.sin(u * Math.PI) * 0.035 * (r / R)
      p.setY(k, p.getY(k) + dip)
    }
    g.computeVertexNormals()
    parts.push({ geo: g, mat: toon(i % 2 ? '#fff3e4' : '#ff9cbc'), at: at() })
    // sisi dalam kanopi (terlihat dari kamera rendah): salinan dengan urutan segitiga dibalik, sedikit lebih rendah
    const under = g.clone()
    const idx = under.index!.array as Uint16Array | Uint32Array
    for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]]
    under.computeVertexNormals()
    parts.push({ geo: under, mat: toon(i % 2 ? '#f3e2cf' : '#f08aac'), at: at(0, -0.008, 0) })
  }
  // ujung atas, tangkai, gagang melengkung
  parts.push({ geo: new THREE.SphereGeometry(0.035, 8, 6), mat: toon('#e9b949'), at: at(0, 0.29, 0) })
  parts.push({ geo: new THREE.CylinderGeometry(0.012, 0.012, 1.08, 6), mat: toon('#8a5a3b'), at: at(0, -0.27, 0) })
  const hook = new THREE.TorusGeometry(0.05, 0.016, 6, 12, Math.PI)
  hook.rotateZ(Math.PI)
  parts.push({ geo: hook, mat: toon('#8a5a3b'), at: at(0.05, -0.8, 0) })
  cached = mergeTinted(parts)
  return cached
}

/** dipegang di tangan (prop `hold` Chibi): tangkai turun ke tangan, kanopi di atas kepala, miring sedikit ke belakang */
export function Payung() {
  const p = payung()
  return <mesh geometry={p.geometry} material={p.material} position={[0, 1.08, -0.1]} rotation={[-0.3, 0, -0.1]} castShadow />
}
