import { motion } from 'motion/react'
import { festApi, festReady, MAX_LANTERNS, useFest } from '../festival'
import { useDialog } from '../dialog'
import { useGame } from '../store'
import { spotOf, walkTo } from '../world/nav'

// UI Fase 4: panel malam Festival Lentera + pengingat kecil saat festival siap. Semua bisa ditutup kapan saja.

export function FestivalHud() {
  const f = useFest()
  const talk = useDialog((s) => s.lines.length > 0)
  if (!f.on || talk) return null
  const open = (game: 'motif' | 'untai') => {
    useFest.setState({ game })
    useGame.getState().show('festival')
  }
  return (
    <motion.div className="ch-hud fest-hud" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} role="status">
      <div className="ch-top">
        <b>🏮 Malam Festival Lentera</b>
        <span className="ch-count">
          <em className={f.lanterns ? 'got' : ''}>
            {f.lanterns}/{MAX_LANTERNS} lentera
          </em>
        </span>
      </div>
      <div className="ch-hint">lepas lentera, main santai, atau duduk saja bareng Choco & Cotton · tidak ada waktu</div>
      <div className="cozy-row">
        <button className="ch-stop" disabled={f.lanterns >= MAX_LANTERNS} onClick={() => festApi.release()}>
          lepas lentera
        </button>
        <button className="ch-stop" onClick={() => open('motif')}>
          {f.played.motif ? '✓ ' : ''}pasangkan motif
        </button>
        <button className="ch-stop" onClick={() => open('untai')}>
          {f.played.untai ? '✓ ' : ''}untaian lentera
        </button>
        <button className="ch-stop" onClick={() => festApi.end()}>
          selesai
        </button>
      </div>
    </motion.div>
  )
}

export function FestivalChip() {
  const ready = useGame((g) => festReady(g))
  const on = useFest((f) => f.on)
  const talk = useDialog((s) => s.lines.length > 0)
  if (!ready || on || talk) return null
  return (
    <motion.button
      className="cozy-park fest-chip"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      onClick={() => {
        const s = spotOf('festival')
        walkTo(s.stand[0], s.stand[1], 'festival')
      }}
    >
      🏮 festival lentera siap · ke Pantai Selatan
    </motion.button>
  )
}
