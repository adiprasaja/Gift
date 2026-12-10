import { useAmbient } from '../ambient'
import { useSettings } from '../settings'

// Mesin audio: satu AudioContext, beberapa bus (musik, suasana, efek, UI, suara tokoh),
// gema bersama (dua ruang: kecil & besar), kompresor + limiter di ujung, dan "ducking"
// (musik mengecil sebentar saat ada fanfare / film / dialog).
//
//   music ─┐                                  ┌─ verbS (ruang kecil) ─┐
//   amb  ──┤─ (vol) ─ dry ───────────────────►│                       ├─► glue ─► limiter ─► mute ─► out
//   fx   ──┤          └─ send ───────────────►└─ verbL (ruang besar) ─┘
//   ui   ──┤
//   voice ─┘

export type Bus = 'music' | 'amb' | 'fx' | 'ui' | 'voice'
export type Space = 'outdoor' | 'room' | 'hall' | 'dry'

interface Engine {
  ctx: AudioContext
  bus: Record<Bus, GainNode>
  send: Record<Bus, { s: GainNode; l: GainNode }>
  duck: GainNode
  mute: GainNode
  verbS: ConvolverNode
  verbL: ConvolverNode
}

let E: Engine | null = null
let noiseBuf: AudioBuffer | null = null
let space: Space = 'outdoor'

// berapa banyak tiap bus dikirim ke ruang kecil / besar, per jenis ruang
const SENDS: Record<Space, Record<Bus, [number, number]>> = {
  outdoor: { music: [0.06, 0.26], amb: [0, 0.08], fx: [0.1, 0.16], ui: [0.05, 0.04], voice: [0.06, 0.06] },
  room: { music: [0.22, 0.16], amb: [0.15, 0], fx: [0.26, 0.06], ui: [0.06, 0.03], voice: [0.2, 0.02] },
  hall: { music: [0.08, 0.42], amb: [0, 0.18], fx: [0.1, 0.32], ui: [0.05, 0.06], voice: [0.06, 0.14] },
  dry: { music: [0.04, 0.12], amb: [0, 0], fx: [0.04, 0.04], ui: [0.02, 0], voice: [0.02, 0] },
}

// impuls gema buatan: desis stereo yang meluruh, makin lama makin redup di frekuensi tinggi
function impulse(ctx: BaseAudioContext, seconds: number, decay: number, damp: number, pre = 0.012) {
  const rate = ctx.sampleRate
  const len = Math.floor(rate * seconds)
  const buf = ctx.createBuffer(2, len, rate)
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch)
    let lp = 0
    const p0 = Math.floor(pre * rate)
    for (let i = p0; i < len; i++) {
      const t = (i - p0) / (len - p0)
      // redaman tinggi naik seiring waktu: ekor lebih gelap
      const a = Math.min(0.96, damp + t * (0.97 - damp))
      lp = lp * a + (Math.random() * 2 - 1) * (1 - a)
      d[i] = lp * Math.pow(1 - t, decay) * (1 / (1 - a + 0.04)) * 0.5
    }
    // pantulan awal kecil supaya ruang terasa
    for (let k = 0; k < 6; k++) {
      const at = p0 + Math.floor((0.008 + Math.random() * 0.05) * rate)
      if (at < len) d[at] += (Math.random() < 0.5 ? -1 : 1) * (0.5 - k * 0.06)
    }
  }
  return buf
}

function build(): Engine {
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  const ctx = new AC({ latencyHint: 'interactive' })
  const mute = ctx.createGain()
  mute.gain.value = useAmbient.getState().muted ? 0 : 1
  // kompresor "lem" lembut lalu limiter keras di atasnya: tidak pernah pecah walau banyak suara
  const glue = ctx.createDynamicsCompressor()
  glue.threshold.value = -18
  glue.knee.value = 12
  glue.ratio.value = 2.6
  glue.attack.value = 0.008
  glue.release.value = 0.25
  const lim = ctx.createDynamicsCompressor()
  lim.threshold.value = -3.5
  lim.knee.value = 0
  lim.ratio.value = 20
  lim.attack.value = 0.001
  lim.release.value = 0.08
  const makeup = ctx.createGain()
  makeup.gain.value = 1.9
  glue.connect(makeup).connect(lim).connect(mute).connect(ctx.destination)

  const verbS = ctx.createConvolver()
  const verbL = ctx.createConvolver()
  verbS.buffer = impulse(ctx, 1.1, 3.2, 0.55)
  verbL.buffer = impulse(ctx, 2.9, 2.4, 0.4, 0.03)
  const verbOut = ctx.createGain()
  verbOut.gain.value = 0.9
  verbS.connect(verbOut)
  verbL.connect(verbOut)
  verbOut.connect(glue)

  const duck = ctx.createGain()
  duck.connect(glue)
  const bus = {} as Engine['bus']
  const send = {} as Engine['send']
  const names: Bus[] = ['music', 'amb', 'fx', 'ui', 'voice']
  for (const n of names) {
    const g = ctx.createGain()
    // musik lewat simpul duck, lainnya langsung
    g.connect(n === 'music' ? duck : glue)
    const s = ctx.createGain()
    const l = ctx.createGain()
    g.connect(s).connect(verbS)
    g.connect(l).connect(verbL)
    bus[n] = g
    send[n] = { s, l }
  }
  const e: Engine = { ctx, bus, send, duck, mute, verbS, verbL }
  applyVolumes(e, 0)
  applySpace(e, space, 0)

  useAmbient.subscribe((s) => mute.gain.setTargetAtTime(s.muted ? 0 : 1, ctx.currentTime, 0.06))
  useSettings.subscribe(() => applyVolumes(e, 0.06))
  // tab disembunyikan / HP dikunci: hentikan audio sepenuhnya (hemat baterai), lanjut saat kembali
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void ctx.suspend()
    else void ctx.resume()
  })
  return e
}

function applyVolumes(e: Engine, tc: number) {
  const s = useSettings.getState()
  const t = e.ctx.currentTime
  const set = (g: GainNode, v: number) => (tc ? g.gain.setTargetAtTime(v, t, tc) : (g.gain.value = v))
  // kurva kuadrat: slider terasa linear di telinga
  const m = s.music * s.music
  const f = s.sfx * s.sfx
  set(e.bus.music, 0.9 * m)
  set(e.bus.amb, 0.85 * m)
  set(e.bus.fx, f)
  set(e.bus.ui, 0.8 * f)
  set(e.bus.voice, 0.9 * f)
}

function applySpace(e: Engine, sp: Space, tc: number) {
  const t = e.ctx.currentTime
  for (const n of Object.keys(e.send) as Bus[]) {
    const [s, l] = SENDS[sp][n]
    if (tc) {
      e.send[n].s.gain.setTargetAtTime(s, t, tc)
      e.send[n].l.gain.setTargetAtTime(l, t, tc)
    } else {
      e.send[n].s.gain.value = s
      e.send[n].l.gain.value = l
    }
  }
}

export function engine(): Engine {
  if (!E) E = build()
  if (E.ctx.state === 'suspended' && !document.hidden) void E.ctx.resume()
  return E
}

/** kompatibel dengan API lama: { ctx, out (efek), amb } */
export function audio() {
  const e = engine()
  return { ctx: e.ctx, out: e.bus.fx, amb: e.bus.amb, music: e.bus.music, ui: e.bus.ui, voice: e.bus.voice }
}

export const audioReady = () => !!E && E.ctx.state === 'running'
export const now = () => engine().ctx.currentTime

/** jenis ruang (gema): desa = outdoor, ruang nonton = room, judul/finale/kredit = hall */
export function setSpace(sp: Space) {
  if (sp === space) return
  space = sp
  if (E) applySpace(E, sp, 0.6)
}

// ducking: musik mengecil ke `level` selama `sec` detik lalu pulih pelan
let duckUntil = 0
let duckLevel = 1
let duckTimer: ReturnType<typeof setTimeout> | undefined
export function duck(level: number, sec: number) {
  safe(() => {
    const e = engine()
    const t = e.ctx.currentTime
    if (t > duckUntil) duckLevel = 1
    duckLevel = Math.min(duckLevel, level)
    duckUntil = Math.max(duckUntil, t + sec)
    e.duck.gain.cancelScheduledValues(t)
    e.duck.gain.setTargetAtTime(duckLevel, t, 0.06)
    clearTimeout(duckTimer)
    duckTimer = setTimeout(
      () => {
        duckLevel = 1
        e.duck.gain.setTargetAtTime(1, e.ctx.currentTime, 0.5)
      },
      (duckUntil - t) * 1000,
    )
  })
}
/** musik mengecil terus (film, mis.) sampai dilepas */
export function holdDuck(level: number | null) {
  safe(() => {
    const e = engine()
    clearTimeout(duckTimer)
    duckUntil = 0
    e.duck.gain.setTargetAtTime(level ?? 1, e.ctx.currentTime, level === null ? 0.8 : 0.3)
  })
}

export function noise() {
  const { ctx } = engine()
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const s = ctx.createBufferSource()
  s.buffer = noiseBuf
  return s
}

export function safe(fn: () => void) {
  try {
    fn()
  } catch {
    // audio tidak wajib
  }
}

/** sambungkan sumber ke bus, lewat panner stereo bila pan ≠ 0 */
export function route(node: AudioNode, bus: Bus = 'fx', pan = 0) {
  const e = engine()
  if (pan && e.ctx.createStereoPanner) {
    const p = e.ctx.createStereoPanner()
    p.pan.value = Math.max(-1, Math.min(1, pan))
    node.connect(p).connect(e.bus[bus])
  } else node.connect(e.bus[bus])
}

export interface ToneOpts {
  type?: OscillatorType
  vol?: number
  at?: number
  slide?: number
  attack?: number
  amb?: boolean
  bus?: Bus
  pan?: number
  detune?: number
  /** low-pass opsional (Hz) supaya nada lebih lembut */
  lp?: number
  /** vibrato kecil (Hz) */
  vib?: number
}
// nada tunggal dengan amplop pendek
export function tone(freq: number, dur = 0.12, opts: ToneOpts = {}) {
  safe(() => {
    const { ctx } = engine()
    const t = ctx.currentTime + (opts.at ?? 0)
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = opts.type ?? 'triangle'
    o.frequency.setValueAtTime(freq, t)
    if (opts.detune) o.detune.value = opts.detune
    if (opts.slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * opts.slide), t + dur)
    let tail: AudioNode = g
    if (opts.lp) {
      const f = ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = opts.lp
      g.connect(f)
      tail = f
    }
    if (opts.vib) {
      const l = ctx.createOscillator()
      const lg = ctx.createGain()
      l.frequency.value = opts.vib
      lg.gain.value = freq * 0.012
      l.connect(lg).connect(o.frequency)
      l.start(t)
      l.stop(t + dur + 0.05)
    }
    const v = opts.vol ?? 0.15
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(v, t + (opts.attack ?? 0.008))
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g)
    route(tail, opts.amb ? 'amb' : (opts.bus ?? 'fx'), opts.pan ?? 0)
    o.start(t)
    o.stop(t + dur + 0.03)
  })
}

export interface HissOpts {
  type?: BiquadFilterType
  freq?: number
  to?: number
  q?: number
  vol?: number
  at?: number
  bus?: Bus
  pan?: number
  attack?: number
}
// semburan desis berfilter (langkah, cipratan, desir)
export function hiss(dur: number, opts: HissOpts = {}) {
  safe(() => {
    const { ctx } = engine()
    const t = ctx.currentTime + (opts.at ?? 0)
    const s = noise()
    const f = ctx.createBiquadFilter()
    const g = ctx.createGain()
    f.type = opts.type ?? 'lowpass'
    f.frequency.setValueAtTime(opts.freq ?? 1000, t)
    if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, t + dur)
    f.Q.value = opts.q ?? 0.8
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(opts.vol ?? 0.2, t + (opts.attack ?? Math.min(0.02, dur / 3)))
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    s.connect(f).connect(g)
    route(g, opts.bus ?? 'fx', opts.pan ?? 0)
    s.start(t, Math.random() * 1.5)
    s.stop(t + dur + 0.03)
  })
}

export const NOTE = (n: number) => 440 * Math.pow(2, (n - 69) / 12)
export const rnd = (a: number, b: number) => a + Math.random() * (b - a)
export const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]
