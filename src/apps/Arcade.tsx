import { useEffect, useRef, useState } from 'react'
import { ARCADE } from '../content'
import { sfx } from '../sfx'
import { setIntensity, snd } from '../audio'
import { earn, earnExtra } from '../stickers'
import { ensureDaily, progress } from '../daily'
import { ARC0, useGame } from '../store'
import { gameNow } from '../settings'

// Tangkap Hati: geser keranjang, tangkap hati (+1) dan bintang (+3), hindari awan petir (-1 nyawa).
const W = 320
const H = 440
const GAME = 'tangkap'
// Tanpa akhir: main sampai nyawa habis. Tiap ARCADE.seconds (30 detik) naik satu level: jatuhan lebih
// cepat, lebih rapat, petir lebih sering. Petir = -1 nyawa; MISS_MAX hati beruntun terlewat = -1 nyawa.
const LIVES = 3
const MISS_MAX = 5
const speedOf = (lv: number) => 1 + lv * 0.2 // tanpa batas atas: selalu ada titik menyerahnya
const rateOf = (lv: number) => 1 + Math.min(12, lv) * 0.16
const stormOf = (lv: number) => Math.min(0.34, 0.1 + lv * 0.025)

type Kind = 'heart' | 'star' | 'storm'
interface Drop {
  x: number
  y: number
  v: number
  kind: Kind
  wob: number
}

function drawHeart(c: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
  // hati pixel 7×6
  const map = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...']
  c.fillStyle = color
  map.forEach((row, j) => [...row].forEach((ch, i) => ch === 'X' && c.fillRect(x + (i - 3.5) * s, y + (j - 3) * s, s, s)))
}
function drawStar(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  const map = ['...X...', '..XXX..', 'XXXXXXX', '.XXXXX.', '.XX.XX.', 'X.....X']
  c.fillStyle = '#ffd166'
  map.forEach((row, j) => [...row].forEach((ch, i) => ch === 'X' && c.fillRect(x + (i - 3.5) * s, y + (j - 3) * s, s, s)))
}
function drawStorm(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  const map = ['..XXX...', '.XXXXXX.', 'XXXXXXXX', '.XXXXXX.']
  c.fillStyle = '#6b6f88'
  map.forEach((row, j) => [...row].forEach((ch, i) => ch === 'X' && c.fillRect(x + (i - 4) * s, y + (j - 3) * s, s, s)))
  c.fillStyle = '#ffd166'
  c.fillRect(x - s * 0.5, y + s, s, s * 2)
  c.fillRect(x + s * 0.5, y + s * 2.5, s, s * 2)
}

// Tangkap Hati v2: combo (pengali), fever, power-up, kesulitan naik.
type Power = 'magnet' | 'slow' | 'gold'
interface Fx {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  color: string
}
function drawPower(c: CanvasRenderingContext2D, x: number, y: number, kind: Power, now: number) {
  const pulse = 1 + Math.sin(now / 120) * 0.12
  c.save()
  c.translate(x, y)
  c.scale(pulse, pulse)
  c.fillStyle = 'rgba(255,255,255,0.25)'
  c.beginPath()
  c.arc(0, 0, 16, 0, Math.PI * 2)
  c.fill()
  if (kind === 'gold') drawHeart(c, 0, 0, 4, '#ffd166')
  else {
    c.font = '700 20px "Pixelify Sans", monospace'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = '#fff'
    c.fillText(kind === 'magnet' ? 'U' : '⧗', 0, 1)
  }
  c.restore()
}

export default function Arcade() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [mode, setMode] = useState<'ready' | 'play' | 'over'>('ready')
  const [score, setScore] = useState(0)
  const [lives, setLives] = useState(LIVES)
  const [level, setLevel] = useState(1)
  const [combo, setCombo] = useState(0)
  const [maxCombo, setMaxCombo] = useState(0)
  const [fever, setFever] = useState(false)
  const [record, setRecord] = useState(false)
  const rec = useGame((g) => g.arcade[GAME] ?? ARC0)
  const daily = useGame((g) => g.daily)
  const mission = daily.ids.includes('arcade') ? daily : null
  const missionDone = !!mission?.done.includes('arcade')
  const basket = useRef(W / 2)
  const keys = useRef({ l: false, r: false })

  useEffect(() => {
    const c = canvas.current!.getContext('2d')!
    const dpr = Math.min(devicePixelRatio, 2)
    canvas.current!.width = W * dpr
    canvas.current!.height = H * dpr
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    c.imageSmoothingEnabled = false
    const drops: (Drop & { power?: Power })[] = []
    const fx: Fx[] = []
    let raf = 0
    let last = gameNow()
    let spawn = 0
    let t = 0
    let s = 0
    let flash = 0
    let shake = 0
    let streak = 0
    let bestStreak = 0
    let feverT = 0
    let magnetT = 0
    let slowT = 0
    let squash = 0
    let feverSeen = false
    let life = LIVES
    let lv = 0
    let missRow = 0
    let ended = mode !== 'play'
    // satu ronde dicatat tepat sekali: nyawa habis, atau jendela ditutup / diulang di tengah main
    const record = () => {
      if (ended) return false
      ended = true
      ensureDaily() // ronde yang melewati jam 00:00 dinilai dengan target hari yang baru
      const g = useGame.getState()
      const newRec = g.recordArcade(GAME, { score: s, combo: bestStreak, level: lv + 1 })
      if (s >= 60) earn('arcade30')
      if (lv + 1 >= 5) earnExtra('arc5')
      if (g.daily.beat ? s > g.daily.beat : life <= 0) progress('arcade')
      return newRec
    }
    const hurt = (x: number, y: number, txt: string) => {
      life--
      missRow = 0
      streak = 0
      flash = 0.3
      shake = 0.3
      setLives(life)
      setCombo(0)
      pops.push({ x, y, txt, life: 0.9, color: '#ff8a8a' })
      snd.bad()
    }
    // hanya di mode dev: bot tes membaca keadaan & menggerakkan keranjang lewat pointer sungguhan
    if (import.meta.env.DEV) Object.assign(window, { __arcade: { drops, state: () => ({ t, s, life, lv, missRow, streak, mode, speed: speedOf(lv) }), skip: (sec: number) => (t += sec) } })
    const pops: { x: number; y: number; txt: string; life: number; color: string }[] = []
    const stars = Array.from({ length: 30 }, (_, i) => [(i * 97) % W, (i * 53) % (H - 80), (i % 3) + 1])
    const mult = () => Math.min(5, 1 + Math.floor(streak / 4)) * (feverT > 0 ? 2 : 1)
    const sparkle = (x: number, y: number, color: string, n = 10) => {
      for (let k = 0; k < n; k++) {
        const a = Math.random() * Math.PI * 2
        const sp = 60 + Math.random() * 120
        fx.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: 0.6, color })
      }
    }

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      // setelah nyawa habis masih bisa ada beberapa frame sebelum layar hasil dipasang: jangan diproses lagi
      const playing = mode === 'play' && !ended
      if (playing) {
        t += dt
        feverT = Math.max(0, feverT - dt)
        magnetT = Math.max(0, magnetT - dt)
        slowT = Math.max(0, slowT - dt)
        if (keys.current.l) basket.current -= 340 * dt
        if (keys.current.r) basket.current += 340 * dt
        basket.current = Math.max(30, Math.min(W - 30, basket.current))
        spawn -= dt
        // naik level tiap 30 detik
        const now30 = Math.floor(t / ARCADE.seconds)
        if (now30 > lv) {
          lv = now30
          setLevel(lv + 1)
          pops.push({ x: W / 2, y: H / 2, txt: `LEVEL ${lv + 1}`, life: 1.4, color: '#b8f2c9' })
          sfx('fx_chime', 0.5)
        }
        const speedUp = speedOf(lv)
        if (spawn <= 0) {
          const r = Math.random()
          const stormP = stormOf(lv)
          const d: Drop & { power?: Power } = { x: 20 + Math.random() * (W - 40), y: -20, v: (80 + Math.random() * 60) * speedUp, kind: 'heart', wob: Math.random() * 6 }
          if (feverT <= 0 && r < stormP) d.kind = 'storm'
          else if (r < stormP + 0.1) d.kind = 'star'
          else if (r < stormP + 0.135) d.power = (['magnet', 'slow', 'gold'] as Power[])[Math.floor(Math.random() * 3)]
          drops.push(d)
          spawn = (feverT > 0 ? 0.28 : 0.48) / rateOf(lv)
        }
        const bx = basket.current
        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i]
          // jam pasir: semua jatuhan melambat
          d.y += d.v * dt * (slowT > 0 ? 0.45 : 1)
          d.wob += dt * 3
          // magnet: hati & bintang tertarik ke keranjang
          if (magnetT > 0 && d.kind !== 'storm' && d.y > H * 0.25) d.x += (bx - d.x) * Math.min(1, dt * 4)
          if (d.y > H - 74 && d.y < H - 44 && Math.abs(d.x - bx) < 42) {
            if (d.power) {
              if (d.power === 'magnet') magnetT = 5
              else if (d.power === 'slow') slowT = 5
              const g = d.power === 'gold' ? 10 * mult() : 0
              s += g
              if (d.power === 'gold' && life < LIVES) setLives(++life)
              pops.push({ x: d.x, y: d.y - 10, txt: d.power === 'magnet' ? 'MAGNET!' : d.power === 'slow' ? 'PELAN…' : `+${g}`, life: 1, color: '#ffd166' })
              sparkle(d.x, d.y, '#ffd166', 16)
              sfx('fx_chime', 0.4)
            } else if (d.kind === 'storm') {
              s = Math.max(0, s - 3)
              sfx('fx_paper_drop', 0.5)
              hurt(d.x, d.y - 10, '-1 nyawa')
            } else {
              streak++
              missRow = 0
              bestStreak = Math.max(bestStreak, streak)
              const m = mult()
              const gain = (d.kind === 'heart' ? 1 : 3) * m
              s += gain
              squash = 0.15
              pops.push({ x: d.x, y: d.y - 10, txt: m > 1 ? `+${gain} ×${m}` : `+${gain}`, life: 0.8, color: '#fff' })
              sparkle(d.x, d.y, d.kind === 'heart' ? '#ff6f91' : '#ffd166')
              sfx('fx_ting_1.26', 0.22 + Math.min(0.2, streak * 0.015))
              snd.combo(streak)
              // fever: combo 12 → 6 detik semua dobel, tanpa petir
              if (streak > 0 && streak % 12 === 0) {
                feverT = 6
                if (!feverSeen) {
                  feverSeen = true
                  earn('fever')
                }
                sfx('fx_chime', 0.6)
                pops.push({ x: W / 2, y: H / 2, txt: 'FEVER!', life: 1.4, color: '#ffd166' })
              }
            }
            setScore(s)
            setCombo(streak)
            setFever(feverT > 0)
            drops.splice(i, 1)
          } else if (d.y > H + 20) {
            // hati jatuh terlewat: combo putus (petir & power-up tidak dihitung)
            if (d.kind !== 'storm' && !d.power) {
              streak = 0
              setCombo(0)
              if (++missRow >= MISS_MAX) hurt(d.x, H - 70, `${MISS_MAX} terlewat, -1 nyawa`)
              else if (missRow >= 2) pops.push({ x: Math.max(40, Math.min(W - 40, d.x)), y: H - 60, txt: `terlewat ${missRow}/${MISS_MAX}`, life: 0.7, color: '#ffd9a8' })
            }
            drops.splice(i, 1)
          }
        }
        setFever(feverT > 0)
        // musik makin ramai mengikuti combo, puncaknya saat fever
        setIntensity(feverT > 0 ? 1 : Math.min(0.85, streak / 16 + lv * 0.1))
        if (life <= 0) {
          setMode('over')
          setMaxCombo(bestStreak)
          setRecord(record())
          sfx('fx_chime', 0.6)
        }
      }
      // gambar
      c.save()
      if (shake > 0) {
        shake -= dt
        c.translate((Math.random() - 0.5) * 10 * shake * 3, (Math.random() - 0.5) * 10 * shake * 3)
      }
      const g = c.createLinearGradient(0, 0, 0, H)
      if (feverT > 0) {
        const hue = (now / 8) % 360
        g.addColorStop(0, `hsl(${hue},70%,35%)`)
        g.addColorStop(1, `hsl(${(hue + 60) % 360},70%,45%)`)
      } else {
        g.addColorStop(0, '#24184a')
        g.addColorStop(1, '#5b3a8c')
      }
      c.fillStyle = g
      c.fillRect(-10, -10, W + 20, H + 20)
      for (const [x, y, k] of stars) {
        c.fillStyle = `rgba(255,255,255,${0.3 + 0.25 * Math.sin(now / 400 + x)})`
        c.fillRect(x, y, k, k)
      }
      c.fillStyle = '#3e8c5a'
      c.fillRect(0, H - 34, W, 34)
      c.fillStyle = '#58b06f'
      for (let x = 0; x < W; x += 8) c.fillRect(x, H - 38 + ((x / 8) % 2) * 2, 8, 6)
      for (const d of drops) {
        const x = d.x + Math.sin(d.wob) * 6
        if (d.power) drawPower(c, x, d.y, d.power, now)
        else if (d.kind === 'heart') drawHeart(c, x, d.y, 4, '#ff6f91')
        else if (d.kind === 'star') drawStar(c, x, d.y, 4)
        else drawStorm(c, x, d.y, 4)
      }
      // keranjang (memantul saat menangkap)
      const bx = basket.current
      squash = Math.max(0, squash - dt)
      const sq = 1 + squash * 1.4
      c.save()
      c.translate(bx, H - 44)
      c.scale(sq, 1 / sq)
      if (magnetT > 0) {
        c.strokeStyle = `rgba(255,209,102,${0.4 + Math.sin(now / 90) * 0.3})`
        c.lineWidth = 3
        c.beginPath()
        c.arc(0, -12, 44, Math.PI, 0)
        c.stroke()
      }
      c.fillStyle = '#c98a4b'
      c.fillRect(-30, -20, 60, 22)
      c.fillStyle = '#e2a965'
      for (let i = 0; i < 6; i++) c.fillRect(-28 + i * 10, -18, 6, 18)
      c.fillStyle = '#8a5a2f'
      c.fillRect(-32, -24, 64, 6)
      c.restore()
      for (let i = fx.length - 1; i >= 0; i--) {
        const p = fx[i]
        p.life -= dt
        p.vy += 260 * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        c.globalAlpha = Math.max(0, p.life / 0.6)
        c.fillStyle = p.color
        c.fillRect(p.x - 2, p.y - 2, 4, 4)
        c.globalAlpha = 1
        if (p.life <= 0) fx.splice(i, 1)
      }
      for (let i = pops.length - 1; i >= 0; i--) {
        const p = pops[i]
        p.life -= dt
        p.y -= 40 * dt
        c.globalAlpha = Math.max(0, Math.min(1, p.life / 0.6))
        c.fillStyle = p.color
        c.font = p.txt === 'FEVER!' || p.txt.startsWith('LEVEL') ? '700 40px "Pixelify Sans", monospace' : '700 16px "Pixelify Sans", monospace'
        c.textAlign = 'center'
        c.fillText(p.txt, p.x, p.y)
        c.globalAlpha = 1
        if (p.life <= 0) pops.splice(i, 1)
      }
      if (slowT > 0) {
        c.fillStyle = 'rgba(142,202,230,0.12)'
        c.fillRect(0, 0, W, H)
      }
      if (flash > 0) {
        flash -= dt
        c.fillStyle = `rgba(255,80,80,${flash})`
        c.fillRect(0, 0, W, H)
      }
      c.restore()
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      if (s > 0) record()
    }
  }, [mode])

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') keys.current.l = true
      if (e.key === 'ArrowRight' || e.key === 'd') keys.current.r = true
    }
    const ku = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') keys.current.l = false
      if (e.key === 'ArrowRight' || e.key === 'd') keys.current.r = false
    }
    window.addEventListener('keydown', kd)
    window.addEventListener('keyup', ku)
    return () => {
      window.removeEventListener('keydown', kd)
      window.removeEventListener('keyup', ku)
    }
  }, [])

  const follow = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect()
    basket.current = ((e.clientX - r.left) / r.width) * W
  }
  const start = () => {
    setScore(0)
    setCombo(0)
    setFever(false)
    setLives(LIVES)
    setLevel(1)
    setMode('play')
    sfx('fx_pop', 0.5)
  }
  const mul = Math.min(5, 1 + Math.floor(combo / 4)) * (fever ? 2 : 1)

  return (
    <div className="arcade">
      <div className="arcade-hud">
        <span>skor {score}</span>
        <span className={'arc-combo' + (combo >= 4 ? ' hot' : '') + (fever ? ' fever' : '')}>{fever ? 'FEVER ×' + mul : combo >= 4 ? `combo ${combo} ×${mul}` : `combo ${combo}`}</span>
        <span>Lv {level}</span>
        <span className="arc-lives" aria-label={`nyawa ${lives} dari ${LIVES}`}>
          {Array.from({ length: LIVES }, (_, i) => (
            <i key={i} className={i < lives ? '' : 'off'}>
              ♥
            </i>
          ))}
        </span>
        <span>
          rekor {rec.best}
        </span>
      </div>
      <div className="arcade-screen" onPointerDown={follow} onPointerMove={follow}>
        <canvas ref={canvas} style={{ width: '100%', aspectRatio: `${W} / ${H}` }} />
        {mode !== 'play' && (
          <div className="arcade-card">
            {mode === 'ready' ? (
              <>
                <h3>{ARCADE.title}</h3>
                <p>geser jarimu buat gerakin keranjang.</p>
                <p>
                  <b className="c-heart">♥ +1</b> <b className="c-star">★ +3</b> <b className="c-storm">☁ −1 nyawa</b>
                </p>
                <p>tangkap beruntun buat combo ×5. combo 12 = FEVER! cari power-up: U magnet, ⧗ pelan, hati emas.</p>
                <p>petir atau {MISS_MAX} hati beruntun terlewat = -1 nyawa. tiap {ARCADE.seconds} detik makin cepat!</p>
                <RecordRow rec={rec} />
                {mission && <MissionNote beat={mission.beat} done={missionDone} />}
              </>
            ) : (
              <>
                <h3>{record ? 'rekor baru!' : score >= ARCADE.goal ? 'hebat!' : 'nyawa habis'}</h3>
                <p>
                  skor <b className="arc-record">{score}</b> · level {level} · combo {maxCombo}
                </p>
                <RecordRow rec={rec} />
                {mission && <MissionNote beat={mission.beat} done={missionDone} />}
                {score >= ARCADE.goal ? <p className="coupon">{ARCADE.coupon}</p> : <p>capai {ARCADE.goal} poin buat dapat kupon, coba sekali lagi!</p>}
              </>
            )}
            <button className="px-btn primary" onClick={start}>
              {mode === 'ready' ? 'mulai' : 'main lagi'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function RecordRow({ rec }: { rec: typeof ARC0 }) {
  return (
    <p className="arc-rec">
      <span>
        Rekor <b>{rec.best}</b>
      </span>
      <span>
        Skor terakhir <b>{rec.plays ? rec.last : '-'}</b>
      </span>
      <span>
        Level <b>{rec.level || '-'}</b>
      </span>
    </p>
  )
}
function MissionNote({ beat, done }: { beat: number; done: boolean }) {
  return <p className={'arc-mission' + (done ? ' ok' : '')}>{done ? 'misi harian arcade selesai ✓' : beat ? `misi harian: lewati skor ${beat}` : 'misi harian: main satu ronde'}</p>
}
