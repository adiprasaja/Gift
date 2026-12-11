import { useEffect, useRef } from 'react'
import { drawFish } from '../apps/fishArt'
import type { Sp, SpId } from '../fishdata'

const K = 3 // digambar 3x supaya tajam di layar iPad
const SCALE: Partial<Record<SpId, number>> = { bulan: 1.0, pari: 1.4, bidadari: 1.15, emas: 1.2, bot: 1.6, kudalaut: 1.45 }

// Ikan di Buku Ikan; yang belum ditangkap tampil sebagai siluet.
export function FishIcon({ sp, known }: { sp: Sp; known: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!.getContext('2d')!
    c.setTransform(K, 0, 0, K, 0, 0)
    c.clearRect(0, 0, 80, 48)
    drawFish(c, { sp }, sp.id === 'layur' ? 46 : 40, sp.id === 'emas' ? 29 : sp.id === 'kudalaut' ? 24 : 26, 1, 0, SCALE[sp.id] ?? 1.9 / Math.max(1, sp.size))
    if (!known) {
      // siluet untuk yang belum ditemukan
      c.globalCompositeOperation = 'source-in'
      c.fillStyle = 'rgba(59,42,74,.35)'
      c.fillRect(0, 0, 80, 48)
      c.globalCompositeOperation = 'source-over'
    }
  }, [sp, known])
  return <canvas ref={ref} width={80 * K} height={48 * K} className="fish-icon" />
}
