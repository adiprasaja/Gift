// Bot yang memainkan setiap puzzle lewat klik sungguhan, lalu memastikan alurnya maju.
import puppeteer from 'puppeteer-core'
const out = process.argv[2]
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
})
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function open(q) {
  const page = await browser.newPage()
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true })
  page.on('pageerror', (e) => console.log('pageerror', e.message))
  await page.goto(`http://localhost:5180/?${q}`, { waitUntil: 'networkidle0' })
  await sleep(1200)
  return page
}
const click = (page, sel, i = 0) => page.evaluate((sel, i) => document.querySelectorAll(sel)[i].dispatchEvent(new MouseEvent('click', { bubbles: true })), sel, i)
const has = (page, sel) => page.evaluate((sel) => !!document.querySelector(sel), sel)
const report = async (name, page, ok) => {
  await sleep(2200)
  const cut = await has(page, '.cutscene')
  console.log(name, ok ? 'SOLVED' : 'NOT SOLVED', cut ? '-> cutscene muncul' : '-> tanpa cutscene')
  await page.screenshot({ path: `${out}/play_${name}.png` })
  await page.close()
}

// 1 tiket: tukar dengan drag and drop, lalu putar dua potongan terbalik dengan ketuk + tombol
{
  const p = await open('phase=puzzle&active=ticket')
  const slotXY = (slot) => p.evaluate((slot) => {
    const r = document.querySelector('.ticket-grid').getBoundingClientRect()
    return [r.left + ((slot % 3) + 0.5) * (r.width / 3), r.top + (Math.floor(slot / 3) + 0.5) * (r.height / 2)]
  }, slot)
  const dragSlot = async (a, b) => {
    const [x0, y0] = await slotXY(a)
    const [x1, y1] = await slotXY(b)
    await p.mouse.move(x0, y0); await p.mouse.down()
    for (let i = 1; i <= 8; i++) await p.mouse.move(x0 + ((x1 - x0) * i) / 8, y0 + ((y1 - y0) * i) / 8)
    await p.mouse.up(); await sleep(450)
  }
  const tapSlot = async (s) => { const [x, y] = await slotXY(s); await p.mouse.click(x, y); await sleep(120) }
  const order = [4, 0, 5, 2, 1, 3]
  for (let s = 0; s < 6; s++) {
    const j = order.indexOf(s)
    if (j !== s) { await dragSlot(j, s); [order[s], order[j]] = [order[j], order[s]] }
  }
  console.log('tiket setelah drag:', await p.evaluate(() => document.querySelector('.react').textContent))
  for (const piece of [1, 4]) {
    await tapSlot(piece)
    await click(p, '.tools .pill'); await sleep(200)
    await tapSlot(piece)
  }
  await sleep(500)
  await p.screenshot({ path: `${out}/play_ticket_done.png` })
  await report('ticket', p, await has(p, '.ticket-grid.done'))
}
// 2 bintang: satu tarikan jari 0-1-2-3-4-5-6-7-3
{
  const p = await open('phase=puzzle&active=prambanan')
  const pts = await p.evaluate(() => {
    const r = document.querySelector('.sky svg').getBoundingClientRect()
    const S = [[196, 30], [142, 36], [106, 84], [100, 142], [110, 200], [152, 228], [196, 196], [162, 148]]
    return S.map(([x, y]) => [r.left + (x / 300) * r.width, r.top + (y / 400) * r.height])
  })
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
  await report('stars', p, await has(p, '.sky.done'))
}
// 3 sandi: putar CEPAT (lompatan 40 derajat) dan pastikan langsung terkunci
{
  const p = await open('phase=puzzle&active=cake')
  const [cx, cy, R] = await p.evaluate(() => { const r = document.querySelector('.wheel').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width * 0.42] })
  await p.mouse.move(cx, cy - R); await p.mouse.down()
  let a = -90
  for (let i = 0; i < 12 && !(await has(p, '.react.gold')); i++) { a += 40; await p.mouse.move(cx + R * Math.cos((a * Math.PI) / 180), cy + R * Math.sin((a * Math.PI) / 180)) }
  // terus memutar setelah terkunci: harus tetap terkunci
  for (let i = 0; i < 3; i++) { a += 40; await p.mouse.move(cx + R * Math.cos((a * Math.PI) / 180), cy + R * Math.sin((a * Math.PI) / 180)) }
  await p.mouse.up(); await sleep(200)
  await p.screenshot({ path: `${out}/play_cipher_done.png` })
  console.log('cipher text:', await p.evaluate(() => document.querySelector('.react').textContent))
  await report('cipher', p, await has(p, '.react.gold'))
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
  await sleep(2600)
  await p.screenshot({ path: `${out}/play_route_reveal.png` })
  await sleep(2500)
  await p.screenshot({ path: `${out}/play_solved.png` })
  await sleep(100)
  console.log('cutscene terpecahkan muncul', await has(p, '.cutscene'))
  if (await has(p, '.tile')) await report('route', p, (await p.evaluate(() => document.querySelector('.react').textContent)).includes('KM'))
}
// gembok: 2 6 1 1 lewat panah
{
  const p = await open('phase=lock&solved=4')
  const code = [2, 6, 1, 1]
  for (let d = 0; d < 4; d++) for (let k = 0; k < code[d]; k++) { await click(p, '.dial button', d * 2); await sleep(40) }
  await sleep(1500)
  await p.screenshot({ path: `${out}/play_lock_opening.png` })
  await sleep(3000)
  console.log('setelah gembok: cutscene kesimpulan', await has(p, '.cutscene'))
  await sleep(5000)
  await p.screenshot({ path: `${out}/play_conclusion.png` })
  await sleep(9000)
  const btn = await has(p, '.cta.float')
  console.log('tombol lihat buktinya', btn)
  if (btn) {
    const c = await p.evaluate(() => { const r = document.querySelector('.cta.float').getBoundingClientRect(); return Math.round(r.left + r.width / 2) })
    console.log('tombol lihat buktinya di tengah?', c, 'vs', 390 / 2)
    await click(p, '.cta.float'); await sleep(1500)
    const state = () => p.evaluate(() => ({ prompt: !!document.querySelector('.rotate'), paused: document.querySelector('video')?.paused, t: document.querySelector('video')?.currentTime }))
    console.log('HP tegak:', JSON.stringify(await state()))
    await p.screenshot({ path: `${out}/play_rotate.png` })
    await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: true })
    await sleep(2500)
    console.log('HP landscape:', JSON.stringify(await state()))
    await p.screenshot({ path: `${out}/play_landscape.png` })
    // film selesai -> penutup -> arsip, masih dalam posisi landscape
    await p.evaluate(() => { const v = document.querySelector('video'); v.currentTime = v.duration - 1 })
    await sleep(3500)
    console.log('penutup setelah film', await has(p, '.closing .cta'))
    await p.screenshot({ path: `${out}/play_closing.png` })
    await click(p, '.closing .cta')
    await sleep(3500)
    console.log('arsip terbuka', await has(p, '.arc'), 'meja 3D mati', !(await has(p, 'canvas')))
    await p.screenshot({ path: `${out}/play_archive.png` })
  }
  const unlocked = await p.evaluate(() => localStorage.getItem('opb-v1'))
  console.log('tersimpan', unlocked)
  await p.close()
}
await browser.close()
