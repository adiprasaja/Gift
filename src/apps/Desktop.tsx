import { STICKERS } from '../stickers'
import { useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ALBUM, CODE, NOTES, SECRET_NOTE, TEXT } from '../content'
import { HEARTS } from '../world/layout'
import { primeFilm } from '../film'
import { sfx } from '../sfx'
import { useGame } from '../store'
import { startFinale } from '../world/actions'
import RetroWindow from '../ui/RetroWindow'
import { Icon } from '../ui/icons'
import Arcade from './Arcade'
import { LetterBody } from './Letter'
import Music from './Music'
import Photobooth from './Photobooth'

// Laptop di dalam rumah: desktop retro dengan app kenangan.
type AppId = 'letter' | 'album' | 'music' | 'notes' | 'booth' | 'game' | 'secret'

// ikon aplikasi: ubin berwarna dengan ikon garis putih (satu keluarga dengan HUD)
type App = { id: AppId | 'film' | 'exit' | 'ending'; label: string; icon: ReactNode; tint: string }
const SECRET_APP: App = { id: 'secret', label: 'Rahasia', icon: <Icon name="key" size={30} />, tint: 'gold' }
const ENDING_APP: App = { id: 'ending', label: 'Putar Ulang Ending', icon: <Icon name="sparkle" size={30} />, tint: 'violet' }
const APPS: App[] = [
  { id: 'letter', label: 'Surat', icon: <Icon name="letter" size={30} />, tint: 'rose' },
  { id: 'album', label: 'Album', icon: <Icon name="image" size={30} />, tint: 'sky' },
  { id: 'music', label: 'Musik', icon: <Icon name="tape" size={30} />, tint: 'violet' },
  { id: 'notes', label: 'Catatan', icon: <Icon name="note" size={30} />, tint: 'sun' },
  { id: 'booth', label: 'Photobooth', icon: <Icon name="camera" size={30} />, tint: 'peach' },
  { id: 'game', label: 'Tangkap Hati', icon: <Icon name="heart" size={30} />, tint: 'red' },
  { id: 'film', label: 'Film', icon: <Icon name="film" size={30} />, tint: 'navy' },
  { id: 'exit', label: 'Tutup Laptop', icon: <Icon name="door" size={30} />, tint: 'leaf' },
]

const TITLES: Record<AppId, string> = {
  letter: 'surat_untukmu.txt',
  album: 'Album Kenangan',
  music: 'Pemutar Kaset',
  notes: 'Catatan Kecil',
  booth: 'Photobooth',
  game: 'Tangkap Hati',
  secret: 'catatan_rahasia.txt',
}

function Clock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15000)
    return () => clearInterval(id)
  }, [])
  return <span>{now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>
}

function Album() {
  const [open, setOpen] = useState<number | null>(null)
  return (
    <div className="album">
      <div className="album-grid">
        {ALBUM.map((p, i) => (
          <button key={p.src + i} className="polaroid" style={{ rotate: `${((i * 37) % 7) - 3}deg` }} onClick={() => setOpen(i)}>
            <img src={p.src} alt={p.caption} loading="lazy" />
            <span>{p.caption}</span>
          </button>
        ))}
      </div>
      <AnimatePresence>
        {open !== null && (
          <motion.div className="lightbox" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(null)}>
            <motion.figure key={open} initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} onClick={(e) => e.stopPropagation()}>
              <img src={ALBUM[open].src} alt={ALBUM[open].caption} />
              <figcaption>{ALBUM[open].caption}</figcaption>
              <div className="lightbox-nav">
                <button className="px-btn" onClick={() => setOpen((open + ALBUM.length - 1) % ALBUM.length)} aria-label="foto sebelumnya">
                  ◀
                </button>
                <span>
                  {open + 1}/{ALBUM.length}
                </span>
                <button className="px-btn" onClick={() => setOpen((open + 1) % ALBUM.length)} aria-label="foto berikutnya">
                  ▶
                </button>
              </div>
            </motion.figure>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function Notes() {
  return (
    <div className="notes">
      {NOTES.map((n, i) => (
        <motion.article
          key={i}
          className="sticky"
          style={{ background: n.color, rotate: `${((i * 53) % 9) - 4}deg` }}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.08 }}
        >
          <h4>{n.title}</h4>
          <p>{n.text}</p>
        </motion.article>
      ))}
    </div>
  )
}

// Widget: foto yang berganti sendiri + kalender hari spesial.
function Widgets({ onAlbum }: { onAlbum: () => void }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (ALBUM.length < 2) return
    const id = setInterval(() => setI((v) => (v + 1) % ALBUM.length), 4200)
    return () => clearInterval(id)
  }, [])
  const p = ALBUM[i]
  const got = useGame((g) => g.stickers)
  // kode gembok 2611 = tanggal 26/11
  const day = CODE.slice(0, 2)
  const month = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'][Number(CODE.slice(2)) - 1] ?? ''
  return (
    <motion.div className="os-widgets" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6, duration: 0.4 }}>
      {p && (
        <button className="os-widget photo" onClick={onAlbum} aria-label="buka album">
          <AnimatePresence mode="popLayout">
            <motion.img key={p.src} src={p.src} alt="" initial={{ opacity: 0, scale: 1.06 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.6 }} />
          </AnimatePresence>
          <span>{p.caption}</span>
        </button>
      )}
      <div className="os-widget cal" aria-label={`tanggal ${day} ${month}`}>
        <b>{month}</b>
        <strong>{day}</strong>
        <small>hari spesialmu ♥</small>
      </div>
      <div className="os-widget stk-strip" aria-label={`buku stiker ${got.length} dari ${STICKERS.length}`}>
        <b>Buku Stiker {got.length}/{STICKERS.length}</b>
        <div>
          {STICKERS.map((st) => (
            <span key={st.id} className={got.includes(st.id) ? 'on' : ''} style={{ background: got.includes(st.id) ? st.color : undefined }} title={got.includes(st.id) ? st.name : st.hint}>
              {got.includes(st.id) ? st.glyph : '?'}
            </span>
          ))}
        </div>
      </div>
    </motion.div>
  )
}

export default function Desktop() {
  const go = useGame((s) => s.go)
  const allHearts = useGame((s) => s.hearts.length >= HEARTS.length)
  const ended = useGame((s) => s.flags.includes('concluded'))
  const extra = [...(allHearts ? [SECRET_APP] : []), ...(ended ? [ENDING_APP] : [])]
  const apps = [...APPS.slice(0, -2), ...extra, ...APPS.slice(-2)]
  // ?app=album dsb. hanya untuk ngetes di mode dev
  const [app, setApp] = useState<AppId | null>(() => (import.meta.env.DEV ? (new URLSearchParams(location.search).get('app') as AppId | null) : null))
  const launch = (id: App['id']) => {
    sfx('fx_paper_tap', 0.4)
    if (id === 'film') {
      primeFilm()
      go('film')
    } else if (id === 'exit') go('interior')
    else if (id === 'ending') {
      // kembali ke ruang nonton, lalu finale diputar lagi (kembang api & lagu)
      go('interior')
      setTimeout(startFinale, 1800)
    } else setApp(id)
  }
  return (
    <motion.div className="desk-os" initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5 }}>
      <div className="os-wall" aria-hidden>
        <i className="os-sun" />
        <i className="os-cloud a" />
        <i className="os-cloud b" />
        <i className="os-hill back" />
        <i className="os-hill front" />
      </div>
      <header className="os-top">
        <span>♥ desa.os</span>
        <Clock />
      </header>
      <div className="os-hello">
        <h1>Halo, adek kecil.</h1>
        <p>{TEXT.closing.split('\n')[0]}</p>
      </div>
      <nav className="os-icons">
        {apps.map((a, i) => (
          <motion.button key={a.id} className="os-icon" onClick={() => launch(a.id)} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.05 }}>
            <span className={`os-glyph t-${a.tint}`}>{a.icon}</span>
            <span className="os-label">{a.label}</span>
          </motion.button>
        ))}
      </nav>
      <Widgets onAlbum={() => launch('album')} />
      <AnimatePresence>
        {app && (
          <RetroWindow key={app} title={TITLES[app]} onClose={() => setApp(null)} className={`app-${app}`} tone={app === 'game' ? 'night' : 'cream'}>
            {app === 'letter' && <LetterBody instant />}
            {app === 'album' && <Album />}
            {app === 'music' && <Music />}
            {app === 'notes' && <Notes />}
            {app === 'booth' && <Photobooth />}
            {app === 'game' && <Arcade />}
            {app === 'secret' && (
              <div className="notes">
                <article className="sticky" style={{ background: '#ffd0dc' }}>
                  <h4>{SECRET_NOTE.title}</h4>
                  <p>{SECRET_NOTE.text}</p>
                </article>
              </div>
            )}
          </RetroWindow>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

// Ikon pixel 16×16 dari kotak-kotak kecil.
