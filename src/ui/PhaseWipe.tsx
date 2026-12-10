import { useEffect, useRef, useState } from 'react'
import { useGame, type Phase } from '../store'
import { snd } from '../audio'

// Transisi antar layar: tirai gelap yang terbuka seperti iris kamera dari tengah layar.
// Hanya untuk perpindahan "besar" (judul → prolog → desa → rumah → film → kredit → laptop).
const BIG: Phase[] = ['start', 'intro', 'world', 'interior', 'film', 'conclusion', 'desktop', 'archive', 'end']
const SKIP = new Set(['world>puzzle', 'puzzle>world', 'puzzle>solved', 'solved>world', 'world>lock', 'lock>world', 'lock>opening', 'opening>interior', 'world>opening'])

export function PhaseWipe() {
  const phase = useGame((s) => s.phase)
  const prev = useRef(phase)
  const [n, setN] = useState(0)
  useEffect(() => {
    const from = prev.current
    prev.current = phase
    if (from === phase || SKIP.has(`${from}>${phase}`) || !BIG.includes(phase)) return
    setN((v) => v + 1)
    snd.whoosh()
  }, [phase])
  if (!n) return null
  return <div key={n} className="phase-wipe" aria-hidden />
}
