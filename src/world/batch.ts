import * as THREE from 'three'
import { CAST_MIN } from './kit/build'
import { DYN_CASTERS, perfOpt, sunShadow } from './cull'
import { HOOKS } from '../hooks'
import { RefCache } from './lru'

// Penggabung draw call (pass cel iter4). Dua alat, keduanya tidak mengubah bentuk maupun warna:
//  - bakeStatic: benda diam di bawah satu grup digabung per jenis material (& per petak dunia).
//  - skinRigid : tokoh bersendi (boneka, kucing) jadi SkinnedMesh; tiap bagian terikat 100% ke
//    sendinya, jadi geraknya persis seperti grup bersarang, tetapi satu draw call per material.
// Material toon polos yang hanya beda warna disatukan: warnanya pindah ke warna verteks.

/** grup yang digerakkan / muncul-hilang diberi tanda ini supaya tidak ikut dibekukan oleh bakeStatic */
export const LIVE = { live: true }

type Toon = THREE.MeshToonMaterial
const own = (m: THREE.Material) => Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile')
const glows = (m: Toon) => m.emissiveIntensity > 0 && (m.emissive.r > 0 || m.emissive.g > 0 || m.emissive.b > 0)

// material toon yang warnanya boleh pindah ke verteks (tanpa emisif: emisif dianimasikan siang/malam)
const tintable = (m: THREE.Material): m is Toon => (m as Toon).isMeshToonMaterial && !own(m) && !m.transparent && !glows(m as Toon)

// tekstur yang sama dengan pengulangan berbeda (jalan setapak) disatukan: pengulangannya pindah ke UV
const plainMaps = new Map<string, THREE.Texture>()
const mapKey = (t: THREE.Texture) => [t.source.uuid, t.wrapS, t.wrapT, t.flipY].join()
function plainMap(t: THREE.Texture) {
  const k = mapKey(t)
  let p = plainMaps.get(k)
  if (!p) {
    p = t
    if (t.repeat.x !== 1 || t.repeat.y !== 1 || t.offset.x !== 0 || t.offset.y !== 0 || t.rotation !== 0) {
      p = t.clone()
      p.repeat.set(1, 1)
      p.offset.set(0, 0)
      p.rotation = 0
      p.needsUpdate = true
    }
    plainMaps.set(k, p)
  }
  return p
}

const matKey = (m: THREE.Material) => {
  if (!tintable(m)) return m.uuid
  const u = m.userData
  return ['t', m.gradientMap?.uuid, m.map ? mapKey(m.map) : '', m.side, m.alphaTest, u.clean, u.soft, u.noCut, u.noCrease, u.noInk, u.wind].join('|')
}
const merged = new Map<string, Toon>()
function mergedMaterial(m: THREE.Material): THREE.Material {
  if (!tintable(m)) return m
  const k = matKey(m)
  let v = merged.get(k)
  if (!v) {
    v = new THREE.MeshToonMaterial({ color: '#ffffff', vertexColors: true, gradientMap: m.gradientMap, map: m.map ? plainMap(m.map) : null, side: m.side, alphaTest: m.alphaTest })
    v.userData = { ...m.userData }
    merged.set(k, v)
  }
  return v
}

interface Src {
  mesh: THREE.Mesh
  at: THREE.Matrix4 // ruang mesh → ruang hasil (grup statis, atau sendi)
  bone: number
}

const v3 = new THREE.Vector3()
const n3 = new THREE.Matrix3()
const u3 = new THREE.Matrix3()
// verteks/indeks awal satu sumber yang membuat bayangan (potongan kecil tidak, lihat Kit.merged)
function castCount({ mesh, at }: Src) {
  const g = mesh.geometry
  const n = g.index ? g.index.count : g.attributes.position.count
  if (g.userData.cast !== undefined && !g.index) return g.userData.cast as number
  return g.boundingSphere && g.boundingSphere.radius * at.getMaxScaleOnAxis() < CAST_MIN ? 0 : n
}
function mergeSources(list: Src[], skinned: boolean, thin = false) {
  const mat = list[0].mesh.material as THREE.Material
  const tint = tintable(mat)
  const useMap = !!(mat as Toon).map
  const useCol = tint || !!(mat as Toon).vertexColors
  let verts = 0
  let inds = 0
  // atribut selain bawaan (mis. aBand milik buih) disalin apa adanya
  const extra = new Map<string, number>()
  let colSize = 3
  for (const { mesh } of list) {
    const g = mesh.geometry
    verts += g.attributes.position.count
    inds += g.index ? g.index.count : g.attributes.position.count
    if (!tint && useCol && g.attributes.color) colSize = Math.max(colSize, g.attributes.color.itemSize)
    for (const [k, a] of Object.entries(g.attributes)) if (!/^(position|normal|uv\d?|color|tangent)$/.test(k)) extra.set(k, a.itemSize)
  }
  const pos = new Float32Array(verts * 3)
  const nor = new Float32Array(verts * 3)
  const uv = useMap ? new Float32Array(verts * 2) : null
  const col = useCol ? new Float32Array(verts * colSize) : null
  const joint = skinned ? new Uint8Array(verts * 4) : null
  const weight = skinned ? new Float32Array(verts * 4) : null
  const more = [...extra].map(([k, size]) => ({ k, size, data: new Float32Array(verts * size) }))
  const idx = verts > 65535 ? new Uint32Array(inds) : new Uint16Array(inds)
  let v0 = 0
  // indeks dua bagian: [pembuat bayangan][sisanya]
  const casts = list.map((s) => (thin ? castCount(s) : (s.mesh.geometry.index ?? s.mesh.geometry.attributes.position).count))
  const castTotal = casts.reduce((s, n) => s + n, 0)
  let iCast = 0
  let iRest = castTotal
  let li = 0
  for (const { mesh, at, bone } of list) {
    const g = mesh.geometry
    const m = mesh.material as Toon
    const P = g.attributes.position
    const N = g.attributes.normal
    const T = g.attributes.uv
    const C = m.vertexColors ? g.attributes.color : undefined
    n3.getNormalMatrix(at)
    if (uv && m.map) {
      m.map.updateMatrix()
      u3.copy(tint ? m.map.matrix : u3.identity())
    }
    for (let i = 0; i < P.count; i++) {
      const o = v0 + i
      v3.fromBufferAttribute(P, i).applyMatrix4(at).toArray(pos, o * 3)
      if (N) v3.fromBufferAttribute(N, i).applyMatrix3(n3).normalize().toArray(nor, o * 3)
      if (uv && T) {
        v3.set(T.getX(i), T.getY(i), 1).applyMatrix3(u3)
        uv[o * 2] = v3.x
        uv[o * 2 + 1] = v3.y
      }
      if (col) {
        const c = tint ? m.color : null
        col[o * colSize] = (C ? C.getX(i) : 1) * (c ? c.r : 1)
        col[o * colSize + 1] = (C ? C.getY(i) : 1) * (c ? c.g : 1)
        col[o * colSize + 2] = (C ? C.getZ(i) : 1) * (c ? c.b : 1)
        if (colSize === 4) col[o * 4 + 3] = C && C.itemSize === 4 ? C.getW(i) : 1
      }
      if (joint && weight) {
        joint[o * 4] = bone
        weight[o * 4] = 1
      }
      for (const e of more) {
        const a = g.attributes[e.k]
        if (a) for (let c = 0; c < e.size; c++) e.data[o * e.size + c] = a.getComponent(i, c)
      }
    }
    // skala cermin membalik arah segitiga
    const flip = at.determinant() < 0
    const n = g.index ? g.index.count : P.count
    const own = casts[li++]
    for (let i = 0; i < n; i++) {
      const s = flip ? i - (i % 3) + (2 - (i % 3)) : i
      idx[i < own ? iCast++ : iRest++] = v0 + (g.index ? g.index.getX(s) : s)
    }
    v0 += P.count
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  if (col) g.setAttribute('color', new THREE.BufferAttribute(col, colSize))
  if (joint && weight) {
    g.setAttribute('skinIndex', new THREE.BufferAttribute(joint, 4))
    g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4))
  }
  for (const e of more) g.setAttribute(e.k, new THREE.BufferAttribute(e.data, e.size))
  g.setIndex(new THREE.BufferAttribute(idx, 1))
  g.userData.cast = castTotal
  return g
}

/**
 * Gabungkan semua mesh diam di bawah `root`. Dilewati: grup bertanda LIVE, mesh ber-instance/bertulang,
 * material transparan (kecuali userData.batch) & papan bergambar. Mesh asal hanya disembunyikan, jadi
 * tetap bisa diketuk. `cell` = ukuran petak (m) supaya bagian di luar layar tetap tidak digambar.
 * `receive` false = pengaturan receiveShadow tiap mesh dipertahankan (interior). Mengembalikan fungsi pembatalan.
 */
export function bakeStatic(root: THREE.Object3D, cell = 0, receive = true) {
  root.updateWorldMatrix(true, true)
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert()
  const groups = new Map<string, Src[]>()
  const c = new THREE.Vector3()
  const visit = (o: THREE.Object3D) => {
    if (o !== root && o.userData.live) return
    if (!o.visible) return
    const mesh = o as THREE.Mesh
    const m = mesh.material as THREE.Material
    const plain = mesh.isMesh && !(mesh as THREE.InstancedMesh).isInstancedMesh && !(mesh as THREE.SkinnedMesh).isSkinnedMesh && !Array.isArray(m) && !o.children.length
    if (plain && (m.userData.batch || (tintable(m) && !o.renderOrder) || ((m as Toon).isMeshToonMaterial && !m.transparent && !own(m) && !o.renderOrder))) {
      const at = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld)
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere()
      c.copy(mesh.geometry.boundingSphere!.center).applyMatrix4(at)
      const spot = cell ? `${Math.floor(c.x / cell)},${Math.floor(c.z / cell)}` : ''
      const key = [matKey(m), mesh.castShadow, receive || mesh.receiveShadow, o.renderOrder, spot].join('#')
      let list = groups.get(key)
      if (!list) groups.set(key, (list = []))
      list.push({ mesh, at, bone: 0 })
    }
    for (const ch of o.children) visit(ch)
  }
  visit(root)
  const made: THREE.Mesh[] = []
  const hidden: [THREE.Mesh, boolean][] = []
  for (const list of groups.values()) {
    if (list.length < 2) continue
    const first = list[0].mesh
    const g = mergeSources(list, false, cell > 0) // hanya dunia luar berpetak; di dalam rumah benda kecil tetap berbayang
    g.computeBoundingSphere()
    const out = new THREE.Mesh(g, mergedMaterial(first.material as THREE.Material))
    out.name = 'baked'
    const cast = g.userData.cast as number
    out.castShadow = first.castShadow && cast > 0
    if (cast < g.index!.count) {
      out.onBeforeShadow = () => g.setDrawRange(0, cast)
      out.onAfterShadow = () => g.setDrawRange(0, Infinity)
    }
    out.receiveShadow = receive || first.receiveShadow
    out.renderOrder = first.renderOrder
    out.raycast = () => {}
    out.matrixAutoUpdate = false
    made.push(out)
    for (const s of list) {
      hidden.push([s.mesh, s.mesh.matrixAutoUpdate])
      s.mesh.visible = false
      s.mesh.matrixAutoUpdate = false
    }
  }
  for (const m of made) root.add(m)
  const shadows = cell > 0 ? bakeShadowCasters(made) : []
  for (const s of shadows) root.add(s)
  // petak dunia luar: mesh warna yang bayangannya sudah diwakili mesh bayangan gabungan → boleh di-cull pakai kotak
  if (cell > 0) for (const m of made) if (!m.castShadow) BOXED.set(m, null)
  if (import.meta.env.DEV) (window as unknown as { __baked?: THREE.Mesh[] }).__baked = [...((window as unknown as { __baked?: THREE.Mesh[] }).__baked ?? []), ...hidden.map((h) => h[0])]
  return () => {
    for (const s of shadows) {
      root.remove(s)
      SHADOW_ONLY.delete(s)
      s.geometry.dispose()
    }
    for (let i = SHADOW_SRC.length - 1; i >= 0; i--) if (shadows.includes(SHADOW_SRC[i][1])) SHADOW_SRC.splice(i, 1)
    for (const m of made) {
      BOXED.delete(m)
      m.visible = true
      root.remove(m)
      m.geometry.dispose()
    }
    for (const [m, auto] of hidden) {
      m.visible = true
      m.matrixAutoUpdate = auto
    }
  }
}

// ---------------------------------------------------------------------------
// Fase 4 (perf malam): pembuat bayangan gabungan khusus peta bayangan.
// Di peta bayangan semua mesh gabungan berbagi material kedalaman yang sama (bentuknya saja yang dipakai),
// jadi pembuat bayangan satu petak dunia — beda material warna sekalipun — cukup SATU draw call.
// Mesh warna tetap digambar seperti biasa di layar (castShadow=false); mesh bayangan hanya tampil selama
// renderer.shadowMap.render (lihat shadowOnlyPass). Bentuk bayangan identik: segitiga & sisi yang sama.
const SHADOW_ONLY = new Set<THREE.Mesh>()
const SHADOW_SRC: [THREE.Mesh, THREE.Mesh][] = [] // [mesh warna, mesh bayangan gabungannya]
const shadowMats = new Map<THREE.Side, THREE.MeshBasicMaterial>()
const shadowMat = (side: THREE.Side) => {
  let m = shadowMats.get(side)
  if (!m) shadowMats.set(side, (m = new THREE.MeshBasicMaterial({ side, colorWrite: false })))
  return m
}
function bakeShadowCasters(made: THREE.Mesh[]) {
  const groups = new Map<string, THREE.Mesh[]>()
  for (const m of made) {
    const mat = m.material as THREE.Material
    // alpha-test (daun berlubang) / pergeseran verteks butuh material kedalaman sendiri → biarkan apa adanya
    if (!m.castShadow || mat.alphaTest > 0 || mat.shadowSide !== null || (mat as Toon).displacementMap) continue
    const g = m.geometry
    g.computeBoundingSphere()
    const c = g.boundingSphere!.center
    const k = `${mat.side}#${Math.floor(c.x / 14)},${Math.floor(c.z / 14)}`
    let l = groups.get(k)
    if (!l) groups.set(k, (l = []))
    l.push(m)
  }
  const out: THREE.Mesh[] = []
  for (const list of groups.values()) {
    if (list.length < 2) continue
    // hanya verteks yang dipakai segitiga pembuat bayangan yang disalin (hemat memori)
    let n = 0
    let nv = 0
    for (const m of list) {
      n += m.geometry.userData.cast as number
      nv += m.geometry.attributes.position.count
    }
    const pos = new Float32Array(nv * 3)
    const idx = nv > 65535 ? new Uint32Array(n) : new Uint16Array(n)
    let v0 = 0
    let i0 = 0
    for (const m of list) {
      const g = m.geometry
      const P = g.attributes.position.array as Float32Array
      const I = g.index!
      const cast = g.userData.cast as number
      const remap = new Int32Array(g.attributes.position.count).fill(-1)
      for (let i = 0; i < cast; i++) {
        const v = I.getX(i)
        if (remap[v] < 0) {
          remap[v] = v0++
          pos.set(P.subarray(v * 3, v * 3 + 3), remap[v] * 3)
        }
        idx[i0++] = remap[v]
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos.slice(0, v0 * 3), 3))
    g.setIndex(new THREE.BufferAttribute(idx, 1))
    g.computeBoundingSphere()
    const s = new THREE.Mesh(g, shadowMat((list[0].material as THREE.Material).side))
    s.name = 'baked-shadow'
    s.castShadow = true
    s.receiveShadow = false
    s.visible = false
    s.raycast = () => {}
    s.matrixAutoUpdate = false
    SHADOW_ONLY.add(s)
    out.push(s)
    for (const m of list) SHADOW_SRC.push([m, s])
    for (const m of list) m.castShadow = false
  }
  return out
}
// ---------------------------------------------------------------------------
// Dunia harian Fase 0 (perf): culling KOTAK untuk mesh gabungan per petak.
// three.js membuang mesh memakai BOLA pembatas. Mesh gabungan satu petak 14 m itu pipih (tinggi ±1-4 m) tetapi
// bolanya berjari-jari ±10 m, jadi saat kamera menunduk (sudut pandang game ini) bola itu "menembus" sisi atas
// frustum dan mesh yang sama sekali tidak terlihat tetap digambar (terukur ±60 call dari Bukit Kincir menghadap
// desa). Kotak pembatas jauh lebih ketat dan tetap konservatif → tidak ada piksel yang berubah.
// Aman untuk bayangan: yang didaftarkan hanya mesh warna dengan castShadow=false (bayangannya digambar mesh
// `baked-shadow` terpisah yang tidak disentuh di sini). Dijalankan di scene.onBeforeRender: kamera & frustum
// yang SAMA dengan render saat itu (tanpa jeda satu frame), juga benar untuk render kedua post/foto.
const BOXED = new Map<THREE.Mesh, { box: THREE.Box3; at: THREE.Matrix4 } | null>()
const cullFr = new THREE.Frustum()
const cullM = new THREE.Matrix4()
export function boxCull(camera: THREE.Camera) {
  const on = perfOpt.on
  if (on) {
    camera.updateMatrixWorld()
    cullFr.setFromProjectionMatrix(cullM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
  }
  for (const [m, e] of BOXED) {
    if (!on) {
      m.visible = true
      m.geometry.drawRange.count = Infinity
      continue
    }
    let c = e
    // kotak dunia dihitung sekali; dihitung ulang hanya kalau induknya ternyata berpindah
    if (!c || !c.at.equals(m.matrixWorld)) {
      const g = m.geometry
      if (!g.boundingBox) g.computeBoundingBox()
      c = { box: g.boundingBox!.clone().applyMatrix4(m.matrixWorld), at: m.matrixWorld.clone() }
      BOXED.set(m, c)
    }
    m.visible = cullFr.intersectsBox(c.box)
    // Grafik-ringan LOD: indeks petak tersusun [potongan besar][potongan kecil < CAST_MIN]. Petak yang titik
    // terdekatnya > LOD_FAR m dari kamera hanya menggambar potongan besar — kerikil, bunga pot, kenop, papan
    // kecil di sana < ±3 px layar & tertutup kabut. Tetap 1 call, tanpa geometri baru.
    if (m.visible) {
      const g = m.geometry
      const cast = g.userData.cast as number | undefined
      if (cast !== undefined && cast < g.index!.count) {
        const far = c.box.distanceToPoint(camera.position) > LOD_FAR
        if (far && cast === 0) m.visible = false // petak jauh yang isinya hanya potongan kecil
        else g.drawRange.count = far ? cast : Infinity
      }
    }
  }
}
const LOD_FAR = 22
/** pasang sekali per scene (dilepas saat unmount) */
export function installBoxCull(scene: THREE.Scene) {
  const prev = scene.onBeforeRender
  scene.onBeforeRender = function (renderer, sc, camera, ...rest) {
    boxCull(camera)
    prev.call(this, renderer, sc, camera, ...rest)
  }
  if (HOOKS) Object.assign(window, { __boxed: BOXED })
  return () => {
    scene.onBeforeRender = prev
    for (const m of BOXED.keys()) m.visible = true
  }
}

/** pasang sekali per renderer: mesh bayangan gabungan hanya tampil selama peta bayangan digambar */
export function shadowOnlyPass(gl: THREE.WebGLRenderer) {
  const sm = gl.shadowMap as THREE.WebGLShadowMap & { __shadowOnly?: boolean }
  if (sm.__shadowOnly) return
  sm.__shadowOnly = true
  const render = sm.render.bind(sm)
  sm.render = (...a: Parameters<typeof sm.render>) => {
    // perfOpt.on=false (uji A/B lewat hook tes): cara lama — tiap mesh gabungan membuat bayangannya sendiri
    const on = perfOpt.on
    if (on) for (const s of SHADOW_ONLY) s.visible = true
    else for (const [m, s] of SHADOW_SRC) if (SHADOW_ONLY.has(s)) m.castShadow = true
    // desa: tokoh & kucing keluar dari peta bayangan (cache), bayangannya = kontak berarah
    const dyn: THREE.Object3D[] = []
    if (sunShadow.on) for (const r of DYN_CASTERS) r.traverse((o) => o.castShadow && dyn.push(o))
    for (const o of dyn) o.castShadow = false
    try {
      render(...a)
    } finally {
      if (on) for (const s of SHADOW_ONLY) s.visible = false
      else for (const [m] of SHADOW_SRC) m.castShadow = false
      for (const o of dyn) o.castShadow = true
    }
  }
}

/** satukan bagian-bagian satu model yang materialnya hanya beda warna (untuk di-instance sekaligus) */
export function mergeParts<T extends { geometry: THREE.BufferGeometry; material: THREE.Material; matrix: THREE.Matrix4 }>(parts: T[]): { geometry: THREE.BufferGeometry; material: THREE.Material; matrix: THREE.Matrix4 }[] {
  const groups = new Map<string, Src[]>()
  for (const p of parts) {
    const k = matKey(p.material)
    let list = groups.get(k)
    if (!list) groups.set(k, (list = []))
    list.push({ mesh: new THREE.Mesh(p.geometry, p.material), at: p.matrix, bone: 0 })
  }
  return [...groups.values()].map((l) =>
    l.length < 2 ? { geometry: l[0].mesh.geometry, material: l[0].mesh.material as THREE.Material, matrix: l[0].at } : { geometry: mergeSources(l, false), material: mergedMaterial(l[0].mesh.material as THREE.Material), matrix: new THREE.Matrix4() },
  )
}

// ---------------------------------------------------------------------------
// Geometri kulit per bentuk+warna tokoh. Kuncinya memuat warna (Chibi: JSON [look, rig]), jadi wajib LRU + dispose
// (GRILL K2): tokoh yang tidak tampil lagi dibuang setelah SKIN_IDLE kulit lain menganggur. Tokoh cerita & pelanggan
// toko dipin lewat holdLook() (Chibi.tsx).
export const SKIN_IDLE = 6
export const skins = new RefCache<THREE.BufferGeometry[]>(SKIN_IDLE, (gs) => gs.forEach((g) => g.dispose()))
/**
 * Ubah mesh-mesh di bawah sendi (grup) jadi SkinnedMesh di `root`. Sendi = induk tiap mesh.
 * `key` = penanda bentuk (geometri hasil dipakai bersama antar-tokoh yang sama). `skip` = mesh yang
 * tetap sendiri (wajah, kumis). Mengembalikan mesh baru & mesh asal.
 */
const objKeys = new WeakMap<object, string>()
let objN = 0
// kunci objek (model kucing) → string tetap per objek
const keyOf = (k: unknown) => (typeof k === 'string' ? k : k && typeof k === 'object' ? (objKeys.get(k) ?? (objKeys.set(k, `#obj${++objN}`), objKeys.get(k)!)) : String(k))
export function skinRigid(root: THREE.Object3D, rawKey: unknown, bound: THREE.Sphere, skip: (m: THREE.Mesh) => boolean = () => false) {
  const key = keyOf(rawKey)
  const bones: THREE.Object3D[] = []
  const groups = new Map<string, Src[]>()
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh || Array.isArray(mesh.material) || mesh.material.transparent || skip(mesh)) return
    const b = mesh.parent!
    if (!bones.includes(b)) bones.push(b)
    mesh.updateMatrix()
    const k = matKey(mesh.material)
    let list = groups.get(k)
    if (!list) groups.set(k, (list = []))
    list.push({ mesh, at: mesh.matrix.clone(), bone: bones.indexOf(b) })
  })
  const geos = skins.acquire(key, () => [...groups.values()].map((l) => mergeSources(l, true)))
  let released = false
  // verteks disimpan dalam ruang sendi masing-masing → matriks balik tulang = identitas
  const skeleton = new THREE.Skeleton(
    bones as THREE.Bone[],
    bones.map(() => new THREE.Matrix4()),
  )
  const box = new THREE.Box3().setFromCenterAndSize(bound.center, new THREE.Vector3(1, 1, 1).multiplyScalar(bound.radius * 2))
  const sources: THREE.Mesh[] = []
  const meshes = [...groups.values()].map((list, i) => {
    const m = list[0].mesh.material as THREE.Material
    const out = new THREE.SkinnedMesh(geos[i], mergedMaterial(m))
    out.bind(skeleton, new THREE.Matrix4())
    out.boundingSphere = bound.clone()
    out.boundingBox = box.clone()
    out.castShadow = list.some((s) => s.mesh.castShadow)
    out.receiveShadow = list.some((s) => s.mesh.receiveShadow)
    out.raycast = () => {} // ketukan tetap mengenai mesh asal (tersembunyi), tanpa menghitung kulit di CPU
    out.matrixAutoUpdate = false
    for (const s of list) sources.push(s.mesh)
    return out
  })
  return {
    meshes,
    sources,
    dispose: () => {
      skeleton.dispose()
      if (released) return
      released = true
      skins.release(key)
    },
  }
}

/**
 * Fase 3: rakit beberapa potongan (geometri + material toon polos + matriks) jadi SATU mesh warna-verteks,
 * memakai material gabungan yang sama dengan bakeStatic. Dipakai barang hias & kotak antaran:
 * satu draw call berapa pun banyak potongannya. Semua potongan harus memakai material dengan kunci sama
 * (toon polos tanpa emisif) — warnanya pindah ke verteks.
 */
export function mergeTinted(parts: { geo: THREE.BufferGeometry; mat: THREE.Material; at: THREE.Matrix4 }[]) {
  const list: Src[] = parts.map((p) => ({ mesh: new THREE.Mesh(p.geo, p.mat), at: p.at, bone: 0 }))
  const geometry = mergeSources(list, false)
  geometry.computeBoundingSphere()
  return { geometry, material: mergedMaterial(parts[0].mat) }
}
