import * as THREE from 'three'
import { HOOKS } from '../hooks'
import type { Speaker } from '../content'
import { useDialog, useChapter } from '../dialog'
import { useFinale, useShot } from '../theater'
import { catFocus, choco, cotton } from './Cats'
import { KID, LAYOUT, nav, PIER, ROTI, TREES, type Scene } from './nav'

// "Sutradara" kamera: memilih shot sinematik sesuai apa yang sedang terjadi.
// CameraRig di Stage memakai hasilnya kalau ada; kalau null, kamera ikut pemain seperti biasa.

// posisi tokoh yang bergerak (diisi tiap frame oleh komponennya)
export const actors = { galih: { x: 1.9, z: -2.2 } }

const MELATI: [number, number] = [27.4, -3.7]
export function speakerAt(sp: Speaker, scene: Scene): [number, number] | null {
  if (scene === 'room') {
    if (sp === 'me') return [actors.galih.x, actors.galih.z]
    if (sp === 'oyen') return [choco.a.x, choco.a.z]
    return null
  }
  switch (sp) {
    case 'melati':
      return MELATI
    case 'roti':
      return ROTI
    case 'laut':
      return [PIER.x0 + 0.75, PIER.z]
    case 'bintang':
      return KID
    case 'oyen':
      return [choco.a.x, choco.a.z]
    case 'mochi':
      return [cotton.a.x, cotton.a.z]
    default:
      return null
  }
}

export interface Shot {
  pos: THREE.Vector3
  look: THREE.Vector3
  speed: number
  fov?: number
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
let lastSpeaker: { lines: unknown; at: [number, number] | null; key: string; w: [number, number] } = { lines: null, at: null, key: '', w: [0.7, 0] }

// Dialog: two-shot pemain + lawan bicara dari samping, agak rendah. Narator: dekat ke pemain.
function dialogShot(scene: Scene, portrait: boolean): Shot | null {
  const { lines, i } = useDialog.getState()
  const line = lines[i]
  if (!line) {
    lastSpeaker = { lines: null, at: null, key: '', w: [0.7, 0] }
    return null
  }
  // adegan kucing (Cotton bangun, saling menyundul, dst.): shot rendah dekat kucing, pemain di sisi
  const cf = scene === 'village' ? catFocus() : null
  if (cf) {
    if (lastSpeaker.lines !== lines) lastSpeaker = { lines, at: null, key: '', w: [0.7, 0] }
    const d = portrait ? 3.6 : 2.5
    const base = Math.atan2(nav.pos.x - cf[0], nav.pos.z - cf[1])
    const put = (o: number) => new THREE.Vector3(cf[0] + Math.sin(base + o) * d, portrait ? 1.5 : 0.95, cf[1] + Math.cos(base + o) * d)
    const key = `cat${i}`
    if (lastSpeaker.key !== key) {
      lastSpeaker.key = key
      // dari samping garis pemain–kucing: kucing tidak tertutup badan pemain
      const clear = (o: number) => {
        const p = put(o)
        const sx = cf[0] - p.x
        const sz = cf[1] - p.z
        const L = Math.hypot(sx, sz) || 1
        const t = THREE.MathUtils.clamp(((nav.pos.x - p.x) * sx + (nav.pos.z - p.z) * sz) / (L * L), 0, 1)
        const off = Math.hypot(p.x + sx * t - nav.pos.x, p.z + sz * t - nav.pos.z)
        return off > 0.55 && !blocked(p, cf[0], cf[1], scene)
      }
      lastSpeaker.w = [[1.7, -1.7, 2.2, -2.2, 1.3, -1.3, 2.7, -2.7].find(clear) ?? 1.7, 0]
    }
    return { pos: put(lastSpeaker.w[0]), look: new THREE.Vector3(cf[0], portrait ? 0.05 : 0.3, cf[1]), speed: 2.2, fov: portrait ? 50 : 40 }
  }
  let at = speakerAt(line[0], scene)
  if (lastSpeaker.lines !== lines) lastSpeaker = { lines, at: null, key: '', w: [0.7, 0] }
  if (at) lastSpeaker.at = at
  else at = lastSpeaker.at // narator: tetap di shot terakhir
  const px = nav.pos.x
  const pz = nav.pos.z
  const zoom = portrait ? 1.55 : 1
  if (!at || Math.hypot(at[0] - px, at[1] - pz) > 7) {
    // sendirian: close-up sedikit dari samping depan
    const d = 3.6 * zoom
    // kamera di depan wajah (arah hadap), digeser sedikit ke samping: wajah selalu terlihat
    // w di luar ±2: kamera di belakang bahu (dipakai kalau depan wajah tertutup tembok/rumah)
    const put = ([w, up]: [number, number]) => {
      const a = nav.heading + (Math.abs(w) > 2 ? Math.PI + (w - Math.sign(w) * 3) * 0.8 : w * 0.8)
      const r = d * 0.95 - up * 0.3
      return new THREE.Vector3(px + Math.sin(a) * r, 1.7 + zoom * 0.6 + up, pz + Math.cos(a) * r)
    }
    const key = `solo${i}`
    if (lastSpeaker.key !== key || blocked(put(lastSpeaker.w), px, pz, scene)) {
      lastSpeaker.key = key
      lastSpeaker.w = ANGLES.find((w) => !blocked(put(w), px, pz, scene)) ?? BEHIND.find((w) => !blocked(put(w), px, pz, scene)) ?? [0, 3.5]
    }
    return {
      pos: put(lastSpeaker.w),
      look: new THREE.Vector3(px, portrait ? 0.15 : 0.45, pz),
      speed: 2.2,
    }
  }
  const mx = (px + at[0]) / 2
  const mz = (pz + at[1]) / 2
  const dx = at[0] - px
  const dz = at[1] - pz
  const sep = Math.hypot(dx, dz) || 1
  // tegak lurus garis keduanya, pilih sisi yang menghadap kamera biasa (+z)
  let nx = -dz / sep
  let nz = dx / sep
  if (nz < 0) {
    nx = -nx
    nz = -nz
  }
  const dist = THREE.MathUtils.clamp(sep * 1.25 + 2.4, 3.3, 7) * zoom
  const place = ([w, up]: [number, number]) => {
    const vx = nx * w
    const vz = nz * w + 0.55
    const vl = Math.hypot(vx, vz)
    const d = dist * (up ? 0.8 : 1)
    return new THREE.Vector3(mx + (vx / vl) * d, 1.25 + d * 0.22 + up, mz + (vz / vl) * d)
  }
  // pilih sudut yang tidak terhalang pohon/bangunan; dikunci per baris supaya tidak loncat-loncat
  const key = `${i}`
  if (lastSpeaker.key !== key || blocked(place(lastSpeaker.w), mx, mz, scene)) {
    lastSpeaker.key = key
    lastSpeaker.w = ANGLES.find((w) => !blocked(place(w), mx, mz, scene)) ?? [0, 3.5]
  }
  return {
    pos: place(lastSpeaker.w),
    // titik pandang di bawah kepala: tokoh naik ke atas layar, tidak tertutup kotak dialog
    look: new THREE.Vector3(mx, portrait ? 0.1 : 0.55, mz),
    speed: 2.4,
    fov: portrait ? 50 : 36,
  }
}

// Apakah garis pandang kamera → titik tengah tertutup pohon atau bangunan?
function blocked(cam: THREE.Vector3, mx: number, mz: number, scene: Scene = 'village') {
  const n = 16
  for (let k = 1; k < n; k++) {
    // bagian dekat tokoh boleh dekat benda (tokoh memang berdiri di depan toko)
    if (k > n * 0.7) break
    const x = cam.x + ((mx - cam.x) * k) / n
    const z = cam.z + ((mz - cam.z) * k) / n
    const y = cam.y + ((0.8 - cam.y) * k) / n
    if (scene === 'room') {
      // perabot tinggi di ruangan: rak, kereta popcorn, meja kerja (kotak tabrakan)
      for (const b of LAYOUT.room.boxes) if (y < 1.2 && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return true
      if (Math.abs(cam.x) > 4.6 || cam.z < -3.6) return true
      continue
    }
    for (const [tx, tz, sc] of TREES) if (y < 3.1 * sc && Math.hypot(x - tx, z - tz) < 1.25 * sc) return true
    // gerbang "DESA KITA" (tiang + papan) di z 12.3
    if (y < 3.8 && Math.abs(x) < 2.3 && Math.abs(z - 12.3) < 0.7) return true
    for (const b of LAYOUT.village.boxes) if (y < 3.2 && x > b.x0 - 0.2 && x < b.x1 + 0.2 && z > b.z0 - 0.2 && z < b.z1 + 0.2) return true
  }
  return false
}

// kandidat sudut [geser samping, naik]: kalau semua terhalang, kamera naik melewati pohon
const ANGLES: [number, number][] = [0.7, -0.7, 0.3, -0.3, 0, 1.4, -1.4].flatMap((w) => [[w, 0]] as [number, number][]).concat([0.4, -0.4, 0].map((w) => [w, 2.6] as [number, number]))

// sudut cadangan di belakang bahu (w = 3 ± geser)
const BEHIND: [number, number][] = [
  [3.4, 0],
  [-3.4, 0],
  [3, 0.8],
]

// titik tujuan establishing shot wilayah (diisi Stage saat pemain masuk wilayah baru)
export const regionShot = { center: [0, 0] as [number, number], from: [0, 10, 10] as [number, number, number] }
// shot "lihat ke sana" untuk tantangan (posisi kamera & titik pandang diisi pemanggil)
export const lookShot = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 50 }
// alat bukti (dev saja): shot "look" dengan durasi panjang untuk screenshot close-up tokoh
if (HOOKS) Object.assign(window, { __look: lookShot, __useShot: useShot })

// Shot sementara yang dipicu kejadian (gulungan didapat, kartu bab, masuk ruangan).
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches

function eventShot(scene: Scene, portrait: boolean, now: number, normal: THREE.Vector3, normalLook: THREE.Vector3): Shot | null {
  const s = useShot.getState()
  // gerak kamera besar dilewati untuk yang mengaktifkan "kurangi gerakan"
  if (!s.kind || REDUCED) return null
  const t = (now - s.t0) / s.dur
  if (t >= 1) {
    useShot.setState({ kind: null })
    return null
  }
  const px = nav.pos.x
  const pz = nav.pos.z
  const zoom = portrait ? 1.5 : 1
  if (s.kind === 'reel') {
    // orbit rendah mengelilingi pemain
    const a = nav.heading + Math.PI * 0.85 + ease(t) * 1.4
    const r = 3.4 * zoom
    return { pos: new THREE.Vector3(px + Math.sin(a) * r, 1.0 + t * 1.2, pz + Math.cos(a) * r), look: new THREE.Vector3(px, 0.75, pz), speed: 3.5, fov: 44 }
  }
  if (s.kind === 'chapter') {
    // crane naik tinggi lalu turun lagi
    const k = Math.sin(Math.PI * Math.min(1, t * 1.15))
    const pos = normal.clone().add(new THREE.Vector3(Math.sin(t * 1.5) * 4, 6 * k, 5 * k))
    return { pos, look: normalLook.clone(), speed: 1.6 }
  }
  if (s.kind === 'enter' && scene === 'room') {
    // establishing: dari atas depan ruangan, menukik ke pemain
    const wide = new THREE.Vector3(-3.5, 9, 11 * zoom)
    return { pos: wide.lerp(normal, ease(t)), look: new THREE.Vector3(0, 1, -1.5).lerp(normalLook, ease(t)), speed: 6 }
  }
  if (s.kind === 'region' && scene === 'village') {
    // establishing shot wilayah baru: dari udara di atas laut, menyapu pulau, lalu turun ke pemain
    const k = ease(Math.min(1, t * 1.25))
    const [cx, cz] = regionShot.center
    const [fx, fy, fz] = regionShot.from
    const wide = new THREE.Vector3(fx, fy + (portrait ? 4 : 0), fz)
    const sweep = new THREE.Vector3(cx + (fx - cx) * 0.4, fy * 0.7, cz + (fz - cz) * 0.55)
    const pos = t < 0.55 ? wide.lerp(sweep, ease(t / 0.55)) : sweep.lerp(normal, ease((t - 0.55) / 0.45))
    const look = new THREE.Vector3(cx, 0.5, cz).lerp(normalLook, k * k)
    return { pos, look, speed: 3.5, fov: portrait ? 56 : 44 }
  }
  if (s.kind === 'look' && scene === 'village') {
    // datang pelan, tahan, lalu kembali ke kamera biasa di akhir
    const back = t > 0.8 ? ease((t - 0.8) / 0.2) : 0
    return { pos: lookShot.pos.clone().lerp(normal, back), look: lookShot.look.clone().lerp(normalLook, back), speed: 2.2, fov: lookShot.fov }
  }
  if (s.kind === 'exit' && scene === 'village') {
    // keluar rumah: dari depan pintu mundur ke kamera biasa
    const close = new THREE.Vector3(px + 1.6, 1.3, pz + 2.6)
    return { pos: close.lerp(normal, ease(t)), look: new THREE.Vector3(px, 1.1, pz).lerp(normalLook, ease(t)), speed: 6 }
  }
  return null
}

// Finale di ruang nonton (lihat Finale di Interior.tsx).
// berdiri di antara meja kecil dan layar, menghadap jendela besar
export const FINALE_PAIR = { her: [-0.42, -1.6] as [number, number], him: [0.42, -1.6] as [number, number] }
function finaleShot(portrait: boolean, now: number): Shot | null {
  const f = useFinale.getState()
  if (f.step === 'off') return null
  const t = (now - f.t0) / 1000
  const z = portrait ? 1.6 : 1
  const [, hz] = FINALE_PAIR.her
  if (f.step === 'dim') {
    // lampu padam: medium shot dari depan-samping, membelakangi layar
    const k = ease(Math.min(1, t / 6))
    return { pos: new THREE.Vector3(0.8 - k * 0.4, 2.9 - k * 0.7, hz + (3.6 - k * 0.8) * z), look: new THREE.Vector3(0, 0.8, hz - 0.4), speed: 1.4, fov: portrait ? 60 : 44 }
  }
  if (f.step === 'reveal') {
    // dari belakang keduanya, rendah, menatap jendela yang terbuka
    const k = ease(Math.min(1, t / 4))
    return {
      pos: new THREE.Vector3(0.9 - k * 0.9, 1.35 + k * 0.2 + (portrait ? 0.9 : 0), hz + 2.2 * z + k * 0.4),
      look: new THREE.Vector3(0, 1.5 + k * 0.9, -6),
      speed: 2,
      fov: portrait ? 62 : 48,
    }
  }
  if (f.step === 'show') {
    // crane pelan naik dan mundur: siluet berdua di depan kembang api
    const k = REDUCED ? 0 : ease(Math.min(1, t / 12))
    const a = REDUCED ? 0 : Math.sin(t * 0.2) * 0.35
    return {
      pos: new THREE.Vector3(Math.sin(a) * 1.6, 1.5 + k * 0.8 + (portrait ? 0.9 : 0), hz + (2.6 + k * 0.9) * z),
      look: new THREE.Vector3(0, 1.8 + k * 0.4, -7),
      speed: 1.2,
      fov: portrait ? 64 : 50,
    }
  }
  // talk / outro: profil berdua yang saling berhadapan, langit di belakang
  const k = f.step === 'outro' ? ease(Math.min(1, t / 6)) : 0
  // agak tinggi dari depan sofa supaya meja kecil & vas tidak menghalangi
  return {
    pos: portrait
      ? new THREE.Vector3(-0.9 - k * 0.3, 1.6 + k * 0.9, hz + 2.6 + k * 1.2)
      : new THREE.Vector3(-0.3 - k * 0.4, 1.6 + k * 0.6, hz + 2.0 + k * 2.4),
    look: portrait ? new THREE.Vector3(0.05, 1.0 + k * 2, hz - 1 - k * 2.5) : new THREE.Vector3(0, 0.95 + k * 1.0, hz - 0.4 - k * 6),
    speed: 1.3,
    fov: portrait ? 62 : 42,
  }
}

export function direct(scene: Scene, portrait: boolean, now: number, normal: THREE.Vector3, normalLook: THREE.Vector3): Shot | null {
  if (scene === 'room') {
    const f = finaleShot(portrait, now)
    if (f) return f
  }
  return dialogShot(scene, portrait) ?? eventShot(scene, portrait, now, normal, normalLook)
}

// kartu bab memicu crane
useChapter.subscribe((s, p) => {
  if (s.id && s.id !== p.id) useShot.setState({ kind: 'chapter', t0: performance.now(), dur: 3200 })
})
