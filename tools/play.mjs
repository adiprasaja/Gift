// Bot yang memainkan setiap puzzle lewat klik sungguhan, lalu memastikan alurnya maju.
import puppeteer from 'puppeteer-core'
const out = process.argv[2]
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
})
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function open(q) {
  const page = await browser.newPage()
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true })
  page.on('pageerror', (e) => console.log('pageerror', e.message))
  // bot memakai layar tegak: lewati ajakan memiringkan HP
  await page.evaluateOnNewDocument(() => sessionStorage.setItem('portrait-ok', '1'))
  await page.goto(`http://localhost:5180/?${q}`, { waitUntil: 'networkidle0', timeout: 90000 })
  await sleep(1200)
  return page
}
const click = (page, sel, i = 0) => page.evaluate((sel, i) => document.querySelectorAll(sel)[i].dispatchEvent(new MouseEvent('click', { bubbles: true })), sel, i)
const has = (page, sel) => page.evaluate((sel) => !!document.querySelector(sel), sel)
const report = async (name, page, ok) => {
  // kartu terpecahkan muncul setelah jeda kecil (Shell hold) lalu tutup sendiri ±4 s: tunggu, jangan tidur buta
  let cut = false
  for (let t = 0; t < 90 && !cut; t++) {
    cut = await has(page, '.solved-card')
    if (!cut) await sleep(150)
  }
  console.log(name, ok ? 'SOLVED' : 'NOT SOLVED', cut ? '-> kartu terpecahkan muncul' : '-> tanpa kartu')
  await page.screenshot({ path: `${out}/play_${name}.png` })
  await page.close()
}

// 1 tiket: tukar dengan drag and drop, lalu putar dua potongan terbalik dengan ketuk + tombol
{
  const p = await open('phase=puzzle&active=ticket')
  const slotXY = (slot) => p.evaluate((slot) => {
    const r = document.querySelector('.ticket-grid').getBoundingClientRect()
    return [r.left + ((slot % 4) + 0.5) * (r.width / 4), r.top + (Math.floor(slot / 4) + 0.5) * (r.height / 2)]
  }, slot)
  const dragSlot = async (a, b) => {
    const [x0, y0] = await slotXY(a)
    const [x1, y1] = await slotXY(b)
    await p.mouse.move(x0, y0); await p.mouse.down()
    for (let i = 1; i <= 8; i++) await p.mouse.move(x0 + ((x1 - x0) * i) / 8, y0 + ((y1 - y0) * i) / 8)
    await p.mouse.up(); await sleep(450)
  }
  const tapSlot = async (s) => { const [x, y] = await slotXY(s); await p.mouse.click(x, y); await sleep(120) }
  const order = [5, 0, 7, 2, 6, 1, 3, 4]
  for (let s = 0; s < 8; s++) {
    const j = order.indexOf(s)
    if (j !== s) { await dragSlot(j, s); [order[s], order[j]] = [order[j], order[s]] }
  }
  console.log('tiket setelah drag:', await p.evaluate(() => document.querySelector('.react').textContent))
  for (const piece of [1, 4, 6]) {
    await tapSlot(piece)
    await click(p, '.tools .pill'); await sleep(200)
    await tapSlot(piece)
  }
  await sleep(800)
  // tahap 2: gosok noda
  const sb = await (await p.$('.scratch')).boundingBox()
  await p.mouse.move(sb.x + 4, sb.y + 4); await p.mouse.down()
  for (let row = 0; row < 8; row++) for (let k = 0; k <= 6; k++) await p.mouse.move(sb.x + (sb.width * (row % 2 ? 6 - k : k)) / 6, sb.y + (sb.height * row) / 7)
  await p.mouse.up()
  await sleep(600)
  await p.screenshot({ path: `${out}/play_ticket_done.png` })
  await report('ticket', p, (await has(p, '.ticket-grid.done')) || (await has(p, '.solved-card')))
}
// 2 bintang: satu tarikan jari 0-1-2-3-4-5-6-7-3
{
  const p = await open('phase=puzzle&active=prambanan')
  const pts = await p.evaluate(() => {
    const r = document.querySelector('.sky svg').getBoundingClientRect()
    const S = [[196, 30], [142, 36], [106, 84], [100, 142], [110, 200], [152, 228], [196, 196], [162, 148]]
    return S.map(([x, y]) => [r.left + (x / 300) * r.width, r.top + (y / 400) * r.height])
  })
  // tahap 1: teropong melewati semua bintang
  await p.mouse.move(...pts[0]); await p.mouse.down()
  for (const pt of pts) await p.mouse.move(...pt, { steps: 3 })
  await p.mouse.up(); await sleep(500)
  console.log('bintang ketemu:', await p.evaluate(() => document.querySelector('.react').textContent))
  const path = [0, 1, 2, 3, 4, 5, 6, 7, 3]
  await p.mouse.move(...pts[path[0]]); await p.mouse.down()
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [pts[path[i - 1]], pts[path[i]]]
    for (let k = 1; k <= 6; k++) await p.mouse.move(a[0] + ((b[0] - a[0]) * k) / 6, a[1] + ((b[1] - a[1]) * k) / 6)
  }
  await p.mouse.up()
  await sleep(300)
  console.log('bintang:', await p.evaluate(() => document.querySelector('.react').textContent))
  await p.screenshot({ path: `${out}/play_stars_done.png` })
  await report('stars', p, (await has(p, '.sky.done')) || (await has(p, '.solved-card')))
}
// 3 sandi: putar CEPAT (lompatan 40 derajat) dan pastikan langsung terkunci
{
  const p = await open('phase=puzzle&active=cake')
  await click(p, '.key-l', 3); await sleep(300) // salah dulu
  await click(p, '.key-l', 18); await sleep(500) // G
  const [cx, cy, R] = await p.evaluate(() => { const r = document.querySelector('.wheel').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width * 0.42] })
  await p.mouse.move(cx, cy - R); await p.mouse.down()
  let a = -90
  for (let i = 0; i < 12 && !(await has(p, '.react.gold')); i++) { a += 40; await p.mouse.move(cx + R * Math.cos((a * Math.PI) / 180), cy + R * Math.sin((a * Math.PI) / 180)) }
  // terus memutar setelah terkunci: harus tetap terkunci
  for (let i = 0; i < 3; i++) { a += 40; await p.mouse.move(cx + R * Math.cos((a * Math.PI) / 180), cy + R * Math.sin((a * Math.PI) / 180)) }
  await p.mouse.up(); await sleep(200)
  await p.screenshot({ path: `${out}/play_cipher_done.png` })
  console.log('cipher text:', await p.evaluate(() => document.querySelector('.react')?.textContent ?? '(sudah diganti kartu)'))
  await report('cipher', p, (await has(p, '.react.gold')) || (await has(p, '.solved-card')))
}
// 4 rute: putar ubin jalur sampai cocok dengan solusi
{
  const p = await open('phase=puzzle&active=route')
  const SOL = { '0,0': 5, '0,1': 3, '1,1': 10, '2,1': 12, '2,2': 9, '1,2': 6, '1,3': 3, '2,3': 10, '3,3': 12, '3,4': 5 }
  const mask = (i) => p.evaluate((i) => {
    const d = document.querySelectorAll('.tile')[i].querySelector('path').getAttribute('d')
    const n = d.match(/-?\d+(\.\d+)?/g).map(Number)
    const dir = (x, y) => (y === 0 ? 1 : x === 100 ? 2 : y === 100 ? 4 : 8)
    let m = dir(n[0], n[1]) | dir(n[4], n[5])
    const deg = Number(document.querySelectorAll('.tile')[i].querySelector('.spin').style.transform.match(/-?\d+/)[0])
    for (let k = 0; k < (deg / 90) % 4; k++) m = ((m << 1) | (m >> 3)) & 15
    return m
  }, i)
  for (const [k, want] of Object.entries(SOL)) {
    const [x, y] = k.split(',').map(Number)
    const i = y * 4 + x
    for (let t = 0; t < 4 && (await mask(i)) !== want; t++) { await click(p, '.tile', i); await sleep(50) }
  }
  await sleep(300)
  await p.screenshot({ path: `${out}/play_route_done.png` })
  await sleep(3000)
  await p.screenshot({ path: `${out}/play_route_reveal.png` })
  // motor jalan dulu, lalu kartu muncul ±4 s: tunggu sampai kartunya ada
  let card = false
  for (let t = 0; t < 100 && !card; t++) {
    card = await has(p, '.solved-card')
    if (!card) await sleep(150)
  }
  await p.screenshot({ path: `${out}/play_solved.png` })
  console.log('route', card ? 'SOLVED -> kartu terpecahkan muncul' : 'NOT SOLVED -> tanpa kartu')
  await p.close()
}
// desa → pintu → gembok 2 6 1 1 → rumah → surat → kue → kesimpulan → laptop → film → arsip
{
  const p = await open('phase=world&solved=4')
  const phase = () => p.evaluate(() => window.__game.getState().phase)
  const until = async (fn, ms = 150000) => {
    const t = Date.now()
    while (Date.now() - t < ms) {
      if (await fn()) return true
      await sleep(400)
    }
    return false
  }
  // dialog pembuka Choco harus ditutup dulu sebelum bisa jalan
  await p.evaluate(() => window.__game.setState({ flags: ['ch1', 'meet', 'dusk', 'night'] }))
  while (await has(p, '.dlg')) { await click(p, '.dlg').catch(() => {}); await sleep(250); await click(p, '.dlg').catch(() => {}); await sleep(350) }
  // telepon Galih (senja/malam) bisa muncul sedikit terlambat di mesin lambat: tunggu, tutup lagi
  await sleep(4000)
  while (await has(p, '.dlg')) { await click(p, '.dlg').catch(() => {}); await sleep(250); await click(p, '.dlg').catch(() => {}); await sleep(350) }
  // tes jalan: ketuk tanah di atas karakter
  const before = await p.evaluate(() => window.__nav.nav.pos.z)
  await p.touchscreen.tap(195, 300)
  await sleep(2500)
  console.log('ketuk tanah: karakter jalan', (await p.evaluate(() => window.__nav.nav.pos.z)) < before)
  // cabang Mochi + toko bunga dites terpisah; di sini anggap bunganya sudah dibawa
  await p.evaluate(() => window.__game.setState({ mochi: 'home', flower: 'mawar', reels: ['roti', 'laut', 'cotton'], flags: ['ch1', 'meet', 'dusk', 'night'] }))
  // dunia lebih luas & jalan lebih pelan: mulai dekat rumah supaya bot (fps rendah) tidak kehabisan waktu
  await p.evaluate(() => { window.__nav.nav.pos.set(0, 0, -1.5); window.__nav.walkTo(0, -4.1, 'house') })
  console.log('sampai pintu -> gembok', await until(async () => (await phase()) === 'lock'))
  const code = [2, 6, 1, 1]
  for (let d = 0; d < 4; d++) for (let k = 0; k < code[d]; k++) { await click(p, '.dial button', d * 2); await sleep(60) }
  console.log('pintu terbuka -> rumah', await until(async () => (await phase()) === 'interior', 15000))
  await sleep(2000)
  await p.screenshot({ path: `${out}/play_interior.png` })
  const talk = async () => { while (await has(p, '.dlg')) { await click(p, '.dlg').catch(() => {}); await sleep(250); await click(p, '.dlg').catch(() => {}); await sleep(350) } }
  await p.evaluate(() => window.__nav.walkTo(1.9, -1.15, 'in-me'))
  console.log('ngobrol dengan Galih', await until(() => has(p, '.dlg'), 150000))
  await talk()
  console.log('bunga diberikan', await p.evaluate(() => window.__game.getState().gave))
  // duduk di sofa → lampu meredup → hitung mundur → film
  await p.evaluate(() => window.__nav.walkTo(-1.65, 0.45, 'in-tv'))
  console.log('duduk -> film', await until(async () => (await phase()) === 'film'))
  await sleep(1500)
  const state = () => p.evaluate(() => ({ prompt: !!document.querySelector('.rotate'), paused: document.querySelector('video')?.paused, t: document.querySelector('video')?.currentTime }))
  console.log('HP tegak:', JSON.stringify(await state()))
  await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: true })
  await sleep(2500)
  console.log('HP landscape:', JSON.stringify(await state()))
  console.log('video siap', await until(() => p.evaluate(() => !!document.querySelector('video')), 30000))
  await p.evaluate(() => { const v = document.querySelector('video'); v.currentTime = v.duration - 1 })
  await sleep(3500)
  console.log('penutup setelah film', await has(p, '.closing'))
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true })
  console.log('kembali ke ruang nonton', await until(async () => (await phase()) === 'interior', 15000))
  await sleep(4000)
  console.log('cerita setelah film', await until(() => has(p, '.dlg'), 150000))
  await talk()
  await p.evaluate(() => window.__nav.walkTo(2.5, 1.3, 'in-cake'))
  console.log('kue terbuka', await until(() => has(p, '.wish')))
  for (let i = 0; i < 3; i++) { await click(p, '.wish-actions .px-btn.primary'); await sleep(300) }
  await sleep(800)
  await p.screenshot({ path: `${out}/play_wish.png` })
  await click(p, '.wish-actions .px-btn.primary')
  console.log('harapan terkirim', await until(() => has(p, '.dlg'), 15000))
  await talk()
  await p.evaluate(() => window.__nav.walkTo(1.2, -0.55, 'in-letter'))
  console.log('surat terbuka', await until(() => has(p, '.letter')))
  await click(p, '.letter'); await sleep(1500)
  await until(async () => p.evaluate(() => window.__game.getState().letterRead), 30000)
  await click(p, '.app-letter .rw-x'); await sleep(600)
  // finale: lampu padam → dialog → layar tergulung → kembang api → ucapan → penutup
  console.log('finale: dialog lampu padam', await until(() => has(p, '.dlg'), 15000))
  await talk()
  console.log('finale: tulisan di langit', await until(() => has(p, '.finale-title'), 20000))
  await sleep(1500)
  await p.screenshot({ path: `${out}/play_finale.png` })
  console.log('finale: ucapan Galih', await until(() => has(p, '.dlg'), 40000))
  await talk()
  console.log('kesimpulan', await until(async () => (await phase()) === 'conclusion', 15000))
  await until(() => has(p, '.ending-btn'), 20000)
  await p.screenshot({ path: `${out}/play_ending.png` })
  await click(p, '.ending-btn')
  await until(async () => (await phase()) === 'interior', 5000)
  console.log('pesan terakhir Galih', await until(() => has(p, '.dlg'), 15000))
  await talk()
  await p.evaluate(() => window.__nav.walkTo(2.75, -1.2, 'in-laptop'))
  console.log('laptop -> desktop', await until(async () => (await phase()) === 'desktop'))
  await sleep(1200)
  await p.screenshot({ path: `${out}/play_desktop.png` })
  await p.evaluate(() => window.__game.getState().go('archive'))
  await sleep(3500)
  console.log('arsip terbuka', await has(p, '.arc'), 'desa 3D mati', !(await has(p, 'canvas')))
  await p.screenshot({ path: `${out}/play_archive.png` })
  console.log('tersimpan', await p.evaluate(() => localStorage.getItem('opb-v2')))
  await p.close()
}
await browser.close()
