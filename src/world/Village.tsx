import { useFrame } from '@react-three/fiber'
import { Instance, Instances } from '@react-three/drei'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import * as THREE from 'three'
import { mapCanvas, ticketCanvas } from '../art'
import { LOOKS, STORY } from '../content'
import { toast } from '../toast'
import { Chibi } from './Chibi'
import { useGame } from '../store'
import { BEDS, COTTAGES, FIELD, keepClear, LAMPS, nav, onPath, PATHS, PIER, ROTI, SCOOTER_OFF, SIGNS, STAGE_OFF, TEMPLE_OFF, TREES, WINDMILL } from './nav'
import { daytime, mix3, num3 } from './daytime'
import Garden, { FlowerBeds, GardenBridge } from './Garden'
import { Blooms, Scattered } from './Blooms'
import { Cottage, Forest, Mill, tuftGeometry, tuftMaterial, type TreeAt, leafPuff } from './Props'
import { Signpost } from './Beach'
import { Island, type IslandSpec } from './Terrain'
import { waterCanvas } from './Ambient'
import { GrassTicker, Meadow, type GrassArea } from './Grass'
import { PathEdges } from './Paths'
import { canvasTexture, pathTexture, signCanvas, toon, toonClean, toonMap } from './toon'
import { LIVE } from './batch'
import { StaticBatch } from './StaticBatch'
import { lockShake } from './fx'
import { Swing } from './kit/Swing'
import { KitMesh, kitMaterial } from './kit/KitMesh'
import { awning, bench, chimney, cottageWalls, cottageWindow, doorFrame, doorLeaf, gableRoof, ivy, lantern, planter, signHangers } from './kit/parts'
import { awningTex, carvedSign, stoneTex } from './kit/textures'
import { archShape, heartShape } from './kit/build'
import { crowd, placeWalker } from './crowd'

// Desa: pulau diorama ±43×43 (diperluas ke barat & utara), rumah di tengah, empat lokasi bukti berjauhan.

function rng(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

export const MAIN_ISLAND: IslandSpec = { cx: -8.8, cz: -8.8, a: 22.5, b: 22.5, n: 12, wob: 0.3, seed: 3 }

function Ground() {
  return (
    <group>
      <Island spec={MAIN_ISLAND} rocks={44} M={320} />
      {PATHS.map(([x, z, w, l], i) => (
        <PathSlab key={i} x={x} z={z} w={w} l={l} />
      ))}
      <PathEdges paths={PATHS} onPath={onPath} />
    </group>
  )
}

// Tiap jalan perlu repeat tekstur sendiri supaya kerikilnya tidak melar.
function PathSlab({ x, z, w, l }: { x: number; z: number; w: number; l: number }) {
  const mat = useMemo(() => toonMap(pathTexture(w / 2, l / 2)), [w, l])
  return (
    <mesh material={mat} position={[x, 0.014, z]} receiveShadow>
      <boxGeometry args={[w, 0.012, l, Math.ceil(w), 1, Math.ceil(l)]} />
    </mesh>
  )
}

// pohon pinggir pulau sebagian cemara, supaya siluetnya bervariasi
// sebagian pohon bulat diganti tanaman khas desa: pisang, kamboja, kelapa
const TREE_KINDS: TreeAt[] = TREES.map(([x, z, sc], i) => {
  const edge = x > 11 || z > 11 || x < -28 || z < -28 || (x < -13 && z < -13)
  // (konsep #3: pohon daun membulat dominan. Cemara tinggal aksen; satu tetap di samping kotak surat (i = 12),
  // dan kelapa di samping gapura (i = 11) jadi pohon bulat supaya batangnya tidak melintang di depan pantai)
  if (edge) return [x, z, sc, i === 12 || i % 8 === 3 && i !== 11 ? 'pine' : i % 10 === 1 && i !== 11 ? 'palm' : 'round']
  if (i % 7 === 0 && (x < -12.6 || z < -12.6)) return [x, z, sc, 'blossom']
  if (i % 4 === 1) return [x, z, sc * 0.95, 'banana']
  if (i % 6 === 2) return [x, z, sc, 'frangipani']
  return [x, z, sc, 'round']
})
function Trees() {
  return <Forest trees={TREE_KINDS} />
}

function Scatter() {
  const { flowers, tuftAt, bushAt, puffAt } = useMemo(() => {
    const r = rng(42)
    const flowers: { p: [number, number, number]; c: string }[] = []
    const tufts: [number, number, number][] = []
    const bushes: [number, number, number, number][] = []
    const colors = ['#ff8fab', '#ffd166', '#fff6fb', '#c3a6ff', '#ff6b6b', '#ffb36b']
    const free = (x: number, z: number) =>
      !onPath(x, z) && !keepClear(x, z, 0.2) && !BEDS.some(([bx, bz, w, l]) => Math.abs(x - bx) < w / 2 + 0.25 && Math.abs(z - bz) < l / 2 + 0.25)
    // bunga tumbuh bergerombol supaya taman terlihat ditanam, bukan acak
    while (flowers.length < 480) {
      const cx = -29.5 + r() * 41.5
      const cz = -29.5 + r() * 41.5
      if (!free(cx, cz)) continue
      const c = colors[Math.floor(r() * colors.length)]
      const n = 4 + Math.floor(r() * 4)
      for (let k = 0; k < n; k++) {
        const x = cx + (r() - 0.5) * 0.9
        const z = cz + (r() - 0.5) * 0.9
        if (free(x, z)) flowers.push({ p: [x, 0.15 + r() * 0.07, z], c: r() < 0.55 ? c : '#fffdf8' })
      }
    }
    while (tufts.length < 560) {
      const x = -30 + r() * 42.5
      const z = -30 + r() * 42.5
      if (free(x, z)) tufts.push([x, 0.09, z])
    }
    // semak di sepanjang rumah dan pinggir pulau
    for (const [x, z] of [
      [-2.6, -4.7], [-1.6, -4.6], [1.6, -4.6], [2.6, -4.7], [-3.6, -6.5], [3.6, -6.5],
      [-12.3, 9], [12.3, 9.3], [12.3, -1.6], [-6, -12.4], [9.6, -12.3], [-1.9, 13.0], [8.6, 12.4],
      [-29.6, -6], [-29.6, 4], [-18, -29.6], [-2, -29.6], [12.2, -20], [-24, 12.2], [-17.6, 8.6], [-8.8, -27.4],
    ])
      bushes.push([x, 0.25, z, 0.7 + r() * 0.4])
    const tuftAt = tufts.map((p, i) => new THREE.Matrix4().compose(new THREE.Vector3(p[0], 0, p[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, i * 2.4, 0)), new THREE.Vector3().setScalar(0.8 + (i % 5) * 0.12)))
    const M = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz))
    const bushAt = bushes.map(([x, y, z, s]) => M(x, y, z, s, s * 0.8, s))
    const puffAt = bushes.flatMap(([x, y, z, s]) => [M(x + 0.18 * s, y + 0.2 * s, z + 0.1 * s, s * 0.55, s * 0.55, s * 0.55), M(x - 0.2 * s, y + 0.12 * s, z + 0.16 * s, s * 0.45, s * 0.45, s * 0.45)])
    return { flowers, tuftAt, bushAt, puffAt }
  }, [])
  const bush = toon('#5f9f48')
  return (
    <group>
      <Blooms items={flowers} kind="daisy" />
      <Scattered geometry={tuftGeometry()} material={tuftMaterial()} at={tuftAt} far={30} />
      {/* semak: gumpalan utama + gumpalan kecil lebih terang di atasnya. Grafik-ringan: dulu <Instances> drei =
          seluruh 63 gumpalan pulau digambar tiap frame (±11rb tri); kini InstancedMesh + culling per-instance
          (pembuat bayangan pakai bantalan 5 m seperti pohon supaya bayangan di tepi layar tetap ada) */}
      <Scattered geometry={leafPuff(0.45)} material={bush} at={bushAt} pad={5} cast receive={false} />
      <Scattered geometry={leafPuff(0.45)} material={toon('#8cc255')} at={puffAt} pad={1} receive={false} />
    </group>
  )
}

// Lampu taman bergaya lentera: alas batu, tiang beralur, kotak kaca bercahaya, topi limas.
// Malam: lampu taman & jendela menyala, awan meredup. Material toon di-cache, jadi cukup diubah di sini.
let glowTex: THREE.Texture | null = null
function glowTexture() {
  if (glowTex) return glowTex
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,225,160,0.95)')
  g.addColorStop(0.3, 'rgba(255,200,120,0.4)')
  g.addColorStop(1, 'rgba(255,180,100,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 64, 64)
  glowTex = new THREE.CanvasTexture(c)
  return glowTex
}
function NightLights() {
  const lampMat = toon('#fff4cf', { emissive: '#ffd27a' })
  const glass = toon('#bfe6ff', { emissive: '#7fbfe8' })
  const cloud = toon('#ffffff', { emissive: '#e9f6ff' })
  const halo = useMemo(() => haloMaterial(glowTexture()), [])
  const halos = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    LAMPS.forEach(([x, z], i) => halos.current!.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 1.62, z)))
  }, [])
  useFrame(({ clock }) => {
    const v = daytime.v
    const t = clock.elapsedTime
    // nyala lentera sedikit berdenyut seperti api kecil (lebih terasa saat gelap)
    const flick = 1 + (Math.sin(t * 9.1) * 0.5 + Math.sin(t * 13.7 + 1.3) * 0.3 + Math.sin(t * 3.3) * 0.2) * 0.06 * Math.min(1, v)
    lampMat.emissiveIntensity = num3(0.9, 1.7, 2.6, v) * flick
    glass.emissive.copy(mix3('#7fbfe8', '#ffb46b', '#ffc46b', v))
    glass.emissiveIntensity = num3(0.9, 1.1, 1.6, v)
    cloud.emissive.copy(mix3('#e9f6ff', '#ffb8a0', '#4a4f88', v))
    halo.uniforms.uOpacity.value = Math.max(0, Math.min(1, v - 0.5))
    if (halos.current) halos.current.visible = halo.uniforms.uOpacity.value > 0 // siang: tidak digambar sama sekali
  })
  return (
    <instancedMesh ref={halos} args={[undefined, halo, LAMPS.length]} frustumCulled={false} visible={false} raycast={() => {}}>
      <planeGeometry args={[1.6, 1.6]} />
    </instancedMesh>
  )
}
// pendar lampu: papan ber-instance yang selalu menghadap kamera (satu draw call untuk semua lampu, dulu satu sprite tiap lampu)
function haloMaterial(map: THREE.Texture) {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uMap: { value: map }, uOpacity: { value: 0 } },
    vertexShader: `
varying vec2 vUv;
#include <common>
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vec4 mvPosition = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
  mvPosition.xy += position.xy;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: `
uniform sampler2D uMap;
uniform float uOpacity;
varying vec2 vUv;
#include <common>
#include <fog_pars_fragment>
void main() {
  gl_FragColor = texture2D(uMap, vUv);
  gl_FragColor.a *= uOpacity;
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: true,
  })
}

// Lampu taman: semua bagian digabung per material lalu di-instance (4 draw call untuk semua lampu).
const lampGeos = (() => {
  let g: Record<'base' | 'iron' | 'ironL' | 'glow', THREE.BufferGeometry> | null = null
  return () => {
    if (g) return g
    const at = (geo: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0) => geo.rotateY(ry).translate(x, y, z)
    const iron = [
      at(new THREE.CylinderGeometry(0.08, 0.12, 0.16, 8), 0, 0.23, 0),
      at(new THREE.CylinderGeometry(0.035, 0.05, 1.2, 8), 0, 0.85, 0),
      at(new THREE.CylinderGeometry(0.13, 0.08, 0.05, 4), 0, 1.47, 0),
      at(new THREE.ConeGeometry(0.2, 0.18, 4), 0, 1.83, 0, Math.PI / 4),
      ...[0, 1, 2, 3].map((k) => at(new THREE.BoxGeometry(0.022, 0.28, 0.022), Math.cos((k * Math.PI) / 2 + Math.PI / 4) * 0.115, 1.62, Math.sin((k * Math.PI) / 2 + Math.PI / 4) * 0.115)),
    ]
    const ironL = [0.55, 1.35].map((y) => at(new THREE.TorusGeometry(0.05, 0.016, 5, 10).rotateX(Math.PI / 2), 0, y, 0)).concat([at(new THREE.SphereGeometry(0.035, 6, 5), 0, 1.95, 0)])
    const strip = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs.map((x) => (x.index ? x.toNonIndexed() : x)).map((x) => (x.deleteAttribute('uv'), x)))
    g = {
      base: at(new THREE.CylinderGeometry(0.17, 0.2, 0.16, 8), 0, 0.08, 0),
      iron: strip(iron),
      ironL: strip(ironL),
      glow: at(new THREE.CylinderGeometry(0.13, 0.1, 0.26, 4), 0, 1.62, 0, Math.PI / 4),
    }
    return g
  }
})()
function Lamps() {
  const g = lampGeos()
  const mats = { base: toon('#d8d2c6'), iron: toon('#35514a'), ironL: toon('#4c6d63'), glow: toon('#fff4cf', { emissive: '#ffd27a' }) }
  const items = useMemo(() => LAMPS.map(([x, z]) => [x, z] as [number, number]), [])
  return (
    <group>
      {(Object.keys(g) as (keyof typeof g)[]).map((k) => (
        <InstancedAt key={k} geometry={g[k]} material={mats[k]} at={items} shadow={false} /* bayangan tiang lampu tampak seperti retakan di jalan */ />
      ))}
    </group>
  )
}
function InstancedAt({ geometry, material, at, shadow }: { geometry: THREE.BufferGeometry; material: THREE.Material; at: [number, number][]; shadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    const t = new THREE.Matrix4()
    at.forEach(([x, z], i) => m.setMatrixAt(i, t.makeTranslation(x, 0, z)))
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }, [at])
  return <instancedMesh ref={ref} args={[geometry, material, at.length]} castShadow={shadow} />
}

// Atap pelana: prisma segitiga memanjang di sumbu x.

// Asap cerobong: bola-bola putih yang naik dan memudar (satu InstancedMesh per cerobong, pudar per instance).
const PUFFS = 5
const smokeMaterial = (() => {
  let m: THREE.MeshBasicMaterial | null = null
  return () => {
    if (m) return m
    m = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false })
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFade;\nvarying float vFade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = aFade;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vFade;')
    }
    m.customProgramCacheKey = () => 'smoke'
    return m
  }
})()
const puffM = new THREE.Matrix4()
function Smoke({ position }: { position: [number, number, number] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geo = useMemo(() => {
    const g = leafPuff(1).clone()
    g.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(PUFFS), 1))
    // kolom asap utuh, supaya yang di luar layar tetap dibuang
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0.25, 0.8, 0), 1.6)
    return g
  }, [])
  useEffect(() => () => geo.dispose(), [geo])
  useFrame(({ clock }) => {
    const m = ref.current
    if (!m) return
    const fade = geo.attributes.aFade as THREE.InstancedBufferAttribute
    for (let i = 0; i < PUFFS; i++) {
      const k = (clock.elapsedTime * 0.25 + i / PUFFS) % 1
      const s = 0.15 + k * 0.35
      m.setMatrixAt(i, puffM.makeScale(s, s, s).setPosition(Math.sin(k * 4 + i) * 0.15 + k * 0.5, k * 1.6, 0))
      fade.setX(i, 0.75 * (1 - k))
    }
    m.instanceMatrix.needsUpdate = true
    fade.needsUpdate = true
    m.boundingSphere ??= geo.boundingSphere!.clone()
  })
  return <instancedMesh ref={ref} args={[geo, smokeMaterial(), PUFFS]} position={position} />
}

function House() {
  const phase = useGame((s) => s.phase)
  const unlocked = useGame((s) => s.unlocked)
  const door = useRef<THREE.Group>(null)
  const lock = useRef<THREE.Group>(null)
  const gold = toon('#f2c14e', { emissive: '#a37514' })
  const sign = useMemo(() => carvedSign('RUMAH KITA', '#a0683f', '#fff3dc', '#f2c14e'), [])
  const leaf = useMemo(() => doorLeaf(1.0, 1.86).merged(), [])
  const open = unlocked || phase === 'opening'
  useFrame((_, dt) => {
    if (!door.current) return
    const goal = open ? -1.9 : 0
    door.current.rotation.y += (goal - door.current.rotation.y) * (1 - Math.exp(-2.5 * dt))
    if (lock.current) {
      const k = (performance.now() - lockShake.t) / 600
      lock.current.rotation.z = k < 1 ? Math.sin(k * 40) * 0.35 * (1 - k) : 0
    }
  })
  // Rumah Kita: pondok berbingkai kayu, genteng tanah liat, jendela atap, cerobong batu, teras kecil
  return (
    <group position={[0, 0, -7.65]}>
      <KitMesh
        build={(k) => {
          cottageWalls(k, 6, 5, 2.8, { beamY: 2.32 })
          gableRoof(k, 6, 5, 2, 2.8, { over: 0.42, attic: true })
          // jendela atap (dormer) di sisi depan
          k.group({ x: -1.55, z: 1.15 }, () => {
            k.box('plaster', 1.05, 0.95, 1.3, { y: 3.35, base: true, r: 0.04, tile: 1.6 })
            gableRoof(k, 1.05, 1.3, 0.55, 4.3, { over: 0.14, thick: 0.1 })
          })
          k.group({ x: -1.55, z: 1.15, ry: 0 }, () => cottageWindow(k, { x: 0, y: 3.82, z: 0.66 }, 0.6, 0.5, { shutters: false, flowers: false, arch: true }))
          chimney(k, 1.8, 3.6, -0.6, 1.55)
          // jendela depan & samping
          for (const x of [-1.9, 1.9]) cottageWindow(k, { x, y: 1.55, z: 2.5 }, 0.95, 0.95)
          cottageWindow(k, { x: 3.0, y: 1.55, z: 0, ry: Math.PI / 2 }, 0.9, 0.9)
          cottageWindow(k, { x: -3.0, y: 1.55, z: 0, ry: -Math.PI / 2 }, 0.9, 0.9)
          cottageWindow(k, { x: 1.3, y: 1.55, z: -2.5, ry: Math.PI }, 0.9, 0.9, { flowers: false })
          doorFrame(k, { x: 0, z: 2.5 }, 1.12, 1.95)
          // teras: dua tiang bubut + atap pelana kecil menghadap depan
          for (const x of [-0.95, 0.95]) {
            k.cyl('trim', 0.07, 0.08, 2.3, { x, y: 1.15, z: 3.45, seg: 10 })
            k.cyl('stone', 0.14, 0.16, 0.18, { x, y: 0.09, z: 3.45, seg: 10 })
          }
          k.group({ z: 3.0, ry: Math.PI / 2 }, () => gableRoof(k, 1.3, 2.2, 0.55, 2.3, { over: 0.18, thick: 0.1 }))
          k.box('woodDark', 2.3, 0.12, 0.12, { y: 2.3, z: 3.5, r: 0.03 })
          // keset, pot bunga, bangku, tanaman rambat, lentera
          k.box('flowerA', 0.9, 0.025, 0.5, { y: 0.15, z: 3.0, r: 0.01 })
          planter(k, -1.25, 3.25, 1.2)
          planter(k, 1.25, 3.25, 1.2)
          bench(k, -2.1, 2.95, 0, 1.1)
          ivy(k, -2.92, 2.55, 2.6, 3)
          ivy(k, 2.92, 2.55, 1.6, 7)
          lantern(k, 0.82, 1.7, 2.66)
          lantern(k, -0.82, 1.7, 2.66)
          signHangers(k, 0, 2.08, 3.5, 1.25)
        }}
      />
      {/* papan nama berukir di depan teras */}
<Swing pivot={[0, 2.08, 3.5]}>
      <mesh position={[0, -0.22, 0]}>
        <planeGeometry args={[1.25, 0.42]} />
        <meshBasicMaterial map={sign} transparent toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
</Swing>
      <Smoke position={[1.8, 5.35, -0.6]} />
      {/* daun pintu, berengsel di kiri */}
      <group ref={door} position={[-0.5, 0.14, 2.58]} userData={LIVE}>
        {leaf.map(({ key, geo }) => (
          <mesh key={key} geometry={geo} material={kitMaterial(key)} castShadow />
        ))}
        {!unlocked && (
          <group ref={lock} position={[0.5, 1, 0.12]}>
            <mesh material={gold}>
              <boxGeometry args={[0.28, 0.24, 0.1]} />
            </mesh>
            <mesh material={toon('#c9ccd1')} position={[0, 0.16, 0]}>
              <torusGeometry args={[0.09, 0.025, 6, 14, Math.PI]} />
            </mesh>
          </group>
        )}
      </group>
    </group>
  )
}

// Panggung komedi kecil: lantai papan, tirai berlipit, bingkai berlampu, valance bergerigi.
function Stage() {
  const ticket = useMemo(() => canvasTexture(ticketCanvas(false)), [])
  const sign = useMemo(() => carvedSign('KOMEDI', '#9b2f3a', '#fff1d6', '#f2c14e'), [])
  const W = 3.4
  // Panggung komedi kecil: lantai papan berbingkai, rok depan berumbai, lengkung prosenium berlampu,
  // tirai beludru berlipit diikat tali emas, valance bergerigi, lampu sorot, mikrofon & kursi bar.
  return (
    <group position={[-8.5, 0, 0.15]}>
      <KitMesh
        colors={{ wood: '#c78b55', woodDark: '#8f5f3a', stone: '#d9cfc2' }}
        extra={{
          curtain: toonClean('#c8384a'),
          curtainD: toonClean('#a52a3b'),
          frame: toonClean('#6a2f3c'),
          frameL: toonClean('#8a4252'),
          skirt: toonClean('#3d4a7a'),
          skirtL: toonClean('#f2c14e'),
          metal: toonClean('#3a3a44'),
          seat: toonClean('#e0526f'),
        }}
        build={(k) => {
          // alas & lantai
          k.box('stone', W + 0.2, 0.12, 2.3, { y: 0, base: true, r: 0.05, tile: 0.8 })
          k.box('woodDark', W, 0.3, 2.1, { y: 0.1, base: true, r: 0.05, tile: 0.7 })
          k.box('wood', W - 0.06, 0.04, 2.04, { y: 0.39, base: true, r: 0.015, tile: 0.7 })
          k.box('gold', W + 0.04, 0.05, 0.06, { y: 0.4, z: 1.05, r: 0.02 })
          // rok depan biru dengan umbul-umbul emas
          k.box('skirt', W - 0.1, 0.26, 0.03, { y: 0.12, z: 1.07, base: true, r: 0.01 })
          const n = 12
          for (let i = 0; i < n; i++) k.add(i % 2 ? 'skirtL' : 'curtain', new THREE.ConeGeometry(0.13, 0.2, 3), { x: -W / 2 + 0.14 + (i * (W - 0.28)) / (n - 1), y: 0.3, z: 1.1, rx: Math.PI, rz: 0 })
          // tangga kecil dua anak
          k.box('wood', 0.9, 0.13, 0.36, { x: 1.1, y: 0, z: 1.3, base: true, r: 0.03, tile: 0.6 })
          k.box('wood', 0.9, 0.13, 0.26, { x: 1.1, y: 0.13, z: 1.24, base: true, r: 0.03, tile: 0.6 })
          // tirai belakang berlipit
          const nc = 14
          for (let i = 0; i < nc; i++) k.cyl(i % 2 ? 'curtain' : 'curtainD', 0.13, 0.15, 2.42, { x: -W / 2 + 0.12 + (i * (W - 0.24)) / (nc - 1), y: 1.62, z: -0.92, seg: 10 })
          // tirai samping diikat tali emas
          for (const sx of [-1, 1]) {
            k.group({ x: sx * (W / 2 - 0.28), z: -0.45 }, () => {
              k.add('curtain', new THREE.CylinderGeometry(0.2, 0.3, 1.7, 12).scale(1, 1, 0.7), { y: 1.97 })
              k.add('gold', new THREE.TorusGeometry(0.16, 0.035, 6, 14), { y: 1.15, rx: Math.PI / 2 })
              k.add('curtain', new THREE.ConeGeometry(0.3, 0.78, 12).scale(1, 1, 0.7), { y: 0.78 })
            })
          }
          // lengkung prosenium: tiang bergaris + balok atas + hiasan
          for (const sx of [-1, 1]) {
            k.box('frame', 0.2, 2.55, 0.2, { x: sx * (W / 2 + 0.07), y: 0.4, z: -0.3, base: true, r: 0.05 })
            k.box('frameL', 0.24, 0.12, 0.24, { x: sx * (W / 2 + 0.07), y: 0.4, z: -0.3, base: true, r: 0.03 })
            k.sphere('gold', 0.1, { x: sx * (W / 2 + 0.07), y: 3.15, z: -0.3 })
          }
          k.box('frame', W + 0.5, 0.26, 0.22, { y: 2.82, z: -0.3, base: true, r: 0.06 })
          k.box('frameL', W + 0.36, 0.05, 0.24, { y: 2.85, z: -0.3, base: true, r: 0.02 })
          // valance bergerigi
          const nv = 11
          for (let i = 0; i < nv; i++) k.add('curtain', new THREE.CylinderGeometry(0.16, 0.16, 0.08, 12, 1, false, 0, Math.PI), { x: -W / 2 + 0.16 + (i * (W - 0.32)) / (nv - 1), y: 2.77, z: -0.24, rx: Math.PI / 2 })
          // bohlam di bingkai
          for (let i = 0; i < 11; i++) k.sphere('lamp', 0.05, { x: -W / 2 - 0.1 + (i * (W + 0.2)) / 10, y: 3.02, z: -0.17, seg: 8 })
          for (const sx of [-1, 1]) for (const y of [0.8, 1.3, 1.8, 2.3]) k.sphere('lamp', 0.045, { x: sx * (W / 2 + 0.07), y, z: -0.18, seg: 8 })
          // lampu sorot di lantai depan
          for (const sx of [-1, 1])
            k.group({ x: sx * 1.55, y: 0.42, z: 0.85, rx: 0.5, ry: sx * 0.4 }, () => {
              k.cyl('metal', 0.1, 0.07, 0.24, { rx: Math.PI / 2, seg: 12 })
              k.cyl('lamp', 0.085, 0.085, 0.012, { z: -0.12, rx: Math.PI / 2, seg: 12 })
              k.box('metal', 0.04, 0.12, 0.04, { y: -0.08 })
            })
          // mikrofon berdiri
          k.cyl('metal', 0.02, 0.02, 1.0, { x: 0.4, y: 0.92, z: 0.25, seg: 6 })
          k.sphere('metal', 0.065, { x: 0.4, y: 1.45, z: 0.28, sy: 1.25 })
          k.cyl('metal', 0.16, 0.16, 0.03, { x: 0.4, y: 0.44, z: 0.25, seg: 14 })
          // kursi bar berjok
          k.cyl('seat', 0.2, 0.2, 0.09, { x: -0.5, y: 1.06, seg: 14 })
          for (let i = 0; i < 3; i++) k.cyl('metal', 0.015, 0.015, 0.62, { x: -0.5 + Math.cos((i * Math.PI * 2) / 3) * 0.12, y: 0.72, z: Math.sin((i * Math.PI * 2) / 3) * 0.12, seg: 5 })
          k.add('metal', new THREE.TorusGeometry(0.12, 0.012, 4, 14), { x: -0.5, y: 0.7, rx: Math.PI / 2 })
          // papan nama digantung
          signHangers(k, 0, 3.3, -0.3, 2.0)
        }}
      />
<Swing pivot={[0, 3.3, -0.17]}>
      <mesh position={[0, 0.02, 0]}>
        <planeGeometry args={[1.9, 0.63]} />
        <meshBasicMaterial map={sign} transparent toneMapped={false} />
      </mesh>
</Swing>
      {/* poster tiket */}
      <mesh position={[0, 1.5, -0.74]}>
        <planeGeometry args={[2.2, 0.95]} />
        <meshBasicMaterial map={ticket} toneMapped={false} />
      </mesh>
    </group>
  )
}

// Candi mini: bukit, pelataran batu, menara bertingkat dengan menara kecil di tiap sudut, tangga depan.
// finial candi (ratna): bentuk genta dari lathe
function ratna(s: number) {
  const pts = [
    [0.0, 0],
    [0.55, 0],
    [0.6, 0.12],
    [0.5, 0.2],
    [0.62, 0.42],
    [0.48, 0.72],
    [0.22, 0.95],
    [0.14, 1.15],
    [0.2, 1.22],
    [0.0, 1.42],
  ].map(([x, y]) => new THREE.Vector2(x * s, y * s))
  return new THREE.LatheGeometry(pts, 12)
}

function Temple() {
  const hill = toon('#86c766')
  const tiers = [
    [1.9, 0.35],
    [1.5, 0.35],
    [1.15, 0.4],
    [0.85, 0.4],
    [0.55, 0.35],
  ]
  let y = 0.9
  const levels = tiers.map(([w, h]) => {
    const l = { w, h, y }
    y += h
    return l
  })
  const top = y
  // Candi mini ala Prambanan: undakan batu berbingkai, relung bertepi gelap, ratna di setiap sudut,
  // genta di puncak, lumut di tepi, tangga berpipi; teropong kuningan di kaki bukit.
  return (
    <group>
      <mesh material={hill} position={[-8.6, -0.35, -8.6]} scale={[2.9, 1.25, 2.9]} receiveShadow>
        <sphereGeometry args={[1, 24, 16]} />
      </mesh>
      <group position={[-8.6, 0, -8.6]}>
        <KitMesh
          colors={{ stone: '#b9afa2' }}
          extra={{ stoneL: toonClean('#d4cabd', { map: stoneTexKit() }), stoneD: toonClean('#8d8478'), niche: toonClean('#5d564d'), moss: toonClean('#7fae5c'), brass: toonClean('#d9a441'), metal: toonClean('#4a4f63') }}
          build={(k) => {
            k.box('stoneD', 2.6, 0.32, 2.6, { y: 0.62, base: true, r: 0.06, tile: 0.8 })
            // tangga depan berpipi
            for (let i = 0; i < 4; i++) k.box('stoneL', 0.74, 0.1, 0.28, { y: 0.55 + i * 0.1, z: 1.55 - i * 0.13, base: true, r: 0.02, tile: 0.6 })
            for (const sx of [-1, 1]) k.box('stoneD', 0.12, 0.42, 0.62, { x: sx * 0.43, y: 0.55, z: 1.4, base: true, r: 0.03, rx: 0 })
            levels.forEach(({ w, h, y: ly }, i) => {
              k.box(i % 2 ? 'stoneL' : 'stone', w, h, w, { y: ly, base: true, r: 0.05, tile: 0.8 })
              k.box('stoneD', w + 0.1, 0.06, w + 0.1, { y: ly + h - 0.04, base: true, r: 0.02 })
              // lumut di tepi bawah tiap undakan
              for (let m = 0; m < 3; m++) k.sphere('moss', 0.06 + m * 0.02, { x: -w / 2 + 0.15 + m * 0.4, y: ly + 0.02, z: w / 2 + 0.01, sy: 0.4, seg: 6 })
              if (i < 4)
                for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.add('stoneL', ratna(0.12 + (4 - i) * 0.015), { x: (sx * w) / 2 - sx * 0.08, y: ly + h, z: (sz * w) / 2 - sz * 0.08 })
              if (i < 3) {
                // relung di empat sisi
                for (let f = 0; f < 4; f++) {
                  const ang = (f * Math.PI) / 2
                  k.group({ ry: ang }, () => {
                    k.shape('niche', archShapeKit(w * 0.26, h * 0.7), 0.03, { y: ly + h * 0.12, z: w / 2 + 0.005 })
                    k.box('stoneD', w * 0.36, 0.05, 0.05, { y: ly + h * 0.86, z: w / 2 + 0.02 })
                  })
                }
              }
            })
            k.add('stone', ratna(0.36), { y: top })
            // candi perwara kecil di tiga sisi
            for (const [x, z] of [[-1.3, -0.4], [1.3, -0.4], [-0.4, 1.3]]) {
              k.box('stoneD', 0.56, 0.12, 0.56, { x, y: 0.55, z, base: true, r: 0.03 })
              k.box('stoneL', 0.46, 0.48, 0.46, { x, y: 0.67, z, base: true, r: 0.04, tile: 0.6 })
              k.shape('niche', archShapeKit(0.16, 0.26), 0.03, { x, y: 0.75, z: z + 0.235 })
              k.box('stone', 0.38, 0.1, 0.38, { x, y: 1.15, z, base: true, r: 0.03 })
              k.add('stone', ratna(0.22), { x, y: 1.25, z })
            }
          }}
        />
      </group>
      {/* teropong kuningan bertripod */}
      <group position={[-6.2, 0, -5.9]} rotation={[0, -0.8, 0]}>
        <KitMesh
          extra={{ brass: toonClean('#d9a441'), metal: toonClean('#4a4f63'), tube: toonClean('#f4f1ea') }}
          build={(k) => {
            for (let i = 0; i < 3; i++) {
              const a = (i / 3) * Math.PI * 2
              k.cyl('metal', 0.02, 0.025, 0.88, { x: Math.cos(a) * 0.18, y: 0.42, z: Math.sin(a) * 0.18, rx: Math.sin(a) * 0.35, rz: -Math.cos(a) * 0.35, seg: 6 })
            }
            k.sphere('brass', 0.06, { y: 0.84 })
            k.group({ y: 0.92, rx: 0.9 }, () => {
              k.cyl('tube', 0.07, 0.1, 0.8, { seg: 14 })
              for (const yy of [-0.3, 0.05, 0.36]) k.add('brass', new THREE.TorusGeometry(0.095 - yy * 0.04, 0.014, 5, 16), { y: yy, rx: Math.PI / 2 })
              k.cyl('brass', 0.045, 0.05, 0.12, { y: -0.44, seg: 10 })
            })
          }}
        />
      </group>
    </group>
  )
}

const archShapeKit = (w: number, h: number) => archShape(w, h)
const stoneTexKit = () => stoneTex()

function Bakery() {
  const sign = useMemo(() => carvedSign('TOKO KUE', '#d0587e', '#fff6e4', '#ffd166'), [])
  const menu = useMemo(() => carvedSign('KUE ♥', '#3d4a42', '#ffffff', '#c9a46a'), [])
  const extra = useMemo(() => ({ awning: toonClean('#ffffff', { map: awningTex('#f59ab5', '#fffaf2'), side: THREE.DoubleSide }) }), [])
  // Toko Kue Pak Roti: pondok merah muda + lapak bertenda garis, kue bertingkat di atas piring berkaki
  return (
    <group position={[8.55, 0, -1.2]}>
      <KitMesh
        colors={{ tile: '#f08aa8', tileDark: '#c95a7d', plaster: '#fff4e6', shutter: '#f6b3c4', shutterD: '#e58aa3', wood: '#c98b5c', woodDark: '#8f5a3a' }}
        extra={extra}
        build={(k) => {
          k.group({ z: -2.15 }, () => {
            cottageWalls(k, 3.2, 2.0, 2.4, { beamY: 1.95 })
            gableRoof(k, 3.2, 2.0, 1.05, 2.4, { over: 0.3 })
            chimney(k, -0.95, 2.6, -0.35, 1.05)
            cottageWindow(k, { x: 1.6, y: 1.45, z: 0, ry: Math.PI / 2 }, 0.7, 0.7)
            cottageWindow(k, { x: -1.6, y: 1.45, z: 0, ry: -Math.PI / 2 }, 0.7, 0.7)
          })
          // lapak: lemari kayu, meja krem, panel depan bergambar hati
          k.box('wood', 3.0, 0.95, 0.85, { y: 0, z: 0.3, base: true, r: 0.05, tile: 0.7 })
          k.box('trim', 3.16, 0.09, 1.02, { y: 0.95, z: 0.3, base: true, r: 0.03 })
          k.box('shutter', 2.7, 0.62, 0.04, { y: 0.17, z: 0.74, base: true, r: 0.03 })
          for (const x of [-0.9, 0, 0.9]) k.shape('flowerA', heartShapeKit(0.22), 0.04, { x, y: 0.5, z: 0.77 })
          for (const x of [-1.45, 1.45]) {
            k.cyl('trim', 0.06, 0.07, 2.55, { x, y: 1.27, z: 0.78, seg: 10 })
            k.sphere('gold', 0.07, { x, y: 2.58, z: 0.78 })
          }
          // dinding belakang lapak + rak roti
          k.box('wood', 3.0, 2.35, 0.14, { y: 0, z: -0.95, base: true, r: 0.04, tile: 0.7 })
          for (const y of [1.45, 1.95]) k.box('woodDark', 2.7, 0.06, 0.32, { y, z: -0.78, r: 0.02 })
          for (let i = 0; i < 7; i++) k.add('bread', new THREE.CapsuleGeometry(0.07, 0.18, 4, 8), { x: -1.15 + i * 0.38, y: 1.55, z: -0.76, rz: Math.PI / 2, ry: (i % 3) * 0.3 })
          for (let i = 0; i < 6; i++) k.sphere('bread', 0.09, { x: -1.0 + i * 0.4, y: 2.04, z: -0.78, sy: 0.7 })
          awning(k, 3.4, 1.25, 2.62, -0.4)
          // kue bertingkat di atas piring berkaki
          const cakes: [number, string, string][] = [
            [-0.92, 'cakeA', 'icing'],
            [0, 'cakeB', 'icingP'],
            [0.92, 'cakeC', 'icing'],
          ]
          for (const [x, base, top] of cakes) {
            k.cyl('trim', 0.05, 0.08, 0.12, { x, y: 1.1, z: 0.35, seg: 12 })
            k.cyl('trim', 0.28, 0.28, 0.03, { x, y: 1.17, z: 0.35, seg: 20 })
            k.cyl(base, 0.22, 0.22, 0.16, { x, y: 1.27, z: 0.35, seg: 20 })
            k.cyl(top, 0.225, 0.225, 0.04, { x, y: 1.36, z: 0.35, seg: 20 })
            k.add(top, new THREE.TorusGeometry(0.215, 0.025, 6, 20), { x, y: 1.34, z: 0.35, rx: Math.PI / 2 })
            k.cyl(base, 0.13, 0.13, 0.12, { x, y: 1.44, z: 0.35, seg: 16 })
            k.cyl(top, 0.135, 0.135, 0.035, { x, y: 1.51, z: 0.35, seg: 16 })
            k.sphere('cherry', 0.045, { x, y: 1.56, z: 0.35 })
            for (let i = 0; i < 6; i++) {
              const a = (i / 6) * Math.PI * 2
              k.sphere('icing', 0.03, { x: x + Math.cos(a) * 0.19, y: 1.39, z: 0.35 + Math.sin(a) * 0.19 })
            }
          }
          // papan menu berdiri (A-frame)
          k.group({ x: 1.95, z: 0.95, ry: -0.35 }, () => {
            for (const sd of [-1, 1]) k.box('woodDark', 0.62, 0.86, 0.04, { y: 0.45, z: sd * 0.12, rx: sd * 0.22, r: 0.02 })
          })
          signHangers(k, 0, 2.98, -0.86, 1.6)
        }}
      />
<Swing pivot={[0, 2.98, -0.84]}>
      <mesh position={[0, -0.2, 0]}>
        <planeGeometry args={[1.7, 0.56]} />
        <meshBasicMaterial map={sign} transparent toneMapped={false} />
      </mesh>
</Swing>
      <mesh position={[1.95 + Math.sin(-0.35) * 0.2, 0.52, 0.95 + Math.cos(-0.35) * 0.2]} rotation={[-0.22, -0.35, 0]}>
        <planeGeometry args={[0.52, 0.18]} />
        <meshBasicMaterial map={menu} transparent toneMapped={false} />
      </mesh>
      <Smoke position={[-0.95, 4.0, -2.5]} />
    </group>
  )
}

const heartShapeKit = (s: number) => heartShape(s)

function Scooter() {
  const map = useMemo(() => canvasTexture(mapCanvas()), [])
  const body = toon('#7ecbc2')
  const dark = toon('#2f3238')
  const seat = toon('#5a3b2c')
  const chrome = toon('#d9dde2')
  const lamp = toon('#fff6c9', { emissive: '#ffe08a' })
  const post = toon('#9a6b45')
  return (
    <group>
      <group position={[8.2, 0, 7.4]} rotation={[0, -0.3, 0]}>
        {[-0.55, 0.55].map((x) => (
          <mesh key={x} material={dark} position={[x, 0.22, 0]} rotation={[0, 0, 0]}>
            <torusGeometry args={[0.17, 0.07, 8, 18]} />
          </mesh>
        ))}
        <mesh material={body} position={[0.05, 0.42, 0]} castShadow>
          <boxGeometry args={[0.95, 0.22, 0.34]} />
        </mesh>
        <mesh material={body} position={[-0.4, 0.55, 0]} castShadow>
          <boxGeometry args={[0.45, 0.3, 0.38]} />
        </mesh>
        <mesh material={seat} position={[-0.32, 0.75, 0]}>
          <boxGeometry args={[0.55, 0.1, 0.32]} />
        </mesh>
        <mesh material={body} position={[0.52, 0.72, 0]} rotation={[0, 0, -0.35]} castShadow>
          <boxGeometry args={[0.14, 0.75, 0.3]} />
        </mesh>
        <mesh material={chrome} position={[0.62, 1.08, 0]}>
          <boxGeometry args={[0.06, 0.06, 0.7]} />
        </mesh>
        <mesh material={lamp} position={[0.7, 0.95, 0]}>
          <sphereGeometry args={[0.08, 10, 8]} />
        </mesh>
        {/* helm di jok */}
        <mesh material={toon('#ff9db5')} position={[-0.3, 0.92, 0]}>
          <sphereGeometry args={[0.16, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      </group>
      {/* papan peta */}
      <group position={[9.9, 0, 6]} rotation={[0, -0.6, 0]}>
        <mesh material={post} position={[0, 0.6, 0]}>
          <boxGeometry args={[0.08, 1.2, 0.08]} />
        </mesh>
        <mesh material={post} position={[0, 1.35, 0]}>
          <boxGeometry args={[0.9, 0.9, 0.06]} />
        </mesh>
        <mesh position={[0, 1.35, 0.035]}>
          <planeGeometry args={[0.8, 0.8]} />
          <meshBasicMaterial map={map} toneMapped={false} />
        </mesh>
      </group>
    </group>
  )
}

// Mesin arcade: siluet kabinet klasik (diekstrusi), layar miring, panel tuas + tombol, marquee menyala.
function Arcade() {
  const screen = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 256
    c.height = 200
    const x = c.getContext('2d')!
    x.fillStyle = '#1b1035'
    x.fillRect(0, 0, 256, 200)
    for (let i = 0; i < 30; i++) {
      x.fillStyle = i % 3 ? 'rgba(255,255,255,.5)' : 'rgba(255,209,102,.7)'
      x.fillRect((i * 53) % 256, (i * 37) % 200, 2, 2)
    }
    x.fillStyle = '#ff6f91'
    x.font = '700 34px "Baloo 2", system-ui, sans-serif'
    x.textAlign = 'center'
    x.fillText('♥ TANGKAP', 128, 80)
    x.fillText('HATI ♥', 128, 122)
    x.fillStyle = '#ffd166'
    x.font = '700 20px "Baloo 2", system-ui, sans-serif'
    x.fillText('INSERT COIN', 128, 170)
    return canvasTexture(c)
  }, [])
  const marquee = useMemo(() => canvasTexture(signCanvas('ARCADE', '#ffd166', '#6c2bd9')), [])
  const body = useMemo(() => {
    // profil samping kabinet (z ke depan, y ke atas), diekstrusi selebar mesin
    const sh = new THREE.Shape()
    const pts: [number, number][] = [
      [-0.38, 0], [-0.38, 2.12], [0.22, 2.12], [0.26, 1.82], [0.12, 1.74], [0.26, 1.12], [0.5, 1.0], [0.46, 0.86], [0.3, 0.84], [0.3, 0],
    ]
    sh.moveTo(pts[0][0], pts[0][1])
    pts.slice(1).forEach(([z, y]) => sh.lineTo(z, y))
    sh.closePath()
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.86, bevelEnabled: false })
    g.translate(0, 0, -0.43)
    g.rotateY(-Math.PI / 2)
    return g
  }, [])
  const shell = toon('#6c5ce7')
  const trim = toon('#2b2350')
  const pink = toon('#ff8fb1')
  const yellow = toon('#ffd166')
  const red = toon('#ff5c7a')
  const blue = toon('#5ad1ff')
  const light = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (light.current) light.current.visible = Math.sin(clock.elapsedTime * 4) > 0
  })
  return (
    <group position={[4.9, 0, -5.8]}>
      <mesh geometry={body} material={shell} castShadow receiveShadow />
      {/* garis hiasan di kedua sisi */}
      {[-1, 1].map((sx) => (
        <group key={sx} position={[sx * 0.435, 0, 0]}>
          {[
            [pink, 0.55],
            [yellow, 0.68],
            [blue, 0.81],
          ].map(([m, y], i) => (
            <mesh key={i} material={m as THREE.Material} position={[0, y as number, -0.04]} rotation={[0.35, 0, 0]}>
              <boxGeometry args={[0.01, 0.07, 0.62]} />
            </mesh>
          ))}
        </group>
      ))}
      <mesh position={[0, 1.97, 0.245]} rotation={[-0.13, 0, 0]}>
        <planeGeometry args={[0.8, 0.26]} />
        <meshBasicMaterial map={marquee} toneMapped={false} />
      </mesh>
      {/* layar miring dengan bingkai */}
      <group position={[0, 1.43, 0.2]} rotation={[-0.23, 0, 0]}>
        <mesh material={trim} position={[0, 0, -0.005]}>
          <boxGeometry args={[0.76, 0.62, 0.02]} />
        </mesh>
        <mesh position={[0, 0, 0.01]}>
          <planeGeometry args={[0.66, 0.52]} />
          <meshBasicMaterial map={screen} toneMapped={false} />
        </mesh>
      </group>
      {/* panel kontrol */}
      <group position={[0, 1.0, 0.37]} rotation={[-0.45, 0, 0]}>
        <mesh material={trim} position={[0, 0.011, 0]}>
          <boxGeometry args={[0.8, 0.01, 0.25]} />
        </mesh>
        <group position={[-0.2, 0.02, 0]}>
          <mesh material={toon('#3a3a44')} position={[0, 0.06, 0]}>
            <cylinderGeometry args={[0.012, 0.012, 0.12, 6]} />
          </mesh>
          <mesh material={red} position={[0, 0.13, 0]}>
            <sphereGeometry args={[0.04, 10, 8]} />
          </mesh>
        </group>
        {[
          [0.05, red],
          [0.17, yellow],
          [0.29, blue],
        ].map(([x, m], i) => (
          <mesh key={i} material={m as THREE.Material} position={[x as number, 0.025, i === 1 ? -0.03 : 0.02]}>
            <cylinderGeometry args={[0.035, 0.035, 0.03, 12]} />
          </mesh>
        ))}
      </group>
      {/* pintu koin */}
      <mesh material={trim} position={[0, 0.45, 0.305]}>
        <boxGeometry args={[0.36, 0.34, 0.01]} />
      </mesh>
      {[-0.07, 0.07].map((x) => (
        <mesh key={x} material={toon('#ff9f6b', { emissive: '#ff6b3d' })} position={[x, 0.5, 0.312]}>
          <boxGeometry args={[0.05, 0.08, 0.01]} />
        </mesh>
      ))}
      <mesh ref={light} userData={LIVE} material={toon('#ff8fb1', { emissive: '#ff4f8b' })} position={[0, 2.2, -0.08]}>
        <sphereGeometry args={[0.07, 10, 8]} />
      </mesh>
    </group>
  )
}

// Photobooth: kotak beratap lengkung, papan nama berlampu, tirai berlipit, contoh strip foto di samping.
function Photobooth() {
  const strip = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 64
    c.height = 200
    const x = c.getContext('2d')!
    x.fillStyle = '#fffaf2'
    x.fillRect(0, 0, 64, 200)
    const cols = ['#ffd3e1', '#bfe6ff', '#fff1c9', '#d9f2d0']
    cols.forEach((col, i) => {
      x.fillStyle = col
      x.fillRect(8, 8 + i * 46, 48, 40)
      x.fillStyle = '#e0526f'
      x.font = '20px sans-serif'
      x.textAlign = 'center'
      x.fillText(i % 2 ? '♥' : '☺', 32, 36 + i * 46)
    })
    return canvasTexture(c)
  }, [])
  const sign2 = useMemo(() => carvedSign('PHOTO', '#2b2350', '#ffd166', '#ff8fab'), [])
  // Photobooth antik: badan krem berpanel kayu, atap lengkung merah muda, papan marquee berlampu,
  // tirai beludru berlipit, kamera & slot koin di samping, bingkai strip foto.
  return (
    <group position={[-4.8, 0, 6.9]}>
      <KitMesh
        colors={{ plaster: '#ffe7ec', wood: '#c9876a', woodDark: '#8f4f5e', trim: '#f59ab5', stone: '#e3d8cc' }}
        extra={{ curtain: toonClean('#e0526f'), curtainD: toonClean('#b93a57'), roof: toonClean('#f48fae'), navy: toonClean('#2b2350'), cam: toonClean('#3a3a44') }}
        build={(k) => {
          k.box('stone', 1.78, 0.14, 1.28, { y: 0, z: -0.15, base: true, r: 0.05, tile: 0.8 })
          k.box('plaster', 1.6, 2.05, 1.1, { y: 0.12, z: -0.15, base: true, r: 0.06, tile: 1.2 })
          k.box('wood', 1.64, 0.75, 1.14, { y: 0.12, z: -0.15, base: true, r: 0.05, tile: 0.6 })
          k.box('trim', 1.68, 0.06, 1.18, { y: 0.87, z: -0.15, r: 0.02 })
          // atap lengkung halus + lis
          k.add('roof', new THREE.CylinderGeometry(0.62, 0.62, 1.74, 28, 1, false, 0, Math.PI), { y: 2.17, z: -0.15, rz: Math.PI / 2 })
          k.box('trim', 1.8, 0.08, 1.3, { y: 2.16, z: -0.15, r: 0.03 })
          k.sphere('gold', 0.09, { y: 2.86, z: -0.15 })
          // bingkai pintu lengkung + tirai
          k.box('trim', 0.1, 2.0, 0.1, { x: -0.76, y: 0.12, z: 0.42, base: true, r: 0.03 })
          k.box('trim', 0.1, 2.0, 0.1, { x: 0.76, y: 0.12, z: 0.42, base: true, r: 0.03 })
          for (let i = 0; i < 7; i++) k.cyl(i % 2 ? 'curtain' : 'curtainD', 0.075, 0.09, 1.55, { x: -0.06 + i * 0.12, y: 0.95, z: 0.44, seg: 10 })
          k.cyl('gold', 0.02, 0.02, 1.0, { x: 0.3, y: 1.74, z: 0.46, rz: Math.PI / 2, seg: 6 })
          // marquee: papan biru tua dengan bohlam keliling
          k.box('navy', 1.36, 0.42, 0.08, { y: 1.98, z: 0.43, r: 0.04 })
          for (let i = 0; i < 9; i++) {
            k.sphere('lamp', 0.032, { x: -0.62 + (i * 1.24) / 8, y: 2.2, z: 0.48, seg: 8 })
            k.sphere('lamp', 0.032, { x: -0.62 + (i * 1.24) / 8, y: 1.76, z: 0.48, seg: 8 })
          }
          // kamera kecil + slot koin di kiri pintu
          k.box('cam', 0.3, 0.22, 0.1, { x: -0.5, y: 1.4, z: 0.45, r: 0.03 })
          k.cyl('glass', 0.06, 0.06, 0.04, { x: -0.5, y: 1.4, z: 0.51, rx: Math.PI / 2, seg: 14 })
          k.box('gold', 0.14, 0.2, 0.04, { x: -0.5, y: 1.08, z: 0.45, r: 0.02 })
          // bingkai strip foto di sisi kanan
          k.box('woodDark', 0.06, 0.98, 0.4, { x: 0.82, y: 1.25, z: -0.1, r: 0.02 })
          // keset
          k.box('flowerA', 1.1, 0.03, 0.42, { y: 0.14, z: 0.68, r: 0.01 })
          planter(k, 1.15, 0.55, 0.9)
        }}
      />
      <mesh position={[0, 1.98, 0.475]}>
        <planeGeometry args={[1.12, 0.34]} />
        <meshBasicMaterial map={sign2} transparent toneMapped={false} />
      </mesh>
      <mesh position={[0.856, 1.25, -0.1]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[0.3, 0.88]} />
        <meshBasicMaterial map={strip} toneMapped={false} />
      </mesh>
    </group>
  )
}

// Kolam: air beriak di dalam cincin batu, teratai berbunga, alang-alang, dan dua bebek berenang.
function Pond() {
  const rock = toon('#cfc8bb')
  const rockD = toon('#b5ad9f')
  const pad = toon('#5dae5a')
  const reed = toon('#6a9f4a')
  const cattail = toon('#8a5a3b')
  const lotus = toon('#ffb3c8')
  const waterMat = useMemo(() => {
    const t = new THREE.CanvasTexture(waterCanvas())
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(2.2, 2.2)
    return new THREE.MeshBasicMaterial({ map: t, color: '#d8f6ff' })
  }, [])
  const ducks = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    waterMat.map!.offset.set((t * 0.02) % 1, Math.sin(t * 0.4) * 0.03)
    ducks.current?.children.forEach((d, i) => {
      const a = t * 0.25 + i * 2.6
      const r = 1.05 + i * 0.25
      d.position.set(Math.cos(a) * r, 0.03 + Math.sin(t * 2 + i) * 0.01, Math.sin(a) * r)
      d.rotation.y = -a
    })
  })
  return (
    <group position={[-9.5, 0, 9]}>
      <mesh material={toon('#8a6a4a')} position={[0, 0.005, 0]}>
        <cylinderGeometry args={[2.05, 2.05, 0.01, 36]} />
      </mesh>
      <mesh material={waterMat} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.95, 36]} />
      </mesh>
      <Instances material={rock}>
        <dodecahedronGeometry args={[0.22, 0]} />
        {Array.from({ length: 22 }, (_, i) => {
          const a = (i / 22) * Math.PI * 2
          return <Instance key={i} position={[Math.cos(a) * 2.02, 0.07, Math.sin(a) * 2.02]} rotation={[i, i * 2, 0]} scale={[0.9 + (i % 3) * 0.2, 0.6 + (i % 2) * 0.2, 0.9]} />
        })}
      </Instances>
      <Instances material={rockD}>
        <dodecahedronGeometry args={[0.16, 0]} />
        {Array.from({ length: 11 }, (_, i) => {
          const a = ((i + 0.5) / 11) * Math.PI * 2
          return <Instance key={i} position={[Math.cos(a) * 2.15, 0.12, Math.sin(a) * 2.15]} rotation={[i, i, 0]} />
        })}
      </Instances>
      {[
        [0.6, 0.3, true],
        [-0.5, -0.6, false],
        [-0.2, 0.9, false],
        [0.9, -0.8, true],
        [-1.1, 0.2, false],
      ].map(([x, z, flower], i) => (
        <group key={i} position={[x as number, 0.04, z as number]}>
          <mesh material={pad} rotation={[-Math.PI / 2, 0, i]}>
            <circleGeometry args={[0.24, 14, 0.3, Math.PI * 1.8]} />
          </mesh>
          {flower && (
            <group position={[0.03, 0.04, 0]}>
              {Array.from({ length: 6 }, (_, k) => (
                <mesh key={k} material={lotus} position={[Math.cos((k / 6) * Math.PI * 2) * 0.05, 0.03, Math.sin((k / 6) * Math.PI * 2) * 0.05]} rotation={[Math.sin((k / 6) * Math.PI * 2) * 0.6, 0, -Math.cos((k / 6) * Math.PI * 2) * 0.6]}>
                  <sphereGeometry args={[0.05, 6, 5]} />
                </mesh>
              ))}
              <mesh material={toon('#ffe08a')} position={[0, 0.05, 0]}>
                <sphereGeometry args={[0.03, 6, 5]} />
              </mesh>
            </group>
          )}
        </group>
      ))}
      {/* alang-alang di tepi */}
      {[
        [1.7, -1.1],
        [1.95, -0.6],
        [1.5, -1.45],
        [-1.6, 1.25],
        [-1.9, 0.8],
      ].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          {[-0.06, 0.05, 0].map((dx, k) => (
            <group key={k} position={[dx, 0, k * 0.05]} rotation={[0, 0, dx * 2]}>
              <mesh material={reed} position={[0, 0.35, 0]}>
                <cylinderGeometry args={[0.012, 0.016, 0.7, 4]} />
              </mesh>
              {k < 2 && (
                <mesh material={cattail} position={[0, 0.66 + k * 0.05, 0]}>
                  <capsuleGeometry args={[0.03, 0.1, 3, 6]} />
                </mesh>
              )}
            </group>
          ))}
        </group>
      ))}
      <group ref={ducks} userData={LIVE}>
        {[0, 1].map((i) => (
          <Duck key={i} small={i === 1} />
        ))}
      </group>
    </group>
  )
}

function Duck({ small }: { small?: boolean }) {
  const white = toon(small ? '#ffe9a8' : '#fffdf7')
  const beak = toon('#f4a62a')
  const ink = toon('#2b1d1a')
  return (
    <group scale={small ? 0.65 : 1}>
      <StaticBatch>
      <group rotation={[0, Math.PI / 2, 0]}>
        <mesh material={white} position={[0, 0.06, 0]} scale={[1, 0.65, 0.75]}>
          <sphereGeometry args={[0.15, 12, 10]} />
        </mesh>
        <mesh material={white} position={[0.02, 0.1, -0.12]} rotation={[-0.6, 0, 0]}>
          <coneGeometry args={[0.05, 0.1, 6]} />
        </mesh>
        <mesh material={white} position={[0, 0.2, 0.1]}>
          <sphereGeometry args={[0.075, 10, 8]} />
        </mesh>
        <mesh material={beak} position={[0, 0.19, 0.18]} scale={[1, 0.45, 1]}>
          <sphereGeometry args={[0.04, 8, 6]} />
        </mesh>
        {[-1, 1].map((sx) => (
          <mesh key={sx} material={ink} position={[0.045 * sx, 0.22, 0.15]}>
            <sphereGeometry args={[0.012, 6, 4]} />
          </mesh>
        ))}
      </group>
      </StaticBatch>
    </group>
  )
}

// Gerbang desa: tiang batu-kayu, lengkung bersulur bunga, papan nama, pagar kayu, kotak surat.
function Gate() {
  const sign = useMemo(() => carvedSign('DESA KITA', '#a0683f', '#fff3dc', '#f2c14e'), [])
  // Gerbang desa: tiang kayu di atas umpak batu, lengkung bersulur penuh bunga, lentera,
  // papan nama berukir, pagar kayu berujung bulat, kotak surat merah berbendera.
  return (
    <group>
      <KitMesh
        colors={{ wood: '#b77b4f', woodDark: '#8a5a3b', stone: '#ddd5c9' }}
        extra={{ fence: toonClean('#e6b886'), fenceD: toonClean('#c99363'), mail: toonClean('#ee3b40', { glow: 0.14 }), mailD: toonClean('#cf2a31', { glow: 0.1 }), mailL: toonClean('#ff8f86'), mailFlag: toonClean('#f7c04a'), mailPost: toonClean('#a66a40'), metal: toonClean('#3a3a44') }}
        build={(k) => {
          k.group({ z: 12.3 }, () => {
            for (const x of [-1.2, 1.2]) {
              k.box('stone', 0.46, 0.42, 0.46, { x, y: 0, base: true, r: 0.07, tile: 0.6 })
              k.box('wood', 0.24, 2.05, 0.24, { x, y: 0.4, base: true, r: 0.05, tile: 0.7 })
              k.box('woodDark', 0.34, 0.1, 0.34, { x, y: 2.42, base: true, r: 0.03 })
              k.sphere('woodDark', 0.1, { x, y: 2.6 })
              lantern(k, x + Math.sign(x) * 0.24, 1.75, 0.0)
            }
            // lengkung kayu + balok + sulur bunga lebat
            k.add('wood', new THREE.TorusGeometry(1.2, 0.09, 8, 28, Math.PI), { y: 2.35 })
            k.box('wood', 2.66, 0.18, 0.2, { y: 2.16, base: true, r: 0.05, tile: 0.7 })
            let seed = 5
            const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
            for (let i = 0; i <= 26; i++) {
              const a = (i / 26) * Math.PI
              const cx = Math.cos(a) * 1.2
              const cy = 2.35 + Math.sin(a) * 1.2
              k.sphere(i % 3 ? 'leaf' : 'leafD', 0.1 + r() * 0.05, { x: cx + (r() - 0.5) * 0.1, y: cy + (r() - 0.5) * 0.1, z: 0.06 + (r() - 0.5) * 0.12, seg: 7 })
              if (i % 2 === 0) k.sphere((['flowerA', 'flowerB', 'flowerC'] as const)[i % 3], 0.06, { x: cx, y: cy + 0.05, z: 0.15, seg: 7 })
            }
            // sulur turun di tiang
            for (const x of [-1.2, 1.2]) for (let y = 0.6; y < 2.3; y += 0.18) k.sphere(y % 0.36 < 0.18 ? 'leaf' : 'leafD', 0.07, { x: x + Math.sin(y * 6) * 0.1, y, z: 0.13, sz: 0.5, seg: 6 })
            // papan nama berdiri di atas balok, di dalam lengkung: bukaan gerbang kosong, jembatan & pantai terlihat
            signHangers(k, 0, 2.32, 0.1, 1.35)
          })
          // pagar kayu: tiang berujung bulat + dua palang
          for (const sx of [-1, 1])
            k.group({ x: sx * 3.55, z: 12.3 }, () => {
              for (let i = 0; i < 9; i++) {
                const x = -2 + i * 0.5
                k.box('fence', 0.13, 0.66, 0.06, { x, y: 0, base: true, r: 0.02, tile: 0.5 })
                k.cyl('fence', 0.065, 0.065, 0.06, { x, y: 0.66, rx: Math.PI / 2, seg: 10 })
              }
              for (const y of [0.25, 0.5]) k.box('fenceD', 4.25, 0.08, 0.05, { y, z: -0.05, r: 0.02, tile: 0.5 })
            })
          // kotak surat
          k.group({ x: 1.4, z: 11.2, ry: 0.32 }, () => {
            k.box('mailPost', 0.12, 0.86, 0.12, { y: 0, base: true, r: 0.025, tile: 0.5 })
            k.box('mailPost', 0.2, 0.05, 0.46, { y: 0.82, base: true, r: 0.018, tile: 0.5 })
            for (const sz of [-1, 1]) k.box('mailPost', 0.06, 0.26, 0.06, { y: 0.72, z: sz * 0.12, rx: sz * 0.75, r: 0.015 })
            k.group({ y: 0.87, rx: 0.0 }, () => {
              // sisi -z = muka (pemain datang dari dalam desa)
              k.shape('mail', archShape(0.36, 0.34), 0.5, { bevel: 0.012 })
              // bibir muka & belakang: gelang lengkung sedikit lebih besar
              k.shape('mailD', archShape(0.4, 0.36), 0.035, { y: -0.01, z: -0.245, bevel: 0.006 })
              k.shape('mailD', archShape(0.4, 0.36), 0.03, { y: -0.01, z: 0.25, bevel: 0.006 })
              // pintu muka + pegangan
              k.shape('mail', archShape(0.32, 0.31), 0.03, { y: 0.01, z: -0.262, bevel: 0.005 })
              k.box('mailL', 0.2, 0.022, 0.012, { y: 0.2, z: -0.285, r: 0.005 })
              k.box('mailFlag', 0.07, 0.03, 0.03, { y: 0.1, z: -0.292, r: 0.01 })
              // tutup belakang terbuka tegak (ciri kotak surat di konsep)
              k.shape('mail', archShape(0.36, 0.3), 0.03, { y: 0.28, z: 0.27, rx: 0.12, bevel: 0.008 })
              k.shape('mailD', archShape(0.28, 0.24), 0.02, { y: 0.3, z: 0.245, rx: 0.12 })
              // garis kilau cel di punggung tong
              k.box('mailL', 0.018, 0.006, 0.36, { x: 0.07, y: 0.333, z: 0, rz: -0.4 })
              // bendera: di sisi yang terlihat dari jalan
              k.cyl('mailFlag', 0.026, 0.026, 0.03, { x: 0.2, y: 0.16, z: 0.05, rz: Math.PI / 2, seg: 10 })
              k.box('mailFlag', 0.014, 0.24, 0.022, { x: 0.205, y: 0.27, z: 0.05, r: 0.004 })
              k.box('mailFlag', 0.014, 0.085, 0.13, { x: 0.205, y: 0.35, z: 0.0, r: 0.005 })
            })
          })
        }}
      />
      {[12.42, 12.38].map((z, i) => (
        <mesh key={z} position={[0, 2.72, z]} rotation={[0, i ? Math.PI : 0, 0]}>
          <planeGeometry args={[1.35, 0.45]} />
          <meshBasicMaterial map={sign} alphaTest={0.5} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}


// Pak Pos: warga yang berjalan keliling desa (gerbang ↔ simpang ↔ panggung / toko kue), berhenti
// sebentar di tiap ujung, dan menyingkir sebentar kalau berpapasan dengan pemain.
const POS_ROUTE: [number, number][] = [
  [0.35, 6.2],
  [0.35, 1.45],
  [-15.3, 1.45],
  [-15.3, -15.35],
  [6, -15.35],
  [6, 1.45],
  [0.35, 1.45],
]
function PakPos() {
  const ref = useRef<THREE.Group>(null)
  const st = useRef({ i: 2, x: POS_ROUTE[2][0], z: POS_ROUTE[2][1], wait: 1.5, v: 0, h: 0 })
  const off = useRef(crowd())
  useFrame(({ camera }, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const s = st.current
    const g = ref.current
    if (!g) return
    const near = nav.scene === 'village' && Math.hypot(nav.pos.x - s.x, nav.pos.z - s.z) < 1.1
    let moving = false
    if (s.wait > 0) s.wait -= dt
    else {
      const [tx, tz] = POS_ROUTE[(s.i + 1) % POS_ROUTE.length]
      const d = Math.hypot(tx - s.x, tz - s.z)
      if (d < 0.05) {
        s.i = (s.i + 1) % POS_ROUTE.length
        // berhenti di ujung rute (bukan di simpang)
        if (s.i % 2 === 0) s.wait = 2 + Math.random() * 2
      } else {
        const step = Math.min(d, 1.05 * dt)
        s.x += ((tx - s.x) / d) * step
        s.z += ((tz - s.z) / d) * step
        const goal = Math.atan2(tx - s.x, tz - s.z)
        let da = goal - s.h
        da = Math.atan2(Math.sin(da), Math.cos(da))
        s.h += da * Math.min(1, dt * 6)
        moving = true
      }
    }
    if (near && !moving) {
      // menoleh ke pemain
      let da = Math.atan2(nav.pos.x - s.x, nav.pos.z - s.z) - s.h
      da = Math.atan2(Math.sin(da), Math.cos(da))
      s.h += da * Math.min(1, dt * 5)
    }
    s.v += ((moving ? 0.55 : 0) - s.v) * Math.min(1, dt * 6)
    placeWalker(g, off.current, s.x, s.z, Math.sin(s.h), Math.cos(s.h), dt, camera)
    g.rotation.y = s.h
  })
  return (
    <group
      ref={ref}
      userData={LIVE}
      onClick={(e) => {
        e.stopPropagation()
        if (e.delta > 10) return
        toast(STORY.posLines[Math.floor(Math.random() * STORY.posLines.length)], 3400)
      }}
    >
      <Chibi look={LOOKS.pos} speed={() => st.current.v} attend={() => (Math.hypot(nav.pos.x - st.current.x, nav.pos.z - st.current.z) < 3 ? [nav.pos.x, nav.pos.z] : null)} />
      {/* tas surat & topi */}
      <StaticBatch>
      <mesh material={toon('#8a5a3b')} position={[0.2, 0.48, -0.02]} rotation={[0, 0, 0.1]}>
        <boxGeometry args={[0.12, 0.2, 0.24]} />
      </mesh>
      <mesh material={toon('#e07a5f')} position={[0, 1.24, 0.02]}>
        <cylinderGeometry args={[0.25, 0.27, 0.1, 16]} />
      </mesh>
      <mesh material={toon('#3d405b')} position={[0, 1.2, 0.2]} rotation={[0.25, 0, 0]}>
        <boxGeometry args={[0.3, 0.025, 0.16]} />
      </mesh>
      </StaticBatch>
    </group>
  )
}

// Pak Roti di samping lapaknya: menoleh ke pemain, melambai kalau didekati.
function PakRoti() {
  const ref = useRef<THREE.Group>(null)
  const [wave, setWave] = useState(false)
  useFrame(() => {
    const d = Math.hypot(nav.pos.x - ROTI[0], nav.pos.z - ROTI[1])
    if ((d < 3) !== wave) setWave(d < 3)
    if (ref.current) {
      const goal = d < 6 ? Math.atan2(nav.pos.x - ROTI[0], nav.pos.z - ROTI[1]) : 0.3
      ref.current.rotation.y += (goal - ref.current.rotation.y) * 0.06
    }
  })
  return <Chibi ref={ref} look={LOOKS.roti} who="roti" wave={wave} act="knead" position={[ROTI[0], 0, ROTI[1]]} scale={1.05} />
}

// Dermaga kayu di barat, Kakek Laut duduk memancing di ujungnya.
function Pier() {
  const plank = toon('#c99363')
  const plankB = toon('#b98252')
  const post = toon('#8a5a3b')
  const len = PIER.x1 - PIER.x0
  const n = Math.round(len / 0.32)
  const bob = useRef<THREE.Mesh>(null)
  const kakek = useRef<THREE.Group>(null)
  const got = useGame((s) => s.reels.includes('laut'))
  useFrame(({ clock }) => {
    if (bob.current) bob.current.position.y = -1.08 + Math.sin(clock.elapsedTime * 2.2) * 0.03
  })
  return (
    <group>
      {Array.from({ length: n }, (_, i) => (
        <mesh key={i} material={i % 2 ? plank : plankB} position={[PIER.x0 + (i + 0.5) * (len / n), -0.06, PIER.z]} castShadow receiveShadow>
          <boxGeometry args={[len / n - 0.03, 0.08, PIER.w]} />
        </mesh>
      ))}
      {[0.15, 0.5, 0.85].map((t) =>
        [-1, 1].map((sd) => (
          <mesh key={`${t}${sd}`} material={post} position={[PIER.x0 + t * len, -0.55, PIER.z + (sd * PIER.w) / 2.2]}>
            <cylinderGeometry args={[0.08, 0.08, 1.1, 6]} />
          </mesh>
        )),
      )}
      {/* tiang tambat + pelampung ban */}
      <mesh material={post} position={[PIER.x0 + 0.2, 0.25, PIER.z + 0.6]}>
        <cylinderGeometry args={[0.08, 0.09, 0.7, 6]} />
      </mesh>
      <mesh material={toon('#ff6b6b')} position={[PIER.x0 + 0.2, 0.3, PIER.z + 0.68]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.14, 0.05, 6, 14]} />
      </mesh>
      {/* ember ikan */}
      <mesh material={toon('#9fb7c4')} position={[PIER.x0 + 0.95, 0.1, PIER.z - 0.4]}>
        <cylinderGeometry args={[0.15, 0.12, 0.24, 10]} />
      </mesh>
      {/* Kakek duduk di ujung, kaki menjuntai */}
      <group ref={kakek} position={[PIER.x0 + 0.75, -0.05, PIER.z]} rotation={[0, -Math.PI / 2, 0]}>
        <Chibi look={LOOKS.laut} who="laut" act="fish" attend={() => (Math.hypot(nav.pos.x - PIER.x1, nav.pos.z - PIER.z) < 3.5 ? [nav.pos.x, nav.pos.z] : null)} sit position={[0, 0.16, 0]} wave={got} />
        {/* joran */}
        <group position={[0.15, 0.6, 0.15]} rotation={[0.9, 0, 0]}>
          <mesh material={toon('#5a3a22')} position={[0, 0.9, 0]}>
            <cylinderGeometry args={[0.015, 0.025, 1.8, 5]} />
          </mesh>
        </group>
      </group>
      <mesh ref={bob} position={[PIER.x0 - 1.0, -1.08, PIER.z + 0.15]}>
        <sphereGeometry args={[0.06, 8, 6]} />
        <meshBasicMaterial color="#e0324b" />
      </mesh>
      {/* papan kecil */}
      <mesh position={[PIER.x1 - 0.1, 0.55, PIER.z + 0.75]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[0.8, 0.26]} />
        <meshBasicMaterial map={pierSign()} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh material={post} position={[PIER.x1 - 0.1, 0.3, PIER.z + 0.75]}>
        <cylinderGeometry args={[0.03, 0.03, 0.6, 5]} />
      </mesh>
    </group>
  )
}
let pierTex: THREE.Texture | null = null
const pierSign = () => (pierTex ??= canvasTexture(signCanvas('DERMAGA')))

// Ayam yang mondar-mandir.
function Chicken({ home }: { home: [number, number] }) {
  const ref = useRef<THREE.Group>(null)
  const st = useRef({ x: home[0], z: home[1], tx: home[0], tz: home[1], wait: 0, flee: 0 })
  const white = toon('#fffdf7')
  const red = toon('#e5484d')
  const beak = toon('#f4a62a')
  useFrame(({ clock }, dt) => {
    const s = st.current
    const g = ref.current
    if (!g) return
    // pemain mendekat: ayam kaget, lari menjauh sambil mengepak
    const px = s.x - nav.pos.x
    const pz = s.z - nav.pos.z
    const pd = Math.hypot(px, pz)
    if (pd < 1.3 && s.flee <= 0 && nav.scene === 'village') {
      s.flee = 1.1
      s.tx = s.x + (px / Math.max(pd, 0.01)) * 2.4
      s.tz = s.z + (pz / Math.max(pd, 0.01)) * 2.4
      s.wait = 0.5
    }
    s.flee = Math.max(0, s.flee - dt)
    const dx = s.tx - s.x
    const dz = s.tz - s.z
    const d = Math.hypot(dx, dz)
    if (d < 0.05) {
      s.wait -= dt
      if (s.wait <= 0) {
        s.tx = home[0] + (Math.random() - 0.5) * 3
        s.tz = home[1] + (Math.random() - 0.5) * 3
        s.wait = 1 + Math.random() * 3
      }
      g.rotation.x = Math.max(0, Math.sin(clock.elapsedTime * 6)) * 0.4 // mematuk
    } else {
      const v = Math.min(d, dt * (s.flee > 0 ? 3.2 : 0.9))
      s.x += (dx / d) * v
      s.z += (dz / d) * v
      g.rotation.y = Math.atan2(dx, dz)
      g.rotation.x = 0
    }
    const t = clock.elapsedTime
    g.rotation.z = s.flee > 0 ? Math.sin(t * 30) * 0.18 : 0
    g.position.set(s.x, Math.abs(Math.sin(t * (s.flee > 0 ? 18 : 12))) * (d > 0.05 ? (s.flee > 0 ? 0.12 : 0.03) : 0), s.z)
  })
  return (
    <group ref={ref} userData={LIVE}>
      <StaticBatch>
      <mesh material={white} position={[0, 0.2, 0]} scale={[0.8, 0.85, 1]}>
        <sphereGeometry args={[0.15, 12, 10]} />
      </mesh>
      <mesh material={white} position={[0, 0.36, 0.1]}>
        <sphereGeometry args={[0.09, 10, 8]} />
      </mesh>
      <mesh material={red} position={[0, 0.47, 0.1]}>
        <boxGeometry args={[0.03, 0.06, 0.08]} />
      </mesh>
      <mesh material={beak} position={[0, 0.36, 0.2]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.03, 0.07, 6]} />
      </mesh>
      <mesh material={beak} position={[0, 0.03, 0]}>
        <boxGeometry args={[0.12, 0.06, 0.04]} />
      </mesh>
      {/* sayap, ekor, pial, mata */}
      {[-1, 1].map((sx) => (
        <mesh key={sx} material={toon('#f3eadb')} position={[0.11 * sx, 0.21, -0.01]} rotation={[0.3, 0, 0.25 * sx]} scale={[0.35, 0.6, 1]}>
          <sphereGeometry args={[0.12, 8, 6]} />
        </mesh>
      ))}
      <mesh material={white} position={[0, 0.3, -0.13]} rotation={[-0.7, 0, 0]} scale={[0.7, 1, 0.5]}>
        <coneGeometry args={[0.08, 0.18, 6]} />
      </mesh>
      <mesh material={red} position={[0, 0.3, 0.17]}>
        <sphereGeometry args={[0.022, 6, 5]} />
      </mesh>
      {[-1, 1].map((sx) => (
        <mesh key={sx} material={toon('#2b1d1a')} position={[0.06 * sx, 0.39, 0.16]}>
          <sphereGeometry args={[0.013, 6, 4]} />
        </mesh>
      ))}
      </StaticBatch>
    </group>
  )
}


// Wilayah baru: rumah warga, kincir angin, ladang, papan petunjuk arah.
function Field() {
  // sawah kecil: dua petak berair dipisah pematang, padi muda berbaris, langit terpantul di air
  const w = FIELD.x1 - FIELD.x0
  const d = FIELD.z1 - FIELD.z0
  const cx = (FIELD.x0 + FIELD.x1) / 2
  const cz = (FIELD.z0 + FIELD.z1) / 2
  const rice = useMemo(() => {
    const m = toon('#a7c957').clone()
    m.side = THREE.DoubleSide
    return m
  }, [])
  const plants = useMemo(() => {
    const out: [number, number, number, number][] = []
    for (let i = 0; i < 7; i++)
      for (let k = 0; k < 14; k++) {
        const x = FIELD.x0 + 0.35 + (k * (w - 0.7)) / 13
        if (Math.abs(x - cx) < 0.3) continue // pematang tengah
        out.push([x + (((i * 5 + k * 3) % 7) - 3) * 0.012, FIELD.z0 + 0.3 + (i * (d - 0.6)) / 6, 1.1 + ((i * 7 + k * 3) % 5) * 0.12, (i * 3 + k) * 1.3])
      }
    return out
  }, [w, d, cx])
  return (
    <group>
      {/* tanah & pematang */}
      <mesh material={toon('#8fa95a')} position={[cx, 0.03, cz]} receiveShadow>
        <boxGeometry args={[w + 0.5, 0.06, d + 0.5]} />
      </mesh>
      {[-1, 1].map((sd) => (
        <mesh key={sd} position={[cx + (sd * (w / 2 + 0.3)) / 2 - sd * 0.15, 0.075, cz]} receiveShadow>
          <boxGeometry args={[w / 2 - 0.3, 0.02, d - 0.1]} />
          <meshToonMaterial color="#a9d4d2" emissive="#cfe9f0" emissiveIntensity={0.25} />
        </mesh>
      ))}
      <Instances material={rice} limit={plants.length}>
        <primitive object={tuftGeometry()} attach="geometry" />
        {plants.map(([x, z, s, r], i) => (
          <Instance key={i} position={[x, 0.07, z]} rotation={[0, r, 0]} scale={[s, s * 1.5, s]} />
        ))}
      </Instances>
      {/* orang-orangan sawah */}
      <group position={[FIELD.x1 - 0.5, 0, FIELD.z0 - 0.35]}>
        <mesh material={toon('#8a5a3b')} position={[0, 0.7, 0]}>
          <cylinderGeometry args={[0.04, 0.05, 1.4, 6]} />
        </mesh>
        <mesh material={toon('#8a5a3b')} position={[0, 1.05, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.03, 0.03, 0.9, 5]} />
        </mesh>
        <mesh material={toon('#5a7fb0')} position={[0, 0.98, 0]}>
          <boxGeometry args={[0.34, 0.38, 0.18]} />
        </mesh>
        <mesh material={toon('#f2d29b')} position={[0, 1.36, 0]}>
          <sphereGeometry args={[0.15, 10, 8]} />
        </mesh>
        <mesh material={toon('#e0b552')} position={[0, 1.5, 0]}>
          <coneGeometry args={[0.28, 0.16, 10]} />
        </mesh>
      </group>
    </group>
  )
}

// halaman rumah warga: pagar kayu kecil, jemuran, tong & peti kayu, kotak surat
function CottageYard({ x, z, r, i }: { x: number; z: number; r: number; i: number }) {
  const post = toon('#a8744f')
  const rail = toon('#c08a5c')
  const cloth = ['#f6efe0', '#e8a0a8', '#9fc5e8', '#f2d27a']
  return (
    <group position={[x, 0, z]} rotation={[0, r, 0]}>
      {/* pagar depan kiri & kanan (jalan masuk di tengah) */}
      {[-1, 1].map((sd) => (
        <group key={sd} position={[sd * 1.05, 0, 1.55]}>
          {[0, 1, 2, 3].map((k) => (
            <mesh key={k} material={post} position={[sd * k * 0.22, 0.22, 0]}>
              <boxGeometry args={[0.06, 0.44, 0.06]} />
            </mesh>
          ))}
          {[0.16, 0.34].map((y) => (
            <mesh key={y} material={rail} position={[sd * 0.33, y, 0]}>
              <boxGeometry args={[0.74, 0.04, 0.03]} />
            </mesh>
          ))}
        </group>
      ))}
      {i % 2 === 0 ? (
        // jemuran di samping rumah, kain berkibar pelan
        <group position={[1.75, 0, -0.2]} rotation={[0, Math.PI / 2, 0]}>
          {[-0.75, 0.75].map((px) => (
            <mesh key={px} material={post} position={[px, 0.6, 0]}>
              <cylinderGeometry args={[0.03, 0.035, 1.2, 6]} />
            </mesh>
          ))}
          <mesh material={toon('#eee6d8')} position={[0, 1.15, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.006, 0.006, 1.5, 4]} />
          </mesh>
          <Laundry colors={cloth} seed={i} />
        </group>
      ) : (
        // tong & peti kayu
        <group position={[1.45, 0, 0.5]}>
          <mesh material={toon('#9b6a43')} position={[0, 0.25, 0]}>
            <cylinderGeometry args={[0.2, 0.18, 0.5, 12]} />
          </mesh>
          <mesh material={toon('#5c5248')} position={[0, 0.38, 0]}>
            <torusGeometry args={[0.2, 0.012, 4, 16]} />
          </mesh>
          <mesh material={toon('#c49a6c')} position={[0.12, 0.15, 0.42]} rotation={[0, 0.4, 0]}>
            <boxGeometry args={[0.34, 0.3, 0.3]} />
          </mesh>
        </group>
      )}
      {/* kotak surat */}
      <group position={[-1.3, 0, 1.75]}>
        <mesh material={post} position={[0, 0.35, 0]}>
          <boxGeometry args={[0.05, 0.7, 0.05]} />
        </mesh>
        <mesh material={toon(i % 3 === 0 ? '#c8564b' : i % 3 === 1 ? '#5a7fb0' : '#6c9c5a')} position={[0, 0.74, 0]}>
          <boxGeometry args={[0.16, 0.14, 0.26]} />
        </mesh>
      </group>
    </group>
  )
}

function Laundry({ colors, seed }: { colors: string[]; seed: number }) {
  const refs = useRef<(THREE.Group | null)[]>([])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    refs.current.forEach((m, k) => {
      if (m) m.rotation.x = Math.sin(t * 2.1 + k * 0.9 + seed) * 0.22 + 0.12
    })
  })
  return (
    <group position={[0, 1.15, 0]} userData={LIVE}>
      {colors.map((c, k) => (
        <group key={k} ref={(m) => void (refs.current[k] = m)} position={[-0.54 + k * 0.36, 0, 0]}>
          <mesh material={toon(c)} position={[0, -0.16, 0]}>
            <boxGeometry args={[0.26, 0.32, 0.015]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function Hamlet() {
  return (
    <group>
      {COTTAGES.map(([x, z, r, wall, roof], i) => (
        <group key={i}>
          <Cottage position={[x, 0, z]} rotation={r} wall={wall} roof={roof} detail />
          <CottageYard x={x} z={z} r={r} i={i} />
          {/* pot bunga di depan pintu */}
          <mesh material={toon('#c9754f')} position={[x + Math.sin(r) * 1.55 + Math.cos(r) * 0.95, 0.13, z + Math.cos(r) * 1.55 - Math.sin(r) * 0.95]}>
            <cylinderGeometry args={[0.13, 0.1, 0.26, 8]} />
          </mesh>
          <mesh material={toon(i % 2 ? '#ff8fab' : '#ffd166')} position={[x + Math.sin(r) * 1.55 + Math.cos(r) * 0.95, 0.34, z + Math.cos(r) * 1.55 - Math.sin(r) * 0.95]}>
            <icosahedronGeometry args={[0.14, 0]} />
          </mesh>
        </group>
      ))}
      <Mill position={[WINDMILL[0], 0, WINDMILL[1]]} rotation={0.15} />
      <Field />
      {SIGNS.map(([x, z, r, t]) => (
        <Signpost key={t} position={[x, 0, z]} text={t} rotation={r} />
      ))}
    </group>
  )
}

const MEADOW: GrassArea[] = [{ spec: MAIN_ISLAND, count: 4200, seed: 5 }]
export default function Village() {
  return (
    <StaticBatch cell={14}>
      <NightLights />
      <Ground />
      <GrassTicker />
      <Meadow areas={MEADOW} />
      <Trees />
      <Scatter />
      <Lamps />
      <House />
      <group position={[STAGE_OFF[0], 0, STAGE_OFF[1]]}>
        <Stage />
      </group>
      <group position={[TEMPLE_OFF[0], 0, TEMPLE_OFF[1]]}>
        <Temple />
      </group>
      <Bakery />
      <group position={[SCOOTER_OFF[0], 0, SCOOTER_OFF[1]]}>
        <Scooter />
      </group>
      <Hamlet />
      <Arcade />
      <Photobooth />
      <Pond />
      <Gate />
      <PakRoti />
      <PakPos />
      <Chicken home={[5.5, 3.6]} />
      <Chicken home={[-5.8, -1.2]} />
      <Chicken home={[-14, -18.6]} />
      <Chicken home={[-17.6, -7.6]} />
      <FlowerBeds side="desa" />
      <GardenBridge />
    </StaticBatch>
  )
}

// Fase 4 (zona): Taman Bunga & dermaga Kakek Laut dulu ikut batch desa; kini zona sendiri supaya bisa
// disembunyikan terpisah (lihat zones.tsx). Petak batch tetap 14 m seperti sebelumnya.
export function GardenZone() {
  return (
    <StaticBatch cell={14}>
      <Garden />
      <FlowerBeds side="taman" />
    </StaticBatch>
  )
}
export function PierZone() {
  return (
    <StaticBatch cell={14}>
      <Pier />
    </StaticBatch>
  )
}
