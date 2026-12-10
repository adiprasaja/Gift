import { useEffect, useRef, useState } from 'react'
import { SONGS } from '../content'
import { stopAmbient } from '../ambient'
import { setMusicOverride, type ThemeId } from '../audio'
import { Icon } from '../ui/icons'

// soundtrack Desa Kecil: diputar langsung oleh mesin musik (bukan berkas)
const OST: [ThemeId, string, string][] = [
  ['title', 'Desa Kecil', 'kotak musik'],
  ['village', 'Pagi di Desa', 'piano & suling'],
  ['garden', 'Taman Bu Melati', 'harpa & celesta'],
  ['beach', 'Pantai Selatan', 'marimba'],
  ['dusk', 'Senja', 'piano & gesek'],
  ['night', 'Malam Kecil', 'nina bobo'],
  ['minigame', 'Pasar Pagi', 'lincah'],
  ['interior', 'Ruang Nonton', 'piano tunggal'],
  ['finale', 'Kembang Api', 'orkestra'],
  ['credits', 'Terima Kasih', 'tema penuh'],
]

// Pemutar kaset. Satu elemen audio; suara latar dimatikan saat lagu diputar.
const fmt = (s: number) => (isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00')

export default function Music() {
  const audio = useRef<HTMLAudioElement | null>(null)
  const [i, setI] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [t, setT] = useState(0)
  const [dur, setDur] = useState(0)
  const [ost, setOst] = useState<ThemeId | null>(null)
  const song = SONGS[i]
  // keluar dari pemutar: musik kembali diatur sutradara
  useEffect(() => () => setMusicOverride(undefined), [])
  const playOst = (id: ThemeId) => {
    audio.current?.pause()
    setPlaying(false)
    if (ost === id) {
      setOst(null)
      setMusicOverride(undefined)
    } else {
      setOst(id)
      setMusicOverride(id)
    }
  }

  useEffect(() => {
    const a = new Audio()
    a.preload = 'auto'
    audio.current = a
    const time = () => setT(a.currentTime)
    const meta = () => setDur(a.duration)
    const end = () => setI((v) => (v + 1) % SONGS.length)
    a.addEventListener('timeupdate', time)
    a.addEventListener('loadedmetadata', meta)
    a.addEventListener('ended', end)
    return () => {
      a.pause()
      a.removeEventListener('timeupdate', time)
      a.removeEventListener('loadedmetadata', meta)
      a.removeEventListener('ended', end)
    }
  }, [])

  useEffect(() => {
    const a = audio.current
    if (!a) return
    a.src = song.src
    setT(0)
    if (playing) a.play().catch(() => setPlaying(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i])

  const toggle = () => {
    const a = audio.current
    if (!a) return
    if (playing) {
      a.pause()
      setPlaying(false)
    } else {
      stopAmbient()
      setOst(null)
      setMusicOverride(null)
      if (!a.src) a.src = song.src
      a.play()
        .then(() => setPlaying(true))
        .catch(() => setPlaying(false))
    }
  }
  const step = (d: number) => setI((v) => (v + d + SONGS.length) % SONGS.length)

  return (
    <div className="music">
      <div className={'cassette' + (playing ? ' spin' : '')}>
        <div className="cassette-label">
          <b>{song.title}</b>
          <small>{song.artist}</small>
        </div>
        <div className="cassette-window">
          <i className="reel" />
          <i className="tape" />
          <i className="reel" />
        </div>
      </div>
      <div className="music-bar">
        <span>{fmt(t)}</span>
        <input
          type="range"
          min={0}
          max={dur || 1}
          step={0.1}
          value={t}
          onChange={(e) => {
            if (audio.current) audio.current.currentTime = Number(e.target.value)
          }}
          aria-label="posisi lagu"
        />
        <span>{fmt(dur)}</span>
      </div>
      <div className="music-ctrl">
        <button className="px-btn" onClick={() => step(-1)} aria-label="lagu sebelumnya" disabled={SONGS.length < 2}>
          <Icon name="back" size={18} />
        </button>
        <button className="px-btn primary" onClick={toggle}>
          <Icon name={playing ? 'pause' : 'play'} size={18} /> {playing ? 'jeda' : 'putar'}
        </button>
        <button className="px-btn" onClick={() => step(1)} aria-label="lagu berikutnya" disabled={SONGS.length < 2}>
          <Icon name="arrow" size={18} />
        </button>
      </div>
      {SONGS.length > 1 && (
        <ol className="music-list">
          {SONGS.map((s, j) => (
            <li key={s.src}>
              <button className={j === i ? 'on' : ''} onClick={() => setI(j)}>
                {s.title} <small>{s.artist}</small>
              </button>
            </li>
          ))}
        </ol>
      )}
      <h3 className="ost-head">
        <Icon name="music" size={18} /> soundtrack desa kecil
      </h3>
      <ol className="ost-list">
        {OST.map(([id, name, sub], k) => (
          <li key={id}>
            <button className={ost === id ? 'on' : ''} onClick={() => playOst(id)} aria-pressed={ost === id}>
              <span className="ost-n">{ost === id ? <Icon name="pause" size={14} /> : String(k + 1).padStart(2, '0')}</span>
              <b>{name}</b>
              <small>{sub}</small>
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}
