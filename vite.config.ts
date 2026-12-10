import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// Permintaan seperti `/src/main.tsx?.map` (dari scanner / ekstensi browser) membuat esbuild
// gagal ("Invalid loader value: map") dan Vite mencatat Internal server error. Jawab 404 saja.
const ignoreQueryMaps = (): Plugin => ({
  name: 'ignore-query-maps',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const q = req.url?.split('?')[1] ?? ''
      if (/(^|&)\.?map($|&)|\.map$/.test(q)) {
        res.statusCode = 404
        res.end()
        return
      }
      next()
    })
  },
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [ignoreQueryMaps(), react()],
  server: {
    // dev server diakses lewat nginx + Cloudflare di subdomain ini
    allowedHosts: ['office.gdndigitalindonesia.com'],
    hmr: { clientPort: 443, protocol: 'wss' },
  },
})
