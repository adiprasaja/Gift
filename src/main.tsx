import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { startAudioDirector } from './audio'
import { startCloud } from './cloud'
import { installUiSound } from './ui/uiSound'
import './ui/polish.css'
import './ui/endless.css'
import './ui/fase3.css'
import './ui/harian.css'

startAudioDirector()
installUiSound()

// Gambar kanvas (tiket, peta, angka) butuh font sudah termuat sebelum digambar.
const fonts = ['700 64px Caveat', '700 64px "Baloo 2"', '700 64px "Pixelify Sans"', '600 64px "Cormorant Garamond"', 'italic 500 64px "Cormorant Garamond"']
const fontsReady = Promise.race([Promise.all(fonts.map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 2500))])
// simpanan cloud yang lebih baru dipasang sebelum game tampil (menunggu paling lama 2,5 detik)
Promise.allSettled([fontsReady, startCloud()]).then(() =>
  createRoot(document.getElementById('root')!).render(
    // tanpa StrictMode: mount ganda di dev membuat konteks WebGL react-three-fiber hilang
    <App />,
  ),
)
