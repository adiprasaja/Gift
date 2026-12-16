import type { CatId } from './catmenu'
import { showBanner } from './banner'

// Hadiah kedekatan kucing: tiap level (1..5) membuka satu hadiah.
// Level 1, 3, 5 = aksesori yang bisa dipakai kucing; level 2, 4 = pose baru di Photobooth.
// 'lonceng' | 'syal' | 'dasi' = aksesori leher dari lemari (Fase 5b, dibeli). Slot tetap SATU per kucing.
export type WearId = 'pita' | 'koki' | 'mahkota' | 'bunga' | 'pesta' | 'rangkai' | 'lonceng' | 'syal' | 'dasi'
export type PoseId = 'intip' | 'telinga' | 'peluk' | 'duo'
export interface BondGift {
  cat: CatId
  lvl: number
  kind: 'acc' | 'pose'
  id: WearId | PoseId
  name: string
}
export const BOND_GIFTS: BondGift[] = [
  { cat: 'choco', lvl: 1, kind: 'acc', id: 'pita', name: 'Pita Merah' },
  { cat: 'choco', lvl: 2, kind: 'pose', id: 'intip', name: 'Choco Mengintip' },
  { cat: 'choco', lvl: 3, kind: 'acc', id: 'koki', name: 'Topi Koki' },
  { cat: 'choco', lvl: 4, kind: 'pose', id: 'telinga', name: 'Telinga Kucing' },
  { cat: 'choco', lvl: 5, kind: 'acc', id: 'mahkota', name: 'Mahkota Emas' },
  { cat: 'cotton', lvl: 1, kind: 'acc', id: 'bunga', name: 'Bunga Telinga' },
  { cat: 'cotton', lvl: 2, kind: 'pose', id: 'peluk', name: 'Cotton Menempel' },
  { cat: 'cotton', lvl: 3, kind: 'acc', id: 'pesta', name: 'Topi Pesta' },
  { cat: 'cotton', lvl: 4, kind: 'pose', id: 'duo', name: 'Bertiga' },
  { cat: 'cotton', lvl: 5, kind: 'acc', id: 'rangkai', name: 'Mahkota Bunga' },
]
export type BondMax = Record<CatId, number>
export const giftOpen = (g: BondGift, max: BondMax) => Math.floor(max[g.cat]) >= g.lvl
export const giftsOpen = (max: BondMax) => BOND_GIFTS.filter((g) => giftOpen(g, max)).length

// spanduk untuk tiap level yang BARU pertama kali dicapai (main ulang cerita tidak mengulang spanduk)
export function announceGifts(cat: CatId, before: number, after: number) {
  for (const g of BOND_GIFTS)
    if (g.cat === cat && g.lvl > Math.floor(before) && g.lvl <= Math.floor(after))
      showBanner(g.name, g.kind === 'acc' ? 'pakaikan lewat menu kucing' : 'pose baru di Photobooth', g.kind === 'acc' ? '🎁' : '📷', `hadiah bond ${g.lvl}♥`)
}
