import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'

// Gambar kanvas (tiket, peta, angka) butuh font sudah termuat sebelum digambar.
const fonts = ['700 64px Caveat', '600 64px "Cormorant Garamond"', 'italic 500 64px "Cormorant Garamond"']
Promise.race([Promise.all(fonts.map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 2500))]).finally(() =>
  createRoot(document.getElementById('root')!).render(
    // tanpa StrictMode: mount ganda di dev membuat konteks WebGL react-three-fiber hilang
    <App />,
  ),
)
