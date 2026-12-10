import { engine, hiss, noise, rnd, route, safe, tone } from './core'

// Suasana berlapis. Beberapa "ranjang" suara menyala terus dengan volume yang bergeser pelan
// (angin, ombak, air mancur, dengung ruangan), ditambah peristiwa acak (kicau burung, camar,
// jangkrik, lebah, detak jam) yang peluangnya ikut campuran saat ini.

export interface AmbMix {
  wind: number
  waves: number
  birds: number
  gulls: number
  bees: number
  fountain: number
  crickets: number
  room: number
  clock: number
}
const ZERO: AmbMix = { wind: 0, waves: 0, birds: 0, gulls: 0, bees: 0, fountain: 0, crickets: 0, room: 0, clock: 0 }
let mix: AmbMix = { ...ZERO }

interface Bed {
  g: GainNode
  stop: () => void
}
const beds: Partial<Record<'wind' | 'waves' | 'fountain' | 'room', Bed>> = {}

function bed(kind: 'wind' | 'waves' | 'fountain' | 'room'): Bed {
  const { ctx } = engine()
  const s = noise()
  s.loop = true
  const f = ctx.createBiquadFilter()
  const g = ctx.createGain()
  g.gain.value = 0.0001
  const lfo = ctx.createOscillator()
  const lg = ctx.createGain()
  const extra: AudioScheduledSourceNode[] = []
  if (kind === 'wind') {
    // angin: band-pass yang frekuensinya berayun pelan
    f.type = 'bandpass'
    f.frequency.value = 420
    f.Q.value = 0.6
    lfo.frequency.value = 0.07
    lg.gain.value = 260
    lfo.connect(lg).connect(f.frequency)
  } else if (kind === 'waves') {
    // ombak: low-pass + amplitudo naik-turun (ombak datang & pergi)
    f.type = 'lowpass'
    f.frequency.value = 560
    f.Q.value = 0.3
    const amp = ctx.createGain()
    amp.gain.value = 0.6
    lfo.frequency.value = 0.11
    lg.gain.value = 0.42
    lfo.connect(lg).connect(amp.gain)
    // desis buih di atasnya, ikut ayunan yang sama
    const foam = noise()
    foam.loop = true
    const ff = ctx.createBiquadFilter()
    ff.type = 'highpass'
    ff.frequency.value = 2600
    const fg = ctx.createGain()
    fg.gain.value = 0.18
    foam.connect(ff).connect(fg).connect(amp)
    foam.start()
    extra.push(foam)
    s.connect(f).connect(amp).connect(g)
    route(g, 'amb')
    s.start()
    lfo.start()
    return {
      g,
      stop() {
        s.stop()
        lfo.stop()
        foam.stop()
      },
    }
  } else if (kind === 'fountain') {
    f.type = 'bandpass'
    f.frequency.value = 2200
    f.Q.value = 0.5
    lfo.frequency.value = 3.1
    lg.gain.value = 300
    lfo.connect(lg).connect(f.frequency)
  } else {
    // dengung ruangan hangat
    f.type = 'lowpass'
    f.frequency.value = 180
    lfo.frequency.value = 0.05
    lg.gain.value = 20
    lfo.connect(lg).connect(f.frequency)
    const o = ctx.createOscillator()
    o.frequency.value = 55
    const og = ctx.createGain()
    og.gain.value = 0.04
    o.connect(og).connect(g)
    o.start()
    extra.push(o)
  }
  s.connect(f).connect(g)
  route(g, 'amb')
  s.start(0, Math.random())
  lfo.start()
  return {
    g,
    stop() {
      s.stop()
      lfo.stop()
      extra.forEach((x) => x.stop())
    },
  }
}

const BED_VOL = { wind: 0.06, waves: 0.12, fountain: 0.035, room: 0.08 }

function applyBeds() {
  safe(() => {
    const { ctx } = engine()
    for (const k of ['wind', 'waves', 'fountain', 'room'] as const) {
      const v = mix[k]
      if (v > 0.001 && !beds[k]) beds[k] = bed(k)
      const b = beds[k]
      if (!b) continue
      b.g.gain.setTargetAtTime(Math.max(0.0001, v * BED_VOL[k]), ctx.currentTime, 1.2)
      if (v <= 0.001) {
        // matikan sumbernya setelah memudar supaya tidak membebani CPU
        const ref = b
        setTimeout(() => {
          if (beds[k] === ref && mix[k] <= 0.001) {
            ref.stop()
            delete beds[k]
          }
        }, 6000)
      }
    }
  })
}

// ---- peristiwa acak

function bird() {
  const pan = rnd(-0.8, 0.8)
  const kind = Math.floor(Math.random() * 4)
  if (kind === 0) {
    // trill cepat
    const base = rnd(3200, 4200)
    for (let i = 0; i < 6; i++) tone(base * rnd(0.97, 1.03), 0.04, { type: 'sine', vol: 0.02, amb: true, at: i * 0.05, slide: 1.2, pan })
  } else if (kind === 1) {
    // dua nada siulan (seperti "tu-wit")
    const base = rnd(2200, 2800)
    tone(base, 0.12, { type: 'sine', vol: 0.025, amb: true, slide: 1.15, pan })
    tone(base * 1.3, 0.16, { type: 'sine', vol: 0.025, amb: true, at: 0.18, slide: 0.88, pan })
  } else if (kind === 2) {
    // ciap-ciap pipit
    const n = 2 + Math.floor(Math.random() * 3)
    const base = rnd(2600, 4000)
    for (let i = 0; i < n; i++) tone(base, 0.06, { type: 'sine', vol: 0.022, amb: true, at: i * 0.11, slide: 1.3, pan })
  } else {
    // nada turun panjang
    tone(rnd(3400, 3900), 0.35, { type: 'sine', vol: 0.018, amb: true, slide: 0.7, pan, vib: 22 })
  }
}
function gull() {
  const pan = rnd(-0.8, 0.8)
  const n = 1 + Math.floor(Math.random() * 3)
  for (let i = 0; i < n; i++) tone(rnd(900, 1100), 0.32, { type: 'sawtooth', vol: 0.012, amb: true, at: i * 0.38, slide: 0.72, lp: 2200, pan })
}
function cricket() {
  const pan = rnd(-0.9, 0.9)
  const f = rnd(4200, 5200)
  const pulses = 3 + Math.floor(Math.random() * 3)
  for (let i = 0; i < pulses; i++) tone(f, 0.025, { type: 'sine', vol: 0.014, amb: true, at: i * 0.045, pan })
}
function bee() {
  const pan = rnd(-0.7, 0.7)
  tone(rnd(190, 240), rnd(0.8, 1.6), { type: 'sawtooth', vol: 0.008, amb: true, lp: 900, vib: 9, attack: 0.3, pan })
}
let tickTock = 0
function clock() {
  tickTock ^= 1
  hiss(0.018, { type: 'bandpass', freq: tickTock ? 3600 : 2800, q: 6, vol: 0.05, bus: 'amb' })
}

let timer: ReturnType<typeof setInterval> | undefined
let lastClock = 0
function events() {
  const { ctx } = engine()
  if (ctx.state !== 'running') return
  const dt = 0.25
  // peluang per detik × campuran
  if (Math.random() < mix.birds * 0.45 * dt) bird()
  if (Math.random() < mix.gulls * 0.12 * dt) gull()
  if (Math.random() < mix.crickets * 4 * dt) cricket()
  if (Math.random() < mix.bees * 0.25 * dt) bee()
  if (mix.clock > 0 && ctx.currentTime - lastClock >= 1) {
    lastClock = ctx.currentTime
    clock()
  }
}

/** atur campuran suasana (nilai 0..1 per lapisan); pergeseran volume halus */
export function setAmbMix(m: Partial<AmbMix>) {
  mix = { ...ZERO, ...m }
  applyBeds()
  if (!timer) timer = setInterval(events, 250)
}

/** API lama: desa / ruangan / diam */
export function setAmbience(kind: 'village' | 'room' | 'none') {
  if (kind === 'village') setAmbMix({ wind: 0.7, waves: 0.5, birds: 1 })
  else if (kind === 'room') setAmbMix({ room: 0.6, clock: 1 })
  else setAmbMix({})
}

let hum: { stop: () => void } | null = null
/** dengung + ketik-ketik roda proyektor */
export function projectorHum(on: boolean) {
  safe(() => {
    const { ctx } = engine()
    if (on && !hum) {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = 60
      const f = ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = 240
      const g = ctx.createGain()
      g.gain.value = 0.0001
      g.gain.setTargetAtTime(0.05, ctx.currentTime, 0.6)
      // ketikan film di gigi proyektor: 18 Hz
      const clk = noise()
      clk.loop = true
      const cf = ctx.createBiquadFilter()
      cf.type = 'bandpass'
      cf.frequency.value = 2600
      cf.Q.value = 2
      const cg = ctx.createGain()
      cg.gain.value = 0
      const lfo = ctx.createOscillator()
      lfo.type = 'square'
      lfo.frequency.value = 18
      const lg = ctx.createGain()
      lg.gain.value = 0.05
      lfo.connect(lg).connect(cg.gain)
      clk.connect(cf).connect(cg).connect(g)
      o.connect(f).connect(g)
      route(g, 'amb')
      o.start()
      clk.start()
      lfo.start()
      hum = {
        stop() {
          g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4)
          setTimeout(() => {
            o.stop()
            clk.stop()
            lfo.stop()
          }, 1800)
        },
      }
    }
    if (!on && hum) {
      hum.stop()
      hum = null
    }
  })
}
