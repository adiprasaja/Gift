import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { BED, pickOf, SLOTS, SUNBED, TOWER, type DecorScene } from '../decor'
import { photoUrl, usePhotos } from '../photo'
import { useGame } from '../store'
import { LIVE } from './batch'
import { build, mergeAll, type Part } from './pieces'
import type { Scene } from './layout'

// C5: barang hias di titik tetap, satu mesh warna-verteks per adegan (+1 call bayangan).
// Koordinat dunia; rumah: lantai y=0, dinding kiri x≈-4.75, dinding kanan x≈4.75, layar di z≈-3.6.

type Pos = [number, number, number]
type Maker = (o: string) => Part[]

// ---- dalam rumah
const RUG: Record<string, [string, string, string, string]> = {
  merah: ['#8e4450', '#dcb878', '#a65a64', '#fff1d6'],
  sage: ['#5f7d5b', '#f1e3c2', '#7c9a72', '#fff6e0'],
  langit: ['#4f6c9e', '#f6e7b0', '#6f8fc2', '#fff8e6'],
  lavender: ['#76609f', '#ffe1ec', '#9a84c6', '#fff1f7'],
}
const rug: Maker = (o) => {
  const [a, b, c, d] = RUG[o] ?? RUG.merah
  const p: Part[] = [
    { s: ['box', 3.6, 0.025, 3.2], c: a, p: [0, 0.0125, 0] },
    { s: ['box', 3.3, 0.025, 2.9], c: b, p: [0, 0.0205, 0] },
    { s: ['box', 3.18, 0.025, 2.78], c: c, p: [0, 0.0265, 0] },
  ]
  for (let i = 0; i < 5; i++) p.push({ s: ['box', 0.22, 0.025, 0.22], c: d, p: [-1 + i * 0.5, 0.032, 0], r: [0, Math.PI / 4, 0] })
  for (const sz of [-1, 1]) for (let i = 0; i < 18; i++) p.push({ s: ['box', 0.04, 0.012, 0.14], c: d, p: [-1.7 + i * 0.2, 0.006, sz * 1.66] })
  return p
}
const BED_AT: Pos = [BED.x, 0, BED.z]
const bed: Maker = (o) => {
  switch (o) {
    case 'rotan':
      return [
        { s: ['cyl', 0.42, 0.36, 0.2, 16], c: '#c99a5b', p: [0, 0.1, 0] },
        { s: ['cyl', 0.36, 0.36, 0.05, 16], c: '#fff1d6', p: [0, 0.2, 0] },
        { s: ['torus', 0.41, 0.04], c: '#a8743f', p: [0, 0.2, 0], r: [Math.PI / 2, 0, 0] },
      ]
    case 'awan':
      return [
        { s: ['cyl', 0.36, 0.38, 0.08, 16], c: '#e8f1ff', p: [0, 0.04, 0] },
        ...[0, 1, 2, 3, 4, 5].map((i): Part => ({ s: ['ball', 0.15, 10], c: i % 2 ? '#d6e6ff' : '#f4f8ff', p: [Math.cos(i * 1.05) * 0.34, 0.12, Math.sin(i * 1.05) * 0.34], k: [1, 0.7, 1] })),
      ]
    case 'tenda':
      return [
        { s: ['cyl', 0.4, 0.4, 0.05, 16], c: '#fff1d6', p: [0, 0.025, 0] },
        { s: ['box', 0.04, 0.66, 0.78], c: '#ffd166', p: [-0.2, 0.3, 0], r: [0, 0, -0.55] },
        { s: ['box', 0.04, 0.66, 0.78], c: '#ff8fab', p: [0.2, 0.3, 0], r: [0, 0, 0.55] },
        { s: ['ball', 0.05, 8], c: '#ff5b7f', p: [0, 0.6, 0.3] },
      ]
    default:
      return [
        { s: ['torus', 0.36, 0.11], c: '#ffb3c7', p: [0, 0.07, 0], r: [Math.PI / 2, 0, 0] },
        { s: ['cyl', 0.34, 0.34, 0.06, 24], c: '#fff1f5', p: [0, 0.04, 0] },
        { s: ['ball', 0.07, 10], c: '#ff5b7f', p: [0.48, 0.07, 0.2] },
      ]
  }
}
const TOWER_AT: Pos = [TOWER.x, 0, TOWER.z]
const tower: Maker = (o) => {
  if (o === 'kosong') return []
  const [base, post, plat, soft] = o === 'pastel' ? ['#ffc8dd', '#fff1e6', '#bde0fe', '#ffafcc'] : ['#b07a4f', '#f2d7b0', '#b07a4f', '#fff1d6']
  return [
    { s: ['box', 0.62, 0.06, 0.62], c: base, p: [0, 0.03, 0] },
    { s: ['cyl', 0.08, 0.08, 1.1, 10], c: post, p: [0, 0.58, 0] },
    { s: ['cyl', 0.06, 0.06, 0.5, 8], c: post, p: [0.2, 0.3, 0.18] },
    { s: ['cyl', 0.27, 0.27, 0.05, 16], c: plat, p: [0.12, 0.56, 0.1] },
    { s: ['cyl', 0.32, 0.32, 0.06, 18], c: plat, p: [0, 1.12, 0] },
    { s: ['torus', 0.26, 0.06], c: soft, p: [0, 1.16, 0], r: [Math.PI / 2, 0, 0] },
    { s: ['cyl', 0.008, 0.008, 0.3, 4], c: '#8a5a3b', p: [0.27, 0.42, 0.23] },
    { s: ['ball', 0.06, 8], c: '#ff5b7f', p: [0.27, 0.26, 0.23] },
  ]
}
const CUSH: Record<string, [string, string]> = { cerah: ['#ffd166', '#bfe6ff'], permen: ['#ffafcc', '#b8f2c9'], senja: ['#ffb38a', '#cdb4db'] }
const cushions: Maker = (o) => {
  const [a, b] = CUSH[o] ?? CUSH.cerah
  return [
    { s: ['ball', 0.3, 14], c: a, p: [-1.55, 0.1, -0.45], k: [1, 0.45, 1] },
    { s: ['ball', 0.3, 14], c: b, p: [1.55, 0.1, -0.4], k: [1, 0.45, 1] },
  ]
}
const garland: Maker = (o) => {
  if (o === 'kosong') return []
  const c = o === 'daun' ? ['#7ccf6c', '#5fb35a'] : o === 'bintang' ? ['#ffd166', '#ffe9a8'] : ['#ff8fab', '#ffc2d4']
  const p: Part[] = []
  const N = 13
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1)
    const z = -2.7 + t * 4.2
    const y = 3.3 - Math.sin(t * Math.PI * 3) ** 2 * 0.16
    const k: [number, number, number] = o === 'daun' ? [0.5, 1, 1.5] : o === 'bintang' ? [0.5, 1, 1] : [0.5, 1.1, 1]
    p.push({ s: ['ball', 0.075, 8], c: c[i % 2], p: [-4.6, y - 0.06, z], k })
    if (o === 'hati') p.push({ s: ['ball', 0.06, 8], c: c[i % 2], p: [-4.6, y - 0.01, z + 0.05], k: [0.5, 1, 1] }, { s: ['ball', 0.06, 8], c: c[i % 2], p: [-4.6, y - 0.01, z - 0.05], k: [0.5, 1, 1] })
    if (i < N - 1) p.push({ s: ['box', 0.01, 0.01, 4.2 / (N - 1)], c: '#f4f1ea', p: [-4.61, y + 0.02, z + 2.1 / (N - 1)] })
  }
  return p
}
const PLANT_AT: Pos = [2.95, 0, -2.6]
const plant: Maker = (o) => {
  if (o === 'kosong') return []
  const pot: Part[] = [
    { s: ['cyl', 0.2, 0.15, 0.34, 12], c: '#e9876b', p: [0, 0.17, 0] },
    { s: ['cyl', 0.18, 0.18, 0.03, 12], c: '#6b4a32', p: [0, 0.33, 0] },
  ]
  if (o === 'matahari')
    return [
      ...pot,
      ...[-0.07, 0.06, 0].map((x, i): Part => ({ s: ['cyl', 0.012, 0.012, 0.5 + i * 0.12, 5], c: '#5fa84a', p: [x, 0.58 + i * 0.06, i === 2 ? -0.05 : 0] })),
      ...[-0.07, 0.06, 0].map((x, i): Part => ({ s: ['cyl', 0.11, 0.11, 0.025, 12], c: '#ffcf3f', p: [x, 0.84 + i * 0.12, (i === 2 ? -0.05 : 0) + 0.03], r: [Math.PI / 2 - 0.3, 0, 0] })),
      ...[-0.07, 0.06, 0].map((x, i): Part => ({ s: ['cyl', 0.045, 0.045, 0.03, 10], c: '#7a4a2a', p: [x, 0.84 + i * 0.12, (i === 2 ? -0.05 : 0) + 0.045], r: [Math.PI / 2 - 0.3, 0, 0] })),
      { s: ['ball', 0.08, 8], c: '#6fae49', p: [0.1, 0.5, 0.04], k: [1, 0.5, 1.4] },
    ]
  if (o === 'lemon')
    return [
      ...pot,
      { s: ['cyl', 0.025, 0.03, 0.4, 6], c: '#8a5a3b', p: [0, 0.52, 0] },
      { s: ['ball', 0.26, 12], c: '#5fb35a', p: [0, 0.86, 0] },
      { s: ['ball', 0.18, 10], c: '#7ccf6c', p: [0.12, 0.98, 0.06] },
      ...[0, 1, 2, 3, 4].map((i): Part => ({ s: ['ball', 0.045, 8], c: '#ffe066', p: [Math.cos(i * 1.3) * 0.24, 0.8 + (i % 3) * 0.08, Math.sin(i * 1.3) * 0.24 + 0.04] })),
    ]
  return [
    ...pot,
    { s: ['cyl', 0.1, 0.12, 0.42, 10], c: '#7cb37a', p: [0, 0.54, 0] },
    { s: ['ball', 0.1, 10], c: '#7cb37a', p: [0, 0.75, 0] },
    { s: ['cyl', 0.05, 0.06, 0.2, 8], c: '#7cb37a', p: [0.13, 0.55, 0], r: [0, 0, -0.6] },
    { s: ['ball', 0.05, 8], c: '#ff8fab', p: [0, 0.85, 0] },
    { s: ['ball', 0.04, 8], c: '#ffd6e0', p: [0.2, 0.64, 0] },
  ]
}
const TOY_AT: Pos = [-2.95, 0, 2.65]
const toy: Maker = (o) => {
  switch (o) {
    case 'benang':
      return [
        { s: ['ball', 0.1, 12], c: '#ff8fab', p: [0, 0.1, 0] },
        { s: ['torus', 0.1, 0.012], c: '#ff6b8a', p: [0, 0.1, 0], r: [0.6, 0.3, 0] },
        { s: ['cyl', 0.008, 0.008, 0.4, 4], c: '#ff8fab', p: [0.22, 0.005, 0.05], r: [0, 0.3, Math.PI / 2] },
      ]
    case 'tikus':
      return [
        { s: ['ball', 0.08, 10], c: '#c9c2d6', p: [0, 0.07, 0], k: [1, 0.8, 1.5] },
        { s: ['ball', 0.035, 8], c: '#ffc2d4', p: [0.05, 0.13, 0.08] },
        { s: ['ball', 0.035, 8], c: '#ffc2d4', p: [-0.05, 0.13, 0.08] },
        { s: ['cyl', 0.008, 0.008, 0.22, 4], c: '#ff8fab', p: [0, 0.04, -0.2], r: [Math.PI / 2, 0, 0] },
      ]
    case 'terowongan':
      return [
        { s: ['torus', 0.2, 0.035], c: '#5fa8d3', p: [0, 0.2, 0.36], r: [0, 0, 0] },
        { s: ['torus', 0.2, 0.035], c: '#5fa8d3', p: [0, 0.2, -0.36], r: [0, 0, 0] },
        { s: ['torus', 0.2, 0.03], c: '#8ecae6', p: [0, 0.2, 0.12] },
        { s: ['torus', 0.2, 0.03], c: '#8ecae6', p: [0, 0.2, -0.12] },
        { s: ['box', 0.02, 0.02, 0.74], c: '#8ecae6', p: [0.2, 0.2, 0] },
        { s: ['box', 0.02, 0.02, 0.74], c: '#8ecae6', p: [-0.2, 0.2, 0] },
        { s: ['box', 0.02, 0.02, 0.74], c: '#8ecae6', p: [0, 0.4, 0] },
      ]
    case 'kardus':
      // Fase 5b: kardus terbuka (kucing suka masuk), empat tutup miring + selotip
      return [
        { s: ['box', 0.56, 0.3, 0.44], c: '#c9995f', p: [0, 0.15, 0] },
        { s: ['box', 0.5, 0.02, 0.38], c: '#8a6440', p: [0, 0.295, 0] },
        { s: ['box', 0.56, 0.015, 0.2], c: '#d6a86c', p: [0, 0.33, 0.3], r: [0.9, 0, 0] },
        { s: ['box', 0.56, 0.015, 0.2], c: '#d6a86c', p: [0, 0.33, -0.3], r: [-0.9, 0, 0] },
        { s: ['box', 0.2, 0.015, 0.44], c: '#d6a86c', p: [0.36, 0.33, 0], r: [0, 0, -0.9] },
        { s: ['box', 0.2, 0.015, 0.44], c: '#d6a86c', p: [-0.36, 0.33, 0], r: [0, 0, 0.9] },
        { s: ['box', 0.08, 0.31, 0.005], c: '#efe1c4', p: [0, 0.15, 0.222] },
      ]
    default:
      return []
  }
}
const SHELF_AT: Pos = [4.6, 1.55, 0.15]
const shelf: Maker = (o) => {
  if (o === 'kosong') return []
  const p: Part[] = [
    { s: ['box', 0.24, 0.04, 0.9], c: '#c48d62', p: [-0.1, 0, 0] },
    { s: ['box', 0.03, 0.16, 0.04], c: '#8a5a3b', p: [0.02, -0.09, -0.35] },
    { s: ['box', 0.03, 0.16, 0.04], c: '#8a5a3b', p: [0.02, -0.09, 0.35] },
  ]
  if (o === 'buku')
    ['#8ecae6', '#ff8fab', '#ffd166', '#b8f2c9', '#cdb4db'].forEach((c, i) => p.push({ s: ['box', 0.16, 0.2 + (i % 2) * 0.04, 0.05], c, p: [-0.1, 0.12 + (i % 2) * 0.02, -0.32 + i * 0.065], r: [i === 4 ? 0.3 : 0, 0, 0] }))
  if (o === 'buku') p.push({ s: ['ball', 0.07, 10], c: '#e9876b', p: [-0.1, 0.1, 0.2] }, { s: ['ball', 0.08, 8], c: '#6fae49', p: [-0.1, 0.2, 0.2] })
  if (o === 'pot')
    for (let i = 0; i < 3; i++) p.push({ s: ['cyl', 0.07, 0.055, 0.12, 10], c: '#e9876b', p: [-0.1, 0.08, -0.28 + i * 0.28] }, { s: ['ball', 0.08, 8], c: i % 2 ? '#5fb35a' : '#7ccf6c', p: [-0.1, 0.18, -0.28 + i * 0.28] }, { s: ['ball', 0.05, 8], c: '#7ccf6c', p: [-0.1, 0.06, -0.28 + i * 0.28 + 0.07], k: [1, 2, 1] })
  if (o === 'kerang')
    for (let i = 0; i < 4; i++) p.push({ s: ['cone', 0.06, 0.1, 6], c: i % 2 ? '#ffb3c7' : '#fff1d6', p: [-0.1, 0.07, -0.3 + i * 0.2], r: [0, i, 0] }, { s: ['ball', 0.035, 8], c: '#ffe9a8', p: [-0.08, 0.04, -0.2 + i * 0.2] })
  return p
}

// ---- taman depan rumah (desa). Rumah: pintu di z≈-4.9, tiang teras ±0.8, jalan utama x ∈ ±0.85.
const CHAIR_AT: Pos = [-2.45, 0, -3.25]
const chair: Maker = (o) => {
  if (o === 'bangku')
    return [
      { s: ['box', 1.1, 0.07, 0.42], c: '#b07a4f', p: [0, 0.42, 0] },
      { s: ['box', 1.1, 0.32, 0.05], c: '#b07a4f', p: [0, 0.68, -0.2], r: [-0.12, 0, 0] },
      ...[-0.48, 0.48].flatMap((x): Part[] => [
        { s: ['box', 0.06, 0.42, 0.06], c: '#8a5a3b', p: [x, 0.21, 0.15] },
        { s: ['box', 0.06, 0.7, 0.06], c: '#8a5a3b', p: [x, 0.35, -0.18] },
      ]),
    ]
  if (o === 'goyang')
    return [
      { s: ['box', 0.55, 0.06, 0.5], c: '#c48d62', p: [0, 0.42, 0] },
      { s: ['box', 0.5, 0.08, 0.44], c: '#ffd6a5', p: [0, 0.48, 0.01] },
      { s: ['box', 0.55, 0.62, 0.05], c: '#c48d62', p: [0, 0.78, -0.24], r: [-0.2, 0, 0] },
      ...[-0.25, 0.25].flatMap((x): Part[] => [
        { s: ['box', 0.04, 0.4, 0.04], c: '#8a5a3b', p: [x, 0.22, 0.15] },
        { s: ['box', 0.04, 0.4, 0.04], c: '#8a5a3b', p: [x, 0.22, -0.18] },
        { s: ['torus', 0.5, 0.025], c: '#8a5a3b', p: [x, 0.52, 0], r: [0, Math.PI / 2, 0], k: [1, 1, 1] },
      ]),
    ]
  if (o === 'ayunan')
    return [
      { s: ['cyl', 0.42, 0.3, 0.3, 16], c: '#d9b07a', p: [0, 0.5, 0] },
      { s: ['cyl', 0.36, 0.36, 0.08, 16], c: '#ff8fab', p: [0, 0.64, 0] },
      { s: ['ball', 0.16, 10], c: '#ffd6e0', p: [0, 0.78, -0.22], k: [1.6, 1, 0.6] },
      { s: ['cyl', 0.04, 0.06, 0.36, 8], c: '#a8743f', p: [0, 0.18, 0] },
      { s: ['cyl', 0.25, 0.25, 0.03, 12], c: '#a8743f', p: [0, 0.015, 0] },
    ]
  return []
}
const POT_COL: Record<string, string[]> = { mawar: ['#ff6b8a', '#ff8fab'], lavender: ['#b89be8', '#cdb4db'], aster: ['#ffd166', '#ffe9a8'] }
const pot: Maker = (o) => {
  const c = POT_COL[o]
  if (!c) return []
  return [
    { s: ['cyl', 0.24, 0.18, 0.4, 12], c: '#d9785a', p: [0, 0.2, 0] },
    { s: ['torus', 0.23, 0.035], c: '#e9876b', p: [0, 0.4, 0], r: [Math.PI / 2, 0, 0] },
    { s: ['ball', 0.2, 10], c: '#5fa84a', p: [0, 0.48, 0], k: [1, 0.6, 1] },
    ...[0, 1, 2, 3, 4, 5].map((i): Part => ({ s: ['ball', o === 'lavender' ? 0.045 : 0.07, 8], c: c[i % 2], p: [Math.cos(i * 1.05) * 0.13, 0.58 + (i % 2) * 0.06 + (o === 'lavender' ? 0.08 : 0), Math.sin(i * 1.05) * 0.13], k: o === 'lavender' ? [1, 2.2, 1] : [1, 0.8, 1] })),
  ]
}
const SUN_AT: Pos = [SUNBED.x, 0, SUNBED.z]
const sunbed: Maker = (o) => {
  if (o === 'kosong') return []
  if (o === 'kotak')
    return [
      { s: ['box', 0.8, 0.12, 0.6], c: '#ffb3c7', p: [0, 0.06, 0] },
      ...[-0.2, 0.2].map((x): Part => ({ s: ['box', 0.12, 0.125, 0.6], c: '#fff1f5', p: [x, 0.062, 0] })),
      { s: ['box', 0.8, 0.125, 0.12], c: '#fff1f5', p: [0, 0.062, 0] },
    ]
  if (o === 'daun') return [{ s: ['ball', 0.42, 14], c: '#9ed27c', p: [0, 0.05, 0], k: [1, 0.2, 0.62] }, { s: ['box', 0.75, 0.02, 0.03], c: '#6fae49', p: [0, 0.135, 0] }]
  return [
    { s: ['cyl', 0.38, 0.38, 0.12, 20], c: '#ffb347', p: [0, 0.06, 0] },
    { s: ['cyl', 0.3, 0.3, 0.125, 20], c: '#fff1d6', p: [0, 0.064, 0] },
    ...[0, 1, 2, 3, 4, 5].map((i): Part => ({ s: ['box', 0.02, 0.13, 0.3], c: '#ffb347', p: [0, 0.066, 0], r: [0, (i * Math.PI) / 6, 0] })),
  ]
}
const PATH_AT: Pos = [-1.35, 0, -1.25]
const pathDeco: Maker = (o) => {
  if (o === 'jamur')
    return [
      { s: ['cyl', 0.06, 0.08, 0.22, 8], c: '#fff1d6', p: [0, 0.11, 0] },
      { s: ['ball', 0.17, 12], c: '#e85d5d', p: [0, 0.22, 0], k: [1, 0.6, 1] },
      ...[0, 1, 2].map((i): Part => ({ s: ['ball', 0.03, 6], c: '#ffffff', p: [Math.cos(i * 2.1) * 0.1, 0.3, Math.sin(i * 2.1) * 0.1] })),
      { s: ['cyl', 0.04, 0.05, 0.12, 8], c: '#fff1d6', p: [0.2, 0.06, 0.1] },
      { s: ['ball', 0.09, 10], c: '#e85d5d', p: [0.2, 0.12, 0.1], k: [1, 0.6, 1] },
    ]
  if (o === 'batu') return [0, 1, 2].map((i): Part => ({ s: ['cyl', 0.2 - i * 0.02, 0.22 - i * 0.02, 0.05, 12], c: i % 2 ? '#d6cfc4' : '#c9c2b8', p: [i * 0.08, 0.025, -0.4 * i + 0.4], r: [0, i, 0] }))
  if (o === 'kincir')
    return [
      { s: ['cyl', 0.015, 0.015, 0.7, 5], c: '#8a5a3b', p: [0, 0.35, 0] },
      ...[0, 1, 2, 3].map((i): Part => ({ s: ['box', 0.03, 0.2, 0.08], c: i % 2 ? '#8ecae6' : '#ffd166', p: [0, 0.7 + Math.cos((i * Math.PI) / 2) * 0.1, 0.03 + Math.sin((i * Math.PI) / 2) * 0.1], r: [(i * Math.PI) / 2, 0, 0] })),
      { s: ['ball', 0.03, 6], c: '#ff6b8a', p: [0, 0.7, 0.05] },
    ]
  // Fase 4: hadiah Festival Lentera — tiang kayu kecil dengan lentera kertas
  if (o === 'festival')
    return [
      { s: ['cyl', 0.025, 0.03, 0.9, 6], c: '#8a5a3b', p: [0, 0.45, 0] },
      { s: ['box', 0.26, 0.025, 0.025], c: '#8a5a3b', p: [0.12, 0.88, 0] },
      { s: ['cyl', 0.004, 0.004, 0.08, 3], c: '#5a3a28', p: [0.22, 0.83, 0] },
      { s: ['ball', 0.1, 12], c: '#ff9a6a', p: [0.22, 0.7, 0], k: [1, 1.25, 1] },
      { s: ['cyl', 0.05, 0.05, 0.03, 8], c: '#c0573f', p: [0.22, 0.83, 0] },
      { s: ['cyl', 0.05, 0.05, 0.03, 8], c: '#c0573f', p: [0.22, 0.57, 0] },
      { s: ['ball', 0.035, 6], c: '#ffe9a8', p: [0.22, 0.52, 0] },
    ]
  return []
}
const DOOR_AT: Pos = [0, 0, -4.86]
const doorDeco: Maker = (o) => {
  if (o === 'karangan')
    return Array.from({ length: 12 }, (_, i): Part => ({ s: ['ball', 0.055, 8], c: i % 4 === 0 ? '#ff6b8a' : i % 2 ? '#5fb35a' : '#7ccf6c', p: [Math.cos((i / 12) * Math.PI * 2) * 0.17, 1.55 + Math.sin((i / 12) * Math.PI * 2) * 0.17, 0.04], k: [1, 1, 0.6] }))
  if (o === 'papan')
    return [
      { s: ['box', 0.56, 0.2, 0.03], c: '#c48d62', p: [0, 1.62, 0.04] },
      { s: ['box', 0.44, 0.05, 0.035], c: '#fff1d6', p: [0, 1.65, 0.045] },
      { s: ['box', 0.3, 0.035, 0.035], c: '#fff1d6', p: [0, 1.58, 0.045] },
      { s: ['ball', 0.035, 6], c: '#ff6b8a', p: [0.24, 1.7, 0.06] },
    ]
  if (o === 'lonceng')
    return [
      { s: ['cyl', 0.06, 0.06, 0.02, 10], c: '#c48d62', p: [0.75, 2.05, 0.3] },
      ...[-0.04, 0, 0.04].map((x, i): Part => ({ s: ['cyl', 0.006, 0.006, 0.2 + i * 0.05, 4], c: '#e9b949', p: [0.75 + x, 1.92 - i * 0.025, 0.3] })),
      { s: ['cone', 0.04, 0.06, 8], c: '#e9b949', p: [0.75, 1.78, 0.3] },
    ]
  return []
}

const MAKERS: Record<string, { at: Pos; make: Maker; ry?: number }> = {
  karpet: { at: [0, 0, -0.1], make: rug },
  kasur: { at: BED_AT, make: bed },
  menara: { at: TOWER_AT, make: tower },
  bantal: { at: [0, 0, 0], make: cushions },
  untaian: { at: [0, 0, 0], make: garland },
  tanaman: { at: PLANT_AT, make: plant },
  mainan: { at: TOY_AT, make: toy, ry: 0.5 },
  rak: { at: SHELF_AT, make: shelf },
  kursi: { at: CHAIR_AT, make: chair, ry: 0.35 },
  potKiri: { at: [-1.3, 0, -2.45], make: pot },
  potKanan: { at: [1.3, 0, -2.45], make: pot },
  jemur: { at: SUN_AT, make: sunbed, ry: -0.3 },
  lentera: { at: PATH_AT, make: pathDeco },
  pintu: { at: DOOR_AT, make: doorDeco },
}

const TALL = new Set(['menara', 'tanaman', 'kasur', 'kursi', 'potKiri', 'potKanan', 'lentera', 'rak'])
const FAV_AT: Pos = [-4.62, 2.25, 2.75]

export function HomeDecor({ scene }: { scene: Scene }) {
  const decor = useGame((s) => s.decor)
  const fav = useGame((s) => !!s.photo.fav)
  const which: DecorScene = scene === 'room' ? 'room' : 'yard'
  const sig =
    SLOTS.filter((s) => s.scene === which)
      .map((s) => pickOf(decor, s))
      .join('|') + (fav ? '|fav' : '')
  // bayangan hanya kalau ada barang yang berdiri (karpet/kasur/bantal bawaan rendah → tanpa call bayangan)
  const tall = SLOTS.some((s) => s.scene === which && TALL.has(s.id) && pickOf(decor, s) !== s.def)
  const merged = useMemo(
    () =>
      mergeAll(
        [
          ...SLOTS.filter((s) => s.scene === which).map((s) => {
            const m = MAKERS[s.id]
            return build(m.make(pickOf(useGame.getState().decor, s)), m.at, m.ry ?? 0)
          }),
          // bingkai kayu foto favorit (fotonya sendiri di FavFrame) ikut mesh gabungan → tanpa call tambahan
          which === 'room' && useGame.getState().photo.fav ? build([{ s: ['box', 0.92, 0.72, 0.04], c: '#c48d62', p: [0, 0, -0.01] }], FAV_AT, Math.PI / 2) : [],
        ],
      ),
    // sig = pilihan per titik; berubah hanya saat pemain mengganti hiasan
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sig, which],
  )
  useEffect(() => () => merged?.geometry.dispose(), [merged])
  if (!merged) return null
  return <mesh geometry={merged.geometry} material={merged.material} castShadow={tall} receiveShadow userData={LIVE} name={'hias-' + which} />
}

// C4 × C5: foto favorit dipajang di dinding kiri rumah (1 call). Foto ada di perangkat ini saja;
// kalau fotonya tidak ada (misalnya simpanan dipindah ke iPad lain), bingkai menampilkan kartu kosong yang manis.
export function FavFrame() {
  const fav = useGame((s) => s.photo.fav)
  usePhotos((s) => s.list.length) // render ulang saat album berubah
  const url = fav ? photoUrl(fav) : null
  const tex = useMemo(() => {
    if (!fav) return null
    if (!url) {
      const c = document.createElement('canvas')
      c.width = 192
      c.height = 144
      const x = c.getContext('2d')!
      x.fillStyle = '#fff6ea'
      x.fillRect(0, 0, 192, 144)
      x.fillStyle = '#c98f9a'
      x.font = '700 18px Nunito, system-ui, sans-serif'
      x.textAlign = 'center'
      // favorit tercatat di simpanan, tapi fotonya tidak ada di perangkat ini (foto tidak ikut cloud save)
      x.fillText('foto kenangan', 96, 66)
      x.font = '600 13px Nunito, system-ui, sans-serif'
      x.fillText('ada di iPad sebelumnya ♥', 96, 90)
      const t = new THREE.CanvasTexture(c)
      t.colorSpace = THREE.SRGBColorSpace
      return t
    }
    const t = new THREE.TextureLoader().load(url)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [url, fav])
  useEffect(() => () => tex?.dispose(), [tex])
  if (!tex) return null
  // bingkai kayu + kertas foto dalam satu mesh bertekstur: tekstur hanya di bidang foto (UV bingkai di pojok putih)
  return (
    <group position={FAV_AT} rotation={[0, Math.PI / 2, 0]} userData={LIVE}>
      <mesh position={[0, 0, 0.015]} name="foto-favorit">
        <planeGeometry args={[0.8, 0.6]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  )
}
