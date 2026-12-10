import { engine, route, type Bus } from './core'

// Sampler multi-sampel: satu rekaman tiap 3 semiton (FluidR3_GM, lihat tools/fetch-instruments.mjs);
// not lain digeser lewat playbackRate. Instrumen dimuat saat pertama dibutuhkan.

export type Inst = 'piano' | 'harp' | 'flute' | 'celesta' | 'pizz' | 'strings' | 'marimba' | 'musicbox' | 'glock' | 'bass' | 'choir' | 'horn'

// [midi bawah, midi atas, penguat (sampel asli ±-20 dB), menahan nada (loop)?]
const INST: Record<Inst, [number, number, number, boolean]> = {
  piano: [36, 84, 3.4, false],
  harp: [48, 84, 3.0, false],
  flute: [60, 87, 2.4, true],
  celesta: [60, 96, 2.6, false],
  pizz: [48, 72, 2.4, false],
  strings: [48, 72, 3.2, true],
  marimba: [48, 84, 3.2, false],
  musicbox: [60, 96, 2.4, false],
  glock: [72, 96, 2.0, false],
  bass: [36, 60, 3.0, false],
  choir: [48, 72, 2.6, true],
  horn: [48, 72, 2.2, true],
}

type Bank = Map<number, AudioBuffer>
const banks = new Map<Inst, Bank>()
const loading = new Map<Inst, Promise<Bank>>()

export function loadInst(id: Inst): Promise<Bank> {
  const have = loading.get(id)
  if (have) return have
  const [lo, hi] = INST[id]
  const { ctx } = engine()
  const bank: Bank = new Map()
  const jobs: Promise<void>[] = []
  for (let m = lo; m <= hi; m += 3) {
    jobs.push(
      fetch(`/audio/inst/${id}/${m}.mp3`)
        .then((r) => {
          if (!r.ok) throw new Error(String(r.status))
          return r.arrayBuffer()
        })
        // Safari lama hanya kenal versi callback
        .then((ab) => new Promise<AudioBuffer>((res, rej) => ctx.decodeAudioData(ab, res, rej)))
        .then((b) => void bank.set(m, b))
        .catch(() => {}),
    )
  }
  const p = Promise.all(jobs).then(() => {
    banks.set(id, bank)
    return bank
  })
  loading.set(id, p)
  return p
}

export const loadAll = (ids: readonly Inst[]) => Promise.all(ids.map(loadInst))
export const isLoaded = (id: Inst) => banks.has(id)

// batas suara bersamaan (HP): yang paling tua dipudarkan
const MAX_VOICES = 36
const live: { g: GainNode; src: AudioBufferSourceNode; end: number }[] = []

export interface PlayOpts {
  vel?: number // 0..1
  dur?: number // lama ditahan (detik); kosong = biarkan meluruh alami
  bus?: Bus
  pan?: number
  release?: number
  attack?: number
  /** geser nada (cent), mis. untuk "humanize" */
  cents?: number
  /** low-pass (Hz) untuk mewarnai / meredam */
  lp?: number
  /** simpul tujuan khusus (mis. gain lagu untuk crossfade); default = bus */
  dest?: AudioNode
}

/** mainkan satu not pada waktu `when` (detik AudioContext). false bila instrumen belum termuat. */
export function play(id: Inst, midi: number, when: number, o: PlayOpts = {}): boolean {
  const bank = banks.get(id)
  if (!bank || bank.size === 0) return false
  const [lo, hi, gain, sustain] = INST[id]
  const { ctx } = engine()
  let s = lo + Math.round((midi - lo) / 3) * 3
  s = Math.max(lo, Math.min(hi - ((hi - lo) % 3), s))
  let buf = bank.get(s)
  if (!buf) {
    // sampel gagal dimuat: cari tetangga terdekat
    let best = Infinity
    for (const [k, b] of bank)
      if (Math.abs(k - midi) < best) {
        best = Math.abs(k - midi)
        buf = b
        s = k
      }
    if (!buf) return false
  }
  const t = Math.max(when, ctx.currentTime)
  const src = ctx.createBufferSource()
  src.buffer = buf
  src.playbackRate.value = Math.pow(2, (midi - s) / 12)
  if (o.cents) src.detune.value = o.cents
  const vel = o.vel ?? 0.7
  const peak = gain * (0.25 + 0.75 * vel * vel)
  const g = ctx.createGain()
  const attack = o.attack ?? (sustain ? 0.06 : 0.004)
  const release = o.release ?? (sustain ? 0.45 : 0.25)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + attack)
  const rate = src.playbackRate.value
  const natural = buf.duration / rate
  let end: number
  if (o.dur !== undefined) {
    // nada panjang pada instrumen tiup/gesek: putar bagian tengah sampel berulang
    if (sustain && o.dur > natural - 0.4) {
      src.loop = true
      src.loopStart = 0.7
      src.loopEnd = buf.duration - 0.25
    }
    const off = t + Math.max(attack + 0.01, o.dur)
    g.gain.setValueAtTime(peak, Math.max(t + attack, off - 0.001))
    g.gain.setTargetAtTime(0.0001, off, release / 3)
    end = off + release * 1.6
  } else {
    end = t + natural
    g.gain.setTargetAtTime(0.0001, end - 0.35, 0.1)
  }
  let tail: AudioNode = g
  if (o.lp) {
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = o.lp
    f.Q.value = 0.5
    g.connect(f)
    tail = f
  }
  src.connect(g)
  if (o.dest) {
    if (o.pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner()
      p.pan.value = o.pan
      tail.connect(p).connect(o.dest)
    } else tail.connect(o.dest)
  } else route(tail, o.bus ?? 'music', o.pan ?? 0)
  src.start(t)
  src.stop(end + 0.05)
  // bersihkan suara yang sudah selesai, lalu batasi jumlahnya
  const nowT = ctx.currentTime
  for (let i = live.length - 1; i >= 0; i--) if (live[i].end < nowT) live.splice(i, 1)
  live.push({ g, src, end })
  if (live.length > MAX_VOICES) {
    const old = live.shift()!
    try {
      old.g.gain.cancelScheduledValues(nowT)
      old.g.gain.setTargetAtTime(0.0001, nowT, 0.03)
      old.src.stop(nowT + 0.15)
    } catch {
      // sudah berhenti
    }
  }
  return true
}

/** hentikan semua not musik yang masih berbunyi (ganti lagu mendadak) */
export function releaseAll(tc = 0.2) {
  const { ctx } = engine()
  const t = ctx.currentTime
  for (const v of live.splice(0)) {
    try {
      v.g.gain.cancelScheduledValues(t)
      v.g.gain.setTargetAtTime(0.0001, t, tc)
      v.src.stop(t + tc * 6)
    } catch {
      // sudah berhenti
    }
  }
}
