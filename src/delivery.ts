import { create } from 'zustand'
import { useGame, type Delivery } from './store'

// C3 — Antar Kilat versi COZY (arahan Galih: tanpa tekanan waktu, tanpa hukuman).
//  - Setelah pesanan selesai dirangkai, pemain BOLEH mengantar sendiri (jalan kaki atau motor bebas),
//    atau menitipkannya ke Pak Pos. Hadiah pesanan (bintang & hati) sudah diberikan di toko dan TIDAK
//    pernah berkurang: bintang tetap dari kesabaran merangkai di dapur/toko.
//  - Tidak ada timer. Kue/buket bergoyang saat belok tajam atau menabrak — cuma visual lucu;
//    penerima hanya berkomentar lucu soal goyangannya, hadiahnya sama.
//  - Hadiah mengantar sendiri: kantong bonus 10 ✿, ucapan khusus penerima, stiker setelah 5 antaran.

export type Kind = Delivery['kind']
// tujuan antar per penerima: [x, z, keterangan tempat]. Dek Rara & Mas Bima belum punya tokoh 3D → pintu rumahnya.
export const DEST: Record<string, [number, number, string]> = {
  'Dek Rara': [-11.8, -17.9, 'pintu rumah Dek Rara (utara, dekat sawah)'],
  'Mas Bima': [6.9, 7.6, 'pintu rumah Mas Bima (dekat gerbang)'],
  'Dek Bintang': [3.25, 29.5, 'Dek Bintang di Pantai Selatan'],
  'Pak Pos': [1.4, 10.45, 'kotak surat Pak Pos di gerbang'],
  'Kakek Laut': [-9.6, 31, 'Kakek Laut di dermaga'],
  'Bu Melati': [27.4, -2.3, 'Bu Melati di toko bunga'],
  'Pak Roti': [10.8, 0.9, 'Pak Roti di toko kue'],
}
export const destOf = (who: string) => DEST[who] ?? DEST['Pak Pos']

// ucapan terima kasih khusus penerima (pengantar sendiri)
export const THANKS: Record<string, string> = {
  'Dek Rara': 'Dek Rara membuka pintu sambil lompat-lompat: "Yeay! Diantar langsung! Makasih, Kak!"',
  'Mas Bima': 'Mas Bima tersenyum lebar: "Pas banget, adikku lagi ulang tahun. Makasih, ya!"',
  'Dek Bintang': 'Dek Bintang sampai menitipkan layang-layangnya sebentar: "Wah! Buat aku? Makasih, Kak!"',
  'Pak Pos': 'Pak Pos tertawa: "Biasanya aku yang mengantar. Hari ini aku yang diantar. Terima kasih!"',
  'Kakek Laut': 'Kakek Laut meletakkan pancingnya: "Hoho, kiriman dari darat. Pas sekali buat teman menunggu ikan."',
  'Bu Melati': 'Bu Melati menepuk tangan: "Diantar sendiri? Manis sekali kamu."',
  'Pak Roti': 'Pak Roti mengangguk puas: "Kiriman untuk tukang roti. Jarang-jarang, nih!"',
}
// komentar soal goyangan (tidak memengaruhi hadiah sama sekali)
export function wobbleLine(kind: Kind, peak: number) {
  const thing = kind === 'kue' ? 'kuenya' : 'buketnya'
  if (peak < 0.35) return `${thing} masih rapi sekali. pelan-pelan memang paling enak ♥`
  if (peak < 0.75) return `${thing} sedikit miring, tapi tetap cantik ♥`
  return `${thing} goyang-goyang sampai lucu bentuknya. hehe, tetap disambut senang ♥`
}

export const DELIVER_DIST = 1.7

// pilihan "antar sendiri / titip Pak Pos" setelah pesanan selesai
export const useDeliveryOffer = create<{ offer: Delivery | null }>(() => ({ offer: null }))
// goyangan sekarang (0..1), puncak selama perjalanan; dibaca kotak 3D & UI
export const wobble = { v: 0, peak: 0, kick: 0 }

export function offerDelivery(d: Delivery) {
  // satu antaran sekaligus; kalau masih membawa pesanan lain, yang baru langsung dibawa Pak Pos (tanpa rugi apa pun)
  if (useGame.getState().delivery) return false
  useDeliveryOffer.setState({ offer: d })
  return true
}
