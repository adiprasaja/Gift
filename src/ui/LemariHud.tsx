import { useEffect, useRef, useState } from 'react'
import { buy, ITEMS, itemOf, owns, TAB_SLOTS, toggleWish, useLemari, wearing, wearItem, wishProgress, type Item, type Tab } from '../lemari'
import { useGame } from '../store'
import { closeLemari } from '../world/actions'
import { snd } from '../audio'
import { Icon } from './icons'
import './lemari.css'

// Lemari Putri (cozy v2 Fase 5b). Canvas UTAMA tetap jalan di belakang (kamera dekat ke Putri, Stage CameraRig).
// Ketuk barang milikmu = langsung dipakai (di bawah kilau 0,45 dtk supaya pembangunan ulang tidak terlihat).
// Ketuk barang yang belum dimiliki = dipilih → "beli" (harga tetap) atau ♡ incaran (bar saja, tanpa hitungan hari).

const TABS: { id: Tab; name: string; icon: 'heart' | 'star' | 'cat' }[] = [
  { id: 'gaun', name: 'Gaun', icon: 'heart' },
  { id: 'aksesori', name: 'Aksesori', icon: 'star' },
  { id: 'kucing', name: 'Kucing', icon: 'cat' },
]
const VEIL_MS = 140 // tulis pakaian saat kilau menutup penuh

export default function LemariHud() {
  const on = useLemari((s) => s.on)
  const tab = useLemari((s) => s.tab)
  const pick = useLemari((s) => s.pick)
  const sparkle = useLemari((s) => s.sparkle)
  const kelopak = useGame((s) => s.kelopak)
  const lemari = useGame((s) => s.lemari)
  const decorOwned = useGame((s) => s.owned)
  const phase = useGame((s) => s.phase)
  const [msg, setMsg] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => {
    if (phase !== 'interior') closeLemari()
  }, [phase])
  useEffect(() => () => clearTimeout(timer.current), [])
  if (!on) return null
  void decorOwned // kardus dimiliki lewat titik hias (owned dekor) → render ulang saat berubah

  // kilau menutup Putri, pakaian ditulis di puncaknya (Chibi membangun ulang di bawah kilau)
  const veiled = (fn: () => void) => {
    useLemari.setState((s) => ({ sparkle: s.sparkle + 1 }))
    clearTimeout(timer.current)
    timer.current = setTimeout(fn, VEIL_MS)
  }
  const tapItem = (it: Item) => {
    if (owns(it.id) && (it.slot === 'gaun' || it.slot === 'kepala' || it.slot === 'bawa')) {
      if (wearing(it.id) && it.slot !== 'bawa') return
      snd.pop()
      veiled(() => wearItem(it.id))
      useLemari.setState({ pick: '' })
      return
    }
    useLemari.setState({ pick: pick === it.id ? '' : it.id })
    setMsg('')
  }
  const doBuy = (it: Item) => {
    if (kelopak < it.price) return setMsg('kelopaknya belum cukup. simpan di incaran dulu, ya.')
    const wearable = it.slot === 'gaun' || it.slot === 'kepala' || it.slot === 'bawa'
    const go = () => {
      const r = buy(it.id)
      if (r === 'ok') {
        snd.sparkle()
        setMsg(it.slot === 'celemek' ? 'celemeknya dipakai otomatis saat jaga toko.' : it.id === 'kucing:salmon' ? 'salmonnya bisa diberikan lewat menu kucing.' : it.slot === 'kucing' && it.id !== 'kucing:kardus' ? 'pakaikan lewat menu kucing (ketuk kucingnya).' : '')
        if (it.id !== 'kucing:salmon') useLemari.setState({ pick: '' })
      }
    }
    if (wearable) veiled(go) // beli = langsung dipakai, di bawah kilau
    else go()
  }
  const wish = wishProgress(lemari, kelopak)
  const picked = pick ? itemOf(pick) : undefined
  const list = ITEMS.filter((i) => TAB_SLOTS[tab].includes(i.slot))
  const status = (it: Item) => {
    if (it.id === 'kucing:salmon') return lemari.salmon ? `punya ${lemari.salmon}` : `✿ ${it.price}`
    if (wearing(it.id, lemari)) return 'dipakai'
    if (owns(it.id, lemari)) return it.slot === 'celemek' ? 'otomatis di toko' : it.slot === 'kucing' ? (it.id === 'kucing:kardus' ? 'terpasang' : 'milikmu') : 'milikmu'
    return `✿ ${it.price}`
  }

  return (
    <div className="lm-hud" role="dialog" aria-label="Lemari">
      <div className="lm-block" aria-hidden onPointerDown={(e) => e.stopPropagation()} />
      {sparkle > 0 && <div key={sparkle} className="lm-veil" aria-hidden />}
      <section className="lm-panel">
        <header className="lm-head">
          <b className="lm-title">
            <Icon name="sparkle" size={18} /> Lemari
          </b>
          <span className="lm-kelopak" aria-label={`${kelopak} kelopak`}>
            <b aria-hidden>✿</b> {kelopak}
          </span>
          <button className="lm-x" onClick={closeLemari} aria-label="tutup lemari">
            <Icon name="close" size={20} />
          </button>
        </header>
        <nav className="lm-tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => useLemari.setState({ tab: t.id, pick: '' })}>
              <Icon name={t.icon} size={16} /> {t.name}
            </button>
          ))}
        </nav>
        {wish && (
          <div className="lm-wish" aria-label={`incaran ${wish.item.name}`}>
            <Icon name="heart" size={14} />
            <span className="lm-wish-name">{wish.item.name}</span>
            <span className="lm-wish-bar">
              <i style={{ transform: `scaleX(${Math.max(0.03, wish.k)})` }} />
            </span>
            {wish.label && <em>{wish.label}</em>}
          </div>
        )}
        <div className="lm-grid">
          {list.map((it) => {
            const mine = owns(it.id, lemari)
            const worn = wearing(it.id, lemari)
            return (
              <button key={it.id} className={`lm-card${worn ? ' worn' : ''}${pick === it.id ? ' pick' : ''}${mine ? ' mine' : ''}`} aria-pressed={worn} onClick={() => tapItem(it)}>
                <span className="lm-sw" aria-hidden>
                  {it.sw.map((c, i) => (
                    <i key={i} style={{ background: c }} />
                  ))}
                </span>
                <span className="lm-name">{it.name}</span>
                <span className="lm-st">
                  {worn && <Icon name="check" size={13} />} {status(it)}
                </span>
                {lemari.wish === it.id && <span className="lm-heart" aria-label="incaran"><Icon name="heart" size={13} /></span>}
              </button>
            )
          })}
        </div>
        {picked && (!owns(picked.id, lemari) || picked.id === 'kucing:salmon') ? (
          <footer className="lm-buy">
            <div className="lm-buy-info">
              <b>{picked.name}</b>
              {picked.note && <small>{picked.note}</small>}
            </div>
            {picked.id !== 'kucing:salmon' && (
              <button className={`lm-wishbtn${lemari.wish === picked.id ? ' on' : ''}`} onClick={() => toggleWish(picked.id)} aria-pressed={lemari.wish === picked.id} aria-label="jadikan incaran">
                <Icon name="heart" size={18} />
              </button>
            )}
            <button className="lm-buybtn" disabled={kelopak < picked.price} onClick={() => doBuy(picked)}>
              beli ✿ {picked.price}
            </button>
          </footer>
        ) : (
          <p className="lm-hint">{msg || (tab === 'kucing' ? 'satu aksesori per kucing. kedekatan tumbuh dari main bareng, bukan dibeli.' : 'ketuk barang milikmu untuk memakainya. rambut tetap seperti aslinya.')}</p>
        )}
        {picked && msg && <p className="lm-hint">{msg}</p>}
      </section>
    </div>
  )
}
