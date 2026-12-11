import { useEffect, useRef, useState } from 'react'
import { earn } from '../stickers'
import { PHOTOBOOTH } from '../content'
import { sfx } from '../sfx'
import { BOND_GIFTS, giftOpen, type PoseId } from '../bond'
import { progress } from '../daily'
import { useGame } from '../store'
import { drawPose, POSE_TIP } from './boothPose'

// Kamera depan → 3 jepretan dengan hitung mundur → photo strip yang bisa disimpan/dibagikan.
const SHOTS = 3
const FRAMES = [
  { id: 'pink', bg: '#ffd6e0', ink: '#b8325a' },
  { id: 'mint', bg: '#d4f5e4', ink: '#2c7a55' },
  { id: 'night', bg: '#2b2350', ink: '#ffd166' },
] as const
type FrameId = (typeof FRAMES)[number]['id']

function heart(c: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
  const map = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...']
  c.fillStyle = color
  map.forEach((row, j) => [...row].forEach((ch, i) => ch === 'X' && c.fillRect(x + i * s, y + j * s, s, s)))
}

// Susun foto jadi strip vertikal.
function compose(shots: HTMLCanvasElement[], frameId: FrameId, pose: PoseId | null) {
  const f = FRAMES.find((x) => x.id === frameId)!
  const PW = 540
  const PH = 405
  const M = 30
  const TOP = 120
  const BOTTOM = 130
  const c = document.createElement('canvas')
  c.width = PW + M * 2
  c.height = TOP + shots.length * (PH + M) + BOTTOM - M
  const x = c.getContext('2d')!
  x.fillStyle = f.bg
  x.fillRect(0, 0, c.width, c.height)
  x.fillStyle = f.ink
  x.textAlign = 'center'
  x.font = '700 40px "Baloo 2", system-ui, sans-serif'
  x.fillText(PHOTOBOOTH.title, c.width / 2, 76)
  shots.forEach((s, i) => {
    const y = TOP + i * (PH + M)
    x.fillStyle = '#ffffff'
    x.fillRect(M - 6, y - 6, PW + 12, PH + 12)
    // potong tengah supaya rasio 4:3
    const sr = s.width / s.height
    const tr = PW / PH
    let sx = 0
    let sy = 0
    let sw = s.width
    let sh = s.height
    if (sr > tr) {
      sw = s.height * tr
      sx = (s.width - sw) / 2
    } else {
      sh = s.width / tr
      sy = (s.height - sh) / 2
    }
    x.drawImage(s, sx, sy, sw, sh, M, y, PW, PH)
    if (pose) drawPose(x, pose, M, y, PW, PH)
  })
  const fy = c.height - BOTTOM + 30
  heart(x, M + 6, fy, 7, f.ink)
  heart(x, c.width - M - 55, fy, 7, f.ink)
  x.fillStyle = f.ink
  x.font = '700 30px "Baloo 2", system-ui, sans-serif'
  x.fillText(PHOTOBOOTH.footer, c.width / 2, fy + 20)
  x.font = '400 24px "Baloo 2", system-ui, sans-serif'
  x.fillText(new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }), c.width / 2, fy + 56)
  return c
}

function snapshot(v: HTMLVideoElement) {
  const c = document.createElement('canvas')
  c.width = v.videoWidth
  c.height = v.videoHeight
  const x = c.getContext('2d')!
  // cermin, sama seperti pratinjau
  x.translate(c.width, 0)
  x.scale(-1, 1)
  x.drawImage(v, 0, 0)
  return c
}

function fileToCanvas(file: File) {
  return new Promise<HTMLCanvasElement>((res, rej) => {
    const img = new Image()
    img.onload = () => {
      const c = document.createElement('canvas')
      const k = Math.min(1, 1200 / Math.max(img.width, img.height))
      c.width = img.width * k
      c.height = img.height * k
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(img.src)
      res(c)
    }
    img.onerror = rej
    img.src = URL.createObjectURL(file)
  })
}

export default function Photobooth() {
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const [state, setState] = useState<'idle' | 'live' | 'shooting' | 'done' | 'denied'>('idle')
  const [count, setCount] = useState<number | null>(null)
  const [taken, setTaken] = useState<string[]>([])
  const [frame, setFrame] = useState<FrameId>('pink')
  const [strip, setStrip] = useState<{ url: string; blob: Blob | null } | null>(null)
  const shots = useRef<HTMLCanvasElement[]>([])
  const [flash, setFlash] = useState(false)
  // pose kucing (hadiah bond level 2 & 4)
  const max = useGame((s) => s.bondMax)
  const [pose, setPose] = useState<PoseId | null>(null)
  const guide = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = guide.current
    const x = c?.getContext('2d')
    if (!c || !x) return
    x.clearRect(0, 0, c.width, c.height)
    if (pose) drawPose(x, pose, 0, 0, c.width, c.height)
  }, [pose, state])

  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
  }
  useEffect(() => stop, [])

  const startCam = async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false })
      stream.current = s
      setState('live')
      requestAnimationFrame(() => {
        if (video.current) {
          video.current.srcObject = s
          video.current.play().catch(() => {})
        }
      })
    } catch {
      setState('denied')
    }
  }

  const finish = (list: HTMLCanvasElement[], f: FrameId, p = pose) => {
    const c = compose(list, f, p)
    c.toBlob((b) => setStrip({ url: c.toDataURL('image/jpeg', 0.9), blob: b }), 'image/jpeg', 0.9)
    setState('done')
    setTimeout(() => earn('booth'), 800)
  }

  const shoot = async () => {
    if (!video.current) return
    setState('shooting')
    shots.current = []
    setTaken([])
    for (let i = 0; i < SHOTS; i++) {
      for (let n = 3; n > 0; n--) {
        setCount(n)
        sfx('fx_ting_1.0', 0.3)
        await new Promise((r) => setTimeout(r, 800))
      }
      setCount(null)
      const s = snapshot(video.current)
      shots.current.push(s)
      setTaken((t) => [...t, s.toDataURL('image/jpeg', 0.6)])
      setFlash(true)
      sfx('fx_pop', 0.6)
      await new Promise((r) => setTimeout(r, 180))
      setFlash(false)
      await new Promise((r) => setTimeout(r, 450))
    }
    stop()
    finish(shots.current, frame)
    progress('foto')
  }

  const fromFiles = async (files: FileList | null) => {
    if (!files?.length) return
    const list = await Promise.all([...files].slice(0, SHOTS).map(fileToCanvas))
    while (list.length < SHOTS) list.push(list[list.length - 1])
    shots.current = list
    finish(list, frame)
    progress('foto')
  }

  const reframe = (f: FrameId) => {
    setFrame(f)
    if (state === 'done' && shots.current.length) finish(shots.current, f)
  }

  const repose = (p: PoseId | null) => {
    setPose(p)
    if (state === 'done' && shots.current.length) finish(shots.current, frame, p)
  }

  const share = async () => {
    if (!strip?.blob) return
    const file = new File([strip.blob], 'photobooth.jpg', { type: 'image/jpeg' })
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: PHOTOBOOTH.title })
      } catch {
        /* dibatalkan */
      }
    } else {
      const a = document.createElement('a')
      a.href = strip.url
      a.download = 'photobooth.jpg'
      a.click()
    }
  }

  const again = () => {
    setStrip(null)
    setTaken([])
    shots.current = []
    startCam()
  }

  return (
    <div className="booth">
      <div className="booth-frames" role="radiogroup" aria-label="warna bingkai">
        {FRAMES.map((f) => (
          <button key={f.id} role="radio" aria-checked={frame === f.id} className={'swatch' + (frame === f.id ? ' on' : '')} style={{ background: f.bg, borderColor: f.ink }} onClick={() => reframe(f.id)} aria-label={f.id} />
        ))}
      </div>

      <div className="booth-poses" role="radiogroup" aria-label="pose">
        <button role="radio" aria-checked={!pose} className={pose ? '' : 'on'} disabled={state === 'shooting'} onClick={() => repose(null)}>
          polos
        </button>
        {BOND_GIFTS.filter((g) => g.kind === 'pose').map((g) => {
          const open = giftOpen(g, max)
          return (
            <button key={g.id} role="radio" aria-checked={pose === g.id} className={pose === g.id ? 'on' : ''} disabled={!open || state === 'shooting'} onClick={() => repose(g.id as PoseId)}>
              {open ? g.name : `🔒 ${g.cat === 'choco' ? 'Choco' : 'Cotton'} ${g.lvl}♥`}
            </button>
          )
        })}
      </div>
      {pose && state !== 'done' && <p className="booth-tip">{POSE_TIP[pose]}</p>}

      {state === 'done' && strip ? (
        <>
          <img className="booth-strip" src={strip.url} alt="photo strip" />
          <div className="booth-actions">
            <button className="px-btn primary" onClick={share}>
              simpan / bagikan
            </button>
            <button className="px-btn" onClick={again}>
              foto lagi
            </button>
          </div>
        </>
      ) : state === 'idle' || state === 'denied' ? (
        <div className="booth-intro">
          <p className="booth-title">{PHOTOBOOTH.title}</p>
          {state === 'denied' ? <p>kameranya belum diizinkan. boleh pilih 3 foto dari galeri aja.</p> : <p>siapkan gaya terbaikmu. ada hitung mundur 3 detik sebelum tiap jepretan.</p>}
          {state === 'idle' && (
            <button className="px-btn primary" onClick={startCam}>
              nyalakan kamera
            </button>
          )}
          <label className="px-btn">
            pilih dari galeri
            <input type="file" accept="image/*" multiple hidden onChange={(e) => fromFiles(e.target.files)} />
          </label>
        </div>
      ) : (
        <>
          <div className="booth-view">
            <video ref={video} playsInline muted />
            <canvas ref={guide} width={540} height={405} className="booth-guide" aria-hidden />
            {count && <b className="booth-count">{count}</b>}
            {flash && <i className="booth-flash" />}
          </div>
          <div className="booth-thumbs">
            {Array.from({ length: SHOTS }, (_, i) => (
              <span key={i}>{taken[i] && <img src={taken[i]} alt="" />}</span>
            ))}
          </div>
          <div className="booth-actions">
            <button className="px-btn primary" onClick={shoot} disabled={state === 'shooting'}>
              {state === 'shooting' ? 'cekrek…' : 'mulai jepret'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
