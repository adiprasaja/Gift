import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { propParts, useModel, type PropPart } from './assets'
import { mergeParts } from './batch'

// Komponen tampilan untuk model CC0:
//   <Prop name="well" position=… />          satu objek
//   <Scatter name="tree_puff" items=[…] />   banyak salinan lewat InstancedMesh (1 draw call per bagian)

export type Recolor = Record<string, string>

export function useParts(name: string, recolor?: Recolor): PropPart[] {
  const g = useModel(name)
  return useMemo(() => propParts(name, g.scene, recolor), [name, g.scene, recolor])
}

export function Prop({
  name,
  position,
  rotation = 0,
  scale = 1,
  recolor,
  shadow = true,
  receive = false,
  onPart,
}: {
  name: string
  position?: [number, number, number]
  rotation?: number | [number, number, number]
  scale?: number | [number, number, number]
  recolor?: Recolor
  shadow?: boolean
  receive?: boolean
  onPart?: (p: PropPart) => THREE.Material | null // ganti/sembunyikan bagian tertentu
}) {
  const parts = useParts(name, recolor)
  const rot: [number, number, number] = typeof rotation === 'number' ? [0, rotation, 0] : rotation
  return (
    <group position={position} rotation={rot} scale={scale}>
      {parts.map((p, i) => {
        const mat = onPart ? onPart(p) : p.material
        if (mat === null) return null
        return <PartMesh key={i} part={p} material={mat ?? p.material} shadow={shadow} receive={receive} />
      })}
    </group>
  )
}

function PartMesh({ part, material, shadow, receive }: { part: PropPart; material: THREE.Material; shadow: boolean; receive: boolean }) {
  const ref = useRef<THREE.Mesh>(null)
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    m.matrixAutoUpdate = false
    m.matrix.copy(part.matrix)
    m.matrixWorldNeedsUpdate = true
  }, [part])
  return <mesh ref={ref} name={part.name} geometry={part.geometry} material={material} castShadow={shadow} receiveShadow={receive} />
}

// [x, z, skala, rotasiY?, y?]
export type ScatterItem = [number, number, number, number?, number?]

const tmpM = new THREE.Matrix4()
const tmpQ = new THREE.Quaternion()
const tmpS = new THREE.Vector3()
const tmpP = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)

// Banyak salinan model. Item dikelompokkan per petak `cell` meter supaya kamera & peta bayangan
// bisa membuang petak yang tidak terlihat (InstancedMesh hanya di-cull sebagai satu kesatuan).
export function Scatter({ name, items, recolor, shadow = true, receive = false, cell = 14 }: { name: string; items: ScatterItem[]; recolor?: Recolor; shadow?: boolean; receive?: boolean; cell?: number }) {
  const raw = useParts(name, recolor)
  const parts = useMemo(() => mergeParts(raw), [raw])
  const chunks = useMemo(() => {
    const m = new Map<string, ScatterItem[]>()
    for (const it of items) {
      const k = `${Math.floor(it[0] / cell)},${Math.floor(it[1] / cell)}`
      let a = m.get(k)
      if (!a) m.set(k, (a = []))
      a.push(it)
    }
    return [...m.values()]
  }, [items, cell])
  if (!items.length) return null
  return (
    <group>
      {chunks.map((ch, c) => parts.map((p, i) => <ScatterPart key={`${c}-${i}`} part={p} items={ch} shadow={shadow} receive={receive} />))}
    </group>
  )
}

function ScatterPart({ part, items, shadow, receive }: { part: Pick<PropPart, 'geometry' | 'material' | 'matrix'>; items: ScatterItem[]; shadow: boolean; receive: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const im = ref.current
    if (!im) return
    items.forEach(([x, z, s, r = 0, y = 0], i) => {
      tmpQ.setFromAxisAngle(UP, r)
      tmpM.compose(tmpP.set(x, y, z), tmpQ, tmpS.set(s, s, s)).multiply(part.matrix)
      im.setMatrixAt(i, tmpM)
    })
    im.instanceMatrix.needsUpdate = true
    im.computeBoundingSphere()
  }, [items, part])
  return <instancedMesh ref={ref} args={[part.geometry, part.material, items.length]} castShadow={shadow} receiveShadow={receive} frustumCulled />
}
