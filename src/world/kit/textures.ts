import * as THREE from 'three'

// Tekstur lukis kecil untuk bangunan (kanvas, dibuat sekali lalu di-cache). Semuanya berulang
// (RepeatWrapping) dan dipakai dengan UV "dunia" dari kit (1 ulangan ≈ 1 meter), jadi tidak melar.

const cache = new Map<string, THREE.CanvasTexture>()
function make(key: string, size: number, draw: (x: CanvasRenderingContext2D, s: number, r: () => number) => void, height = size) {
  const hit = cache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = size
  c.height = height
  const x = c.getContext('2d')!
  let seed = 0
  for (const ch of key) seed = (seed * 31 + ch.charCodeAt(0)) % 2147483647
  seed = seed || 7
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  draw(x, size, r)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  cache.set(key, t)
  return t
}

// semua tekstur digambar putih-ke-abu (dikalikan warna material), kecuali yang punya warna sendiri
function tileable(s: number, fn: (ox: number, oy: number) => void) {
  for (const ox of [-s, 0, s]) for (const oy of [-s, 0, s]) fn(ox, oy)
}

/** dinding plester: bercak lembut + retak rambut tipis */
export function plasterTex() {
  return make('plaster2', 256, (x, s, r) => {
    x.fillStyle = '#ffffff'
    x.fillRect(0, 0, s, s)
    // sapuan sendok semen: bercak terang besar yang sangat lembut
    for (let i = 0; i < 26; i++) {
      const px = r() * s
      const py = r() * s
      const rad = 20 + r() * 40
      tileable(s, (ox, oy) => {
        const g = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, rad)
        g.addColorStop(0, r() < 0.5 ? 'rgba(235,225,210,0.22)' : 'rgba(255,255,255,0.3)')
        g.addColorStop(1, 'rgba(255,255,255,0)')
        x.fillStyle = g
        x.fillRect(px + ox - rad, py + oy - rad, rad * 2, rad * 2)
      })
    }
    // butir halus
    for (let i = 0; i < 900; i++) {
      x.fillStyle = `rgba(120,100,80,${0.03 + r() * 0.04})`
      x.fillRect(r() * s, r() * s, 1, 1)
    }
  })
}

/** genteng tanah liat bersisik (baris setengah lingkaran yang bertumpuk) */
export function tileTex() {
  return make('tiles', 256, (x, s, r) => {
    const rows = 8
    const cols = 6
    const h = s / rows
    const w = s / cols
    x.fillStyle = '#c9c0bb'
    x.fillRect(0, 0, s, s)
    for (let row = rows; row >= -1; row--) {
      const off = row % 2 ? w / 2 : 0
      for (let c = -1; c <= cols; c++) {
        const cx = c * w + off + w / 2
        const top = row * h
        const tone = 0.86 + r() * 0.14
        const g = x.createLinearGradient(0, top, 0, top + h * 1.15)
        g.addColorStop(0, `rgba(${255 * tone},${255 * tone},${255 * tone},1)`)
        g.addColorStop(0.75, `rgba(${235 * tone},${228 * tone},${225 * tone},1)`)
        g.addColorStop(1, `rgba(${170 * tone},${160 * tone},${158 * tone},1)`)
        x.fillStyle = g
        x.beginPath()
        x.moveTo(cx - w / 2 + 1, top)
        x.lineTo(cx - w / 2 + 1, top + h * 0.55)
        x.arc(cx, top + h * 0.55, w / 2 - 1, Math.PI, 0, true)
        x.lineTo(cx + w / 2 - 1, top)
        x.closePath()
        x.fill()
        x.strokeStyle = 'rgba(90,60,50,0.28)'
        x.lineWidth = 1.5
        x.beginPath()
        x.arc(cx, top + h * 0.55, w / 2 - 1, Math.PI, 0, true)
        x.stroke()
      }
    }
  })
}

/** papan kayu horizontal dengan serat & paku */
export function plankTex() {
  return make('planks', 256, (x, s, r) => {
    const n = 6
    const h = s / n
    for (let i = 0; i < n; i++) {
      const tone = 0.88 + r() * 0.12
      x.fillStyle = `rgb(${255 * tone},${250 * tone},${244 * tone})`
      x.fillRect(0, i * h, s, h)
      x.strokeStyle = 'rgba(110,70,40,0.16)'
      x.lineWidth = 1
      for (let k = 0; k < 5; k++) {
        const y = i * h + 4 + r() * (h - 8)
        x.beginPath()
        x.moveTo(0, y)
        x.bezierCurveTo(s * 0.3, y + (r() - 0.5) * 5, s * 0.7, y + (r() - 0.5) * 5, s, y)
        x.stroke()
      }
      x.fillStyle = 'rgba(80,50,30,0.35)'
      x.fillRect(0, i * h + h - 2, s, 2)
      const seam = r() * s
      x.fillRect(seam, i * h, 2, h)
      x.fillStyle = 'rgba(70,50,40,0.5)'
      for (const px of [seam - 6, seam + 8]) {
        x.beginPath()
        x.arc(px, i * h + h / 2, 1.6, 0, Math.PI * 2)
        x.fill()
      }
    }
  })
}

/** batu kali bulat bersemen (alas rumah, cerobong) */
export function stoneTex() {
  return make('stone', 256, (x, s, r) => {
    x.fillStyle = '#b5ada2'
    x.fillRect(0, 0, s, s)
    const rows = 6
    const h = s / rows
    for (let row = 0; row < rows; row++) {
      let px = row % 2 ? -h * 0.5 : 0
      while (px < s) {
        const w = h * (0.9 + r() * 0.9)
        const tone = 0.82 + r() * 0.18
        const cx = px + w / 2
        const cy = row * h + h / 2
        tileable(s, (ox, oy) => {
          const g = x.createRadialGradient(cx + ox - w * 0.15, cy + oy - h * 0.2, 1, cx + ox, cy + oy, w * 0.6)
          g.addColorStop(0, `rgb(${255 * tone},${252 * tone},${246 * tone})`)
          g.addColorStop(1, `rgb(${205 * tone},${198 * tone},${188 * tone})`)
          x.fillStyle = g
          x.beginPath()
          x.roundRect(px + ox + 2, row * h + oy + 2, w - 4, h - 4, h * 0.35)
          x.fill()
        })
        px += w
      }
    }
  })
}

/** tenda bergaris (warna sendiri) */
export function awningTex(a: string, b: string) {
  return make('awning' + a + b, 128, (x, s) => {
    const n = 4
    for (let i = 0; i < n * 2; i++) {
      x.fillStyle = i % 2 ? b : a
      x.fillRect((i * s) / (n * 2), 0, s / (n * 2) + 1, s)
    }
    const g = x.createLinearGradient(0, 0, 0, s)
    g.addColorStop(0, 'rgba(255,255,255,0.15)')
    g.addColorStop(1, 'rgba(0,0,0,0.08)')
    x.fillStyle = g
    x.fillRect(0, 0, s, s)
  })
}

/** wallpaper bermotif hati kecil + garis (ruang nonton) */
export function wallpaperTex(base: string, motif: string) {
  return make('wp' + base + motif, 256, (x, s) => {
    x.fillStyle = base
    x.fillRect(0, 0, s, s)
    x.fillStyle = motif
    for (let i = 0; i < 4; i++) x.fillRect(i * 64 + 30, 0, 3, s)
    x.globalAlpha = 0.6
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const cx = i * 64 + 14 + (j % 2) * 32
        const cy = j * 64 + 32
        x.beginPath()
        x.moveTo(cx, cy + 5)
        x.bezierCurveTo(cx - 9, cy - 2, cx - 4, cy - 9, cx, cy - 4)
        x.bezierCurveTo(cx + 4, cy - 9, cx + 9, cy - 2, cx, cy + 5)
        x.fill()
      }
    x.globalAlpha = 1
  })
}

/** papan nama berukir: papan kayu, bingkai cat, tulisan Baloo 2 bertepi gelap */
export function carvedSign(text: string, bg = '#a0683f', fg = '#fff3dc', edge = '#f2c14e') {
  const t = make(
    'sign' + text + bg + fg,
    512,
    (x, s, r) => {
    const h = 170
    const y0 = 0
    x.clearRect(0, 0, s, h)
    x.fillStyle = bg
    x.beginPath()
    x.roundRect(8, y0, s - 16, h, 40)
    x.fill()
    x.save()
    x.clip()
    for (let i = 0; i < 18; i++) {
      x.strokeStyle = r() < 0.5 ? 'rgba(60,30,15,.18)' : 'rgba(255,230,190,.12)'
      x.lineWidth = 2 + r() * 3
      const yy = y0 + r() * h
      x.beginPath()
      x.moveTo(0, yy)
      x.bezierCurveTo(s * 0.3, yy + (r() - 0.5) * 10, s * 0.7, yy + (r() - 0.5) * 10, s, yy)
      x.stroke()
    }
    x.restore()
    x.strokeStyle = edge
    x.lineWidth = 7
    x.beginPath()
    x.roundRect(26, y0 + 18, s - 52, h - 36, 28)
    x.stroke()
    x.font = '800 82px "Baloo 2", sans-serif'
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    x.lineWidth = 12
    x.strokeStyle = 'rgba(50,25,12,.55)'
    x.strokeText(text, s / 2, h / 2 + 6)
    x.fillStyle = fg
    x.fillText(text, s / 2, h / 2 + 4)
    },
    170,
  )
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
  return t
}
