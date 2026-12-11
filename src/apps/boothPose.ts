import type { PoseId } from '../bond'

// Pose foto hadiah bond: kucing digambar di atas pratinjau kamera dan di tiap foto strip.

export const POSE_TIP: Record<PoseId, string> = {
  intip: 'condong ke kanan sedikit, Choco mengintip dari kiri bawah.',
  telinga: 'taruh kepalamu tepat di bawah telinga Choco.',
  peluk: 'condong ke kiri, Cotton mau nempel di kanan.',
  duo: 'duduk di tengah, Choco dan Cotton mengapit kamu.',
}

type C = CanvasRenderingContext2D
const INK = '#4a2c20'
const FUR = {
  choco: { fur: '#f3b467', dark: '#bd6c2c', belly: '#fff0d6', ear: '#f59a90', iris: '#e8a51e' },
  cotton: { fur: '#f3f5ff', dark: '#d3daee', belly: '#ffffff', ear: '#f7a3ad', iris: '#3f9fe2' },
}
const shape = (c: C, fill: string, w: number, path: () => void) => {
  c.beginPath()
  path()
  c.fillStyle = fill
  c.fill()
  if (w) {
    c.strokeStyle = INK
    c.lineWidth = w
    c.lineJoin = 'round'
    c.stroke()
  }
}

function ears(c: C, who: keyof typeof FUR, gap: number, s: number) {
  const p = FUR[who]
  for (const d of [-1, 1]) {
    shape(c, p.fur, s * 0.05, () => {
      c.moveTo(d * (gap - s * 0.34), 0)
      c.quadraticCurveTo(d * (gap + s * 0.02), -s * 0.5, d * (gap + s * 0.2), -s * 0.74)
      c.quadraticCurveTo(d * (gap + s * 0.44), -s * 0.4, d * (gap + s * 0.36), s * 0.16)
    })
    shape(c, p.ear, 0, () => {
      c.moveTo(d * (gap - s * 0.14), -s * 0.06)
      c.quadraticCurveTo(d * (gap + s * 0.08), -s * 0.36, d * (gap + s * 0.18), -s * 0.52)
      c.quadraticCurveTo(d * (gap + s * 0.32), -s * 0.3, d * (gap + s * 0.25), s * 0.02)
    })
  }
}

// kepala kucing; (0,0) = pusat kepala, s = setengah lebar
function head(c: C, who: keyof typeof FUR, s: number) {
  const p = FUR[who]
  c.save()
  c.translate(0, -s * 0.62)
  ears(c, who, s * 0.44, s)
  c.restore()
  shape(c, p.fur, s * 0.05, () => c.ellipse(0, 0, s, s * 0.84, 0, 0, Math.PI * 2))
  c.save()
  c.beginPath()
  c.ellipse(0, 0, s * 0.97, s * 0.81, 0, 0, Math.PI * 2)
  c.clip()
  if (who === 'choco')
    for (const [x, h] of [[-0.24, 0.3], [0, 0.4], [0.24, 0.3]])
      shape(c, p.dark, 0, () => {
        c.moveTo((x - 0.07) * s, -s * 0.9)
        c.lineTo((x + 0.07) * s, -s * 0.9)
        c.lineTo(x * 0.9 * s, (-0.84 + h) * s)
      })
  shape(c, p.belly, 0, () => c.ellipse(0, s * 0.42, s * 0.46, s * 0.32, 0, 0, Math.PI * 2))
  c.restore()
  for (const d of [-1, 1]) {
    shape(c, '#2b1a1c', 0, () => c.ellipse(d * s * 0.4, -s * 0.02, s * 0.2, s * 0.25, 0, 0, Math.PI * 2))
    shape(c, p.iris, 0, () => c.ellipse(d * s * 0.4, s * 0.02, s * 0.16, s * 0.19, 0, 0, Math.PI * 2))
    shape(c, '#1b1016', 0, () => c.ellipse(d * s * 0.4, 0, s * 0.08, s * 0.13, 0, 0, Math.PI * 2))
    shape(c, '#fff', 0, () => c.ellipse(d * s * 0.4 + s * 0.06, -s * 0.09, s * 0.055, s * 0.065, 0, 0, Math.PI * 2))
    shape(c, 'rgba(255,140,140,.5)', 0, () => c.ellipse(d * s * 0.66, s * 0.3, s * 0.14, s * 0.08, 0, 0, Math.PI * 2))
    c.strokeStyle = INK
    c.lineWidth = s * 0.025
    for (const a of [-0.08, 0.08]) {
      c.beginPath()
      c.moveTo(d * s * 0.62, s * (0.36 + a))
      c.lineTo(d * s * 1.12, s * (0.34 + a * 2.4))
      c.stroke()
    }
  }
  shape(c, '#f0808f', 0, () => c.ellipse(0, s * 0.25, s * 0.075, s * 0.05, 0, 0, Math.PI * 2))
  c.strokeStyle = INK
  c.lineWidth = s * 0.035
  c.lineCap = 'round'
  c.beginPath()
  c.arc(-s * 0.08, s * 0.33, s * 0.08, 0, Math.PI)
  c.stroke()
  c.beginPath()
  c.arc(s * 0.08, s * 0.33, s * 0.08, 0, Math.PI)
  c.stroke()
}
function paw(c: C, who: keyof typeof FUR, x: number, y: number, s: number) {
  shape(c, FUR[who].belly, s * 0.05, () => c.ellipse(x, y, s * 0.26, s * 0.2, 0, 0, Math.PI * 2))
  c.strokeStyle = INK
  c.lineWidth = s * 0.03
  for (const d of [-0.08, 0.08]) {
    c.beginPath()
    c.moveTo(x + d * s, y + s * 0.04)
    c.lineTo(x + d * s, y + s * 0.15)
    c.stroke()
  }
}

// gambar pose di dalam bingkai foto (x, y, w, h); bagian di luar bingkai terpotong
export function drawPose(c: C, pose: PoseId, x: number, y: number, w: number, h: number) {
  c.save()
  c.beginPath()
  c.rect(x, y, w, h)
  c.clip()
  c.translate(x, y)
  const at = (who: keyof typeof FUR, px: number, py: number, s: number, rot: number) => {
    c.save()
    c.translate(px * w, py * h)
    c.rotate(rot)
    head(c, who, s * h)
    c.restore()
  }
  if (pose === 'intip') {
    at('choco', 0.17, 0.83, 0.23, 0.18)
    paw(c, 'choco', 0.07 * w, 0.985 * h, 0.23 * h)
    paw(c, 'choco', 0.29 * w, 0.985 * h, 0.23 * h)
  } else if (pose === 'peluk') at('cotton', 0.86, 0.7, 0.25, -0.24)
  else if (pose === 'duo') {
    at('choco', 0.13, 0.8, 0.2, 0.12)
    at('cotton', 0.87, 0.8, 0.2, -0.12)
  } else {
    c.save()
    c.translate(w * 0.5, h * 0.2)
    ears(c, 'choco', h * 0.15, h * 0.24)
    c.restore()
  }
  c.restore()
}
