// Probe perf titik tetap (iPad 1024x768, tanpa ?perf): call semua pass per frame (min/maks), geometri, tekstur, program.
//   node tools/perf-probe.mjs <titik,titik> [url] [wear-json]
// titik = id POINTS di world/perf.ts (awal=tengah desa, malam, interior, toko, roti) + 'lemari' (interior + lemari terbuka).
// Satu halaman baru per titik supaya jumlah program sebanding antar-versi (mis. HEAD vs tree kerja).
// wear-json opsional: pakaian lemari Putri pasca-tamat, mis. '{"gaun":"piknik","kepala":"topi","bawa":"payung"}'.
import puppeteer from 'puppeteer-core'
const [want = 'awal,malam,interior,lemari,toko,roti', base = 'http://127.0.0.1:5173', wearJson] = process.argv.slice(2)
const wear = wearJson ? JSON.parse(wearJson) : null
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const b = await puppeteer.launch({
  executablePath: process.env.CHROME ?? '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  headless: true,
  protocolTimeout: 900000,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const noise = /WebSocket|favicon|ReadPixels|\[vite\]|apple-mobile-web-app-capable/
const out = {}
for (const id of want.split(',')) {
  const p = await b.newPage()
  const errors = []
  p.on('pageerror', (e) => !noise.test(e.message) && errors.push(e.message.slice(0, 200)))
  p.on('console', (m) => m.type() === 'error' && !noise.test(m.text()) && errors.push(m.text().slice(0, 200)))
  await p.setViewport({ width: 1024, height: 768, deviceScaleFactor: 1, isMobile: true, hasTouch: true })
  await p.evaluateOnNewDocument((progs) => {
    sessionStorage.setItem('portrait-ok', '1')
    window.__progs = progs
  }, !!process.env.PROGS)
  await p.goto(`${base}/?nogift&phase=world&full`, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await p.waitForFunction(() => !!window.__gl && !!window.__game, { timeout: 240000, polling: 500 })
  await sleep(2500)
  await p.evaluate(
    async (id, wear) => {
      const G = window.__game
      const g = G.getState()
      const patch = { flags: [...new Set([...g.flags, 'concluded', 'lemari-seen'])], overlay: null }
      if (wear) patch.lemari = { owned: ['gaun:piknik', 'kepala:topi', 'kepala:mahkota', 'bawa:payung', 'bawa:tas', 'celemek:bunga', 'celemek:roti'], wear, wish: '', salmon: 0 }
      G.setState(patch)
      const perf = await import('/src/world/perf.ts')
      perf.goPoint(id === 'lemari' ? 'interior' : id)
    },
    id,
    wear,
  )
  await sleep(id === 'toko' || id === 'roti' ? 14000 : 9000)
  if (id === 'lemari')
    await p.evaluate(async () => {
      const D = await import('/src/dialog.ts')
      D.useDialog.setState?.({ lines: [], i: 0 })
      ;(await import('/src/world/actions.ts')).openLemari()
    })
  await sleep(id === 'lemari' ? 8000 : 4000)
  const r = await p.evaluate(
    () =>
      new Promise((res) => {
        const gl = window.__gl
        gl.info.autoReset = false
        const calls = []
        let k = 0
        const step = () => {
          if (k > 0) calls.push(gl.info.render.calls)
          gl.info.reset()
          if (++k > 12) {
            gl.info.autoReset = true
            // PROGS=1: sidik jari tiap program (hash sumber GLSL) untuk membandingkan himpunan program antar-versi
            const progs = window.__progs
              ? (gl.info.programs || []).map((q) => {
                  const c = gl.getContext()
                  const s = (c.getAttachedShaders(q.program) || []).map((x) => c.getShaderSource(x)).join('\n')
                  let h = 0
                  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
                  return `${q.name}:${h}:${(s.match(/#define SHADER_NAME (.*)/) || [])[1] || ''}`
                })
              : undefined
            res({ progs, callsMin: Math.min(...calls), callsMax: Math.max(...calls), geometries: gl.info.memory.geometries, textures: gl.info.memory.textures, programs: gl.info.programs?.length ?? 0 })
          } else requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      }),
  )
  out[id] = { ...r, errors }
  console.log(id.padEnd(9), JSON.stringify(out[id]))
  await p.close()
}
await b.close()
