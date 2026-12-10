import { useMemo } from 'react'
import * as THREE from 'three'

// Atap pelana: segitiga di bidang z-y, memanjang sepanjang x.
export function Gable({ w, d, h, material, position }: { w: number; d: number; h: number; material: THREE.Material; position: [number, number, number] }) {
  const geo = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(-d / 2, 0)
    s.lineTo(d / 2, 0)
    s.lineTo(0, h)
    s.closePath()
    const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false })
    g.translate(0, 0, -w / 2)
    g.rotateY(Math.PI / 2)
    return g
  }, [w, d, h])
  return <mesh geometry={geo} material={material} position={position} castShadow />
}
