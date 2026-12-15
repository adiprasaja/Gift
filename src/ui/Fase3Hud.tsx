import { motion } from 'motion/react'
import { useEffect } from 'react'
import { destOf, useDeliveryOffer, wobble } from '../delivery'
import { useDialog } from '../dialog'
import { photoApi, reqDone, todayReqs, usePhotoMode } from '../photo'
import { useGame } from '../store'
import { useFinale, useTheater } from '../theater'
import { toast } from '../toast'
import { giveToPost } from '../world/actions'
import { useCh } from '../world/chState'
import { Icon } from './icons'

// UI Fase 3: tawaran antar sendiri (C3), kartu antaran, tombol kamera + jendela bidik (C4).
// Semua santai: tidak ada hitung mundur, semua bisa ditutup kapan saja.

const KIND = { kue: 'kue', buket: 'buket' }

export function DeliveryOffer() {
  const offer = useDeliveryOffer((s) => s.offer)
  const talk = useDialog((s) => s.lines.length > 0)
  if (!offer || talk) return null
  const [, , place] = destOf(offer.who)
  const take = () => {
    useDeliveryOffer.setState({ offer: null })
    wobble.peak = 0
    useGame.setState({ delivery: offer })
    toast(`bawa ${KIND[offer.kind]} ke ${place} · santai saja, tidak ada batas waktu`, 3200)
  }
  const post = () => {
    useDeliveryOffer.setState({ offer: null })
    toast(`Pak Pos yang mengantar ${KIND[offer.kind]} untuk ${offer.who}. terima kasih ♥`, 2600)
  }
  return (
    <motion.div className="cat-menu cozy-pick f3-offer" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} role="dialog" aria-label="antar pesanan">
      <div className="cm-head">
        <b>Antar sendiri?</b>
        <small>
          {KIND[offer.kind]} untuk <b>{offer.who}</b> sudah jadi · tujuan: {place}
        </small>
      </div>
      <p className="f3-note">Hadiah pesanan sudah kamu terima. Kalau diantar sendiri: sedikit kelopak ✿ &amp; ucapan dari penerima. Jalan kaki atau naik motor, tanpa batas waktu.</p>
      <div className="cm-acts">
        <button className="on" onClick={take}>
          📦 antar sendiri
          <small>pelan-pelan juga boleh</small>
        </button>
        <button onClick={post}>
          ✉ titip Pak Pos
          <small>tetap sampai, tetap senang</small>
        </button>
      </div>
    </motion.div>
  )
}

export function DeliveryChip() {
  const d = useGame((s) => s.delivery)
  const talk = useDialog((s) => s.lines.length > 0)
  const ch = useCh((c) => !!c.id)
  if (!d || talk || ch) return null
  return (
    <div className="order-chip f3-deliver" role="status">
      <Icon name={d.kind === 'kue' ? 'cake' : 'flower'} size={20} />
      <span>
        <b>antar ke {d.who}</b> {destOf(d.who)[2]} · ikuti penunjuk arah
      </span>
      <button className="f3-mini" onClick={giveToPost} aria-label="titipkan ke Pak Pos">
        titip Pak Pos
      </button>
    </div>
  )
}

// ---- C4 kamera
function useCanShoot() {
  const phase = useGame((s) => s.phase)
  const overlay = useGame((s) => s.overlay)
  const talk = useDialog((s) => s.lines.length > 0)
  const ch = useCh((c) => !!c.id)
  const fin = useFinale((f) => f.step !== 'off')
  const show = useTheater((t) => t.stage !== 'idle')
  return (phase === 'world' || phase === 'interior') && !overlay && !talk && !ch && !fin && !show
}

export function CameraButton() {
  const can = useCanShoot()
  const on = usePhotoMode((s) => s.on)
  const met = useGame((s) => s.flags.includes('meet'))
  if (!can || on || !met) return null
  return (
    <button className="f3-cam" data-sfx="open" onClick={() => usePhotoMode.setState({ on: true, live: [] })} aria-label="mode foto">
      <Icon name="camera" size={24} />
    </button>
  )
}

export function PhotoHud() {
  const can = useCanShoot()
  const on = usePhotoMode((s) => s.on)
  const live = usePhotoMode((s) => s.live)
  const g = useGame()
  useEffect(() => {
    if (on && !can) usePhotoMode.setState({ on: false })
  }, [on, can])
  // selama membidik: kartu tutorial & nota HUD lain disembunyikan supaya tidak menutupi tombol jepret
  useEffect(() => {
    document.body.classList.toggle('f3-photo', on && can)
    return () => document.body.classList.remove('f3-photo')
  }, [on, can])
  if (!on || !can) return null
  const reqs = todayReqs(g)
  return (
    <>
      <div className="f3-finder" aria-hidden>
        <i />
        <i />
        <i />
        <i />
      </div>
      <motion.div className="f3-reqs" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} role="status">
        <b>permintaan foto hari ini</b>
        <ul>
          {reqs.map((r) => {
            const done = reqDone(g, r.id)
            return (
              <li key={r.id} className={done ? 'ok' : live.includes(r.id) ? 'live' : ''}>
                <span aria-hidden>{done ? '✓' : r.icon}</span> {r.text}
                {!done && live.includes(r.id) && <em>pas! jepret</em>}
              </li>
            )
          })}
        </ul>
        <small>geser layar untuk memutar kamera · foto apa saja tetap masuk album</small>
      </motion.div>
      <div className="f3-shoot">
        <button className="f3-x" onClick={() => usePhotoMode.setState({ on: false })}>
          selesai
        </button>
        <button className="f3-shutter" onClick={() => photoApi.snap()} aria-label="jepret">
          <Icon name="camera" size={30} />
        </button>
      </div>
    </>
  )
}
