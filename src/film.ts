import { useEffect, useState } from 'react'
import { FILM_URL } from './content'

// Satu elemen video untuk seluruh aplikasi. iOS hanya mengizinkan video bersuara diputar
// dari ketukan, jadi elemen ini "dipancing" di ketukan tombol, lalu dijeda sampai HP landscape.
let video: HTMLVideoElement | null = null
let primed: Promise<void> = Promise.resolve()

export function filmElement() {
  if (!video) {
    video = document.createElement('video')
    video.src = FILM_URL
    video.preload = 'auto'
    video.playsInline = true
    video.setAttribute('playsinline', '')
  }
  return video
}

// Panggil langsung di handler ketukan.
export function primeFilm() {
  const v = filmElement()
  v.muted = false
  primed = v
    .play()
    .then(() => {})
    .catch(() => {})
}

export async function holdFilm() {
  await primed
  const v = filmElement()
  v.pause()
  v.currentTime = 0
}

export async function playFilm() {
  await primed
  return filmElement().play()
}

const query = '(orientation: landscape)'
export function useLandscape() {
  const [on, setOn] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const mq = matchMedia(query)
    const f = () => setOn(mq.matches)
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [])
  return on
}
