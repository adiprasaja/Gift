import { duck, engine, hiss, NOTE, rnd, route, safe, tone } from './core'
import { degree } from './music'
import { isLoaded, play, type Inst } from './sampler'

// Efek suara. Yang bernada memakai sampel instrumen (celesta, glock, marimba, harpa) dan ikut
// kunci lagu yang sedang main, jadi selalu harmonis dengan musik. Tiap efek punya variasi
// kecil (nada / volume acak) supaya tidak terdengar seperti mesin.

/** not sampel di bus efek, jatuh ke nada sintetis kalau sampel belum siap */
function sn(inst: Inst, midi: number, at = 0, vel = 0.6, o: { pan?: number; dur?: number; bus?: 'fx' | 'ui' } = {}) {
  safe(() => {
    const { ctx } = engine()
    const ok = isLoaded(inst) && play(inst, midi, ctx.currentTime + at, { vel, pan: o.pan, dur: o.dur, bus: o.bus ?? 'fx' })
    if (!ok) tone(NOTE(midi), o.dur ?? 0.25, { type: 'triangle', vol: 0.06 + vel * 0.06, at, pan: o.pan, bus: o.bus ?? 'fx' })
  })
}

// suara tokoh: suku kata pendek lewat dua filter formant (vokal ikut huruf yang diketik)
const FORMANT: Record<string, [number, number]> = {
  a: [800, 1250],
  i: [320, 2300],
  u: [360, 820],
  e: [480, 1900],
  o: [520, 900],
}
// warna suara per pembicara: [nada dasar Hz, jenis]
const VOICE: Record<string, [number, 'talk' | 'cat' | 'tick']> = {
  me: [150, 'talk'],
  her: [300, 'talk'],
  melati: [270, 'talk'],
  roti: [135, 'talk'],
  laut: [115, 'talk'],
  bintang: [360, 'talk'],
  pos: [170, 'talk'],
  rimba: [190, 'talk'], // Fase 4: Kak Rimba
  oyen: [620, 'cat'],
  mochi: [760, 'cat'],
  narrator: [0, 'tick'],
  note: [0, 'tick'],
  tag: [0, 'tick'],
}
let lastVowel = 'a'
function babble(who: string, ch: string, pitchMul: number) {
  const [f0, kind] = VOICE[who] ?? [220 * pitchMul, 'talk']
  const { ctx } = engine()
  const t = ctx.currentTime
  if (kind === 'tick') {
    // narasi: ketukan kertas lembut + nada kecil
    hiss(0.03, { type: 'bandpass', freq: 3200, q: 2, vol: 0.035, bus: 'voice' })
    tone(rnd(1150, 1250), 0.03, { type: 'sine', vol: 0.016, bus: 'voice' })
    return
  }
  const c = ch.toLowerCase()
  const v = 'aiueo'.includes(c) ? c : 'bcdfghjklmnpqrstvwxyz'.includes(c) ? lastVowel : 'a'
  lastVowel = v
  if (kind === 'cat') {
    tone(f0 * rnd(0.95, 1.12), 0.07, { type: 'sine', vol: 0.05, slide: rnd(1.1, 1.35), bus: 'voice' })
    return
  }
  const o = ctx.createOscillator()
  o.type = 'sawtooth'
  const f = f0 * rnd(0.92, 1.12)
  o.frequency.setValueAtTime(f, t)
  o.frequency.exponentialRampToValueAtTime(f * rnd(0.85, 1.1), t + 0.08)
  const [a, b] = FORMANT[v]
  const g = ctx.createGain()
  const out = ctx.createGain()
  out.gain.setValueAtTime(0.0001, t)
  out.gain.exponentialRampToValueAtTime(0.11, t + 0.012)
  out.gain.exponentialRampToValueAtTime(0.0001, t + 0.085)
  const f1 = ctx.createBiquadFilter()
  f1.type = 'bandpass'
  f1.frequency.value = a
  f1.Q.value = 6
  const f2 = ctx.createBiquadFilter()
  f2.type = 'bandpass'
  f2.frequency.value = b
  f2.Q.value = 8
  const g2 = ctx.createGain()
  g2.gain.value = 0.6
  o.connect(g)
  g.connect(f1).connect(out)
  g.connect(f2).connect(g2).connect(out)
  route(out, 'voice')
  o.start(t)
  o.stop(t + 0.1)
}

let stepAlt = 0
export const snd = {
  // ---- UI
  click() {
    tone(rnd(1650, 1800), 0.035, { type: 'sine', vol: 0.05, bus: 'ui' })
    hiss(0.025, { type: 'bandpass', freq: 4200, q: 1.5, vol: 0.05, bus: 'ui' })
  },
  tap() {
    // "pop" kertas: dentum kecil + klik
    tone(rnd(480, 540), 0.07, { type: 'sine', vol: 0.11, slide: 1.6, bus: 'ui' })
    hiss(0.03, { type: 'bandpass', freq: 3000, q: 1.2, vol: 0.05, bus: 'ui' })
  },
  back() {
    tone(620, 0.08, { type: 'sine', vol: 0.09, slide: 0.6, bus: 'ui' })
    hiss(0.03, { type: 'bandpass', freq: 2400, q: 1.2, vol: 0.04, bus: 'ui' })
  },
  confirm() {
    sn('celesta', degree(4), 0, 0.5, { bus: 'ui' })
    sn('celesta', degree(7), 0.06, 0.55, { bus: 'ui' })
    tone(520, 0.06, { type: 'sine', vol: 0.06, slide: 1.5, bus: 'ui' })
  },
  toggle(on = true) {
    tone(on ? 900 : 700, 0.05, { type: 'square', vol: 0.025, lp: 2400, bus: 'ui' })
    tone(on ? 1350 : 520, 0.06, { type: 'sine', vol: 0.05, at: 0.04, bus: 'ui' })
  },
  hover() {
    tone(rnd(2300, 2500), 0.02, { type: 'sine', vol: 0.018, bus: 'ui' })
  },
  open() {
    hiss(0.22, { type: 'bandpass', freq: 600, to: 2400, q: 0.9, vol: 0.06, bus: 'ui' })
    sn('harp', degree(0, 60), 0.02, 0.35, { bus: 'ui' })
    sn('harp', degree(4, 60), 0.07, 0.35, { bus: 'ui' })
  },
  close() {
    hiss(0.18, { type: 'bandpass', freq: 2200, to: 600, q: 0.9, vol: 0.05, bus: 'ui' })
    sn('harp', degree(4, 60), 0, 0.3, { bus: 'ui' })
    sn('harp', degree(0, 60), 0.06, 0.3, { bus: 'ui' })
  },
  page() {
    hiss(0.16, { type: 'highpass', freq: 1800, to: 5000, vol: 0.07, bus: 'ui', attack: 0.04 })
    hiss(0.1, { type: 'lowpass', freq: 900, vol: 0.05, bus: 'ui', at: 0.05 })
  },
  // ---- suara tokoh (dialog)
  type(pitch = 1, who = '', ch = 'a') {
    safe(() => babble(who, ch, pitch))
  },
  // ---- dunia
  step(surface: 'grass' | 'wood' | 'stone' | 'sand', pan = 0) {
    stepAlt ^= 1
    const v = stepAlt ? 1 : 0.85
    if (surface === 'grass') {
      hiss(0.09, { type: 'bandpass', freq: rnd(2200, 3200), q: 0.7, vol: 0.05 * v, pan })
      hiss(0.06, { type: 'lowpass', freq: 500, vol: 0.06 * v, pan })
    } else if (surface === 'wood') {
      tone(rnd(150, 185), 0.07, { type: 'sine', vol: 0.09 * v, slide: 0.7, pan })
      hiss(0.05, { type: 'bandpass', freq: rnd(700, 900), q: 3, vol: 0.09 * v, pan })
    } else if (surface === 'sand') {
      hiss(0.14, { type: 'lowpass', freq: rnd(1200, 1600), to: 400, vol: 0.06 * v, pan, attack: 0.03 })
    } else {
      hiss(0.04, { type: 'highpass', freq: rnd(2600, 3400), vol: 0.05 * v, pan })
      tone(rnd(260, 320), 0.03, { type: 'sine', vol: 0.035 * v, pan })
    }
  },
  land(surface: 'grass' | 'wood' | 'stone' | 'sand' = 'grass') {
    snd.step(surface)
    tone(110, 0.1, { type: 'sine', vol: 0.09, slide: 0.6 })
    hiss(0.12, { type: 'lowpass', freq: 800, to: 200, vol: 0.06, at: 0.01 })
  },
  // mengambil benda kecil (hati, dsb.): arpeggio celesta naik di kunci lagu
  pickup() {
    ;[0, 2, 4, 7].forEach((d, i) => sn('celesta', degree(d), i * 0.055, 0.55 + i * 0.05, { pan: -0.2 + i * 0.12 }))
    sn('glock', degree(7, 84), 0.22, 0.4)
    tone(700, 0.08, { type: 'sine', vol: 0.06, slide: 1.8 })
  },
  // tujuan tercapai / benda penting didapat
  fanfare() {
    duck(0.35, 2.4)
    const seq: [number, number][] = [
      [-3, 0],
      [0, 0.12],
      [2, 0.24],
      [4, 0.36],
      [2, 0.66],
      [7, 0.78],
    ]
    seq.forEach(([d, at]) => {
      sn('marimba', degree(d), at, 0.7)
      sn('glock', degree(d, 84), at, 0.36)
    })
    // akor penutup
    ;[0, 2, 4].forEach((d, i) => sn('harp', degree(d, 60), 0.78 + i * 0.04, 0.55))
    hiss(0.9, { type: 'highpass', freq: 6000, vol: 0.03, at: 0.78, attack: 0.1 })
  },
  // kartu bab: harpa naik + lonceng
  chapter() {
    duck(0.45, 3)
    for (let i = 0; i < 9; i++) sn('harp', degree(i, 60), i * 0.06, 0.4 + i * 0.03, { pan: -0.4 + i * 0.1 })
    sn('celesta', degree(7), 0.6, 0.5)
    sn('glock', degree(11, 84), 0.62, 0.35)
  },
  good() {
    sn('marimba', degree(4), 0, 0.65)
    sn('marimba', degree(7), 0.08, 0.7)
    sn('celesta', degree(9), 0.08, 0.35)
  },
  // gagal: dua nada turun yang lembut (tidak menghukum)
  bad() {
    tone(NOTE(58), 0.14, { type: 'square', vol: 0.035, lp: 1200 })
    tone(NOTE(53), 0.24, { type: 'square', vol: 0.035, lp: 900, at: 0.11 })
    tone(140, 0.18, { type: 'sine', vol: 0.06, slide: 0.7, at: 0.11 })
  },
  splash() {
    hiss(0.5, { type: 'bandpass', freq: 2600, to: 500, q: 0.8, vol: 0.16 })
    hiss(0.25, { type: 'lowpass', freq: 600, vol: 0.12 })
    for (let i = 0; i < 4; i++) tone(rnd(900, 1800), 0.05, { type: 'sine', vol: 0.025, at: 0.1 + i * rnd(0.04, 0.09), slide: 1.6 })
  },
  whoosh() {
    hiss(0.38, { type: 'bandpass', freq: 350, to: 2800, q: 1.4, vol: 0.09, attack: 0.15 })
  },
  reel() {
    for (let i = 0; i < 6; i++) tone(rnd(2000, 2400), 0.015, { type: 'square', vol: 0.016, lp: 5000, at: i * 0.045 })
  },
  bite() {
    sn('pizz', degree(7, 72), 0, 0.8)
    sn('pizz', degree(9, 72), 0.08, 0.8)
    hiss(0.12, { type: 'bandpass', freq: 1800, vol: 0.06 })
  },
  // lompat: "hup" kecil + kain berkibar
  hop() {
    tone(300, 0.14, { type: 'sine', vol: 0.08, slide: 2.2 })
    hiss(0.16, { type: 'bandpass', freq: 900, to: 2600, q: 1, vol: 0.04 })
  },
  pop() {
    tone(rnd(560, 660), 0.08, { type: 'sine', vol: 0.11, slide: 2.2 })
    hiss(0.02, { type: 'highpass', freq: 3000, vol: 0.04 })
  },
  // nada topping untuk game Hias Kue: tangga pentatonik di kunci lagu
  note(i: number) {
    const d = [0, 1, 2, 4, 5][i % 5]
    sn('celesta', degree(d + 7 * Math.floor(i / 5)), 0, 0.6)
  },
  // bip hitung mundur proyektor
  beep(last = false) {
    tone(last ? 1320 : 880, last ? 0.4 : 0.12, { type: 'sine', vol: 0.08 })
    tone(last ? 2640 : 1760, last ? 0.2 : 0.06, { type: 'sine', vol: 0.015 })
  },
  // gembok dikunci: dua ketukan logam
  locked() {
    tone(NOTE(81), 0.06, { type: 'square', vol: 0.035, lp: 3000 })
    tone(NOTE(76), 0.08, { type: 'square', vol: 0.035, lp: 3000, at: 0.09 })
    hiss(0.1, { type: 'highpass', freq: 3500, vol: 0.06, at: 0.02 })
    hiss(0.06, { type: 'bandpass', freq: 1200, q: 5, vol: 0.06, at: 0.1 })
  },
  door() {
    // engsel berderit + daun pintu
    tone(rnd(380, 420), 0.5, { type: 'sawtooth', vol: 0.012, slide: 1.3, lp: 1400, vib: 18 })
    hiss(0.5, { type: 'bandpass', freq: 300, to: 180, q: 3, vol: 0.1 })
    tone(85, 0.28, { type: 'sine', vol: 0.09, at: 0.38 })
    hiss(0.12, { type: 'lowpass', freq: 600, vol: 0.06, at: 0.38 })
  },
  // ledakan kembang api: dentum rendah + gemeretak
  boom(size = 1) {
    const s = Math.min(size, 1.3)
    const pan = rnd(-0.6, 0.6)
    hiss(0.9 * size, { type: 'lowpass', freq: 380, to: 60, vol: 0.13 * s, pan })
    tone(68, 0.55, { type: 'sine', vol: 0.11 * s, slide: 0.5 })
    for (let i = 0; i < 9; i++) hiss(0.03, { type: 'highpass', freq: rnd(3000, 6500), vol: 0.03, at: 0.25 + Math.random() * 0.8 * size, pan: pan + rnd(-0.3, 0.3) })
  },
  launch() {
    hiss(0.7, { type: 'bandpass', freq: 800, to: 4000, q: 4, vol: 0.04, attack: 0.3 })
    tone(500, 0.7, { type: 'sine', vol: 0.02, slide: 3 })
  },
  // kotak musik + piano "Selamat Ulang Tahun" (melodi domain publik). Musik latar diredam selama lagu.
  birthday(beat = 0.5) {
    const song: [number, number][] = [
      [67, 0.75], [67, 0.25], [69, 1], [67, 1], [72, 1], [71, 2],
      [67, 0.75], [67, 0.25], [69, 1], [67, 1], [74, 1], [72, 2],
      [67, 0.75], [67, 0.25], [79, 1], [76, 1], [72, 1], [71, 1], [69, 2],
      [77, 0.75], [77, 0.25], [76, 1], [72, 1], [74, 1], [72, 3],
    ]
    let at = 0
    for (const [n, b] of song) {
      sn('musicbox', n + 12, at, 0.62)
      sn('piano', n, at, 0.5, { dur: Math.max(0.3, b * beat * 0.95) })
      at += b * beat
    }
    // iringan: bas + akor tiap birama 3/4 (mulai setelah ketukan angkat)
    const prog: [number, number[]][] = [
      [48, [64, 67, 72]], [43, [62, 65, 71]], [43, [62, 65, 71]], [48, [64, 67, 72]],
      [48, [64, 67, 72]], [53, [65, 69, 72]], [48, [64, 67, 72]], [43, [62, 65, 71]], [48, [64, 67, 72]],
    ]
    prog.forEach(([bass, tri], i) => {
      const t0 = beat + i * beat * 3
      sn('harp', bass, t0, 0.5)
      tri.forEach((m, k) => sn('harp', m, t0 + beat * (1 + k * 0.5), 0.32))
    })
    duck(0.12, at + 1.5)
    return at
  },
  // denting lembut "ada sesuatu di dekat sini" (hati tersembunyi)
  near() {
    sn('glock', degree(9, 84), 0, 0.22)
    sn('glock', degree(11, 84), 0.09, 0.18)
  },
  sparkle() {
    for (let i = 0; i < 5; i++) sn('glock', degree(i * 2, 84), i * 0.045, 0.3 - i * 0.03, { pan: rnd(-0.5, 0.5) })
  },
  // kucing
  purr(sec = 1.4) {
    safe(() => {
      const { ctx } = engine()
      const t = ctx.currentTime
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = 26
      const f = ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = 320
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(0.09, t + 0.2)
      g.gain.setTargetAtTime(0.0001, t + sec, 0.15)
      // napas: naik-turun
      const l = ctx.createOscillator()
      const lg = ctx.createGain()
      l.frequency.value = 0.9
      lg.gain.value = 0.04
      l.connect(lg).connect(g.gain)
      o.connect(f).connect(g)
      route(g, 'fx')
      o.start(t)
      l.start(t)
      o.stop(t + sec + 0.8)
      l.stop(t + sec + 0.8)
    })
  },
  // hadiah / stiker didapat: kilau kecil
  sticker() {
    sn('celesta', degree(4), 0, 0.5)
    sn('celesta', degree(9), 0.07, 0.55)
    sn('glock', degree(11, 84), 0.14, 0.35)
  },
  // kamera foto
  shutter() {
    hiss(0.03, { type: 'highpass', freq: 3000, vol: 0.14 })
    hiss(0.06, { type: 'bandpass', freq: 1400, q: 2, vol: 0.1, at: 0.06 })
    tone(220, 0.04, { type: 'square', vol: 0.03, lp: 1500, at: 0.06 })
  },
  // bintang hasil / rating: nada naik per bintang
  star(i: number) {
    sn('glock', degree(2 * i + 4, 84), 0, 0.55)
    sn('marimba', degree(2 * i + 4), 0, 0.5)
    tone(900 + i * 200, 0.1, { type: 'sine', vol: 0.05, slide: 1.4 })
  },
  // combo naik di arcade / minigame: nada naik mengikuti hitungan
  combo(n: number) {
    sn('glock', degree(Math.min(14, n), 84), 0, 0.42)
  },
  // jam/timer berdetak menjelang habis
  tick(urgent = false) {
    hiss(0.02, { type: 'bandpass', freq: urgent ? 3200 : 2400, q: 4, vol: urgent ? 0.09 : 0.06 })
  },
  // angin / tiup
  wind() {
    hiss(1.2, { type: 'bandpass', freq: 500, to: 1400, q: 0.7, vol: 0.06, attack: 0.4 })
  },
  // permainan dimulai
  go() {
    sn('marimba', degree(0), 0, 0.6)
    sn('marimba', degree(4), 0.09, 0.6)
    sn('marimba', degree(7), 0.18, 0.7)
    sn('glock', degree(7, 84), 0.18, 0.45)
  },
  rustle() {
    hiss(0.3, { type: 'bandpass', freq: rnd(2500, 4000), q: 0.6, vol: 0.05, attack: 0.06 })
  },
  pour() {
    hiss(0.35, { type: 'bandpass', freq: rnd(1800, 2600), q: 2.5, vol: 0.05, attack: 0.05 })
  },
  sizzle() {
    hiss(0.6, { type: 'highpass', freq: 4200, vol: 0.05, attack: 0.08 })
  },
}
