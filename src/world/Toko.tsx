import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { LOOKS, type Look } from '../content'
import { HOOKS } from '../hooks'
import { isBread, levelNow, openMenuBunga, openMenuRoti, ovenOf, shelfCap, shelfOf, tick, useShop, WALK_IN, type Cust, type Item } from '../shop'
import { decorPick, menuOf, paperOf, ribbonOf, rotiOf, SHOP_DECOR, TOKO_LOOKS, type Bread, type RotiId, type ShopId } from '../shopData'
import { useGame, type Bq } from '../store'
import { useWardrobeLook } from './outfit'
import { LIVE } from './batch'
import { Chibi, holdLook, releaseLook } from './Chibi'
import { build, mergeAll, type Part } from './pieces'
import { Post } from './Post'
import { PAINT } from './toon'
import { tags } from './tokoView'

// Adegan 3D Toko Bunga (PLAN 1b/1c, SPEC Fase 3-4). Kamera tetap ¾ dari depan-samping atas (diorama), Putri di balik
// meja kasir menghadap pelanggan, kiri meja rangkai + ember, kanan etalase 6-8 slot, depan 3 titik berdiri + bangku.
//
// ANGGARAN (≤130 call, 0 shader/program/render target baru):
//  - ruangan + perabot = SATU mesh warna-verteks (pieces.build → mergeTinted), dekor = satu mesh, isi etalase = satu mesh
//  - tokoh memakai Chibi yang sama dengan desa (kulit gabungan ±6-8 call per tokoh)
//  - lampu SAMA dengan desa (1 hemisphere + 1 directional berbayang + fog linear) → program toon desa dipakai ulang
//  - bayangan: peta bayangan digambar ulang hanya saat isi etalase/dekor berubah; tokoh memakai bayangan kontak (Blob)
//  - interaksi bukan raycast: elemen HTML (ui/TokoHud.tsx) ditempel ke titik 3D di sini (tokoView.tags)

// ---------------------------------------------------------------------------------------------- tata letak
export const SPOT = {
  putri: [0, -0.95] as [number, number], // di balik meja kasir
  meja: [-2.2, -2.12] as [number, number], // di balik meja rangkai
  pintu: [3.75, 1.45] as [number, number],
  luar: [5.2, 1.45] as [number, number],
}
// titik berdiri: ujung kiri & kanan meja kasir + depan (agak jauh dari meja). Kamera diorama curam: kepala pelanggan
// jatuh di bawah Putri di layar, jadi wajahnya selalu terlihat; pelanggan menghadap Putri sambil menoleh ke kamera.
// Gelembung titik 0 melebar ke kiri, titik 1-2 ke kanan (TokoHud) → tidak menutupi Putri maupun satu sama lain.
export const STANDS: [number, number][] = [
  [-1.6, 0.3],
  [-0.25, 1.8],
  [1.6, 0.3],
]
/** tinggi meja kasir & panggung kecil di baliknya: Putri (chibi ±1,3) terlihat sampai pinggang saat melayani */
export const COUNTER_H = 0.62
export const DAIS_H = 0.16
const onDais = (x: number, z: number) => Math.abs(x) < 1.25 && z < -0.4 && z > -1.5
export const SEATS: [number, number][] = [
  [-3.25, 1.85],
  [-2.65, 1.85],
  [-2.05, 1.85],
]
const SHELF_X0 = 1.72
const SHELF_DX = 0.44
/** titik slot etalase i (2 baris × 4, baris belakang lebih tinggi) */
export const slotAt = (i: number): [number, number, number] => {
  const row = i < 4 ? 0 : 1
  const col = i % 4
  return [SHELF_X0 + col * SHELF_DX, row ? 1.42 : 0.98, row ? -1.62 : -1.24]
}
const TABLE: [number, number, number] = [-2.2, 0, -1.55]
/** Toko Roti: Putri berdiri di depan oven (antara oven & baki adonan) */
const OVEN_SPOT: [number, number] = [-2.2, -1.3]

// ---------------------------------------------------------------------------------------------- ruangan
const WALL = '#f6e7d2'
const WAINS = '#e8c9a6'
const WOOD = '#c48d62'
const WOOD_D = '#8a5a3b'
function roomParts(shop: ShopId): Part[] {
  const p: Part[] = []
  // dinding belakang + panel bawah (wainscot) + lis
  p.push({ s: ['box', 8.2, 3.3, 0.16], c: WALL, p: [0, 1.65, -2.7] })
  p.push({ s: ['box', 8.2, 1.0, 0.04], c: WAINS, p: [0, 0.5, -2.6] })
  p.push({ s: ['box', 8.2, 0.07, 0.07], c: WOOD, p: [0, 1.02, -2.58] })
  // dinding kiri & kanan (pintu di kanan depan)
  p.push({ s: ['box', 0.16, 3.3, 5.6], c: WALL, p: [-4.08, 1.65, 0.1] })
  p.push({ s: ['box', 0.04, 1.0, 5.6], c: WAINS, p: [-3.98, 0.5, 0.1] })
  p.push({ s: ['box', 0.16, 3.3, 3.2], c: WALL, p: [4.08, 1.65, -1.1] })
  p.push({ s: ['box', 0.16, 1.0, 0.8], c: WALL, p: [4.08, 2.8, 1.45] }) // atas pintu
  p.push({ s: ['box', 0.16, 3.3, 0.9], c: WALL, p: [4.08, 1.65, 2.45] })
  // teras depan (sedikit lebih rendah): mengisi bagian bawah layar potret, tertutup baki rangkai di landscape
  p.push({ s: ['box', 8.4, 0.12, 2.2], c: '#a8714b', p: [0, -0.07, 3.95] }, { s: ['box', 8.4, 0.05, 0.12], c: WOOD_D, p: [0, -0.005, 2.9] })
  // kusen pintu + daun pintu terbuka
  p.push({ s: ['box', 0.2, 2.3, 0.1], c: WOOD_D, p: [4.02, 1.15, 1.02] }, { s: ['box', 0.2, 2.3, 0.1], c: WOOD_D, p: [4.02, 1.15, 1.88] }, { s: ['box', 0.2, 0.1, 0.96], c: WOOD_D, p: [4.02, 2.3, 1.45] })
  p.push({ s: ['box', 0.06, 2.15, 0.8], c: '#9ec3b0', p: [4.45, 1.08, 2.05], r: [0, -1.1, 0] })
  // jendela besar dinding belakang kiri (langit sore lembut di balik kaca)
  p.push({ s: ['box', 1.8, 1.25, 0.04], c: '#cfe6ff', p: [-1.9, 1.95, -2.6] })
  p.push({ s: ['box', 1.95, 0.08, 0.1], c: WOOD, p: [-1.9, 2.6, -2.56] }, { s: ['box', 1.95, 0.1, 0.16], c: WOOD, p: [-1.9, 1.3, -2.54] })
  p.push({ s: ['box', 0.08, 1.3, 0.1], c: WOOD, p: [-2.86, 1.95, -2.56] }, { s: ['box', 0.08, 1.3, 0.1], c: WOOD, p: [-0.94, 1.95, -2.56] }, { s: ['box', 0.05, 1.25, 0.08], c: WOOD, p: [-1.9, 1.95, -2.56] })
  // pot kecil di ambang jendela (roti: toples kecil)
  for (let i = 0; i < 3; i++)
    if (shop === 'roti') p.push({ s: ['cyl', 0.08, 0.08, 0.16, 10], c: '#cfe6ff', p: [-2.5 + i * 0.55, 1.44, -2.48] }, { s: ['cyl', 0.085, 0.085, 0.03, 10], c: ['#e05a4f', '#f2c14e', '#7ccf6c'][i], p: [-2.5 + i * 0.55, 1.53, -2.48] })
    else p.push({ s: ['cyl', 0.09, 0.07, 0.13, 10], c: '#e9876b', p: [-2.5 + i * 0.55, 1.43, -2.48] }, { s: ['ball', 0.1, 8], c: i % 2 ? '#7ccf6c' : '#5fb35a', p: [-2.5 + i * 0.55, 1.56, -2.48] })
  // balok langit-langit: hanya di tepi (balok tengah menutupi garis pandang ke Putri/etalase)
  for (const x of [-3.6, 3.6]) p.push({ s: ['box', 0.16, 0.16, 5.6], c: WOOD_D, p: [x, 3.22, 0.1] })

  // meja kasir (tengah), setinggi pinggang tokoh chibi: badan kayu, panel depan krem + lis, daun meja
  const ch = COUNTER_H
  p.push({ s: ['box', 2.1, ch - 0.04, 0.6], c: WOOD, p: [0, (ch - 0.04) / 2, -0.2] })
  p.push({ s: ['box', 1.94, ch - 0.22, 0.03], c: '#f3e3c9', p: [0, ch / 2 - 0.02, 0.115] })
  p.push({ s: ['box', 2.24, 0.07, 0.72], c: '#d9a877', p: [0, ch - 0.035, -0.2] })
  for (const x of [-0.55, 0.55]) p.push({ s: ['box', 0.03, ch - 0.28, 0.035], c: WOOD, p: [x, ch / 2 - 0.02, 0.13] })
  // panggung kayu rendah di balik meja kasir (Putri berdiri di sini saat melayani)
  p.push({ s: ['box', 2.5, DAIS_H, 1.1], c: WOOD_D, p: [0, DAIS_H / 2, -0.95] }, { s: ['box', 2.5, 0.02, 1.1], c: '#b98258', p: [0, DAIS_H + 0.005, -0.95] })
  // kotak kasir kecil (ujung kanan, tidak di depan wajah Putri) + lonceng meja
  p.push({ s: ['box', 0.32, 0.18, 0.24], c: '#f6b3c4', p: [0.86, ch + 0.09, -0.32] }, { s: ['box', 0.26, 0.05, 0.12], c: '#fffaf2', p: [0.86, ch + 0.205, -0.36] })
  p.push({ s: ['cyl', 0.055, 0.07, 0.03, 10], c: '#8a5a3b', p: [-0.7, ch + 0.015, -0.05] }, { s: ['ball', 0.055, 10], c: '#e9b949', p: [-0.7, ch + 0.06, -0.05], k: [1, 0.8, 1] })

  if (shop === 'roti') p.push(...ovenParts())
  else {
    // meja rangkai (kiri): daun meja, kaki, gulungan kertas, gelendong pita, gunting
    const [tx, , tz] = TABLE
    p.push({ s: ['box', 1.7, 0.07, 0.8], c: '#d9a877', p: [tx, 0.86, tz] })
    for (const [dx, dz] of [[-0.78, -0.34], [0.78, -0.34], [-0.78, 0.34], [0.78, 0.34]]) p.push({ s: ['box', 0.07, 0.83, 0.07], c: WOOD_D, p: [tx + dx, 0.415, tz + dz] })
    p.push({ s: ['box', 1.6, 0.05, 0.7], c: WOOD, p: [tx, 0.25, tz] })
    ;['#f6e7c8', '#ffc4d6', '#cfe6ff', '#d9a877'].forEach((c, i) => p.push({ s: ['cyl', 0.055, 0.055, 0.62, 10], c, p: [tx - 0.55 + i * 0.13, 0.95, tz - 0.22], r: [Math.PI / 2, 0, 0] }))
    ;['#e05a4f', '#e9b949', '#8f7fc9', '#fffaf2'].forEach((c, i) => p.push({ s: ['cyl', 0.05, 0.05, 0.06, 10], c, p: [tx + 0.32 + i * 0.12, 0.92, tz - 0.2] }))
    p.push({ s: ['box', 0.5, 0.012, 0.36], c: '#fff6e6', p: [tx, 0.9, tz + 0.12], r: [0, 0.2, 0] })
    // rak dinding belakang di atas meja rangkai: vas kosong & pita
    p.push({ s: ['box', 1.4, 0.05, 0.24], c: WOOD, p: [-3.25, 2.15, -2.5] })
    for (let i = 0; i < 4; i++) p.push({ s: ['cyl', 0.06, 0.05, 0.16, 10], c: ['#cfe6ff', '#ffc4d6', '#fffaf2', '#a8dcc4'][i], p: [-3.75 + i * 0.32, 2.255, -2.48] })
  }

  // etalase bertingkat (kanan): 2 papan, rangka, kaki
  for (const [y, z] of [[0.9, -1.24], [1.34, -1.62]]) p.push({ s: ['box', 1.9, 0.06, 0.42], c: '#d9a877', p: [2.38, y, z] })
  p.push({ s: ['box', 1.98, 0.9, 0.5], c: WOOD, p: [2.38, 0.43, -1.3] })
  p.push({ s: ['box', 1.9, 0.62, 0.03], c: '#f3e3c9', p: [2.38, 0.45, -1.04] })
  p.push({ s: ['box', 1.98, 0.44, 0.06], c: WOOD, p: [2.38, 1.1, -1.88] })
  for (const x of [1.4, 3.36]) p.push({ s: ['box', 0.06, 1.5, 0.06], c: WOOD_D, p: [x, 0.75, -1.85] })

  // bangku tunggu (kiri depan) dengan bantal
  p.push({ s: ['box', 1.9, 0.07, 0.5], c: WOOD, p: [-2.65, 0.42, 1.95] })
  for (const x of [-3.5, -1.8]) p.push({ s: ['box', 0.07, 0.42, 0.42], c: WOOD_D, p: [x, 0.21, 1.95] })
  p.push({ s: ['box', 1.9, 0.36, 0.06], c: WOOD, p: [-2.65, 0.72, 2.2], r: [-0.12, 0, 0] })
  ;['#ffd6a5', '#cfe6ff', '#ffc4d6'].forEach((c, i) => p.push({ s: ['box', 0.5, 0.06, 0.4], c, p: [SEATS[i][0], 0.48, 1.95] }))
  if (shop === 'roti') {
    // baki adonan di atas peti kayu rendah depan oven (isinya digambar terpisah: menu yang terbuka)
    p.push({ s: ['box', 1.95, 0.3, 0.86], c: WOOD, p: [-2.95, 0.15, -0.53] }, { s: ['box', 2.0, 0.04, 0.9], c: '#d9a877', p: [-2.95, 0.32, -0.53] })
    for (let i = 0; i < 8; i++) p.push({ s: ['box', 0.36, 0.035, 0.3], c: '#b98258', p: bucketAt(i, 0.355) })
  } else {
    // ember bunga di lantai depan meja rangkai: isinya digambar terpisah (menu yang terbuka)
    for (let i = 0; i < 8; i++) p.push({ s: ['cyl', 0.14, 0.11, 0.3, 12], c: i % 2 ? '#a7c4e0' : '#b9d3e8', p: bucketAt(i, 0.15) }, { s: ['torus', 0.14, 0.012], c: '#7f9fbf', p: bucketAt(i, 0.3), r: [Math.PI / 2, 0, 0] })
  }
  return p
}

// ---------------------------------------------------------------------------------------------- oven (Toko Roti)
/** titik tengah mulut slot oven ke-i (2 × 2, menghadap pelanggan/kamera) */
export const ovenAt = (i: number): [number, number, number] => [-3.25 + (i % 2) * 0.82, i < 2 ? 1.36 : 0.86, -1.72]
function ovenParts(): Part[] {
  const p: Part[] = []
  // badan oven bata krem + kap, 4 mulut gelap (pintu terbuka), cerobong ke langit-langit
  p.push({ s: ['box', 1.9, 1.62, 0.95], c: '#e8b89a', p: [-2.84, 0.81, -2.18] })
  p.push({ s: ['box', 2.0, 0.12, 1.05], c: '#c8775a', p: [-2.84, 1.68, -2.15] })
  p.push({ s: ['box', 1.94, 0.1, 1.0], c: '#c8775a', p: [-2.84, 0.05, -2.16] })
  for (let i = 0; i < 4; i++) {
    const [x, y, z] = ovenAt(i)
    p.push({ s: ['box', 0.66, 0.36, 0.04], c: '#3a2622', p: [x, y, z - 0.01] })
    p.push({ s: ['box', 0.72, 0.05, 0.08], c: '#8a5a3b', p: [x, y - 0.2, z + 0.02] })
    p.push({ s: ['box', 0.72, 0.05, 0.08], c: '#8a5a3b', p: [x, y + 0.2, z + 0.02] })
    p.push({ s: ['cyl', 0.02, 0.02, 0.3, 6], c: '#e9b949', p: [x, y + 0.26, z + 0.06], r: [0, 0, Math.PI / 2] })
  }
  for (let i = 0; i < 6; i++) p.push({ s: ['box', 0.26, 0.08, 0.04], c: i % 2 ? '#d99a7c' : '#dea488', p: [-3.6 + i * 0.3, 0.18 + (i % 3) * 0.02, -1.68] })
  p.push({ s: ['cyl', 0.16, 0.2, 1.6, 10], c: '#c8775a', p: [-2.84, 2.5, -2.3] })
  // karung tepung kincir di samping oven + rak loyang di dinding
  for (let i = 0; i < 2; i++) p.push({ s: ['cyl', 0.2, 0.24, 0.5, 10], c: '#efe3c8', p: [-1.55 + i * 0.05, 0.25, -2.25 + i * 0.45] }, { s: ['ball', 0.17, 8], c: '#f6ecd8', p: [-1.55 + i * 0.05, 0.52, -2.25 + i * 0.45], k: [1, 0.5, 1] })
  p.push({ s: ['box', 1.4, 0.05, 0.24], c: WOOD, p: [-3.25, 2.15, -2.5] })
  for (let i = 0; i < 3; i++) p.push({ s: ['cyl', 0.14, 0.14, 0.03, 14], c: '#b9b4ad', p: [-3.7 + i * 0.42, 2.27, -2.5], r: [Math.PI / 2 - 0.2, 0, 0] })
  return p
}
/** ember ke-i di depan meja rangkai (2 baris) */
export function bucketAt(i: number, y = 0): [number, number, number] {
  const row = i < 4 ? 0 : 1
  return [-3.5 + (i % 4) * 0.42 + row * 0.2, y, -0.72 + row * 0.38]
}

// ---------------------------------------------------------------------------------------------- dekor toko (Fase 4)
type Maker = (o: string) => Part[]
const D: Record<string, Maker> = {
  papan: (o) => {
    const [bg, fg, ac] = o === 'pita' ? ['#ffb3c7', '#fff1f5', '#e05a7a'] : o === 'bunga' ? ['#fff1d6', '#c48d62', '#ff8fab'] : o === 'emas' ? ['#e9b949', '#fff6dc', '#b98a2a'] : ['#b07a4f', '#fff1d6', '#8a5a3b']
    // di atas kanopi, tepat di tengah dinding belakang (tidak tertutup kanopi maupun HUD judul)
    const y = 2.9
    const p: Part[] = [
      { s: ['box', 1.9, 0.5, 0.06], c: bg, p: [0, y, -2.58] },
      { s: ['box', 1.6, 0.07, 0.065], c: fg, p: [0, y + 0.08, -2.575] },
      { s: ['box', 1.15, 0.06, 0.065], c: fg, p: [0, y - 0.06, -2.575] },
      { s: ['box', 2.0, 0.05, 0.08], c: ac, p: [0, y + 0.25, -2.57] },
    ]
    if (o === 'pita') p.push({ s: ['ball', 0.09, 10], c: ac, p: [-0.99, y + 0.25, -2.52] }, { s: ['ball', 0.09, 10], c: ac, p: [0.99, y + 0.25, -2.52] })
    if (o === 'bunga') for (let i = 0; i < 9; i++) p.push({ s: ['ball', 0.06, 8], c: i % 3 === 0 ? '#ff8fab' : i % 3 === 1 ? '#7ccf6c' : '#ffd166', p: [-0.95 + i * 0.24, y - 0.25, -2.53] })
    if (o === 'emas') p.push({ s: ['ball', 0.08, 10], c: '#fff6dc', p: [0, y + 0.3, -2.52] }, { s: ['cone', 0.06, 0.12, 6], c: ac, p: [-0.9, y, -2.52] }, { s: ['cone', 0.06, 0.12, 6], c: ac, p: [0.9, y, -2.52] })
    return p
  },
  atap: (o) => {
    const p: Part[] = []
    if (o === 'krem' || o === 'renda') {
      const c = o === 'krem' ? ['#f6ecd8', '#efe0c4'] : ['#e2d3f5', '#fffaf2']
      for (let i = 0; i < 5; i++) {
        p.push({ s: ['box', 0.2, 1.3, 0.04], c: c[i % 2], p: [-2.92 + i * 0.07, 1.98, -2.52] })
        p.push({ s: ['box', 0.2, 1.3, 0.04], c: c[i % 2], p: [-0.88 - i * 0.07, 1.98, -2.52] })
      }
      p.push({ s: ['cyl', 0.025, 0.025, 2.3, 6], c: WOOD_D, p: [-1.9, 2.66, -2.5], r: [0, 0, Math.PI / 2] })
      if (o === 'renda') for (let i = 0; i < 12; i++) p.push({ s: ['ball', 0.04, 6], c: '#fffaf2', p: [-2.95 + i * 0.19, 2.6, -2.48] })
      return p
    }
    // kanopi kain bergaris di atas meja kasir & etalase (dalam toko)
    const c = o === 'mint' ? ['#a8dcc4', '#fffaf2'] : ['#f6b3c4', '#fffaf2']
    for (let i = 0; i < 12; i++) p.push({ s: ['box', 0.36, 0.04, 0.9], c: c[i % 2], p: [-1.1 + i * 0.36 + 0.18, 2.55, -2.15], r: [0.32, 0, 0] })
    for (let i = 0; i < 12; i++) p.push({ s: ['cone', 0.18, 0.14, 3], c: c[i % 2], p: [-1.1 + i * 0.36 + 0.18, 2.36, -1.7], r: [Math.PI, 0, 0] })
    return p
  },
  lampu: (o) => {
    const p: Part[] = []
    const at = [-1.6, 0.3, 2.2]
    for (const x of at) {
      p.push({ s: ['cyl', 0.008, 0.008, 0.55, 4], c: '#5a3a28', p: [x, 2.88, 0] })
      if (o === 'bohlam') p.push({ s: ['ball', 0.11, 10], c: '#fff1c9', p: [x, 2.52, 0] }, { s: ['cyl', 0.05, 0.05, 0.06, 8], c: '#8a5a3b', p: [x, 2.63, 0] })
      if (o === 'lentera') p.push({ s: ['ball', 0.2, 12], c: x === 0.3 ? '#ffe9a8' : '#ff9a6a', p: [x, 2.45, 0], k: [1, 1.2, 1] }, { s: ['cyl', 0.09, 0.09, 0.04, 8], c: '#c0573f', p: [x, 2.7, 0] })
      if (o === 'kristal') p.push({ s: ['cone', 0.26, 0.22, 8], c: '#cfe6ff', p: [x, 2.5, 0] }, ...[0, 1, 2, 3].map((k): Part => ({ s: ['ball', 0.05, 8], c: '#ffc4d6', p: [x + Math.cos(k * 1.57) * 0.2, 2.38, Math.sin(k * 1.57) * 0.2] })))
    }
    if (o === 'untai')
      for (let i = 0; i < 22; i++) {
        const t = i / 21
        p.push({ s: ['ball', 0.045, 6], c: i % 2 ? '#ffe9a8' : '#ffd166', p: [-3.8 + t * 7.6, 2.95 - Math.sin(t * Math.PI * 3) ** 2 * 0.22, -2.5] })
      }
    return p
  },
  vas: (o) => {
    const p: Part[] = []
    const pot = (x: number, z: number, y = 0, s = 1) => {
      if (o === 'keramik') p.push({ s: ['cyl', 0.16 * s, 0.12 * s, 0.4 * s, 12], c: '#6f93b8', p: [x, y + 0.2 * s, z] }, { s: ['torus', 0.15 * s, 0.025 * s], c: '#fffaf2', p: [x, y + 0.24 * s, z], r: [Math.PI / 2, 0, 0] })
      else if (o === 'kaca') p.push({ s: ['cyl', 0.13 * s, 0.13 * s, 0.38 * s, 12], c: '#cfe6ff', p: [x, y + 0.19 * s, z] }, ...[-1, 0, 1].map((k): Part => ({ s: ['cone', 0.05 * s, 0.09 * s, 5], c: '#ff8fb1', p: [x + k * 0.06 * s, y + 0.56 * s, z], r: [Math.PI, 0, 0] })))
      else if (o === 'rotan') p.push({ s: ['cyl', 0.24 * s, 0.18 * s, 0.34 * s, 14], c: '#c99a5b', p: [x, y + 0.17 * s, z] }, { s: ['torus', 0.23 * s, 0.03 * s], c: '#a8743f', p: [x, y + 0.34 * s, z], r: [Math.PI / 2, 0, 0] })
      else p.push({ s: ['cyl', 0.16 * s, 0.12 * s, 0.32 * s, 12], c: '#d9785a', p: [x, y + 0.16 * s, z] }, { s: ['torus', 0.155 * s, 0.025 * s], c: '#e9876b', p: [x, y + 0.32 * s, z], r: [Math.PI / 2, 0, 0] })
      // daun/bunga isi pot
      p.push({ s: ['ball', 0.18 * s, 10], c: '#5fa84a', p: [x, y + (o === 'kaca' ? 0.44 : 0.46) * s, z], k: [1, 0.8, 1] })
      if (o !== 'kaca') for (let k = 0; k < 5; k++) p.push({ s: ['ball', 0.055 * s, 8], c: k % 2 ? '#ff8fab' : '#ffd166', p: [x + Math.cos(k * 1.26) * 0.12 * s, y + 0.56 * s, z + Math.sin(k * 1.26) * 0.12 * s] })
    }
    pot(3.55, 0.35, 0, 1.25)
    pot(-3.65, 0.9, 0, 1.1)
    pot(-0.92, -0.32, COUNTER_H, 0.5) // ujung kiri meja kasir, tidak menutupi wajah Putri
    return p
  },
  lantai: (o) => {
    const p: Part[] = []
    if (o === 'teraso' || o === 'catur') {
      const a = o === 'teraso' ? '#efe6da' : '#f6ecd8'
      const b = o === 'teraso' ? '#e6d9c9' : '#c48d62'
      for (let ix = 0; ix < 10; ix++) for (let iz = 0; iz < 7; iz++) p.push({ s: ['box', 0.8, 0.02, 0.8], c: (ix + iz) % 2 ? a : b, p: [-3.6 + ix * 0.8, 0.01, -2.2 + iz * 0.8] })
      if (o === 'teraso') for (let i = 0; i < 40; i++) p.push({ s: ['box', 0.05, 0.022, 0.04], c: ['#d9785a', '#7ca3c9', '#7ccf6c'][i % 3], p: [-3.8 + ((i * 1.37) % 7.6), 0.012, -2.4 + ((i * 2.71) % 5)] })
      return p
    }
    for (let i = 0; i < 16; i++) p.push({ s: ['box', 8.0, 0.02, 0.33], c: i % 3 === 0 ? '#c99363' : i % 3 === 1 ? '#c08a5c' : '#cf9a6b', p: [0, 0.01, -2.55 + i * 0.34] })
    if (o === 'karpet') {
      p.push({ s: ['cyl', 1.2, 1.2, 0.025, 32], c: '#ffb3c7', p: [0, 0.03, 1.15] }, { s: ['cyl', 1.0, 1.0, 0.026, 32], c: '#fff1f5', p: [0, 0.032, 1.15] })
      for (let k = 0; k < 8; k++) p.push({ s: ['ball', 0.09, 8], c: k % 2 ? '#7ccf6c' : '#ff8fab', p: [Math.cos(k * 0.785) * 0.78, 0.035, 1.15 + Math.sin(k * 0.785) * 0.78], k: [1, 0.2, 1] })
    }
    return p
  },
  pajangan: (o) => {
    const x = -4.0
    if (o === 'pigura') return [{ s: ['box', 0.05, 0.8, 1.0], c: WOOD, p: [x, 1.85, -0.4] }, { s: ['box', 0.055, 0.66, 0.86], c: '#fff6e6', p: [x + 0.01, 1.85, -0.4] }, ...[0, 1, 2, 3, 4].map((k): Part => ({ s: ['ball', 0.06, 8], c: ['#d9a877', '#c98a5a', '#ead9b5', '#b07a4f', '#e9b949'][k], p: [x + 0.04, 1.7 + (k % 2) * 0.22, -0.7 + k * 0.15] }))]
    if (o === 'rak') {
      const p: Part[] = [{ s: ['box', 0.26, 0.05, 1.3], c: WOOD, p: [x + 0.12, 1.7, -0.3] }]
      for (let k = 0; k < 3; k++) p.push({ s: ['cyl', 0.08, 0.06, 0.13, 10], c: '#e9876b', p: [x + 0.13, 1.79, -0.75 + k * 0.45] }, { s: ['ball', 0.1, 8], c: k % 2 ? '#5fb35a' : '#7ccf6c', p: [x + 0.13, 1.9, -0.75 + k * 0.45] }, { s: ['ball', 0.06, 8], c: '#7ccf6c', p: [x + 0.13, 1.72, -0.68 + k * 0.45], k: [1, 2.4, 1] })
      return p
    }
    if (o === 'jam') return [{ s: ['cyl', 0.32, 0.32, 0.06, 24], c: WOOD, p: [x + 0.03, 2.05, -0.4], r: [0, 0, Math.PI / 2] }, { s: ['cyl', 0.27, 0.27, 0.065, 24], c: '#fff6e6', p: [x + 0.04, 2.05, -0.4], r: [0, 0, Math.PI / 2] }, { s: ['box', 0.07, 0.17, 0.025], c: '#5a3a28', p: [x + 0.08, 2.12, -0.4] }, { s: ['box', 0.07, 0.025, 0.13], c: '#5a3a28', p: [x + 0.08, 2.05, -0.34] }, { s: ['box', 0.04, 0.5, 0.04], c: WOOD_D, p: [x + 0.06, 1.65, -0.4] }]
    if (o === 'piala') return [{ s: ['box', 0.26, 0.05, 0.6], c: WOOD, p: [x + 0.12, 1.6, -0.4] }, { s: ['cyl', 0.07, 0.09, 0.08, 10], c: '#b98a2a', p: [x + 0.13, 1.67, -0.4] }, { s: ['cyl', 0.025, 0.025, 0.16, 6], c: '#e9b949', p: [x + 0.13, 1.79, -0.4] }, { s: ['cyl', 0.13, 0.06, 0.2, 12], c: '#e9b949', p: [x + 0.13, 1.96, -0.4] }, { s: ['torus', 0.07, 0.015], c: '#e9b949', p: [x + 0.13, 1.97, -0.27], r: [0, Math.PI / 2, 0] }, { s: ['torus', 0.07, 0.015], c: '#e9b949', p: [x + 0.13, 1.97, -0.53], r: [0, Math.PI / 2, 0] }]
    return []
  },
}

// dekor Toko Roti (Fase 5a): slot & titik yang SAMA dengan Toko Bunga, isi bertema roti. Masih satu mesh gabungan.
const DR: Record<string, Maker> = {
  papan: (o) => {
    if (o === 'kayu' || o === 'emas') return D.papan(o)
    const y = 2.9
    if (o === 'kapur')
      return [
        { s: ['box', 2.0, 0.6, 0.06], c: '#8a5a3b', p: [0, y, -2.58] },
        { s: ['box', 1.84, 0.46, 0.065], c: '#3f4a44', p: [0, y, -2.575] },
        { s: ['box', 1.2, 0.05, 0.07], c: '#fbf7f0', p: [0, y + 0.08, -2.57] },
        { s: ['box', 0.8, 0.04, 0.07], c: '#ffd6a5', p: [0, y - 0.07, -2.57] },
        { s: ['ball', 0.05, 8], c: '#ffb3c7', p: [-0.7, y - 0.12, -2.54] },
      ]
    const p: Part[] = [
      { s: ['box', 1.9, 0.5, 0.06], c: '#e9c27a', p: [0, y, -2.58] },
      { s: ['box', 1.6, 0.07, 0.065], c: '#fff6dc', p: [0, y + 0.08, -2.575] },
      { s: ['box', 1.15, 0.06, 0.065], c: '#fff6dc', p: [0, y - 0.06, -2.575] },
    ]
    for (const sd of [-1, 1]) for (let k = 0; k < 5; k++) p.push({ s: ['ball', 0.045, 6], c: '#d9a24a', p: [sd * (1.02 + k * 0.02), y - 0.2 + k * 0.1, -2.53], k: [0.7, 1.3, 0.7] })
    return p
  },
  atap: (o) => {
    if (o === 'krem') return D.atap('krem')
    const p: Part[] = []
    if (o === 'kotak') {
      for (let i = 0; i < 5; i++) {
        const c = i % 2 ? '#e8a598' : '#fffaf2'
        p.push({ s: ['box', 0.2, 1.3, 0.04], c, p: [-2.92 + i * 0.07, 1.98, -2.52] }, { s: ['box', 0.2, 1.3, 0.04], c, p: [-0.88 - i * 0.07, 1.98, -2.52] })
      }
      p.push({ s: ['cyl', 0.025, 0.025, 2.3, 6], c: WOOD_D, p: [-1.9, 2.66, -2.5], r: [0, 0, Math.PI / 2] })
      return p
    }
    const c = o === 'kuning' ? ['#f2c14e', '#fffaf2'] : ['#e07a6a', '#fffaf2']
    for (let i = 0; i < 12; i++) p.push({ s: ['box', 0.36, 0.04, 0.9], c: c[i % 2], p: [-1.1 + i * 0.36 + 0.18, 2.55, -2.15], r: [0.32, 0, 0] })
    for (let i = 0; i < 12; i++) p.push({ s: ['cone', 0.18, 0.14, 3], c: c[i % 2], p: [-1.1 + i * 0.36 + 0.18, 2.36, -1.7], r: [Math.PI, 0, 0] })
    return p
  },
  lampu: (o) => {
    if (o === 'bohlam') return D.lampu('bohlam')
    const p: Part[] = []
    if (o === 'untai') {
      for (let i = 0; i < 22; i++) {
        const t = i / 21
        p.push({ s: ['ball', 0.045, 6], c: i % 2 ? '#ffe9a8' : '#ffb25a', p: [-3.8 + t * 7.6, 2.95 - Math.sin(t * Math.PI * 3) ** 2 * 0.22, -2.5] })
      }
      return p
    }
    for (const x of [-1.6, 0.3, 2.2]) {
      p.push({ s: ['cyl', 0.008, 0.008, 0.55, 4], c: '#5a3a28', p: [x, 2.88, 0] })
      if (o === 'rotan') p.push({ s: ['ball', 0.22, 10], c: '#c99a5b', p: [x, 2.48, 0], k: [1, 0.75, 1] }, { s: ['ball', 0.09, 8], c: '#ffe9a8', p: [x, 2.36, 0] })
      else p.push({ s: ['cone', 0.24, 0.2, 10], c: '#c47a4a', p: [x, 2.52, 0] }, { s: ['ball', 0.08, 8], c: '#ffe9a8', p: [x, 2.41, 0] })
    }
    return p
  },
  vas: (o) => {
    const p: Part[] = []
    const at: [number, number, number, number][] = [[3.55, 0.35, 0, 1.25], [-3.65, 0.9, 0, 1.1], [-0.92, -0.32, COUNTER_H, 0.5]]
    for (const [x, z, y, s] of at) {
      if (o === 'toples') p.push({ s: ['cyl', 0.13 * s, 0.13 * s, 0.32 * s, 12], c: '#cfe6ff', p: [x, y + 0.16 * s, z] }, { s: ['cyl', 0.14 * s, 0.14 * s, 0.05 * s, 12], c: '#e05a4f', p: [x, y + 0.34 * s, z] }, ...[0, 1, 2].map((k): Part => ({ s: ['ball', 0.05 * s, 6], c: '#e9a94e', p: [x + (k - 1) * 0.05 * s, y + (0.08 + k * 0.06) * s, z], k: [1, 0.5, 1] })))
      else if (o === 'keranjang') p.push({ s: ['cyl', 0.24 * s, 0.18 * s, 0.2 * s, 14], c: '#c99a5b', p: [x, y + 0.1 * s, z] }, { s: ['torus', 0.23 * s, 0.03 * s], c: '#a8743f', p: [x, y + 0.2 * s, z], r: [Math.PI / 2, 0, 0] }, ...[0, 1, 2, 3].map((k): Part => ({ s: ['ball', 0.08 * s, 8], c: '#e0a560', p: [x + Math.cos(k * 1.57) * 0.1 * s, y + 0.23 * s, z + Math.sin(k * 1.57) * 0.1 * s], k: [1, 0.7, 1] })))
      else if (o === 'kue') p.push({ s: ['cyl', 0.06 * s, 0.1 * s, 0.12 * s, 10], c: '#fffaf2', p: [x, y + 0.06 * s, z] }, { s: ['cyl', 0.2 * s, 0.2 * s, 0.16 * s, 18], c: '#fff1e0', p: [x, y + 0.2 * s, z] }, { s: ['cyl', 0.205 * s, 0.205 * s, 0.04 * s, 18], c: '#ff8fb1', p: [x, y + 0.27 * s, z] }, ...[0, 1, 2, 3, 4].map((k): Part => ({ s: ['ball', 0.03 * s, 6], c: '#e63950', p: [x + Math.cos(k * 1.26) * 0.13 * s, y + 0.31 * s, z + Math.sin(k * 1.26) * 0.13 * s] })))
      else p.push({ s: ['cyl', 0.18 * s, 0.2 * s, 0.34 * s, 10], c: '#efe3c8', p: [x, y + 0.17 * s, z] }, { s: ['ball', 0.16 * s, 8], c: '#f6ecd8', p: [x, y + 0.35 * s, z], k: [1, 0.5, 1] }, { s: ['torus', 0.17 * s, 0.015 * s], c: '#c48d62', p: [x, y + 0.3 * s, z], r: [Math.PI / 2, 0, 0] })
    }
    return p
  },
  lantai: (o) => {
    if (o === 'papan' || o === 'catur') return D.lantai(o)
    if (o === 'bata') {
      const p: Part[] = []
      for (let ix = 0; ix < 16; ix++) for (let iz = 0; iz < 14; iz++) p.push({ s: ['box', 0.48, 0.02, 0.38], c: (ix * 3 + iz) % 4 === 0 ? '#d47a5e' : (ix + iz) % 2 ? '#c86a4f' : '#cf7357', p: [-3.8 + ix * 0.5 + (iz % 2) * 0.25, 0.01, -2.4 + iz * 0.4] })
      return p
    }
    const p = D.lantai('papan')
    p.push({ s: ['cyl', 1.2, 1.2, 0.025, 32], c: '#e9c27a', p: [0, 0.03, 1.15] }, { s: ['cyl', 1.0, 1.0, 0.026, 32], c: '#fff6dc', p: [0, 0.032, 1.15] })
    for (let k = 0; k < 8; k++) p.push({ s: ['ball', 0.09, 8], c: k % 2 ? '#d9a24a' : '#e9c27a', p: [Math.cos(k * 0.785) * 0.78, 0.035, 1.15 + Math.sin(k * 0.785) * 0.78], k: [0.6, 0.2, 1.3], r: [0, -k * 0.785, 0] })
    return p
  },
  pajangan: (o) => {
    const x = -4.0
    if (o === 'jam' || o === 'piala') return D.pajangan(o)
    if (o === 'resep') return [{ s: ['box', 0.05, 0.8, 0.7], c: WOOD, p: [x, 1.85, -0.4] }, { s: ['box', 0.055, 0.66, 0.56], c: '#fff6e6', p: [x + 0.01, 1.85, -0.4] }, ...[0, 1, 2, 3].map((k): Part => ({ s: ['box', 0.06, 0.03, 0.36 - (k % 2) * 0.12], c: '#8a5a3b', p: [x + 0.04, 2.05 - k * 0.12, -0.4] }))]
    if (o === 'rak') {
      const p: Part[] = [{ s: ['box', 0.26, 0.05, 1.3], c: WOOD, p: [x + 0.12, 1.7, -0.3] }]
      for (let k = 0; k < 4; k++) p.push({ s: ['cyl', 0.07, 0.07, 0.16, 10], c: ['#e05a4f', '#f2c14e', '#8f5fb8', '#e9876b'][k], p: [x + 0.13, 1.81, -0.82 + k * 0.34] }, { s: ['cyl', 0.075, 0.075, 0.03, 10], c: '#fffaf2', p: [x + 0.13, 1.9, -0.82 + k * 0.34] })
      return p
    }
    return []
  },
}

// ---------------------------------------------------------------------------------------------- buket (etalase & dipegang)
const STAR = '#ffd166'
export function bouquetParts(b: Bq): Part[] {
  const m = menuOf(b.f)
  const paper = paperOf(b.paper).color
  const ribbon = ribbonOf(b.ribbon).color
  const s = b.big ? 1.2 : 1
  const n = b.big ? 5 : 3
  const p: Part[] = []
  if (b.f === 'meja') {
    // karangan meja: keranjang rendah + banyak kepala bunga
    p.push({ s: ['cyl', 0.16 * s, 0.12 * s, 0.12 * s, 12], c: '#c99a5b', p: [0, 0.06 * s, 0] }, { s: ['torus', 0.15 * s, 0.018 * s], c: ribbon, p: [0, 0.12 * s, 0], r: [Math.PI / 2, 0, 0] })
    p.push({ s: ['ball', 0.15 * s, 10], c: '#5fa84a', p: [0, 0.17 * s, 0], k: [1.1, 0.55, 1.1] })
    for (let k = 0; k < n + 3; k++) p.push({ s: ['ball', 0.05 * s, 8], c: m.colors[k % m.colors.length], p: [Math.cos(k * 1.3) * 0.1 * s, (0.22 + (k % 2) * 0.03) * s, Math.sin(k * 1.3) * 0.1 * s] })
  } else {
    // kertas pembungkus: kerucut terbalik + simpul pita + tangkai di bawah
    p.push({ s: ['cone', 0.12 * s, 0.26 * s, 9], c: paper, p: [0, 0.15 * s, 0], r: [Math.PI, 0, 0] })
    p.push({ s: ['ball', 0.035 * s, 8], c: ribbon, p: [0, 0.07 * s, 0.03 * s], k: [1.6, 1, 1] })
    p.push({ s: ['cyl', 0.012 * s, 0.012 * s, 0.07 * s, 5], c: '#4f9a4a', p: [0, 0.0, 0] })
    p.push({ s: ['ball', 0.09 * s, 8], c: '#5fa84a', p: [0, 0.28 * s, -0.02 * s], k: [1.2, 0.6, 1] })
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + 0.4
      const r = k === 0 ? 0 : 0.065 * s
      const c = m.colors[k % m.colors.length]
      const y = (k === 0 ? 0.36 : 0.32) * s
      if (b.f === 'lavender') p.push({ s: ['cone', 0.028 * s, 0.13 * s, 6], c, p: [Math.cos(a) * r, y + 0.03 * s, Math.sin(a) * r] })
      else if (b.f === 'tulip') p.push({ s: ['cyl', 0.045 * s, 0.03 * s, 0.07 * s, 6], c, p: [Math.cos(a) * r, y, Math.sin(a) * r] })
      else if (b.f === 'matahari') p.push({ s: ['cyl', 0.065 * s, 0.065 * s, 0.02 * s, 10], c, p: [Math.cos(a) * r, y, Math.sin(a) * r + 0.02], r: [1.2, 0, 0] }, { s: ['cyl', 0.03 * s, 0.03 * s, 0.022 * s, 8], c: '#7a4a24', p: [Math.cos(a) * r, y + 0.006, Math.sin(a) * r + 0.03], r: [1.2, 0, 0] })
      else p.push({ s: ['ball', (b.f === 'melati' ? 0.038 : 0.05) * s, 8], c, p: [Math.cos(a) * r, y, Math.sin(a) * r] })
    }
  }
  if (b.fresh) p.push({ s: ['ball', 0.028, 6], c: STAR, p: [0.1 * s, 0.42 * s, 0.04] }, { s: ['cone', 0.02, 0.05, 4], c: STAR, p: [0.1 * s, 0.46 * s, 0.04] })
  return p
}
// ---------------------------------------------------------------------------------------------- roti (Fase 5a)
// model prosedural kecil cel anime dari bentuk dasar (warna-verteks, material toon yang SAMA): 0 shader/tekstur baru
const TOP_C: Record<string, string> = { keju: '#ffd666', cokelat: '#6b3f26', meses: '#3e2418', kelapa: '#fbf7ec' }
/** roti di atas piring kecil; `raw` = adonan di oven (pucat, belum mengembang) */
export function breadParts(b: Pick<Bread, 'f' | 'top' | 'fresh'>, raw = false): Part[] {
  const m = rotiOf(b.f)
  const c0 = raw ? '#f3dfbf' : m.colors[0]
  const c1 = raw ? '#f7e9d0' : m.colors[1]
  const p: Part[] = [{ s: ['cyl', 0.15, 0.13, 0.025, 14], c: raw ? '#7a6a62' : '#fffaf2', p: [0, 0.012, 0] }]
  let topY = 0.12
  switch (b.f) {
    case 'sobek':
      for (let i = 0; i < 4; i++) p.push({ s: ['ball', 0.068, 8], c: c0, p: [(i % 2 ? 1 : -1) * 0.055, 0.075, (i < 2 ? 1 : -1) * 0.05], k: [1, 0.78, 1] })
      p.push({ s: ['ball', 0.04, 6], c: c1, p: [0, 0.1, 0] })
      topY = 0.13
      break
    case 'tawar':
      p.push({ s: ['box', 0.22, 0.12, 0.13], c: c1, p: [0, 0.085, 0] }, { s: ['ball', 0.11, 10], c: c0, p: [0, 0.15, 0], k: [1.05, 0.45, 0.62] })
      topY = 0.19
      break
    case 'donat':
      p.push({ s: ['torus', 0.072, 0.038], c: c0, p: [0, 0.06, 0], r: [Math.PI / 2, 0, 0] }, { s: ['torus', 0.07, 0.03], c: raw ? c0 : c1, p: [0, 0.08, 0], r: [Math.PI / 2, 0, 0], k: [1, 1, 0.6] })
      topY = 0.1
      break
    case 'croissant':
      for (let i = 0; i < 5; i++) {
        const a = -1.1 + i * 0.55
        const r = i === 2 ? 0.06 : i === 1 || i === 3 ? 0.05 : 0.035
        p.push({ s: ['ball', r, 8], c: i % 2 ? c1 : c0, p: [Math.sin(a) * 0.09, 0.05 + r * 0.6, Math.cos(a) * 0.05 - 0.02], k: [1, 0.8, 1] })
      }
      topY = 0.12
      break
    case 'pandan':
      p.push({ s: ['cyl', 0.1, 0.11, 0.12, 14], c: c0, p: [0, 0.085, 0] }, { s: ['cyl', 0.1, 0.1, 0.012, 14], c: c1, p: [0, 0.148, 0] }, { s: ['cyl', 0.025, 0.025, 0.014, 8], c: '#5a8f4a', p: [0, 0.152, 0] })
      topY = 0.16
      break
    case 'abon':
      p.push({ s: ['ball', 0.1, 10], c: c0, p: [0, 0.08, 0], k: [1, 0.72, 1] })
      for (let k = 0; k < 5; k++) p.push({ s: ['ball', 0.04, 6], c: raw ? c0 : c1, p: [Math.cos(k * 1.26) * 0.04, 0.14, Math.sin(k * 1.26) * 0.04], k: [1, 0.5, 1] })
      topY = 0.16
      break
    case 'lapis':
      for (let k = 0; k < 6; k++) p.push({ s: ['box', 0.17, 0.024, 0.12], c: k % 2 ? c1 : c0, p: [0, 0.037 + k * 0.024, 0] })
      topY = 0.18
      break
    case 'klepon':
    case 'onde':
      for (let k = 0; k < 3; k++) p.push({ s: ['ball', 0.048, 8], c: c0, p: [Math.cos(k * 2.09) * 0.055, 0.07, Math.sin(k * 2.09) * 0.055] })
      if (!raw) for (let k = 0; k < 6; k++) p.push({ s: ['ball', 0.012, 4], c: c1, p: [Math.cos(k * 1.05) * 0.06, 0.1 + (k % 2) * 0.01, Math.sin(k * 1.05) * 0.06] })
      topY = 0.11
      break
  }
  if (!raw && b.top) {
    const c = TOP_C[b.top]
    if (b.top === 'cokelat') p.push({ s: ['ball', 0.07, 8], c, p: [0, topY - 0.005, 0], k: [1, 0.25, 0.9] })
    else for (let k = 0; k < 7; k++) p.push({ s: b.top === 'kelapa' ? ['ball', 0.014, 4] : ['box', b.top === 'keju' ? 0.03 : 0.022, 0.012, 0.012], c, p: [Math.cos(k * 0.9) * (0.02 + (k % 3) * 0.018), topY, Math.sin(k * 0.9) * (0.02 + (k % 3) * 0.018)], r: [0, k * 0.7, 0] })
  }
  if (!raw && b.fresh) p.push({ s: ['ball', 0.028, 6], c: STAR, p: [0.11, topY + 0.06, 0.04] }, { s: ['cone', 0.02, 0.05, 4], c: STAR, p: [0.11, topY + 0.1, 0.04] })
  return p
}
/** satu-satunya jalur dari barang toko → potongan 3D: roti TIDAK boleh lewat bouquetParts (menuOf(roti) = undefined → crash Canvas) */
// eslint-disable-next-line react-refresh/only-export-components -- diekspor untuk tes regresi tokoparts
export const itemParts = (b: Item) => (isBread(b) ? breadParts(b) : bouquetParts(b))

const heldCache = new Map<string, ReturnType<typeof mergeAll>>()
const bqKey = (b: Item) => (isBread(b) ? `${b.f}|${b.top}|${b.fresh ? 1 : 0}` : `${b.f}|${b.big}|${b.paper}|${b.ribbon}|${b.fresh ? 1 : 0}`)
function heldMesh(b: Item) {
  const k = bqKey(b)
  let m = heldCache.get(k)
  if (!m) {
    m = mergeAll([build(itemParts(b))])
    heldCache.set(k, m)
  }
  return m!
}
function BqMesh({ b, scale = 1, lift = 0 }: { b: Item; scale?: number; lift?: number }) {
  const m = heldMesh(b)
  return <mesh geometry={m.geometry} material={m.material} scale={scale} position={[0, -0.1 + lift, 0.02]} userData={LIVE} />
}

// ---------------------------------------------------------------------------------------------- tokoh
const lookOf = (id: string): Look => TOKO_LOOKS[id] ?? (LOOKS as Record<string, Look>)[id] ?? TOKO_LOOKS.w1
const custPos = new Map<string, THREE.Vector3>()
const tmp = new THREE.Vector3()
const DOOR = new THREE.Vector3(SPOT.pintu[0], 0, SPOT.pintu[1])
const OUT = new THREE.Vector3(SPOT.luar[0], 0, SPOT.luar[1])

function targetOf(c: Cust, out: THREE.Vector3) {
  if (c.state === 'out') return out.copy(OUT)
  if (c.seat >= 0) return out.set(SEATS[c.seat][0], 0, SEATS[c.seat][1])
  const s = STANDS[Math.max(0, c.stand)]
  return out.set(s[0], 0, s[1])
}

function Customer({ c }: { c: Cust }) {
  const ref = useRef<THREE.Group>(null)
  const st = useRef({ pos: DOOR.clone(), speed: 0, yaw: -Math.PI / 2, via: true })
  const look = lookOf(c.look)
  useEffect(() => {
    custPos.set(c.key, st.current.pos)
    return () => void custPos.delete(c.key)
  }, [c.key])
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const g = ref.current
    if (!g) return
    const S = st.current
    const goal = targetOf(c, tmp)
    // masuk: lewat ambang pintu dulu (tidak menembus meja)
    const d = Math.hypot(goal.x - S.pos.x, goal.z - S.pos.z)
    // kecepatan dipilih supaya jalan masuk ≈ WALK_IN detik (state mesin & gambar seirama)
    const v = c.state === 'out' ? 1.9 : c.state === 'in' ? Math.max(1.2, 3.9 / WALK_IN) : 1.6
    let moving = false
    if (d > 0.04) {
      const k = Math.min(1, (v * dt) / d)
      S.pos.x += (goal.x - S.pos.x) * k
      S.pos.z += (goal.z - S.pos.z) * k
      const want = Math.atan2(goal.x - S.pos.x, goal.z - S.pos.z)
      let dy = want - S.yaw
      dy = Math.atan2(Math.sin(dy), Math.cos(dy))
      S.yaw += dy * (1 - Math.exp(-10 * dt))
      moving = true
    } else {
      // diam: menghadap Putri lalu menoleh separuh ke arah kamera (¾, wajah terbaca); duduk menghadap depan
      const toPutri = Math.atan2(SPOT.putri[0] - S.pos.x, SPOT.putri[1] - S.pos.z)
      const want = c.seat >= 0 && c.state !== 'happy' ? 0.15 : toPutri * 0.5
      let dy = want - S.yaw
      dy = Math.atan2(Math.sin(dy), Math.cos(dy))
      S.yaw += dy * (1 - Math.exp(-6 * dt))
    }
    S.speed += ((moving ? 0.8 : 0) - S.speed) * (1 - Math.exp(-10 * dt))
    g.position.copy(S.pos)
    g.rotation.y = S.yaw
  })
  const seated = c.state === 'bench' && Math.hypot(st.current.pos.x - SEATS[Math.max(0, c.seat)][0], st.current.pos.z - SEATS[Math.max(0, c.seat)][1]) < 0.1
  return (
    <group ref={ref} position={DOOR.toArray()} userData={LIVE} name={'pelanggan-' + c.key}>
      <Chibi
        look={look}
        speed={() => st.current.speed}
        sit={() => c.state === 'bench' && Math.hypot(st.current.pos.x - SEATS[Math.max(0, c.seat)][0], st.current.pos.z - SEATS[Math.max(0, c.seat)][1]) < 0.12}
        wave={c.state === 'happy'}
        act={!seated && c.state === 'wait' ? 'wait' : undefined}
        hold={c.got && c.state === 'out' ? <BqMesh b={c.got} scale={0.9} /> : undefined}
        // menatap Putri hanya saat dipilih / sedang dilayani; selain itu kepala lurus ¾ ke kamera (wajah terbaca)
        attend={() => {
          const r = useShop.getState()
          const on = (r.sel?.kind === 'cust' && r.sel.key === c.key) || (r.give?.key === c.key && r.t - r.give.t < 1.2)
          return on ? [SPOT.putri[0], SPOT.putri[1]] : null
        }}
      />
    </group>
  )
}

/** Putri: di balik meja kasir; pindah ke meja rangkai / oven saat menyiapkan; pose hold saat menyerahkan barang */
function Putri({ shop }: { shop: ShopId }) {
  const ref = useRef<THREE.Group>(null)
  const st = useRef({ x: SPOT.putri[0], z: SPOT.putri[1], speed: 0, yaw: 0 })
  const [atTable, setAtTable] = useState(false)
  const [holding, setHolding] = useState<Item | null>(null)
  const meja = shop === 'roti' ? OVEN_SPOT : SPOT.meja
  // celemek toko (lemari Fase 5b): dipakai otomatis di toko ini kalau sudah dibeli; look tetap & dipin
  const look = useWardrobeLook(shop)
  // hook uji (dev / --mode hooks): look Putri yang sedang dipakai di toko (cek celemek otomatis di tools/lemari-flow.mjs)
  if (HOOKS) Object.assign(window, { __putriLook: look })
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const g = ref.current
    if (!g) return
    const r = useShop.getState()
    let lastMade: (typeof r.pops)[number] | undefined
    for (const p of r.pops) if (p.kind === 'made') lastMade = p
    const giving = !!r.give && r.t - r.give.t < 0.75
    // merangkai: ember/kertas dipilih atau buket baru saja jadi → ke meja rangkai. Menyerahkan selalu di kasir.
    const table = !giving && ((!!r.prep.paper && r.sel === null) || (!!lastMade && r.t - lastMade.t < 1.1))
    if (table !== atTable) setAtTable(table)
    const want = giving ? r.give!.bq : null
    if (want !== holding) setHolding(want)
    const [gx, gz] = table ? meja : SPOT.putri
    const S = st.current
    const d = Math.hypot(gx - S.x, gz - S.z)
    let moving = false
    if (d > 0.03) {
      const k = Math.min(1, (2.6 * dt) / d)
      S.x += (gx - S.x) * k
      S.z += (gz - S.z) * k
      moving = true
    }
    // hadap: ke pelanggan yang dipilih / yang sedang dilayani; ke depan kalau tidak ada
    let face = 0
    const key = r.give && r.t - r.give.t < 1.2 ? r.give.key : r.sel?.kind === 'cust' ? r.sel.key : null
    const p = key ? custPos.get(key) : null
    if (moving) face = Math.atan2(gx - S.x, gz - S.z)
    else if (p) face = THREE.MathUtils.clamp(Math.atan2(p.x - S.x, p.z - S.z), -0.9, 0.9)
    // di depan oven: badan menoleh ke oven, separuh ke kamera (wajah tetap terlihat)
    else if (table && shop === 'roti') face = -2.3
    let dy = face - S.yaw
    dy = Math.atan2(Math.sin(dy), Math.cos(dy))
    S.yaw += dy * (1 - Math.exp(-8 * dt))
    S.speed += ((moving ? 0.9 : 0) - S.speed) * (1 - Math.exp(-10 * dt))
    // naik/turun panggung kasir dengan halus
    const wantY = onDais(S.x, S.z) ? DAIS_H : 0
    g.position.set(S.x, g.position.y + (wantY - g.position.y) * (1 - Math.exp(-14 * dt)), S.z)
    g.rotation.y = S.yaw
  })
  return (
    <group ref={ref} position={[SPOT.putri[0], DAIS_H, SPOT.putri[1]]} userData={LIVE} name="putri-toko">
      <Chibi look={look} speed={() => st.current.speed} act={atTable && !holding ? 'knead' : undefined} hold={holding ? <BqMesh b={holding} scale={isBread(holding) ? 1.6 : 1.4} lift={isBread(holding) ? 0.02 : 0.12} /> : undefined} attend={() => null} />
    </group>
  )
}

/** buket melayang dari tangan Putri ke pelanggan (0,4 dtk) setelah pose hold */
function Flying() {
  const ref = useRef<THREE.Group>(null)
  const give = useShop((r) => r.give)
  const m = useMemo(() => (give ? heldMesh(give.bq) : null), [give])
  useFrame(() => {
    const g = ref.current
    if (!g || !give) return
    const r = useShop.getState()
    const k = (r.t - give.t - 0.75) / 0.4
    const to = custPos.get(give.key)
    g.visible = k >= 0 && k <= 1 && !!to
    if (!g.visible || !to) return
    const e = k * k * (3 - 2 * k)
    g.position.set(THREE.MathUtils.lerp(SPOT.putri[0], to.x, e), 1.0 + Math.sin(k * Math.PI) * 0.45, THREE.MathUtils.lerp(SPOT.putri[1] + 0.3, to.z, e))
  })
  if (!m) return null
  return (
    <group ref={ref} visible={false} userData={LIVE}>
      <mesh geometry={m.geometry} material={m.material} />
    </group>
  )
}

// ---------------------------------------------------------------------------------------------- isi toko yang berubah
function Merged({ parts, name, cast = true }: { parts: Part[][]; name: string; cast?: boolean }) {
  const m = useMemo(() => mergeAll(parts.map((p) => build(p))), [parts])
  useEffect(() => () => m?.geometry.dispose(), [m])
  const invalidateShadow = useThree((s) => s.gl)
  useEffect(() => void (invalidateShadow.shadowMap.needsUpdate = true), [m, invalidateShadow])
  if (!m) return null
  return <mesh geometry={m.geometry} material={m.material} castShadow={cast} receiveShadow name={name} />
}

function Room({ shop }: { shop: ShopId }) {
  const parts = useMemo(() => [roomParts(shop)], [shop])
  return <Merged parts={parts} name="toko-ruang" />
}

/**
 * isi ember (bunga) / baki adonan (roti): satu per menu yang terbuka (bahan dasar tak terbatas). Roti: ditambah isi
 * oven (adonan pucat saat memanggang, roti matang saat siap) — SATU mesh, dibangun ulang hanya saat slot berganti
 * keadaan (kosong/memanggang/matang), bukan tiap detik hitung mundur.
 */
function Prep({ shop }: { shop: ShopId }) {
  const recipes = useGame((s) => s.shop[shop]?.recipes.join(','))
  const served = useGame((s) => s.shop[shop]?.served ?? 0)
  const oven = useGame((s) => (shop === 'roti' ? ovenOf(s).map((o) => (o ? `${o.f}:${o.left > 0 ? 'b' : 'r'}:${o.fresh ? '*' : ''}` : '-')).join(',') : ''))
  const parts = useMemo(() => {
    void recipes
    void served
    const p: Part[] = []
    if (shop === 'roti') {
      openMenuRoti().forEach((m, i) => {
        const [x, , z] = bucketAt(i)
        for (let k = 0; k < 3; k++) p.push({ s: ['ball', 0.055, 8], c: '#f3dfbf', p: [x - 0.09 + k * 0.09, 0.405, z], k: [1, 0.7, 1] })
        p.push({ s: ['ball', 0.035, 6], c: m.colors[0], p: [x, 0.43, z + 0.09] }) // contoh warna menu di depan baki
      })
      oven.split(',').forEach((s, i) => {
        if (s === '-') return
        const [f, st, fr] = s.split(':') as [RotiId, string, string]
        const [x, y, z] = ovenAt(i)
        for (const q of breadParts({ f, top: '', fresh: fr === '*' }, st === 'b')) p.push({ ...q, p: [q.p[0] + x, q.p[1] + y - 0.17, q.p[2] + z - 0.12] })
      })
    } else
      openMenuBunga().forEach((m, i) => {
        const [x, , z] = bucketAt(i)
        p.push({ s: ['ball', 0.14, 8], c: '#5fa84a', p: [x, 0.34, z], k: [1, 0.5, 1] })
        for (let k = 0; k < 6; k++) p.push({ s: ['ball', m.id === 'melati' ? 0.04 : 0.055, 8], c: m.colors[k % m.colors.length], p: [x + Math.cos(k * 1.05) * 0.08, 0.42 + (k % 2) * 0.05, z + Math.sin(k * 1.05) * 0.08] })
      })
    return [p]
  }, [recipes, served, oven, shop])
  return <Merged parts={parts} name="toko-ember" cast={false} />
}

function ShelfStock({ shop }: { shop: ShopId }) {
  const shelf = useGame((s) => shelfOf(shop, s))
  const m = useMemo(() => mergeAll(shelf.map((b, i) => build(itemParts(b), slotAt(i), 0))), [shelf])
  const gl = useThree((s) => s.gl)
  useEffect(() => () => m?.geometry.dispose(), [m])
  useEffect(() => void (gl.shadowMap.needsUpdate = true), [m, gl])
  if (!m) return null
  return <mesh geometry={m.geometry} material={m.material} castShadow receiveShadow name="toko-etalase" userData={LIVE} />
}

function ShopDecor({ shop }: { shop: ShopId }) {
  const decor = useGame((s) => s.shop[shop]?.decor)
  const parts = useMemo(() => SHOP_DECOR[shop].map((sl) => (shop === 'roti' ? DR : D)[sl.id]?.(decorPick(decor ?? {}, sl)) ?? []), [decor, shop])
  return <Merged parts={parts} name="toko-dekor" />
}

// ---------------------------------------------------------------------------------------------- kamera, cahaya, jangkar
const camPos = new THREE.Vector3()
const camLook = new THREE.Vector3()
const proj = new THREE.Vector3()
function Rig() {
  const { camera, size, gl } = useThree()
  const first = useRef(true)
  useFrame(({ clock }, dtRaw) => {
    const dt = Math.min(dtRaw, 0.1)
    // buku toko terbuka = waktu toko berhenti (tidak ada yang terlewat saat membaca)
    if (!useShop.getState().book) tick(dt)
    PAINT.uWindT.value = clock.elapsedTime
    PAINT.uShade.value.setRGB(0.95, 0.78, 0.82, THREE.LinearSRGBColorSpace)
    PAINT.uCloud.value = 0
    PAINT.uCut.value = 0
    PAINT.uPlayer.value.set(0, -99, 0)
    const aspect = size.width / size.height
    const portrait = aspect < 0.8
    const cam = camera as THREE.PerspectiveCamera
    // diorama ¾ curam (±38° landscape, ±48° potret): kepala pelanggan & daun meja kasir jatuh DI BAWAH Putri di layar,
    // jadi wajah + badan atasnya selalu terlihat. Potret lebih curam supaya kedalaman ruang mengisi tinggi layar.
    if (portrait) {
      camPos.set(0.45, 9.0, 7.6)
      camLook.set(0.2, 0.05, 0.3)
    } else {
      camPos.set(0.75, 6.1, 6.9)
      camLook.set(0.45, 0.72, -0.3)
    }
    const fov = portrait ? 45 : aspect < 1.45 ? 42.5 : 37
    if (Math.abs(cam.fov - fov) > 0.01 || first.current) {
      cam.fov = fov
      cam.updateProjectionMatrix()
    }
    // napas kamera sangat halus (tanpa gerak saat prefers-reduced-motion)
    if (!REDUCED) camPos.x += Math.sin(clock.elapsedTime * 0.2) * 0.06
    if (first.current) camera.position.copy(camPos)
    else camera.position.lerp(camPos, 1 - Math.exp(-3 * dt))
    camera.lookAt(camLook)
    camera.updateMatrixWorld()
    first.current = false
    // tokoh tidak masuk peta bayangan (bayangan kontak Blob); peta hanya digambar ulang saat isi berubah
    gl.shadowMap.autoUpdate = false
    // jangkar overlay HTML
    const r = useShop.getState()
    for (const [id, el] of tags) {
      const w = anchorOf(id, r)
      if (!w) {
        el.style.visibility = 'hidden'
        continue
      }
      proj.copy(w).project(camera)
      let x = (proj.x * 0.5 + 0.5) * size.width
      let y = (-proj.y * 0.5 + 0.5) * size.height
      const m = Number(el.dataset.clamp ?? 0)
      if (m) {
        // batas kiri/kanan boleh beda (gelembung yang melebar ke satu sisi)
        x = THREE.MathUtils.clamp(x, Number(el.dataset.cl ?? m), size.width - Number(el.dataset.cr ?? m))
        y = THREE.MathUtils.clamp(y, Number(el.dataset.clampy ?? m), size.height - m)
      }
      el.style.visibility = ''
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`
    }
  })
  return null
}
const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const aw = new THREE.Vector3()
function anchorOf(id: string, r: ReturnType<typeof useShop.getState>): THREE.Vector3 | null {
  // "#n" di akhir id = elemen ke-n di titik yang sama (mis. beberapa pop di atas satu pelanggan)
  const [kind, rest] = id.split('#')[0].split(':')
  if (kind === 'c' || kind === 'h') {
    const p = custPos.get(rest)
    if (!p) return null
    const c = r.custs.find((x) => x.key === rest)
    const sit = c?.state === 'bench'
    return aw.set(p.x, kind === 'h' ? (sit ? 1.25 : 1.62) : sit ? 0.55 : 0.72, p.z)
  }
  if (kind === 'shelf') return aw.set(...slotAt(Number(rest))).setY(slotAt(Number(rest))[1] + 0.2)
  if (kind === 'oven') return aw.set(...ovenAt(Number(rest)))
  if (kind === 'meja') return r.shop === 'roti' ? aw.set(-2.84, 1.95, -1.7) : aw.set(TABLE[0], 0.95, TABLE[2] + 0.45)
  if (kind === 'ember') return aw.set(-2.95, 0.4, -0.4)
  if (kind === 'putri') return aw.set(SPOT.putri[0], 1.75 + DAIS_H, SPOT.putri[1])
  if (kind === 'etalase') return aw.set(2.4, 1.85, -1.4)
  return null
}

function Lights() {
  const light = useRef<THREE.DirectionalLight>(null)
  const root = useThree((s) => s.scene)
  useEffect(() => {
    const l = light.current
    if (!l) return
    root.add(l.target)
    l.target.position.set(0, 0, -0.4)
    return () => void root.remove(l.target)
  }, [root])
  return (
    <>
      {/* konfigurasi lampu SAMA dengan desa (hemi + 1 directional berbayang + fog linear) → 0 program baru */}
      <hemisphereLight args={['#fff1e2', '#d9a77f', 1.05]} />
      <directionalLight
        ref={light}
        position={[4.5, 8, 3.5]}
        intensity={1.75}
        color="#fff0dc"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-camera-near={1}
        shadow-camera-far={24}
        shadow-bias={-0.0005}
        shadow-normalBias={0.05}
        shadow-intensity={0.6}
      />
      <fog attach="fog" args={['#3a2a2c', 60, 130]} />
      <color attach="background" args={['#3b2a2e']} />
    </>
  )
}

// tokoh tidak menjatuhkan bayangan peta (Chibi menyalakan castShadow untuk warga; dimatikan sebelum Post menggambar)
function NoCharShadows() {
  const scene = useThree((s) => s.scene)
  useFrame(() => {
    for (const o of scene.children) {
      if (!o.name.startsWith('pelanggan-') && o.name !== 'putri-toko') continue
      o.traverse((m) => {
        if ((m as THREE.Mesh).isMesh) m.castShadow = false
      })
    }
  }, 0.5)
  return null
}

// ---------------------------------------------------------------------------------------------- adegan
export default function TokoWorld() {
  // 12 look pelanggan lewat + Rara & Bima dibangun SEKARANG (layar masih hitam) dan dipin selama di toko
  useState(() => {
    for (const l of Object.values(TOKO_LOOKS)) holdLook(l)
    return 0
  })
  useEffect(() => () => Object.values(TOKO_LOOKS).forEach(releaseLook), [])
  const custs = useShop((r) => r.custs)
  // toko yang dibuka (Bunga / Roti): adegan, lampu, kamera, & look pelanggan SAMA; isi ditukar lewat data
  const shop = useShop((r) => r.shop)
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    gl.shadowMap.needsUpdate = true
  }, [gl, shop])
  if (HOOKS) Object.assign(window, { __tokoScene: { custPos, levelNow, shelfCap } })
  return (
    <>
      <Lights />
      <Room shop={shop} />
      <Prep shop={shop} />
      <ShopDecor shop={shop} />
      <ShelfStock shop={shop} />
      <Putri key={shop} shop={shop} />
      {custs.map((c) => (
        <Customer key={c.key} c={c} />
      ))}
      <Flying />
      <Rig />
      <NoCharShadows />
      <Post />
    </>
  )
}
