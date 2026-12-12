import { create } from 'zustand'
import { LITE, TABLET, TOUCH } from './quality'
import { grassQuality } from './grassQuality'

// Penurunan kualitas bertahap (B8). Satu tingkat tiap kali, dan bisa NAIK lagi setelah fps pulih:
//   0 penuh → 1 bayangan 15 Hz → 2 DPR 1,25 → 3 bloom mati → 4 DPR 1,0 → 5 rumput lebih pendek jaraknya
// Ayunan naik-turun diredam: naik perlu fps tinggi yang lama, dan kalau setelah naik langsung berat lagi,
// waktu tunggu berikutnya digandakan.

const LEVELS = [
  { hz: 30, dpr: 9, bloom: true, grass: 0 },
  { hz: 15, dpr: 9, bloom: true, grass: 0 },
  { hz: 15, dpr: 1.25, bloom: true, grass: 0 },
  { hz: 15, dpr: 1.25, bloom: false, grass: 0 },
  { hz: 15, dpr: 1, bloom: false, grass: 0 },
  { hz: 15, dpr: 1, bloom: false, grass: -8 },
]
export const LAST_LEVEL = LEVELS.length - 1
const DPR_MAX = LITE ? 1 : TOUCH ? 1.5 : 1.75
const FAR = grassQuality.far

/** dpr = rentang [1, maks] untuk prop Canvas (bukan setDpr), supaya render ulang React tidak mengembalikannya diam-diam */
export const useTier = create<{ level: number; dpr: [number, number] }>(() => ({ level: 0, dpr: [1, DPR_MAX] }))
/** dibaca tiap frame tanpa React */
export const tier = { shadowHz: LEVELS[0].hz, bloom: true }

export function setLevel(level: number) {
  const L = LEVELS[level]
  tier.shadowHz = L.hz
  tier.bloom = L.bloom
  grassQuality.far = FAR + L.grass
  useTier.setState({ level, dpr: [1, Math.min(DPR_MAX, L.dpr)] })
}

// bayangan: tablet 1536 (dulu 2048), HP/ringan 1024, desktop tetap 2048 di desa
export const shadowSize = (room: boolean) => (LITE || (TOUCH && !TABLET) ? 1024 : room || TABLET ? 1536 : 2048)

const WINDOW = 2 // detik per penilaian
const RISE = 6 // jendela lancar berturut-turut sebelum naik (±12 d)

/**
 * Penilai fps. `tick(dt)` dipanggil tiap frame dengan selisih waktu ASLI (detik).
 * `shed` dicoba lebih dulu saat berat (mis. mematikan AO desktop); true = ada yang dikurangi.
 */
export class Governor {
  private t = 0
  private n = 0
  private skip = 2 // jendela pertama (muat, kompilasi shader) tidak dihitung
  private slow = 0
  private good = 0
  private backoff = 1
  private sinceRise = Infinity
  private from = 0 // fps saat mulai turun
  private cap = 60 // layar yang dikunci 30 fps (mode hemat daya iPad): target ikut 30
  private shed: () => boolean
  constructor(shed: () => boolean = () => false) {
    this.shed = shed
  }

  tick(dt: number) {
    if (dt > 0.5) return this.reset() // tab baru kembali / jeda: bukan ukuran beban
    this.t += dt
    this.n++
    if (this.t < WINDOW) return
    const fps = this.n / this.t
    this.t = this.n = 0
    this.sinceRise++
    if (this.skip > 0) return void this.skip--
    this.judge(fps)
  }

  reset() {
    this.t = this.n = this.slow = this.good = 0
    this.skip = 1
  }

  private judge(fps: number) {
    const { level } = useTier.getState()
    if (fps > 40) this.cap = 60
    const low = this.cap === 30 ? 26 : 48
    const high = this.cap === 30 ? 28.5 : 56
    if (fps < low) {
      this.good = 0
      if (++this.slow < 2) return
      this.slow = 0
      if (this.shed()) return void (this.skip = 1)
      if (level === 0) this.from = fps
      if (level < LAST_LEVEL) {
        if (this.sinceRise <= 6) this.backoff = Math.min(16, this.backoff * 2)
        setLevel(level + 1)
        this.skip = 1
      } else if (this.cap === 60 && fps > 28 && fps < 32 && this.from > 28) {
        // sudah di dasar tapi fps tidak bergeser dari ±30: layarnya yang dikunci, bukan GPU-nya kalah
        this.cap = 30
        setLevel(0)
        this.skip = 1
      }
      return
    }
    this.slow = 0
    if (fps < high || level === 0) return void (this.good = 0)
    if (++this.good < RISE * this.backoff) return
    this.good = 0
    this.sinceRise = 0
    setLevel(level - 1)
    this.skip = 1
  }
}
