import * as THREE from 'three'
import type { WearId } from '../bond'
import { Bag, ball, M, type CatPart } from './catModel'

// Aksesori kucing (hadiah bond). Asal koordinat = pusat kepala, sama dengan catModel: puncak kepala
// ada di y ±0.16, telinga di x ±0.112. Satu mesh berwarna per-verteks + garis tepi, gaya cel yang sama.

const TOP = 0.15

function blossom(B: Bag, at: [number, number, number], r: number, petal: string, tilt = 0) {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    B.add(ball(1, 10), petal, M([at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r, at[2]], [0, tilt, 0], [r * 0.78, r * 0.78, r * 0.5]), true)
  }
  B.add(ball(1, 10), '#ffcf4d', M([at[0] + Math.sin(tilt) * r * 0.4, at[1], at[2] + r * 0.42], [0, tilt, 0], r * 0.6))
}

const BUILD: Partial<Record<WearId, (B: Bag) => void>> = {
  // pita merah di pangkal telinga kanan
  pita: (B) => {
    const p: [number, number, number] = [0.1, 0.15, 0.085]
    for (const sx of [-1, 1]) B.add(new THREE.ConeGeometry(0.04, 0.07, 12), '#e0324b', M([p[0] + 0.036 * sx, p[1] + 0.008 * sx, p[2]], [0, 0, (Math.PI / 2) * sx + 0.2], [1, 1, 0.55]), true)
    B.add(ball(0.019, 12), '#ff8496', M([p[0], p[1], p[2] + 0.008]), true)
  },
  koki: (B) => {
    B.add(new THREE.CylinderGeometry(0.066, 0.07, 0.06, 20), '#fff6e6', M([0, TOP + 0.025, 0]), true)
    for (const [x, z, r] of [[0, 0, 0.062], [0.045, 0.02, 0.05], [-0.045, 0.02, 0.05], [0, -0.045, 0.05], [0, 0.045, 0.047]]) B.add(ball(r, 14), '#fffdf7', M([x, TOP + 0.088 + (x === 0 && z === 0 ? 0.018 : 0), z]), true)
    B.add(new THREE.CylinderGeometry(0.0715, 0.0715, 0.013, 20, 1, true), '#e07a5f', M([0, TOP + 0.008, 0]))
  },
  mahkota: (B) => {
    B.add(new THREE.CylinderGeometry(0.074, 0.066, 0.04, 20), '#f2b632', M([0, TOP + 0.02, 0]), true)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      const [x, z] = [Math.sin(a) * 0.062, Math.cos(a) * 0.062]
      B.add(new THREE.ConeGeometry(0.02, 0.052, 8), '#ffcf4d', M([x, TOP + 0.06, z]), true)
      B.add(ball(0.0095, 8), '#fff3c4', M([x * 1.03, TOP + 0.089, z * 1.03]))
      B.add(ball(0.0095, 8), i % 2 ? '#4d9fe0' : '#e0324b', M([Math.sin(a) * 0.071, TOP + 0.02, Math.cos(a) * 0.071]))
    }
  },
  bunga: (B) => blossom(B, [-0.1, 0.15, 0.085], 0.027, '#ff9cbc', -0.3),
  pesta: (B) => {
    B.add(new THREE.ConeGeometry(0.062, 0.15, 20), '#8f7ae0', M([0, TOP + 0.07, 0]), true)
    for (const [y, r] of [[0.022, 0.0535], [0.066, 0.036]]) B.add(new THREE.CylinderGeometry(r - 0.004, r + 0.004, 0.015, 20, 1, true), '#ffd76a', M([0, TOP + y, 0]))
    B.add(ball(0.024, 12), '#ff8fab', M([0, TOP + 0.15, 0]), true)
  },
  rangkai: (B) => {
    const C = ['#ff9cbc', '#fff6e6', '#b9a2f2', '#ffd76a']
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2
      blossom(B, [Math.sin(a) * 0.088, TOP + 0.004 + Math.cos(a) * -0.006, Math.cos(a) * 0.085 + 0.004], 0.0165, C[i % 4], a)
      const b = a + Math.PI / 9
      B.add(ball(1, 8), '#6aa85c', M([Math.sin(b) * 0.088, TOP - 0.004, Math.cos(b) * 0.085], [0, b, 0], [0.018, 0.01, 0.012]))
    }
  },
}

// --- Fase 5b: aksesori LEHER dari lemari. Leher kucing (catModel) = bola di y -0.115, z -0.035; kalung melingkar
// sedikit di bawahnya, miring ke depan mengikuti dagu. Tetap SATU mesh (+ garis tepi) di slot wear yang sama.
const NECK: [number, number, number] = [0, -0.14, -0.005]
function collar(B: Bag, color: string, tube: number, r = 0.104) {
  B.add(new THREE.TorusGeometry(r, tube, 8, 28), color, M(NECK, [Math.PI / 2 - 0.32, 0, 0], [1, 0.92, 1]), true)
}
Object.assign(BUILD, {
  lonceng: (B: Bag) => {
    collar(B, '#e0324b', 0.013)
    B.add(ball(0.024, 12), '#ffd166', M([0, NECK[1] - 0.045, NECK[2] + 0.1]), true)
    B.add(new THREE.CylinderGeometry(0.026, 0.026, 0.004, 12), '#c99a2e', M([0, NECK[1] - 0.045, NECK[2] + 0.1]))
    B.add(ball(0.006, 6), '#7a4a1a', M([0, NECK[1] - 0.06, NECK[2] + 0.122]))
  },
  syal: (B: Bag) => {
    collar(B, '#7fa7d9', 0.028, 0.1)
    // ujung syal menjuntai di depan-samping + rumbai krem
    B.add(new THREE.BoxGeometry(0.05, 0.085, 0.022), '#7fa7d9', M([0.045, NECK[1] - 0.07, NECK[2] + 0.095], [0.25, 0, 0.18]), true)
    for (const x of [-0.016, 0, 0.016]) B.add(new THREE.CylinderGeometry(0.004, 0.004, 0.022, 4), '#fff3e4', M([0.045 + x + 0.012, NECK[1] - 0.12, NECK[2] + 0.106], [0.25, 0, 0.18]))
    B.add(new THREE.TorusGeometry(0.1, 0.006, 4, 28), '#fff3e4', M([0, NECK[1] + 0.012, NECK[2]], [Math.PI / 2 - 0.32, 0, 0], [1.05, 0.97, 1.05]))
  },
  dasi: (B: Bag) => {
    collar(B, '#fff6e6', 0.009)
    const p: [number, number, number] = [0, NECK[1] - 0.035, NECK[2] + 0.108]
    for (const sx of [-1, 1]) B.add(new THREE.ConeGeometry(0.03, 0.06, 12), '#8f7ae0', M([p[0] + 0.03 * sx, p[1], p[2]], [0, 0, (Math.PI / 2) * sx], [1, 1, 0.55]), true)
    B.add(ball(0.015, 10), '#b9a2f2', M([p[0], p[1], p[2] + 0.006]), true)
  },
} satisfies Partial<Record<WearId, (B: Bag) => void>>)

const cache = new Map<WearId, CatPart>()
export function wearPart(id: WearId): CatPart {
  let p = cache.get(id)
  if (!p) {
    const B = new Bag()
    BUILD[id]?.(B)
    cache.set(id, (p = B.done()))
  }
  return p
}
