import * as THREE from 'three'

// Wajah boneka dilukis di kanvas lalu ditempel pada "topeng" berbentuk irisan kepala,
// jadi mata/mulut/pipi selalu menempel di kulit. Gaya: mata oval kecil + satu kilau, alis tipis,
// hidung garis kecil, mulut kecil, rona pipi dibaur. Satu tekstur per ekspresi (di-cache).

export type Expr = 'neutral' | 'blink' | 'happy' | 'talk' | 'surprised' | 'think' | 'soft'
export const EXPRS: Expr[] = ['neutral', 'blink', 'happy', 'talk', 'surprised', 'think', 'soft']

export interface FaceSpec {
  skin: string
  brow: string // warna alis
  eyes: number // pengali ukuran mata
  bushy: boolean
  blush: number
  lashes: boolean
  glasses: boolean
  stache: string | null // warna kumis (null = tanpa kumis)
  princess?: boolean // wajah tokoh utama: mata besar berbinar, bulu mata, bibir merah muda
}

// Ukuran kanvas & letak fitur (dalam piksel kanvas 256x256; lihat UV topeng di Chibi.tsx)
// kepala boneka baru lebih besar: fitur wajah ikut diperbesar
const FEATURE_ZOOM = 1.32
const PRINCESS_ZOOM = 1.12
export const FACE = { size: 256, eyeY: 124, eyeDx: 36, browY: 97, noseY: 150, mouthY: 170, cheekY: 152, cheekDx: 54 }

function shadeHex(hex: string, k: number) {
  const c = new THREE.Color(hex)
  const h = { h: 0, s: 0, l: 0 }
  c.getHSL(h)
  return '#' + c.setHSL(h.h, Math.min(1, h.s * 1.05), THREE.MathUtils.clamp(h.l * k, 0, 1)).getHexString()
}

function drawFace(f: FaceSpec, e: Expr) {
  if (f.princess) return drawPrincess(f, e)
  const c = document.createElement('canvas')
  c.width = c.height = FACE.size * 2
  const x = c.getContext('2d')!
  // 2× lebih tajam; fitur wajah diperbesar dari titik tengah wajah supaya pas di kepala besar
  x.scale(2, 2)
  x.translate(128, 138)
  x.scale(FEATURE_ZOOM, FEATURE_ZOOM)
  x.translate(-128, -138)
  x.lineCap = 'round'
  x.lineJoin = 'round'
  const ink = '#2b1c18'
  const k = f.eyes * 1.12
  const ew = 14.5 * k
  const eh = 19.5 * k
  // rona pipi: gradien radial lembut
  if (f.blush > 0.02) {
    for (const sd of [-1, 1]) {
      const cx = 128 + sd * FACE.cheekDx
      const g = x.createRadialGradient(cx, FACE.cheekY, 1, cx, FACE.cheekY, 22)
      const a = 0.22 + f.blush * 0.33
      g.addColorStop(0, `rgba(240,120,130,${a})`)
      g.addColorStop(0.6, `rgba(240,130,140,${a * 0.45})`)
      g.addColorStop(1, 'rgba(240,140,150,0)')
      x.fillStyle = g
      x.beginPath()
      x.ellipse(cx, FACE.cheekY, 24, 15, 0, 0, Math.PI * 2)
      x.fill()
    }
  }
  // mata
  for (const sd of [-1, 1]) {
    const cx = 128 + sd * FACE.eyeDx
    const cy = FACE.eyeY
    x.strokeStyle = ink
    x.fillStyle = ink
    if (e === 'blink') {
      x.lineWidth = 2.6
      x.beginPath()
      x.arc(cx, cy - 2, ew * 0.95, Math.PI * 0.15, Math.PI * 0.85)
      x.stroke()
    } else if (e === 'happy') {
      // ^ ^
      x.lineWidth = 3
      x.beginPath()
      x.arc(cx, cy + 4, ew * 0.95, Math.PI * 1.15, Math.PI * 1.85)
      x.stroke()
    } else {
      const big = e === 'surprised' ? 1.18 : 1
      const look = e === 'think' ? 3.5 : 0
      const lid = e === 'soft' ? 0.55 : 1
      x.save()
      x.beginPath()
      x.ellipse(cx + look, cy, ew * big, eh * big, 0, 0, Math.PI * 2)
      x.clip()
      x.fillStyle = '#3a2620'
      x.fillRect(cx - 20, cy - 20, 40, 40)
      // iris lebih terang di bawah
      const g = x.createLinearGradient(0, cy - eh, 0, cy + eh)
      g.addColorStop(0, '#22140f')
      g.addColorStop(1, '#6b4636')
      x.fillStyle = g
      x.beginPath()
      x.ellipse(cx + look, cy + 1, ew * 0.82 * big, eh * 0.85 * big, 0, 0, Math.PI * 2)
      x.fill()
      // kelopak setengah turun (lembut / sedih)
      if (lid < 1) {
        x.fillStyle = f.skin
        x.fillRect(cx - 20, cy - 20, 40, 20 - eh * (1 - lid) * 0.4 + eh * 0.1)
      }
      x.restore()
      // kilau
      x.fillStyle = '#ffffff'
      x.beginPath()
      x.arc(cx + look + ew * 0.3, cy - eh * 0.34, 3.4 * k, 0, Math.PI * 2)
      x.fill()
      x.globalAlpha = 0.8
      x.beginPath()
      x.arc(cx + look - ew * 0.3, cy + eh * 0.4, 1.8 * k, 0, Math.PI * 2)
      x.fill()
      x.globalAlpha = 1
      // garis kelopak atas
      x.strokeStyle = ink
      x.lineWidth = 2.4
      x.beginPath()
      const top = cy - eh * big * (lid < 1 ? 0.25 : 0.88)
      x.moveTo(cx - ew * 1.05, top + 3)
      x.quadraticCurveTo(cx, top - 3, cx + ew * 1.05, top + 3)
      x.stroke()
      if (f.lashes) {
        x.lineWidth = 2
        x.beginPath()
        x.moveTo(cx + sd * ew * 1.0, top + 2)
        x.lineTo(cx + sd * ew * 1.45, top - 2)
        x.stroke()
      }
    }
  }
  // alis
  x.strokeStyle = f.brow
  x.lineWidth = f.bushy ? 5 : 2.6
  for (const sd of [-1, 1]) {
    const cx = 128 + sd * FACE.eyeDx
    let y = FACE.browY
    let tilt = 0
    if (e === 'surprised') y -= 6
    if (e === 'think') tilt = sd > 0 ? -4 : 2
    if (e === 'soft') tilt = sd * -3
    if (e === 'happy') y -= 2
    x.beginPath()
    x.moveTo(cx - 10, y + 2 + (sd < 0 ? -tilt : tilt) * 0)
    x.quadraticCurveTo(cx, y - 3 + tilt, cx + 10, y + 2 + tilt * sd)
    x.stroke()
  }
  // hidung
  x.strokeStyle = shadeHex(f.skin, 0.72)
  x.lineWidth = 2.2
  x.beginPath()
  x.moveTo(126, FACE.noseY - 3)
  x.quadraticCurveTo(130, FACE.noseY + 1, 126, FACE.noseY + 3)
  x.stroke()
  // kumis
  if (f.stache) {
    x.fillStyle = f.stache
    x.strokeStyle = shadeHex(f.stache, 0.7)
    x.lineWidth = 1.5
    for (const sd of [-1, 1]) {
      x.beginPath()
      x.moveTo(128, FACE.noseY + 6)
      x.bezierCurveTo(128 + sd * 8, FACE.noseY + 2, 128 + sd * 20, FACE.noseY + 6, 128 + sd * 24, FACE.noseY + 14)
      x.bezierCurveTo(128 + sd * 16, FACE.noseY + 12, 128 + sd * 8, FACE.noseY + 13, 128, FACE.noseY + 11)
      x.closePath()
      x.fill()
      x.stroke()
    }
  }
  // mulut
  const my = FACE.mouthY + (f.stache ? 3 : 0)
  x.strokeStyle = '#7d3434'
  x.fillStyle = '#7d3434'
  x.lineWidth = 2.4
  if (e === 'talk' || e === 'surprised') {
    const w = e === 'surprised' ? 5 : 7
    const h = e === 'surprised' ? 7 : 5
    x.beginPath()
    x.ellipse(128, my + 1, w, h, 0, 0, Math.PI * 2)
    x.fill()
    x.fillStyle = '#e8828a'
    x.beginPath()
    x.ellipse(128, my + 3, w * 0.6, h * 0.4, 0, 0, Math.PI * 2)
    x.fill()
  } else if (e === 'happy') {
    x.beginPath()
    x.moveTo(119, my - 2)
    x.quadraticCurveTo(128, my + 10, 137, my - 2)
    x.closePath()
    x.fill()
  } else if (e === 'think') {
    x.beginPath()
    x.moveTo(123, my + 1)
    x.quadraticCurveTo(129, my - 1, 134, my + 1)
    x.stroke()
  } else {
    x.beginPath()
    x.moveTo(122, my - 1)
    x.quadraticCurveTo(128, my + 4, 134, my - 1)
    x.stroke()
  }
  // kacamata bulat tipis
  if (f.glasses) {
    x.strokeStyle = '#7a5240'
    x.lineWidth = 2.6
    for (const sd of [-1, 1]) {
      x.beginPath()
      x.arc(128 + sd * FACE.eyeDx, FACE.eyeY, 17, 0, Math.PI * 2)
      x.stroke()
    }
    x.beginPath()
    x.moveTo(128 - FACE.eyeDx + 17, FACE.eyeY - 2)
    x.quadraticCurveTo(128, FACE.eyeY - 7, 128 + FACE.eyeDx - 17, FACE.eyeY - 2)
    x.stroke()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

// ---------------------------------------------------------------------------
// Wajah tokoh utama: digambar 2x lebih tajam (512 px) dengan koordinat yang sama (256).
// Mata almond besar dengan iris cokelat madu berlapis, dua kilau, bulu mata atas tebal
// dengan ujung melentik, lipatan kelopak tipis, alis melengkung tipis, bibir mungil merah muda.
function drawPrincess(f: FaceSpec, e: Expr) {
  const c = document.createElement('canvas')
  c.width = c.height = FACE.size * 2
  const x = c.getContext('2d')!
  x.scale(2, 2)
  x.translate(128, 140)
  x.scale(PRINCESS_ZOOM, PRINCESS_ZOOM)
  x.translate(-128, -140)
  x.lineCap = 'round'
  x.lineJoin = 'round'
  const lash = '#2a1712'
  const k = f.eyes
  const dx = 42
  const ey = FACE.eyeY + 10
  const w = 16.5 * k
  const h = 19 * k
  // rona pipi lembut + sedikit kilau
  for (const sd of [-1, 1]) {
    const cx = 128 + sd * 56
    const cy = FACE.cheekY + 12
    const g = x.createRadialGradient(cx, cy, 1, cx, cy, 24)
    const a = 0.2 + f.blush * 0.3
    g.addColorStop(0, `rgba(246,126,146,${a})`)
    g.addColorStop(0.55, `rgba(246,140,156,${a * 0.5})`)
    g.addColorStop(1, 'rgba(246,150,160,0)')
    x.fillStyle = g
    x.beginPath()
    x.ellipse(cx, cy, 26, 16, 0, 0, Math.PI * 2)
    x.fill()
  }
  // bentuk mata almond: sudut luar sedikit naik
  const eyeShape = (cx: number, sd: number) => {
    const ix = cx - sd * w
    const ox = cx + sd * w
    x.beginPath()
    x.moveTo(ix, ey + 2)
    x.bezierCurveTo(ix + sd * w * 0.2, ey - h * 1.12, ox - sd * w * 0.35, ey - h * 1.12, ox, ey - h * 0.28)
    x.bezierCurveTo(ox - sd * w * 0.15, ey + h * 0.98, ix + sd * w * 0.3, ey + h * 1.02, ix, ey + 2)
    x.closePath()
  }
  const upperLid = (cx: number, sd: number, lift = 0) => {
    const ix = cx - sd * w
    const ox = cx + sd * w
    x.beginPath()
    x.moveTo(ix - sd * 1, ey + 1 - lift)
    x.bezierCurveTo(ix + sd * w * 0.2, ey - h * 1.12 - lift, ox - sd * w * 0.35, ey - h * 1.12 - lift, ox, ey - h * 0.28 - lift)
  }
  for (const sd of [-1, 1]) {
    const cx = 128 + sd * dx
    if (e === 'blink' || e === 'happy') {
      // mata tertutup: lengkung dengan bulu mata
      const up = e === 'happy'
      x.strokeStyle = lash
      x.lineWidth = 3.4
      x.beginPath()
      if (up) {
        x.moveTo(cx - w, ey + 4)
        x.quadraticCurveTo(cx, ey - h * 0.85, cx + w, ey + 4)
      } else {
        x.moveTo(cx - w, ey + 1)
        x.quadraticCurveTo(cx, ey + h * 0.62, cx + w, ey + 1)
      }
      x.stroke()
      x.lineWidth = 2.2
      for (const [o, l] of [
        [0.98, 7],
        [0.7, 5],
      ]) {
        const px = cx + sd * w * o
        const py = up ? ey + 2 - (1 - o) * h * 0.9 : ey + 2 + (1 - o) * h * 0.5
        x.beginPath()
        x.moveTo(px, py)
        x.lineTo(px + sd * l * 0.8, py + (up ? -l * 0.5 : l * 0.6))
        x.stroke()
      }
      continue
    }
    const big = e === 'surprised' ? 1.08 : 1
    const look = e === 'think' ? 3.5 : 0
    x.save()
    x.translate(cx, ey)
    x.scale(big, big)
    x.translate(-cx, -ey)
    // putih mata
    eyeShape(cx, sd)
    x.fillStyle = '#fffaf7'
    x.fill()
    x.save()
    eyeShape(cx, sd)
    x.clip()
    // iris berlapis: gelap di atas, madu terang di bawah
    const icx = cx + look
    const icy = ey + h * 0.06
    const rx = w * 0.84
    const ry = h * 0.95
    const g = x.createLinearGradient(0, icy - ry, 0, icy + ry)
    g.addColorStop(0, '#3e2014')
    g.addColorStop(0.4, '#7a4429')
    g.addColorStop(0.75, '#c4834a')
    g.addColorStop(1, '#f2c07a')
    x.fillStyle = g
    x.beginPath()
    x.ellipse(icx, icy, rx, ry, 0, 0, Math.PI * 2)
    x.fill()
    x.strokeStyle = 'rgba(30,14,10,0.85)'
    x.lineWidth = 1.6
    x.stroke()
    // pupil
    x.fillStyle = 'rgba(30,14,9,0.75)'
    x.beginPath()
    x.ellipse(icx, icy - 1, rx * 0.36, ry * 0.42, 0, 0, Math.PI * 2)
    x.fill()
    // pantulan cahaya hangat di bawah iris
    x.strokeStyle = 'rgba(255,214,160,0.7)'
    x.lineWidth = 2.2
    x.beginPath()
    x.ellipse(icx, icy, rx * 0.66, ry * 0.7, 0, Math.PI * 0.2, Math.PI * 0.8)
    x.stroke()
    // bayangan kelopak di bagian atas mata
    const sh = x.createLinearGradient(0, ey - h, 0, ey - h * 0.2)
    sh.addColorStop(0, 'rgba(70,30,30,0.3)')
    sh.addColorStop(1, 'rgba(70,30,30,0)')
    x.fillStyle = sh
    x.fillRect(cx - w - 2, ey - h - 4, w * 2 + 4, h * 0.9)
    // kelopak setengah turun (ekspresi lembut)
    if (e === 'soft') {
      x.fillStyle = f.skin
      x.fillRect(cx - w - 2, ey - h - 4, w * 2 + 4, h * 0.75)
    }
    // kilau: satu besar, satu kecil, satu bintik
    x.fillStyle = '#ffffff'
    x.beginPath()
    x.ellipse(icx + rx * 0.3, icy - ry * 0.38, 4.2 * k, 5.2 * k, -0.4, 0, Math.PI * 2)
    x.fill()
    x.beginPath()
    x.arc(icx - rx * 0.34, icy + ry * 0.4, 2.4 * k, 0, Math.PI * 2)
    x.fill()
    x.globalAlpha = 0.85
    x.beginPath()
    x.arc(icx + rx * 0.5, icy + ry * 0.12, 1.1 * k, 0, Math.PI * 2)
    x.fill()
    x.globalAlpha = 1
    x.restore()
    // garis bulu mata atas: tebal, menipis ke sudut dalam, melentik di sudut luar
    const lift = e === 'soft' ? -h * 0.55 : 0
    x.strokeStyle = lash
    x.lineWidth = 3.2
    upperLid(cx, sd, lift)
    x.stroke()
    x.fillStyle = lash
    const ox = cx + sd * w
    const oy = ey - h * 0.28 - lift
    x.beginPath()
    x.moveTo(ox - sd * 6, oy - 3.2)
    x.quadraticCurveTo(ox + sd * 5, oy - 4.5, ox + sd * 9, oy - 9)
    x.quadraticCurveTo(ox + sd * 5, oy + 0.5, ox - sd * 1, oy + 1.6)
    x.closePath()
    x.fill()
    // dua helai bulu mata
    x.lineWidth = 1.8
    for (const [o, l] of [
      [0.55, 5],
      [0.3, 4],
    ]) {
      const px = cx + sd * w * o
      const py = ey - h * (1.02 - o * 0.25) - lift
      x.beginPath()
      x.moveTo(px, py)
      x.quadraticCurveTo(px + sd * l * 0.5, py - l * 0.9, px + sd * l * 1.1, py - l * 1.1)
      x.stroke()
    }
    // lipatan kelopak tipis
    x.strokeStyle = 'rgba(120,60,50,0.45)'
    x.lineWidth = 1.3
    x.beginPath()
    x.moveTo(cx - sd * w * 0.4, ey - h * 1.12 - 3 - lift)
    x.quadraticCurveTo(cx + sd * w * 0.3, ey - h * 1.3 - 3 - lift, cx + sd * w * 0.95, ey - h * 0.6 - 3 - lift)
    x.stroke()
    // bulu mata bawah tipis di sudut luar
    x.strokeStyle = 'rgba(60,30,25,0.55)'
    x.lineWidth = 1.3
    x.beginPath()
    x.moveTo(cx + sd * w * 0.15, ey + h * 0.98)
    x.quadraticCurveTo(cx + sd * w * 0.7, ey + h * 0.9, cx + sd * w * 0.98, ey + h * 0.1)
    x.stroke()
    x.restore()
  }
  // alis: tipis, melengkung, menipis ke ujung (bentuk diisi, bukan garis)
  x.fillStyle = f.brow
  for (const sd of [-1, 1]) {
    const cx = 128 + sd * dx
    let y = ey - h * 1.55
    if (e === 'surprised') y -= 5
    if (e === 'happy') y -= 2
    const inner = e === 'think' && sd > 0 ? -3 : e === 'soft' ? -2.5 : 0
    x.globalAlpha = 0.85
    x.beginPath()
    x.moveTo(cx - sd * 12, y + 3 + inner)
    x.quadraticCurveTo(cx - sd * 1, y - 4.5 + inner * 0.5, cx + sd * 13, y + 1.5)
    x.quadraticCurveTo(cx - sd * 1, y - 1.5 + inner * 0.5, cx - sd * 12, y + 5.4 + inner)
    x.closePath()
    x.fill()
    x.globalAlpha = 1
  }
  // hidung mungil: bayangan tipis + kilau
  x.strokeStyle = shadeHex(f.skin, 0.78)
  x.globalAlpha = 0.7
  x.lineWidth = 1.7
  x.beginPath()
  const ny = ey + h + 9
  x.moveTo(126, ny + 1)
  x.quadraticCurveTo(128.5, ny + 2.8, 131, ny + 1)
  x.stroke()
  x.globalAlpha = 1
  x.fillStyle = 'rgba(255,255,255,0.6)'
  x.beginPath()
  x.arc(128.5, ny - 3, 1.2, 0, Math.PI * 2)
  x.fill()
  // bibir
  const my = ey + h + 20
  x.save()
  x.translate(128, my)
  x.scale(1.45, 1.45)
  x.translate(-128, -my)
  const lip = '#ec8a98'
  const lipD = '#b4485a'
  if (e === 'talk' || e === 'surprised') {
    const mw = e === 'surprised' ? 4.5 : 6.5
    const mh = e === 'surprised' ? 6 : 4.5
    x.fillStyle = lipD
    x.beginPath()
    x.ellipse(128, my + 1, mw, mh, 0, 0, Math.PI * 2)
    x.fill()
    x.fillStyle = '#f29aa6'
    x.beginPath()
    x.ellipse(128, my + 1 + mh * 0.45, mw * 0.65, mh * 0.42, 0, 0, Math.PI * 2)
    x.fill()
  } else if (e === 'happy') {
    x.fillStyle = lipD
    x.beginPath()
    x.moveTo(119, my - 2)
    x.quadraticCurveTo(128, my - 0.5, 137, my - 2)
    x.quadraticCurveTo(128, my + 11, 119, my - 2)
    x.fill()
    x.fillStyle = '#f29aa6'
    x.beginPath()
    x.ellipse(128, my + 4.2, 4.5, 2.2, 0, 0, Math.PI * 2)
    x.fill()
  } else if (e === 'think') {
    x.strokeStyle = lipD
    x.lineWidth = 2
    x.beginPath()
    x.moveTo(124, my + 1)
    x.quadraticCurveTo(129, my - 0.5, 133, my)
    x.stroke()
  } else {
    // senyum kecil berbibir merah muda
    x.fillStyle = lip
    x.beginPath()
    x.moveTo(122, my - 0.5)
    x.quadraticCurveTo(128, my - 2.4, 134, my - 0.5)
    x.quadraticCurveTo(128, my + 5.2, 122, my - 0.5)
    x.fill()
    x.strokeStyle = lipD
    x.lineWidth = 1.6
    x.beginPath()
    x.moveTo(121.5, my - 1)
    x.quadraticCurveTo(128, my + 2.6, 134.5, my - 1)
    x.stroke()
    x.fillStyle = 'rgba(255,255,255,0.55)'
    x.beginPath()
    x.ellipse(129.5, my + 2.2, 1.6, 0.8, 0, 0, Math.PI * 2)
    x.fill()
  }
  x.restore()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

const faceCache = new Map<string, Record<Expr, THREE.CanvasTexture>>()
export function faceTextures(f: FaceSpec) {
  const key = JSON.stringify(f)
  let hit = faceCache.get(key)
  if (!hit) {
    hit = {} as Record<Expr, THREE.CanvasTexture>
    for (const e of EXPRS) hit[e] = drawFace(f, e)
    faceCache.set(key, hit)
  }
  return hit
}

// Kain bertekstur cat: sapuan halus & serat tipis, dipakai sebagai map (dikalikan warna kain).
let cloth: THREE.CanvasTexture | null = null
export function clothTexture() {
  if (cloth) return cloth
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const x = c.getContext('2d')!
  x.fillStyle = '#ffffff'
  x.fillRect(0, 0, 128, 128)
  let s = 5
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 46; i++) {
    x.strokeStyle = r() < 0.5 ? 'rgba(0,0,0,0.025)' : 'rgba(255,255,255,0.35)'
    x.lineWidth = 3 + r() * 7
    const y = r() * 128
    x.beginPath()
    x.moveTo(-10, y)
    x.bezierCurveTo(40, y + (r() - 0.5) * 16, 90, y + (r() - 0.5) * 16, 138, y + (r() - 0.5) * 10)
    x.stroke()
  }
  for (let i = 0; i < 300; i++) {
    x.fillStyle = `rgba(0,0,0,${0.015 + r() * 0.025})`
    x.fillRect(r() * 128, r() * 128, 1, 1 + r() * 2)
  }
  cloth = new THREE.CanvasTexture(c)
  cloth.wrapS = cloth.wrapT = THREE.RepeatWrapping
  cloth.colorSpace = THREE.SRGBColorSpace
  return cloth
}
