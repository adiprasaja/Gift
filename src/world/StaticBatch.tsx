import { useLayoutEffect, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { bakeStatic, LIVE } from './batch'

/**
 * Semua benda diam di dalamnya digambar sebagai beberapa mesh gabungan (lihat batch.ts). Bagian yang
 * bergerak / berubah harus dibungkus <group userData={LIVE}>. Boleh dipakai di dalam benda yang bergerak
 * utuh (perahu, ayam): batch bersarang selalu LIVE bagi batch di luarnya.
 * `rev` = ganti nilainya kalau isi berubah supaya digabung ulang.
 */
export function StaticBatch({ children, cell = 0, rev }: { children: ReactNode; cell?: number; rev?: unknown }) {
  const ref = useRef<THREE.Group>(null)
  useLayoutEffect(() => bakeStatic(ref.current!, cell), [cell, rev])
  return (
    <group ref={ref} userData={LIVE}>
      {children}
    </group>
  )
}
