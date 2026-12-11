import { useFrame } from '@react-three/fiber'
import { useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { LIVE } from '../batch'

// Benda tergantung (papan nama, lentera) yang berayun pelan tertiup angin, berporos di `pivot`.
export function Swing({ pivot, amp = 0.05, speed = 1.3, children }: { pivot: [number, number, number]; amp?: number; speed?: number; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  const ph = useRef(pivot[0] * 1.7 + pivot[2] * 0.9)
  useFrame(({ clock }) => {
    const g = ref.current
    if (!g) return
    const t = clock.elapsedTime * speed + ph.current
    // dua frekuensi supaya tidak terasa mekanis
    g.rotation.z = (Math.sin(t) * 0.7 + Math.sin(t * 2.3 + 1) * 0.3) * amp
    g.rotation.x = Math.sin(t * 0.8 + 2) * amp * 0.5
  })
  return (
    <group ref={ref} position={pivot} userData={LIVE}>
      {children}
    </group>
  )
}
