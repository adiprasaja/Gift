import * as THREE from 'three'
import { RefCache } from './lru'

// Wajah boneka dilukis di kanvas lalu ditempel pada "topeng" berbentuk irisan kepala,
// jadi mata/mulut/pipi selalu menempel di kulit. Gaya: mata oval kecil + satu kilau, alis tipis,
// hidung garis kecil, mulut kecil, rona pipi dibaur. Satu tekstur per ekspresi (di-cache).

export type Expr = 'neutral' | 'blink' | 'happy' | 'talk' | 'surprised' | 'think' | 'soft' | 'calm'
// Tokoh utama (princess) selalu bermata terpejam ⌒ ⌒ (konsep #3) di semua ekspresi
export const EXPRS: Expr[] = ['neutral', 'blink', 'happy', 'talk', 'surprised', 'think', 'soft', 'calm']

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
const PRINCESS_ZOOM = 1.2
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
// Mata terpejam tersenyum, rona pipi bergaris, alis melengkung tipis, bibir mungil merah muda.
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
  const ey = FACE.eyeY + 13
  const w = 13.6 * k
  const h = 21.5 * k // tinggi acuan: letak alis, hidung & bibir
  // rona pipi lembut + sedikit kilau
  for (const sd of [-1, 1]) {
    const cx = 128 + sd * 58
    const cy = FACE.cheekY + 12
    const g = x.createRadialGradient(cx, cy, 2, cx, cy, 27)
    const a = Math.min(0.95, 0.4 + f.blush * 0.66)
    g.addColorStop(0, `rgba(246,126,146,${a})`)
    g.addColorStop(0.55, `rgba(246,140,156,${a * 0.5})`)
    g.addColorStop(1, 'rgba(246,150,160,0)')
    x.fillStyle = g
    x.beginPath()
    x.ellipse(cx, cy, 27, 19, 0, 0, Math.PI * 2)
    x.fill()
    x.strokeStyle = 'rgba(226,78,106,0.78)'
    x.lineWidth = 2.1
    for (const o of [-8, 0, 8]) {
      x.beginPath()
      x.moveTo(cx + o + 2.6, cy - 5.5)
      x.lineTo(cx + o - 2.6, cy + 5.5)
      x.stroke()
    }
  }
  for (const sd of [-1, 1]) {
    const cx = 128 + sd * dx
    // Konsep #3: mata SELALU terpejam tersenyum ⌒ ⌒ di semua ekspresi (bicara, berpikir, lembut, ...).
    // Busur tebal di puncak, runcing di ujung, dua bulu mata pendek melentik di sudut luar. Letaknya agak
    // rendah: kamera permainan melihat dari atas, jadi mata yang tinggi tertutup poni.
    const cw = w * 1.08
    const y0 = ey + 16
    const rise = cw * 1.25
    x.fillStyle = lash
    x.strokeStyle = lash
    x.lineWidth = 2.4
    x.beginPath()
    x.moveTo(cx - cw, y0)
    x.quadraticCurveTo(cx, y0 - rise - 7, cx + cw, y0)
    x.quadraticCurveTo(cx, y0 - rise + 6, cx - cw, y0)
    x.closePath()
    x.fill()
    x.stroke()
    x.lineWidth = 2.6
    for (const [o, l] of [
      [0.98, 7.5],
      [0.76, 7],
    ]) {
      const px = cx + sd * cw * o
      const py = y0 - rise * 0.5 * (1 - o * o)
      x.beginPath()
      x.moveTo(px, py)
      x.quadraticCurveTo(px + sd * l * 0.6, py - l * 0.1, px + sd * l, py - l * 0.6)
      x.stroke()
    }
  }
  // alis: tipis, melengkung, menipis ke ujung (bentuk diisi, bukan garis)
  x.fillStyle = f.brow
  for (const sd of [-1, 1]) {
    const cx = 128 + sd * dx
    let y = ey - h * 1.55
    if (e === 'surprised') y -= 5
    if (e === 'happy') y -= 2
    const inner = e === 'think' && sd > 0 ? -3 : e === 'soft' ? -2.5 : 0
    y += h * 0.5 // mata terpejam: alis turun, wajah rileks
    x.globalAlpha = 0.5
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
  const ny = ey + h - 1
  x.moveTo(126, ny + 1)
  x.quadraticCurveTo(128.5, ny + 2.8, 131, ny + 1)
  x.stroke()
  x.globalAlpha = 1
  x.fillStyle = 'rgba(255,255,255,0.6)'
  x.beginPath()
  x.arc(128.5, ny - 3, 1.2, 0, Math.PI * 2)
  x.fill()
  // bibir
  const my = ey + h + 8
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
    // senyum kecil: satu lengkung dengan sudut terangkat + bayangan bibir merah muda tipis
    x.fillStyle = lip
    x.globalAlpha = 0.45
    x.beginPath()
    x.ellipse(128, my + 3.6, 3, 1.1, 0, 0, Math.PI * 2)
    x.fill()
    x.globalAlpha = 1
    x.strokeStyle = lipD
    x.lineWidth = 2.6
    x.beginPath()
    x.moveTo(120, my - 3)
    x.quadraticCurveTo(128, my + 6, 136, my - 3)
    x.stroke()
  }
  x.restore()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

// Renda: satu gelombang (scallop) per ulangan U. V = 0 tepi bawah bergelombang → 1 tempat jahitan.
// Tepi dipotong alphaTest; lubang renda digambar merah muda (bukan lubang sungguhan) supaya tidak
// berkedip dari jarak kamera main.
let lace: THREE.CanvasTexture | null = null
export function laceTexture() {
  if (lace) return lace
  const S = 128
  const c = document.createElement('canvas')
  c.width = c.height = S
  const x = c.getContext('2d')!
  x.fillStyle = '#ffffff'
  x.fillRect(0, 0, S, S * 0.62)
  x.beginPath()
  x.ellipse(S / 2, S * 0.6, S * 0.5, S * 0.36, 0, 0, Math.PI * 2)
  x.fill()
  const hole = '#e8a3b8'
  // busur benang mengikuti gelombang + lubang kecil di sepanjangnya
  x.strokeStyle = hole
  x.lineWidth = 5
  x.beginPath()
  x.ellipse(S / 2, S * 0.56, S * 0.36, S * 0.25, 0, 0.12, Math.PI - 0.12)
  x.stroke()
  x.fillStyle = hole
  for (const [px, py, r] of [[0.5, 0.56, 8], [0.33, 0.5, 5.5], [0.67, 0.5, 5.5], [0, 0.4, 6.5], [1, 0.4, 6.5]]) {
    x.beginPath()
    x.arc(px * S, py * S, r, 0, Math.PI * 2)
    x.fill()
  }
  // pita jahitan merah muda di pangkal
  x.fillStyle = '#f7c3d0'
  x.fillRect(0, S * 0.13, S, S * 0.06)
  lace = new THREE.CanvasTexture(c)
  lace.wrapS = THREE.RepeatWrapping
  lace.colorSpace = THREE.SRGBColorSpace
  lace.anisotropy = 8
  return lace
}

// Lipatan rok: satu lipatan per ulangan U, garis lembut di palung lipatan (letaknya sama dengan fold()
// di Chibi.tsx), memudar ke arah pinggang.
let pleat: THREE.CanvasTexture | null = null
export function pleatTexture() {
  if (pleat) return pleat
  const S = 128
  const c = document.createElement('canvas')
  c.width = c.height = S
  const x = c.getContext('2d')!
  x.fillStyle = '#ffffff'
  x.fillRect(0, 0, S, S)
  const at = 0.3727 * S
  for (const [wide, top, col] of [[15, 0.12, '#f3cfd6'], [5, 0.2, '#d99aa9']] as const) {
    x.fillStyle = col
    x.beginPath()
    x.moveTo(at, top * S)
    x.quadraticCurveTo(at - wide * 0.3, S * 0.6, at - wide, S)
    x.lineTo(at + wide, S)
    x.quadraticCurveTo(at + wide * 0.3, S * 0.6, at, top * S)
    x.fill()
  }
  pleat = new THREE.CanvasTexture(c)
  pleat.wrapS = THREE.RepeatWrapping
  pleat.colorSpace = THREE.SRGBColorSpace
  pleat.anisotropy = 8
  return pleat
}

// Rambut hero: empat helai lebar per gambar (U = 4 helai cangkang di Chibi.tsx, V = tinggi di kepala).
// Alur gelap halus di batas helai, helai tipis di dalamnya, dan pita kilau lembut berujung bulat.
let strands: THREE.CanvasTexture | null = null
export const HAIR_BASE = 0.82 // tingkat dasar tekstur (sRGB); warna material dinaikkan supaya kilau bisa lebih terang
export function hairTexture() {
  if (strands) return strands
  const S = 512
  const c = document.createElement('canvas')
  c.width = c.height = S
  const x = c.getContext('2d')!
  const g = (k: number, a = 1) => `rgba(${Math.round(k * 255)},${Math.round(k * 255)},${Math.round(k * 255)},${a})`
  x.fillStyle = g(HAIR_BASE)
  x.fillRect(0, 0, S, S)
  const Y = (h: number) => (1 - (h + 1.2) / 2.4) * S // tinggi (satuan kepala) → piksel
  // ujung rambut sedikit lebih tua, menyatu
  const low = x.createLinearGradient(0, Y(-0.1), 0, Y(-1.1))
  low.addColorStop(0, g(0.6, 0))
  low.addColorStop(1, g(0.6, 0.5))
  x.fillStyle = low
  x.fillRect(0, Y(-0.1), S, S)
  let s = 23
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  x.lineCap = 'round'
  // kilau: sederet kapsul tegak yang rapat, panjangnya membentuk lengkung lembut per helai
  const W = S / 4
  for (let l = 0; l < 4; l++) {
    const n = 7
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n
      const arc = Math.sin(k * Math.PI)
      const cx = (l + 0.1 + k * 0.8) * W
      const y0 = Y(0.6 + arc * 0.05 + r() * 0.015)
      const y1 = Y(0.5 - arc * 0.06 - r() * 0.03)
      for (const [wide, a] of [[W * 0.15, 0.4], [W * 0.085, 0.75]]) {
        x.strokeStyle = g(1, a)
        x.lineWidth = wide
        x.beginPath()
        x.moveTo(cx, y0)
        x.lineTo(cx, y1)
        x.stroke()
      }
    }
  }
  // alur: meruncing ke akar
  const groove = (cx: number, top: number, wide: number, k: number) => {
    x.fillStyle = g(k)
    for (const o of [-S, 0, S]) {
      x.beginPath()
      x.moveTo(cx + o, Y(top))
      x.quadraticCurveTo(cx + o - wide * 0.5, Y(top - 0.5), cx + o - wide, S)
      x.lineTo(cx + o + wide, S)
      x.quadraticCurveTo(cx + o + wide * 0.5, Y(top - 0.5), cx + o, Y(top))
      x.fill()
    }
  }
  for (let l = 0; l < 4; l++) {
    groove(l * W, 0.98, 3.4, 0.52)
    for (const [k, top, wide] of [[0.3, 0.36, 1.7], [0.55, 0.1, 1.5], [0.76, 0.42, 1.7]]) groove((l + k + (r() - 0.5) * 0.08) * W, top, wide, 0.68)
  }
  strands = new THREE.CanvasTexture(c)
  strands.wrapS = THREE.RepeatWrapping
  strands.colorSpace = THREE.SRGBColorSpace
  strands.anisotropy = 8
  return strands
}

// 8 ekspresi × kanvas 512² per wajah. Alis diturunkan dari warna rambut, jadi tiap warna = 8 tekstur baru:
// wajib berhitung-referensi + LRU + dispose (GRILL K2/T-d). Wajah yang menganggur dibuang setelah FACE_IDLE lainnya.
export const FACE_IDLE = 4
export const faceCache = new RefCache<Record<Expr, THREE.CanvasTexture>>(FACE_IDLE, (r) => new Set(Object.values(r)).forEach((t) => t.dispose()))
export const faceKey = (f: FaceSpec) => JSON.stringify(f)
/** ambil tekstur wajah + catat satu pemakai. Pasangkan dengan faceCache.release(faceKey(f)). */
export function faceTextures(f: FaceSpec) {
  return faceCache.acquire(faceKey(f), () => {
    const hit = {} as Record<Expr, THREE.CanvasTexture>
    for (const e of EXPRS) hit[e] = e === 'calm' && !f.princess ? hit.happy : drawFace(f, e)
    return hit
  })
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
