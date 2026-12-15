import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { answerPrompt, checkCloud, CLOUD_ON, importSave, linkCode, localAge, showCode, useCloud } from '../cloud'
import { useDialog } from '../dialog'
import { dayKey } from '../rng'
import { backups, describe, encodeSave, hasProgress, parseSave, SaveError, takeSave, type Save } from '../save'
import { setPaused, usePause, type PausePage } from '../settings'
import { useGame } from '../store'
import { Icon } from './icons'
import './save.css'

// Simpanan progres: bagian di Pengaturan, halaman Ekspor / Impor / Pakai kode lain,
// dan pertanyaan "ada dua simpanan" saat cloud dan perangkat ini berbeda.

const go = (page: PausePage) => usePause.setState({ page })
const errText = (e: unknown) => (e instanceof SaveError ? e.message : 'belum berhasil: penyimpanan browser penuh atau dikunci. progresmu yang sekarang tidak berubah.')

function ago(ms: number | null) {
  if (ms === null) return 'waktunya tidak tercatat'
  const m = Math.floor(ms / 60000)
  if (m < 1) return 'baru saja'
  if (m < 60) return `${m} menit lalu`
  if (m < 1440) return `${Math.floor(m / 60)} jam lalu`
  return `${Math.floor(m / 1440)} hari lalu`
}
const when = (at: number) => new Date(at).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

async function copyText(text: string, box?: HTMLTextAreaElement | null) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // tanpa izin clipboard (mis. http biasa): pilih isi kotaknya lalu salin cara lama
    if (!box) return false
    box.focus()
    box.select()
    return document.execCommand('copy')
  }
}
function CopyButton({ text, label, box, className }: { text: string; label: string; box?: React.RefObject<HTMLTextAreaElement | null>; className: string }) {
  const [state, setState] = useState<'' | 'ok' | 'no'>('')
  useEffect(() => {
    if (!state) return
    const t = setTimeout(() => setState(''), 2200)
    return () => clearTimeout(t)
  }, [state])
  return (
    <button className={className} onClick={async () => setState((await copyText(text, box?.current)) ? 'ok' : 'no')}>
      <Icon name={state === 'ok' ? 'check' : 'copy'} size={18} /> <span aria-live="polite">{state === 'ok' ? 'tersalin' : state === 'no' ? 'salin manual, ya' : label}</span>
    </button>
  )
}

function Facts({ title, sub, save, mark }: { title: string; sub: string; save: Save; mark?: string }) {
  return (
    <div className="sv-facts">
      <b>
        {title} {mark && <em>{mark}</em>}
      </b>
      <small>{sub}</small>
      <dl>
        {describe(save).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

// ---------------------------------------------------------------- bagian di Pengaturan
export function SaveSection() {
  const { code, status, okAt, prompt } = useCloud()
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((v) => v + 1), 20000)
    return () => clearInterval(id)
  }, [])
  const line = {
    idle: 'menunggu progres pertama',
    sync: 'menyimpan ke cloud…',
    ok: `tersimpan di cloud · ${ago(Date.now() - okAt)}`,
    offline: 'cloud belum terhubung. progres aman di perangkat ini, nanti dikirim sendiri.',
    error: 'cloud sedang bermasalah. progres aman di perangkat ini, nanti dicoba lagi.',
    conflict: 'ada dua simpanan yang berbeda, perlu kamu pilih.',
  }[status]
  return (
    <section className="sv">
      <h3>Simpanan progres</h3>
      {CLOUD_ON && (
        <div className="sv-cloud">
          {code ? (
            <>
              <div className="sv-code">
                <span>
                  <small>Kode cloud kamu</small>
                  <b>{showCode(code)}</b>
                </span>
                <CopyButton className="sv-mini" text={showCode(code)} label="salin" />
              </div>
              <p className={'sv-line ' + status} role="status">
                <Icon name={status === 'ok' ? 'check' : 'cloud'} size={17} /> {line}
              </p>
              {status === 'conflict' && !prompt && (
                <button className="sv-mini" onClick={() => void checkCloud()}>
                  pilih sekarang
                </button>
              )}
              <p className="sv-hint">Catat kode ini di tempat aman. Siapa pun yang punya kodenya bisa membuka progres ini.</p>
            </>
          ) : (
            <p className="sv-line">
              <Icon name="cloud" size={17} /> kode cloud dibuat otomatis begitu kamu mulai bermain.
            </p>
          )}
          <button className="sv-mini" onClick={() => go('link')}>
            <Icon name="key" size={17} /> pakai kode dari perangkat lain
          </button>
        </div>
      )}
      <div className="sv-two">
        <button className="btn-wood" onClick={() => go('export')}>
          <Icon name="download" size={19} /> Ekspor
        </button>
        <button className="btn-wood" onClick={() => go('import')}>
          <Icon name="upload" size={19} /> Impor
        </button>
      </div>
      {!CLOUD_ON && <p className="sv-hint">Progres tersimpan di browser ini saja. Ekspor sesekali supaya tetap aman kalau data browser terhapus.</p>}
    </section>
  )
}

// ---------------------------------------------------------------- ekspor
export function ExportPage({ onBack }: { onBack: () => void }) {
  const [save] = useState(takeSave)
  const [text] = useState(() => encodeSave(save))
  const [done, setDone] = useState(false)
  const box = useRef<HTMLTextAreaElement>(null)
  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(save, null, 1)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `desa-kecil-${dayKey()}.json`
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
    setDone(true)
  }
  return (
    <>
      <h2 className="paper-title">Ekspor progres</h2>
      <p className="paper-sub">simpan filenya, atau salin kodenya ke catatan / chat</p>
      <button className="btn-wood primary" onClick={download}>
        <Icon name={done ? 'check' : 'download'} size={19} /> {done ? 'File diunduh · unduh lagi' : 'Unduh file simpanan'}
      </button>
      <label className="sv-label" htmlFor="sv-out">
        Kode simpanan
      </label>
      <textarea id="sv-out" ref={box} className="sv-text" readOnly value={text} onFocus={(e) => e.currentTarget.select()} />
      <CopyButton className="btn-wood" text={text} label="Salin kode" box={box} />
      <p className="sv-hint">Isinya semua progres: cerita, arcade, buku ikan, misi & hari main, pesanan, koleksi, bond, kebun & lapak bunga, dan pengaturan.</p>
      <Back onBack={onBack} />
    </>
  )
}
const Back = ({ onBack }: { onBack: () => void }) => (
  <button className="btn-wood ghost" onClick={onBack}>
    <Icon name="back" size={18} /> kembali
  </button>
)

// ---------------------------------------------------------------- impor
export function ImportPage({ onBack }: { onBack: () => void }) {
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const [next, setNext] = useState<Save | null>(null)
  const [old] = useState(backups)
  const now = takeSave()
  const check = (t: string) => {
    try {
      setNext(parseSave(t))
      setErr('')
    } catch (e) {
      setErr(errText(e))
    }
  }
  if (next)
    return (
      <>
        <h2 className="paper-title">Ganti progres?</h2>
        <p className="paper-sub">progres di perangkat ini akan diganti seluruhnya</p>
        <div className="sv-pair">
          <Facts title="Sekarang" sub="di perangkat ini" save={now} />
          <Facts title="Simpanan" sub={`dibuat ${when(next.at)}`} save={next} />
        </div>
        {hasProgress(now) && <p className="sv-hint">Progres yang sekarang disimpan dulu sebagai cadangan di perangkat ini.</p>}
        {err && (
          <p className="sv-err" role="alert">
            {err}
          </p>
        )}
        <button
          className="btn-wood primary"
          onClick={() => {
            try {
              importSave(next)
            } catch (e) {
              setErr(errText(e))
            }
          }}
        >
          Ya, pakai simpanan ini
        </button>
        <button className="btn-wood" onClick={() => setNext(null)}>
          Batal, jangan diganti
        </button>
      </>
    )
  return (
    <>
      <h2 className="paper-title">Impor progres</h2>
      <p className="paper-sub">kamu akan ditanya dulu sebelum ada yang diganti</p>
      <label className="btn-wood primary sv-file">
        <Icon name="upload" size={19} /> Pilih file simpanan
        <input
          type="file"
          accept=".json,application/json,text/plain"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = '' // file yang sama bisa dipilih lagi
            if (!f) return
            if (f.size > 1_000_000) return setErr('filenya terlalu besar, sepertinya bukan simpanan.')
            f.text().then(check, () => setErr('file ini tidak bisa dibaca.'))
          }}
        />
      </label>
      <label className="sv-label" htmlFor="sv-in">
        atau tempel kode simpanan
      </label>
      <textarea id="sv-in" className="sv-text" value={text} placeholder="DESA1.…" autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => setText(e.target.value)} />
      {err && (
        <p className="sv-err" role="alert">
          {err}
        </p>
      )}
      <button className="btn-wood" disabled={!text.trim()} onClick={() => check(text)}>
        Periksa kode
      </button>
      {old.length > 0 && (
        <div className="sv-old">
          <span className="sv-label">Cadangan otomatis di perangkat ini</span>
          {old.map((s) => (
            <button key={s.at} className="sv-mini" onClick={() => setNext(s)}>
              <Icon name="refresh" size={17} /> {when(s.at)}
            </button>
          ))}
        </div>
      )}
      <Back onBack={onBack} />
    </>
  )
}

// ---------------------------------------------------------------- pakai kode dari perangkat lain
export function LinkPage({ onBack }: { onBack: () => void }) {
  const [v, setV] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setErr('')
        try {
          await linkCode(v)
          onBack()
        } catch (x) {
          setErr(errText(x))
        }
        setBusy(false)
      }}
    >
      <h2 className="paper-title">Pakai kode cloud</h2>
      <p className="paper-sub">lihat kodenya di Pengaturan pada perangkat yang lama</p>
      <label className="sv-label" htmlFor="sv-code">
        Kode cloud
      </label>
      <input id="sv-code" className="sv-input" value={v} onChange={(e) => setV(e.target.value)} placeholder="XXXX-XXXX-XXXX-XXXX" maxLength={24} autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false} />
      {err && (
        <p className="sv-err" role="alert">
          {err}
        </p>
      )}
      <button className="btn-wood primary" type="submit" disabled={busy || !v.trim()}>
        {busy ? 'mencari…' : 'Buka simpanan'}
      </button>
      <Back onBack={onBack} />
    </form>
  )
}

// ---------------------------------------------------------------- cloud vs perangkat ini
// Tidak memotong film, finale, dialog, atau minigame: menunggu sampai pemain bebas.
const CALM = new Set(['start', 'end', 'world', 'interior'])
export function CloudAsk({ hold }: { hold: boolean }) {
  const prompt = useCloud((c) => c.prompt)
  const calm = useGame((s) => CALM.has(s.phase))
  const talk = useDialog((d) => d.lines.length > 0)
  const [err, setErr] = useState('')
  const on = !!prompt && (prompt.link || (calm && !hold && !talk))
  useEffect(() => {
    useCloud.setState({ shown: on })
    if (on) setPaused(true)
    setErr('')
  }, [on])
  const answer = (a: 'cloud' | 'local' | 'later') => {
    try {
      answerPrompt(a)
      if (a !== 'cloud') setPaused(false)
    } catch (e) {
      setErr(errText(e))
    }
  }
  const age = localAge()
  const cloudNewer = prompt ? age === null || prompt.doc.age < age : false
  return (
    <AnimatePresence>
      {on && prompt && (
        <motion.div className="pause-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          <motion.div className="paper-panel pause-panel wide" role="dialog" aria-modal="true" aria-label="pilih simpanan" initial={{ scale: 0.94, y: 14 }} animate={{ scale: 1, y: 0 }}>
            <h2 className="paper-title">Ada dua simpanan</h2>
            <p className="paper-sub">progres di cloud dan di perangkat ini berbeda. mau lanjut yang mana?</p>
            <div className="sv-pair">
              <div>
                <Facts title="Cloud" sub={ago(prompt.doc.age)} save={prompt.doc.save} mark={cloudNewer ? 'terbaru' : undefined} />
                <button className={'btn-wood' + (cloudNewer ? ' primary' : '')} onClick={() => answer('cloud')}>
                  Pakai cloud
                </button>
              </div>
              <div>
                <Facts title="Perangkat ini" sub={ago(age)} save={takeSave()} mark={cloudNewer ? undefined : 'terbaru'} />
                <button className={'btn-wood' + (cloudNewer ? '' : ' primary')} onClick={() => answer('local')}>
                  Pakai perangkat ini
                </button>
              </div>
            </div>
            {err && (
              <p className="sv-err" role="alert">
                {err}
              </p>
            )}
            <p className="sv-hint">Yang tidak dipilih tetap disimpan sebagai cadangan di perangkat ini (Pengaturan › Impor).</p>
            <button className="btn-wood ghost" onClick={() => answer('later')}>
              {prompt.link ? 'batal' : 'nanti saja'}
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
