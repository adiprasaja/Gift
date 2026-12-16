// Alur Toko Bunga lewat KLIK DOM (seperti pemain) + catat error konsol/halaman. iPad landscape 1024x768.
//   node tools/toko-flow.mjs [url]
// Langkah: masuk dari lapak (harianInteract) → rangkai 1 buket (ember → kertas → pita) → layani 1 pelanggan
// (ketuk pelanggan → ketuk buket berpendar) → buku toko → Dekor → beli & pasang 1 dekor → tutup buku → istirahat.
// Waktu sesi toko dimajukan lewat hook __shop.tick (swiftshader ±1-3 fps) hanya untuk menunggu kedatangan.
import puppeteer from 'puppeteer-core'
const base = process.argv[2] ?? 'http://127.0.0.1:5173'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const b = await puppeteer.launch({
  executablePath: process.env.CHROME ?? '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  headless: true,
  protocolTimeout: 600000,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const p = await b.newPage()
const errors = []
const noise = /WebSocket|favicon|ReadPixels|\[vite\]/
p.on('pageerror', (e) => !noise.test(e.message) && errors.push('pageerror ' + e.message.slice(0, 300)))
p.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && !noise.test(m.text()) && errors.push(m.type() + ' ' + m.text().slice(0, 300)))
await p.setViewport({ width: 1024, height: 768, deviceScaleFactor: 1, isMobile: true, hasTouch: true })
await p.evaluateOnNewDocument(() => sessionStorage.setItem('portrait-ok', '1'))
await p.goto(`${base}/?nogift&phase=world&full`, { waitUntil: 'domcontentloaded', timeout: 60000 })
await p.waitForFunction(() => !!window.__gl && !!window.__game && !!window.__shop && !!window.__toko, { timeout: 240000, polling: 500 })
await sleep(2500)
const step = (s, v) => console.log(`${s.padEnd(34)} ${typeof v === 'string' ? v : JSON.stringify(v)}`)
const click = (sel, text) =>
  p.evaluate(
    (sel, text) => {
      const el = [...document.querySelectorAll(sel)].find((e) => !text || e.textContent.trim().startsWith(text) || e.getAttribute('aria-label')?.startsWith(text))
      if (!el || el.disabled) return false
      el.click()
      return true
    },
    sel,
    text,
  )

// pemain sudah tamat cerita, lapak sudah dibuka Mbak Sekar, 300 ✿
await p.evaluate(async () => {
  const G = window.__game
  const lapak = await import('/src/lapak.ts')
  G.setState({ flags: [...new Set([...G.getState().flags, 'concluded', 'ch1', 'meet'])], errand: 'done', mochi: 'home', kelopak: 300, overlay: null })
  lapak.startLapak()
  G.setState({ overlay: null })
})
await sleep(800)
// dialog pembuka (kartu bab, Choco) yang mungkin masih jalan: ketuk sampai selesai, seperti pemain
for (let i = 0; i < 40; i++) {
  const busy = await p.evaluate(async () => {
    const d = await import('/src/dialog.ts')
    if (!d.talking()) return false
    document.querySelector('.dlg')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    return true
  })
  if (!busy) break
  await sleep(500)
}
await p.evaluate(() => window.__game.setState({ overlay: null }))
// 1. masuk dari lapak bunga (sama dengan mengetuk lapak di desa)
await p.evaluate(async () => (await import('/src/world/harian.ts')).harianInteract('lapak'))
const t0 = Date.now()
await p.waitForFunction(() => window.__toko.useToko.getState().on && window.__toko.useToko.getState().fade === 'none', { timeout: 120000, polling: 100 })
step('1 masuk toko (fade + build)', `${Date.now() - t0} ms (termasuk kompilasi di swiftshader)`)
await p.evaluate(() => window.__game.setState({ overlay: null }))
// tunggu pelanggan pertama berdiri menunggu
await p.evaluate(() => {
  for (let i = 0; i < 400 && !window.__shop.useShop.getState().custs.some((c) => c.state === 'wait'); i++) window.__shop.tick(0.25)
})
await sleep(1500)
const cust = await p.evaluate(() => window.__shop.useShop.getState().custs.find((c) => c.state === 'wait'))
step('  pelanggan pertama', { who: cust.who, want: cust.want, big: cust.big })

// 2. rangkai 1 buket lewat klik
const MENU = await p.evaluate(async () => (await import('/src/shopData.ts')).MENU.map((m) => [m.id, m.name]))
const want = MENU.find((m) => m[0] === (cust.want ?? 'mawar'))[1]
const shelf0 = await p.evaluate(() => window.__game.getState().lapak.shelf.length)
const r1 = await click('.tk-pick', `ember ${want}`)
await sleep(600)
if (cust.big) await click('.tk-seg button', 'besar')
await sleep(300)
const r2 = await click('.tk-sw', 'kertas')
await sleep(600)
const r3 = await click('.tk-sw.rib', 'pita')
await sleep(800)
const shelf1 = await p.evaluate(() => window.__game.getState().lapak.shelf.length)
step('2 rangkai (ember→kertas→pita)', { klik: [r1, r2, r3], etalase: `${shelf0} → ${shelf1}` })

// 3. layani: ketuk pelanggan → ketuk buket yang berpendar
const served0 = await p.evaluate(() => window.__game.getState().shop.bunga?.served ?? 0)
const k0 = await p.evaluate(() => window.__game.getState().kelopak)
const c1 = await click('.tk-cust', `layani ${cust.who}`)
await sleep(800)
const glow = await p.evaluate(() => document.querySelectorAll('.tk-slot.glow').length)
const c2 = await click('.tk-slot.glow')
await sleep(1500)
const served1 = await p.evaluate(() => window.__game.getState().shop.bunga?.served ?? 0)
const k1 = await p.evaluate(() => window.__game.getState().kelopak)
step('3 layani (ketuk pelanggan → buket)', { klik: [c1, c2], berpendar: glow, dilayani: `${served0} → ${served1}`, kelopak: `${k0} → ${k1}` })

// 4. buku toko → Dekor → beli papan pita (120 ✿) → langsung terpasang
await click('.tk-round', 'buku')
await sleep(800)
await click('.hr-tabs button', 'Dekor')
await sleep(800)
const d1 = await click('.tk-opt', 'Papan pita pink')
await sleep(1000)
const decor = await p.evaluate(() => ({ decor: window.__game.getState().shop.bunga?.decor, owned: window.__game.getState().shop.bunga?.owned, kelopak: window.__game.getState().kelopak }))
const label = await p.evaluate(() => [...document.querySelectorAll('.tk-opt')].find((e) => e.textContent.includes('Papan pita pink'))?.querySelector('small')?.textContent)
step('4 beli & pasang dekor', { klik: d1, ...decor, label })
await click('.px-btn', 'tutup buku')
await sleep(1500)
await p.screenshot({ path: process.env.FLOW_SHOT ?? 'node_modules/.tmp/toko/flow-dekor.png' })

// 5. istirahat → kembali ke desa
const i1 = await click('.tk-round', 'istirahat')
await p.waitForFunction(() => !window.__toko.useToko.getState().on && window.__toko.useToko.getState().fade === 'none', { timeout: 120000, polling: 200 })
await sleep(1500)
const after = await p.evaluate(() => ({ toko: window.__toko.useToko.getState().on, shop: window.__shop.useShop.getState().on, etalase: window.__game.getState().lapak.shelf.length, phase: window.__game.getState().phase }))
step('5 istirahat → desa', { klik: i1, ...after })
step('error konsol/halaman', errors.length ? errors : '0')
await b.close()
process.exit(errors.length ? 1 : 0)
