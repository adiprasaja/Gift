// Screenshot & ukur adegan Toko Bunga (cozy v2 Fase 3-4) di viewport iPad, TANPA overlay ?perf.
//   node tools/toko-shot.mjs <outdir> <shot,shot|semua> [url]
// shot: toko-l (1024x768), toko-p (820x1180), dekor-l (1024x768, dekor termahal terpasang), probe (hanya angka)
// Masuk lewat goPoint('toko') dari world/perf.ts (sama dengan tombol "toko" di panel ?perf) lalu dekor/etalase diatur.
// Mencatat: error konsol, posisi layar Putri & pelanggan (bbox proyeksi), dan calls/tris beberapa frame.
import puppeteer from 'puppeteer-core'
import { mkdirSync, writeFileSync } from 'node:fs'
const [out = '/tmp/toko', want = 'semua', base = 'http://127.0.0.1:5173'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const SHOTS = {
  'toko-l': { w: 1024, h: 768, serve: true },
  'toko-p': { w: 820, h: 1180 },
  'dekor-l': { w: 1024, h: 768, decor: 'mahal' },
  'dekor-p': { w: 820, h: 1180, decor: 'mahal' },
  'bawaan-l': { w: 1024, h: 768, decor: 'bawaan' },
  probe: { w: 1024, h: 768 },
  // Toko Roti (Fase 5a): goPoint('roti') = level 10, etalase 8 + oven 4, dekor termahal, 3 pelanggan
  'roti-l': { w: 1024, h: 768, shop: 'roti', serve: true },
  'roti-p': { w: 820, h: 1180, shop: 'roti' },
  'roti-probe': { w: 1024, h: 768, shop: 'roti' },
}
const names = want === 'semua' ? ['toko-l', 'toko-p', 'dekor-l'] : want.split(',')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const b = await puppeteer.launch({
  executablePath: process.env.CHROME ?? '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  headless: true,
  protocolTimeout: 600000,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const report = {}
for (const name of names) {
  const S = SHOTS[name]
  const p = await b.newPage()
  const errors = []
  p.on('pageerror', (e) => !/WebSocket/.test(e.message) && errors.push('pageerror ' + e.message.slice(0, 300) + ' @ ' + String(e.stack ?? '').split('\n').slice(1, 5).map((l) => l.trim()).join(' | ').slice(0, 500)))
  p.on('console', (m) => m.type() === 'error' && !/WebSocket|favicon|ReadPixels/.test(m.text()) && errors.push('console ' + m.text().slice(0, 300)))
  await p.setViewport({ width: S.w, height: S.h, deviceScaleFactor: 1, isMobile: true, hasTouch: true })
  await p.evaluateOnNewDocument(() => sessionStorage.setItem('portrait-ok', '1'))
  await p.goto(`${base}/?nogift&phase=world&full`, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await p.waitForFunction(() => !!window.__gl && !!window.__game && !!window.__scene, { timeout: 240000, polling: 500 })
  await sleep(2500)
  await p.evaluate(async (decor, shop) => {
    const G = window.__game
    G.setState({ flags: [...new Set([...G.getState().flags, 'concluded', 'ch1', 'meet'])], errand: 'done', mochi: 'home', tutorial: undefined })
    const perf = await import('/src/world/perf.ts')
    perf.goPoint(shop === 'roti' ? 'roti' : 'toko')
    window.__wantDecor = shop === 'roti' ? 'mahal' : (decor ?? null)
  }, S.decor, S.shop)
  await p.waitForFunction(() => window.__toko?.useToko.getState().on && window.__toko.useToko.getState().fade === 'none', { timeout: 120000, polling: 300 })
  await sleep(1500)
  await p.evaluate(async () => {
    const { SHOP_DECOR } = await import('/src/shopData.ts')
    const G = window.__game
    const g = G.getState()
    if (window.__wantDecor === 'bawaan') G.setState({ shop: { ...g.shop, bunga: { ...g.shop.bunga, decor: {} } } })
    else if (window.__wantDecor !== 'mahal') {
      // tampilan umum: dekor campuran yang sudah dibeli (bukan kasus terberat)
      const decor = { papan: 'bunga', atap: 'garis', lampu: 'bohlam', vas: 'keramik', lantai: 'karpet', pajangan: 'rak' }
      G.setState({ shop: { ...g.shop, bunga: { ...g.shop.bunga, decor } } })
    }
    void SHOP_DECOR
    // kartu Kabar Desa bisa muncul saat halaman dimuat (sebelum masuk toko): tutup supaya adegan tidak dibekukan
    G.setState({ overlay: null })
    // tutup kartu/lembar tutorial yang mungkin terbuka
    ;[...document.querySelectorAll('button')].find((x) => /^lewati$/i.test(x.textContent.trim()))?.click()
  })
  // tunggu pelanggan selesai berjalan dari pintu (x 3,75) ke titik berdiri/bangku (x ≤ 1,5)
  await p.waitForFunction(() => !!window.__tokoScene, { timeout: 120000, polling: 500 })
  await p
    .waitForFunction(() => {
      const m = window.__tokoScene?.custPos
      return m && m.size >= 3 && [...m.values()].every((v) => v.x < 1.7) && window.__shop.useShop.getState().custs.every((c) => c.state !== 'in')
    }, { timeout: 30000, polling: 500 })
    .catch(() => console.log(name, 'pelanggan belum sampai (90 dtk) → dipindah ke titiknya'))
  // swiftshader headless ±2-5 fps: jalan dari pintu terlalu lama. Taruh tokoh langsung di titik tujuan (hanya posisi
  // gambar; state mesin toko tidak diubah) supaya screenshot menunjukkan susunan saat pelanggan sudah sampai.
  for (let k = 0; k < 3; k++, await sleep(1500)) await p.evaluate(async () => {
    const T = await import('/src/world/Toko.tsx')
    const pos = window.__tokoScene.custPos
    for (const c of window.__shop.useShop.getState().custs) {
      const v = pos.get(c.key)
      if (!v || c.state === 'out') continue
      const [x, z] = c.seat >= 0 ? T.SEATS[c.seat] : T.STANDS[Math.max(0, c.stand)]
      v.set(x, 0, z)
    }
  })
  await sleep(12000)
  if (S.serve) {
    // momen melayani: ketuk pelanggan kanan → ketuk buket yang berpendar (alur pemain asli, 2 ketukan lewat DOM)
    const r = await p.evaluate(async () => {
      const c = window.__shop.useShop.getState().custs.find((x) => x.stand === 2) ?? window.__shop.useShop.getState().custs[0]
      const sel = window.__shop.tapCust(c.key)
      await new Promise((res) => setTimeout(res, 600))
      const all = document.querySelectorAll('.tk-slot.glow')
      const glow = all[all.length - 1] // buket terakhir yang cocok (bukan satu-satunya mawar milik pelanggan lain)
      glow?.click()
      return { who: c.who, sel: sel.kind, glow: !!glow, give: !!window.__shop.useShop.getState().give }
    })
    console.log(name, 'layani', JSON.stringify(r))
    // swiftshader ±1-3 fps: pose hold (0,75 dtk waktu toko) bisa terlewat di antara frame. Tahan momen serah terima
    // (give.t disegarkan) supaya screenshot menangkap Putri mengangkat buket ke pelanggan.
    for (let i = 0; i < 8; i++) {
      await p.evaluate(() => {
        const s = window.__shop.useShop
        const r = s.getState()
        if (r.give) s.setState({ give: { ...r.give, t: r.t - 0.35 } })
      })
      await sleep(700)
    }
    await p.screenshot({ path: `${out}/ipad-landscape-${S.shop === 'roti' ? 'roti' : 'toko'}.png` })
  }
  const info = await p.evaluate(
    () =>
      new Promise((res) => {
        const gl = window.__gl
        const cam = window.__cam
        const sc = window.__scene
        const W = gl.domElement.clientWidth, H = gl.domElement.clientHeight
        const box = (o) => {
          if (!o) return null
          const THREE_Box = sc.constructor // placeholder
          void THREE_Box
          let mn = [1e9, 1e9], mx = [-1e9, -1e9]
          o.updateWorldMatrix(true, true)
          o.traverse((m) => {
            if (!m.isMesh || !m.geometry?.boundingBox) m.geometry?.computeBoundingBox?.()
            if (!m.isMesh || !m.visible) return
            const bb = m.geometry.boundingBox
            for (let i = 0; i < 8; i++) {
              const v = { x: i & 1 ? bb.max.x : bb.min.x, y: i & 2 ? bb.max.y : bb.min.y, z: i & 4 ? bb.max.z : bb.min.z }
              const e = m.matrixWorld.elements
              const wx = e[0] * v.x + e[4] * v.y + e[8] * v.z + e[12]
              const wy = e[1] * v.x + e[5] * v.y + e[9] * v.z + e[13]
              const wz = e[2] * v.x + e[6] * v.y + e[10] * v.z + e[14]
              const q = cam.position.clone().set(wx, wy, wz).project(cam)
              const sx = (q.x * 0.5 + 0.5) * W, sy = (-q.y * 0.5 + 0.5) * H
              mn = [Math.min(mn[0], sx), Math.min(mn[1], sy)]
              mx = [Math.max(mx[0], sx), Math.max(mx[1], sy)]
            }
          })
          return [mn, mx].map((a) => a.map((v) => Math.round(v)))
        }
        const putri = sc.getObjectByName('putri-toko')
        const custs = []
        sc.traverse((o) => o.name.startsWith('pelanggan-') && custs.push([o.name, box(o)]))
        const i = gl.info, prev = i.autoReset
        i.autoReset = false
        const rows = []
        let k = 0
        const tick = () => {
          if (k++) rows.push([i.render.calls, i.render.triangles])
          i.reset()
          if (k === 4) gl.shadowMap.needsUpdate = true
          if (k < 8) return requestAnimationFrame(tick)
          i.autoReset = prev
          const st = window.__shop.useShop.getState().custs.map((c) => [c.key, c.state, c.stand, c.seat, ...(() => { const v = window.__tokoScene.custPos.get(c.key); return v ? [+v.x.toFixed(2), +v.z.toFixed(2), +(sc.getObjectByName('pelanggan-' + c.key)?.rotation.y ?? NaN).toFixed(2)] : [] })()])
        res({ W, H, putri: box(putri), custs, st, calls: Math.max(...rows.map((r) => r[0])), callsMin: Math.min(...rows.map((r) => r[0])), tris: Math.max(...rows.map((r) => r[1])), programs: i.programs?.length, textures: i.memory.textures, geometries: i.memory.geometries, cam: cam.position.toArray().map((v) => +v.toFixed(2)), fov: cam.fov, waiting: window.__shop?.waitingOf().length })
        }
        requestAnimationFrame(tick)
      }),
  )
  report[name] = { ...info, errors }
  console.log(name, JSON.stringify(report[name]))
  if (!name.endsWith('probe') && !S.serve) await p.screenshot({ path: `${out}/ipad-${S.w > S.h ? 'landscape' : 'portrait'}-${name.replace(/-[lp]$/, '')}.png` })
  await p.close()
}
writeFileSync(`${out}/${names.every((n) => n.startsWith('roti')) ? 'roti' : 'toko'}-angka.json`, JSON.stringify(report, null, 2))
await b.close()
