import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import { HOOKS } from '../hooks'
import { PHOTO_W, photoPay, savePhoto, todayReqs, usePhotoMode, type Shot } from '../photo'
import { snd } from '../audio'
import { toast } from '../toast'
import { useGame } from '../store'
import { choco, cotton } from './Cats'
import { daytime } from './daytime'
import { FOUNTAIN, nav, WINDMILL, LIGHTHOUSE } from './nav'
import { LITE } from './quality'

// C4: jepretan dari kanvas 3D. Dijalankan SETELAH Post merender (prioritas 2 > Post 1) di tugas yang sama,
// jadi isi kanvas masih utuh tanpa preserveDrawingBuffer. HUD (DOM) tidak ikut → foto bersih.

if (HOOKS) Object.assign(window, { __photo: { usePhotoMode } })
const v = new THREE.Vector3()
function inFrame(cam: THREE.Camera, x: number, y: number, z: number, m = 0.88) {
  v.set(x, y, z).project(cam)
  return v.z < 1 && Math.abs(v.x) < m && Math.abs(v.y) < m
}
function readShot(cam: THREE.Camera): Shot {
  const g = useGame.getState()
  const cp = cam.position
  const cat = (c: typeof choco | typeof cotton, wear: boolean) => ({
    seen: inFrame(cam, c.a.x, 0.45, c.a.z),
    d: Math.hypot(c.a.x - cp.x, c.a.z - cp.z),
    pose: c.pose as string,
    wear,
  })
  const village = nav.scene === 'village'
  return {
    scene: nav.scene,
    choco: cat(choco, !!g.wear.choco),
    cotton: { ...cat(cotton, !!g.wear.cotton), fountain: Math.hypot(cotton.a.x - FOUNTAIN.x, cotton.a.z - FOUNTAIN.z) },
    daytime: Math.max(0, daytime.v),
    ride: village && nav.ride && inFrame(cam, nav.pos.x, 0.6, nav.pos.z),
    beach: village && nav.pos.z > 24,
    windmill: village && inFrame(cam, WINDMILL[0], 3, WINDMILL[1], 0.8) && Math.hypot(WINDMILL[0] - cp.x, WINDMILL[1] - cp.z) < 32,
    house: village && inFrame(cam, 0, 1.2, -5.2, 0.8) && Math.hypot(cp.x, cp.z + 5) < 16,
    // Fase 4: mercusuar Pulau Cemara terlihat di bingkai
    lighthouse: village && inFrame(cam, LIGHTHOUSE[0], 3.5, LIGHTHOUSE[1], 0.8) && Math.hypot(LIGHTHOUSE[0] - cp.x, LIGHTHOUSE[1] - cp.z) < 30,
  }
}

export function PhotoMode() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const last = useRef({ snap: usePhotoMode.getState().snap, t: 0 })
  const tmp = useRef<HTMLCanvasElement | null>(null)
  useFrame(({ camera, clock }) => {
    const P = usePhotoMode.getState()
    // jepretan yang tertunda tetap diproses walau mode foto baru saja ditutup (jepret lalu langsung "selesai")
    if (!P.on && P.snap === last.current.snap) return
    // petunjuk langsung: permintaan yang sudah cocok di bidikan sekarang (4× per detik)
    if (P.on && clock.elapsedTime - last.current.t > 0.25) {
      last.current.t = clock.elapsedTime
      const s = readShot(camera)
      const live = todayReqs(useGame.getState()).filter((r) => r.ok(s)).map((r) => r.id)
      if (live.join() !== P.live.join()) usePhotoMode.setState({ live })
    }
    if (P.snap === last.current.snap) return
    last.current.snap = P.snap
    // mode ringan: R3F baru menggambar SETELAH semua useFrame → gambar frame ini dulu supaya kanvas berisi
    if (LITE) gl.render(scene, camera)
    const src = gl.domElement
    const c = (tmp.current ??= document.createElement('canvas'))
    c.width = PHOTO_W
    c.height = Math.round((PHOTO_W * src.height) / src.width)
    const x = c.getContext('2d')!
    x.drawImage(src, 0, 0, c.width, c.height)
    let url = ''
    try {
      url = c.toDataURL('image/jpeg', 0.8)
    } catch {
      url = ''
    }
    if (!url.startsWith('data:image/jpeg') || url.length < 2000) {
      toast('fotonya belum berhasil diambil, coba sekali lagi ya', 2400)
      return
    }
    snd.pop()
    const got = savePhoto(url, readShot(camera))
    toast(got.length ? `foto tersimpan di album ♥ permintaan terpenuhi: ${got.join(', ')}${photoPay ? ` · +${photoPay} ✿` : ''}` : 'foto tersimpan di album ♥', 3200)
    // Prioritas > 0 mematikan render otomatis R3F. Mode penuh: Post (prioritas 1) yang menggambar, foto dibaca
    // sesudahnya (2). Mode ringan: TIDAK ada Post yang menggambar → harus prioritas 0, kalau tidak layar kosong.
  }, LITE ? 0 : 2)
  return null
}
