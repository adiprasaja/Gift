import { LOOKS, type Accessory, type Look } from '../content'
import { APRONS, GOWNS, HEADS, storyLocked } from '../lemari'
import { LEMARI0, type LemariSave } from '../migrate'
import type { ShopId } from '../shopData'
import { useGame } from '../store'
import { useFinale } from '../theater'

// Look Putri dari lemari (Fase 5b). Tanpa three.js (dites di node).
//
// - Rambut TIDAK pernah berubah: semua look di sini menyalin skin/hair/hairStyle/rig dari LOOKS.her.
// - Objek Look DIPAKAI ULANG per kombinasi (Map kunci string): Chibi membangun ulang hanya kalau identitas objek
//   berubah, dan pin (holdLook) bekerja per objek. Kombinasi bawaan (gaun cerita + tiara, tanpa barang) = LOOKS.her
//   itu sendiri → gaun cerita yang dipin, tidak pernah dibuang.
// - Kunci cerita (storyLocked) hanya berubah bersamaan dengan pergantian fase (tirai PhaseWipe menutup layar) atau
//   tamat/main ulang; ganti baju di lemari terjadi di bawah kilau lemari (LemariHud). Jadi pembangunan ulang tidak
//   pernah terlihat di frame yang terbuka.

export type Wear = LemariSave['wear']
const looks = new Map<string, Look>()

export function lookFor(w: Wear, apron?: string): Look {
  const gown = GOWNS[w.gaun] ?? GOWNS.cerita
  const head = HEADS[w.kepala] ?? HEADS.tiara
  const plain = w.gaun === 'cerita' && head.acc === 'tiara' && w.bawa !== 'tas' && !apron
  if (plain) return LOOKS.her
  const key = JSON.stringify([w.gaun, w.kepala, w.bawa === 'tas', apron ?? ''])
  let l = looks.get(key)
  if (!l) {
    const her = LOOKS.her
    const acc: Accessory[] = [head.acc, 'necklace']
    if (w.bawa === 'tas') acc.push('bag')
    if (apron) acc.push('apron')
    l = {
      ...her,
      top: gown.top,
      bottom: gown.bottom,
      accent: gown.accent,
      acc,
      ...(gown.picnic && { gown: 'picnic' as const }),
      ...(apron && { apron }),
      ...(head.color && { item: head.color }),
    }
    looks.set(key, l)
  }
  return l
}
export const lookCount = () => looks.size

/** look Putri di dunia/rumah: gaun cerita selama terkunci, selain itu pakaian lemari */
export function herLook(g = useGame.getState(), finale = useFinale.getState().step): Look {
  if (storyLocked(g, finale)) return LOOKS.her
  return lookFor({ ...LEMARI0.wear, ...g.lemari?.wear })
}
export function useHerLook(): Look {
  const finale = useFinale((s) => s.step)
  const locked = useGame((s) => storyLocked(s, finale))
  const wear = useGame((s) => s.lemari?.wear)
  return locked ? LOOKS.her : lookFor({ ...LEMARI0.wear, ...wear })
}

/** look Putri di adegan toko: pakaian lemari + celemek toko itu (warna tetap per toko) kalau sudah dibeli */
export function shopLook(g = useGame.getState(), shop?: ShopId): Look {
  const w = { ...LEMARI0.wear, ...g.lemari?.wear }
  const apron = shop && g.lemari?.owned.includes(`celemek:${shop}`) ? APRONS[shop] : undefined
  return lookFor(w, apron)
}
export function useWardrobeLook(shop?: ShopId): Look {
  const wear = useGame((s) => s.lemari?.wear)
  const has = useGame((s) => !!shop && !!s.lemari?.owned.includes(`celemek:${shop}`))
  return lookFor({ ...LEMARI0.wear, ...wear }, has && shop ? APRONS[shop] : undefined)
}

/** payung terbuka: dipilih di slot "bawa" dan (gerimis di luar rumah, atau sedang dipilih di lemari) */
export const umbrellaOn = (g = useGame.getState()) => g.lemari?.wear.bawa === 'payung'
