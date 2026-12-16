// Lemari Putri (cozy v2 Fase 5b): screenshot iPad bersih (tanpa ?perf) + angka draw call + memori 30× ganti baju.
//   node tools/lemari-shot.mjs <outdir> <shot,shot|semua> [url]
// shot: l (1024x768), p (820x1180), mem (30× + 60× ganti baju: renderer.info.memory), probe (angka saja)
// Masuk: goPoint('interior') (perf.ts) → openLemari() (actions.ts, sama dengan tombol "buka · Lemari").
// Angka call = jumlah SEMUA pass satu frame (bayangan + adegan + post), diukur beberapa frame, min/maks.
import puppeteer from 'puppeteer-core'
import { mkdirSync, writeFileSync } from 'node:fs'
const [out = '/tmp/lemari', want = 'semua', base = 'http://127.0.0.1:5173'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const SHOTS = {
  l: { w: 1024, h: 768, file: 'ipad-landscape-lemari.png' },
  p: { w: 820, h: 1180, file: 'ipad-portrait-lemari.png' },
  mem: { w: 1024, h: 768, mem: true },
  probe: { w: 1024, h: 768 },
  // kasus terberat: Gaun Piknik + topi jerami + payung terbuka
  berat: { w: 1024, h: 768, wear: { gaun: 'piknik', kepala: 'topi', bawa: 'payung' }, file: 'lemari-berat.png' },
}
const names = want === 'semua' ? ['l', 'p'] : want.split(',')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const b = await puppeteer.launch({
  executablePath: process.env.CHROME ?? '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  headless: true,
  protocolTimeout: 900000,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const noise = /WebSocket|favicon|ReadPixels|\[vite\]|apple-mobile-web-app-capable/
const report = {}
// jumlah call semua pass dalam satu frame: autoReset dimatikan, direset di awal tiap rAF
const frames = (p, n = 6) =>
  p.evaluate(
    (n) =>
      new Promise((res) => {
        const gl = window.__gl
        gl.info.autoReset = false
        const rows = []
        let k = 0
        const step = () => {
          if (k > 0) rows.push([gl.info.render.calls, gl.info.render.triangles])
          gl.info.reset()
          if (++k > n) {
            gl.info.autoReset = true
            const calls = rows.map((r) => r[0])
            res({ callsMin: Math.min(...calls), callsMax: Math.max(...calls), tris: Math.max(...rows.map((r) => r[1])), geometries: gl.info.memory.geometries, textures: gl.info.memory.textures, programs: gl.info.programs?.length ?? 0 })
          } else requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      }),
    n,
  )
for (const name of names) {
  const S = SHOTS[name]
  const p = await b.newPage()
  const errors = []
  p.on('pageerror', (e) => !noise.test(e.message) && errors.push('pageerror ' + e.message.slice(0, 300)))
  p.on('console', (m) => m.type() === 'error' && !noise.test(m.text()) && errors.push('console ' + m.text().slice(0, 300)))
  await p.setViewport({ width: S.w, height: S.h, deviceScaleFactor: 1, isMobile: true, hasTouch: true })
  await p.evaluateOnNewDocument(() => sessionStorage.setItem('portrait-ok', '1'))
  await p.goto(`${base}/?nogift&phase=world&full`, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await p.waitForFunction(() => !!window.__gl && !!window.__game && !!window.__navPos, { timeout: 240000, polling: 500 })
  await sleep(2500)
  await p.evaluate(async (wear) => {
    const G = window.__game
    const g = G.getState()
    const owned = ['gaun:langit', 'gaun:lavender', 'gaun:mint', 'gaun:piknik', 'kepala:bando', 'kepala:jepit', 'kepala:mahkota', 'kepala:topi', 'bawa:tas', 'bawa:payung', 'celemek:bunga']
    G.setState({
      flags: [...new Set([...g.flags, 'concluded', 'ch1', 'meet', 'lemari-seen'])],
      errand: 'done',
      mochi: 'home',
      // pasca-tamat yang wajar: semua langkah cerita rumah sudah lewat (tidak ada penanda tujuan cerita)
      unlocked: true, gave: true, watched: true, wished: true, letterRead: true,
      kelopak: 640,
      lemari: { owned, wear: wear ?? { gaun: 'piknik', kepala: 'mahkota', bawa: '' }, wish: 'celemek:roti', salmon: 2 },
      overlay: null,
    })
    const perf = await import('/src/world/perf.ts')
    perf.goPoint('interior')
  }, S.wear ?? null)
  await sleep(9000)
  await p.evaluate(async () => {
    ;[...document.querySelectorAll('button')].find((x) => /^lewati/i.test(x.textContent.trim()))?.click()
    const D = await import('/src/dialog.ts')
    D.useDialog.setState?.({ lines: [], i: 0 })
    const A = await import('/src/world/actions.ts')
    A.openLemari()
    const L = await import('/src/lemari.ts')
    L.useLemari.setState({ tab: 'gaun', pick: 'kepala:x' })
  })
  await p.evaluate(async () => {
    const L = await import('/src/lemari.ts')
    L.useLemari.setState({ tab: 'gaun', pick: '' })
  })
  await sleep(22000)
  const r = { errors }
  r.frame = await frames(p)
  if (S.file) {
    // kartu "Gaun" dengan satu barang terpilih (untuk menunjukkan tombol beli + incaran): pilih Gaun Piknik? sudah dimiliki →
    // tampilkan tab Aksesori dengan Celemek Toko Roti (belum dimiliki) terpilih
    await p.evaluate(async () => {
      const L = await import('/src/lemari.ts')
      L.useLemari.setState({ tab: 'aksesori', pick: 'celemek:roti' })
      // dialog sambutan kucing (letterbox) yang mungkin muncul setelah masuk rumah: ditutup seperti ketukan "lewati"
      const D = await import('/src/dialog.ts')
      D.useDialog.setState({ lines: [], i: 0 })
    })
    await sleep(2500)
    await p.screenshot({ path: `${out}/${S.file}` })
  }
  if (S.mem) {
    // 30× ganti baju lewat jalur UI yang sama (wearItem), menunggu Chibi membangun ulang tiap kali
    const OUTFITS = [
      ['gaun:langit', 'kepala:bando'], ['gaun:lavender', 'kepala:jepit'], ['gaun:mint', 'kepala:topi'], ['gaun:piknik', 'kepala:tiara'], ['gaun:cerita', 'kepala:mahkota'],
      ['gaun:langit', 'bawa:tas'], ['gaun:piknik', 'kepala:bando'], ['gaun:mint', 'bawa:tas'], ['gaun:lavender', 'kepala:topi'], ['gaun:cerita', 'kepala:tiara'],
    ]
    const change = async (n) => {
      for (let i = 0; i < n; i++) {
        await p.evaluate(async (pair) => {
          const L = await import('/src/lemari.ts')
          for (const id of pair) L.wearItem(id)
        }, OUTFITS[i % OUTFITS.length])
        await sleep(900)
      }
      // kembali ke pakaian awal
      await p.evaluate(async () => {
        const G = window.__game
        G.setState({ lemari: { ...G.getState().lemari, wear: { gaun: 'piknik', kepala: 'mahkota', bawa: '' } } })
      })
      await sleep(3000)
      return frames(p, 3)
    }
    r.mem0 = r.frame
    r.mem30 = await change(30)
    r.mem60 = await change(30)
  }
  report[name] = r
  console.log(name, JSON.stringify(r))
  await p.close()
}
writeFileSync(`${out}/lemari-angka.json`, JSON.stringify(report, null, 2))
await b.close()
