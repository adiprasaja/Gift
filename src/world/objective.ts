import { EVIDENCE } from '../content'
import { destOf } from '../delivery'
import { allReels, allSolved, useGame } from '../store'
import { spotOf, TOYS, toyFlag, type SpotId } from './layout'

// Tujuan aktif cerita sebagai titik di peta (tanpa three.js, jadi bisa dibaca UI).
// Dipakai pilar cahaya + panah di dunia, kompas di atas layar, dan peta Jurnal.

type G = ReturnType<typeof useGame.getState>
export interface Target {
  id: SpotId
  x: number
  z: number
  name?: string // label khusus (mis. barang kesukaan Cotton); default PLACE_NAME[id]
}
const at = (id: SpotId): Target => {
  const s = spotOf(id)
  return { id, x: s.at[0], z: s.at[1] }
}
function nearest(ids: SpotId[], px: number, pz: number): Target | null {
  let best: Target | null = null
  let bd = Infinity
  for (const id of ids) {
    const t = at(id)
    const d = Math.hypot(t.x - px, t.z - pz)
    if (d < bd) {
      bd = d
      best = t
    }
  }
  return best
}

// Sama dengan urutan teks tujuan (questText di App), tapi menghasilkan tempat.
export function objectiveTarget(g: G, px: number, pz: number): Target | null {
  if (g.phase === 'interior') {
    if (!g.gave) return at('in-me')
    if (!g.watched) return at('in-tv')
    if (!g.wished) return at('in-cake')
    if (!g.letterRead) return at('in-letter')
    return at('in-laptop')
  }
  if (g.phase !== 'world') return null
  // C3: pemain sendiri yang memilih mengantar → penunjuk arah ke penerima sampai pesanan diserahkan
  if (g.delivery) {
    const [x, z] = destOf(g.delivery.who)
    return { id: 'antar', x, z, name: `antar ke ${g.delivery.who}` }
  }
  if (g.unlocked) return at('house')
  if (g.mochi === 'lost') {
    // barang kesukaan Cotton terdekat, lalu Cotton yang tertidur
    let best: Target | null = null
    let bd = Infinity
    for (const t of TOYS) {
      if (g.flags.includes(toyFlag(t.id))) continue
      const d = Math.hypot(t.at[0] - px, t.at[1] - pz)
      if (d < bd) {
        bd = d
        best = { id: 'mochi', x: t.at[0], z: t.at[1], name: t.name }
      }
    }
    return best ?? at('mochi')
  }
  if (g.mochi === 'following' || (g.mochi === 'home' && !g.flower)) return at('florist')
  const code = allSolved(g.solved)
  const reels = allReels(g.reels)
  const reelSpots: SpotId[] = []
  if (!g.reels.includes('roti')) reelSpots.push('roti')
  if (!g.reels.includes('laut')) reelSpots.push('laut')
  if (!g.reels.includes('cotton') && g.mochi === 'unknown') reelSpots.push('florist')
  const codeSpots = EVIDENCE.filter((e) => !g.solved.includes(e.id)).map((e) => e.id as SpotId)
  if (!code || !reels) return nearest([...(code ? [] : codeSpots), ...(reels ? [] : reelSpots)], px, pz)
  if (!g.flower) return at('florist')
  return at('house')
}

// Diisi tiap frame oleh Stage (posisi pemain, arah kamera, tujuan), dibaca kompas & peta.
export const live = {
  x: 0,
  z: 0,
  drag: 0, // total seretan kamera (untuk tutorial)
  yaw: 0, // arah hadap kamera (radian, 0 = menghadap -z)
  scene: 'village' as 'village' | 'room',
  target: null as Target | null,
}

export const PLACE_NAME: Partial<Record<SpotId, string>> = {
  ticket: 'Panggung Komedi',
  prambanan: 'Bukit Candi',
  cake: 'Toko Kue',
  route: 'Parkiran Motor',
  house: 'Rumah Kita',
  florist: 'Toko Bunga',
  roti: 'Dapur Pak Roti',
  laut: 'Kakek Laut',
  mochi: 'Cotton',
  arcade: 'Arkade',
  photobooth: 'Photobooth',
  kid: 'Dek Bintang',
  rimba: 'Kak Rimba',
  kolam: 'Kolam Cemara',
  serangga: 'Tepi Hutan',
  bukit: 'Bangku Bukit',
  bingkai: 'Bingkai Foto',
  layang: 'Layang-layang',
  festival: 'Lapak Lentera',
  'in-me': 'Galih',
  'in-tv': 'Sofa',
  'in-cake': 'Kue',
  'in-letter': 'Surat',
  'in-laptop': 'Laptop',
}

