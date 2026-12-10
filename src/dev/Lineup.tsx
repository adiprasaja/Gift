// Halaman pengembangan (bukan bagian game): /dev.html?view=front|back|side&walk&sit&wave&hold
// Menampilkan semua karakter berjajar untuk menyetel model, warna, dan pose.
import { Canvas } from '@react-three/fiber'
import { Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import * as THREE from 'three'
import { LOOKS } from '../content'
import { Chibi } from '../world/Chibi'
import { Prop, useParts } from '../world/Models'
import { Bananas, Frangipanis } from '../world/Flora'
import { Bouquet } from '../world/Flowers'

const q = new URLSearchParams(location.search)
const view = q.get('view') ?? 'front'
const props = q.get('props')?.split(',') ?? []
const cam: [number, number, number] = view === 'wide' ? [0, 5, 22] : view === 'back' ? [0, 1.3, -7] : view === 'side' ? [7, 1.3, 0.01] : view === 'close' ? [0, 1.15, 3.0] : view === 'face' ? [0, 1.12, 1.5] : view === 'face3' ? [0.8, 1.1, 1.3] : [0, 1.3, 7]
const looks = Object.entries(LOOKS).filter(([k]) => !q.get('only') || q.get('only')!.split(',').includes(k))
;(window as unknown as { ready: boolean }).ready = false
if (q.get('expr')) (window as unknown as { __expr: string }).__expr = q.get('expr')!
function Size({ name }: { name: string }) {
  const parts = useParts(name)
  const b = new THREE.Box3()
  for (const p of parts) {
    p.geometry.computeBoundingBox()
    b.union(p.geometry.boundingBox!.clone().applyMatrix4(p.matrix))
  }
  console.log('SIZE', name, b.getSize(new THREE.Vector3()).toArray().map((v) => v.toFixed(2)).join(' x '))
  return null
}
function Ready() {
  ;(window as unknown as { ready: boolean }).ready = true
  return null
}
createRoot(document.getElementById('root')!).render(
  <Canvas camera={{ position: cam, fov: view === 'close' ? 30 : 38 }} onCreated={({ camera }) => camera.lookAt(0, view.startsWith('face') ? 1.06 : view === 'close' ? 1.0 : view === 'wide' ? 1.6 : 0.85, 0)} shadows gl={{ antialias: true }}>
    <color attach="background" args={['#cfe8f0']} />
    <hemisphereLight args={['#eef6ff', '#9cc47a', 1.4]} />
    <directionalLight position={[-3, 6, 5]} intensity={2.2} castShadow />
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[40, 40]} />
      <meshToonMaterial color="#a8d98a" />
    </mesh>
    <Suspense fallback={null}>
      {q.has('flora') && (
        <>
          <Bananas items={[[-1.6, -2.5, 1, 0.3]]} />
          <Frangipanis items={[[1.6, -2.5, 1, 0.8]]} />
        </>
      )}
      {props.length > 0
        ? props.map((n, i) => (
            <group key={n}>
              <Size name={n} />
              <Prop name={n} position={[(i - (props.length - 1) / 2) * +(q.get('gap') ?? 3.2), 0, -2]} />
            </group>
          ))
        : looks.map(([k, l], i) => (
            <Chibi
              key={k}
              look={l}
              position={[(i - (looks.length - 1) / 2) * (view === 'close' ? 0.55 : 0.85), 0, 0]}
              speed={q.has('walk') ? () => 1 : undefined}
              sit={q.has('sit')}
              wave={q.has('wave')}
              hold={q.has('bouquet') ? <Bouquet id="tulip" /> : q.has('hold') ? <mesh position={[0, 0.1, 0]}><sphereGeometry args={[0.08]} /><meshBasicMaterial color={new THREE.Color('#ff6f9a')} /></mesh> : undefined}
            />
          ))}
      <Ready />
    </Suspense>
  </Canvas>,
)
