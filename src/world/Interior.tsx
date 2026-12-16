import { useFrame } from '@react-three/fiber'
import { Sparkles, useTexture } from '@react-three/drei'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ALBUM, LOOKS } from '../content'
import { useGame } from '../store'
import { Chibi } from './Chibi'
import { Bouquet } from './Flowers'
import { findPath, nav, walkTo } from './nav'
import { canvasTexture, signCanvas, toon, toonClean, toonMap } from './toon'
import { Prop } from './Models'
import { LITE, TOUCH } from './quality'
import { KitMesh } from './kit/KitMesh'
import { bakeStatic, LIVE } from './batch'
import { StaticBatch } from './StaticBatch'
import { dim, useFinale, useTheater } from '../theater'
import { talking } from '../dialog'
import { chatMe, popcorn } from './actions'
import { DOOR_Z, GALIH_WAIT, LEMARI, SEATS } from './layout'
import { actors, FINALE_PAIR } from './director'
import { NightView } from './Finale'

// Ruang tamu bergaya diorama: dinding belakang dan kiri saja, sisi depan terbuka ke kamera.

function Frame({ src, position, w = 0.8 }: { src: string; position: [number, number, number]; w?: number }) {
  const tex = useTexture(src)
  tex.colorSpace = THREE.SRGBColorSpace
  const img = tex.image as HTMLImageElement
  const h = (w * img.height) / img.width
  return (
    <group position={position}>
      <mesh material={toon('#8a5a3b')}>
        <boxGeometry args={[w + 0.12, h + 0.12, 0.05]} />
      </mesh>
      <mesh position={[0, 0, 0.03]}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  )
}

// Lantai papan kayu madu yang terang.
function floorCanvas() {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const x = c.getContext('2d')!
  let s = 5
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const tones = ['#e9b98a', '#e2b083', '#efc398', '#ddaa7c']
  const rows = 6
  const h = 512 / rows
  for (let row = 0; row < rows; row++) {
    let px = row % 2 ? -140 : 0
    while (px < 512) {
      const w = 180 + r() * 120
      x.fillStyle = tones[Math.floor(r() * tones.length)]
      x.fillRect(px, row * h, w, h)
      // serat kayu halus
      for (let k = 0; k < 5; k++) {
        x.strokeStyle = `rgba(150,95,55,${0.08 + r() * 0.08})`
        x.lineWidth = 1
        const y = row * h + 6 + r() * (h - 12)
        x.beginPath()
        x.moveTo(px + 4, y)
        x.bezierCurveTo(px + w * 0.3, y + 3, px + w * 0.6, y - 3, px + w - 4, y)
        x.stroke()
      }
      x.fillStyle = 'rgba(120,70,40,.35)'
      x.fillRect(px + w - 2, row * h, 2, h)
      px += w
    }
    x.fillStyle = 'rgba(120,70,40,.4)'
    x.fillRect(0, row * h, 512, 2)
  }
  return c
}


// Wallpaper garis-garis lembut dengan titik hati kecil.
let paper: HTMLCanvasElement | null = null
function wallpaperCanvas() {
  if (paper) return paper
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const x = c.getContext('2d')!
  x.fillStyle = '#f6d9d0'
  x.fillRect(0, 0, 128, 128)
  x.fillStyle = '#f0cbc1'
  for (let i = 0; i < 4; i++) x.fillRect(i * 32 + 20, 0, 8, 128)
  x.fillStyle = '#e9a8b2'
  for (let i = 0; i < 4; i++) {
    const cx = i * 32 + 8
    const cy = i % 2 ? 40 : 100
    x.beginPath()
    x.arc(cx - 2, cy, 2.6, 0, Math.PI * 2)
    x.arc(cx + 2, cy, 2.6, 0, Math.PI * 2)
    x.fill()
    x.beginPath()
    x.moveTo(cx - 4.6, cy + 1)
    x.lineTo(cx + 4.6, cy + 1)
    x.lineTo(cx, cy + 6)
    x.fill()
  }
  paper = c
  return c
}
const wallCache = new Map<string, THREE.MeshToonMaterial>()
function wallMat(w: number, h: number) {
  const key = `${w.toFixed(2)}x${h.toFixed(2)}`
  let m = wallCache.get(key)
  if (!m) {
    const t = canvasTexture(wallpaperCanvas())
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(w / 1.1, h / 1.1)
    m = toonMap(t)
    wallCache.set(key, m)
  }
  return m
}

const LIGHT_X = [-4.6, 4.6] as const
const lightY = (t: number) => 3.98 - Math.abs(Math.sin(t * Math.PI * 3)) * 0.2

// Lampu tumbler kecil yang berkelip pelan di atas dinding.
function FairyLights() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const N = 26
  const [x0, x1] = LIGHT_X
  const y = lightY
  const string = useMemo(() => {
    const pts = Array.from({ length: 60 }, (_, i) => new THREE.Vector3(x0 + ((x1 - x0) * i) / 59, y(i / 59) + 0.03, 0))
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.008, 3)
  }, [x0, x1, y])
  const m4 = useMemo(() => new THREE.Matrix4(), [])
  useLayoutEffect(() => {
    const im = ref.current!
    const c = ['#ffd27a', '#ffb3c7', '#bfe6ff'].map((x) => new THREE.Color(x))
    for (let i = 0; i < N; i++) im.setColorAt(i, c[i % 3])
    im.instanceColor!.needsUpdate = true
  }, [])
  useFrame(({ clock }) => {
    const im = ref.current
    if (!im) return
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N
      const k = 0.75 + Math.sin(clock.elapsedTime * 2 + i * 1.3) * 0.25
      im.setMatrixAt(i, m4.makeScale(k, k, k).setPosition(x0 + (x1 - x0) * t, y(t) - 0.04, 0.03))
    }
    im.instanceMatrix.needsUpdate = true
  })
  return (
    <group position={[0, 0, -3.62]}>
      <mesh geometry={string} material={toon('#5b4a3a')} />
      <instancedMesh ref={ref} args={[undefined, undefined, N]} frustumCulled={false}>
        <sphereGeometry args={[0.045, 8, 6]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  )
}

function Balloons({ position, colors, seed = 0 }: { position: [number, number, number]; colors: string[]; seed?: number }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const g = ref.current
    if (!g) return
    g.children.forEach((b, i) => {
      const t = clock.elapsedTime + seed + i * 1.7
      b.rotation.z = Math.sin(t * 0.9) * 0.06
      b.rotation.x = Math.cos(t * 0.7) * 0.05
    })
  })
  return (
    <group ref={ref} position={position} userData={LIVE}>
      {colors.map((c, i) => {
        const a = (i / colors.length) * Math.PI * 2 + seed
        const top: [number, number, number] = [Math.cos(a) * 0.28, 2.1 + (i % 2) * 0.35, Math.sin(a) * 0.2]
        const len = Math.hypot(top[0], top[1], top[2])
        return (
          <group key={i} rotation={[Math.atan2(top[2], top[1]), 0, -Math.atan2(top[0], top[1])]}>
            <StaticBatch>
            <mesh position={[0, len / 2, 0]} material={toon('#f4f1ea')}>
              <cylinderGeometry args={[0.006, 0.006, len, 3]} />
            </mesh>
            <mesh position={[0, len + 0.24, 0]} scale={[1, 1.18, 1]} material={toon(c)} castShadow>
              <sphereGeometry args={[0.24, 18, 14]} />
            </mesh>
            <mesh position={[0, len + 0.01, 0]} material={toon(c)}>
              <coneGeometry args={[0.04, 0.06, 6]} />
            </mesh>
            </StaticBatch>
          </group>
        )
      })}
      <mesh material={toon('#e0526f')} position={[0, 0.06, 0]}>
        <boxGeometry args={[0.14, 0.12, 0.14]} />
      </mesh>
    </group>
  )
}


// ---------------------------------------------------------------------------
// Ruang nonton

// Popcorn yang meletup keluar dari gerobak saat diambil.
function PopFly() {
  const ref = useRef<THREE.Group>(null)
  const seeds = useMemo(() => Array.from({ length: 14 }, (_, i) => [Math.cos(i * 2.4) * (0.6 + (i % 3) * 0.3), 2.2 + (i % 4) * 0.5, Math.sin(i * 2.4) * (0.6 + (i % 3) * 0.3)]), [])
  useFrame(() => {
    const g = ref.current
    if (!g) return
    const k = performance.now() / 1000 - popcorn.t
    g.visible = k < 1.3
    if (!g.visible) return
    g.children.forEach((m, i) => {
      const [vx, vy, vz] = seeds[i]
      const t = Math.max(0, k - (i % 5) * 0.05)
      m.position.set(vx * t, Math.max(-0.35, 1.0 + vy * t - 4.5 * t * t), vz * t)
      m.rotation.set(t * 9 + i, t * 7, 0)
    })
  })
  return (
    <group ref={ref} visible={false} userData={LIVE}>
      {seeds.map((_, i) => (
        <mesh key={i} material={toon(i % 4 ? '#fff6dc' : '#ffd27a')}>
          <dodecahedronGeometry args={[0.055, 0]} />
        </mesh>
      ))}
    </group>
  )
}

// Pintu keluar di dinding kanan: daun pintu terbuka ke lorong yang hangat.
function Door() {
  const wood = toon('#b77b4f')
  const woodD = toon('#8a5a3b')
  const frame = toon('#fffaf2')
  const brass = toon('#f2c14e', { emissive: '#a37514' })
  // lorong hangat tapi tidak "meledak" putih: emisif jingga redup, sisanya dari lampu & bloom
  const hall = toon('#f2c394', { emissive: '#a8622c' })
  return (
    <group>
      {/* kusen */}
      {[-0.62, 0.62].map((dz) => (
        <mesh key={dz} material={frame} position={[4.69, 1.1, DOOR_Z + dz]}>
          <boxGeometry args={[0.16, 2.3, 0.1]} />
        </mesh>
      ))}
      <mesh material={frame} position={[4.69, 2.28, DOOR_Z]}>
        <boxGeometry args={[0.16, 0.1, 1.34]} />
      </mesh>
      {/* lorong di balik pintu: lantai, dinding, cahaya lampu */}
      <mesh material={toon('#c98f62')} position={[5.6, 0.0, DOOR_Z]}>
        <boxGeometry args={[1.7, 0.02, 1.4]} />
      </mesh>
      <mesh material={hall} position={[6.3, 1.6, DOOR_Z]}>
        <boxGeometry args={[0.1, 3.2, 3]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} material={hall} position={[5.55, 1.6, DOOR_Z + s * 0.75]}>
          <boxGeometry args={[1.5, 3.2, 0.1]} />
        </mesh>
      ))}
      <Glow position={[5.3, 1.4, DOOR_Z]} size={1.5} color="#ffb877" />
      {/* daun pintu, terbuka keluar */}
      <group position={[4.78, 0, DOOR_Z + 0.58]} rotation={[0, -1.15, 0]}>
        <mesh material={wood} position={[0, 1.08, -0.56]} castShadow>
          <boxGeometry args={[0.06, 2.14, 1.1]} />
        </mesh>
        {[0.6, 1.5].map((y) => (
          <mesh key={y} material={woodD} position={[-0.035, y, -0.56]}>
            <boxGeometry args={[0.02, 0.62, 0.8]} />
          </mesh>
        ))}
        <mesh material={brass} position={[-0.06, 1.05, -0.98]}>
          <sphereGeometry args={[0.045, 8, 6]} />
        </mesh>
      </group>
      {/* lampu dinding di samping pintu */}
      <group position={[4.66, 2.0, DOOR_Z - 1.0]}>
        <mesh material={brass}>
          <boxGeometry args={[0.06, 0.16, 0.1]} />
        </mesh>
        <mesh material={toon('#fff1c9', { emissive: '#ffcf7a' })} position={[-0.1, 0.12, 0]}>
          <cylinderGeometry args={[0.07, 0.11, 0.16, 10, 1, true]} />
        </mesh>
      </group>
      <Glow position={[4.45, 2.15, DOOR_Z - 1.0]} size={1.1} />
      {/* rak sepatu kecil */}
      <group position={[4.42, 0, DOOR_Z + 1.25]}>
        <mesh material={woodD} position={[0, 0.22, 0]}>
          <boxGeometry args={[0.36, 0.44, 0.8]} />
        </mesh>
        {[-0.2, 0.18].map((dz, i) => (
          <mesh key={dz} material={toon(i ? '#ff9db5' : '#8ecae6')} position={[-0.02, 0.5, dz]} scale={[1, 0.6, 1.6]}>
            <sphereGeometry args={[0.09, 8, 6]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

// Jendela malam di dinding kanan, di atas meja kerja.
function SideWindow() {
  const win = useMemo(() => canvasTexture(windowCanvas()), [])
  const white = toon('#ffffff')
  return (
    <group position={[4.69, 2.35, -1.15]} rotation={[0, -Math.PI / 2, 0]}>
      <mesh material={white}>
        <boxGeometry args={[1.5, 1.3, 0.06]} />
      </mesh>
      <mesh position={[0, 0, 0.035]}>
        <planeGeometry args={[1.34, 1.14]} />
        <meshBasicMaterial map={win} toneMapped={false} />
      </mesh>
      <mesh material={white} position={[0, 0, 0.045]}>
        <boxGeometry args={[0.05, 1.14, 0.02]} />
      </mesh>
      <mesh material={white} position={[0, -0.68, 0.08]}>
        <boxGeometry args={[1.65, 0.06, 0.18]} />
      </mesh>
      {[-0.82, 0.82].map((x) => (
        <mesh key={x} material={toon('#ff9db5')} position={[x, 0.05, 0.08]}>
          <boxGeometry args={[0.2, 1.4, 0.04]} />
        </mesh>
      ))}
    </group>
  )
}

// Bagian depan ruangan (ke arah kamera): karpet bulat, bantal duduk, tanaman. Rendah semua supaya tidak menutupi.
function FrontNook() {
  return (
    <group>
      <mesh material={toon('#f3d9c4')} position={[-1.2, 0.012, 4.9]}>
        <cylinderGeometry args={[1.5, 1.5, 0.02, 40]} />
      </mesh>
      <mesh material={toon('#e9b8a6')} position={[-1.2, 0.02, 4.9]}>
        <torusGeometry args={[1.32, 0.03, 4, 40]} />
      </mesh>
      {[[-2.1, 5.4, '#ffb3c8'], [-0.4, 5.6, '#bde0fe'], [-1.4, 4.2, '#ffd6a5']].map(([x, z, c]) => (
        <mesh key={c as string} material={toon(c as string)} position={[x as number, 0.13, z as number]} scale={[1, 0.45, 1]}>
          <sphereGeometry args={[0.36, 14, 10]} />
        </mesh>
      ))}
      {[[-4.15, 6.6], [4.2, 6.4]].map(([x, z]) => (
        <group key={x} position={[x, 0, z]}>
          <mesh material={toon('#e9876b')} position={[0, 0.2, 0]}>
            <cylinderGeometry args={[0.24, 0.18, 0.4, 12]} />
          </mesh>
          {Array.from({ length: 6 }, (_, i) => (
            <mesh key={i} material={toon(i % 2 ? '#5fb35a' : '#7ccf6c')} position={[Math.cos(i * 1.05) * 0.16, 0.55 + (i % 3) * 0.1, Math.sin(i * 1.05) * 0.16]}>
              <sphereGeometry args={[0.18, 8, 6]} />
            </mesh>
          ))}
        </group>
      ))}
      {/* keranjang mainan Choco */}
      <mesh material={toon('#d9a066')} position={[2.6, 0.16, 5.6]}>
        <cylinderGeometry args={[0.32, 0.26, 0.32, 12]} />
      </mesh>
      <mesh material={toon('#ff8fb1')} position={[2.55, 0.36, 5.55]}>
        <sphereGeometry args={[0.11, 10, 8]} />
      </mesh>
      <mesh material={toon('#8ecae6')} position={[2.72, 0.34, 5.66]}>
        <sphereGeometry args={[0.09, 10, 8]} />
      </mesh>
    </group>
  )
}

function Room() {
  const floor = useMemo(() => {
    const t = canvasTexture(floorCanvas())
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(4, 4.6)
    return t
  }, [])
  const wall = (w: number, h: number) => wallMat(w, h)
  const wainscot = toon('#c9707e')
  const trim = toon('#ffffff')
  // dinding belakang berlubang di balik layar: saat finale layar tergulung, terlihat langit malam
  const H0 = 0.9
  const H1 = 3.55
  const X1 = 2.5
  // dinding samping: dari dinding belakang (z -3.8) sampai ZF; lubang pintu di dinding kanan
  const ZF = 7.6
  const ZL = ZF + 3.8
  const ZM = (ZF - 3.8) / 2
  const D0 = DOOR_Z - 0.6
  const D1 = DOOR_Z + 0.6
  const segs: [number, number][] = [
    [-3.8, D0],
    [D1, ZF],
  ]
  return (
    <group>
      {/* lantai memanjang ke arah kamera supaya bingkai bawah selalu lantai, bukan ruang kosong */}
      <mesh position={[0, -0.1, ZM]} receiveShadow>
        <boxGeometry args={[9.4, 0.2, ZL]} />
        <meshToonMaterial map={floor} color="#ffffff" />
      </mesh>
      <mesh material={toon('#c99a74')} position={[0, -0.45, ZM]}>
        <boxGeometry args={[9.3, 0.5, ZL - 0.1]} />
      </mesh>
      {/* dinding belakang (4 potong mengelilingi lubang) */}
      <mesh material={wall(4.7 - X1, 4.2)} position={[-(4.7 + X1) / 2, 2.1, -3.75]} receiveShadow>
        <boxGeometry args={[4.7 - X1, 4.2, 0.1]} />
      </mesh>
      <mesh material={wall(4.7 - X1, 4.2)} position={[(4.7 + X1) / 2, 2.1, -3.75]} receiveShadow>
        <boxGeometry args={[4.7 - X1, 4.2, 0.1]} />
      </mesh>
      <mesh material={wall(X1 * 2, H0)} position={[0, H0 / 2, -3.75]}>
        <boxGeometry args={[X1 * 2, H0, 0.1]} />
      </mesh>
      <mesh material={wall(X1 * 2, 4.2 - H1)} position={[0, (H1 + 4.2) / 2, -3.75]}>
        <boxGeometry args={[X1 * 2, 4.2 - H1, 0.1]} />
      </mesh>
      {/* tepi atas dinding yang terpotong (gaya diorama) */}
      <mesh material={toon('#7a4a5a')} position={[0, 4.22, -3.75]}>
        <boxGeometry args={[9.5, 0.06, 0.14]} />
      </mesh>
      <mesh material={toon('#7a4a5a')} position={[-4.75, 4.22, ZM]}>
        <boxGeometry args={[0.14, 0.06, ZL]} />
      </mesh>
      <mesh material={toon('#7a4a5a')} position={[4.75, 4.22, ZM]}>
        <boxGeometry args={[0.14, 0.06, ZL]} />
      </mesh>
      <mesh material={trim} position={[0, 4.12, -3.68]}>
        <boxGeometry args={[9.4, 0.1, 0.08]} />
      </mesh>
      <mesh material={wainscot} position={[0, 0.45, -3.68]}>
        <boxGeometry args={[9.4, 0.9, 0.04]} />
      </mesh>
      {/* panel-panel kecil di wainscot */}
      {Array.from({ length: 9 }, (_, i) => (
        <mesh key={i} material={toon('#d98593')} position={[-4.1 + i * 1.025, 0.45, -3.655]}>
          <boxGeometry args={[0.8, 0.55, 0.02]} />
        </mesh>
      ))}
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} material={toon('#d98593')} position={[-4.655, 0.45, -3.1 + i * 1.22]}>
          <boxGeometry args={[0.02, 0.55, 0.95]} />
        </mesh>
      ))}
      <mesh material={trim} position={[0, 0.92, -3.66]}>
        <boxGeometry args={[9.4, 0.05, 0.06]} />
      </mesh>
      <mesh material={wall(ZL, 4.2)} position={[-4.75, 2.1, ZM]} receiveShadow>
        <boxGeometry args={[0.1, 4.2, ZL]} />
      </mesh>
      <mesh material={wainscot} position={[-4.68, 0.45, ZM]}>
        <boxGeometry args={[0.04, 0.9, ZL]} />
      </mesh>
      <mesh material={trim} position={[-4.66, 0.92, ZM]}>
        <boxGeometry args={[0.06, 0.05, ZL]} />
      </mesh>
      {/* dinding kanan: pintu keluar ke desa + jendela */}
      {segs.map(([a, b]) => (
        <group key={a}>
          <mesh material={wall(b - a, 4.2)} position={[4.75, 2.1, (a + b) / 2]} receiveShadow>
            <boxGeometry args={[0.1, 4.2, b - a]} />
          </mesh>
          <mesh material={wainscot} position={[4.68, 0.45, (a + b) / 2]}>
            <boxGeometry args={[0.04, 0.9, b - a]} />
          </mesh>
          <mesh material={trim} position={[4.66, 0.92, (a + b) / 2]}>
            <boxGeometry args={[0.06, 0.05, b - a]} />
          </mesh>
        </group>
      ))}
      <mesh material={wall(1.2, 1.9)} position={[4.75, 3.25, DOOR_Z]}>
        <boxGeometry args={[0.1, 1.9, 1.2]} />
      </mesh>
      <Door />
      <SideWindow />
      {/* foto-foto kenangan di dinding kiri */}
      <group rotation={[0, Math.PI / 2, 0]}>
        <Frame src={ALBUM[0]?.src ?? '/img/us.webp'} position={[2.0, 2.2, -4.66]} w={0.95} />
        <Frame src={ALBUM[1]?.src ?? '/img/prambanan.webp'} position={[0.55, 2.35, -4.66]} w={0.7} />
        <Frame src={ALBUM[3]?.src ?? '/img/ride.webp'} position={[-0.9, 2.15, -4.66]} w={0.8} />
      </group>
      {/* karpet di depan layar: pindah ke world/Decor.tsx (titik hias "karpet", bawaan merah bioskop) */}
    </group>
  )
}

// Layar besar: idle menampilkan judul, saat hitung mundur menampilkan pita film 3-2-1.
function screenTitleCanvas(c: HTMLCanvasElement, watched: boolean) {
  const x = c.getContext('2d')!
  const W = c.width
  const H = c.height
  const g = x.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#2b2350')
  g.addColorStop(1, '#4a2e5a')
  x.fillStyle = g
  x.fillRect(0, 0, W, H)
  for (let i = 0; i < 60; i++) {
    x.fillStyle = `rgba(255,255,255,${0.2 + ((i * 37) % 10) / 20})`
    x.fillRect((i * 97) % W, (i * 53) % H, 2, 2)
  }
  x.textAlign = 'center'
  x.fillStyle = '#ffd166'
  x.font = '700 22px "Baloo 2", system-ui, sans-serif'
  x.fillText(watched ? '— TAMAT —' : '— PEMUTARAN PERDANA —', W / 2, H * 0.3)
  x.fillStyle = '#ffffff'
  x.font = '700 50px "Baloo 2", system-ui, sans-serif'
  x.fillText(watched ? 'terima kasih' : 'Untuk Adek Kecil', W / 2, H * 0.52)
  x.fillStyle = '#ffb3c7'
  x.font = '700 22px "Baloo 2", system-ui, sans-serif'
  x.fillText(watched ? 'sudah nonton sampai habis ♥' : '1 penonton · kursi di sebelahku ♥', W / 2, H * 0.68)
}
function leaderCanvas(c: HTMLCanvasElement, sec: number) {
  const x = c.getContext('2d')!
  const W = c.width
  const H = c.height
  const n = Math.max(1, 3 - Math.floor(sec))
  const frac = sec % 1
  x.fillStyle = '#d9d4c7'
  x.fillRect(0, 0, W, H)
  x.fillStyle = '#b9b2a4'
  x.beginPath()
  x.moveTo(W / 2, H / 2)
  x.arc(W / 2, H / 2, H * 0.62, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2)
  x.fill()
  x.strokeStyle = '#2b2b2b'
  x.lineWidth = 3
  x.beginPath()
  x.moveTo(0, H / 2)
  x.lineTo(W, H / 2)
  x.moveTo(W / 2, 0)
  x.lineTo(W / 2, H)
  x.stroke()
  for (const r of [0.36, 0.42]) {
    x.beginPath()
    x.arc(W / 2, H / 2, H * r, 0, Math.PI * 2)
    x.stroke()
  }
  x.fillStyle = '#1d1d1d'
  x.font = `700 ${Math.round(H * 0.5)}px "Baloo 2", system-ui, sans-serif`
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.fillText(String(n), W / 2, H / 2 + 6)
  // goresan film lama
  x.fillStyle = 'rgba(0,0,0,.25)'
  for (let i = 0; i < 6; i++) x.fillRect(Math.random() * W, 0, 1, H)
}

function Screen() {
  const watched = useGame((s) => s.watched)
  const canvas = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 288
    return c
  }, [])
  const tex = useMemo(() => canvasTexture(canvas), [canvas])
  const mode = useRef('')
  const glow = useRef<THREE.Mesh>(null)
  const roll = useRef<THREE.Group>(null)
  const sign = useMemo(() => canvasTexture(signCanvas('MALAM PEMUTARAN', '#2b2350', '#ffd166')), [])
  let dtNow = 0
  const dtRef = () => dtNow
  useFrame((_, dt) => {
    dtNow = Math.min(dt, 0.05)
    const th = useTheater.getState()
    const sec = (performance.now() - th.at) / 1000
    if (th.stage === 'countdown') {
      if (sec < 3) leaderCanvas(canvas, sec)
      else {
        const x = canvas.getContext('2d')!
        x.fillStyle = '#ffffff'
        x.fillRect(0, 0, canvas.width, canvas.height)
      }
      tex.needsUpdate = true
      mode.current = 'cd'
    } else if (useFinale.getState().step !== 'off') {
      // lampu padam: layar ikut gelap
      if (mode.current !== 'dark') {
        const x = canvas.getContext('2d')!
        x.fillStyle = '#0b0912'
        x.fillRect(0, 0, canvas.width, canvas.height)
        tex.needsUpdate = true
        mode.current = 'dark'
      }
    } else {
      const want = watched ? 'end' : 'title'
      if (mode.current !== want) {
        screenTitleCanvas(canvas, watched)
        tex.needsUpdate = true
        mode.current = want
      }
    }
    const fin = useFinale.getState().step
    if (glow.current) (glow.current.material as THREE.MeshBasicMaterial).opacity = fin === 'off' ? dim.v * 0.35 : 0
    if (roll.current) {
      // tergulung pelan, sedikit memantul di akhir
      const open = fin !== 'off' && fin !== 'dim'
      // berdasarkan waktu sejak layar mulai tergulung (tidak tergantung fps)
      const ft = (performance.now() - useFinale.getState().t0) / 2400
      roll.current.scale.y = open ? (fin === 'reveal' ? THREE.MathUtils.clamp(1 - ft * ft * (3 - 2 * ft), 0.01, 1) : 0.01) : Math.min(1, roll.current.scale.y + dtRef() * 3)
      roll.current.visible = roll.current.scale.y > 0.02
    }
  })
  const curtain = toon('#b8364a')
  const curtainD = toon('#93283a')
  const gold = toon('#f2c14e', { emissive: '#a37514' })
  const bulb = toon('#fff6d8', { emissive: '#ffd27a' })
  return (
    <group position={[0, 0, -3.62]}>
      {/* panggung kecil */}
      <mesh material={toon('#5a2a35')} position={[0, 0.08, 0.25]} receiveShadow>
        <boxGeometry args={[5.6, 0.16, 0.62]} />
      </mesh>
      <mesh material={gold} position={[0, 0.165, 0.56]}>
        <boxGeometry args={[5.6, 0.02, 0.03]} />
      </mesh>
      {/* bingkai + layar; saat finale tergulung naik ke dalam kotak di atas */}
      <group ref={roll} position={[0, 3.62, 0]} userData={LIVE}>
        <mesh material={toon('#2b2230')} position={[0, -1.47, 0]}>
          <boxGeometry args={[5.3, 2.95, 0.06]} />
        </mesh>
        <mesh position={[0, -1.47, 0.04]}>
          <planeGeometry args={[5.0, 2.8125 * 0.94]} />
          <meshBasicMaterial map={tex} toneMapped={false} />
        </mesh>
      </group>
      <mesh material={toon('#3a2a36')} position={[0, 3.66, 0.05]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.1, 0.1, 5.45, 12]} />
      </mesh>
      <mesh ref={glow} position={[0, 2.15, 0.3]}>
        <planeGeometry args={[6.2, 3.6]} />
        <meshBasicMaterial color="#bfd6ff" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      {/* tirai beludru di kiri-kanan */}
      {[-1, 1].map((sx) => (
        <group key={sx} position={[sx * 2.95, 0, 0.12]}>
          {Array.from({ length: 5 }, (_, i) => (
            <mesh key={i} material={i % 2 ? curtain : curtainD} position={[sx * (i * 0.14 - 0.28), 1.95, 0]} castShadow>
              <cylinderGeometry args={[0.1, 0.13, 3.7, 8]} />
            </mesh>
          ))}
          <mesh material={gold} position={[0, 1.2, 0.08]}>
            <torusGeometry args={[0.32, 0.03, 6, 14]} />
          </mesh>
        </group>
      ))}
      {/* valance + papan nama berlampu */}
      {Array.from({ length: 17 }, (_, i) => (
        <mesh key={i} material={curtain} position={[-3.2 + i * 0.4, 3.8, 0.12]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.2, 0.2, 0.1, 10, 1, false, 0, Math.PI]} />
        </mesh>
      ))}
      <mesh material={curtain} position={[0, 3.98, 0.1]}>
        <boxGeometry args={[6.8, 0.32, 0.16]} />
      </mesh>
      <mesh position={[0, 3.98, 0.19]}>
        <planeGeometry args={[2.4, 0.3]} />
        <meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
      {Array.from({ length: 12 }, (_, i) => (
        <mesh key={i} material={bulb} position={[-3.3 + i * 0.6, 3.82, 0.19]}>
          <sphereGeometry args={[0.04, 6, 5]} />
        </mesh>
      ))}
    </group>
  )
}

// Proyektor di belakang sofa; sinarnya muncul saat lampu meredup.
function Projector() {
  const beam = useRef<THREE.Mesh>(null)
  const reel = useRef<THREE.Group>(null)
  const dust = useRef<THREE.Group>(null)
  const geo = useMemo(() => {
    // kerucut dari lensa (0,0,0) ke layar
    const lens = new THREE.Vector3(0, 1.22, 2.1)
    const scr = new THREE.Vector3(0, 2.15, -3.55)
    const len = lens.distanceTo(scr)
    const g = new THREE.CylinderGeometry(2.4, 0.06, len, 4, 1, true)
    g.rotateY(Math.PI / 4)
    g.scale(1.05, 1, 0.58)
    g.translate(0, len / 2, 0)
    const dir = scr.clone().sub(lens).normalize()
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir))
    g.translate(lens.x, lens.y, lens.z)
    return g
  }, [])
  useFrame((_, dt) => {
    const m = beam.current
    if (m) {
      const on = useTheater.getState().stage === 'countdown'
      const mat = m.material as THREE.MeshBasicMaterial
      mat.opacity += ((on ? 0.09 : 0) - mat.opacity) * (1 - Math.exp(-4 * dt))
      m.visible = mat.opacity > 0.005
      // debu berkilau di dalam sinar proyektor
      if (dust.current) dust.current.visible = m.visible
    }
    if (reel.current && useTheater.getState().stage !== 'idle') reel.current.children.forEach((r) => (r.rotation.x += dt * 4))
  })
  const dark = toon('#3a3a44')
  return (
    <group>
      <group position={[0, 0, 2.35]}>
        <KitMesh
          colors={{ wood: '#a8714a', woodDark: '#7a4c32' }}
          extra={{ body: toonClean('#4a4e5c'), bodyL: toonClean('#6b7080'), lens: toon('#bfe6ff', { emissive: '#9fd4f5' }), brass: toonClean('#d9a441') }}
          build={(k) => {
            // meja kecil berkaki untuk proyektor
            k.box('wood', 0.62, 0.08, 0.62, { y: 0.82, base: true, r: 0.03, tile: 0.6 })
            k.box('woodDark', 0.5, 0.06, 0.5, { y: 0.35, base: true, r: 0.02 })
            for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl('woodDark', 0.03, 0.025, 0.82, { x: sx * 0.25, y: 0.41, z: sz * 0.25, seg: 8 })
            // badan proyektor bulat-bulat + lensa kuningan
            k.box('body', 0.42, 0.28, 0.55, { y: 0.9, base: true, r: 0.07, seg: 3 })
            k.box('bodyL', 0.44, 0.05, 0.4, { y: 1.1, base: true, r: 0.02 })
            k.cyl('brass', 0.1, 0.11, 0.14, { y: 1.05, z: -0.33, rx: Math.PI / 2, seg: 16 })
            k.cyl('lens', 0.075, 0.075, 0.02, { y: 1.05, z: -0.41, rx: Math.PI / 2, seg: 16 })
            for (const z of [-0.12, 0.2]) k.cyl('brass', 0.02, 0.02, 0.24, { y: 1.22, z, seg: 6 })
          }}
        />
        <group ref={reel} userData={LIVE}>
          {[-0.12, 0.2].map((z) => (
            <mesh key={z} material={dark} position={[0, 1.38, z]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.17, 0.17, 0.05, 14]} />
            </mesh>
          ))}
        </group>
      </group>
      <mesh ref={beam} geometry={geo} visible={false}>
        <meshBasicMaterial color="#fff6d8" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
      </mesh>
      <group ref={dust} visible={false}>
        <Sparkles count={40} scale={[1.6, 0.9, 5]} position={[0, 1.7, -0.7]} size={2.2} speed={0.18} opacity={0.7} color="#fff3d0" noise={0.6} />
      </group>
    </group>
  )
}

// Sofa berdua menghadap layar (punggungnya ke arah kamera).
function Sofa() {
  // sofa empuk: dudukan & bantalan bersudut bulat, sandaran lengan menggembung, selimut rajut, kaki kayu
  return (
    <group position={[0, 0, 0.75]}>
      <KitMesh
        extra={{ sofa: toonClean('#8cc7bf'), sofaD: toonClean('#6fb1a8'), pillowA: toonClean('#fff1b8'), pillowB: toonClean('#ffc2d1'), throw: toonClean('#fff8ec'), throwS: toonClean('#f2b5c4') }}
        build={(k) => {
          k.box('sofaD', 2.3, 0.34, 0.86, { y: 0.1, z: -0.05, base: true, r: 0.12, seg: 3 })
          for (const x of [-0.54, 0.54]) k.box('sofa', 1.04, 0.16, 0.74, { x, y: 0.42, z: -0.09, base: true, r: 0.07, seg: 3 })
          k.box('sofaD', 2.28, 0.72, 0.26, { y: 0.4, z: 0.33, base: true, r: 0.12, seg: 3, rx: -0.08 })
          for (const x of [-0.54, 0.54]) k.box('sofa', 1.0, 0.5, 0.18, { x, y: 0.56, z: 0.2, base: true, r: 0.08, seg: 3, rx: -0.12 })
          for (const sx of [-1, 1]) {
            k.box('sofaD', 0.26, 0.42, 0.9, { x: sx * 1.18, y: 0.1, z: 0, base: true, r: 0.1, seg: 3 })
            k.cyl('sofaD', 0.15, 0.15, 0.9, { x: sx * 1.18, y: 0.56, z: 0, rx: Math.PI / 2, seg: 16 })
          }
          for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl('woodDark', 0.04, 0.03, 0.12, { x: sx * 1.12, y: 0.06, z: -0.05 + sz * 0.34, seg: 8 })
          k.box('pillowA', 0.38, 0.36, 0.14, { x: -0.92, y: 0.72, z: 0.12, rx: -0.25, rz: 0.2, r: 0.07, seg: 3 })
          k.box('pillowB', 0.38, 0.36, 0.14, { x: 0.92, y: 0.72, z: 0.12, rx: -0.25, rz: -0.2, r: 0.07, seg: 3 })
          // selimut terlipat menjuntai di sandaran
          k.box('throw', 0.42, 0.05, 0.7, { x: 0.1, y: 0.6, z: 0.02, rz: 0.04, r: 0.02 })
          k.box('throwS', 0.42, 0.052, 0.06, { x: 0.1, y: 0.6, z: -0.2, r: 0.02 })
          k.box('throwS', 0.42, 0.052, 0.06, { x: 0.1, y: 0.6, z: 0.2, r: 0.02 })
        }}
      />
    </group>
  )
}

function Popcorn({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const red = toon('#e0324b')
  const white = toon('#fffaf2')
  const corn = toon('#fff1c4')
  return (
    <group position={position} scale={scale}>
      <StaticBatch>
      {Array.from({ length: 8 }, (_, i) => (
        <mesh key={i} material={i % 2 ? red : white} position={[Math.cos((i / 8) * Math.PI * 2) * 0.1, 0.13, Math.sin((i / 8) * Math.PI * 2) * 0.1]} rotation={[0, -(i / 8) * Math.PI * 2, 0]}>
          <boxGeometry args={[0.02, 0.26, 0.08]} />
        </mesh>
      ))}
      {Array.from({ length: 9 }, (_, i) => (
        <mesh key={i} material={corn} position={[Math.cos(i * 2.4) * 0.06 * (i % 3), 0.28 + (i % 3) * 0.03, Math.sin(i * 2.4) * 0.06 * (i % 3)]}>
          <icosahedronGeometry args={[0.045, 0]} />
        </mesh>
      ))}
      </StaticBatch>
    </group>
  )
}

function Drink({ position, color }: { position: [number, number, number]; color: string }) {
  return (
    <group position={position}>
      <StaticBatch>
      <mesh material={toon(color)} position={[0, 0.09, 0]}>
        <cylinderGeometry args={[0.055, 0.045, 0.18, 10]} />
      </mesh>
      <mesh material={toon('#fffaf2')} position={[0, 0.185, 0]}>
        <cylinderGeometry args={[0.058, 0.058, 0.015, 10]} />
      </mesh>
      <mesh material={toon('#ff8fb1')} position={[0.015, 0.25, 0]} rotation={[0, 0, 0.2]}>
        <cylinderGeometry args={[0.008, 0.008, 0.16, 5]} />
      </mesh>
      </StaticBatch>
    </group>
  )
}

// HP: tanpa lampu titik tambahan (hemat GPU)
const LITE_OR_TOUCH = LITE || TOUCH

function Furniture() {
  const woodDark = toon('#8a5a3b')
  return (
    <group>
      <Sofa />
      {/* meja kecil di depan sofa */}
      <group position={[0, 0, -0.55]}>
        <KitMesh
          colors={{ wood: '#c48d62', woodDark: '#8a5a3b' }}
          build={(k) => {
            k.box('wood', 1.4, 0.08, 0.66, { y: 0.36, base: true, r: 0.035, tile: 0.6 })
            k.box('woodDark', 1.26, 0.06, 0.52, { y: 0.31, base: true, r: 0.02 })
            for (const [x, z] of [[-0.6, -0.25], [0.6, -0.25], [-0.6, 0.25], [0.6, 0.25]]) k.cyl('woodDark', 0.035, 0.028, 0.36, { x, y: 0.18, z, seg: 8 })
            k.box('woodDark', 1.2, 0.03, 0.46, { y: 0.1, base: true, r: 0.012 })
          }}
        />
        {/* camilan & vas disimpan saat finale supaya tidak menutupi kamera */}
        <HideInFinale>
          <Popcorn position={[-0.35, 0.44, 0]} />
          <Drink position={[-0.05, 0.44, 0.12]} color="#ff9db5" />
          <Drink position={[0.12, 0.44, 0.15]} color="#8ecae6" />
          <Vase />
        </HideInFinale>
        <Letter />
      </group>
      {/* meja kue */}
      <group position={[2.5, 0, 0.2]}>
        {/* taplak krem (bukan putih murni): di bawah lampu kue tidak melewati ambang bloom */}
        <mesh material={toon('#ecdcc6')} position={[0, 0.7, 0]} castShadow>
          <cylinderGeometry args={[0.6, 0.6, 0.06, 32]} />
        </mesh>
        <mesh material={woodDark} position={[0, 0.35, 0]}>
          <cylinderGeometry args={[0.06, 0.06, 0.7, 8]} />
        </mesh>
        <mesh material={woodDark} position={[0, 0.02, 0]}>
          <cylinderGeometry args={[0.3, 0.3, 0.04, 16]} />
        </mesh>
        <Cake />
        <Cloche />
      </group>
      {/* meja kerja + laptop */}
      <group position={[3.85, 0, -1.2]}>
        <KitMesh
          colors={{ wood: '#c48d62', woodDark: '#8a5a3b' }}
          build={(k) => {
            k.box('wood', 1.1, 0.07, 1.7, { y: 0.72, base: true, r: 0.03, tile: 0.6 })
            k.box('woodDark', 0.9, 0.2, 0.6, { y: 0.52, z: -0.45, base: true, r: 0.03 })
            k.sphere('gold', 0.025, { x: -0.46, y: 0.62, z: -0.45 })
            for (const [x, z] of [[-0.47, -0.77], [0.47, -0.77], [-0.47, 0.77], [0.47, 0.77]]) k.cyl('woodDark', 0.035, 0.03, 0.72, { x, y: 0.36, z, seg: 8 })
          }}
        />
        <Laptop />
        <mesh material={toon('#ffd166')} position={[0.15, 0.95, -0.6]}>
          <cylinderGeometry args={[0.06, 0.1, 0.3, 10]} />
        </mesh>
      </group>
      {/* gerobak popcorn: kabin merah bergaris, kaca etalase, atap kanopi, roda berjari */}
      <group position={[-3.65, 0, 1.5]}>
        <KitMesh
          extra={{ red: toonClean('#e0324b'), redD: toonClean('#b3243a'), cream: toonClean('#fffaf2'), tire: toonClean('#3a3a44') }}
          build={(k) => {
            k.box('red', 0.9, 0.62, 0.7, { y: 0.22, base: true, r: 0.06 })
            for (let i = 0; i < 4; i++) k.box('cream', 0.1, 0.5, 0.02, { x: -0.3 + i * 0.2, y: 0.28, z: 0.355, base: true, r: 0.01 })
            k.box('cream', 0.96, 0.06, 0.76, { y: 0.84, base: true, r: 0.025 })
            for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('redD', 0.05, 0.6, 0.05, { x: sx * 0.42, y: 0.88, z: sz * 0.32, base: true, r: 0.015 })
            k.box('red', 1.0, 0.08, 0.78, { y: 1.48, base: true, r: 0.03 })
            k.add('red', new THREE.CylinderGeometry(0.42, 0.42, 1.0, 20, 1, false, 0, Math.PI), { y: 1.55, rz: Math.PI / 2 })
            for (let i = 0; i < 6; i++) k.sphere(i % 2 ? 'cream' : 'red', 0.085, { x: -0.42 + i * 0.168, y: 1.47, z: 0.4, sz: 0.4, seg: 10 })
            k.sphere('gold', 0.06, { y: 2.0 })
            for (const x of [-0.38, 0.38]) {
              k.cyl('tire', 0.15, 0.15, 0.06, { x, y: 0.15, z: 0.36, rx: Math.PI / 2, seg: 18 })
              k.cyl('cream', 0.06, 0.06, 0.07, { x, y: 0.15, z: 0.36, rx: Math.PI / 2, seg: 10 })
            }
            k.cyl('woodDark', 0.02, 0.02, 0.5, { x: 0.62, y: 0.7, rz: 0.9, seg: 6 })
          }}
        />
        <mesh material={toon('#ffeeb0', { transparent: true, opacity: 0.4 })} position={[0, 1.18, 0]}>
          <boxGeometry args={[0.8, 0.56, 0.6]} />
        </mesh>
        <Popcorn position={[0, 0.9, 0]} scale={1.6} />
        <PopFly />
      </group>
      {/* tanaman hias (model CC0) */}
      <Prop name="plant7" position={[-3.85, 0, -2.75]} scale={0.85} />
      {/* di sudut dinding kanan, antara meja kerja & pintu (dulu tepat di titik masuk: menimpa gaun) */}
      <Prop name="plant3" position={[4.25, 0, 0.35]} scale={0.7} rotation={1.2} />
      {[-3.3, 3.5].map((x) => (
        <group key={x} position={[x, 0, -3.1]}>
          <mesh material={woodDark} position={[0, 0.8, 0]}>
            <cylinderGeometry args={[0.03, 0.03, 1.6, 6]} />
          </mesh>
          <mesh material={woodDark} position={[0, 0.03, 0]}>
            <cylinderGeometry args={[0.2, 0.2, 0.05, 12]} />
          </mesh>
          <mesh material={toon('#fff1c9', { emissive: '#ffcf7a' })} position={[0, 1.65, 0]}>
            <cylinderGeometry args={[0.16, 0.24, 0.3, 12, 1, true]} />
          </mesh>
          {/* cahaya hangat dari lampu berdiri (tanpa bayangan, murah) */}
          {!LITE_OR_TOUCH && <pointLight position={[0, 1.55, 0.25]} color="#ffc98a" intensity={2.2} distance={4.5} decay={2} />}
        </group>
      ))}
      {/* keset pintu */}
      <mesh material={toon('#d9a066')} position={[4.2, 0.01, DOOR_Z]}>
        <boxGeometry args={[0.55, 0.02, 1.15]} />
      </mesh>
    </group>
  )
}

// Fase 5b: lemari Putri di dinding kiri (pintu menghadap +x). Bentuk lokal menghadap +z lalu diputar.
// Semua toon polos → ikut digabung bakeStatic seperti perabot lain (±0 draw call tambahan).
function Lemari() {
  const kit = useMemo(() => {
    const c = { body: '#f4e6d4', trim: '#eaa3b4', door: '#fbf2e6', gold: '#e9b949', glass: '#cfe2f0', wood: '#8a5a3b', heart: '#f08aac' }
    return c
  }, [])
  return (
    <group position={[LEMARI.x, 0, LEMARI.z]} rotation={[0, Math.PI / 2, 0]}>
      <KitMesh
        colors={{ wood: kit.body, woodDark: kit.wood }}
        extra={{ trim: toon(kit.trim), door: toon(kit.door), gold: toon(kit.gold), glass: toon(kit.glass), heart: toon(kit.heart) }}
        build={(k) => {
          // badan & alas
          k.box('wood', 1.04, 1.62, 0.52, { y: 0.1, base: true, r: 0.05 })
          k.box('trim', 1.12, 0.08, 0.58, { y: 0.06, base: true, r: 0.03 })
          for (const x of [-0.44, 0.44]) k.cyl('woodDark', 0.04, 0.03, 0.08, { x, y: 0.03, z: 0.18, seg: 8 })
          // mahkota melengkung di atas + hati kecil
          k.box('trim', 1.12, 0.1, 0.58, { y: 1.7, base: true, r: 0.03 })
          k.add('trim', new THREE.CylinderGeometry(0.5, 0.5, 0.1, 24, 1, false, -Math.PI / 2, Math.PI), { y: 1.8, rx: Math.PI / 2, z: 0.2 })
          k.sphere('heart', 0.07, { x: -0.04, y: 2.02, z: 0.27, sz: 0.5, seg: 10 })
          k.sphere('heart', 0.07, { x: 0.04, y: 2.02, z: 0.27, sz: 0.5, seg: 10 })
          k.add('heart', new THREE.ConeGeometry(0.1, 0.12, 12).scale(1, 1, 0.5), { y: 1.95, z: 0.27, rz: Math.PI })
          // dua pintu berpanel + kenop emas, cermin oval di pintu kanan
          for (const sx of [-1, 1]) {
            k.box('door', 0.46, 1.4, 0.03, { x: sx * 0.255, y: 0.22, z: 0.27, base: true, r: 0.02 })
            k.box('trim', 0.38, 0.03, 0.035, { x: sx * 0.255, y: 0.34, z: 0.28, base: true })
            k.sphere('gold', 0.03, { x: sx * 0.05, y: 0.95, z: 0.3, seg: 10 })
          }
          k.add('glass', new THREE.CircleGeometry(0.15, 24).scale(1, 1.6, 1), { x: 0.255, y: 1.12, z: 0.288 })
          k.add('gold', new THREE.TorusGeometry(0.15, 0.018, 6, 28).scale(1, 1.6, 1), { x: 0.255, y: 1.12, z: 0.288 })
          k.add('trim', new THREE.TorusGeometry(0.11, 0.022, 6, 20).scale(1, 1.6, 1), { x: -0.255, y: 1.12, z: 0.288 })
        }}
      />
    </group>
  )
}

// Vas di meja tamu: bunga yang kamu bawa ditaruh di sini.
function HideInFinale({ children }: { children: ReactNode }) {
  const fin = useFinale((f) => f.step !== 'off')
  return (
    <group visible={!fin} userData={LIVE}>
      {children}
    </group>
  )
}

function Vase() {
  const gave = useGame((s) => s.gave)
  const flower = useGame((s) => s.flower)
  return (
    <group position={[0.5, 0.435, -0.12]}>
      <mesh material={toon('#bfe6ff', { transparent: true, opacity: 0.75 })} position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.07, 0.1, 0.24, 14]} />
      </mesh>
      {gave && flower && (
        <group position={[0, 0.02, 0]} scale={2}>
          <Bouquet id={flower} design={useGame.getState().bouquet} />
        </group>
      )}
    </group>
  )
}

function Letter() {
  const read = useGame((s) => s.letterRead)
  const wished = useGame((s) => s.wished)
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (ref.current) ref.current.position.y = read ? 0.45 : 0.47 + Math.sin(clock.elapsedTime * 2.5) * 0.02
  })
  if (!wished) return null
  return (
    <group ref={ref} userData={LIVE} position={[0.32, 0.45, 0.1]} rotation={[-Math.PI / 2, 0, 0.2]} scale={0.8}>
      <mesh material={toon('#fff8ec')}>
        <boxGeometry args={[0.55, 0.38, 0.02]} />
      </mesh>
      <mesh material={toon('#c8384a')} position={[0, 0, 0.015]}>
        <cylinderGeometry args={[0.05, 0.05, 0.01, 14]} />
      </mesh>
    </group>
  )
}


// Dekorasi tambahan: rak buku, jendela malam, bendera ulang tahun, kasur Choco, bantal, jam.
function windowCanvas() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 320
  const x = c.getContext('2d')!
  const g = x.createLinearGradient(0, 0, 0, 320)
  g.addColorStop(0, '#1b1f4a')
  g.addColorStop(1, '#5a4a8a')
  x.fillStyle = g
  x.fillRect(0, 0, 256, 320)
  x.fillStyle = '#fff6c8'
  for (let i = 0; i < 40; i++) x.fillRect((i * 97) % 256, (i * 53) % 220, i % 5 ? 2 : 3, i % 5 ? 2 : 3)
  x.beginPath()
  x.arc(180, 70, 30, 0, Math.PI * 2)
  x.fill()
  x.fillStyle = '#1b1f4a'
  x.beginPath()
  x.arc(168, 62, 28, 0, Math.PI * 2)
  x.fill()
  // atap-atap desa
  x.fillStyle = '#2a2550'
  for (let i = 0; i < 5; i++) {
    x.beginPath()
    x.moveTo(i * 60 - 10, 320)
    x.lineTo(i * 60 + 20, 250 + (i % 2) * 20)
    x.lineTo(i * 60 + 50, 320)
    x.fill()
  }
  x.fillStyle = '#ffd27a'
  for (let i = 0; i < 5; i++) x.fillRect(i * 60 + 16, 292, 8, 8)
  return c
}

function letterCanvas(ch: string, bg: string) {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const x = c.getContext('2d')!
  x.fillStyle = bg
  x.beginPath()
  x.moveTo(0, 0)
  x.lineTo(64, 0)
  x.lineTo(32, 64)
  x.fill()
  x.fillStyle = '#ffffff'
  x.font = '700 30px "Baloo 2", system-ui, sans-serif'
  x.textAlign = 'center'
  x.fillText(ch, 32, 32)
  return c
}

function Bunting({ text, position, rotation = 0, width }: { text: string; position: [number, number, number]; rotation?: number; width: number }) {
  const colors = ['#ff8fab', '#ffd166', '#8ecae6', '#cdb4db', '#b8f2c9']
  const chars = [...text]
  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 64 * chars.length
    c.height = 64
    chars.forEach((ch, i) => c.getContext('2d')!.drawImage(letterCanvas(ch === ' ' ? '' : ch, colors[i % colors.length]), i * 64, 0))
    return canvasTexture(c)
  }, [text])
  const geo = useMemo(
    () =>
      mergeGeometries(
        chars.map((_, i) => {
          const t = chars.length > 1 ? i / (chars.length - 1) : 0.5
          const g = new THREE.PlaneGeometry(0.24, 0.24).translate((t - 0.5) * width, -Math.sin(t * Math.PI) * 0.22, 0)
          const uv = g.attributes.uv
          for (let k = 0; k < uv.count; k++) uv.setX(k, (i + 0.01 + uv.getX(k) * 0.98) / chars.length)
          return g
        }),
      )!,
    [text, width],
  )
  return (
    <mesh position={position} rotation={[0, rotation, 0]} geometry={geo}>
      <meshBasicMaterial map={tex} transparent toneMapped={false} side={THREE.DoubleSide} forceSinglePass />
    </mesh>
  )
}

function Decor() {
  const win = useMemo(() => canvasTexture(windowCanvas()), [])
  const wood = toon('#b9825a')
  const woodDark = toon('#8a5a3b')
  const books = ['#e0527a', '#4f7fa8', '#ffd166', '#7ad68c', '#cdb4db', '#f29a3f', '#3d5a80', '#ff8fab']
  const hand = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (hand.current) hand.current.rotation.x = -clock.elapsedTime * 0.5
  })
  return (
    <group>
      {/* rak buku rendah di dinding kiri, di bawah foto */}
      <group position={[-4.45, 0, -0.6]}>
        <mesh material={wood} position={[0, 0.5, 0]} castShadow>
          <boxGeometry args={[0.4, 1.0, 1.7]} />
        </mesh>
        {[0.32, 0.72].map((y) => (
          <mesh key={y} material={woodDark} position={[0.05, y, 0]}>
            <boxGeometry args={[0.36, 0.04, 1.6]} />
          </mesh>
        ))}
        {books.map((c, i) => (
          <mesh key={i} material={toon(c)} position={[0.12, (i < 4 ? 0.34 : 0.74) + 0.13, -0.6 + (i % 4) * 0.13 + (i < 4 ? 0 : 0.5)]} rotation={[i % 3 === 2 ? 0.25 : 0, 0, 0]}>
            <boxGeometry args={[0.22, 0.26 + (i % 3) * 0.03, 0.09]} />
          </mesh>
        ))}
        {/* toples permen & kaktus di atas rak */}
        <mesh material={toon('#e6f6ff', { transparent: true, opacity: 0.6 })} position={[0.05, 1.12, -0.45]}>
          <cylinderGeometry args={[0.1, 0.1, 0.22, 14]} />
        </mesh>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} material={toon(['#ff8fab', '#ffd166', '#8ecae6', '#b8f2c9'][i])} position={[0.05 + Math.sin(i * 2) * 0.04, 1.06 + (i % 2) * 0.05, -0.45 + Math.cos(i * 2) * 0.04]}>
            <sphereGeometry args={[0.035, 8, 6]} />
          </mesh>
        ))}
        <mesh material={toon('#e9876b')} position={[0.05, 1.07, 0.5]}>
          <cylinderGeometry args={[0.09, 0.07, 0.14, 10]} />
        </mesh>
        <mesh material={toon('#6fae49')} position={[0.05, 1.22, 0.5]}>
          <capsuleGeometry args={[0.05, 0.12, 4, 8]} />
        </mesh>
      </group>
      {/* jendela malam di dinding belakang kanan */}
      <group position={[3.95, 2.45, -3.69]}>
        <mesh material={toon('#ffffff')}>
          <boxGeometry args={[1.0, 1.25, 0.06]} />
        </mesh>
        <mesh position={[0, 0, 0.035]}>
          <planeGeometry args={[0.86, 1.1]} />
          <meshBasicMaterial map={win} toneMapped={false} />
        </mesh>
        <mesh material={toon('#ffffff')} position={[0, 0, 0.045]}>
          <boxGeometry args={[0.05, 1.1, 0.02]} />
        </mesh>
        <mesh material={toon('#ffffff')} position={[0, 0, 0.045]}>
          <boxGeometry args={[0.86, 0.05, 0.02]} />
        </mesh>
        <mesh material={toon('#ffffff')} position={[0, -0.66, 0.08]}>
          <boxGeometry args={[1.15, 0.06, 0.18]} />
        </mesh>
        {/* tirai kecil */}
        {[-0.55, 0.55].map((x) => (
          <mesh key={x} material={toon('#ff9db5')} position={[x, 0.05, 0.08]}>
            <boxGeometry args={[0.18, 1.3, 0.04]} />
          </mesh>
        ))}
      </group>
      {/* bendera ulang tahun di dinding kiri, di atas foto */}
      <Bunting text="SELAMAT ULTAH" position={[-4.62, 3.45, -0.55]} rotation={Math.PI / 2} width={4.2} />
      {/* jam dinding */}
      <group position={[-4.66, 2.55, 2.35]} rotation={[0, Math.PI / 2, 0]}>
        <mesh material={toon('#ffffff')} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.28, 0.28, 0.05, 24]} />
        </mesh>
        <mesh material={toon('#e0527a')} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.01]}>
          <cylinderGeometry args={[0.31, 0.31, 0.04, 24]} />
        </mesh>
        <mesh material={toon('#3b2a4a')} position={[0, 0.08, 0.035]}>
          <boxGeometry args={[0.025, 0.16, 0.01]} />
        </mesh>
        <mesh ref={hand} userData={LIVE} material={toon('#3b2a4a')} position={[0, 0, 0.04]}>
          <boxGeometry args={[0.015, 0.015, 0.01]} />
          <mesh material={toon('#3b2a4a')} position={[0, 0.11, 0]}>
            <boxGeometry args={[0.015, 0.22, 0.01]} />
          </mesh>
        </mesh>
      </group>
      {/* kasur Choco & bantal duduk: pindah ke world/Decor.tsx (titik hias "kasur" & "bantal") */}
      {/* karpet bulu */}
      <mesh material={toon('#fff8ec')} position={[2.5, 0.008, 0.2]}>
        <cylinderGeometry args={[1.0, 1.0, 0.02, 28]} />
      </mesh>
      {/* debu cahaya hangat yang melayang */}
      <Sparkles count={36} scale={[8, 3, 6]} position={[0, 1.8, 0]} size={2.5} speed={0.25} color="#ffd9a0" opacity={0.7} />
    </group>
  )
}

// warna & bentuk topping 3D, mengikuti kue yang dimasak di dapur Pak Roti
const TOP3D: Record<string, string> = { stroberi: '#e0324b', krim: '#fffaf2', cokelat: '#7a4a33', blueberry: '#4d5fb3', hati: '#ff6b8a', taburan: '#ffd166' }
const DEFAULT_CANDLES = [-0.08, 0, 0.08].map((x, i) => ({ x, z: 0, c: ['#8ecae6', '#ffd166', '#cdb4db'][i] }))

function Cake() {
  const wished = useGame((s) => s.wished)
  const design = useGame((s) => s.cake)
  const flames = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (!flames.current) return
    flames.current.children.forEach((f, i) => {
      f.scale.y = 1 + Math.sin(clock.elapsedTime * 14 + i * 2) * 0.18
    })
  })
  const look = useMemo(() => {
    const frost = design?.frost ?? '#ff9db5'
    const body = design ? new THREE.Color(frost).lerp(new THREE.Color('#ffffff'), 0.25).getStyle() : '#ffe3ea'
    const top = design ? frost : '#fff8ec'
    // posisi topping dari elips atas (0..1) ke permukaan tingkat atas (radius ~0.17)
    const at = (t: { x: number; y: number }) => ({ x: (t.x - 0.5) * 2 * 0.17, z: (t.y - 0.5) * 2 * 0.17 })
    const candles = design ? design.tops.filter((t) => t.k === 'lilin').slice(0, 7).map((t, i) => ({ ...at(t), c: ['#8ecae6', '#ffd166', '#cdb4db', '#ffb3c7'][i % 4] })) : []
    const deco = design ? design.tops.filter((t) => t.k !== 'lilin').slice(0, 16).map((t) => ({ ...at(t), k: t.k })) : []
    return { frost, body, top, candles: candles.length ? candles : DEFAULT_CANDLES, deco }
  }, [design])
  return (
    <group position={[0, 0.73, 0]}>
      <StaticBatch rev={design}>
      <mesh material={toon('#ffffff')} position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.42, 0.42, 0.03, 24]} />
      </mesh>
      <mesh material={toon(look.body)} position={[0, 0.16, 0]}>
        <cylinderGeometry args={[0.32, 0.32, 0.26, 24]} />
      </mesh>
      <mesh material={toon(look.frost)} position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.33, 0.33, 0.04, 24]} />
      </mesh>
      <mesh material={toon(look.top)} position={[0, 0.42, 0]}>
        <cylinderGeometry args={[0.2, 0.2, 0.2, 20]} />
      </mesh>
      <mesh material={toon(look.frost)} position={[0, 0.53, 0]}>
        <cylinderGeometry args={[0.21, 0.21, 0.03, 20]} />
      </mesh>
      {look.deco.map((d, i) => (
        <mesh key={i} material={toon(TOP3D[d.k] ?? '#e0324b')} position={[d.x, d.k === 'taburan' ? 0.548 : 0.565, d.z]} scale={d.k === 'taburan' ? [1, 0.3, 1] : d.k === 'cokelat' ? [1, 0.6, 1] : 1}>
          {d.k === 'cokelat' ? <boxGeometry args={[0.035, 0.035, 0.035]} /> : <sphereGeometry args={[d.k === 'blueberry' ? 0.017 : d.k === 'taburan' ? 0.02 : 0.024, 10, 8]} />}
        </mesh>
      ))}
      {look.candles.map((c, i) => (
        <mesh key={i} material={toon(c.c)} position={[c.x, 0.62, c.z]}>
          <cylinderGeometry args={[0.015, 0.015, 0.16, 6]} />
        </mesh>
      ))}
      </StaticBatch>
      <group ref={flames} visible={!wished} userData={LIVE}>
        {look.candles.map((c, i) => (
          <mesh key={i} material={toon('#ffcf5a', { emissive: '#ff9d2e' })} position={[c.x, 0.74, c.z]}>
            <coneGeometry args={[0.025, 0.07, 8]} />
          </mesh>
        ))}
      </group>
      {/* selalu ada (intensitas 0 setelah ditiup) supaya shader tidak dikompilasi ulang */}
      <pointLight position={[0, 0.9, 0]} color="#ffb24a" intensity={wished ? 0 : 0.5} distance={2.2} />
    </group>
  )
}

function screenCanvas(on: boolean) {
  const c = document.createElement('canvas')
  c.width = 320
  c.height = 200
  const x = c.getContext('2d')!
  if (!on) {
    x.fillStyle = '#1d1b26'
    x.fillRect(0, 0, 320, 200)
    return c
  }
  const g = x.createLinearGradient(0, 0, 0, 200)
  g.addColorStop(0, '#9fdcff')
  g.addColorStop(1, '#ffe2ec')
  x.fillStyle = g
  x.fillRect(0, 0, 320, 200)
  x.fillStyle = '#7cc46b'
  x.fillRect(0, 150, 320, 50)
  x.fillStyle = '#3b2a4a'
  x.font = '700 34px "Baloo 2", system-ui, sans-serif'
  x.textAlign = 'center'
  x.fillText('Halo!', 160, 90)
  x.font = '700 18px "Baloo 2", system-ui, sans-serif'
  x.fillText('ketuk aku ♥', 160, 125)
  return c
}

function Laptop() {
  const wished = useGame((s) => s.wished)
  const tex = useMemo(() => canvasTexture(screenCanvas(wished)), [wished])
  const glow = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (glow.current) (glow.current.material as THREE.MeshBasicMaterial).opacity = wished ? 0.25 + Math.sin(clock.elapsedTime * 3) * 0.15 : 0
  })
  return (
    <group position={[0, 0.78, 0]} rotation={[0, -Math.PI / 2, 0]}>
      <mesh material={toon('#c9ccd6')} position={[0, 0.015, 0]}>
        <boxGeometry args={[0.8, 0.03, 0.55]} />
      </mesh>
      <group position={[0, 0.03, -0.27]} rotation={[-0.25, 0, 0]}>
        <mesh material={toon('#c9ccd6')} position={[0, 0.27, -0.01]}>
          <boxGeometry args={[0.8, 0.54, 0.02]} />
        </mesh>
        <mesh position={[0, 0.27, 0.002]}>
          <planeGeometry args={[0.72, 0.46]} />
          <meshBasicMaterial map={tex} toneMapped={false} />
        </mesh>
        <mesh ref={glow} position={[0, 0.27, 0.01]}>
          <planeGeometry args={[0.95, 0.7]} />
          <meshBasicMaterial color="#ffe08a" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
      </group>
    </group>
  )
}


// Tudung kaca di atas kue: terangkat setelah film selesai.
function Cloche() {
  const watched = useGame((s) => s.watched)
  const ref = useRef<THREE.Group>(null)
  const mat = useMemo(() => {
    const m = toon('#e6f6ff').clone()
    m.transparent = true
    m.opacity = 0.45
    m.depthWrite = false
    return m
  }, [])
  useFrame((_, dt) => {
    const g = ref.current
    if (!g) return
    const goal = watched ? 1 : 0
    const k = g.userData.k ?? goal
    const nk = k + (goal - k) * (1 - Math.exp(-1.5 * dt))
    g.userData.k = nk
    g.position.y = 0.73 + nk * 1.2
    mat.opacity = 0.45 * (1 - nk)
    g.visible = nk < 0.98
  })
  return (
    <group ref={ref} position={[0, 0.73, 0]} userData={LIVE}>
      <mesh material={mat}>
        <sphereGeometry args={[0.46, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      <mesh material={toon('#f2c14e', { emissive: '#a37514' })} position={[0, 0.5, 0]}>
        <sphereGeometry args={[0.05, 8, 6]} />
      </mesh>
    </group>
  )
}

// Galih: menunggu di dekat layar, lalu duduk di sofa sebelahmu, setelah film berdiri di samping kue.
function Me() {
  const gave = useGame((s) => s.gave)
  const watched = useGame((s) => s.watched)
  const [wave, setWave] = useState(true)
  const ref = useRef<THREE.Group>(null)
  const st = useRef({ x: GALIH_WAIT[0], z: GALIH_WAIT[1], seated: false, init: false, v: 0, t0: 0, key: '', leg: 0, finT0: -1, finPts: [] as [number, number][] })
  useFrame(({ clock }, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const s = st.current
    const g = ref.current
    if (!g) return
    if (!s.t0) s.t0 = clock.elapsedTime
    const showing = useTheater.getState().stage !== 'idle'
    // tujuan sesuai cerita
    let route: [number, number][]
    let sit = false
    const fin = useFinale.getState().step
    if (fin !== 'off') {
      const t0 = useFinale.getState().t0
      if (s.finT0 !== t0 && fin === 'dim') {
        s.finT0 = t0
        s.finPts = [...findPath('room', new THREE.Vector3(s.x, 0, s.z), new THREE.Vector3(FINALE_PAIR.him[0], 0, FINALE_PAIR.him[1])).map((v) => [v.x, v.z] as [number, number]), FINALE_PAIR.him]
      }
      route = s.finPts.length ? s.finPts : [FINALE_PAIR.him]
    }
    else if (!gave) route = [GALIH_WAIT]
    else if (!watched || showing) {
      route = [[1.0, 0.0], [SEATS[1][0], SEATS[1][1]]]
      sit = true
    } else route = [[3.35, 0.95]]
    if (!s.init) {
      // muncul langsung di tempatnya kalau ruangan baru dimuat
      const last = route[route.length - 1]
      s.x = last[0]
      s.z = last[1]
      s.init = true
    }
    // ikuti rute titik demi titik (rute baru → mulai dari titik pertama)
    const key = route.map((r) => r.join(',')).join(';')
    if (s.key !== key) {
      s.key = key
      s.leg = Math.hypot(route[route.length - 1][0] - s.x, route[route.length - 1][1] - s.z) < 1.1 ? route.length - 1 : 0
    }
    if (s.leg < route.length - 1 && Math.hypot(route[s.leg][0] - s.x, route[s.leg][1] - s.z) < 0.15) s.leg++
    const target = route[s.leg]
    const dx = target[0] - s.x
    const dz = target[1] - s.z
    const d = Math.hypot(dx, dz)
    const want = d > 0.04 ? 1.7 : 0
    s.v += (want - s.v) * (1 - Math.exp(-8 * dt))
    if (d > 0.04) {
      const step = Math.min(d, s.v * dt)
      s.x += (dx / d) * step
      s.z += (dz / d) * step
      g.rotation.y = Math.atan2(dx, dz)
    } else if (sit || fin === 'reveal' || fin === 'show') g.rotation.y += (Math.PI - g.rotation.y) * 0.1
    else {
      const goal = Math.atan2(nav.pos.x - s.x, nav.pos.z - s.z)
      let diff = goal - g.rotation.y
      diff = Math.atan2(Math.sin(diff), Math.cos(diff))
      g.rotation.y += diff * 0.06
    }
    s.seated = sit && d < 0.05
    g.position.set(s.x, s.seated ? 0.16 : 0, s.z)
    actors.galih.x = s.x
    actors.galih.z = s.z
    const near = Math.hypot(nav.pos.x - s.x, nav.pos.z - s.z) < 2
    const should = fin === 'off' && !s.seated && d < 0.05 && (clock.elapsedTime - s.t0 < 3 || near)
    if (should !== wave) setWave(should)
  })
  return (
    <group
      onClick={(e) => {
        e.stopPropagation()
        if (e.delta > 10 || talking()) return
        const g = useGame.getState()
        if (g.phase !== 'interior' || g.overlay || useTheater.getState().stage !== 'idle') return
        if (!g.gave) return walkTo(GALIH_WAIT[0], GALIH_WAIT[1] + 1.05, 'in-me')
        if (Math.hypot(nav.pos.x - st.current.x, nav.pos.z - st.current.z) < 2.4) chatMe()
        else walkTo(st.current.x + 0.8, st.current.z + 0.6)
      }}
    >
      <Chibi ref={ref} look={LOOKS.me} who="me" act="wait" attend={() => (Math.hypot(nav.pos.x - st.current.x, nav.pos.z - st.current.z) < 4 ? [nav.pos.x, nav.pos.z] : null)} wave={wave} speed={() => Math.min(st.current.v / 1.7, 1)} sit={() => st.current.seated} />
    </group>
  )
}

// Glow lembut (sprite aditif) untuk lampu-lampu, supaya ruangan terasa hangat.
let glowTex: THREE.Texture | null = null
function glowTexture() {
  if (glowTex) return glowTex
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,220,160,0.9)')
  g.addColorStop(0.35, 'rgba(255,190,120,0.35)')
  g.addColorStop(1, 'rgba(255,170,100,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 64, 64)
  glowTex = canvasTexture(c)
  return glowTex
}
function Glow({ position, size = 1, color = '#ffffff' }: { position: [number, number, number]; size?: number; color?: string }) {
  const ref = useRef<THREE.Sprite>(null)
  useFrame(({ clock }) => {
    const m = ref.current
    if (!m) return
    const fin = useFinale.getState().step !== 'off'
    ;(m.material as THREE.SpriteMaterial).opacity = (fin ? 0 : 1 - dim.v * 0.7) * (0.85 + Math.sin(clock.elapsedTime * 3 + position[0]) * 0.08)
  })
  return (
    <sprite ref={ref} position={position} scale={size}>
      <spriteMaterial map={glowTexture()} color={color} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </sprite>
  )
}

// Lilin kecil yang berkedip (tetap menyala saat lampu padam).
function Candle({ position, h = 0.18 }: { position: [number, number, number]; h?: number }) {
  const flame = useRef<THREE.Mesh>(null)
  const glow = useRef<THREE.Sprite>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const f = Math.sin(t * 13 + position[0] * 5) * 0.6 + Math.sin(t * 7.3 + position[2] * 9) * 0.4
    if (flame.current) flame.current.scale.set(1, 1 + f * 0.15, 1)
    // cahaya lilin ikut berdenyut tidak teratur
    if (glow.current) glow.current.scale.setScalar(0.32 + f * 0.03)
  })
  return (
    <group position={position}>
      <mesh material={toon('#fff6e8')} position={[0, h / 2, 0]}>
        <cylinderGeometry args={[0.045, 0.045, h, 10]} />
      </mesh>
      <mesh ref={flame} position={[0, h + 0.05, 0]}>
        <coneGeometry args={[0.025, 0.08, 8]} />
        <meshBasicMaterial color="#ffcf6b" toneMapped={false} />
      </mesh>
      <sprite ref={glow} position={[0, h + 0.05, 0]} scale={0.32}>
        <spriteMaterial map={glowTexture()} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
    </group>
  )
}

// Hadiah bertumpuk berpita.
function Gift({ position, size, color, ribbon, rot = 0 }: { position: [number, number, number]; size: [number, number, number]; color: string; ribbon: string; rot?: number }) {
  const [w, h, d] = size
  return (
    <group position={position} rotation={[0, rot, 0]}>
      <mesh material={toon(color)} position={[0, h / 2, 0]} castShadow>
        <boxGeometry args={size} />
      </mesh>
      <mesh material={toon(ribbon)} position={[0, h / 2, 0]}>
        <boxGeometry args={[w + 0.01, h + 0.01, 0.06]} />
      </mesh>
      <mesh material={toon(ribbon)} position={[0, h / 2, 0]}>
        <boxGeometry args={[0.06, h + 0.01, d + 0.01]} />
      </mesh>
      {[-1, 1].map((sx) => (
        <mesh key={sx} material={toon(ribbon)} position={[sx * 0.06, h + 0.04, 0]} rotation={[0, 0, sx * 0.6]}>
          <torusGeometry args={[0.05, 0.018, 6, 12]} />
        </mesh>
      ))}
    </group>
  )
}

// Setelah finale: lampion masih terlihat naik pelan di jendela kecil kanan.
function WindowLanterns() {
  const done = useGame((s) => s.flags.includes('concluded'))
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    ref.current?.children.forEach((m, i) => {
      const t = (clock.elapsedTime * 0.06 + i * 0.27) % 1
      m.position.set(3.62 + ((i * 0.37) % 0.66) + Math.sin(clock.elapsedTime + i) * 0.03, 1.95 + t * 1.0, -3.645)
      m.scale.setScalar(0.6 + t * 0.4)
      ;((m as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = Math.sin(t * Math.PI)
    })
  })
  if (!done) return null
  return (
    <group ref={ref}>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i}>
          <planeGeometry args={[0.05, 0.065]} />
          <meshBasicMaterial color="#ffb45c" transparent toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

function Cozy() {
  return (
    <group>
      <WindowLanterns />
      {/* tumpukan kado di pojok depan kiri */}
      <Gift position={[-4.05, 0, 3.0]} size={[0.55, 0.42, 0.5]} color="#ff8fab" ribbon="#fff6e8" rot={0.3} />
      <Gift position={[-4.0, 0.42, 3.0]} size={[0.34, 0.28, 0.32]} color="#8ecae6" ribbon="#ffd166" rot={-0.2} />
      <Gift position={[-3.45, 0, 3.25]} size={[0.32, 0.3, 0.32]} color="#cdb4db" ribbon="#e0527a" rot={0.7} />
      {/* lilin di tepi panggung & di dekat jendela */}
      {[-2.75, -2.55, 2.6, 2.8].map((x, i) => (
        <Candle key={x} position={[x, 0.16, -3.15 + (i % 2) * 0.12]} h={0.14 + (i % 2) * 0.08} />
      ))}
      <Candle position={[-4.35, 1.0, 0.3]} h={0.12} />
      {/* glow lampu berdiri & papan nama */}
      {/* lampu berdiri cukup dengan glow (tanpa pointLight, supaya ringan di HP) */}
      <Glow position={[-3.3, 1.65, -3.1]} size={1.6} />
      <Glow position={[3.5, 1.65, -3.1]} size={1.6} />
      <Glow position={[-3.3, 0.15, -3.1]} size={1.4} color="#ffcf9a" />
      <Glow position={[3.5, 0.15, -3.1]} size={1.4} color="#ffcf9a" />
      {/* tanaman gantung di pojok belakang kanan */}
      <group position={[4.4, 3.3, -3.4]}>
        <mesh material={toon('#e9876b')}>
          <cylinderGeometry args={[0.18, 0.13, 0.22, 10]} />
        </mesh>
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={i} material={toon(i % 2 ? '#5fb35a' : '#7ccf6c')} position={[Math.cos(i * 0.9) * 0.16, -0.12 - (i % 3) * 0.18, Math.sin(i * 0.9) * 0.16]}>
            <sphereGeometry args={[0.09, 8, 6]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

// Perabot (sofa, meja, rak, kue, tanaman, …) ikut membuat bayangan supaya terasa menapak lantai.
// Dinding/lantai (receiveShadow) & benda besar tidak ikut: dinding akan menutup cahaya jendela.
// Ruangan kecil & kotak bayangan rapat (±7 m), jadi biaya shadow pass tetap kecil.
// Mode ringan (LITE) dilewati seluruhnya: tiap caster menambah draw call di shadow pass.
const tmpSphere = new THREE.Sphere()
const LAMP = 9
// geometri lengkung: kalau kecil & ikut menerima bayangan, permukaannya membayangi diri sendiri
// (shadow acne / garis-garis di bola, silinder, donat) — cukup membuat bayangan saja
const CURVED = new Set(['SphereGeometry', 'CylinderGeometry', 'CapsuleGeometry', 'ConeGeometry', 'TorusGeometry', 'LatheGeometry', 'IcosahedronGeometry', 'DodecahedronGeometry', 'OctahedronGeometry', 'TorusKnotGeometry', 'TubeGeometry'])
function castFurnitureShadows(root: THREE.Object3D) {
  if (LITE) return
  root.updateWorldMatrix(true, true)
  const visit = (o: THREE.Object3D) => {
    // subtree yang belum aktif (langit/balkon finale, efek tersembunyi) tidak disentuh: bisa
    // dibedakan dari penanda noShadow atau visible=false saat ruangan dipasang
    if (o.userData.noShadow || !o.visible) return
    for (const ch of o.children) visit(ch)
    const m = o as THREE.Mesh
    if (!m.isMesh || m.castShadow || m.receiveShadow || m.userData.xray) return
    const mat = m.material as THREE.Material
    if (Array.isArray(mat) || !(mat as THREE.MeshToonMaterial).isMeshToonMaterial || mat.transparent || mat.side === THREE.BackSide) return
    const g = m.geometry
    if (!g.boundingSphere) g.computeBoundingSphere()
    tmpSphere.copy(g.boundingSphere!).applyMatrix4(m.matrixWorld)
    // detail kecil (lilin, popcorn, kancing, kumis…) bayangannya tak terlihat: dilewati supaya
    // shadow pass tidak menambah ratusan draw call di HP
    if (tmpSphere.radius > 1.8 || tmpSphere.radius < 0.12 || tmpSphere.center.y > 3.2) return
    m.castShadow = true
    // menerima bayangan hanya untuk permukaan datar/kotak atau benda lengkung yang cukup besar
    // (dudukan sofa, meja bundar); lengkung kecil tetap memakai shading toon tanpa self-shadow
    m.receiveShadow = !CURVED.has(g.type) || tmpSphere.radius > 0.6
  }
  visit(root)
}

export default function Interior() {
  const lamp = useRef<THREE.PointLight>(null)
  const root = useRef<THREE.Group>(null)
  useEffect(() => {
    const r = root.current
    if (!r) return
    castFurnitureShadows(r)
    // setelah pengaturan bayangan per benda: gabungkan perabot & dinding yang diam (lihat batch.ts)
    const undo = bakeStatic(r, 0, false)
    // beberapa model (kit/GLB) baru masuk setelah dimuat: ulangi sekali lagi
    const id = setTimeout(() => castFurnitureShadows(r), 1500)
    return () => {
      clearTimeout(id)
      undo()
    }
  }, [])
  useFrame(() => {
    // finale: semua lampu padam total, hanya lilin & langit
    const off = useFinale.getState().step !== 'off' ? 1 : 0.85
    if (lamp.current) lamp.current.intensity = LAMP * (1 - dim.v * off)
  })
  return (
    <group ref={root}>
      <Room />
      <Screen />
      <Projector />
      <FairyLights />
      <Balloons position={[-4.25, 0, -3.25]} colors={['#ff8fab', '#ffd166', '#8ecae6']} />
      <Balloons position={[4.3, 0, -3.3]} colors={['#cdb4db', '#ff8fab']} seed={2} />
      <Furniture />
      <Lemari />
      <Decor />
      <Me />
      <Cozy />
      <FrontNook />
      {/* pemandangan malam finale: tidak ikut castFurnitureShadows */}
      <group userData={{ noShadow: true, ...LIVE }}>
        <NightView />
      </group>
      {/* lampu tengah hangat: lebih kuat & meluruh ke tepi → tengah ruangan hangat, sudut lebih dalam */}
      <pointLight ref={lamp} position={[0, 2.6, 0.5]} color="#ffcf98" intensity={LAMP} distance={10} decay={1.5} />
    </group>
  )
}
