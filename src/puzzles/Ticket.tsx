import { useMemo, useRef, useState } from 'react'
import { animate, motion, motionValue } from 'motion/react'
import { ticketCanvas } from '../art'
import { evidenceOf } from '../store'
import { sfx } from '../sfx'
import { Shell, useWrong } from './Shell'

const COLS = 3
const ROWS = 2
const N = COLS * ROWS
// urutan acak tetap (supaya tidak kebetulan sudah benar) dan dua potongan terbalik
const START = [4, 0, 5, 2, 1, 3]
const START_ROT = [0, 180, 0, 0, 180, 0]
const SWAP = { type: 'spring', stiffness: 420, damping: 32 } as const
const DRAG_FROM = 6 // px sebelum ketukan dianggap geseran

interface Drag {
  slot: number
  x0: number
  y0: number
  moved: boolean
  over: number | null
}

export default function Ticket() {
  const ev = evidenceOf('ticket')
  const [order, setOrder] = useState(START) // order[slot] = piece
  const [rot, setRot] = useState(START_ROT) // rot[piece]
  const [sel, setSel] = useState<number | null>(null)
  // Posisi jari tidak lewat state React: geseran langsung menulis ke motion value, jadi tiap gerakan
  // tidak merender ulang semua potongan. State hanya berubah saat potongan terangkat atau slot tujuan berganti.
  const drag = useRef<Drag | null>(null)
  const offset = useMemo(() => Array.from({ length: N }, () => ({ x: motionValue(0), y: motionValue(0) })), [])
  const [held, setHeld] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const grid = useRef<HTMLDivElement>(null)
  const [msg, wrong, shaking] = useWrong(ev.wrong)
  const solved = order.every((p, s) => p === s) && rot.every((r) => r % 360 === 0)
  const url = useMemo(() => ticketCanvas(solved).toDataURL('image/jpeg', 0.9), [solved])
  const placed = order.filter((p, s) => p === s && rot[p] % 360 === 0).length

  const swap = (a: number, b: number) => {
    const next = [...order]
    ;[next[a], next[b]] = [next[b], next[a]]
    setOrder(next)
    setSel(null)
    sfx('fx_paper_drop', 0.5)
    if (next[a] !== a && next[b] !== b) wrong()
  }

  // Ketuk satu keping lalu keping lain untuk menukar (cara lama, tetap jalan).
  const tap = (slot: number) => {
    if (solved) return
    if (sel === null) {
      setSel(slot)
      sfx('fx_paper_tap', 0.4)
    } else if (sel === slot) setSel(null)
    else swap(sel, slot)
  }

  // Slot di bawah jari, dihitung dari kotak grid.
  const slotAt = (x: number, y: number) => {
    const r = grid.current!.getBoundingClientRect()
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) return null
    const c = Math.min(COLS - 1, Math.floor(((x - r.left) / r.width) * COLS))
    const w = Math.min(ROWS - 1, Math.floor(((y - r.top) / r.height) * ROWS))
    return w * COLS + c
  }

  const down = (e: React.PointerEvent, slot: number) => {
    if (solved) return
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    drag.current = { slot, x0: e.clientX, y0: e.clientY, moved: false, over: null }
  }
  const move = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x0
    const dy = e.clientY - d.y0
    if (!d.moved && Math.hypot(dx, dy) <= DRAG_FROM) return
    if (!d.moved) {
      d.moved = true
      setHeld(d.slot)
      setSel(d.slot)
      sfx('fx_paper_tap', 0.35)
    }
    const o = offset[order[d.slot]]
    o.x.set(dx)
    o.y.set(dy)
    const at = slotAt(e.clientX, e.clientY)
    if (at !== d.over) {
      d.over = at
      setOver(at)
    }
  }
  const settle = (slot: number) => {
    const o = offset[order[slot]]
    animate(o.x, 0, SWAP)
    animate(o.y, 0, SWAP)
    setHeld(null)
    setOver(null)
  }
  const up = () => {
    const d = drag.current
    if (!d) return
    drag.current = null
    if (!d.moved) return tap(d.slot)
    settle(d.slot)
    if (d.over !== null && d.over !== d.slot) swap(d.slot, d.over)
    else setSel(d.slot) // dilepas di tempat semula: tetap terpilih, siap diputar
  }
  const cancel = () => {
    const d = drag.current
    if (!d) return
    drag.current = null
    if (d.moved) settle(d.slot)
  }

  const rotate = () => {
    if (sel === null) return
    const p = order[sel]
    setRot(rot.map((r, i) => (i === p ? r + 180 : r)))
    sfx('fx_page_flip', 0.4)
  }

  return (
    <Shell ev={ev} solved={solved} shaking={shaking}>
      <div ref={grid} className={'ticket-grid' + (solved ? ' done' : '')}>
        {order.map((p, slot) => {
          const cx = p % COLS
          const cy = Math.floor(p / COLS)
          const isHeld = held === slot
          const target = held !== null && over === slot && !isHeld
          return (
            <motion.button
              key={p}
              layout={!isHeld}
              transition={SWAP}
              animate={{
                rotate: rot[p],
                scale: isHeld ? 1.1 : sel === slot && !solved ? 1.06 : target ? 0.94 : 1,
              }}
              className={'piece' + (sel === slot && !solved ? ' sel' : '') + (isHeld ? ' held' : '') + (target ? ' target' : '')}
              onPointerDown={(e) => down(e, slot)}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={cancel}
              onClick={(e) => e.detail === 0 && tap(slot)} // keyboard
              aria-label={`potongan ${slot + 1}`}
              style={{
                x: offset[p].x,
                y: offset[p].y,
                backgroundImage: `url(${url})`,
                backgroundSize: `${COLS * 100}% ${ROWS * 100}%`,
                backgroundPosition: `${(cx / (COLS - 1)) * 100}% ${(cy / (ROWS - 1)) * 100}%`,
              }}
            />
          )
        })}
        {solved && <div className="shine" aria-hidden />}
      </div>
      <div className="tools">
        <button className="pill" disabled={sel === null || solved} onClick={rotate}>
          ↻ putar potongan
        </button>
      </div>
      <p className="react">
        {solved ? `tiket untuk ${ev.digit} orang…` : msg ?? (held !== null ? 'lepas di tempat tujuannya' : `${placed} dari ${N} potongan sudah pas · geser untuk memindah`)}
      </p>
    </Shell>
  )
}
