// Cetak posisi tengah setiap tombol yang terlihat di beberapa layar (lebar 390, tengah = 195).
import puppeteer from 'puppeteer-core'
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
for (const q of ['phase=intro', 'phase=world', 'phase=puzzle&active=ticket', 'phase=lock&solved=4', 'phase=interior', 'phase=desktop', 'phase=film', 'phase=end']) {
  const page = await browser.newPage()
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true })
  if (q === 'phase=end') await page.evaluateOnNewDocument(() => localStorage.setItem('opb-v1', JSON.stringify({ state: { solved: [], unlocked: true }, version: 0 })))
  await page.goto(`http://localhost:5180/?${q}`, { waitUntil: 'networkidle0' })
  await new Promise((r) => setTimeout(r, q === 'phase=intro' ? 11000 : 2500))
  const rows = await page.evaluate(() =>
    [...document.querySelectorAll('button')]
      .filter((b) => b.offsetParent && !b.closest('.devbar') && !b.closest('.ticket-grid') && !b.closest('.dial'))
      .map((b) => { const r = b.getBoundingClientRect(); return `${b.textContent.trim().slice(0, 22).padEnd(24)} tengah=${Math.round(r.left + r.width / 2)} lebar=${Math.round(r.width)} tinggi=${Math.round(r.height)}` }),
  )
  console.log(`--- ${q}\n` + rows.join('\n'))
  await page.close()
}
await browser.close()
