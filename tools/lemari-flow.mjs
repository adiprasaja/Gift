// Alur lemari Putri (cozy v2 Fase 5b) lewat KLIK DOM (seperti pemain) + catat error/peringatan konsol & halaman.
// iPad landscape 1024x768.   node tools/lemari-flow.mjs [url]
// Langkah: rumah (pasca-tamat) → berdiri di depan lemari → ketuk "buka · Lemari" → beli Gaun Mint (langsung dipakai)
// → pakai Gaun Ulang Tahun → pakai Gaun Mint lagi → ♡ incaran Topi Jerami (bar) → beli Celemek Toko Roti → tutup (×)
// → keluar rumah → masuk Toko Roti (interact('roti'), sama dengan mengetuk Pak Roti) → Putri memakai celemek roti.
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
await p.waitForFunction(() => !!window.__gl && !!window.__game && !!window.__navPos && !!window.__toko, { timeout: 240000, polling: 500 })
await sleep(2500)
let fails = 0
const step = (s, v, good = true) => {
  if (!good) fails++
  console.log(`${good ? 'ok  ' : 'GAGAL'} ${s.padEnd(40)} ${typeof v === 'string' ? v : JSON.stringify(v)}`)
}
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
const L = () => p.evaluate(() => window.__game.getState().lemari)
const skipDialogs = async () => {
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
}

// pemain sudah tamat cerita (semua langkah rumah selesai), 1200 ✿, belum punya barang lemari
await p.evaluate(() => {
  const G = window.__game
  G.setState({ flags: [...new Set([...G.getState().flags, 'concluded', 'ch1', 'meet'])], errand: 'done', mochi: 'home', unlocked: true, gave: true, watched: true, wished: true, letterRead: true, kelopak: 1200, overlay: null, tutorial: undefined, lemari: { owned: [], wear: { gaun: 'cerita', kepala: 'tiara', bawa: '' }, wish: '', salmon: 0 } })
  window.__game.getState().go('interior')
})
await sleep(6000)
await skipDialogs()
// 1. berdiri di titik lemari → tombol "buka · Lemari" muncul → ketuk
await p.evaluate(async () => {
  const { spotOf } = await import('/src/world/layout.ts')
  const s = spotOf('in-lemari')
  window.__navPos.set(s.stand[0], 0, s.stand[1])
})
await p.waitForFunction(() => [...document.querySelectorAll('button.near')].some((e) => /Lemari/.test(e.textContent)), { timeout: 60000, polling: 300 }).catch(() => {})
const near = await click('button.near', '')
await sleep(1200)
let on = await p.evaluate(async () => (await import('/src/lemari.ts')).useLemari.getState().on)
step('1 masuk lemari (tombol "buka · Lemari")', { klik: near, terbuka: on, panel: await p.evaluate(() => !!document.querySelector('.lm-panel')) }, near && on)
const camNear = await p.evaluate(() => +window.__cam.position.distanceTo(window.__navPos).toFixed(2))
await sleep(3000)
const camNow = await p.evaluate(() => +window.__cam.position.distanceTo(window.__navPos).toFixed(2))
step('  kamera mendekat ke Putri', { jarakAwal: camNear, jarakSekarang: camNow }, camNow < 3.5)

// 2. beli Gaun Mint: ketuk kartu (pilih) → "beli ✿ 250" → langsung dipakai
await click('.lm-tabs button', 'Gaun')
await click('.lm-card', 'Gaun Mint')
await sleep(400)
const bought = await click('.lm-buybtn', 'beli')
await sleep(800)
let l = await L()
let k = await p.evaluate(() => window.__game.getState().kelopak)
step('2 beli Gaun Mint → langsung dipakai', { klik: bought, owned: l.owned, wear: l.wear.gaun, kelopak: k }, bought && l.owned.includes('gaun:mint') && l.wear.gaun === 'mint' && k === 950)
const veil = await p.evaluate(() => !!document.querySelector('.lm-veil'))
step('  kilau ganti baju muncul', veil, veil)

// 3. pakai: ganti ke gaun cerita lalu ke mint lagi (gratis)
await click('.lm-card', 'Gaun Ulang Tahun')
await sleep(900)
l = await L()
step('3 pakai Gaun Ulang Tahun (milik bawaan)', l.wear.gaun, l.wear.gaun === 'cerita')
await click('.lm-card', 'Gaun Mint')
await sleep(900)
l = await L()
k = await p.evaluate(() => window.__game.getState().kelopak)
step('  pakai Gaun Mint lagi (tanpa bayar)', { wear: l.wear.gaun, kelopak: k }, l.wear.gaun === 'mint' && k === 950)
const her = await p.evaluate(async () => {
  const o = await import('/src/world/outfit.ts')
  const lk = o.herLook()
  return { bottom: lk.bottom, hair: lk.hair, hairStyle: lk.hairStyle }
})
step('  look Putri = Gaun Mint, rambut asli', her, her.bottom === '#99d0b4' && her.hairStyle === 'princess' && her.hair === '#7a4634')

// 4. wishlist: Aksesori → pilih Topi Jerami (300) → ♡ → bar muncul (tanpa hitungan hari)
await click('.lm-tabs button', 'Aksesori')
await click('.lm-card', 'Topi Jerami')
await sleep(300)
const hearted = await click('.lm-wishbtn', '')
await sleep(500)
l = await L()
const bar = await p.evaluate(() => document.querySelector('.lm-wish')?.textContent ?? '')
step('4 incaran Topi Jerami (bar saja)', { wish: l.wish, bar }, hearted && l.wish === 'kepala:topi' && !!bar && !/hari/.test(bar))
// beli celemek toko roti (untuk langkah 6)
await click('.lm-card', 'Celemek Toko Roti')
await sleep(300)
await click('.lm-buybtn', 'beli')
await sleep(600)
l = await L()
step('  beli Celemek Toko Roti', { owned: l.owned, wear: l.wear }, l.owned.includes('celemek:roti') && l.wear.gaun === 'mint')

// 4b. tab Kucing: beli Syal Rajut + Camilan Salmon + Kardus
await click('.lm-tabs button', 'Kucing')
for (const n of ['Syal Rajut', 'Camilan Salmon', 'Kardus']) {
  await click('.lm-card', n)
  await sleep(300)
  await click('.lm-buybtn', 'beli')
  await sleep(500)
  if (n === 'Camilan Salmon') await click('.lm-card', n) // salmon tetap terpilih setelah beli → lepas pilihan
  await sleep(200)
}
l = await L()
const kard = await p.evaluate(() => window.__game.getState().owned.includes('mainan:kardus'))
step('  beli Syal + Salmon + Kardus (kucing)', { owned: l.owned, salmon: l.salmon, kardus: kard }, l.owned.includes('kucing:syal') && l.salmon === 3 && kard)

// 5. keluar lemari (×)
const closed = await click('.lm-x', '')
await sleep(800)
on = await p.evaluate(async () => (await import('/src/lemari.ts')).useLemari.getState().on)
step('5 keluar lemari (×)', { klik: closed, terbuka: on, panel: await p.evaluate(() => !!document.querySelector('.lm-panel')) }, closed && !on)

// 5b. kucing pakai aksesori: buka menu Cotton (= mengetuk kucingnya) → ketuk "Syal Rajut" → beri salmon; bond tetap
const bond0 = await p.evaluate(() => JSON.stringify(window.__game.getState().bond))
await p.evaluate(async () => (await import('/src/catmenu.ts')).openCatMenu('cotton'))
await sleep(800)
const wore = await click('.cm-wear button', 'Syal Rajut')
await sleep(500)
const cw = await p.evaluate(() => window.__game.getState().wear)
step('5b kucing pakai Syal Rajut (1 aksesori)', { klik: wore, wear: cw }, wore && cw.cotton === 'syal')
const fed = await click('.cat-menu button', 'salmon')
await sleep(4000)
l = await L()
const bond1 = await p.evaluate(() => JSON.stringify(window.__game.getState().bond))
step('  beri salmon → senang, bond TIDAK naik', { klik: fed, salmon: l.salmon, bond0, bond1 }, fed && l.salmon === 2 && bond0 === bond1)
await p.evaluate(async () => (await import('/src/catmenu.ts')).closeCatMenu())

// 6. keluar rumah → masuk Toko Roti → celemek roti otomatis
await p.evaluate(() => window.__game.getState().go('world'))
await sleep(5000)
await skipDialogs()
await p.evaluate(() => window.__game.setState({ overlay: null }))
await p.evaluate(async () => (await import('/src/world/actions.ts')).interact('roti'))
await p.waitForFunction(() => window.__toko.useToko.getState().on && window.__toko.useToko.getState().fade === 'none', { timeout: 120000, polling: 200 })
await sleep(1500)
const look = await p.evaluate(() => {
  const lk = window.__putriLook
  return lk && { acc: lk.acc, apron: lk.apron, bottom: lk.bottom, hairStyle: lk.hairStyle }
})
const apron = await p.evaluate(async () => (await import('/src/lemari.ts')).APRONS.roti)
step('6 masuk Toko Roti → celemek otomatis', look, !!look && look.acc.includes('apron') && look.apron === apron && look.bottom === '#99d0b4')
await p.screenshot({ path: '/tmp/lemari-flow-toko.png' })

step('error/peringatan konsol', errors.length ? errors : '0', errors.length === 0)
console.log(fails ? `\nGAGAL: ${fails} langkah` : '\nALUR LEMARI LOLOS')
await b.close()
process.exit(fails ? 1 : 0)
