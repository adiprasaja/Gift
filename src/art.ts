// Gambar kanvas yang dipakai bersama oleh meja 3D dan puzzle 2D.
import { TICKET } from './content'

const PAPER = '#efe4cf'
const INK = '#3a2418'
const RED = '#a3262a'

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!] as const
}

function grain(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number, seed = 7) {
  let s = seed
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < w * h * 0.02; i++) {
    ctx.fillStyle = `rgba(60,40,20,${rnd() * amount})`
    ctx.fillRect(rnd() * w, rnd() * h, 2, 2)
  }
}

const ticketCache: Record<string, HTMLCanvasElement> = {}
// reveal=false menyembunyikan jumlah orang (jawabannya) sampai tiketnya tersusun.
export function ticketCanvas(reveal = false) {
  const k = String(reveal)
  if (ticketCache[k]) return ticketCache[k]
  const [c, x] = canvas(1200, 520)
  x.fillStyle = PAPER
  x.fillRect(0, 0, 1200, 520)
  grain(x, 1200, 520, 0.18)
  // sobekan stub
  x.setLineDash([10, 10])
  x.strokeStyle = 'rgba(58,36,24,.5)'
  x.lineWidth = 3
  x.beginPath()
  x.moveTo(900, 20)
  x.lineTo(900, 500)
  x.stroke()
  x.setLineDash([])
  x.strokeStyle = RED
  x.lineWidth = 6
  x.strokeRect(24, 24, 1152, 472)
  x.fillStyle = RED
  x.font = '600 34px "Cormorant Garamond", serif'
  x.fillText(TICKET.subtitle, 70, 100)
  x.fillStyle = INK
  // judul mengecil sendiri supaya tidak menabrak sobekan stub
  let size = 120
  do x.font = `700 ${size--}px "Cormorant Garamond", serif`
  while (x.measureText(TICKET.show).width > 800 && size > 60)
  x.fillText(TICKET.show, 64, 230)
  x.font = 'italic 500 46px "Cormorant Garamond", serif'
  x.fillText(TICKET.date, 70, 330)
  x.font = '500 38px "Cormorant Garamond", serif'
  x.fillText(TICKET.venue, 70, 400)
  x.font = '600 28px "Cormorant Garamond", serif'
  x.fillStyle = RED
  x.fillText('NON-REFUNDABLE · TIDAK DAPAT DIUANGKAN', 70, 460)
  x.fillStyle = INK
  x.textAlign = 'center'
  x.font = '600 34px "Cormorant Garamond", serif'
  x.fillText('UNTUK', 1040, 150)
  x.font = '700 190px "Cormorant Garamond", serif'
  x.fillText(reveal ? TICKET.admit : '?', 1040, 340)
  x.font = '600 34px "Cormorant Garamond", serif'
  x.fillText('ORANG', 1040, 420)
  ticketCache[k] = c
  return c
}

export function mapCanvas() {
  const [c, x] = canvas(800, 800)
  x.fillStyle = '#e8dcc0'
  x.fillRect(0, 0, 800, 800)
  grain(x, 800, 800, 0.2, 11)
  x.strokeStyle = 'rgba(80,110,90,.35)'
  x.lineWidth = 2
  for (let i = 0; i < 9; i++) {
    x.beginPath()
    x.moveTo(0, 90 * i + 40)
    x.bezierCurveTo(250, 90 * i - 20, 520, 90 * i + 100, 800, 90 * i + 30)
    x.stroke()
  }
  x.strokeStyle = 'rgba(58,36,24,.25)'
  x.lineWidth = 4
  for (const v of [266, 533]) {
    x.beginPath()
    x.moveTo(v, 0)
    x.lineTo(v, 800)
    x.stroke()
  }
  x.setLineDash([22, 16])
  x.strokeStyle = RED
  x.lineWidth = 9
  x.beginPath()
  x.moveTo(90, 120)
  x.bezierCurveTo(300, 80, 220, 420, 420, 400)
  x.bezierCurveTo(640, 380, 520, 700, 700, 680)
  x.stroke()
  x.setLineDash([])
  x.fillStyle = RED
  x.font = '700 120px Caveat, cursive'
  x.fillText('✕', 650, 720)
  x.fillStyle = INK
  x.font = '700 64px Caveat, cursive'
  x.fillText('ke kamu', 430, 600)
  return c
}

export function woodCanvas() {
  const [c, x] = canvas(1024, 1024)
  const g = x.createLinearGradient(0, 0, 1024, 0)
  g.addColorStop(0, '#3b2416')
  g.addColorStop(0.5, '#4a2e1b')
  g.addColorStop(1, '#352013')
  x.fillStyle = g
  x.fillRect(0, 0, 1024, 1024)
  let s = 3
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 220; i++) {
    const y = rnd() * 1024
    x.strokeStyle = `rgba(${rnd() < 0.5 ? '20,10,5' : '110,70,40'},${0.08 + rnd() * 0.12})`
    x.lineWidth = 1 + rnd() * 3
    x.beginPath()
    x.moveTo(0, y)
    for (let px = 0; px <= 1024; px += 64) x.lineTo(px, y + Math.sin(px / 140 + i) * 6)
    x.stroke()
  }
  // garis antar papan
  x.fillStyle = 'rgba(10,5,2,.55)'
  for (const y of [255, 511, 767]) x.fillRect(0, y, 1024, 3)
  return c
}

export function stampCanvas(digit: number) {
  const [c, x] = canvas(512, 512)
  x.translate(256, 256)
  x.rotate(-0.22)
  x.strokeStyle = 'rgba(163,38,42,.92)'
  x.fillStyle = 'rgba(163,38,42,.92)'
  x.lineWidth = 14
  x.beginPath()
  x.arc(0, 0, 200, 0, Math.PI * 2)
  x.stroke()
  x.lineWidth = 5
  x.beginPath()
  x.arc(0, 0, 172, 0, Math.PI * 2)
  x.stroke()
  x.textAlign = 'center'
  x.font = '700 50px "Cormorant Garamond", serif'
  x.fillText('TERPECAHKAN', 0, -78)
  x.font = '700 190px "Cormorant Garamond", serif'
  x.fillText(String(digit), 0, 110)
  return c
}

export function digitCanvas(d: number) {
  const [c, x] = canvas(128, 160)
  x.fillStyle = '#1b130c'
  x.fillRect(0, 0, 128, 160)
  x.fillStyle = '#f3d27a'
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.font = '700 120px "Cormorant Garamond", serif'
  x.fillText(String(d), 64, 86)
  return c
}

export function labelCanvas(text: string) {
  const [c, x] = canvas(512, 128)
  x.fillStyle = 'rgba(0,0,0,0)'
  x.fillRect(0, 0, 512, 128)
  x.fillStyle = '#f3e3c3'
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.font = '700 64px Caveat, cursive'
  x.fillText(text, 256, 64)
  return c
}

// Kertas kado: burgundy dengan motif hati emas kecil dan serat kertas.
export function wrapCanvas() {
  const [c, x] = canvas(512, 512)
  const g = x.createLinearGradient(0, 0, 512, 512)
  g.addColorStop(0, '#7d1d27')
  g.addColorStop(1, '#5e121b')
  x.fillStyle = g
  x.fillRect(0, 0, 512, 512)
  grain(x, 512, 512, 0.12, 21)
  const heart = (cx: number, cy: number, s: number) => {
    x.beginPath()
    x.moveTo(cx, cy + s * 0.35)
    x.bezierCurveTo(cx - s, cy - s * 0.35, cx - s * 0.45, cy - s, cx, cy - s * 0.45)
    x.bezierCurveTo(cx + s * 0.45, cy - s, cx + s, cy - s * 0.35, cx, cy + s * 0.35)
    x.fill()
  }
  x.fillStyle = 'rgba(232, 190, 110, 0.55)'
  for (let row = 0; row < 8; row++)
    for (let col = 0; col < 8; col++) heart(col * 64 + (row % 2) * 32 + 16, row * 64 + 34, 9)
  x.fillStyle = 'rgba(232, 190, 110, 0.3)'
  for (let row = 0; row < 8; row++)
    for (let col = 0; col < 8; col++) {
      x.beginPath()
      x.arc(col * 64 + ((row + 1) % 2) * 32 + 16, row * 64 + 34, 2.2, 0, Math.PI * 2)
      x.fill()
    }
  return c
}

export function tagCanvas() {
  const [c, x] = canvas(512, 300)
  x.fillStyle = '#f4ead6'
  x.beginPath()
  x.moveTo(70, 0)
  x.lineTo(512, 0)
  x.lineTo(512, 300)
  x.lineTo(70, 300)
  x.lineTo(0, 150)
  x.closePath()
  x.fill()
  grain(x, 512, 300, 0.15, 5)
  x.fillStyle = '#c99a3c'
  x.beginPath()
  x.arc(62, 150, 16, 0, Math.PI * 2)
  x.fill()
  x.fillStyle = '#3a2418'
  x.beginPath()
  x.arc(62, 150, 10, 0, Math.PI * 2)
  x.fill()
  x.strokeStyle = 'rgba(163,38,42,.6)'
  x.lineWidth = 4
  x.strokeRect(112, 22, 378, 256)
  x.fillStyle = '#3a2418'
  x.textAlign = 'center'
  x.font = '700 58px Caveat, cursive'
  x.fillText('untuk', 300, 118)
  x.fillStyle = '#a3262a'
  x.font = '700 72px Caveat, cursive'
  x.fillText('adek kecil ♥', 300, 200)
  return c
}
