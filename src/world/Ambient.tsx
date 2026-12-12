import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { nav } from './nav'
import { daytime, mix3 } from './daytime'
import { Sparkles } from '@react-three/drei'
import { toon } from './toon'

// Suasana: langit, laut di sekeliling pulau, awan, kupu-kupu, dan debu langkah kaki.

const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches

export function gradientTexture(stops: [number, string][], h = 256) {
  const c = document.createElement('canvas')
  c.width = 4
  c.height = h
  const x = c.getContext('2d')!
  const g = x.createLinearGradient(0, 0, 0, h)
  for (const [o, col] of stops) g.addColorStop(o, col)
  x.fillStyle = g
  x.fillRect(0, 0, 4, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function Sky({ room }: { room?: boolean }) {
  if (room) return <RoomSky />
  return <SkyDome />
}

function RoomSky() {
  const tex = useMemo(
    () =>
      gradientTexture([
        [0, '#2a1820'],
        [0.5, '#3a222c'],
        [1, '#4e2e36'],
      ]),
    [],
  )
  return <primitive attach="background" object={tex} />
}

// Langit kubah ala lukisan: biru dalam di atas, krem keemasan di cakrawala, halo matahari.
// Kubah mengikuti kamera; warnanya mengikuti waktu (siang → senja → malam).
export const SUN_DIR = new THREE.Vector3(0.55, 0.42, 0.6).normalize()
const SKY_VS = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`
const SKY_FS = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uHorizon;
uniform vec3 uBelow;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.2, h));
  col = mix(col, uTop, smoothstep(0.16, 0.7, h));
  col = mix(col, uBelow, smoothstep(0.0, -0.12, h));
  float s = max(dot(d, uSunDir), 0.0);
  col += uSunCol * (pow(s, 900.0) * 1.4 + pow(s, 40.0) * 0.14 + pow(s, 5.0) * 0.03);
  // butir halus supaya gradasi tidak berpita
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  col += (n - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`
function SkyDome() {
  const ref = useRef<THREE.Mesh>(null)
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SKY_VS,
        fragmentShader: SKY_FS,
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        fog: false,
        uniforms: {
          uTop: { value: new THREE.Color() },
          uMid: { value: new THREE.Color() },
          uHorizon: { value: new THREE.Color() },
          uBelow: { value: new THREE.Color() },
          uSunDir: { value: SUN_DIR },
          uSunCol: { value: new THREE.Color() },
        },
      }),
    [],
  )
  useFrame(({ camera }) => {
    const v = daytime.v
    const u = mat.uniforms
    // cel: siang biru cerah jenuh di atas → biru muda bersih di cakrawala (bukan krem pucat)
    // Fase 2 (A6): langit siang sedikit lebih biru & jenuh (cakrawala tidak lagi nyaris putih)
    u.uTop.value.copy(mix3('#3797ea', '#8f86c9', '#141a45', v))
    u.uMid.value.copy(mix3('#7cc5f2', '#ff9aa9', '#2b3266', v))
    u.uHorizon.value.copy(mix3('#b4e0f9', '#ffb38a', '#40447e', v))
    u.uBelow.value.copy(mix3('#c6e5f9', '#f3b096', '#28305e', v))
    u.uSunCol.value.copy(mix3('#fff0c8', '#ff9a5c', '#9fb4ff', v))
    // matahari turun ke cakrawala saat senja, bulan tinggi saat malam
    SUN_DIR.set(0.55, v <= 1 ? 0.42 - v * 0.34 : 0.08 + (v - 1) * 0.5, 0.6 - Math.max(0, v - 1) * 1.4).normalize()
    ref.current?.position.copy(camera.position)
  })
  return (
    <mesh ref={ref} material={mat} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[100, 32, 16]} />
    </mesh>
  )
}

// Bintang di langit & kunang-kunang di taman, muncul saat malam.
export function NightSparkles() {
  const ref = useRef<THREE.Group>(null)
  useFrame(() => {
    if (ref.current) ref.current.visible = daytime.v > 1.35
  })
  return (
    <group ref={ref} visible={false}>
      <Sparkles count={160} scale={[140, 30, 140]} position={[11, 32, 0]} size={6} speed={0.05} color="#fff6dc" opacity={0.9} noise={0} />
      <Sparkles count={26} scale={[16, 1.6, 16]} position={[26.5, 0.9, 0]} size={5} speed={0.35} color="#e8ff8a" />
      <Sparkles count={14} scale={[7, 1.4, 7]} position={[-9, 0.8, 7]} size={5} speed={0.35} color="#e8ff8a" />
      <Sparkles count={14} scale={[10, 1.4, 8]} position={[0, 0.8, 3]} size={4} speed={0.3} color="#e8ff8a" />
    </group>
  )
}

// Laut: bidang besar yang dipecah banyak segitiga (supaya ikut melengkung ke cakrawala)
// dengan tekstur riak yang mengalir pelan.
export function waterCanvas() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const x = c.getContext('2d')!
  // cel: biru laut cerah jenuh + riak putih/biru muda bertepi jelas
  x.fillStyle = '#55b6ea'
  x.fillRect(0, 0, 128, 128)
  let s = 5
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 26; i++) {
    const px = r() * 128
    const py = r() * 128
    const w = 6 + r() * 14
    x.strokeStyle = r() < 0.7 ? 'rgba(134,212,246,.9)' : 'rgba(255,255,255,.8)'
    x.lineWidth = 1.6
    for (const ox of [0, 128, -128])
      for (const oy of [0, 128, -128]) {
        x.beginPath()
        x.moveTo(px + ox, py + oy)
        x.quadraticCurveTo(px + ox + w / 2, py + oy - 2.5, px + ox + w, py + oy)
        x.stroke()
      }
  }
  return c
}

// [cx, cz, a, b, n] pulau utama, taman, pantai selatan, dan 3 pulau jauh terbesar (salinan angka IslandSpec)
const SEA_ISLANDS: [number, number, number, number, number][] = [
  [-8.8, -8.8, 22.5, 22.5, 12],
  [26.5, 0, 9.4, 9.9, 9],
  [0, 31, 12, 7.6, 6],
  [-4, -47, 13, 6.5, 6],
  [-47, -6, 7.5, 11, 4],
  [41, 24, 6.5, 6, 3],
]
const seaT = { value: 0 }
export function Sea() {
  const mat = useMemo(() => {
    const t = new THREE.CanvasTexture(waterCanvas())
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(70, 70)
    t.anisotropy = 4
    const m = new THREE.MeshBasicMaterial({ map: t })
    // Fase 2 (A6): gradasi kedalaman tanpa tekstur tambahan — dekat pantai turkis terang, menjauh biru tua.
    // Jarak dihitung ke "superelips" tiap pulau (bentuk sama dengan Island), 6 pulau, di fragment shader.
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uSeaT = seaT
      sh.uniforms.uIsl = { value: SEA_ISLANDS.map(([x, z, a, b]) => new THREE.Vector4(x, z, a, b)) }
      sh.uniforms.uIslN = { value: SEA_ISLANDS.map((s) => s[4]) }
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vSeaXZ;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n\tvSeaXZ = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;')
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec2 vSeaXZ;\nuniform vec4 uIsl[${SEA_ISLANDS.length}];\nuniform float uIslN[${SEA_ISLANDS.length}];\nuniform float uSeaT;`)
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
	float sd = 9.0;
	for ( int i = 0; i < ${SEA_ISLANDS.length}; i ++ ) {
		vec2 q = abs( vSeaXZ - uIsl[ i ].xy ) / uIsl[ i ].zw;
		float n = uIslN[ i ];
		sd = min( sd, pow( pow( q.x + 1e-4, n ) + pow( q.y + 1e-4, n ), 1.0 / n ) );
	}
	float shallow = 1.0 - smoothstep( 1.02, 1.38, sd );
	// tiga pita kedalaman (cel): turkis dangkal → biru laut → biru tua di lepas pantai
	float mid = smoothstep( 1.3, 1.9, sd );
	float deep = smoothstep( 1.9, 3.2, sd );
	vec3 depthK = mix( vec3( 1.0 ), vec3( 0.78, 0.87, 1.0 ), mid );
	depthK = mix( depthK, vec3( 0.52, 0.66, 0.94 ), deep );
	diffuseColor.rgb *= mix( depthK, vec3( 1.25, 1.2, 1.04 ), shallow );
	// buih garis pantai digambar oleh mesh buih di Terrain.tsx (tepat di garis air); sd≈1 di sini tertutup pasir`,
        )
    }
    m.customProgramCacheKey = () => 'sea4'
    return m
  }, [])
  useFrame(({ clock }) => {
    mat.color.copy(mix3('#ffffff', '#ffd2bd', '#5868a8', daytime.v))
    seaT.value = clock.elapsedTime
    const m = mat.map!
    m.offset.x = (clock.elapsedTime * 0.012) % 1
    m.offset.y = Math.sin(clock.elapsedTime * 0.3) * 0.02
  })
  return (
    <mesh material={mat} rotation={[-Math.PI / 2, 0, 0]} position={[11, -1.15, 0]} renderOrder={-2}>
      {/* datar (lengkungan dunia mati): tidak perlu 24 ribu segitiga */}
      <planeGeometry args={[420, 420, 8, 8]} />
    </mesh>
  )
}

// Awan kumulus yang "dilukis": gumpalan lembut, atas putih bersinar, bawah biru keabuan.
function cloudCanvas(seed: number) {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const x = c.getContext('2d')!
  let s = seed
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const puffs: [number, number, number][] = []
  const n = 11 + Math.floor(r() * 5)
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1)
    // bentuk gunung: tinggi di tengah, rendah di pinggir
    const px = 70 + t * 372 + (r() - 0.5) * 30
    const mound = Math.sin(t * Math.PI)
    const rad = 30 + mound * 52 + r() * 18
    const py = 200 - mound * 70 - rad * 0.35 + (r() - 0.5) * 14
    puffs.push([px, py, rad])
  }
  // cel: siluet putih utuh, lalu sisi bawahnya diarsir SATU warna biru muda bertepi jelas
  // (dulu tiap gumpalan punya bayangan sendiri → terlihat seperti gelembung bertumpuk)
  const disc = (px: number, py: number, rad: number) => {
    x.beginPath()
    x.arc(px, py, rad, 0, Math.PI * 2)
    x.fill()
  }
  // Fase 2 (A6): dua tingkat bayangan — dasar biru keabuan, pita tengah biru muda, puncak putih
  x.fillStyle = '#a7c3e6'
  for (const [px, py, rad] of puffs) disc(px, py, rad)
  x.globalCompositeOperation = 'source-atop'
  x.fillStyle = '#d2e4f6'
  for (const [px, py, rad] of puffs) disc(px - rad * 0.06, py - rad * 0.16, rad * 0.99)
  x.fillStyle = '#ffffff'
  for (const [px, py, rad] of puffs) disc(px - rad * 0.12, py - rad * 0.36, rad * 0.97)
  // dasar awan rata & lembut
  x.globalCompositeOperation = 'destination-out'
  const f = x.createLinearGradient(0, 196, 0, 236)
  f.addColorStop(0, 'rgba(0,0,0,0)')
  f.addColorStop(1, 'rgba(0,0,0,1)')
  x.fillStyle = f
  x.fillRect(0, 196, 512, 60)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

// awan besar melingkari kepulauan, jauh di cakrawala
const CLOUDS: [number, number, number, number][] = [
  // sudut (rad), jarak, tinggi, lebar
  [0.2, 88, 16, 46],
  [0.75, 92, 24, 58],
  [1.3, 86, 13, 40],
  [1.85, 90, 20, 52],
  [2.4, 94, 28, 62],
  [2.95, 88, 15, 44],
  [3.5, 90, 22, 56],
  [4.05, 86, 12, 38],
  [4.6, 92, 26, 60],
  [5.15, 88, 17, 48],
  [5.7, 90, 21, 54],
  [6.0, 84, 34, 36],
]
export function Clouds() {
  const tex = useMemo(() => [cloudCanvas(11), cloudCanvas(29), cloudCanvas(53)], [])
  const mats = useMemo(() => tex.map((map) => new THREE.SpriteMaterial({ map, fog: false, depthWrite: false, transparent: true })), [tex])
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock, camera }) => {
    const v = daytime.v
    for (const m of mats) {
      m.color.copy(mix3('#ffffff', '#ffc6b6', '#59609a', v))
      m.opacity = v > 1.6 ? 0.75 : 1
    }
    const g = ref.current
    if (!g) return
    // awan ikut kamera (selalu jauh di cakrawala) dan berputar sangat pelan
    g.position.set(camera.position.x, 0, camera.position.z)
    if (!REDUCED) g.rotation.y = clock.elapsedTime * 0.004
  })
  return (
    <group ref={ref}>
      {CLOUDS.map(([a, d, h, w], i) => (
        <sprite key={i} material={mats[i % 3]} position={[Math.cos(a) * d, h * 0.5 + 3, Math.sin(a) * d]} scale={[w * 0.95, w * 0.48, 1]} renderOrder={-9} />
      ))}
    </group>
  )
}

// Kupu-kupu kecil yang terbang berputar-putar di atas taman: semua sayap satu InstancedMesh, semua badan satu lagi.
const BUTTERFLIES: { home: [number, number]; color: string; seed: number }[] = [
  { home: [-3.5, 3], color: '#ff9ec4', seed: 1 },
  { home: [4, -1.5], color: '#ffd166', seed: 2 },
  { home: [-5, -6.5], color: '#c3a6ff', seed: 3 },
  { home: [6.5, 5.5], color: '#ffffff', seed: 4 },
  { home: [-8.5, 7], color: '#9fe3ff', seed: 5 },
]
// sayap rebah di bidang XZ, mengepak dengan rotasi di sumbu Z; sayap kiri = cermin (skala x -1)
const wingGeometry = (() => {
  let g: THREE.BufferGeometry | null = null
  return () => {
    if (g) return g
    const s = new THREE.Shape()
    s.moveTo(0, 0)
    s.quadraticCurveTo(0.16, 0.14, 0.14, -0.02)
    s.quadraticCurveTo(0.12, -0.12, 0, 0)
    return (g = new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2))
  }
})()
const bodyM = new THREE.Matrix4()
const wingM = new THREE.Matrix4()
const mirrorX = new THREE.Vector3()
export function Butterflies() {
  const wings = useRef<THREE.InstancedMesh>(null)
  const bodies = useRef<THREE.InstancedMesh>(null)
  const prev = useRef(BUTTERFLIES.map(() => ({ x: 0, z: 0, ry: 0 })))
  const wingMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }), [])
  const bodyGeo = useMemo(() => new THREE.BoxGeometry(0.02, 0.02, 0.12), [])
  useLayoutEffect(() => {
    const c = new THREE.Color()
    BUTTERFLIES.forEach((b, i) => [0, 1].forEach((k) => wings.current!.setColorAt(i * 2 + k, c.set(b.color))))
  }, [])
  useFrame(({ clock }) => {
    const W = wings.current
    const B = bodies.current
    if (!W || !B) return
    BUTTERFLIES.forEach(({ home, seed }, i) => {
      const t = clock.elapsedTime + seed * 10
      const p = prev.current[i]
      const x = home[0] + Math.sin(t * 0.45) * 1.6 + Math.sin(t * 1.3) * 0.3
      const z = home[1] + Math.cos(t * 0.33) * 1.3
      if (Math.abs(x - p.x) + Math.abs(z - p.z) > 1e-4) p.ry = Math.atan2(x - p.x, z - p.z)
      p.x = x
      p.z = z
      bodyM.makeRotationY(p.ry).setPosition(x, 0.9 + Math.sin(t * 2.1) * 0.25, z)
      B.setMatrixAt(i, bodyM)
      const flap = 0.2 + Math.sin(t * 18) * 0.9
      for (const side of [1, -1]) W.setMatrixAt(i * 2 + (side > 0 ? 0 : 1), wingM.makeRotationZ(flap * side).scale(mirrorX.set(side, 1, 1)).premultiply(bodyM))
    })
    W.instanceMatrix.needsUpdate = true
    B.instanceMatrix.needsUpdate = true
  })
  return (
    <group>
      <instancedMesh ref={wings} args={[wingGeometry(), wingMat, BUTTERFLIES.length * 2]} frustumCulled={false} />
      <instancedMesh ref={bodies} args={[bodyGeo, toon('#3b2a2a'), BUTTERFLIES.length]} frustumCulled={false} />
    </group>
  )
}

// Kepulan debu kecil di bawah kaki saat berjalan.
export function Dust({ color = '#fffaf0' }: { color?: string }) {
  const N = 14
  const meshes = useRef<(THREE.Mesh | null)[]>([])
  const st = useMemo(() => Array.from({ length: N }, () => ({ life: 0, x: 0, z: 0, s: 1 })), [])
  const acc = useRef(0)
  const idx = useRef(0)
  const puffSeen = useRef(nav.puff)
  const mats = useMemo(() => Array.from({ length: N }, () => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false })), [color])
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    // mendarat dari lompatan: kepulan melingkar
    if (nav.puff !== puffSeen.current) {
      puffSeen.current = nav.puff
      for (let k = 0; k < 6; k++) {
        const p = st[idx.current]
        const a = (k / 6) * Math.PI * 2
        p.life = 1
        p.x = nav.pos.x + Math.cos(a) * 0.22
        p.z = nav.pos.z + Math.sin(a) * 0.22
        p.s = 1
        idx.current = (idx.current + 1) % N
      }
    }
    if (nav.speed > 0.5 && nav.jumpT < 0) {
      acc.current += dt
      // lari: debu lebih rapat & besar
      if (acc.current > 0.16 / (1 + nav.sprint)) {
        acc.current = 0
        const p = st[idx.current]
        const back = 0.12
        p.life = 1
        p.x = nav.pos.x - Math.sin(nav.heading) * back + (Math.random() - 0.5) * 0.15
        p.z = nav.pos.z - Math.cos(nav.heading) * back + (Math.random() - 0.5) * 0.15
        p.s = (0.7 + Math.random() * 0.5) * (1 + nav.sprint * 0.6)
        idx.current = (idx.current + 1) % N
      }
    }
    st.forEach((p, i) => {
      const m = meshes.current[i]
      if (!m) return
      if (p.life <= 0) {
        m.visible = false
        return
      }
      p.life -= dt * 1.8
      m.visible = true
      const k = 1 - p.life
      m.position.set(p.x, 0.06 + k * 0.18, p.z)
      m.scale.setScalar(p.s * (0.5 + k * 0.9))
      mats[i].opacity = Math.max(0, p.life) * 0.7
    })
  })
  return (
    <group>
      {st.map((_, i) => (
        <mesh key={i} ref={(m) => void (meshes.current[i] = m)} material={mats[i]} visible={false}>
          <icosahedronGeometry args={[0.07, 0]} />
        </mesh>
      ))}
    </group>
  )
}

// Ikan yang sesekali melompat dari laut di sekitar pulau, lengkap dengan cincin riak.
const JUMP_SPOTS: [number, number][] = [
  [-17, 6], [-16, -9], [6, -17], [-6, 17], [16, 12], [16, -10], [37.5, 4], [30, -13], [24, 13],
]
export function JumpingFish() {
  const fish = useRef<THREE.Group>(null)
  const ring = useRef<THREE.Mesh>(null)
  const st = useRef({ i: 0, t: 99, next: 2 })
  const ringMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }), [])
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const s = st.current
    s.t += dt
    const f = fish.current
    const r = ring.current
    if (!f || !r) return
    if (s.t > s.next) {
      s.t = 0
      s.next = 2.5 + Math.random() * 4
      s.i = Math.floor(Math.random() * JUMP_SPOTS.length)
    }
    const [x, z] = JUMP_SPOTS[s.i]
    const k = s.t / 0.9
    f.visible = k < 1
    if (k < 1) {
      f.position.set(x + k * 1.2, -1.15 + Math.sin(k * Math.PI) * 0.9, z)
      f.rotation.z = -(k - 0.5) * 2.4
    }
    const rk = Math.min(1, s.t / 1.6)
    r.position.set(x + (s.t < 0.9 ? 0 : 1.2), -1.11, z)
    r.scale.setScalar(0.3 + rk * 1.6)
    ringMat.opacity = (1 - rk) * 0.7
  })
  return (
    <group>
      <group ref={fish}>
        <mesh material={toon('#8fd3ff')} scale={[1, 0.55, 0.45]}>
          <sphereGeometry args={[0.22, 10, 8]} />
        </mesh>
        <mesh material={toon('#6fb4dc')} position={[-0.24, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <coneGeometry args={[0.1, 0.16, 4]} />
        </mesh>
      </group>
      <mesh ref={ring} material={ringMat} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.45, 0.55, 28]} />
      </mesh>
    </group>
  )
}

// Kelopak sakura yang berguguran pelan di taman bunga.
export function Petals({ trees }: { trees: [number, number][] }) {
  const N = 26
  const ref = useRef<THREE.InstancedMesh>(null)
  const st = useMemo(
    () =>
      Array.from({ length: N }, (_, i) => ({
        tree: i % trees.length,
        t: Math.random() * 6,
        dx: (Math.random() - 0.5) * 1.6,
        dz: (Math.random() - 0.5) * 1.6,
        spin: Math.random() * 6,
      })),
    [trees.length],
  )
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const geo = useMemo(() => {
    const g = new THREE.CircleGeometry(0.06, 5)
    g.scale(1, 0.6, 1)
    return g
  }, [])
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffc4d6', side: THREE.DoubleSide }), [])
  useFrame((_, dtRaw) => {
    const m = ref.current
    if (!m || REDUCED) return
    const dt = Math.min(dtRaw, 0.05)
    st.forEach((p, i) => {
      p.t += dt
      if (p.t > 6) {
        p.t = 0
        p.dx = (Math.random() - 0.5) * 1.6
        p.dz = (Math.random() - 0.5) * 1.6
      }
      const [tx, tz] = trees[p.tree]
      const y = Math.max(0.03, 2.1 - p.t * 0.38)
      dummy.position.set(tx + p.dx + Math.sin(p.t * 1.7 + i) * 0.35 + p.t * 0.12, y, tz + p.dz + Math.cos(p.t * 1.3 + i) * 0.25)
      dummy.rotation.set(p.t * 2 + p.spin, p.t * 1.5, p.spin)
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[geo, mat, N]} frustumCulled={false} />
}
