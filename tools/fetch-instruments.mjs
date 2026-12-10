// Unduh sampel instrumen FluidR3_GM (CC BY 3.0, via github gleitz/midi-js-soundfonts)
// ke public/audio/inst/<inst>/<note>.mp3. Satu sampel tiap 3 semiton (C, Eb, Gb, A);
// sampler di src/audio/sampler.ts menggeser nada ke not terdekat.
// Pakai: node tools/fetch-instruments.mjs
import { mkdir, writeFile, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'audio', 'inst')
const BASE = 'https://raw.githubusercontent.com/gleitz/midi-js-soundfonts/gh-pages/FluidR3_GM'
// [nama di soundfont, midi bawah, midi atas]
export const INSTRUMENTS = {
  piano: ['acoustic_grand_piano', 36, 84],
  harp: ['orchestral_harp', 48, 84],
  flute: ['flute', 60, 87],
  celesta: ['celesta', 60, 96],
  pizz: ['pizzicato_strings', 48, 72],
  strings: ['string_ensemble_1', 48, 72],
  marimba: ['marimba', 48, 84],
  musicbox: ['music_box', 60, 96],
  glock: ['glockenspiel', 72, 96],
  bass: ['acoustic_bass', 36, 60],
  choir: ['choir_aahs', 48, 72],
  horn: ['french_horn', 48, 72],
}
const NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
const noteName = (m) => NAMES[m % 12] + (Math.floor(m / 12) - 1)

let total = 0
for (const [id, [sf, lo, hi]] of Object.entries(INSTRUMENTS)) {
  const dir = join(ROOT, id)
  await mkdir(dir, { recursive: true })
  for (let m = lo; m <= hi; m += 3) {
    const file = join(dir, `${m}.mp3`)
    try {
      total += (await stat(file)).size
      continue
    } catch {}
    const url = `${BASE}/${sf}-mp3/${noteName(m)}.mp3`
    const r = await fetch(url)
    if (!r.ok) throw new Error(`${r.status} ${url}`)
    const buf = Buffer.from(await r.arrayBuffer())
    await writeFile(file, buf)
    total += buf.length
  }
  console.log(id, 'ok')
}
await writeFile(
  join(ROOT, '..', 'CREDITS.txt'),
  `Instrument samples: FluidR3_GM SoundFont by Frank Wen, rendered by Benjamin Gleitzman
(github.com/gleitz/midi-js-soundfonts) — Creative Commons Attribution 3.0.
Music & sound design: composed procedurally for Desa Kecil.
`,
)
console.log('total', (total / 1024 / 1024).toFixed(2), 'MB')
