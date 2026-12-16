// Alur Toko Roti (cozy v2 Fase 5a) lewat KLIK DOM (seperti pemain) + catat error konsol/halaman. iPad landscape 1024x768.
//   node tools/roti-flow.mjs [url]
// Langkah: masuk dari spot Pak Roti (actions.interact('roti')) → ketuk adonan → oven memanggang (cincin progres) →
// ketuk slot matang → etalase → layani 1 pelanggan (ketuk pelanggan → ketuk roti berpendar) → buku toko → Dekor →
// beli & pasang 1 dekor → Pesanan khusus → "masak di dapur" (Bakery.tsx terbuka) → tutup → istirahat.
// Waktu sesi toko dimajukan lewat hook __shop.tick (swiftshader ±1-3 fps) hanya untuk menunggu oven & kedatangan.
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
const noise = /WebSocket|favicon|ReadPixels|\[vite\]|apple-mobile-web-app-capable/
p.on('pageerror', (e) => !noise.test(e.message) && errors.push('pageerror ' + e.message.slice(0, 300)))
p.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && !noise.test(m.text()) && errors.push(m.type() + ' ' + m.text().slice(0, 300)))
await p.setViewport({ width: 1024, height: 768, deviceScaleFactor: 1, isMobile: true, hasTouch: true })
await p.evaluateOnNewDocument(() => sessionStorage.setItem('portrait-ok', '1'))
await p.goto(`${base}/?nogift&phase=world&full`, { waitUntil: 'domcontentloaded', timeout: 60000 })
await p.waitForFunction(() => !!window.__gl && !!window.__game && !!window.__shop && !!window.__toko, { timeout: 240000, polling: 500 })
await sleep(2500)
const step = (s, v) => console.log(`${s.padEnd(36)} ${typeof v === 'string' ? v : JSON.stringify(v)}`)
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
const tick = (sec) => p.evaluate((sec) => { for (let i = 0; i < sec * 4; i++) window.__shop.tick(0.25) }, sec)
const roti = () => p.evaluate(() => window.__game.getState().shop.roti ?? {})

// pemain sudah tamat cerita, titipan Pak Roti sudah dimulai, 400 ✿
await p.evaluate(() => {
  const G = window.__game
  G.setState({ flags: [...new Set([...G.getState().flags, 'concluded', 'ch1', 'meet'])], errand: 'done', mochi: 'home', kelopak: 400, overlay: null, tutorial: undefined })
})
await sleep(800)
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
// 1. masuk dari spot Pak Roti (sama dengan mengetuk Pak Roti di desa)
const label = await p.evaluate(async () => (await import('/src/world/actions.ts')).spotLabel('roti'))
await p.evaluate(async () => (await import('/src/world/actions.ts')).interact('roti'))
const t0 = Date.now()
await p.waitForFunction(() => window.__toko.useToko.getState().on && window.__toko.useToko.getState().fade === 'none', { timeout: 120000, polling: 100 })
const shopId = await p.evaluate(() => window.__shop.useShop.getState().shop)
step('1 masuk Toko Roti (fade + build)', { label, toko: shopId, ms: Date.now() - t0 })
await p.evaluate(() => window.__game.setState({ overlay: null }))
await p.evaluate(() => {
  for (let i = 0; i < 400 && !window.__shop.useShop.getState().custs.some((c) => c.state === 'wait'); i++) window.__shop.tick(0.25)
})
await sleep(1500)
const cust = await p.evaluate(() => window.__shop.useShop.getState().custs.find((c) => c.state === 'wait'))
step('  pelanggan pertama', { who: cust.who, want: cust.want, top: cust.top ?? '' })

// 2. panggang: (taburan diminta) → ketuk adonan → oven → 20 dtk → ketuk slot matang
const ROTI = await p.evaluate(async () => (await import('/src/shopData.ts')).ROTI_MENU.map((m) => [m.id, m.name]))
const want = ROTI.find((m) => m[0] === (cust.want ?? 'sobek'))[1]
const TOPS = await p.evaluate(async () => (await import('/src/shopData.ts')).TOPS_ROTI.map((m) => [m.id, m.name]))
const st0 = (await roti()).stock?.length ?? 0
const tp = cust.top ? await click('.tk-tops .tk-sw', TOPS.find((t) => t[0] === cust.top)[1]) : true
const d1 = await click('.tk-tray .tk-pick', `adonan ${want}`)
await sleep(800)
const baking = await p.evaluate(() => document.querySelectorAll('.tk-oven.baking').length)
const ring = await p.evaluate(() => document.querySelectorAll('.tk-ovenring').length)
const early = await click('.tk-oven.baking')
await tick(21)
await sleep(800)
const ready = await p.evaluate(() => document.querySelectorAll('.tk-oven.ready').length)
await tick(600) // 10 menit lagi: tetap matang & hangat (tidak bisa gosong)
await sleep(500)
const still = await p.evaluate(() => [...document.querySelectorAll('.tk-oven.ready span')].map((e) => e.textContent))
const o1 = await click('.tk-oven.ready')
await sleep(1000)
const st1 = (await roti()).stock?.length ?? 0
step('2 panggang (adonan→oven→etalase)', { taburan: tp, adonan: d1, memanggang: baking, cincin: ring, ketukBelumMatang: early, matang: ready, setelah10menit: still, pindah: o1, etalase: `${st0} → ${st1}` })

// 3. layani
const served0 = (await roti()).served ?? 0
const k0 = await p.evaluate(() => window.__game.getState().kelopak)
const c1 = await click('.tk-cust', `layani ${cust.who}`)
await sleep(800)
const glow = await p.evaluate(() => document.querySelectorAll('.tk-slot.glow').length)
const c2 = await click('.tk-slot.glow')
await sleep(1500)
const served1 = (await roti()).served ?? 0
const k1 = await p.evaluate(() => window.__game.getState().kelopak)
step('3 layani (pelanggan → roti)', { klik: [c1, c2], berpendar: glow, dilayani: `${served0} → ${served1}`, kelopak: `${k0} → ${k1}` })

// 4. buku toko → Dekor → beli lantai bata (160 ✿) → langsung terpasang
await click('.tk-round', 'buku')
await sleep(800)
await click('.hr-tabs button', 'Dekor')
await sleep(800)
const dk = await click('.tk-opt', 'Ubin bata merah')
await sleep(1000)
const decor = await p.evaluate(() => ({ decor: window.__game.getState().shop.roti?.decor, owned: window.__game.getState().shop.roti?.owned, kelopak: window.__game.getState().kelopak, bunga: window.__game.getState().shop.bunga?.decor ?? {} }))
step('4 beli & pasang dekor roti', { klik: dk, ...decor })

// 5. pesanan khusus → dapur Bakery.tsx → tutup
await click('.hr-tabs button', 'Pesanan khusus')
await sleep(800)
const kh = await click('.px-btn', 'masak di dapur')
await sleep(2500)
const ov = await p.evaluate(() => ({ overlay: window.__game.getState().overlay, jendela: !!document.querySelector('.app-bakery') }))
await p.evaluate(() => window.__game.getState().show(null))
await sleep(1000)
step('5 pesanan khusus → dapur', { klik: kh, ...ov })
await p.screenshot({ path: process.env.FLOW_SHOT ?? 'node_modules/.tmp/toko/roti-flow.png' })

// 6. istirahat → kembali ke desa
const i1 = await click('.tk-round', 'istirahat')
await p.waitForFunction(() => !window.__toko.useToko.getState().on && window.__toko.useToko.getState().fade === 'none', { timeout: 120000, polling: 200 })
await sleep(1500)
const after = await p.evaluate(() => ({ toko: window.__toko.useToko.getState().on, shop: window.__shop.useShop.getState().on, etalaseRoti: window.__game.getState().shop.roti?.stock?.length, phase: window.__game.getState().phase }))
step('6 istirahat → desa', { klik: i1, ...after })
step('error konsol/halaman', errors.length ? errors : '0')
await b.close()
process.exit(errors.length ? 1 : 0)
