import { engine, type Space, setSpace } from './core'
import { loadAll, play, type Inst } from './sampler'

// Skor adaptif. Tiga lagu orisinal (ditulis sebagai data akor + melodi), diaransemen ulang per
// tempat & suasana: "Desa Kecil" (tema utama), "Malam Kecil" (nina bobo 3/4), "Pasar Pagi"
// (minigame, punya lapisan intensitas). Penjadwal bekerja per birama di jam AudioContext;
// pergantian tema = crossfade dua pemain.

// ---------------------------------------------------------------------------
// Teori kecil

const PC: Record<string, number> = { C: 0, Db: 1, D: 2, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 }
const QUAL: Record<string, number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  sus: [0, 5, 7],
  '7sus': [0, 5, 7, 10],
  add9: [0, 4, 7, 14],
}
export interface Chord {
  root: number // kelas nada 0..11
  bass: number // midi nada bas
  tones: number[] // nada akor dalam posisi rapat (sekitar G3..G4)
  iv: number[]
}
/** 'Gm7' + bas 43 → akor */
function ch(sym: string, bass: number): Chord {
  const m = /^([A-G][b#]?)(.*)$/.exec(sym)!
  const root = PC[m[1]]
  const iv = QUAL[m[2]] ?? QUAL['']
  const tones = iv.map((i) => {
    let n = 48 + ((root + i) % 12)
    while (n < 55) n += 12
    return n
  })
  tones.sort((a, b) => a - b)
  return { root, bass, tones, iv }
}
type Mel = [number | null, number][] // [midi | diam, ketukan]

interface Song {
  beats: number // ketukan per birama
  key: number // kelas nada tonika (untuk efek yang ikut nada)
  chords: Chord[]
  mel: Mel[]
}

// "Desa Kecil" — F mayor, 16 birama (A 8 + B 8)
const DESA: Song = {
  beats: 4,
  key: PC.F,
  chords: [
    ch('F', 41), ch('C', 40), ch('Dm', 38), ch('Bb', 34),
    ch('F', 45), ch('Gm7', 43), ch('C7sus', 36), ch('C', 36),
    ch('Bb', 34), ch('C', 36), ch('Am', 45), ch('Dm', 38),
    ch('Gm7', 43), ch('C7', 36), ch('Bb', 34), ch('F', 41),
  ],
  mel: [
    [[72, 1], [69, 0.5], [72, 0.5], [77, 2]],
    [[76, 1], [74, 0.5], [72, 0.5], [67, 2]],
    [[69, 1], [74, 1], [72, 1], [69, 1]],
    [[70, 1.5], [69, 0.5], [67, 2]],
    [[72, 1], [69, 0.5], [72, 0.5], [77, 1.5], [79, 0.5]],
    [[81, 1], [79, 0.5], [77, 0.5], [74, 2]],
    [[72, 1], [74, 0.5], [76, 0.5], [79, 1], [76, 1]],
    [[76, 1], [74, 1], [72, 2]],
    [[74, 1.5], [72, 0.5], [70, 1], [74, 1]],
    [[76, 1.5], [74, 0.5], [72, 1], [76, 1]],
    [[77, 1], [76, 0.5], [74, 0.5], [72, 1], [69, 1]],
    [[74, 3], [72, 1]],
    [[70, 1], [69, 0.5], [67, 0.5], [70, 1], [74, 1]],
    [[72, 1], [76, 1], [79, 2]],
    [[72, 1], [70, 0.5], [69, 0.5], [67, 1], [76, 1]],
    [[77, 4]],
  ],
}
// selingan tanpa melodi (dipakai untuk improvisasi celesta / jeda napas)
const SELINGAN: Song = {
  beats: 4,
  key: PC.F,
  chords: [ch('F', 41), ch('Bb', 46), ch('F', 45), ch('C', 36), ch('Dm', 38), ch('Bb', 34), ch('Gm7', 43), ch('C7sus', 36)],
  mel: [],
}
// "Malam Kecil" — C mayor, 3/4
const MALAM: Song = {
  beats: 3,
  key: PC.C,
  chords: [
    ch('C', 36), ch('Am', 45), ch('F', 41), ch('G', 43),
    ch('C', 36), ch('Em', 40), ch('F', 41), ch('G', 43),
    ch('Am', 45), ch('Em', 40), ch('F', 41), ch('C', 36),
    ch('Dm7', 38), ch('G', 43), ch('C', 36), ch('C', 36),
  ],
  mel: [
    [[64, 2], [67, 1]],
    [[69, 2], [67, 1]],
    [[65, 1], [64, 1], [62, 1]],
    [[62, 3]],
    [[64, 2], [67, 1]],
    [[71, 2], [69, 1]],
    [[69, 1], [67, 1], [65, 1]],
    [[67, 3]],
    [[72, 2], [71, 1]],
    [[69, 1], [67, 2]],
    [[65, 1], [69, 1], [72, 1]],
    [[67, 3]],
    [[65, 1], [64, 1], [62, 1]],
    [[67, 1], [65, 1], [62, 1]],
    [[60, 3]],
    [[null, 3]],
  ],
}
// "Pasar Pagi" — G mayor, lincah
const PASAR: Song = {
  beats: 4,
  key: PC.G,
  chords: [
    ch('G', 43), ch('Em', 40), ch('C', 36), ch('D', 38),
    ch('G', 43), ch('Em', 40), ch('Am7', 45), ch('D7', 38),
    ch('C', 36), ch('D', 38), ch('Bm', 47), ch('Em', 40),
    ch('Am7', 45), ch('D', 38), ch('G', 43), ch('G', 43),
  ],
  mel: [
    [[74, 0.5], [71, 0.5], [67, 0.5], [71, 0.5], [74, 1], [79, 1]],
    [[78, 0.5], [76, 0.5], [74, 0.5], [71, 0.5], [76, 2]],
    [[72, 0.5], [76, 0.5], [79, 0.5], [76, 0.5], [74, 1], [72, 1]],
    [[71, 0.5], [72, 0.5], [74, 1], [null, 1], [69, 1]],
    [[74, 0.5], [71, 0.5], [67, 0.5], [71, 0.5], [74, 1], [79, 1]],
    [[81, 0.5], [79, 0.5], [78, 0.5], [76, 0.5], [79, 2]],
    [[76, 0.5], [74, 0.5], [72, 0.5], [71, 0.5], [72, 1], [76, 1]],
    [[74, 2], [null, 1], [74, 0.5], [76, 0.5]],
    [[79, 1], [76, 0.5], [79, 0.5], [84, 1], [79, 1]],
    [[78, 1], [74, 0.5], [78, 0.5], [81, 2]],
    [[78, 1], [74, 0.5], [71, 0.5], [74, 1], [78, 1]],
    [[76, 3], [null, 1]],
    [[72, 0.5], [74, 0.5], [76, 0.5], [79, 0.5], [81, 1], [79, 1]],
    [[78, 0.5], [76, 0.5], [74, 0.5], [72, 0.5], [71, 1], [69, 1]],
    [[67, 1], [71, 1], [74, 1], [79, 1]],
    [[79, 2], [null, 2]],
  ],
}

// ---------------------------------------------------------------------------
// Konteks satu birama untuk fungsi aransemen

interface Bar {
  i: number // birama ke-i dalam bagian
  n: number // total birama sejak tema dimulai
  t: number // waktu mulai (detik ctx)
  spb: number // detik per ketukan
  beats: number
  c: Chord
  next: Chord
  mel: Mel | undefined
  pass: number // putaran bentuk lagu ke-berapa
  sec: Section
  hot: number // intensitas 0..1
  /** mainkan not: ketukan relatif ke awal birama */
  n_: (inst: Inst, midi: number, beat: number, dur?: number, vel?: number, pan?: number) => void
  dest: GainNode
}
interface Section {
  song: Song
  lead?: Inst | null // instrumen melodi; null = tanpa melodi
  oct?: number // geser oktaf melodi
  v?: number // varian aransemen
}
interface Theme {
  id: ThemeId
  bpm: number
  space: Space
  gain: number
  insts: Inst[]
  form: Section[]
  arr: (b: Bar) => void
  /** tempo naik sedikit mengikuti intensitas (minigame) */
  bpmHot?: number
}

const hum = () => (Math.random() - 0.5) * 0.016 // geser waktu kecil: terasa dimainkan manusia
const velj = (v: number) => Math.max(0.05, Math.min(1, v + (Math.random() - 0.5) * 0.1))

// pola-pola pengiring
function melody(b: Bar, inst: Inst, oct = 0, vel = 0.62, legato = 0.95, pan = 0) {
  if (!b.mel) return
  let at = 0
  for (const [m, d] of b.mel) {
    if (m !== null) b.n_(inst, m + oct, at, d * b.spb * legato, vel * (at === 0 ? 1.05 : 0.95), pan)
    at += d
  }
}
/** bas di ketukan 1 (+ kuint di ketukan 3 kalau 4/4) */
function bassline(b: Bar, inst: Inst, vel = 0.5, walk = false) {
  b.n_(inst, b.c.bass + (b.c.bass < 40 ? 12 : 0), 0, b.spb * (b.beats === 3 ? 2.6 : 1.8), vel)
  if (b.beats === 4) b.n_(inst, b.c.bass + 7 + (b.c.bass < 40 ? 12 : 0), 2, b.spb * 1.6, vel * 0.8)
  if (walk) b.n_(inst, b.next.bass + (b.next.bass < 40 ? 13 : 1), 3.5, b.spb * 0.4, vel * 0.6)
}
/** piano: bas + akor terurai (Alberti lembut) */
function brokenPiano(b: Bar, vel = 0.4, up = 0) {
  const [a, c, d] = b.c.tones
  const bass = b.c.bass + (b.c.bass < 36 ? 12 : 0)
  if (b.beats === 3) {
    b.n_('piano', bass, 0, b.spb * 3, vel * 1.05)
    ;[a + up, c + up, d + up, c + up, a + 12 + up].forEach((m, k) => b.n_('piano', m, 1 + k * 0.4, b.spb * 1.4, vel * 0.75))
    return
  }
  b.n_('piano', bass, 0, b.spb * 3.6, vel * 1.05)
  const seq = [a, c, d, c, a + 12, d, c, d]
  seq.forEach((m, k) => k > 0 && b.n_('piano', m + up, k * 0.5, b.spb * 1.2, vel * (k % 2 ? 0.62 : 0.72)))
}
/** harpa: sapuan naik dua oktaf per setengah birama */
function harpRoll(b: Bar, vel = 0.4, every = 2) {
  const t = b.c.tones
  const notes = [b.c.bass + 12, t[0], t[1], t[2], t[0] + 12, t[1] + 12, t[2] + 12, t[0] + 24]
  for (let h = 0; h < b.beats; h += every) notes.forEach((m, k) => b.n_('harp', Math.min(96, m), h + k * 0.12, undefined, vel * (0.7 + k * 0.04), -0.3 + k * 0.08))
}
function pad(b: Bar, inst: Inst, vel = 0.28, open = false) {
  const t = b.c.tones
  const notes = open ? [t[0], t[2], t[1] + 12] : t.slice(0, 3)
  notes.forEach((m, k) => b.n_(inst, m, 0, b.spb * b.beats * 1.02, vel, (k - 1) * 0.35))
}
/** celesta / music box: taburan nada akor di atas melodi */
function sprinkle(b: Bar, inst: Inst, density = 0.5, vel = 0.32, base = 84) {
  const t = b.c.tones.map((m) => {
    let x = m
    while (x < base) x += 12
    return x
  })
  for (let k = 0; k < b.beats * 2; k++) if (Math.random() < density * (k % 2 ? 0.6 : 1)) b.n_(inst, t[Math.floor(Math.random() * t.length)], k * 0.5, undefined, velj(vel), Math.random() * 1.2 - 0.6)
}
/** ostinato marimba / pizz pada seperdelapan */
function ostinato(b: Bar, inst: Inst, vel = 0.4, pattern = [0, 1, 2, 1, 3, 1, 2, 1]) {
  const t = [...b.c.tones, b.c.tones[0] + 12]
  pattern.slice(0, b.beats * 2).forEach((p, k) => b.n_(inst, t[p] + 12 * (inst === 'marimba' ? 1 : 0), k * 0.5, b.spb * 0.45, velj(vel * (k % 2 ? 0.75 : 1)), (k % 2 ? 0.25 : -0.25)))
}

// perkusi kecil buatan sendiri (lewat gain tema)
function kick(b: Bar, beat: number, vel = 0.5) {
  const { ctx } = engine()
  const t = b.t + beat * b.spb
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.frequency.setValueAtTime(130, t)
  o.frequency.exponentialRampToValueAtTime(48, t + 0.12)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vel * 0.5, t + 0.004)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28)
  o.connect(g).connect(b.dest)
  o.start(t)
  o.stop(t + 0.3)
}
let nbuf: AudioBuffer | null = null
function shaker(b: Bar, beat: number, vel = 0.3, len = 0.06, freq = 7000, pan = 0.2) {
  const { ctx } = engine()
  if (!nbuf) {
    nbuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const d = nbuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const t = b.t + beat * b.spb + hum()
  const s = ctx.createBufferSource()
  s.buffer = nbuf
  const f = ctx.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = freq
  f.Q.value = 1.2
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vel * 0.22, t + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  const p = ctx.createStereoPanner?.()
  if (p) {
    p.pan.value = pan
    s.connect(f).connect(g).connect(p).connect(b.dest)
  } else s.connect(f).connect(g).connect(b.dest)
  s.start(t, Math.random() * 0.8)
  s.stop(t + len + 0.02)
}
const clap = (b: Bar, beat: number, vel = 0.4) => {
  shaker(b, beat, vel * 1.4, 0.12, 1500, 0)
  shaker(b, beat + 0.02 / b.spb, vel, 0.09, 2400, 0.1)
}

// ---------------------------------------------------------------------------
// Tema

export type ThemeId = 'title' | 'prologue' | 'village' | 'dusk' | 'night' | 'garden' | 'beach' | 'interior' | 'minigame' | 'finale' | 'credits' | 'desk'

const A = (lead: Inst | null, oct = 0, v = 0): Section => ({ song: DESA, lead, oct, v })
const SEL = (v = 0): Section => ({ song: SELINGAN, lead: null, v })

const THEMES: Record<ThemeId, Theme> = {
  title: {
    id: 'title',
    bpm: 74,
    space: 'hall',
    gain: 0.95,
    insts: ['musicbox', 'celesta', 'harp', 'strings'],
    form: [A('musicbox', 0), SEL(1), A('celesta', 0, 1)],
    arr(b) {
      melody(b, b.sec.lead ?? 'musicbox', b.sec.oct, 0.55, 1)
      if (b.sec.lead === null) sprinkle(b, 'musicbox', 0.55, 0.36, 72)
      harpRoll(b, 0.26, 4)
      pad(b, 'strings', b.sec.v ? 0.2 : 0.14, true)
    },
  },
  prologue: {
    id: 'prologue',
    bpm: 82,
    space: 'outdoor',
    gain: 0.9,
    insts: ['harp', 'flute', 'strings', 'celesta'],
    form: [A('flute', -12), SEL(), A('flute', 0, 1)],
    arr(b) {
      melody(b, 'flute', b.sec.oct, 0.5, 0.92)
      harpRoll(b, 0.32, 2)
      pad(b, 'strings', 0.16)
      if (b.sec.lead === null) sprinkle(b, 'celesta', 0.4, 0.3)
    },
  },
  village: {
    id: 'village',
    bpm: 96,
    space: 'outdoor',
    gain: 0.85,
    insts: ['piano', 'pizz', 'flute', 'bass', 'celesta'],
    form: [A('flute', -12), SEL(), A('piano', 12, 1), SEL(1)],
    arr(b) {
      brokenPiano(b, 0.34)
      bassline(b, 'bass', 0.4, b.i % 4 === 3)
      if (b.sec.lead) melody(b, b.sec.lead, b.sec.oct, b.sec.lead === 'piano' ? 0.5 : 0.48, 0.9)
      else sprinkle(b, 'celesta', b.sec.v ? 0.5 : 0.35, 0.3)
      // pizz di ketukan lemah
      ;[1, 3].forEach((k) => b.n_('pizz', b.c.tones[k === 1 ? 1 : 2] + 12, k, b.spb * 0.4, velj(0.32), 0.3))
      for (let k = 0; k < 8; k++) if (k % 2 || b.sec.v) shaker(b, k * 0.5, k % 2 ? 0.28 : 0.16)
    },
  },
  dusk: {
    id: 'dusk',
    bpm: 80,
    space: 'outdoor',
    gain: 0.85,
    insts: ['piano', 'strings', 'harp', 'bass'],
    form: [A('piano', 12), SEL(), A('strings', 0, 1)],
    arr(b) {
      if (b.sec.lead) melody(b, b.sec.lead, b.sec.oct, b.sec.lead === 'strings' ? 0.46 : 0.48, 1)
      harpRoll(b, 0.24, 4)
      pad(b, 'strings', 0.18, true)
      bassline(b, 'bass', 0.32)
      if (b.sec.lead !== 'piano') brokenPiano(b, 0.26)
    },
  },
  night: {
    id: 'night',
    bpm: 66,
    space: 'outdoor',
    gain: 1.05,
    insts: ['piano', 'celesta', 'strings', 'harp'],
    form: [
      { song: MALAM, lead: 'piano', oct: 12 },
      { song: MALAM, lead: 'celesta', oct: 12, v: 1 },
    ],
    arr(b) {
      melody(b, b.sec.lead!, b.sec.oct, 0.46, 1)
      brokenPiano(b, 0.24)
      pad(b, 'strings', 0.14, true)
      if (b.sec.v) sprinkle(b, 'harp', 0.2, 0.2, 72)
    },
  },
  garden: {
    id: 'garden',
    bpm: 88,
    space: 'outdoor',
    gain: 0.85,
    insts: ['harp', 'celesta', 'flute', 'strings', 'pizz'],
    form: [A('celesta', 0), SEL(), A('flute', 0, 1), SEL(1)],
    arr(b) {
      if (b.sec.lead) melody(b, b.sec.lead, b.sec.oct, 0.5, 0.95)
      else sprinkle(b, 'celesta', 0.45, 0.3)
      harpRoll(b, 0.3, 2)
      pad(b, 'strings', 0.12)
      b.n_('pizz', b.c.bass + 12 + (b.c.bass < 40 ? 12 : 0), 0, b.spb, 0.32)
      b.n_('pizz', b.c.tones[1] + 12, 2, b.spb, 0.25, 0.3)
    },
  },
  beach: {
    id: 'beach',
    bpm: 84,
    space: 'outdoor',
    gain: 0.85,
    insts: ['marimba', 'strings', 'flute', 'bass', 'glock'],
    form: [SEL(), A('flute', -12), SEL(1), A('marimba', 12, 1)],
    arr(b) {
      ostinato(b, 'marimba', 0.34)
      pad(b, 'strings', 0.16, true)
      bassline(b, 'bass', 0.36)
      if (b.sec.lead) melody(b, b.sec.lead, b.sec.oct, 0.5, 0.92)
      else if (b.sec.v) sprinkle(b, 'glock', 0.25, 0.24, 84)
      shaker(b, 1.5, 0.18, 0.18, 4500)
      shaker(b, 3.5, 0.18, 0.18, 4500)
    },
  },
  interior: {
    id: 'interior',
    bpm: 70,
    space: 'room',
    gain: 1.15,
    insts: ['piano', 'celesta', 'strings'],
    form: [
      { song: MALAM, lead: 'piano', oct: 12 },
      { song: MALAM, lead: 'piano', oct: 0, v: 1 },
    ],
    arr(b) {
      melody(b, 'piano', b.sec.oct, 0.48, 1)
      brokenPiano(b, 0.26)
      if (b.sec.v) sprinkle(b, 'celesta', 0.25, 0.22)
      if (b.i % 4 === 0) pad(b, 'strings', 0.1, true)
    },
  },
  minigame: {
    id: 'minigame',
    bpm: 116,
    bpmHot: 132,
    space: 'dry',
    gain: 0.8,
    insts: ['marimba', 'pizz', 'bass', 'glock', 'strings', 'horn'],
    form: [
      { song: PASAR, lead: 'marimba', oct: 0 },
      { song: PASAR, lead: 'glock', oct: 0, v: 1 },
    ],
    arr(b) {
      const h = b.hot
      melody(b, b.sec.lead!, b.sec.lead === 'glock' ? 12 : 0, 0.55, 0.85)
      if (h > 0.75) melody(b, 'horn', -12, 0.42, 0.9)
      // pizz akor di ketukan lemah + bas melangkah
      ;[0.5, 1.5, 2.5, 3.5].forEach((k, j) => b.n_('pizz', b.c.tones[j % 3] + 12, k, b.spb * 0.3, velj(0.36), j % 2 ? 0.35 : -0.35))
      b.n_('bass', b.c.bass + (b.c.bass < 40 ? 12 : 0), 0, b.spb * 0.9, 0.5)
      b.n_('bass', b.c.bass + 7 + (b.c.bass < 40 ? 12 : 0), 2, b.spb * 0.9, 0.42)
      if (h > 0.45) b.c.tones.forEach((m) => [0, 2.5].forEach((k) => b.n_('strings', m, k, b.spb * 0.5, 0.26)))
      kick(b, 0, 0.55)
      kick(b, 2, 0.45)
      if (h > 0.3) clap(b, 1, 0.35)
      clap(b, 3, 0.4)
      const div = h > 0.55 ? 4 : 2
      for (let k = 0; k < 4 * div; k++) shaker(b, k / div, k % div ? 0.18 : 0.3, 0.05)
    },
  },
  finale: {
    id: 'finale',
    bpm: 72,
    space: 'hall',
    gain: 0.9,
    insts: ['strings', 'horn', 'choir', 'harp', 'piano', 'glock', 'bass'],
    form: [A('horn', -12), A('strings', 12, 1)],
    arr(b) {
      melody(b, b.sec.lead!, b.sec.oct, 0.5, 1)
      pad(b, 'strings', 0.24, true)
      if (b.sec.v || b.i >= 8) pad(b, 'choir', 0.18)
      harpRoll(b, 0.3, 2)
      bassline(b, 'bass', 0.42)
      brokenPiano(b, 0.22)
      if (b.i % 2 === 1) sprinkle(b, 'glock', 0.18, 0.22)
    },
  },
  credits: {
    id: 'credits',
    bpm: 84,
    space: 'hall',
    gain: 0.9,
    insts: ['piano', 'flute', 'strings', 'harp', 'bass', 'celesta'],
    form: [A('flute', -12), A('strings', 12, 1), SEL(), A('piano', 12, 2)],
    arr(b) {
      brokenPiano(b, 0.3)
      if (b.sec.lead) melody(b, b.sec.lead, b.sec.oct, 0.5, 0.95)
      else sprinkle(b, 'celesta', 0.45, 0.3)
      pad(b, 'strings', b.sec.v === 1 ? 0.12 : 0.18, true)
      harpRoll(b, 0.24, 4)
      bassline(b, 'bass', 0.38)
    },
  },
  desk: {
    id: 'desk',
    bpm: 72,
    space: 'room',
    gain: 0.7,
    insts: ['musicbox', 'harp', 'strings'],
    form: [
      { song: MALAM, lead: 'musicbox', oct: 12 },
      { song: MALAM, lead: 'harp', oct: 12, v: 1 },
    ],
    arr(b) {
      melody(b, b.sec.lead!, b.sec.oct, 0.5, 1)
      harpRoll(b, 0.2, 3)
      if (b.i % 4 === 0) pad(b, 'strings', 0.1, true)
    },
  },
}

// ---------------------------------------------------------------------------
// Pemain

class Player {
  gain: GainNode
  form = 0
  bar = 0
  count = 0
  pass = 0
  next = 0
  dead = false
  th: Theme
  constructor(th: Theme) {
    this.th = th
    const { ctx, bus } = engine()
    this.gain = ctx.createGain()
    this.gain.gain.value = 0.0001
    this.gain.connect(bus.music)
  }
  start(at: number, fade: number) {
    this.next = at
    const g = this.gain.gain
    g.setValueAtTime(0.0001, at)
    g.linearRampToValueAtTime(this.th.gain, at + fade)
  }
  stop(fade: number) {
    const { ctx } = engine()
    const t = ctx.currentTime
    const g = this.gain.gain
    g.cancelScheduledValues(t)
    g.setValueAtTime(g.value, t)
    g.linearRampToValueAtTime(0.0001, t + fade)
    this.dead = true
    setTimeout(() => this.gain.disconnect(), (fade + 4) * 1000)
  }
  spb() {
    const bpm = this.th.bpm + (this.th.bpmHot ? (this.th.bpmHot - this.th.bpm) * intensity : 0)
    return 60 / bpm
  }
  /** jadwalkan birama berikutnya bila sudah dekat */
  pump(now: number) {
    while (!this.dead && this.next < now + 0.7) {
      const sec = this.th.form[this.form % this.th.form.length]
      const song = sec.song
      const spb = this.spb()
      const i = this.bar
      const dest = this.gain
      const b: Bar = {
        i,
        n: this.count,
        t: this.next,
        spb,
        beats: song.beats,
        c: song.chords[i],
        next: song.chords[(i + 1) % song.chords.length],
        mel: song.mel[i],
        pass: this.pass,
        sec,
        hot: intensity,
        dest,
        n_: (inst, midi, beat, dur, vel = 0.5, pan = 0) => {
          play(inst, midi, b.t + beat * spb + (beat > 0 ? hum() : 0), { dur, vel: velj(vel), pan, dest })
        },
      }
      try {
        this.th.arr(b)
      } catch {
        // aransemen error tidak boleh menghentikan permainan
      }
      key = song.key
      this.next += song.beats * spb
      this.count++
      this.bar++
      if (this.bar >= song.chords.length) {
        this.bar = 0
        this.form++
        if (this.form % this.th.form.length === 0) this.pass++
      }
    }
  }
}

let cur: Player | null = null
let wanted: ThemeId | null = null
let timer: ReturnType<typeof setInterval> | undefined
let intensity = 0
let key = PC.F

function tick() {
  if (!cur) return
  const { ctx } = engine()
  if (ctx.state !== 'running') return
  cur.pump(ctx.currentTime)
}

/** ganti musik latar (null = diam). Crossfade di batas birama berikutnya. */
export function setTheme(id: ThemeId | null, fade = 2.2) {
  if (id === wanted) return
  wanted = id
  const old = cur
  if (!id) {
    cur = null
    old?.stop(fade)
    return
  }
  const th = THEMES[id]
  loadAll(th.insts).then(() => {
    if (wanted !== id) return
    const { ctx } = engine()
    const p = new Player(th)
    // masuk di awal birama tema lama (kalau ada) supaya tidak bertabrakan ritmenya
    let at = ctx.currentTime + 0.12
    if (old && !old.dead && old.next > at && old.next - at < 1.2) at = old.next
    old?.stop(fade * 1.2)
    p.start(at, fade)
    setSpace(th.space)
    cur = p
    if (!timer) timer = setInterval(tick, 90)
    tick()
  })
}
export const currentTheme = () => wanted

/** 0..1 — minigame: lapisan & tempo bertambah */
export function setIntensity(v: number) {
  intensity = Math.max(0, Math.min(1, v))
}

/** kelas nada tonika lagu yang sedang main: efek melodis ikut nada ini */
export const musicKey = () => key
const MAJOR = [0, 2, 4, 5, 7, 9, 11]
/** derajat tangga nada (0 = do) pada oktaf dasar 72 (C5) → midi, ikut kunci lagu */
export function degree(d: number, base = 72) {
  const o = Math.floor(d / 7)
  const s = ((d % 7) + 7) % 7
  let root = base + key
  if (root > base + 6) root -= 12
  return root + o * 12 + MAJOR[s]
}

/** instrumen yang dipakai efek suara: muat lebih dulu supaya siap */
export function preloadSfx() {
  void loadAll(['celesta', 'glock', 'marimba', 'harp', 'pizz', 'musicbox'])
}

/** untuk halaman uji suara */
export const THEME_IDS = Object.keys(THEMES) as ThemeId[]
