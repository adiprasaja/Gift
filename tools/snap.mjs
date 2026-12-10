// node tools/snap.mjs <outdir> <name>=<query>[@ms] ...  -> screenshot iPhone 390x844 @2x
import puppeteer from 'puppeteer-core'
const [out, ...shots] = process.argv.slice(2)
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
})
for (const s of shots) {
  const [name, rest] = s.split('=', 2).length === 2 ? [s.slice(0, s.indexOf('=')), s.slice(s.indexOf('=') + 1)] : [s, '']
  const [query, ms] = rest.split('@')
  const page = await browser.newPage()
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  page.on('pageerror', (e) => console.log(name, 'pageerror', e.message))
  page.on('console', (m) => m.type() === 'error' && console.log(name, 'console', m.text()))
  await page.goto(`http://localhost:5180/?${query}`, { waitUntil: 'networkidle0' })
  await new Promise((r) => setTimeout(r, Number(ms || 3500)))
  await page.screenshot({ path: `${out}/${name}.png` })
  console.log('saved', name)
  await page.close()
}
await browser.close()
