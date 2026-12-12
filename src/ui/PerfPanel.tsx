import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useDialog } from '../dialog'
import { goPoint, perfRead, perfReset, POINTS, type PerfRow, type PointId } from '../world/perf'
import { useTier } from '../world/tier'

// Panel `?perf`: angka langsung + ukur otomatis di 5 titik tetap (6 detik menenangkan adegan, 10 detik mengukur).
// Dimuat terpisah; pemain biasa tidak pernah mengunduhnya.

const IDS = Object.keys(POINTS) as PointId[]
const SETTLE = 6000
const MEASURE = 10000
const wait = (t: number) => new Promise((r) => setTimeout(r, t))
const k = (v: number) => (v / 1000).toFixed(0) + 'rb'
const line = (r: PerfRow, level: number) =>
  `p95 ${r.p95.toFixed(1)} ms · p50 ${r.p50.toFixed(1)} · ${r.fps.toFixed(0)} fps | calls ${r.calls[0]}–${r.calls[1]} | tris ${k(r.tris[0])}–${k(r.tris[1])} | tex ${r.textures} geo ${r.geometries} prog ${r.programs} | DPR ${r.dpr} (${r.size}) | tingkat ${level}`

const box: CSSProperties = { position: 'fixed', left: 8, bottom: 8, zIndex: 90, maxWidth: 'min(620px, 70vw)', padding: '8px 10px', borderRadius: 8, background: 'rgba(20,16,24,.82)', color: '#fff', font: '600 12px/1.45 ui-monospace, Menlo, monospace', userSelect: 'text' }
const btn: CSSProperties = { marginRight: 6, marginTop: 6, padding: '6px 10px', border: 0, borderRadius: 6, background: '#ffd166', color: '#2b1d1d', font: 'inherit' }

export default function PerfPanel() {
  const level = useTier((t) => t.level)
  const [now, setNow] = useState<PerfRow | null>(null)
  const [rows, setRows] = useState<Partial<Record<PointId, string>>>({})
  const [busy, setBusy] = useState('')
  const run = useRef(0)
  useEffect(() => {
    const id = setInterval(() => setNow(perfRead()), 500)
    return () => {
      clearInterval(id)
      run.current = -1
    }
  }, [])
  const measure = async (ids: PointId[]) => {
    const me = ++run.current
    for (const id of ids) {
      setBusy(id + ': menyiapkan…')
      goPoint(id)
      await wait(SETTLE)
      if (run.current !== me) return
      useDialog.setState({ lines: [], i: 0, done: null })
      perfReset()
      setBusy(id + ': mengukur…')
      await wait(MEASURE)
      if (run.current !== me) return
      const r = perfRead()
      setRows((o) => ({ ...o, [id]: r ? line(r, useTier.getState().level) : 'tidak ada frame' }))
    }
    setBusy('')
  }
  const text = IDS.filter((i) => rows[i]).map((i) => `${i}: ${rows[i]}`).join('\n')
  return (
    <div style={box}>
      <div>{now ? line(now, level) : 'menunggu frame…'}</div>
      {text && <pre style={{ margin: '6px 0 0', font: 'inherit', whiteSpace: 'pre-wrap' }}>{text}</pre>}
      <div>
        <button style={btn} disabled={!!busy} onClick={() => void measure(IDS)}>
          {busy || 'ukur 5 titik'}
        </button>
        {!busy &&
          IDS.map((i) => (
            <button key={i} style={btn} onClick={() => void measure([i])}>
              {i}
            </button>
          ))}
        {text && (
          <button style={btn} onClick={() => void navigator.clipboard?.writeText(text)}>
            salin
          </button>
        )}
      </div>
      <small style={{ opacity: 0.75 }}>setelah mengukur, progres tidak disimpan sampai halaman dimuat ulang</small>
    </div>
  )
}
