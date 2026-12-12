import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { cozyApi, HIDE_COUNT_MS, useCozy, type HideCat, type Tod } from '../cozy'
import { useDialog } from '../dialog'
import { useGame } from '../store'

// UI mekanik santai: pilihan waktu di bangku, panel petak umpet, tombol parkir motor.
// Semua bisa ditutup kapan saja; tidak ada hitung mundur yang tampil.

const TODS: { t: Tod; label: string; sub: string; icon: string }[] = [
  { t: 0, label: 'Pagi', sub: 'cerah & hangat', icon: '☀' },
  { t: 1, label: 'Sore', sub: 'langit jingga', icon: '🌇' },
  { t: 2, label: 'Malam', sub: 'bintang & kunang-kunang', icon: '☾' },
]

export function TodPicker() {
  const open = useCozy((s) => s.picker)
  const tod = useGame((s) => s.tod)
  const talk = useDialog((s) => s.lines.length > 0)
  if (!open || talk) return null
  return (
    <motion.div className="cat-menu cozy-pick" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} role="dialog" aria-label="pilih waktu">
      <div className="cm-head">
        <b>Bangku Jembatan</b>
        <small>mau lihat desa waktu apa?</small>
        <button className="cm-x" onClick={() => useCozy.setState({ picker: false })} aria-label="tutup">
          ×
        </button>
      </div>
      <div className="cm-acts">
        {TODS.map((o) => (
          <button key={o.t} className={tod === o.t ? 'on' : ''} aria-pressed={tod === o.t} onClick={() => cozyApi.pickTod(o.t)}>
            {o.icon} {o.label}
            <small>{o.sub}</small>
          </button>
        ))}
      </div>
    </motion.div>
  )
}

const NAME: Record<HideCat, string> = { choco: 'Choco', cotton: 'Cotton' }
export function HideHud() {
  const h = useCozy((s) => s.hide)
  const talk = useDialog((s) => s.lines.length > 0)
  const [, tick] = useState(0)
  // render ulang tiap hitungan selama "tutup mata" (1…10), lalu berhenti
  const left = h ? h.counting - performance.now() : 0
  const num = Math.min(10, Math.max(1, Math.floor((HIDE_COUNT_MS - left) / (HIDE_COUNT_MS / 10)) + 1))
  useEffect(() => {
    if (!h || left <= 0) return
    const id = setTimeout(() => tick((v) => v + 1), Math.min(left + 30, HIDE_COUNT_MS / 10))
    return () => clearTimeout(id)
  })
  if (!h || talk) return null
  const counting = left > 0
  return (
    <>
    {counting && (
      <div className="cozy-eyes" aria-hidden>
        {num}
      </div>
    )}
    <motion.div className="ch-hud cozy-hide" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} role="status">
      <div className="ch-top">
        <b>Petak Umpet</b>
        <span className="ch-count">
          {(['choco', 'cotton'] as HideCat[]).map((c) => (
            <em key={c} className={h.found[c] ? 'got' : ''}>
              {h.found[c] ? '♥' : '…'} {NAME[c]}
            </em>
          ))}
        </span>
      </div>
      <div className="ch-hint">{counting ? 'tutup mata dulu… Choco & Cotton sedang sembunyi' : 'cari semak yang bergoyang & ujung telinga · Choco suka bangunan, Cotton suka bunga'}</div>
      <div className="cozy-row">
        <button className="ch-stop" disabled={counting || h.calls <= 0} onClick={() => cozyApi.call()}>
          {h.calls > 0 ? `panggil · ${h.calls}` : 'sudah dipanggil 3×'}
        </button>
        <button className="ch-stop" onClick={() => cozyApi.stopHide()}>
          selesai
        </button>
      </div>
    </motion.div>
    </>
  )
}

export function RideChip() {
  const ride = useCozy((s) => s.ride)
  const talk = useDialog((s) => s.lines.length > 0)
  if (!ride || talk) return null
  return (
    <motion.button className="cozy-park" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} onClick={() => cozyApi.park()}>
      🛵 turun dari motor
    </motion.button>
  )
}
