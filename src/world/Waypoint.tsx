import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useDialog } from '../dialog'
import { useGame } from '../store'
import { useFinale, useTheater } from '../theater'
import { useCh } from './chState'
import { spotMarked } from './actions'
import { nav, type SpotId } from './nav'
import { live, objectiveTarget } from './objective'

// Penunjuk tujuan aktif: pilar cahaya lembut + panah memantul + jarak dalam meter.
// Panah & tulisan jarak digambar menembus bangunan supaya tujuan selalu terlihat.

const PILLAR_VS = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`
const PILLAR_FS = /* glsl */ `
uniform vec3 uColor;
uniform float uTime;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  // pudar ke atas, berdenyut pelan, dengan garis cahaya yang naik
  float fade = pow(1.0 - vUv.y, 1.6);
  float edge = 1.0 - abs(vUv.x * 2.0 - 1.0);
  float rise = 0.75 + 0.25 * sin(vUv.y * 22.0 - uTime * 3.0);
  gl_FragColor = vec4(uColor, fade * rise * uOpacity * (0.55 + 0.45 * edge));
}`

function labelCanvas() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 96
  return c
}
function drawLabel(c: HTMLCanvasElement, name: string, m: number) {
  const x = c.getContext('2d')!
  x.clearRect(0, 0, c.width, c.height)
  x.font = '700 30px Nunito, system-ui, sans-serif'
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  const text = `${name} · ${m} m`
  const w = Math.min(248, x.measureText(text).width + 34)
  x.fillStyle = 'rgba(255, 248, 231, 0.94)'
  x.strokeStyle = '#3e2723'
  x.lineWidth = 4
  x.beginPath()
  x.roundRect((c.width - w) / 2, 22, w, 52, 26)
  x.fill()
  x.stroke()
  x.fillStyle = '#3e2723'
  x.fillText(text, c.width / 2, 49, 230)
}

export function Waypoint({ names }: { names: Partial<Record<string, string>> }) {
  const group = useRef<THREE.Group>(null)
  const arrow = useRef<THREE.Group>(null)
  const pillar = useRef<THREE.Mesh>(null)
  const label = useRef<THREE.Sprite>(null)
  const last = useRef({ key: '', t: 0 })
  const { mat, tex, canvas } = useMemo(() => {
    const canvas = labelCanvas()
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    const mat = new THREE.ShaderMaterial({
      vertexShader: PILLAR_VS,
      fragmentShader: PILLAR_FS,
      uniforms: { uColor: { value: new THREE.Color('#ffe3a3') }, uTime: { value: 0 }, uOpacity: { value: 0.5 } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
    return { mat, tex, canvas }
  }, [])
  const dir = useMemo(() => new THREE.Vector3(), [])

  useFrame(({ clock, camera }) => {
    const g = useGame.getState()
    live.x = nav.pos.x
    live.z = nav.pos.z
    live.scene = nav.scene
    camera.getWorldDirection(dir)
    live.yaw = Math.atan2(-dir.x, -dir.z)
    // tujuan dihitung ulang 4x per detik (cukup, dan murah)
    if (clock.elapsedTime - last.current.t > 0.25) {
      last.current.t = clock.elapsedTime
      live.target = objectiveTarget(g, nav.pos.x, nav.pos.z)
    }
    const t = live.target
    const busy = useDialog.getState().lines.length > 0 || useTheater.getState().stage !== 'idle' || useFinale.getState().step !== 'off' || !!useCh.getState().id || !!g.overlay
    const room = nav.scene === 'room'
    const d = t ? Math.hypot(t.x - nav.pos.x, t.z - nav.pos.z) : 0
    const on = !!t && !busy && d > (room ? 1.6 : 2.4) && (room ? t.id.startsWith('in-') : !t.id.startsWith('in-'))
    const G = group.current
    if (!G) return
    G.visible = on
    if (!on || !t) return
    G.position.set(t.x, 0, t.z)
    const time = clock.elapsedTime
    mat.uniforms.uTime.value = time
    // makin dekat makin samar, supaya tidak menutupi tempat tujuannya
    mat.uniforms.uOpacity.value = THREE.MathUtils.smoothstep(d, 2.4, 7) * 0.55
    if (pillar.current) pillar.current.visible = !room
    const top = room ? 2.1 : 3.4
    if (arrow.current) {
      // satu penanda per titik: kalau titiknya sudah punya permata, panah tidak ikut ditumpuk di atasnya
      arrow.current.visible = !room || !spotMarked(t.id as SpotId, g)
      arrow.current.position.y = top + Math.abs(Math.sin(time * 3)) * 0.35
      arrow.current.rotation.y = time * 1.4
      // ukuran tetap terbaca dari jauh
      arrow.current.scale.setScalar(THREE.MathUtils.clamp(d / 9, 0.8, 2.6))
    }
    if (label.current) {
      // dekat: label disembunyikan (kompas sudah menunjukkan nama), supaya tidak menabrak HUD atas
      label.current.visible = d > 6
      label.current.position.y = top + 0.9 + THREE.MathUtils.clamp(d / 9, 0.8, 2.6) * 0.3
      const m = Math.round(d)
      const key = `${t.id}|${t.name}|${m}`
      if (key !== last.current.key) {
        last.current.key = key
        drawLabel(canvas, t.name ?? names[t.id] ?? '', m)
        tex.needsUpdate = true
      }
    }
  })

  return (
    <group ref={group} visible={false}>
      <mesh ref={pillar} material={mat} position={[0, 7, 0]} renderOrder={5}>
        <cylinderGeometry args={[0.45, 0.45, 14, 20, 1, true]} />
      </mesh>
      <group ref={arrow}>
        <mesh rotation={[Math.PI, 0, 0]} renderOrder={12}>
          <coneGeometry args={[0.26, 0.5, 4]} />
          <meshBasicMaterial color="#ffc857" depthTest={false} transparent />
        </mesh>
        <mesh position={[0, 0.38, 0]} renderOrder={12}>
          <boxGeometry args={[0.14, 0.34, 0.14]} />
          <meshBasicMaterial color="#ffc857" depthTest={false} transparent />
        </mesh>
      </group>
      <sprite ref={label} scale={[0.28, 0.105, 1]} renderOrder={13}>
        <spriteMaterial map={tex} depthTest={false} transparent sizeAttenuation={false} />
      </sprite>
    </group>
  )
}
