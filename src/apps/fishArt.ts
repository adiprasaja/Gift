import type { Sp, SpId } from '../fishdata'

// Gambar ikan di kanvas (laut mancing, kartu tangkapan, Buku Ikan). Menghadap kanan, pusat di (x, y).

type Draw = (c: CanvasRenderingContext2D, sp: Sp, t: number) => void
const oval = (c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0) => {
  c.beginPath()
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2)
  c.fill()
}
const poly = (c: CanvasRenderingContext2D, pts: [number, number][]) => {
  c.beginPath()
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.closePath()
  c.fill()
}
const eye = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  c.fillStyle = '#fff'
  oval(c, x, y, r, r)
  c.fillStyle = '#2b1d1a'
  oval(c, x + r * 0.2, y, r * 0.55, r * 0.55)
}

// siluet yang berbeda dari badan ikan biasa
const SHAPES: Partial<Record<SpId, Draw>> = {
  bidadari: (c, sp, t) => {
    const w = Math.sin(t * 6) * 1.2
    c.fillStyle = '#e0a92e'
    poly(c, [[-8, 0], [-15, -5 + w], [-15, 5 + w]])
    // sirip atas & bawah menjulur panjang ke belakang
    poly(c, [[4, -6], [-9, -19 + w], [-5, -4]])
    poly(c, [[4, 6], [-9, 19 - w], [-5, 4]])
    c.fillStyle = sp.color
    poly(c, [[11, 1], [1, -11], [-9, 0], [1, 11]])
    c.fillStyle = '#4a4560'
    c.fillRect(3.4, -7.4, 2, 14.8)
    c.fillRect(-3, -7, 2, 14)
    eye(c, 7.2, -1, 1.7)
  },
  layur: (c, sp, t) => {
    const N = 16
    const y = (i: number) => Math.sin(t * 5 - i * 0.55) * 2.6 * (1 - i / (N + 6))
    for (const [col, off, h] of [[sp.color, 0, 6], [sp.belly, 1.4, 2.4]] as const) {
      c.fillStyle = col
      for (let i = 0; i < N; i++) {
        const k = 1 - Math.pow(i / N, 2)
        c.fillRect(12 - i * 2.5, y(i) - (h * k) / 2 + off, 3, Math.max(0.8, h * k))
      }
    }
    c.fillStyle = '#8c9ab8'
    for (let i = 1; i < N - 3; i++) c.fillRect(12 - i * 2.5, y(i) - 4.4, 1.4, 1.8)
    c.fillStyle = sp.color
    poly(c, [[12, y(0) - 3], [20, y(0) + 0.8], [12, y(0) + 3]])
    eye(c, 13.6, y(0) - 0.8, 1.6)
  },
  pari: (c, sp, t) => {
    const f = Math.sin(t * 3.2) * 2.4
    c.strokeStyle = '#7d6247'
    c.lineWidth = 1.6
    c.beginPath()
    c.moveTo(-9, 1)
    c.quadraticCurveTo(-19, 3 + f, -27, -2 - f)
    c.stroke()
    c.fillStyle = sp.color
    c.beginPath()
    c.moveTo(13, 1)
    c.quadraticCurveTo(5, -9 - f, -4, -8 - f * 1.4)
    c.quadraticCurveTo(-7, -1, -11, 1)
    c.quadraticCurveTo(-5, 6, 2, 5)
    c.quadraticCurveTo(9, 5, 13, 1)
    c.fill()
    c.fillStyle = sp.belly
    oval(c, 3, 3.6, 8, 1.6)
    c.fillStyle = '#66b7e8'
    for (const [x, y] of [[-4, -4], [0, -2], [3, -4.6], [-6, 0], [5, -0.6]]) oval(c, x, y - f * 0.4, 1.1, 1.1)
    eye(c, 8.6, -1.4, 1.5)
  },
  kudalaut: (c, sp, t) => {
    const y = Math.sin(t * 2.4) * 1.2
    c.save()
    c.translate(0, y)
    c.strokeStyle = sp.color
    c.lineCap = 'round'
    c.lineWidth = 6
    c.beginPath()
    c.moveTo(1, -8)
    c.quadraticCurveTo(-5, -1, 0, 5)
    c.stroke()
    // ekor melingkar
    c.lineWidth = 3
    c.beginPath()
    c.moveTo(0, 5)
    c.quadraticCurveTo(3, 12, -2, 13)
    c.quadraticCurveTo(-6, 12.6, -4, 9.6)
    c.stroke()
    c.fillStyle = sp.color
    oval(c, 2.4, -11, 4.6, 3.8)
    c.fillRect(5, -11.4, 6, 2.6)
    c.fillStyle = sp.belly
    for (let i = 0; i < 4; i++) c.fillRect(-1.2 + (i === 1 ? -0.8 : 0), -5.6 + i * 2.8, 3.4, 1.2)
    c.fillStyle = '#ffd08a'
    poly(c, [[-4, -4], [-9, -6 + Math.sin(t * 14)], [-8, 1]])
    for (const x of [-1, 1.6, 4]) poly(c, [[x - 1.2, -13.6], [x, -17], [x + 1.2, -13.6]])
    eye(c, 3.6, -11.6, 1.6)
    c.restore()
  },
  bulan: (c, sp, t) => {
    const w = Math.sin(t * 2.6) * 2
    c.fillStyle = '#6f7eac'
    poly(c, [[-4, -9], [-8 + w, -22], [2, -10]])
    poly(c, [[-4, 9], [-8 - w, 22], [2, 10]])
    c.fillStyle = sp.color
    oval(c, 0, 0, 13.5, 13)
    // "ekor" bergelombang khas ikan bulan
    for (const y of [-7, -2.4, 2.4, 7]) oval(c, -12.4, y, 3.4, 2.8)
    c.fillStyle = sp.belly
    oval(c, 3, 4.6, 8.6, 6.4)
    c.fillStyle = 'rgba(255,255,255,.35)'
    for (const [x, y, r] of [[-5, -5, 2.2], [1, -8, 1.4], [-7, 2, 1.3]]) oval(c, x, y, r, r)
    eye(c, 7.6, -2.6, 2.4)
    c.fillStyle = '#4e5a84'
    oval(c, 12.6, 2.4, 1.3, 1.6)
  },
}

export function drawFish(c: CanvasRenderingContext2D, f: { sp: Sp; puff?: number }, x: number, y: number, dir: number, t: number, s = 1) {
  const sp = f.sp
  c.save()
  c.translate(x, y)
  c.scale(dir < 0 ? -s : s, s)
  if (sp.id === 'bot') {
    c.fillStyle = sp.color
    c.fillRect(-6, -14, 10, 17)
    c.fillRect(-6, -1, 18, 8)
    c.fillStyle = sp.belly
    c.fillRect(-6, 5, 18, 2)
    c.fillRect(-6, -14, 10, 2)
    c.restore()
    return
  }
  if (SHAPES[sp.id]) {
    SHAPES[sp.id]!(c, sp, t)
    c.restore()
    return
  }
  const k = sp.size
  const puff = sp.id === 'buntal' ? (f.puff ?? 0) : 0
  const L = 12 * k
  const R = 6 * k * (1 + puff * 0.9)
  const wag = Math.sin(t * 10) * 3 * k
  // ekor
  c.fillStyle = sp.id === 'emas' ? '#ff9f1c' : sp.color
  c.beginPath()
  c.moveTo(-L + 2, 0)
  c.lineTo(-L - 7 * k, -5 * k + wag)
  c.lineTo(-L - 7 * k, 5 * k + wag)
  c.closePath()
  c.fill()
  // badan
  if (sp.id === 'emas') {
    const g = c.createLinearGradient(0, -R, 0, R)
    g.addColorStop(0, '#ffe27a')
    g.addColorStop(0.5, '#ffc93c')
    g.addColorStop(1, '#e89a1c')
    c.fillStyle = g
  } else c.fillStyle = sp.color
  c.beginPath()
  c.ellipse(0, 0, L, R, 0, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = sp.belly
  c.beginPath()
  c.ellipse(1, R * 0.35, L * 0.75, R * 0.45, 0, 0, Math.PI * 2)
  c.fill()
  if (sp.id === 'badut') {
    c.fillStyle = '#fff'
    for (const sx of [-4, 4]) c.fillRect(sx * k - 1.5, -R * 0.9, 3 * k, R * 1.8)
  }
  if (sp.id === 'buntal' && puff > 0.3) {
    c.fillStyle = '#b8964a'
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      c.fillRect(Math.cos(a) * (L + 1) - 1, Math.sin(a) * (R + 1) - 1, 2, 2)
    }
  }
  if (sp.id === 'kembung') {
    // loreng punggung
    c.fillStyle = '#2f6f74'
    for (let i = -3; i <= 3; i++) c.fillRect(i * 2.8 * k - 0.8, -R * 0.85, 1.6 * k, R * 0.6)
  }
  if (sp.id === 'selar') {
    c.fillStyle = '#ffd23f'
    c.fillRect(-L * 0.85, -1.2 * k, L * 1.5, 2 * k)
  }
  if (sp.id === 'pelangi') {
    const band = ['#ff6b6b', '#ffa94d', '#ffe066', '#69db7c', '#4dabf7', '#9775fa']
    c.save()
    c.beginPath()
    c.ellipse(0, 0, L, R, 0, 0, Math.PI * 2)
    c.clip()
    band.forEach((b, i) => {
      c.fillStyle = b
      c.fillRect(-L, -R + (i * 2 * R) / band.length, L * 2, (2 * R) / band.length + 0.5)
    })
    c.restore()
  }
  // sirip atas
  c.fillStyle = sp.id === 'emas' ? '#ff9f1c' : sp.color
  c.beginPath()
  c.moveTo(-3 * k, -R + 1)
  c.lineTo(3 * k, -R - 5 * k)
  c.lineTo(6 * k, -R + 2)
  c.fill()
  // mata
  const e = Math.max(0.8, k * 0.8)
  c.fillStyle = '#fff'
  c.beginPath()
  c.arc(L * 0.55, -R * 0.2, 2.6 * e, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = '#2b1d1a'
  c.beginPath()
  c.arc(L * 0.6, -R * 0.2, 1.4 * e, 0, Math.PI * 2)
  c.fill()
  if (sp.id === 'emas') {
    // gulungan film nyangkut di sirip + kilau
    c.fillStyle = '#3a3a44'
    c.beginPath()
    c.arc(1 * k, -R - 4 * k, 4.5, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#c9ccd6'
    c.fillRect(1 * k - 1, -R - 4 * k - 1, 2, 2)
    const tw = (Math.sin(t * 5) + 1) / 2
    c.fillStyle = `rgba(255,255,255,${0.4 + tw * 0.6})`
    c.fillRect(L * 0.1, -R * 0.6, 2, 2)
    c.fillRect(-L * 0.4, R * 0.1, 2, 2)
  }
  c.restore()
}
