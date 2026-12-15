import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { cozyApi, HIDE_CALLS, HIDE_COUNT_MS, HIDE_SPOTS, spotKey, TOD_NAME, useCozy, type HideCat, type Tod } from '../cozy'
import { useChapter, talking } from '../dialog'
import { snd } from '../audio'
import { meow, sfx } from '../sfx'
import { toast } from '../toast'
import { earnExtra } from '../stickers'
import { useGame } from '../store'
import { useFinale, useTheater } from '../theater'
import { burst } from './fx'
import { useCh } from './chState'
import { choco, cotton } from './Cats'
import { nav, resolve } from './nav'
import { leafPuff } from './Props'
import { toonClean } from './toon'
import { HOOKS } from '../hooks'
import { openCatMenu } from '../catmenu'
import { festAdd } from '../festival'
import { earnBonus } from '../econ'

// Bagian 3D dari mekanik santai (lihat ../cozy.ts): petak umpet, motor bebas, pilihan waktu.

const CATS = { choco, cotton }
if (HOOKS) Object.assign(window, { __cozy: { useCozy, cozyApi, openCatMenu, startRide: () => startRide() } })
// posisi tempat sembunyi yang sudah dipastikan bisa dijangkau (dihitung sekali)
let spots: [number, number][] | null = null
function spotAt(i: number): [number, number] {
  if (!spots)
    spots = HIDE_SPOTS.map(([x, z]) => {
      const p = new THREE.Vector3(x, 0, z)
      resolve(p, 'village', 0.4)
      return [p.x, p.z]
    })
  return spots[i]
}

/** dipakai Cats.tsx: kalau kucing sedang bersembunyi, kembalikan titik sembunyinya */
export function hideHold(cat: HideCat): [number, number] | null {
  const h = useCozy.getState().hide
  if (!h || h.found[cat] || nav.scene !== 'village') return null
  return spotAt(h.spot[cat])
}

const pick = (list: number[]) => list[Math.floor(Math.random() * list.length)]
// arah mata angin dari pemain ke titik (untuk petunjuk suara meong)
function direction(x: number, z: number) {
  const dx = x - nav.pos.x
  const dz = z - nav.pos.z
  const d = Math.hypot(dx, dz)
  if (d < 4) return 'dekat sekali'
  const a = Math.atan2(dx, -dz) // 0 = utara (-z)
  const names = ['utara', 'timur laut', 'timur', 'tenggara', 'selatan', 'barat daya', 'barat', 'barat laut']
  return `dari arah ${names[Math.round(((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8]}`
}

function canPlay() {
  const g = useGame.getState()
  return g.phase === 'world' && nav.scene === 'village' && !useCh.getState().id && useFinale.getState().step === 'off' && useTheater.getState().stage === 'idle' && g.mochi === 'home'
}

cozyApi.startHide = () => {
  if (!canPlay()) return toast('petak umpet bisa dimainkan di desa, saat Choco & Cotton menemanimu', 2600)
  if (useCozy.getState().hide) return
  const g = useGame.getState()
  // tempat yang belum pernah ditemukan didahulukan, supaya semua tempat lama-lama terlihat
  const fresh = (cat: HideCat) => {
    const all = HIDE_SPOTS.map((s, i) => [s, i] as const).filter(([s]) => s[3] === cat).map(([, i]) => i)
    const left = all.filter((i) => !g.hideSeen.includes(spotKey(i)))
    return pick(left.length ? left : all)
  }
  const now = performance.now()
  useCozy.setState({ hide: { spot: { choco: fresh('choco'), cotton: fresh('cotton') }, found: { choco: false, cotton: false }, calls: HIDE_CALLS, t0: now + HIDE_COUNT_MS, counting: now + HIDE_COUNT_MS } })
  meow(1.1, 0.14)
  setTimeout(() => meow(1.4, 0.12), 260)
  toast('tutup mata… hitung sampai sepuluh 🙈  (Choco & Cotton sembunyi)', 3000)
}

cozyApi.stopHide = (quiet = false) => {
  if (!useCozy.getState().hide) return
  useCozy.setState({ hide: null })
  if (!quiet) toast('petak umpet selesai. Choco & Cotton balik ke sampingmu', 2400)
}

cozyApi.call = () => {
  const h = useCozy.getState().hide
  if (!h || h.calls <= 0 || performance.now() < h.counting) return
  const left = (['choco', 'cotton'] as HideCat[]).filter((c) => !h.found[c])
  if (!left.length) return
  useCozy.setState({ hide: { ...h, calls: h.calls - 1 } })
  const now = performance.now()
  left.forEach((c, k) => {
    const who = CATS[c]
    setTimeout(() => meow(c === 'choco' ? 1.05 : 1.4, 0.2), k * 500)
    who.bubble = '?'
    who.bubbleUntil = now + 4500
  })
  const lines = left.map((c) => {
    const [x, z] = spotAt(h.spot[c])
    return `${c === 'choco' ? 'Choco' : 'Cotton'}: meong~ (${direction(x, z)})`
  })
  toast(lines.join(' · '), 3600)
}

function found(cat: HideCat) {
  const h = useCozy.getState().hide
  if (!h) return
  const g = useGame.getState()
  const i = h.spot[cat]
  const [x, z] = spotAt(i)
  const next = { ...h, found: { ...h.found, [cat]: true } }
  useCozy.setState({ hide: next })
  const who = CATS[cat]
  who.bubble = '♥'
  who.bubbleUntil = performance.now() + 2200
  meow(cat === 'choco' ? 1.1 : 1.45, 0.2)
  snd.sparkle()
  burst(x, 0.6, z)
  g.addBond(cat, 0.4)
  if (!g.hideSeen.includes(spotKey(i))) useGame.setState({ hideSeen: [...g.hideSeen, spotKey(i)] })
  const name = cat === 'choco' ? 'Choco' : 'Cotton'
  if (next.found.choco && next.found.cotton) {
    // ronde selesai: hadiah kecil, tanpa skor/bintang (tidak ada yang bisa "kalah")
    const pay = earnBonus(10)
    festAdd('umpet')
    toast(`ketemu ${name} ${HIDE_SPOTS[i][2]}! dua-duanya ketemu ♥${pay ? ` +${pay} ✿` : ''}`, 3200)
    if (HIDE_SPOTS.every((_, k) => useGame.getState().hideSeen.includes(spotKey(k)))) earnExtra('umpet')
    setTimeout(() => useCozy.setState({ hide: null }), 1800)
  } else toast(`ketemu ${name} ${HIDE_SPOTS[i][2]}! ♥`, 2400)
}

// C1: waktu pilihan setelah tamat
cozyApi.pickTod = (t: Tod) => {
  const g = useGame.getState()
  useCozy.setState({ picker: false })
  if (!g.flags.includes('concluded')) return
  useGame.setState({ tod: t })
  sfx('fx_page_flip', 0.4)
  const lines: Record<Tod, string> = {
    0: 'pagi yang cerah. kata Pak Roti, roti pagi baru keluar oven ☀',
    1: 'langit mulai jingga. Kakek Laut bilang ikan suka naik waktu senja 🌇',
    2: 'malam yang tenang. kunang-kunang mulai keluar di taman ☾',
  }
  toast(lines[t], 3600)
  const key = 'tod-' + t
  if (!g.flags.includes(key)) {
    g.flag(key)
    const pay = earnBonus(10)
    setTimeout(() => toast(`pertama kali melihat desa waktu ${TOD_NAME[t]}${pay ? ` · +${pay} ✿` : ''}`, 2600), 3700)
    const seen = [0, 1, 2].every((k) => useGame.getState().flags.includes('tod-' + k))
    if (seen) setTimeout(() => earnExtra('waktu'), 6400)
  }
}

// C3: motor bebas (tanpa gerbang, tanpa waktu). Diparkir otomatis sebelum adegan cerita.
cozyApi.park = () => {
  if (!useCozy.getState().ride) return
  useCozy.setState({ ride: false })
  if (!useCh.getState().id) nav.ride = false
  snd.door()
}
export function startRide() {
  const g = useGame.getState()
  if (g.phase !== 'world' || nav.scene !== 'village' || useCh.getState().id || useTheater.getState().stage !== 'idle' || !g.solved.includes('route')) return
  cozyApi.stopHide(true)
  useCozy.setState({ ride: true })
  nav.ride = true
  nav.path = []
  nav.target = null
  snd.door()
  toast('naik motor keliling desa · santai saja, tidak ada waktu & gerbang', 2800)
}

const BUSH_MAT = (() => {
  let m: THREE.Material | null = null
  return () => (m ??= toonClean('#5fae55'))
})()

export function Cozy() {
  const bush = useRef<(THREE.Mesh | null)[]>([])
  // desa dilepas (masuk rumah, ganti adegan): motor diparkir & petak umpet berhenti diam-diam,
  // supaya pemain tidak "naik motor" di dalam rumah
  useEffect(
    () => () => {
      cozyApi.park()
      cozyApi.stopHide(true)
    },
    [],
  )
  const geo = useMemo(() => leafPuff(1), [])
  useFrame(({ clock }) => {
    const S = useCozy.getState()
    const g = useGame.getState()
    const now = performance.now()
    // motor: parkir sendiri saat cerita/tantangan/adegan lain mengambil alih
    if (S.ride) {
      const story = g.phase !== 'world' || nav.scene !== 'village' || !!useCh.getState().id || useTheater.getState().stage !== 'idle' || useFinale.getState().step !== 'off' || !!useChapter.getState().id
      if (story) cozyApi.park()
      else nav.ride = true
    }
    const h = S.hide
    // petak umpet: berhenti diam-diam kalau dunia berganti (masuk rumah, tantangan, finale)
    if (h && !canPlay() && !talking()) cozyApi.stopHide(true)
    const H = useCozy.getState().hide
    ;(['choco', 'cotton'] as HideCat[]).forEach((cat, k) => {
      const m = bush.current[k]
      if (!m) return
      if (!H || H.found[cat]) {
        m.visible = false
        return
      }
      const [x, z] = spotAt(H.spot[cat])
      m.visible = true
      const d = Math.hypot(nav.pos.x - x, nav.pos.z - z)
      // semak bergoyang saat didekati; lama tidak ketemu → goyangnya terlihat dari lebih jauh (bantuan halus)
      const reach = (now - H.t0) / 1000 > 100 ? 12 : 6
      const t = clock.elapsedTime
      const near = d < reach && now > H.counting ? 1 - d / reach : 0
      const wig = near * (0.5 + 0.5 * Math.sin(t * 1.3 + k)) > 0.25 ? Math.sin(t * 16 + k) * 0.07 * (0.4 + near) : 0
      m.position.set(x + 0.05, 0.3, z + 0.05)
      m.scale.set(0.6, 0.42, 0.6)
      m.rotation.set(wig, k, -wig * 0.6)
      if (now > H.counting && d < 1.35 && !talking()) found(cat)
    })
  })
  return (
    <group>
      {[0, 1].map((k) => (
        <mesh key={k} ref={(m) => void (bush.current[k] = m)} geometry={geo} material={BUSH_MAT()} visible={false} castShadow={false} name="umpet-semak" />
      ))}
    </group>
  )
}
