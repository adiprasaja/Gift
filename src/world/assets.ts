import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { toon, toonMap, toonWind } from './toon'

// Model 3D CC0 (Quaternius & KayKit) di public/models, dikompres meshopt oleh tools/fetch-assets.mjs.
// Semua material diganti ke MeshToonMaterial (otomatis ikut shader lukisan toon.ts) dan
// warnanya digeser ke palet pastel supaya serasi dengan dunia.

export const modelUrl = (name: string) => `${import.meta.env.BASE_URL}models/${name}.glb`
export function useModel(name: string) {
  return useGLTF(modelUrl(name))
}
export function preloadModels(names: string[]) {
  for (const n of names) useGLTF.preload(modelUrl(n))
}

// Tinggi asli (unit model) tidak seragam antar pack; prop dinormalkan ke tinggi target dalam meter.
export const PROP_H: Record<string, number> = {
  tree_puff: 3.5,
  tree_fruit: 3.5,
  bush_puff: 0.9,
  bush_fruit: 0.9,
  plant_large: 0.35,
  tree_common1: 3.8,
  tree_common2: 3.7,
  tree_common3: 4.2,
  tree_birch: 5,
  tree_willow: 4.6,
  tree_pine1: 4.6,
  tree_pine2: 4.2,
  tree_palm1: 4.8,
  tree_palm2: 4.6,
  tree_apple: 3.4,
  tree_orange: 3.4,
  bush: 0.95,
  bush_berry: 0.85,
  flowers: 0.42,
  flower_a: 0.42,
  flower_b: 0.5,
  mushroom: 0.22,
  pumpkin: 0.4,
  wheat: 0.9,
  corn: 1.4,
  lettuce: 0.3,
  watermelon: 0.35,
  rock_moss1: 0.6,
  rock_moss2: 0.5,
  rock1: 0.5,
  rock2: 0.45,
  stump: 0.45,
  log: 0.4,
  lily: 0.05,
  cart: 1.3,
  bench1: 0.85,
  bench2: 0.85,
  stand1: 2.4,
  stand2: 2.4,
  hay: 0.9,
  fence_q: 0.85,
  bags: 0.6,
  gazebo: 3.4,
  couch: 0.85,
  armchair: 0.85,
  bookshelf: 1.9,
  plant1: 0.9,
  plant3: 1.2,
  plant5: 0.7,
  plant7: 1.4,
  lamp_floor: 1.6,
  lamp_stand: 1.5,
  carpet_round: 0.02,
  carpet: 0.02,
  table_round: 0.6,
  chair: 0.9,
  shelf: 0.5,
  drawer: 0.9,
  nightstand: 0.6,
  curtains: 2.4,
  // KayKit (skala modelnya kecil: 1 unit = 1 petak heksagon)
  home_a_red: 3.6,
  home_a_blue: 3.6,
  home_a_yellow: 3.6,
  home_a_green: 3.6,
  home_b_red: 4.2,
  home_b_blue: 4.2,
  home_b_yellow: 4.2,
  home_b_green: 4.2,
  windmill: 7.5,
  well: 2.2,
  tavern: 5,
  market: 3.2,
  church: 6,
  stage_a: 1.2,
  bridge: 1.5,
  fence_wood: 0.8,
  fence_gate: 0.8,
  fence_stone: 0.7,
  barrel: 0.75,
  crate: 0.6,
  crate_small: 0.4,
  bucket: 0.35,
  sack: 0.55,
  wheelbarrow: 0.7,
  tent: 2,
  lumber: 0.6,
  ladder: 2,
  hill_trees: 6,
  mountain: 16,
  mountain2: 14,
}

// Warna per nama material: daun hijau segar, kayu hangat, atap koral, dinding krem.
const NAMED: Record<string, string> = {
  Green: '#7cc46e',
  Green_Light: '#a6d98a',
  Leaves: '#7cc46e',
  Wood: '#a47552',
  Wood_Light: '#d7ae84',
  Wood_Side: '#c49572',
  Plaster: '#fff3e2',
  RoofTiles: '#f08a7e',
  Windows: '#a8dcea',
  Stone: '#cfc7c2',
  Stone_Light: '#e6dfda',
  Stone_Dark: '#a79e9a',
  Grass: '#8fcf6e',
}

// Geser warna ke pastel: sedikit lebih terang & kalem, tanpa membuatnya pucat.
const hsl = { h: 0, s: 0, l: 0 }
export function pastel(c: THREE.Color, k = 1) {
  c.getHSL(hsl)
  hsl.s = THREE.MathUtils.lerp(hsl.s, hsl.s * 0.78, k)
  hsl.l = THREE.MathUtils.lerp(hsl.l, 0.16 + hsl.l * 0.84, k)
  return c.setHSL(hsl.h, hsl.s, hsl.l)
}

// Atlas warna KayKit (8x4 petak gradasi) versi pastel: merah -> merah muda, hijau -> mint.
let atlasCache: THREE.Texture | null = null
function pastelAtlas(src: THREE.Texture) {
  if (atlasCache) return atlasCache
  const img = src.image as HTMLImageElement | ImageBitmap | undefined
  if (!img || !('width' in img)) return src
  const cv = document.createElement('canvas')
  cv.width = Math.min(512, img.width)
  cv.height = Math.min(512, img.height)
  const x = cv.getContext('2d', { willReadFrequently: true })!
  x.drawImage(img as CanvasImageSource, 0, 0, cv.width, cv.height)
  const d = x.getImageData(0, 0, cv.width, cv.height)
  const c = new THREE.Color()
  for (let i = 0; i < d.data.length; i += 4) {
    c.setRGB(d.data[i] / 255, d.data[i + 1] / 255, d.data[i + 2] / 255, THREE.SRGBColorSpace)
    c.getHSL(hsl, THREE.SRGBColorSpace)
    let { h, s, l } = hsl
    // merah terang (warna tim / atap) -> merah muda; kayu cokelat tidak tersentuh (saturasi lebih rendah)
    if ((h < 0.02 || h > 0.94) && s > 0.55) {
      h = 0.965
      s *= 0.7
      l = Math.min(0.85, l * 1.12)
    }
    // hijau & biru tua -> versi kalem
    if (h > 0.25 && h < 0.5 && s > 0.45) s *= 0.62
    if (h > 0.5 && h < 0.7 && s > 0.45) s *= 0.7
    s *= 0.88
    l = 0.1 + l * 0.9
    c.setHSL(h, s, l, THREE.SRGBColorSpace)
    const o = { r: 0, g: 0, b: 0 }
    c.getRGB(o, THREE.SRGBColorSpace)
    d.data[i] = o.r * 255
    d.data[i + 1] = o.g * 255
    d.data[i + 2] = o.b * 255
  }
  x.putImageData(d, 0, 0)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.flipY = src.flipY
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  atlasCache = t
  return t
}

const matCache = new Map<THREE.Material, THREE.Material>()
// material asli -> material toon (di-cache, jadi ribuan instance berbagi material yang sama)
export function toonOf(m: THREE.Material, recolor?: Record<string, string>) {
  const key = recolor ? undefined : matCache.get(m)
  if (key) return key
  const src = m as THREE.MeshStandardMaterial
  let out: THREE.Material
  const named = recolor?.[src.name] ?? NAMED[src.name]
  // daun & rumput model ikut tertiup angin (batang tetap diam)
  const leafy = /^(Green|Green_Light|Leaves|Leaf|Leaves_.*|Palm.*Leaf.*|Bush.*)$/i.test(src.name)
  if (src.map) out = toonMap(pastelAtlas(src.map))
  else if (named && leafy) out = toonWind(named, 0.022)
  else if (named) out = toon(named)
  else if (leafy) out = toonWind('#' + pastel(src.color.clone()).getHexString(), 0.022)
  else out = toon('#' + pastel(src.color.clone()).getHexString())
  if (!recolor) matCache.set(m, out)
  return out
}

export interface PropPart {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  matrix: THREE.Matrix4 // relatif ke akar model, sudah termasuk skala normalisasi
  name: string
}
const partsCache = new Map<string, PropPart[]>()
// Pecah model menjadi daftar (geometri, material, matriks) yang sudah dinormalkan:
// alas di y=0, tengah di x/z=0, tinggi = PROP_H. Dipakai untuk instancing.
export function propParts(name: string, scene: THREE.Object3D, recolor?: Record<string, string>): PropPart[] {
  const key = name + (recolor ? JSON.stringify(recolor) : '')
  const hit = partsCache.get(key)
  if (hit) return hit
  scene.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(scene)
  const h = PROP_H[name] ?? 1
  const s = h / Math.max(0.001, box.max.y - box.min.y)
  const norm = new THREE.Matrix4().makeScale(s, s, s).multiply(new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2))
  const parts: PropPart[] = []
  scene.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    const mats = Array.isArray(m.material) ? m.material : [m.material]
    parts.push({ geometry: m.geometry, material: toonOf(mats[0], recolor), matrix: norm.clone().multiply(m.matrixWorld), name: m.name })
  })
  partsCache.set(key, parts)
  return parts
}

// skala normalisasi suatu model (untuk menempelkan benda lain pada ukurannya)
export function propScale(name: string, scene: THREE.Object3D) {
  const box = new THREE.Box3().setFromObject(scene)
  return (PROP_H[name] ?? 1) / Math.max(0.001, box.max.y - box.min.y)
}
