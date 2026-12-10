import { useMemo } from 'react'
import * as THREE from 'three'
import { toon, toonClean, toonWind } from '../toon'
import { Kit } from './build'
import { plankTex, plasterTex, stoneTex, tileTex } from './textures'

// Palet material standar kit. Warna bisa ditimpa per bangunan lewat `colors`.
// Kaca & lampu memakai material toon ber-cache yang sama dengan NightLights (Village.tsx),
// jadi ikut menyala hangat saat senja/malam tanpa kode tambahan.
export const BASE_COLORS = {
  plaster: '#fff2dc',
  stone: '#d9d2c6',
  wood: '#9b6440',
  woodDark: '#6f4630',
  trim: '#fff8ee',
  tile: '#e27a5f',
  tileDark: '#b9533f',
  shutter: '#8fb8a0',
  shutterD: '#6e9a82',
  door: '#a0613c',
  doorDark: '#6b3f27',
  metal: '#3e4a48',
  gold: '#f2c14e',
  pot: '#d0805a',
  soil: '#6b4a36',
  leaf: '#6fae5c',
  leafD: '#4f8c47',
  flowerA: '#ff7d99',
  flowerB: '#ffd166',
  flowerC: '#fff6fb',
  awningA: '#f59ab5',
  bread: '#d9954f',
  cakeA: '#ffe2b8',
  cakeB: '#8a5236',
  cakeC: '#ffc2d1',
  icing: '#fffaf2',
  icingP: '#ffb3c7',
  cherry: '#e0324b',
  awningB: '#fffaf2',
}
export type KitColors = Partial<Record<keyof typeof BASE_COLORS | string, string>>

const TEXTURED: Record<string, () => THREE.Texture> = {
  plaster: plasterTex,
  stone: stoneTex,
  wood: plankTex,
  woodDark: plankTex,
  tile: tileTex,
  door: plankTex,
}

export function kitMaterial(key: string, colors: KitColors = {}, extra: Record<string, THREE.Material> = {}): THREE.Material {
  if (extra[key]) return extra[key]
  if (key === 'glass') return toon('#bfe6ff', { emissive: '#7fbfe8' })
  if (key === 'lamp') return toon('#fff4cf', { emissive: '#ffd27a' })
  if (key === 'gold') return toon(colors.gold ?? BASE_COLORS.gold, { emissive: '#a37514' })
  const color = colors[key] ?? (BASE_COLORS as Record<string, string>)[key] ?? '#ff00ff'
  // daun, sulur & bunga di kit ikut tertiup angin
  if (key === 'leaf' || key === 'leafD' || key.startsWith('flower')) return toonWind(color, 0.012, true)
  const tex = TEXTURED[key]
  return toonClean(color, tex ? { map: tex() } : {})
}

/** render semua potongan Kit (gabungan per material) */
export function KitMesh({ build, colors, extra, shadow = true, deps = [] }: { build: (k: Kit) => void; colors?: KitColors; extra?: Record<string, THREE.Material>; shadow?: boolean; deps?: unknown[] }) {
  const parts = useMemo(() => {
    const k = new Kit()
    build(k)
    return k.merged()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return (
    <>
      {parts.map(({ key, geo }) => (
        <mesh key={key} geometry={geo} material={kitMaterial(key, colors, extra)} castShadow={shadow && key !== 'glass' && key !== 'lamp'} receiveShadow />
      ))}
    </>
  )
}
