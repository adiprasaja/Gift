import * as THREE from 'three'

// Pita sebagai lembaran tipis yang disapu sepanjang kurva.
// `side` tetap: lebar pita selalu searah vektor ini (untuk loop pita yang berdiri).
// `up`: lebar pita tegak lurus kurva di permukaan dengan normal `up` (untuk ekor yang rebah di tutup).
export function ribbonGeometry(
  points: [number, number, number][],
  width: number,
  opts: { side?: THREE.Vector3; up?: THREE.Vector3; closed?: boolean; segments?: number; taper?: boolean },
) {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(...p)),
    opts.closed ?? false,
    'catmullrom',
    0.5,
  )
  const n = opts.segments ?? 64
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  let lastSide = opts.side?.clone() ?? new THREE.Vector3(1, 0, 0)
  for (let i = 0; i <= n; i++) {
    const u = i / n
    const p = curve.getPointAt(u)
    const t = curve.getTangentAt(u)
    let side = opts.side ? opts.side.clone() : new THREE.Vector3().crossVectors(t, opts.up!)
    if (side.lengthSq() < 1e-6) side = lastSide.clone()
    side.normalize()
    lastSide = side
    // ujung ekor dipotong miring seperti pita sungguhan
    const w = opts.taper && u > 0.92 ? width * (1 - (u - 0.92) * 4) : width
    const a = p.clone().addScaledVector(side, w / 2)
    const b = p.clone().addScaledVector(side, -w / 2)
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z)
    uv.push(u, 0, u, 1)
    if (i < n) {
      const k = i * 2
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
  }
  // sisi belakang dengan urutan terbalik, supaya kedua muka pita sama-sama kena cahaya
  const count = pos.length / 3
  for (let i = 0; i < count; i++) {
    pos.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])
    uv.push(uv[i * 2], uv[i * 2 + 1])
  }
  const front = idx.length
  for (let i = 0; i < front; i += 3) idx.push(idx[i] + count, idx[i + 2] + count, idx[i + 1] + count)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  // normal dari urutan segitiga, jadi tiap muka pasti menghadap ke arah normalnya
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

export function heartShape(s: number) {
  const h = new THREE.Shape()
  h.moveTo(0, -s * 0.35)
  h.bezierCurveTo(-s, s * 0.35, -s * 0.45, s, 0, s * 0.45)
  h.bezierCurveTo(s * 0.45, s, s, s * 0.35, 0, -s * 0.35)
  return h
}
