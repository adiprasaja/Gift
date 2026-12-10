// Halaman uji suara (bukan bagian game): /sound.html
// Dengarkan semua tema musik (dengan slider intensitas), suasana, dan efek suara.
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../ui/game-ui.css'
import { setAmbMix, setIntensity, setTheme, snd, THEME_IDS, type ThemeId } from '../audio'
import { engine } from '../audio/core'
import { preloadSfx } from '../audio/music'
import { meow } from '../sfx'

const AMB: Record<string, Parameters<typeof setAmbMix>[0]> = {
  diam: {},
  desa: { wind: 0.6, waves: 0.22, birds: 1 },
  taman: { wind: 0.6, waves: 0.3, birds: 1, bees: 0.8, fountain: 0.8 },
  pantai: { wind: 0.6, waves: 1, birds: 0.3, gulls: 0.9 },
  malam: { wind: 0.6, waves: 0.22, crickets: 1 },
  ruangan: { room: 0.5, clock: 0.8 },
}
const SFX: [string, () => void][] = [
  ['tap', () => snd.tap()], ['back', () => snd.back()], ['confirm', () => snd.confirm()], ['toggle', () => snd.toggle()], ['open', () => snd.open()], ['close', () => snd.close()], ['page', () => snd.page()],
  ['pickup', () => snd.pickup()], ['fanfare', () => snd.fanfare()], ['chapter', () => snd.chapter()], ['good', () => snd.good()], ['bad', () => snd.bad()], ['sparkle', () => snd.sparkle()], ['near', () => snd.near()], ['sticker', () => snd.sticker()], ['star 0-2', () => [0, 1, 2].forEach((i) => setTimeout(() => snd.star(i), i * 350))], ['go', () => snd.go()],
  ['step grass', () => snd.step('grass')], ['step wood', () => snd.step('wood')], ['step sand', () => snd.step('sand')], ['hop', () => snd.hop()], ['land', () => snd.land()], ['splash', () => snd.splash()], ['whoosh', () => snd.whoosh()], ['door', () => snd.door()], ['locked', () => snd.locked()],
  ['boom', () => snd.boom(1.2)], ['launch', () => snd.launch()], ['beep', () => snd.beep()], ['shutter', () => snd.shutter()], ['purr', () => snd.purr()], ['meow', () => meow(1)], ['bite', () => snd.bite()], ['reel', () => snd.reel()],
  ['voice Galih', () => [...'halo adek kecil'].forEach((c, i) => i % 3 === 0 && setTimeout(() => snd.type(1, 'me', c), i * 25))],
  ['voice Melati', () => [...'selamat datang di toko'].forEach((c, i) => i % 3 === 0 && setTimeout(() => snd.type(1, 'melati', c), i * 25))],
  ['voice narator', () => [...'seekor kucing oren'].forEach((c, i) => i % 3 === 0 && setTimeout(() => snd.type(1, 'narrator', c), i * 25))],
  ['birthday', () => snd.birthday(0.48)],
]

function App() {
  const [th, setTh] = useState<ThemeId | null>(null)
  const [hot, setHot] = useState(0)
  const [amb, setAmb] = useState('diam')
  const btn = { padding: '8px 12px', margin: 4, borderRadius: 12, border: '2px solid #3e2723', background: '#fff8e7', font: '700 14px Nunito, sans-serif', cursor: 'pointer' }
  const on = { ...btn, background: '#ffc857' }
  return (
    <div style={{ padding: 20, font: '15px Nunito, sans-serif', color: '#3e2723', background: '#fdf3e1', minHeight: '100vh' }} onPointerDown={() => (engine(), preloadSfx())}>
      <h1 style={{ font: '800 28px "Baloo 2", sans-serif', margin: '0 0 8px' }}>Desa Kecil · uji suara</h1>
      <h3>Musik</h3>
      {THEME_IDS.map((id) => (
        <button key={id} style={th === id ? on : btn} onClick={() => (setTheme(id), setTh(id))}>{id}</button>
      ))}
      <button style={btn} onClick={() => (setTheme(null), setTh(null))}>■ stop</button>
      <div style={{ margin: '8px 4px' }}>
        intensitas {hot.toFixed(2)} <input type="range" min={0} max={1} step={0.05} value={hot} onChange={(e) => (setHot(+e.target.value), setIntensity(+e.target.value))} />
      </div>
      <h3>Suasana</h3>
      {Object.keys(AMB).map((k) => (
        <button key={k} style={amb === k ? on : btn} onClick={() => (setAmbMix(AMB[k]), setAmb(k))}>{k}</button>
      ))}
      <h3>Efek</h3>
      {SFX.map(([n, f]) => (
        <button key={n} style={btn} data-sfx="none" onClick={f}>{n}</button>
      ))}
    </div>
  )
}
Object.assign(window, { __snd: { engine, setTheme, setIntensity, snd } })
createRoot(document.getElementById('root')!).render(<App />)
