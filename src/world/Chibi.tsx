import { useFrame } from '@react-three/fiber'
import { forwardRef, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { LOOKS, type Build, type Look, type Rig } from '../content'
import { useDialog, voice, type Emotion } from '../dialog'
import { faceCache, faceKey, faceTextures, HAIR_BASE, hairTexture, laceTexture, pleatTexture, type Expr, type FaceSpec } from './dollArt'
import { LITE } from './quality'
import { LIVE, skinRigid } from './batch'
import { RefCache } from './lru'
import { DYN_CASTERS, sunShadow } from './cull'
import { toon, toonClean, toonSoft } from './toon'

// Boneka bergaya film animasi, dibuat seluruhnya dari kode (desain original):
// kerangka bersendi (grup, tanpa skinning) + bentuk lathe yang lembut, rambut bergumpal seperti
// lukisan, dan wajah yang dilukis di kanvas lalu ditempel pada kulit kepala (tidak melayang).
// Proporsi anak: kepala ±1/4 tinggi badan. Menghadap +z (ke kamera) saat rotation.y = 0.
// API (`ChibiProps`) tetap sama, jadi semua pemakai tidak perlu diubah.

const blobTex = (() => {
  let t: THREE.CanvasTexture | null = null
  return () => {
    if (t) return t
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const x = c.getContext('2d')!
    // bayangan kontak: inti pekat tepat di bawah kaki, memudar lembut (dulu terlalu tipis → tokoh seperti melayang).
    // Warna ungu-cokelat tua (bukan hitam) supaya menyatu dengan bayangan toon bernada dingin.
    const g = x.createRadialGradient(32, 32, 2, 32, 32, 32)
    g.addColorStop(0, 'rgba(42,30,52,0.62)')
    g.addColorStop(0.35, 'rgba(42,30,52,0.42)')
    g.addColorStop(0.7, 'rgba(42,30,52,0.12)')
    g.addColorStop(1, 'rgba(42,30,52,0)')
    x.fillStyle = g
    x.fillRect(0, 0, 64, 64)
    t = new THREE.CanvasTexture(c)
    return t
  }
})()

// Grafik-ringan: bayangan kontak BERARAH (desa). Tokoh & kucing tidak lagi digambar ke peta bayangan (peta itu
// kini di-cache, lihat Stage Sun); gantinya satu kartu tanah: inti pekat di kaki + ekor lembut yang jatuh ke arah
// berlawanan matahari, memanjang saat senja, memudar saat malam/berawan. Tetap 1 draw call, tanpa shader baru.
const dirTex = (() => {
  let t: THREE.CanvasTexture | null = null
  return () => {
    if (t) return t
    const c = document.createElement('canvas')
    c.width = 64
    c.height = 128
    const x = c.getContext('2d')!
    const col = (a: number) => `rgba(42,30,52,${a})`
    // ekor: elips memanjang ke atas kanvas (= arah jatuh bayangan), tepi lembut
    x.save()
    x.translate(32, 66)
    x.scale(1, 1.95)
    const g = x.createRadialGradient(0, 0, 2, 0, 0, 29)
    g.addColorStop(0, col(0.34))
    g.addColorStop(0.6, col(0.22))
    g.addColorStop(1, col(0))
    x.fillStyle = g
    x.fillRect(-32, -34, 64, 68)
    x.restore()
    // inti kontak di kaki (bawah kanvas)
    const k = x.createRadialGradient(32, 96, 1, 32, 96, 24)
    k.addColorStop(0, col(0.5))
    k.addColorStop(0.5, col(0.3))
    k.addColorStop(1, col(0))
    x.fillStyle = k
    x.fillRect(0, 64, 64, 64)
    t = new THREE.CanvasTexture(c)
    return t
  }
})()
// kaki ada di v=0.25 kartu → geser supaya titik asal = kaki
const dirGeo = (() => {
  let g: THREE.PlaneGeometry | null = null
  return () => g ?? (g = new THREE.PlaneGeometry(1, 1).translate(0, 0.25, 0) as THREE.PlaneGeometry)
})()
const blobQ = new THREE.Quaternion()
const blobE = new THREE.Euler()
const blobD = new THREE.Vector3()

/** `h` = tinggi badan (m, sebelum skala induk) untuk panjang bayangan berarah */
export function Blob({ size = 0.75, h = 1 }: { size?: number; h?: number }) {
  const ref = useRef<THREE.Mesh>(null)
  const round = useMemo(() => new THREE.PlaneGeometry(size, size), [size])
  const roundMat = useMemo(() => new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false }), [])
  const dirMat = useMemo(() => new THREE.MeshBasicMaterial({ map: dirTex(), transparent: true, depthWrite: false }), [])
  useEffect(
    () => () => {
      round.dispose()
      roundMat.dispose()
      dirMat.dispose()
    },
    [round, roundMat, dirMat],
  )
  // induk kartu ini (tokoh/kucing) keluar dari peta bayangan cache di desa
  useEffect(() => {
    const p = ref.current?.parent
    if (!p) return
    DYN_CASTERS.add(p)
    return () => void DYN_CASTERS.delete(p)
  }, [])
  useFrame(() => {
    const m = ref.current
    if (!m) return
    if (!sunShadow.on) {
      if (m.geometry !== round) {
        m.geometry = round
        m.material = roundMat
        m.rotation.set(-Math.PI / 2, 0, 0)
        m.scale.set(1, 1, 1)
      }
      return
    }
    if (m.geometry === round) {
      m.geometry = dirGeo()
      m.material = dirMat
    }
    // arah dunia → ruang induk (tokoh berputar; kartu tetap jatuh ke arah yang sama di tanah)
    m.parent!.getWorldQuaternion(blobQ)
    blobE.setFromQuaternion(blobQ, 'YXZ')
    blobD.set(sunShadow.x, 0, sunShadow.z).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -blobE.y)
    m.rotation.set(-Math.PI / 2, 0, Math.atan2(-blobD.x, -blobD.z))
    // panjang: inti selebar `size`; ekor bertambah sesuai tinggi tokoh × panjang bayangan matahari
    const L = size * 1.25 + h * sunShadow.len * 0.9
    m.scale.set(size * 1.05, L, 1)
    dirMat.opacity = 0.45 + 0.55 * sunShadow.k
  })
  return <mesh ref={ref} geometry={round} material={roundMat} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} renderOrder={-1} />
}

// garis tepi kucing. Grafik-ringan ("outline konsisten"): dulu hull didorong 0.011 tetap → dari dekat kucing
// bergaris ±2x lebih tebal dari tokoh, dari jauh garisnya hilang. Kini aturan tokoh (dollInk): ±1,6 px layar
// di jarak berapa pun, dibagi skala objek (kucing diskalakan CAT_SCALE). Program menggantikan 'dollInk' lama →
// jumlah shader tetap.
let outlineMat: THREE.MeshBasicMaterial | null = null
export function outline() {
  if (outlineMat) return outlineMat
  const m = new THREE.MeshBasicMaterial({ color: '#3d231c', side: THREE.BackSide })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uInkK = INK_K
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uInkK;').replace(
      '#include <begin_vertex>',
      `float inkS = length( modelMatrix[ 0 ].xyz );
	float inkD = distance( cameraPosition, ( modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz );
	vec3 transformed = vec3( position ) + normalize( normal ) * clamp( inkD * uInkK / inkS, 0.0026, 0.012 );`,
    )
  }
  m.customProgramCacheKey = () => 'catInk2'
  outlineMat = m
  return m
}

// Fase 2 (A1): garis tepi tokoh TIPIS & STABIL DI LAYAR. Hull lama didorong 0.011 m tetap: dari dekat jadi
// tebal (±6 px di close-up), dari jauh hilang. Sekarang tebal hull = jarak kamera × INK_K, jadi ±1,6 px
// layar di jarak berapa pun (dibatasi supaya tidak lenyap/menebal di kasus ekstrem). INK_K diisi tiap frame
// dari fov & tinggi kanvas (lihat useFrame Chibi). Kucing kini memakai aturan yang sama (outline()).
export const INK_K = { value: 0.0014 }
const INK_PX = 1.6
let dollInkMat: THREE.MeshBasicMaterial | null = null
function dollInk() {
  if (dollInkMat) return dollInkMat
  const m = new THREE.MeshBasicMaterial({ color: '#4a2a22', side: THREE.BackSide })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uInkK = INK_K
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uInkK;').replace(
      '#include <begin_vertex>',
      // jarak ke titik asal objek (kulit tokoh: pusat boneka) → tebal sama untuk seluruh tokoh
      `float inkD = distance( cameraPosition, ( modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz );
	vec3 transformed = vec3( position ) + normalize( normal ) * clamp( inkD * uInkK, 0.0026, 0.012 );`,
    )
  }
  m.customProgramCacheKey = () => 'dollInk2'
  dollInkMat = m
  return m
}

function shade(hex: string, k: number) {
  const c = new THREE.Color(hex)
  const h = { h: 0, s: 0, l: 0 }
  c.getHSL(h)
  return '#' + c.setHSL(h.h, h.s, THREE.MathUtils.clamp(h.l * k, 0, 1)).getHexString()
}

// kain & bagian boneka: warna bersih (tanpa noise sapuan) supaya tidak tampak kotor/berbintik
function cloth(hex: string) {
  return toonClean(hex)
}
function clothDouble(hex: string) {
  return toonClean(hex, { side: THREE.DoubleSide })
}
// renda: tekstur bergelombang, tepinya dipotong alpha
let laceMat: THREE.MeshToonMaterial | null = null
function laceMaterial() {
  if (laceMat) return laceMat
  laceMat = toonClean('#fffafb', { side: THREE.DoubleSide, map: laceTexture() }).clone()
  laceMat.alphaTest = 0.5
  return laceMat
}
// rambut hero bertekstur helai + kilau
function hairMaterial(hex: string, k = 1) {
  const c = new THREE.Color(hex).multiplyScalar(k / Math.pow(HAIR_BASE, 2.2))
  return toonClean('#' + c.getHexString(), { map: hairTexture() })
}
// pita renda berkeliling: profil [jari-jari, tinggi] bawah → atas, n gelombang
function laceBand(ctrl: [number, number][], n: number, seg: number) {
  const g = new THREE.LatheGeometry(ctrl.map(([r, y]) => V2(r, y)), seg)
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * n)
  return g
}
function toon2(hex: string) {
  return toonClean(hex, { side: THREE.DoubleSide })
}

// ---------------------------------------------------------------------------
// Bentuk dasar

const V2 = (x: number, y: number) => new THREE.Vector2(Math.max(0, x), y)

// kapsul meruncing di sepanjang -y: pusat bulatan atas di y=0, bulatan bawah di y=-len
function taper(r0: number, r1: number, len: number, seg = 14) {
  const pts: THREE.Vector2[] = []
  const n = 6
  for (let i = 0; i <= n; i++) {
    const a = -Math.PI / 2 + (i / n) * (Math.PI / 2)
    pts.push(V2(Math.cos(a) * r1, -len + Math.sin(a) * r1))
  }
  for (let i = 1; i <= n; i++) {
    const a = (i / n) * (Math.PI / 2)
    pts.push(V2(Math.cos(a) * r0, Math.sin(a) * r0))
  }
  return new THREE.LatheGeometry(pts, seg)
}

// profil lathe halus dari titik-titik kontrol [jari-jari, tinggi] (bawah -> atas), kedua ujung tertutup
function lathe(ctrl: [number, number][], seg = 20, closeBottom = true, closeTop = true, div = 3) {
  // urutan bawah -> atas supaya normal menghadap keluar
  if (ctrl[0][1] > ctrl[ctrl.length - 1][1]) {
    ctrl = [...ctrl].reverse()
    ;[closeBottom, closeTop] = [closeTop, closeBottom]
  }
  const curve = new THREE.SplineCurve(ctrl.map(([r, y]) => new THREE.Vector2(r, y)))
  const pts = curve.getPoints(ctrl.length * div).map((p) => V2(p.x, p.y))
  if (closeBottom) pts.unshift(V2(0, ctrl[0][1]))
  if (closeTop) pts.push(V2(0, ctrl[ctrl.length - 1][1]))
  return new THREE.LatheGeometry(pts, seg)
}

// kepala: bola yang dagunya sedikit meruncing, pipi agak penuh, belakang kepala bulat
function headShape(v: THREE.Vector3) {
  const r = v.length()
  const x = v.x / r
  let y = v.y / r
  const z = v.z / r
  let k = 1
  if (y < 0) k = 1 - 0.17 * y * y // dagu
  const cheek = 1 + 0.06 * Math.exp(-((y + 0.3) ** 2) / 0.06) * Math.max(0, z)
  y *= 1.03
  v.set(x * k * cheek * r, y * r, (z < 0 ? z * 1.04 : z) * k * r)
}
// kepala tokoh utama: pipi bulat penuh, dagu kecil yang lembut, dahi sedikit lebih lebar (wajah manis)
function headSoft(v: THREE.Vector3) {
  const r = v.length()
  const x = v.x / r
  let y = v.y / r
  const z = v.z / r
  let k = 1
  // Fase 2: dagu membulat (dulu 0.15y²+0.06y⁴ → rahang bersudut "V" dari depan), pipi lebih penuh
  if (y < 0) k = 1 - 0.08 * y * y - 0.03 * y * y * y * y
  const cheek = 1 + 0.1 * Math.exp(-((y + 0.3) ** 2) / 0.09) * Math.max(0, z * 0.6 + 0.4)
  y *= y < 0 ? 0.86 : 0.99 // wajah lebih pendek: dagu naik, fitur wajah mengisi wajah
  v.set(x * k * cheek * r, y * r, (z < 0 ? z * 1.03 : z * 0.97) * k * r)
}
function deform(g: THREE.BufferGeometry, fn: (v: THREE.Vector3) => void) {
  const p = g.attributes.position as THREE.BufferAttribute
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    fn(v)
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

// arah di kepala: theta dari ubun-ubun, az = 0 menghadap depan (+z)
const dirOn = (az: number, th: number) => new THREE.Vector3(Math.sin(th) * Math.sin(az), Math.cos(th), Math.sin(th) * Math.cos(az))

// gumpalan rambut: tetes air pipih yang "tumbuh" dari kulit kepala lalu menjuntai mengikuti lengkung kepala
const clumpHi = new THREE.SphereGeometry(1, 14, 12) // grafik-ringan: dulu 18x16 (−42% segitiga)
const clumpLo = new THREE.SphereGeometry(1, 11, 9)
let clumpBase = clumpHi
function clump(az: number, th: number, len: number, wid: number, thick: number, out = 0.06, twist = 0, wave = 0, tip = 0.75) {
  const n = dirOn(az, th).normalize()
  const down = new THREE.Vector3(0, -1, 0)
  let t = down.clone().sub(n.clone().multiplyScalar(down.dot(n)))
  if (t.lengthSq() < 1e-4) t = new THREE.Vector3(Math.sin(az), 0, Math.cos(az))
  t.normalize()
  // sedikit melengkung keluar supaya ujungnya tidak masuk ke kepala
  // y lokal = ke arah pangkal (naik); gumpalan memanjang ke -y lokal = turun menjuntai, sedikit menjauh dari kulit
  const yAxis = t.clone().multiplyScalar(-1).add(n.clone().multiplyScalar(-out)).normalize()
  const zAxis = n.clone().sub(yAxis.clone().multiplyScalar(n.dot(yAxis))).normalize()
  const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis)
  const g = clumpBase.clone()
  // ujung meruncing ke bawah (tetes air)
  deform(g, (v) => {
    const f = v.y < 0 ? 1 - tip * Math.pow(-v.y, 1.3) : 1
    v.set(v.x * f, v.y, v.z * f)
  })
  g.scale(wid, len / 2, thick)
  g.translate(0, -len / 2 + wid * 0.25, 0)
  // ikal bergelombang: ayun ke samping sepanjang helai, makin besar ke ujung
  if (wave) deform(g, (v) => (v.x += wave * Math.sin(-v.y * 7.5) * Math.min(1, -v.y / len + 0.2)))
  if (twist) g.rotateY(twist)
  const m = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis)
  g.applyMatrix4(m)
  g.translate(n.x * 1.0, n.y * 1.0, n.z * 1.0)
  return g
}

// Rambut hero (iter5): satu cangkang tertutup yang mulus, bukan tumpukan gumpalan. Tiap helai besar hanyalah
// gelombang lembut di permukaan yang sama, jadi poni mengilap rata dan ujungnya membulat rapi (konsep #3).
//  edges = batas antar-helai (az), tips = tinggi ujung tiap helai, prof = profil [jari-jari, tinggi] dari
//  ubun-ubun ke bawah. Satuan = jari-jari kepala, titik asal = pusat kepala.
function hairShell(o: { edges: number[]; tips: number[]; prof: [number, number][]; notch: number; bulge: number; thick: number; seg: number; rows: number; zk: number; pow: number; sink?: number; tuck?: number }) {
  const curve = new THREE.SplineCurve(o.prof.map(([r, y]) => new THREE.Vector2(r, y)))
  const table = curve.getPoints(80)
  // posisi di profil (0..80) saat tingginya = y
  const find = (y: number) => {
    for (let i = 1; i < table.length; i++) if (table[i].y <= y) return i - 1 + (table[i - 1].y - y) / Math.max(1e-5, table[i - 1].y - table[i].y)
    return table.length - 1
  }
  const L = o.tips.length
  const cols = L * o.seg + 1
  const W = o.rows + 1
  const outer: number[] = []
  const inner: number[] = []
  const uv: number[] = []
  for (let i = 0; i < cols; i++) {
    const l = Math.min(L - 1, Math.floor(i / o.seg))
    const u = ((i - l * o.seg) / o.seg) * 2 - 1
    const az = THREE.MathUtils.lerp(o.edges[l], o.edges[l + 1], (u + 1) / 2)
    const nb = o.tips[u < 0 ? Math.max(0, l - 1) : Math.min(L - 1, l + 1)]
    const sideY = Math.max(o.tips[l], nb) + o.notch
    const hem = THREE.MathUtils.lerp(o.tips[l], sideY, Math.pow(Math.abs(u), o.pow))
    // sisi poni menyelam ke bawah tirai bob, jadi tidak ada tepi (garis) melintang di samping kepala
    const under = o.sink ? 1 - o.sink * THREE.MathUtils.smoothstep(Math.abs(az), Math.abs(o.edges[L]) - 0.42, Math.abs(o.edges[L])) : 1
    const end = find(hem)
    for (let j = 0; j < W; j++) {
      const t = j / o.rows
      const at = end * t
      const k = Math.min(table.length - 2, Math.floor(at))
      const r0 = THREE.MathUtils.lerp(table[k].x, table[k + 1].x, at - k) * under
      const y = THREE.MathUtils.lerp(table[k].y, table[k + 1].y, at - k) * (j < o.rows ? under : 1)
      // tepi depan tirai bob menyelip ke bawah poni di ubun-ubun
      const tuck = o.tuck ? 1 - o.tuck * (1 - THREE.MathUtils.smoothstep(Math.min(i, cols - 1 - i) / o.seg, 0, 1.2)) * (1 - THREE.MathUtils.smoothstep(t, 0.4, 0.62)) : 1
      const wave = o.bulge * (1 - Math.pow(Math.abs(u), 3) * 1.6) * THREE.MathUtils.smoothstep(t, 0.18, 0.75)
      const r = (r0 + wave) * tuck
      const ri = Math.max(0, r0 - o.thick * (1 - 0.35 * t)) * tuck
      outer.push(Math.sin(az) * r, y * tuck, Math.cos(az) * r * o.zk)
      inner.push(Math.sin(az) * ri, y + (j === 0 ? -o.thick : o.thick * 0.3 * t), Math.cos(az) * ri * o.zk)
      uv.push((l + (u + 1) / 2) / 4, (y + 1.2) / 2.4)
    }
  }
  const N = cols * W
  const idx: number[] = []
  const quad = (a: number, b: number, d: number, e: number) => idx.push(a, d, b, b, d, e) // a kiri-atas, b kanan-atas, d kiri-bawah, e kanan-bawah (dilihat dari luar)
  for (let i = 0; i < cols - 1; i++) {
    for (let j = 0; j < o.rows; j++) {
      const a = i * W + j
      quad(a, a + W, a + 1, a + W + 1)
      quad(N + a + W, N + a, N + a + W + 1, N + a + 1)
    }
    const h = i * W + o.rows
    quad(h, h + W, N + h, N + h + W) // bibir bawah
  }
  // sisi kiri & kanan
  for (let j = 0; j < o.rows; j++) {
    quad(N + j, j, N + j + 1, j + 1)
    const e = (cols - 1) * W + j
    quad(e, N + e, e + 1, N + e + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([...outer, ...inner], 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute([...uv, ...uv], 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// ---------------------------------------------------------------------------
// Desain

// Proporsi boneka ala game "desa nyaman": kepala besar bulat (±42% tinggi), badan mungil empuk,
// kaki pendek bersepatu bulat, tangan "sarung tangan" yang membulat. Semua angka dalam pecahan H.
interface Body {
  head: number // jari-jari kepala
  chest: number
  waist: number
  pelvis: number
  arm: number
  leg: number
  legLen: number // pinggul → mata kaki
  torso: number // pinggang → bahu
  hunch: number
}
const BODY: Record<Build, Body> = {
  girl: { head: 0.215, chest: 0.118, waist: 0.112, pelvis: 0.118, arm: 0.04, leg: 0.05, legLen: 0.2, torso: 0.17, hunch: 0 },
  boy: { head: 0.205, chest: 0.13, waist: 0.124, pelvis: 0.122, arm: 0.043, leg: 0.053, legLen: 0.21, torso: 0.18, hunch: 0 },
  kid: { head: 0.23, chest: 0.124, waist: 0.13, pelvis: 0.124, arm: 0.042, leg: 0.052, legLen: 0.185, torso: 0.165, hunch: 0 },
  stout: { head: 0.195, chest: 0.152, waist: 0.168, pelvis: 0.148, arm: 0.048, leg: 0.058, legLen: 0.2, torso: 0.19, hunch: 0 },
  elder: { head: 0.2, chest: 0.124, waist: 0.128, pelvis: 0.122, arm: 0.041, leg: 0.05, legLen: 0.2, torso: 0.18, hunch: 0.17 },
}

type Mat = 'lace' | 'skirt' | 'frill' | 'gem' | 'pearl' | 'bodice' | 'skin' | 'hair' | 'hairD' | 'top' | 'bottom' | 'shoes' | 'accent' | 'white' | 'apron' | 'hat' | 'hatBand' | 'beard' | 'item' | 'leaf'
interface Part {
  g: THREE.BufferGeometry
  m: Mat
  ink?: boolean
}
type Joint = 'hips' | 'skirt' | 'torso' | 'head' | 'hairBack' | 'shL' | 'shR' | 'elL' | 'elR' | 'thL' | 'thR' | 'knL' | 'knR'
interface Plan {
  H: number
  rH: number
  hipY: number
  parts: Record<Joint, Part[]>
  pos: Record<Joint, [number, number, number]>
  parent: Record<Joint, Joint | 'root'>
  hand: [number, number, number] // letak tangan kanan di grup elR
  faceGeo: THREE.BufferGeometry
}

function defaultRig(look: Look): Rig {
  return look.dress ? { build: 'girl', height: 1.34, lashes: true } : { build: 'boy', height: 1.4 }
}

// kunci BENTUK (tanpa warna): gaya rambut, gaun, aksesori, rig, siluet gaun lemari (Fase 5b)
const shapeKey = (look: Look, rig: Rig) => JSON.stringify([look.hairStyle, look.dress, look.acc, rig, look.gown ?? ''])
const planCache = new Map<string, Plan>()
function plan(look: Look, rig: Rig): Plan {
  const key = shapeKey(look, rig)
  const hit = planCache.get(key)
  if (hit) return hit
  const H = rig.height ?? 1.32
  const B = BODY[rig.build ?? (look.dress ? 'girl' : 'boy')]
  const acc = look.acc ?? []
  const princess = !!rig.princess
  // warga: geometri lebih ringan (tokoh utama tetap halus karena sering dilihat dari dekat)
  const hero = !!rig.hero
  clumpBase = hero ? clumpHi : clumpLo
  const HS = hero ? [28, 20] : [22, 15] // grafik-ringan: dulu [36,26]/[26,18]; hull garis tepi ikut turun
  const rH = B.head * H // jari-jari kepala
  const ankle = 0.045 * H
  const legLen = B.legLen * H
  const hipY = ankle + legLen + 0.02 * H
  const T = B.torso * H // pinggang → bahu
  const neckLen = 0.012 * H
  const rC = B.chest * H
  const rW = B.waist * H
  const rP = B.pelvis * H
  const rA = B.arm * H * (princess ? 1.06 : 1)
  const rL = B.leg * H
  const tl = legLen * 0.5
  const sl = legLen * 0.5
  const ua = 0.095 * H
  const fa = 0.075 * H
  const W0 = 0.03 * H // pinggang di atas sendi pinggul
  const P: Record<Joint, Part[]> = { hips: [], skirt: [], torso: [], head: [], hairBack: [], shL: [], shR: [], elL: [], elR: [], thL: [], thR: [], knL: [], knR: [] }
  const flat = (g: THREE.BufferGeometry, k = 0.8) => g.scale(1, 1, k)

  // --- panggul / celana: mangkuk bulat
  const pants = lathe([[rP * 0.55, -0.07 * H], [rP * 0.95, -0.045 * H], [rP, 0], [rW * 1.0, W0 + 0.01 * H], [rW * 0.97, W0 + 0.03 * H]], 24)
  P.hips.push({ g: flat(pants, 0.86), m: look.dress ? 'skin' : 'bottom', ink: !look.dress })
  const picnic = princess && look.gown === 'picnic'
  if (look.dress && picnic) {
    // Fase 5b Gaun Piknik: siluet baru selutut — rok A mengembang dengan lipatan lembut + satu renda di tepi,
    // pita pinggang dengan simpul samping (bukan simpul besar belakang), kaus kaki putih terlihat di bawahnya.
    const len = hipY * 0.6
    const skirt = lathe([[rW * 1.02, W0 + 0.03 * H], [rW * 1.12, W0], [rP * 1.3, -0.04 * H], [rP * 1.62, -len * 0.62], [rP * 1.8, -len + 0.012 * H], [rP * 1.82, -len]], LITE ? 32 : 44, false, false, 3)
    const fold = (v: THREE.Vector3) => {
      const t = THREE.MathUtils.clamp(-v.y / len, 0, 1.05)
      const k = 1 + 0.08 * (1 - 2 * Math.pow(Math.abs(Math.sin(Math.atan2(v.x, v.z) * 4 + 0.3)), 0.7)) * t
      v.x *= k
      v.z *= k
    }
    deform(skirt, fold)
    const suv = skirt.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < suv.count; i++) suv.setX(i, suv.getX(i) * 8)
    P.skirt.push({ g: flat(skirt, 0.92), m: 'skirt', ink: true })
    const ruffle = laceBand([[rP * 1.98, -len - 0.006 * H], [rP * 1.9, -len + 0.022 * H], [rP * 1.78, -len + 0.05 * H]], 22, LITE ? 44 : 88)
    deform(ruffle, fold)
    P.skirt.push({ g: flat(ruffle, 0.92), m: 'lace' })
    const sash = new THREE.TorusGeometry(rW * 1.1, rW * 0.1, 8, 36)
    sash.rotateX(Math.PI / 2)
    sash.scale(1, 1, 0.88)
    sash.translate(0, W0 + 0.015 * H, 0)
    P.hips.push({ g: sash, m: 'accent', ink: true })
    for (const sd of [-1, 1]) {
      const loop = new THREE.SphereGeometry(1, 12, 8)
      loop.scale(rW * 0.3, rW * 0.2, rW * 0.1)
      loop.rotateZ(sd * 0.4)
      loop.translate(rW * 0.55 + sd * rW * 0.24, W0 + 0.02 * H, rW * 0.86)
      P.hips.push({ g: loop, m: 'accent', ink: true })
    }
  } else if (look.dress && princess) {
    // gaun putri: lonceng sampai mata kaki, berlipat lembut, dua lapis tule di bawah
    const floor = hipY - ankle * 0.7
    const gown = lathe([[rW * 1.02, W0 + 0.03 * H], [rW * 1.14, W0], [rP * 1.35, -0.04 * H], [rP * 1.75, -floor * 0.55], [rP * 2.05, -floor + 0.03 * H], [rP * 2.1, -floor]], LITE ? 40 : 56, false, false, 3)
    // lipatan kain dipakai bersama oleh rok & rendanya, jadi renda tidak pernah menembus lipatan
    const fold = (v: THREE.Vector3) => {
      const t = THREE.MathUtils.clamp(-v.y / floor, 0, 1.05)
      const a = Math.atan2(v.x, v.z)
      const k = 1 + 0.07 * (1 - 2 * Math.pow(Math.abs(Math.sin(a * 5 + 0.4)), 0.7)) * t
      v.x *= k
      v.z *= k
    }
    deform(gown, fold)
    const guv = gown.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < guv.count; i++) guv.setX(i, guv.getX(i) * 10) // satu ulangan = satu lipatan
    P.skirt.push({ g: flat(gown, 0.92), m: 'skirt', ink: true })
    // dua tingkat renda bergelombang di tepi bawah, satu garis renda tipis di tengah rok
    for (const [y0, y1, r0, r1, n] of [
      [-0.008, 0.05, 2.36, 2.08, 30],
      [0.034, 0.092, 2.24, 1.97, 28],
    ]) {
      const ruffle = laceBand([[rP * r0, -floor + y0 * H], [rP * (r0 * 0.6 + r1 * 0.4), -floor + (y0 * 0.6 + y1 * 0.4) * H], [rP * r1, -floor + y1 * H]], n, LITE ? 60 : 120)
      deform(ruffle, (v) => {
        fold(v)
        const t = THREE.MathUtils.clamp(((y1 - y0) * H - (v.y + floor - y0 * H)) / ((y1 - y0) * H), 0, 1)
        const k = 1 + 0.02 * Math.sin(Math.atan2(v.x, v.z) * n) * t
        v.x *= k
        v.z *= k
      })
      P.skirt.push({ g: flat(ruffle, 0.92), m: 'lace' })
    }
    // pita pinggang + simpul besar di belakang
    const sash = new THREE.TorusGeometry(rW * 1.1, rW * 0.12, 8, 36)
    sash.rotateX(Math.PI / 2)
    sash.scale(1, 1, 0.88)
    sash.translate(0, W0 + 0.015 * H, 0)
    P.hips.push({ g: sash, m: 'accent', ink: true })
    for (const sd of [-1, 1]) {
      const loop = new THREE.SphereGeometry(1, 14, 10)
      loop.scale(rW * 0.48, rW * 0.3, rW * 0.15)
      loop.rotateZ(sd * 0.35)
      loop.translate(sd * rW * 0.4, W0 + 0.02 * H, -rW * 1.0)
      P.hips.push({ g: loop, m: 'accent', ink: true })
      const tail = taper(rW * 0.12, rW * 0.09, 0.09 * H, 6)
      tail.scale(1.5, 1, 0.45)
      tail.rotateZ(sd * 0.18)
      tail.translate(sd * rW * 0.12, W0, -rW * 1.02)
      P.hips.push({ g: tail, m: 'accent' })
    }
  } else if (look.dress) {
    const len = 0.16 * H
    const skirt = lathe([[rW * 1.02, W0 + 0.02 * H], [rW * 1.14, W0 - 0.01 * H], [rP * 1.35, -0.05 * H], [rP * 1.6, -len + 0.025 * H], [rP * 1.64, -len]], 28, false, false)
    deform(skirt, (v) => {
      const a = Math.atan2(v.x, v.z)
      const t = THREE.MathUtils.clamp(-v.y / len, 0, 1)
      const k = 1 + 0.035 * Math.sin(a * 9) * t
      v.x *= k
      v.z *= k
    })
    P.skirt.push({ g: flat(skirt, 0.9), m: 'skirt', ink: true })
  }
  // --- badan: telur empuk (perut sedikit lebih lebar), titik putar di pinggang
  const belly = rig.build === 'stout' ? 1.08 : 1.02
  const shirt = lathe([[rW * 1.0, -0.03 * H], [rW * belly * 1.04, 0.025 * H], [rC * belly, T * 0.45], [rC, T * 0.72], [rC * 0.86, T * 0.9], [rC * 0.52, T], [rH * 0.3, T + 0.006 * H]], 26, true, true)
  P.torso.push({ g: flat(shirt, 0.84), m: 'top', ink: true })
  // kerah bulat + kancing kecil di depan (bukan putri)
  if (!princess && rig.build !== 'stout') {
    const collar = new THREE.TorusGeometry(rC * 0.5, rC * 0.075, 6, 24)
    collar.rotateX(Math.PI / 2 + 0.25)
    collar.scale(1, 1, 0.85)
    collar.translate(0, T - 0.004 * H, 0.008 * H)
    P.torso.push({ g: collar, m: look.dress ? 'white' : 'accent', ink: true })
    for (let i = 0; i < 2; i++) {
      const btn = new THREE.SphereGeometry(rC * 0.06, 8, 6)
      btn.scale(1, 1, 0.5)
      btn.translate(0, T * (0.62 - i * 0.22), rC * 0.84 * (i ? 1.02 : 1))
      P.torso.push({ g: btn, m: 'accent' })
    }
  }
  if (princess) {
    // korset dengan garis leher hati
    const bod = lathe([[rW * 1.06, -0.03 * H], [rW * 1.08, 0.025 * H], [rC * 1.04, T * 0.5], [rC * 1.04, T * 0.74]], 30, true, false)
    deform(bod, (v) => {
      if (v.y > T * 0.62) {
        const a = Math.atan2(v.x, v.z)
        const front = Math.max(0, Math.cos(a))
        const heart = Math.abs(Math.sin(a * 2.2))
        v.y -= front * (0.025 * H * (1 - heart) + 0.004 * H)
      }
    })
    P.torso.push({ g: flat(bod, 0.86), m: 'bodice', ink: true })
    const neckLace = laceBand([[rC * 1.1, T * 0.76], [rC * 0.98, T * 0.88], [rC * 0.5, T * 1.02]], 16, 64)
    P.torso.push({ g: flat(neckLace, 0.9), m: 'lace' })
  }
  // leher pendek
  const neck = taper(rH * 0.26, rH * 0.28, neckLen + 0.02 * H, 12)
  neck.translate(0, T + neckLen + 0.008 * H, 0)
  P.torso.push({ g: neck, m: 'skin' })
  // --- kepala
  const hs = princess ? headSoft : headShape
  const head = deform(new THREE.SphereGeometry(1, HS[0], HS[1]), hs)
  head.scale(rH, rH, rH)
  head.translate(0, rH * 0.95, 0)
  P.head.push({ g: head, m: 'skin', ink: true })
  for (const sd of [-1, 1]) {
    const ear = new THREE.SphereGeometry(1, 10, 8)
    ear.scale(rH * 0.16, rH * 0.24, rH * 0.12)
    ear.translate(sd * rH * 0.97, rH * 0.9, -rH * 0.02)
    P.head.push({ g: ear, m: 'skin' })
  }
  // topeng wajah: irisan bola di depan kepala, bentuknya sama dengan kepala
  const faceGeo = deform(new THREE.SphereGeometry(1.004, HS[0], HS[1], Math.PI / 2 - 0.95, 1.9, 0.95, 1.3), hs)
  faceGeo.scale(rH, rH, rH)
  faceGeo.translate(0, rH * 0.95, 0)
  // --- rambut (koordinat satuan kepala, lalu diskala)
  const hair: Part[] = []
  const back: Part[] = []
  const toHead = (g: THREE.BufferGeometry, s = 1) => {
    g.scale(rH * s, rH * s, rH * s)
    g.translate(0, rH * 0.95, 0)
    return g
  }
  const style = look.hairStyle
  if (style === 'princess') {
    // kulit kepala berambut di bawah cangkang (hanya mengintip di sela poni)
    hair.push({ g: toHead(deform(new THREE.SphereGeometry(1.03, 24, 8, 0, Math.PI * 2, 0, 1.15), hs)), m: 'hair' })
  } else if (style !== 'chef' && style !== 'hijab') {
    // tudung dasar: ubun-ubun sampai dahi, dan bagian belakang sampai tengkuk
    const capTop = deform(new THREE.SphereGeometry(1.06, 30, 14, 0, Math.PI * 2, 0, style === 'cap' ? 1.3 : 1.15), hs)
    hair.push({ g: toHead(capTop), m: 'hair', ink: true })
    const capBack = deform(new THREE.SphereGeometry(1.05, 24, 11, Math.PI - 0.12, Math.PI + 0.24, 1.05, style === 'short' || style === 'cap' ? 0.95 : 1.25), hs)
    hair.push({ g: toHead(capBack), m: 'hair', ink: true })
  }
  if (style === 'long') {
    // poni lembut menyamping
    const bangs: [number, number, number][] = [
      [-0.62, 0.55, 0.34],
      [-0.32, 0.6, 0.38],
      [-0.02, 0.58, 0.36],
      [0.28, 0.52, 0.33],
      [0.58, 0.47, 0.3],
    ]
    for (const [az, len, wid] of bangs) hair.push({ g: toHead(clump(az, 0.62, len, wid, 0.12, 0.12, -az * 0.3)), m: 'hair', ink: true })
    // rambut samping jatuh melewati pipi
    for (const sd of [-1, 1]) hair.push({ g: toHead(clump(sd * 1.3, 1.05, 0.95, 0.26, 0.14, -0.05)), m: 'hair', ink: true })
    // rambut belakang panjang (bergoyang)
    for (let i = 0; i < 7; i++) {
      const az = Math.PI + (i - 3) * 0.24
      back.push({ g: toHead(clump(az, 1.2, 1.9 + (i % 2) * 0.2, 0.36, 0.2, 0.0)), m: i % 2 ? 'hairD' : 'hair', ink: true })
    }
  } else if (style === 'princess') {
    // konsep #3: bob cokelat mengilap. Poni tujuh helai lebar yang menyibak ke pelipis, berhenti tepat di
    // atas mata; tirai bob mulus mengelilingi kepala sampai bawah dagu, ujungnya membulat.
    const bangs = hairShell({
      edges: [-1.22, -0.9, -0.56, -0.22, 0.1, 0.44, 0.82, 1.22],
      tips: [-0.36, 0.11, 0.26, 0.31, 0.26, 0.15, -0.34], // Fase 2: poni sedikit naik → alis & mata terlihat dari kamera atas
      prof: [[0.02, 1.15], [0.42, 1.09], [0.8, 0.88], [1.04, 0.56], [1.14, 0.22], [1.15, -0.1], [1.13, -0.5]],
      notch: 0.15,
      bulge: 0.03,
      thick: 0.07,
      seg: LITE ? 4 : 5,
      rows: LITE ? 8 : 9,
      zk: 0.95,
      pow: 1.7,
      sink: 0.15,
    })
    hair.push({ g: toHead(bangs), m: 'hair', ink: true })
    // Fase 2 (A1): bob MEMBULAT dengan ujung MASUK (konsep #3). Dulu profilnya terus melebar sampai bawah
    // bahu (tirai lurus berujung kotak). Sekarang paling lebar di pipi, lalu melengkung ke dalam dan berhenti
    // sedikit di bawah dagu; helai lebih sedikit & sela lebih dangkal → satu massa bulat, ujungnya membulat.
    const n = 12
    const a0 = 0.76
    const edges = Array.from({ length: n + 1 }, (_, i) => a0 + (i / n) * (Math.PI * 2 - a0 * 2) + (i > 0 && i < n ? Math.sin(i * 2.3) * 0.04 : 0))
    const tips = Array.from({ length: n }, (_, i) => -0.9 + Math.sin(i * 1.9 + 0.6) * 0.035 + (i === 0 || i === n - 1 ? 0.14 : 0))
    const bob = hairShell({
      edges,
      tips,
      prof: [[0.02, 1.12], [0.4, 1.07], [0.78, 0.87], [1.03, 0.55], [1.16, 0.17], [1.21, -0.18], [1.2, -0.48], [1.13, -0.74], [1.0, -0.9], [0.86, -0.98]],
      notch: 0.09,
      bulge: 0.04,
      thick: 0.09,
      seg: 4,
      rows: LITE ? 8 : 9,
      zk: 1.0,
      pow: 2.4,
      tuck: 0.17,
    })
    // bob berputar di pusat kepala (bandul): saat berayun tetap menutup ubun-ubun
    bob.scale(rH, rH, rH)
    back.push({ g: bob, m: 'hair', ink: true })
  } else if (style === 'short') {
    // acak-acakan: poni pendek & jumput ke segala arah
    const front: [number, number][] = [
      [-0.55, 0.36],
      [-0.25, 0.42],
      [0.08, 0.4],
      [0.38, 0.38],
      [0.68, 0.32],
    ]
    for (const [az, len] of front) hair.push({ g: toHead(clump(az, 0.66, len, 0.3, 0.14, 0.2, az)), m: 'hair', ink: true })
    for (let i = 0; i < 9; i++) {
      const az = (i / 9) * Math.PI * 2 + 0.35
      if (Math.cos(az) > 0.1) continue // jangan menutupi wajah
      hair.push({ g: toHead(clump(az, 0.75 + (i % 3) * 0.18, 0.5, 0.32, 0.17, 0.35)), m: i % 3 ? 'hair' : 'hairD', ink: true })
    }
    for (const sd of [-1, 1]) hair.push({ g: toHead(clump(sd * 1.35, 1.05, 0.45, 0.22, 0.12, 0.1)), m: 'hair' })
  } else if (style === 'bun') {
    for (const [az, len] of [[-0.45, 0.4], [0.45, 0.4]] as [number, number][]) hair.push({ g: toHead(clump(az, 0.62, len, 0.5, 0.12, 0.25, az * 0.8)), m: 'hair', ink: true })
    const bun = new THREE.SphereGeometry(0.36, 16, 12)
    bun.translate(0, 0, 0)
    const at = dirOn(Math.PI, 0.55).multiplyScalar(1.12)
    bun.translate(at.x, at.y, at.z)
    hair.push({ g: toHead(bun), m: 'hair', ink: true })
    for (const sd of [-1, 1]) hair.push({ g: toHead(clump(sd * 1.3, 1.02, 0.5, 0.22, 0.12, 0.1)), m: 'hairD' })
  } else if (style === 'cap') {
    // uban di samping + topi caping/petani
    for (const sd of [-1, 1]) hair.push({ g: toHead(clump(sd * 1.4, 1.2, 0.42, 0.3, 0.16, 0.2)), m: 'hair' })
  } else if (style === 'hijab') {
    const cover = deform(new THREE.SphereGeometry(1.1, 32, 20, Math.PI / 2 + 0.85, Math.PI * 2 - 1.7, 0, Math.PI * 0.78), headShape)
    hair.push({ g: toHead(cover), m: 'hair', ink: true })
    const drape = lathe([[rH * 0.5, 0], [rH * 1.0, -rH * 0.3], [rH * 1.45, -rH * 0.75]], 24, false, false)
    drape.translate(0, rH * 0.1, 0)
    hair.push({ g: drape, m: 'hair', ink: true })
  }
  P.head.push(...hair)
  P.hairBack.push(...back)
  // topi koki
  if (style === 'chef') {
    const nape = deform(new THREE.SphereGeometry(1.04, 24, 10, Math.PI - 0.3, Math.PI + 0.6, 1.0, 0.95), headShape)
    P.head.push({ g: toHead(nape), m: 'hair', ink: true })
    const capTop = deform(new THREE.SphereGeometry(1.05, 28, 12, 0, Math.PI * 2, 0, 1.1), headShape)
    P.head.push({ g: toHead(capTop), m: 'hair' })
    const band = new THREE.CylinderGeometry(1.02, 1.04, 0.42, 28, 1, true)
    band.translate(0, 0.8, 0)
    P.head.push({ g: toHead(band), m: 'white', ink: true })
    for (const [x, y, z, r] of [[0, 1.33, 0, 0.62], [-0.48, 1.18, 0.1, 0.5], [0.48, 1.18, 0.1, 0.5], [0, 1.18, -0.45, 0.5], [0, 1.16, 0.42, 0.48]]) {
      const puff = new THREE.SphereGeometry(r, 16, 12)
      puff.translate(x, y, z)
      P.head.push({ g: toHead(puff), m: 'white', ink: true })
    }
  }
  // topi petani (Kakek Laut)
  if (style === 'cap') {
    const brim = lathe([[1.78, 0.2], [1.75, 0.22], [1.55, 0.3], [0.95, 0.42]], 30, false, false)
    P.head.push({ g: toHead(brim), m: 'hat', ink: true })
    const crown = lathe([[1.0, 0.4], [0.98, 0.7], [0.8, 0.95], [0.4, 1.02]], 26, false, true)
    P.head.push({ g: toHead(crown), m: 'hat', ink: true })
    const bandG = new THREE.CylinderGeometry(1.0, 1.0, 0.12, 26, 1, true)
    bandG.translate(0, 0.5, 0)
    P.head.push({ g: toHead(bandG, 1.005), m: 'hatBand' })
  }
  // jenggot putih lebat
  if (rig.beard === 'full') {
    const beard = deform(new THREE.SphereGeometry(0.5, 18, 14), (v) => {
      const w = 1 + 0.08 * Math.sin(v.x * 18) * Math.cos(v.y * 14)
      v.multiplyScalar(w)
    })
    beard.scale(1.15, 0.9, 0.6)
    beard.translate(0, -0.55, 0.62)
    P.head.push({ g: toHead(beard), m: 'beard', ink: true })
  }
  // pita kecil dengan simpul & dua ekor
  if (acc.includes('ribbon')) {
    const at = dirOn(Math.PI, 0.72).multiplyScalar(1.12)
    for (const sd of [-1, 1]) {
      const loop = new THREE.SphereGeometry(1, 12, 10)
      loop.scale(0.24, 0.15, 0.08)
      loop.rotateZ(sd * 0.35)
      loop.translate(sd * 0.2, 0.02, 0)
      loop.rotateX(-0.5)
      loop.translate(at.x, at.y, at.z)
      P.head.push({ g: toHead(loop), m: 'accent', ink: true })
      const tail = taper(0.05, 0.035, 0.3, 6)
      tail.scale(1.2, 1, 0.5)
      tail.rotateZ(sd * 0.3)
      tail.translate(sd * 0.06, -0.02, -0.05)
      tail.rotateX(-0.5)
      tail.translate(at.x, at.y, at.z)
      P.head.push({ g: toHead(tail), m: 'accent' })
    }
    const knot = new THREE.SphereGeometry(0.075, 10, 8)
    knot.translate(at.x, at.y, at.z + 0.0)
    P.head.push({ g: toHead(knot), m: 'accent' })
  }
  // tiara emas: pita melengkung di atas poni, lima puncak berujung mutiara, permata merah muda di tengah
  if (acc.includes('tiara')) {
    const tr = 0.83 // jari-jari & tinggi lingkar tiara di permukaan poni
    const ty = 0.9
    const band = new THREE.TorusGeometry(tr, 0.05, 6, 28, 1.9)
    band.rotateZ(Math.PI / 2 - 0.95)
    band.rotateX(Math.PI / 2)
    band.translate(0, ty, 0)
    P.head.push({ g: toHead(band), m: 'accent', ink: true })
    for (let i = -2; i <= 2; i++) {
      const az = i * 0.4
      const n = new THREE.Vector3(Math.sin(az) * tr, ty, Math.cos(az) * tr)
      const hgt = i === 0 ? 0.36 : Math.abs(i) === 1 ? 0.27 : 0.2
      const spike = new THREE.ConeGeometry(0.1, hgt, 8)
      spike.translate(0, hgt / 2, 0)
      // condong sedikit keluar mengikuti kepala
      spike.rotateX(0.35)
      spike.rotateY(az)
      spike.translate(n.x, n.y, n.z)
      P.head.push({ g: toHead(spike), m: 'accent', ink: true })
      const tip = new THREE.SphereGeometry(i === 0 ? 0.095 : 0.072, 12, 10)
      const up = new THREE.Vector3(0, hgt + 0.02, 0).applyEuler(new THREE.Euler(0.35, az, 0, 'YXZ'))
      tip.translate(n.x + up.x, n.y + up.y, n.z + up.z)
      P.head.push({ g: toHead(tip), m: 'pearl' })
    }
    const gem = new THREE.OctahedronGeometry(0.125, 1)
    gem.scale(0.9, 1.2, 0.6)
    gem.translate(0, ty + 0.09, tr + 0.07)
    P.head.push({ g: toHead(gem), m: 'gem' })
  }
  // --- Fase 5b: aksesori kepala lemari (satu sekaligus, menggantikan tiara). Koordinat satuan kepala: pusat kepala
  // di (0,0,0), permukaan rambut bob ±1,15-1,2. Warna = look.item (Mat 'item'); daun = Mat 'leaf'.
  if (acc.includes('headband')) {
    const band = new THREE.TorusGeometry(1.16, 0.075, 8, 40, Math.PI)
    band.scale(1, 1, 0.9)
    band.rotateX(0.42)
    band.translate(0, -0.02, 0.02)
    P.head.push({ g: toHead(band), m: 'item', ink: true })
    // pita kecil di sisi kiri bando
    const at = new THREE.Vector3(-0.72, 0.86, 0.42)
    for (const sd of [-1, 1]) {
      const loop = new THREE.SphereGeometry(1, 12, 10)
      loop.scale(0.2, 0.13, 0.07)
      loop.rotateZ(sd * 0.35)
      loop.translate(sd * 0.17, 0, 0)
      loop.rotateY(-0.55)
      loop.rotateZ(0.55)
      loop.translate(at.x, at.y, at.z)
      P.head.push({ g: toHead(loop), m: 'item', ink: true })
    }
    const knot = new THREE.SphereGeometry(0.07, 10, 8)
    knot.translate(at.x, at.y, at.z + 0.02)
    P.head.push({ g: toHead(knot), m: 'pearl' })
  }
  if (acc.includes('clip')) {
    // jepit bintang di atas pelipis kanan (dua jepit kecil bertumpuk)
    const star = new THREE.Shape()
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 5
      const r = i % 2 ? 0.1 : 0.24
      if (i) star.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      else star.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    for (const [az, th, k] of [[0.62, 0.72, 1], [0.92, 0.95, 0.72]] as const) {
      const g = new THREE.ExtrudeGeometry(star, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 1 })
      g.translate(0, 0, -0.035)
      g.scale(k, k, 1)
      const n = dirOn(az, th)
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n))
      g.translate(n.x * 1.17, n.y * 1.17, n.z * 1.17)
      P.head.push({ g: toHead(g), m: 'item', ink: true })
    }
  }
  if (acc.includes('flowercrown')) {
    // mahkota bunga: 9 bunga kecil (kelopak bergantian warna item/krem) + daun, melingkar miring di atas poni
    const N = 9
    for (let i = 0; i < N; i++) {
      const az = (i / N) * Math.PI * 2
      const n = dirOn(az, 0.62 + 0.12 * Math.cos(az)) // depan sedikit lebih rendah (di atas poni)
      const c = n.clone().multiplyScalar(1.17)
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n)
      const r = i % 3 === 0 ? 0.13 : 0.105
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + i
        const petal = new THREE.SphereGeometry(1, 8, 6)
        petal.scale(r * 0.62, r * 0.62, r * 0.3)
        petal.translate(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72, 0)
        petal.applyQuaternion(q)
        petal.translate(c.x, c.y, c.z)
        P.head.push({ g: toHead(petal), m: i % 2 ? 'pearl' : 'item', ink: k === 0 })
      }
      const mid = new THREE.SphereGeometry(r * 0.38, 8, 6)
      mid.applyQuaternion(q)
      mid.translate(c.x + n.x * 0.03, c.y + n.y * 0.03, c.z + n.z * 0.03)
      P.head.push({ g: toHead(mid), m: 'hat' })
      const b = az + Math.PI / N
      const ln = dirOn(b, 0.62 + 0.12 * Math.cos(b))
      const leaf = new THREE.SphereGeometry(1, 8, 6)
      leaf.scale(0.11, 0.045, 0.05)
      leaf.rotateY(b + Math.PI / 2)
      leaf.translate(ln.x * 1.15, ln.y * 1.15, ln.z * 1.15)
      P.head.push({ g: toHead(leaf), m: 'leaf' })
    }
  }
  if (acc.includes('strawhat')) {
    // topi jerami bertepi lebar, sedikit miring ke belakang supaya wajah & poni tetap terlihat; pita warna item
    const hat = (g: THREE.BufferGeometry) => {
      g.rotateX(-0.2)
      g.translate(0, 0.06, -0.06)
      return toHead(g)
    }
    P.head.push({ g: hat(lathe([[2.0, 0.5], [1.96, 0.55], [1.62, 0.6], [1.12, 0.66]], 36, false, false)), m: 'hat', ink: true })
    P.head.push({ g: hat(lathe([[1.15, 0.6], [1.13, 0.95], [1.0, 1.28], [0.55, 1.4], [0.02, 1.42]], 30, false, true)), m: 'hat', ink: true })
    const bandG = new THREE.CylinderGeometry(1.145, 1.15, 0.2, 30, 1, true)
    bandG.translate(0, 0.76, 0)
    P.head.push({ g: hat(bandG), m: 'item' })
    // simpul pita di sisi kanan
    for (const sd of [-1, 1]) {
      const tail = new THREE.SphereGeometry(1, 10, 8)
      tail.scale(0.22, 0.12, 0.06)
      tail.rotateZ(sd * 0.5)
      tail.translate(0.95 + sd * 0.0, 0.76 + sd * 0.1, 0.62)
      P.head.push({ g: hat(tail), m: 'item', ink: true })
    }
  }
  if (acc.includes('necklace')) {
    const ring = new THREE.TorusGeometry(rC * 0.5, rC * 0.035, 6, 28)
    ring.rotateX(Math.PI / 2 + 0.3)
    ring.translate(0, T - 0.002 * H, 0.004 * H)
    P.torso.push({ g: ring, m: 'pearl' })
    const pend = new THREE.SphereGeometry(rC * 0.09, 12, 10)
    pend.scale(1, 1.2, 0.7)
    pend.translate(0, T - rC * 0.2, rC * 0.62)
    P.torso.push({ g: pend, m: 'gem' })
  }
  // --- lengan (titik putar di bahu): tebal & lembut, tangan "sarung tangan" bulat
  const sx = rC * 0.86 + rA * 0.35
  const longSleeve = rig.build === 'elder' || look.hairStyle === 'chef'
  for (const [sh, el] of [['shL', 'elL'], ['shR', 'elR']] as const) {
    const upper = taper(rA, rA * 0.92, ua, 14)
    P[sh].push({ g: upper, m: longSleeve ? 'top' : 'skin', ink: true })
    if (princess) {
      const puff = deform(new THREE.SphereGeometry(rA * 1.85, 24, 10), (v) => {
        const a = Math.atan2(v.x, v.z)
        v.x *= 1 + 0.07 * Math.sin(a * 8)
        v.z *= 1 + 0.07 * Math.sin(a * 8)
      })
      puff.scale(1, 0.85, 1)
      puff.translate(0, -ua * 0.12, 0)
      P[sh].push({ g: puff, m: 'frill', ink: true })
      // ujung lengan: rumbai renda (dulu gelang emas)
      P[sh].push({ g: laceBand([[rA * 1.75, -ua * 0.86], [rA * 1.4, -ua * 0.62], [rA * 1.2, -ua * 0.4]], 10, 40), m: 'lace' })
    } else if (!longSleeve) {
      // lengan baju pendek menggembung sedikit
      const sleeve = lathe([[rA * 1.25, 0.012 * H], [rA * 1.45, -ua * 0.1], [rA * 1.42, -ua * 0.38], [rA * 1.3, -ua * 0.46]], 14, true, false)
      P[sh].push({ g: sleeve, m: 'top', ink: true })
    } else {
      const cuff = new THREE.TorusGeometry(rA * 0.98, rA * 0.18, 6, 16)
      cuff.rotateX(Math.PI / 2)
      cuff.translate(0, -fa * 0.85, 0)
      P[el].push({ g: cuff, m: 'top' })
    }
    const fore = taper(rA * 0.92, rA * 0.82, fa, 14)
    P[el].push({ g: fore, m: longSleeve ? 'top' : 'skin', ink: true })
    // tangan bulat seperti sarung tangan + jempol
    const hand = new THREE.SphereGeometry(rA * 1.28, 12, 9)
    hand.scale(0.95, 1.08, 0.8)
    hand.translate(0, -fa - rA * 0.95, 0)
    P[el].push({ g: hand, m: 'skin', ink: true })
    const thumb = new THREE.SphereGeometry(rA * 0.52, 10, 8)
    thumb.scale(1, 1.3, 1)
    thumb.translate(0, -fa - rA * 0.55, rA * 0.85)
    P[el].push({ g: thumb, m: 'skin', ink: true })
  }
  // --- kaki pendek (titik putar di pangkal paha) + sepatu bulat besar bersol
  const legBottom: Mat = look.dress || rig.shorts ? 'skin' : 'bottom'
  for (const [th, kn] of [['thL', 'knL'], ['thR', 'knR']] as const) {
    const thigh = taper(rL, rL * 0.92, tl, 14)
    P[th].push({ g: thigh, m: look.dress ? 'skin' : 'bottom', ink: true })
    if (rig.shorts) {
      const hem = taper(rL * 1.18, rL * 1.12, tl * 0.6, 12)
      P[th].push({ g: hem, m: 'bottom', ink: true })
    }
    const shin = taper(rL * 0.92, rL * 0.82, sl, 14)
    P[kn].push({ g: shin, m: rig.shorts ? 'skin' : legBottom, ink: true })
    if (picnic) {
      // kaus kaki putih selutut (Gaun Piknik): kaki tidak lagi tersembunyi rok panjang
      const sock = taper(rL * 0.98, rL * 0.88, sl * 0.7, 14)
      sock.translate(0, -sl * 0.3, 0)
      P[kn].push({ g: sock, m: 'white' })
    }
    const shoe = new THREE.SphereGeometry(1, 14, 10)
    deform(shoe, (v) => {
      if (v.y < -0.2) v.y = -0.2 - (v.y + 0.2) * 0.25 // alas datar
    })
    shoe.scale(rL * 1.3, ankle * 1.15, rL * 1.9)
    shoe.translate(0, -sl - ankle * 0.15, rL * 0.55)
    P[kn].push({ g: shoe, m: 'shoes', ink: true })
    const sole = new THREE.CylinderGeometry(1, 1, 1, 20)
    sole.scale(rL * 1.28, ankle * 0.32, rL * 1.86)
    sole.translate(0, -sl - ankle * 0.32, rL * 0.55)
    P[kn].push({ g: sole, m: 'white' })
  }
  // --- aksesori badan
  if (acc.includes('apron')) {
    const top = W0 + T * 0.72
    // Putri (celemek toko, Fase 5b): di luar korset & rok lonceng supaya tidak tenggelam di gaun
    const bot = princess ? (picnic ? -hipY * 0.5 : -0.17 * H) : look.dress ? -0.15 * H : -0.07 * H
    const rb = princess ? rP * (picnic ? 1.78 : 1.72) : look.dress ? rP * 1.6 : rP * 1.12
    const apron = new THREE.CylinderGeometry(princess ? rC * 1.12 : rW * 1.1 * belly, rb, top - bot, 22, 1, true, -0.85, 1.7)
    apron.scale(1, 1, 0.9)
    apron.translate(0, (top + bot) / 2, 0)
    P.hips.push({ g: apron, m: 'apron', ink: true })
  }
  if (acc.includes('scarf')) {
    const ring = new THREE.TorusGeometry(rC * 0.6, rC * 0.18, 8, 22)
    ring.rotateX(Math.PI / 2)
    ring.scale(1, 1, 0.85)
    ring.translate(0, T + 0.004 * H, 0)
    P.torso.push({ g: ring, m: 'accent', ink: true })
    const end = taper(rC * 0.17, rC * 0.14, 0.07 * H, 6)
    end.scale(1.3, 1, 0.5)
    end.rotateZ(0.2)
    end.translate(rC * 0.3, T - 0.01 * H, rC * 0.78)
    P.torso.push({ g: end, m: 'accent', ink: true })
  }
  if (acc.includes('bag')) {
    const strap = new THREE.TorusGeometry(rC * 1.05, rA * 0.18, 6, 28)
    strap.scale(1, 1.15, 0.86)
    strap.rotateZ(0.75)
    strap.translate(0, T * 0.5, 0)
    P.torso.push({ g: strap, m: 'accent' })
    const bag = new THREE.BoxGeometry(rC * 0.5, rC * 0.75, rC * 0.95)
    bag.translate(-rP * 1.18, -0.01 * H, 0.015 * H)
    P.hips.push({ g: bag, m: 'accent', ink: true })
  }
  const plan: Plan = {
    H,
    rH,
    hipY,
    parts: P,
    pos: {
      hips: [0, hipY, 0],
      skirt: [0, 0, 0],
      torso: [0, W0, 0],
      head: [0, T + neckLen, 0],
      hairBack: [0, style === 'princess' ? rH * 0.95 : 0, 0],
      shL: [sx, T - 0.035 * H, 0],
      shR: [-sx, T - 0.035 * H, 0],
      elL: [0, -ua, 0],
      elR: [0, -ua, 0],
      thL: [rP * 0.48, -0.035 * H, 0],
      thR: [-rP * 0.48, -0.035 * H, 0],
      knL: [0, -tl, 0],
      knR: [0, -tl, 0],
    },
    parent: { hips: 'root', skirt: 'hips', torso: 'hips', head: 'torso', hairBack: 'head', shL: 'torso', shR: 'torso', elL: 'shL', elR: 'shR', thL: 'hips', thR: 'hips', knL: 'thL', knR: 'thR' },
    hand: [0, -fa - rA * 1.35, rA * 0.3],
    faceGeo,
  }
  planCache.set(key, plan)
  return plan
}

// Gabungkan bagian satu sendi per material (sedikit draw call) + satu garis tepi
// berhitung-referensi + LRU (GRILL K2): kuncinya bentuk (gaya rambut/gaun/aksesori/rig), bukan warna, tapi tetap
// dibuang kalau sudah lama tidak dipakai tokoh mana pun
type Merged = { m: Mat; g: THREE.BufferGeometry }[] & { ink?: THREE.BufferGeometry }
export const mergedCache = new RefCache<Merged>(40, (hit) => {
  for (const e of hit) e.g.dispose()
  hit.ink?.dispose()
})
function merged(key: string, parts: Part[]) {
  return mergedCache.acquire(key, () => mergeParts(parts))
}
function mergeParts(parts: Part[]): Merged {
  const by = new Map<Mat, THREE.BufferGeometry[]>()
  const inks: THREE.BufferGeometry[] = []
  const norm = (g: THREE.BufferGeometry) => {
    const n = g.index ? g : g
    for (const a of Object.keys(n.attributes)) if (a !== 'position' && a !== 'normal' && a !== 'uv') n.deleteAttribute(a)
    if (!n.attributes.uv) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((n.attributes.position.count as number) * 2), 2))
    return n.index ? n.toNonIndexed() : n
  }
  for (const p of parts) {
    const g = norm(p.g)
    if (!g.attributes.normal) g.computeVertexNormals()
    if (!by.has(p.m)) by.set(p.m, [])
    by.get(p.m)!.push(g)
    if (p.ink) inks.push(g)
  }
  const hit = [...by.entries()].map(([m, gs]) => ({ m, g: mergeGeometries(gs)! })) as { m: Mat; g: THREE.BufferGeometry }[] & { ink?: THREE.BufferGeometry }
  if (inks.length) hit.ink = mergeGeometries(inks)!
  for (const e of hit) e.g.computeBoundingSphere()
  hit.ink?.computeBoundingSphere()
  return hit
}

// ---------------------------------------------------------------------------

export interface ChibiProps {
  look: Look
  speed?: () => number // 0..1, seberapa cepat sedang berjalan
  wave?: boolean
  position?: [number, number, number]
  rotation?: number
  scale?: number
  hold?: React.ReactNode // sesuatu yang dipegang tangan kanan (buket bunga)
  sit?: boolean | (() => boolean) // duduk, misalnya di sofa
  who?: string // id pembicara di dialog (kepala mengangguk saat dia bicara)
  attend?: () => [number, number] | null // titik dunia yang ditatap (kepala menoleh)
  /** kegiatan saat diam (warga): menguleni, menyiram, memancing, bermain, menunggu */
  act?: Act
}
export type Act = 'knead' | 'water' | 'fish' | 'play' | 'wait'
type Idle = 'none' | 'shift' | 'stretch' | 'behind' | 'tiptoe' | 'scratch' | 'clap'
const IDLES: Idle[] = ['shift', 'shift', 'stretch', 'behind', 'tiptoe', 'scratch']

const SEAT_HIP = 0.4 // tinggi pinggul saat duduk (kursi/sofa dikalibrasi ke sini)
const tmpV = new THREE.Vector3()
// frustum kamera untuk warga (dihitung sekali per frame, dipakai semua Chibi)
const npcSphere = new THREE.Sphere()
const npcFr = new THREE.Frustum()
const npcM = new THREE.Matrix4()
let npcT = -1
function npcFrustum(cam: THREE.Camera, t: number) {
  if (t !== npcT) {
    npcT = t
    npcFr.setFromProjectionMatrix(npcM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
  }
  return npcFr
}
const tmpQ = new THREE.Quaternion()
const tmpE = new THREE.Euler()
const JOINTS: Joint[] = ['hips', 'skirt', 'torso', 'head', 'hairBack', 'shL', 'shR', 'elL', 'elR', 'thL', 'thR', 'knL', 'knR']

/**
 * Bangun hierarki sendi satu tokoh (geometri & tekstur dari cache berhitung-referensi). Setiap buildDoll WAJIB
 * dipasangkan dengan release(): melepas kulit, wajah, geometri gabungan, dan material wajah (faceMat di-clone per
 * build, dulu tidak pernah di-dispose — GRILL K2(c)).
 */
export function buildDoll(look: Look, rig: Rig, pl: Plan) {
    const mats: Record<Mat, THREE.Material> = {
      skin: toonSoft(look.skin, rig.princess ? 0.16 : 0.08), // Fase 2: kulit lebih terang & netral, glow diturunkan supaya wajah tidak berpendar (bloom)
      frill: clothDouble(look.top),
      bodice: clothDouble(look.bottom),
      lace: laceMaterial(),
      gem: toon('#ff7aa2', { emissive: '#ff4f86' }),
      pearl: toonClean('#fff8f0'),
      hair: rig.princess ? hairMaterial(look.hair) : toonClean(look.hair),
      hairD: rig.princess ? hairMaterial(look.hair, 0.86) : toonClean(shade(look.hair, 0.82)),
      top: cloth(look.top),
      bottom: cloth(look.bottom),
      skirt: rig.princess ? toonClean(look.bottom, { side: THREE.DoubleSide, map: pleatTexture() }) : clothDouble(look.bottom),
      shoes: toonClean(look.shoes),
      accent: toon2(look.accent ?? '#f3eee4'),
      white: toonClean('#fbf7f0'),
      apron: toon2(look.apron ?? look.accent ?? '#f6efe0'),
      item: toon2(look.item ?? '#ff9cbc'),
      leaf: toon2('#8dbb74'),
      hat: toon2('#d9b779'),
      hatBand: toonClean('#a8553f'),
      beard: toonClean('#f4efe6'),
    }
    const lines = !LITE
    const J = {} as Record<Joint, THREE.Group>
    const root = new THREE.Group()
    for (const j of JOINTS) {
      const g = new THREE.Group()
      g.name = j
      g.position.set(...pl.pos[j])
      J[j] = g
    }
    for (const j of JOINTS) (pl.parent[j] === 'root' ? root : J[pl.parent[j] as Joint]).add(J[j])
    const key = shapeKey(look, rig)
    const mkeys: string[] = []
    for (const j of JOINTS) {
      if (!pl.parts[j].length) continue
      const mg = merged(key + j, pl.parts[j])
      mkeys.push(key + j)
      for (const { m, g } of mg) {
        const mesh = new THREE.Mesh(g, mats[m])
        mesh.castShadow = true
        J[j].add(mesh)
      }
      if (lines && mg.ink) {
        const o = new THREE.Mesh(mg.ink, dollInk())
        o.raycast = () => {}
        J[j].add(o)
      }
    }
    // wajah: tekstur lukis per ekspresi
    const spec: FaceSpec = {
      skin: look.skin,
      brow: rig.brow === 'bushy' ? shade(look.hair, 0.85) : '#' + new THREE.Color(look.hair).lerp(new THREE.Color('#7a4a38'), 0.4).getHexString(),
      eyes: rig.eyes ?? 1,
      bushy: rig.brow === 'bushy',
      blush: rig.blush ?? 0.5,
      lashes: !!rig.lashes,
      glasses: !!look.acc?.includes('glasses'),
      princess: !!rig.princess,
      stache: rig.beard ? (rig.beard === 'full' ? '#f4efe6' : shade(look.hair, 0.9)) : null,
    }
    const faces = faceTextures(spec)
    const faceMat = toonSoft('#ffffff').clone()
    faceMat.map = faces.neutral
    faceMat.transparent = true
    faceMat.depthWrite = false
    faceMat.polygonOffset = true
    faceMat.polygonOffsetFactor = -2
    const face = new THREE.Mesh(pl.faceGeo, faceMat)
    face.renderOrder = 2
    J.head.add(face)
    // jangkar tangan kanan untuk barang yang dipegang
    const handA = new THREE.Group()
    handA.position.set(...pl.hand)
    J.elR.add(handA)
    // pose diam: lengan sedikit menjauh dari badan
    root.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(root)
    const k = pl.H / Math.max(0.01, box.max.y - box.min.y)
    root.scale.setScalar(k)
    root.position.y = -box.min.y * k
    // semua sendi digambar sebagai satu kulit per material (±45 mesh → ±6-8), gerak & bentuk sama persis
    const skin = skinRigid(root, JSON.stringify([look, rig]), new THREE.Sphere(new THREE.Vector3(0, pl.H * 0.5, 0), pl.H * 0.95))
    for (const m of skin.sources) {
      if ((m.material as THREE.Material).side === THREE.BackSide) m.removeFromParent()
      else m.visible = false
    }
    root.add(...skin.meshes)
    let done = false
    const release = () => {
      if (done) return
      done = true
      skin.dispose()
      faceMat.dispose()
      faceCache.release(faceKey(spec))
      for (const k of mkeys) mergedCache.release(k)
    }
    return { root, J, faces, faceMat, handA, k, skin, release }
}

// --- pin: tokoh/gaun cerita tidak pernah dibuang; pelanggan toko dipin selama di toko (PLAN R3/R11)
const held = new Map<Look, { n: number; release: () => void }>()
/** bangun sekali (biasanya saat layar fade/hitam) lalu tahan di cache sampai releaseLook */
export function holdLook(look: Look) {
  const h = held.get(look)
  if (h) return void h.n++
  const rig = look.rig ?? defaultRig(look)
  const d = buildDoll(look, rig, plan(look, rig))
  held.set(look, { n: 1, release: d.release })
}
export function releaseLook(look: Look) {
  const h = held.get(look)
  if (!h || STORY_LOOKS.has(look)) return
  if (--h.n > 0) return
  held.delete(look)
  h.release()
}
// gaun & tokoh cerita: dipin begitu pertama kali dibangun (tidak menambah build di awal game)
const STORY_LOOKS = new Set<Look>(Object.values(LOOKS))
export const heldLooks = () => held.size

export const Chibi = forwardRef<THREE.Group, ChibiProps>(function Chibi({ look, speed, wave = false, position, rotation = 0, scale = 1, hold, sit, who, attend, act }, ref) {
  const rig = look.rig ?? defaultRig(look)
  const pl = useMemo(() => plan(look, rig), [look, rig])
  // bangun hierarki sendi (geometri & material dipakai bersama antar-instance)
  const built = useMemo(() => {
    if (STORY_LOOKS.has(look) && !held.has(look)) holdLook(look)
    return buildDoll(look, rig, pl)
  }, [pl, look, rig])
  useEffect(() => () => built.release(), [built])

  const outer = useRef<THREE.Group>(null)
  const char = useRef<THREE.Group>(null)
  const handPortal = useRef<THREE.Group>(null)
  const phase = useRef(Math.random() * 10)
  const seed = useMemo(() => Math.random() * 3, [])
  const f = useRef({ yaw: 0, pitch: 0, tilt: 0, idleYaw: 0, idleAt: 4, happy: 0, w: 0, sit: 0, blink: 0, next: 1 + Math.random() * 3, expr: 'neutral' as Expr, sway: 0, swayV: 0, swayZ: 0, swayZV: 0, lastYaw: NaN, turn: 0, accel: 0, idle: 'none' as Idle, idleT0: 0, idleUntil: 2 + Math.random() * 4, g: 0, gk: 'none' as string })

  useFrame(({ clock, camera, gl }, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const t = clock.elapsedTime
    const F = f.current
    // tebal garis tepi per meter jarak = INK_PX piksel layar (sama untuk semua tokoh; murah, dihitung ulang tiap frame)
    const pc = camera as THREE.PerspectiveCamera
    if (pc.isPerspectiveCamera) INK_K.value = (INK_PX * 2 * Math.tan(THREE.MathUtils.degToRad(pc.fov) / 2)) / Math.max(1, gl.domElement.height)
    // warga jauh: garis tepi (hull, ±separuh segitiganya) < 1 px dan bayangannya di luar kotak bayangan
    if (!rig.hero && outer.current) {
      const d = outer.current.getWorldPosition(tmpV).distanceTo(camera.position)
      // Fase 0 harian: warga di luar layar (+3 m bantalan, cukup untuk panjang bayangannya) tidak menggambar
      // bayangan — dulu warga yang berjalan di belakang/samping kamera tetap masuk pass bayangan (±6 call, 13 rb segitiga)
      const seen = npcFrustum(camera, t).intersectsSphere(npcSphere.set(tmpV, 3.2))
      for (const m of built.skin.meshes) {
        if ((m.material as THREE.Material).side === THREE.BackSide) m.visible = d < 13
        else m.castShadow = d < 22 && seen
      }
    }
    const J = built.J
    const seated = typeof sit === 'function' ? sit() : !!sit
    const wGoal = seated ? 0 : speed ? THREE.MathUtils.clamp(speed(), 0, 1) : 0
    const wPrev = F.w
    F.w += (wGoal - F.w) * (1 - Math.exp(-9 * dt))
    F.accel += ((F.w - wPrev) / Math.max(dt, 1e-3) - F.accel) * (1 - Math.exp(-8 * dt))
    F.sit += ((seated ? 1 : 0) - F.sit) * (1 - Math.exp(-12 * dt))
    const w = F.w
    // langkah: frekuensi mengikuti kecepatan (kaki tidak meluncur)
    phase.current += dt * (2.4 + w * 10)
    const p = phase.current
    const s = Math.sin(p)
    const c = Math.cos(p)
    const speaking = !!who && voice.typing && voice.who === who
    const dl = useDialog.getState()
    const line = dl.lines[dl.i]
    const mine = !!line && !!who && voice.who === who
    const emo: Emotion = line ? voice.emo : 'neutral'
    F.happy += ((emo === 'happy' || wave ? 1 : 0) - F.happy) * (1 - Math.exp(-4 * dt))
    const breath = Math.sin(t * 2.1 + seed)
    const sitK = F.sit
    const hunch = BODY[rig.build ?? (look.dress ? 'girl' : 'boy')].hunch
    // condong saat berbelok: dari perubahan arah hadap dunia
    if (outer.current) {
      outer.current.getWorldQuaternion(tmpQ)
      tmpE.setFromQuaternion(tmpQ, 'YXZ')
      if (!Number.isNaN(F.lastYaw)) {
        let d = tmpE.y - F.lastYaw
        d = Math.atan2(Math.sin(d), Math.cos(d))
        F.turn += (THREE.MathUtils.clamp(d / Math.max(dt, 1e-3), -6, 6) - F.turn) * (1 - Math.exp(-6 * dt))
      }
      F.lastYaw = tmpE.y
    }
    const lean = THREE.MathUtils.clamp(-F.turn * 0.035 * w, -0.16, 0.16)
    // antisipasi: mulai jalan condong maju, berhenti mendadak condong mundur sebentar
    const antic = THREE.MathUtils.clamp(F.accel * 0.03, -0.12, 0.12)

    // --- pilih aksi diam (warga & pemain) ketika benar-benar diam
    const still = w < 0.05 && !seated && !line && !wave && !hold && !act
    if (!still) F.idle = 'none'
    else if (t > F.idleUntil) {
      F.idle = F.idle === 'none' ? (rig.smiley && Math.random() < 0.3 ? 'clap' : IDLES[Math.floor(Math.random() * IDLES.length)]) : 'none'
      F.idleT0 = t
      F.idleUntil = t + (F.idle === 'none' ? 2.5 + Math.random() * 4 : F.idle === 'shift' ? 3.5 : 2.2)
    }
    const it = t - F.idleT0
    const env = Math.min(1, it * 3, Math.max(0, F.idleUntil - t) * 3) // masuk-keluar halus
    const idle = F.idle

    // --- kaki: ayun + lutut menekuk tepat saat kaki melayang (passing)
    const swing = 0.55 * w
    const shiftHip = idle === 'shift' ? Math.sin(it * 1.4) * 0.05 * env : 0
    const toe = idle === 'tiptoe' ? Math.max(0, Math.sin(it * 4)) * env : 0
    J.thL.rotation.set(-s * swing - sitK * 1.5, 0, 0.02 + shiftHip)
    J.thR.rotation.set(s * swing - sitK * 1.5, 0, -0.02 + shiftHip)
    J.knL.rotation.x = w * (0.1 + 0.95 * Math.max(0, Math.sin(p - 0.9))) + sitK * 1.5 + toe * 0.15
    J.knR.rotation.x = w * (0.1 + 0.95 * Math.max(0, Math.sin(p + Math.PI - 0.9))) + sitK * 1.5 + toe * 0.15
    // pinggul & bahu berlawanan arah; badan condong saat jalan + belok + antisipasi
    J.hips.rotation.set(0, s * 0.12 * w, s * 0.04 * w + shiftHip * 0.6)
    J.torso.rotation.set(hunch + 0.08 * w + antic + breath * 0.015 * (1 - w), -s * 0.16 * w, lean - shiftHip * 0.8)
    J.torso.scale.set(1 + breath * 0.012 * (1 - w), 1, 1 + breath * 0.012 * (1 - w))

    // --- lengan: ayun dengan siku tertinggal; gestur bicara bergantian
    const gA = speaking ? Math.sin(t * 3.1 + seed) : 0
    const gB = speaking ? Math.sin(t * 2.3 + seed + 1.7) : 0
    const idleArm = Math.sin(t * 1.3 + seed) * 0.03 * (1 - w)
    let shL: [number, number, number] = [s * 0.5 * w - sitK * 0.45, 0, 0.1 + idleArm + F.happy * 0.06]
    let shR: [number, number, number] = [-s * 0.5 * w - sitK * 0.45, 0, -0.1 - idleArm - F.happy * 0.06]
    let elL = -0.18 - 0.4 * w * (0.5 + 0.5 * Math.sin(p - 0.9)) - sitK * 0.5
    let elR = -0.18 - 0.4 * w * (0.5 + 0.5 * Math.sin(p + Math.PI - 0.9)) - sitK * 0.5
    if (speaking) {
      shL = [shL[0] - Math.max(0, gA) * 0.55, 0, shL[2] + 0.12 + Math.max(0, gA) * 0.25]
      shR = [shR[0] - Math.max(0, gB) * 0.55, 0, shR[2] - 0.12 - Math.max(0, gB) * 0.25]
      elL -= 0.3 + Math.max(0, gA) * 0.5
      elR -= 0.3 + Math.max(0, gB) * 0.5
    }
    // emosi dialog milik tokoh ini
    let hop = 0
    if (mine && w < 0.2) {
      if (emo === 'happy') {
        shL = [-0.5, 0, 0.9]
        shR = [-0.5, 0, -0.9]
        elL = elR = -0.6
        hop = Math.max(0, Math.sin(t * 9)) * 0.03
      } else if (emo === 'curious') {
        shR = [-1.15, 0, -0.15]
        elR = -2.1
      } else if (emo === 'soft') {
        shL = [-0.55, 0, -0.35]
        shR = [-0.55, 0, 0.35]
        elL = elR = -1.35
      }
    }
    // aksi diam
    if (idle === 'stretch') {
      shL = [shL[0], 0, THREE.MathUtils.lerp(shL[2], 2.7, env)]
      shR = [shR[0], 0, THREE.MathUtils.lerp(shR[2], -2.7, env)]
      elL = THREE.MathUtils.lerp(elL, -0.2, env)
      elR = THREE.MathUtils.lerp(elR, -0.2, env)
    } else if (idle === 'behind') {
      shL = [THREE.MathUtils.lerp(shL[0], 0.55, env), 0, THREE.MathUtils.lerp(shL[2], -0.15, env)]
      shR = [THREE.MathUtils.lerp(shR[0], 0.55, env), 0, THREE.MathUtils.lerp(shR[2], 0.15, env)]
      elL = elR = THREE.MathUtils.lerp(elL, -0.9, env)
    } else if (idle === 'scratch') {
      shR = [THREE.MathUtils.lerp(shR[0], -2.2, env), 0, THREE.MathUtils.lerp(shR[2], -0.6, env)]
      elR = THREE.MathUtils.lerp(elR, -1.6 + Math.sin(it * 14) * 0.25 * env, env)
    } else if (idle === 'clap') {
      const cl = Math.abs(Math.sin(it * 7))
      shL = [-0.9 * env, 0, -0.1 - cl * 0.25 * env]
      shR = [-0.9 * env, 0, 0.1 + cl * 0.25 * env]
      elL = elR = -1.0 * env
      hop = Math.max(0, Math.sin(it * 7)) * 0.02 * env
    }
    // kegiatan warga (saat tidak berjalan, tidak bicara, tidak melambai)
    const busy = act && w < 0.1 && !mine && !wave && (!seated || act === 'fish')
    if (busy) {
      if (act === 'knead') {
        const k = Math.sin(t * 4.2 + seed)
        shL = [-0.85 - k * 0.15, 0, -0.18]
        shR = [-0.85 + k * 0.15, 0, 0.18]
        elL = -0.75 + k * 0.25
        elR = -0.75 - k * 0.25
      } else if (act === 'water') {
        shR = [-1.0, 0, 0.05]
        elR = -0.5 + Math.sin(t * 2) * 0.08
        shL = [-0.35, 0, 0.12]
        elL = -0.6
      } else if (act === 'fish') {
        const bob = Math.sin(t * 1.7 + seed) * 0.06
        shL = [-1.05 + bob, 0, -0.25]
        shR = [-1.05 + bob, 0, 0.25]
        elL = elR = -0.55
      } else if (act === 'play') {
        const cl = Math.abs(Math.sin(t * 6))
        shL = [-0.95, 0, -0.1 - cl * 0.3]
        shR = [-0.95, 0, 0.1 + cl * 0.3]
        elL = elR = -0.9
        hop = Math.max(0, Math.sin(t * 3.2 + seed)) * 0.05
      } else if (act === 'wait') {
        shL = [0.5, 0, -0.12]
        shR = [0.5, 0, 0.12]
        elL = elR = -0.85
        hop = Math.max(0, Math.sin(t * 1.6)) * 0.012
      }
    }
    if (wave) {
      shR = [0.25, 0, -2.4 + Math.sin(t * 2.2) * 0.05]
      elR = -0.3
      J.elR.rotation.set(-0.3, 0, -0.35 + Math.sin(t * 9) * 0.45)
    } else if (hold) {
      // kedua tangan memeluk buket di depan dada (saat berjalan tangan kiri ikut berayun)
      shR = [-0.55 + s * 0.05 * w, 0, 0.3]
      elR = -1.15
      if (!mine && idle === 'none') {
        const h = Math.max(0, 1 - w * 2)
        shL = [THREE.MathUtils.lerp(shL[0], -0.55, h), 0, THREE.MathUtils.lerp(shL[2], -0.3, h)]
        elL = THREE.MathUtils.lerp(elL, -1.15, h)
      }
    }
    J.shL.rotation.set(...shL)
    J.shR.rotation.set(...shR)
    J.elL.rotation.set(elL, 0, 0)
    if (!wave) J.elR.rotation.set(elR, 0, 0)

    // --- kepala: menatap titik perhatian / sesekali melihat sekeliling; stabil saat jalan
    let yawGoal = 0
    let pitchGoal = -hunch * 0.8 - 0.06 * w
    const target = attend?.()
    if (target && outer.current) {
      outer.current.getWorldPosition(tmpV)
      outer.current.getWorldQuaternion(tmpQ)
      tmpE.setFromQuaternion(tmpQ, 'YXZ')
      let a = Math.atan2(target[0] - tmpV.x, target[1] - tmpV.z) - tmpE.y
      a = Math.atan2(Math.sin(a), Math.cos(a))
      if (Math.abs(a) < 2) yawGoal = THREE.MathUtils.clamp(a, -0.9, 0.9)
    } else if (w < 0.1 && !seated && !busy) {
      if (t > F.idleAt) {
        F.idleAt = t + 2.5 + Math.random() * 4
        F.idleYaw = Math.random() < 0.4 ? 0 : (Math.random() - 0.5) * 1.1
      }
      yawGoal = F.idleYaw
    }
    if (busy) pitchGoal += act === 'knead' || act === 'water' ? 0.3 : act === 'fish' ? 0.05 : 0
    if (idle === 'stretch') pitchGoal -= 0.25 * env
    if (emo === 'soft' && mine) pitchGoal += 0.2
    if (speaking) pitchGoal += Math.sin(t * 7.3 + seed) * 0.06
    yawGoal += F.turn * 0.05 * w // kepala melihat ke arah belokan lebih dulu
    F.yaw += (yawGoal - F.yaw) * (1 - Math.exp(-4 * dt))
    F.pitch += (pitchGoal - F.pitch) * (1 - Math.exp(-6 * dt))
    F.tilt += ((emo === 'curious' && line ? 0.18 : 0) + F.happy * 0.06 - F.tilt) * (1 - Math.exp(-5 * dt))
    // kepala menahan goyangan badan (sedikit tertinggal)
    J.head.rotation.set(F.pitch - antic * 0.6 + Math.abs(c) * 0.03 * w, F.yaw + s * 0.1 * w, Math.sin(t * 1.3 + seed) * 0.03 + F.tilt - lean * 0.6)

    // --- rambut & rok: pegas orde-2 di dua sumbu (berayun setelah berhenti & berbelok)
    const swayGoal = 0.16 * w + Math.abs(c) * 0.05 * w - antic * 1.2
    F.swayV += ((swayGoal - F.sway) * 40 - F.swayV * 6) * dt
    F.sway += F.swayV * dt
    const swayZGoal = -lean * 1.6 + s * 0.05 * w
    F.swayZV += ((swayZGoal - F.swayZ) * 32 - F.swayZV * 5) * dt
    F.swayZ += F.swayZV * dt
    J.hairBack.rotation.set(F.sway + Math.sin(t * 1.6 + seed) * 0.03 - F.pitch * 0.5, 0, F.swayZ)
    J.skirt.rotation.set(F.sway * 0.6 + sitK * -0.5, 0, F.swayZ * 0.6)
    if (rig.princess) J.skirt.scale.set(1, 1 - 0.4 * sitK, 1)

    // --- badan naik-turun dua kali per langkah + mampat saat kaki menapak; duduk; jinjit; lompat kecil
    if (char.current) {
      const happyHop = F.happy > 0.5 && !seated && w < 0.1 && !mine ? Math.max(0, Math.sin(t * 7)) * 0.025 : 0
      const bob = (Math.abs(c) - 0.5) * 0.05 * w + happyHop + hop + toe * 0.035
      char.current.position.y = bob - sitK * (pl.hipY * built.k - SEAT_HIP)
      char.current.position.z = -sitK * 0.12
      const squash = 1 - Math.max(0, -Math.cos(2 * p)) * 0.035 * w - (hop > 0.001 ? 0 : 0)
      char.current.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash))
    }

    // ekspresi wajah
    const forced = (window as unknown as { __expr?: Expr }).__expr
    if (t > F.next) {
      F.blink = 0.13
      F.next = t + (Math.random() < 0.2 ? 0.25 : 2.2 + Math.random() * 3)
    }
    F.blink = Math.max(0, F.blink - dt)
    let base: Expr = 'neutral'
    if (wave || (emo === 'happy' && line && who && voice.who === who) || (rig.smiley && !speaking)) base = 'happy'
    else if (line && emo === 'curious') base = 'think'
    else if (line && emo === 'soft') base = 'soft'
    // (tokoh utama: mata selalu terpejam tersenyum ⌒ ⌒ seperti konsep #3 — lihat drawPrincess di dollArt.ts;
    // ekspresi lain hanya mengubah alis & mulut)
    let ex: Expr = base
    if (speaking && Math.abs(Math.sin(t * 13 + Math.sin(t * 5))) > 0.45) ex = 'talk'
    else if (F.blink > 0 && base !== 'happy') ex = 'blink'
    if (forced) ex = forced
    if (ex !== F.expr) {
      F.expr = ex
      built.faceMat.map = built.faces[ex]
    }
    // jangkar tangan kanan (buket) mengikuti tangan
    if (handPortal.current) {
      built.handA.updateWorldMatrix(true, false)
      char.current!.updateWorldMatrix(true, false)
      tmpV.setFromMatrixPosition(built.handA.matrixWorld)
      char.current!.worldToLocal(tmpV)
      handPortal.current.position.copy(tmpV)
      // buket digeser ke tengah dada, di bawah dagu (tidak menutupi wajah)
      if (rig.princess && !wave) handPortal.current.position.set(tmpV.x * 0.12, tmpV.y - 0.07, tmpV.z + 0.05)
      // buket selalu tegak (bunga di atas, kertas di genggaman), hanya ikut condong sedikit saat berjalan
      handPortal.current.rotation.set(0.08 * w, 0, -0.05 + s * 0.04 * w)
    }
  })

  return (
    <group
      ref={(g) => {
        outer.current = g
        if (typeof ref === 'function') ref(g)
        else if (ref) ref.current = g
      }}
      position={position}
      rotation={[0, rotation, 0]}
      scale={scale}
      userData={LIVE}
    >
      <Blob size={0.62} h={pl.H} />
      <group ref={char}>
        <primitive object={built.root} />
        <group ref={handPortal}>{hold && <group position={[0, -0.12, 0.03]} rotation={[0.18, 0, 0.12]}>{hold}</group>}</group>
      </group>
    </group>
  )
})
