import { useState } from 'react'
import { snd } from '../audio'
import { FlowerIcon } from '../apps/Florist'
import type { FlowerId } from '../content'
import { markPlayDay } from '../daily'
import { boardFits, FARM_SEEDS, fits, fulfill, STEMS } from '../lapak'
import { bouquetText, ordersOpen, takeOrder } from '../orders'
import {
  canServe,
  decorOwned,
  freshOk,
  openMenu,
  papersOpen,
  rest,
  ribbonsOpen,
  setBook,
  setShopDecor,
  shelfCap,
  tapBucket,
  tapCust,
  tapPaper,
  tapRibbon,
  tapShelf,
  toggleBig,
  useShop,
  type Book,
  type Cust,
  type TapResult,
} from '../shop'
import { CAP_AT, CAP_MAX, decorPick, LEVELS, levelOf, menuOf, paperOf, REG_IDS, REGULARS, ribbonOf, SHOP_DECOR, UNLOCKS, type MenuId } from '../shopData'
import { useGame, type Bq } from '../store'
import { toast } from '../toast'
import { exitToko, tagRef } from '../world/tokoView'
import { Icon } from './icons'
import './toko.css'

// HUD Toko Bunga (SPEC Fase 3-4). Semua target ≥56 px, ditempel ke titik 3D lewat tokoView.tags (adegan menulis
// posisi tiap frame). Alur layani: ketuk pelanggan → ketuk buket yang berpendar (atau langsung buketnya kalau
// hanya satu pelanggan cocok). Alur rangkai: ember → kertas → pita (buket langsung masuk etalase).
// Tidak ada timer, angka kombo, atau kata gagal.

const SEEDS = new Set<string>(['mawar', 'tulip', 'melati', 'matahari', 'lavender'])
function MenuIcon({ id }: { id: MenuId }) {
  if (SEEDS.has(id)) return <FlowerIcon id={id as FlowerId} />
  const c = menuOf(id).colors
  return (
    <svg viewBox="0 0 64 64" aria-hidden>
      {id === 'meja' ? <rect x="15" y="40" width="34" height="17" rx="5" fill="#c99a5b" stroke="#8a6446" strokeWidth="1.5" /> : <path d="M20 34 L32 62 L44 34Z" fill={id === 'kering' ? '#e2d3f5' : '#ffc4d6'} stroke="#0002" strokeWidth="1.5" />}
      {[
        [32, 18],
        [21, 26],
        [43, 26],
        [26, 36],
        [38, 36],
        [32, 28],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={id === 'kering' ? 6 : 7.5} fill={c[i % c.length]} stroke="#0003" strokeWidth="1.2" />
      ))}
    </svg>
  )
}
const bqName = (b: Pick<Bq, 'f' | 'big'>) => `${menuOf(b.f).name.toLowerCase()} ${b.big ? 'besar' : 'kecil'}`

function feedback(r: TapResult) {
  if (r.kind === 'served') {
    snd.good()
    snd.combo(Math.min(8, useShop.getState().streak))
  } else if (r.kind === 'select') snd.tap()
  else if (r.kind === 'none') snd.pop()
}

// ---------------------------------------------------------------------------------------------- kepala & tombol
function Head() {
  const served = useGame((s) => s.shop?.bunga?.served ?? 0)
  const kelopak = useGame((s) => s.kelopak)
  const lvl = levelOf(served)
  const next = LEVELS[lvl]
  const prev = LEVELS[lvl - 1]
  const k = next === undefined ? 1 : (served - prev) / (next - prev)
  return (
    <div className="tk-head">
      <span className="tk-title">
        <Icon name="flower" size={18} /> Toko Bunga · level {lvl}
      </span>
      <span className="tk-bar" aria-label={next === undefined ? 'level tertinggi' : `${served} dari ${next} pelanggan ke level berikutnya`}>
        <i style={{ transform: `scaleX(${Math.max(0.02, Math.min(1, k))})` }} />
      </span>
      <span className="tk-kelopak" aria-label={`${kelopak} kelopak`}>
        <b aria-hidden>✿</b>
        {kelopak}
      </span>
    </div>
  )
}

function Side() {
  const resting = useShop((r) => r.resting)
  return (
    <div className="tk-side">
      <button className="tk-round" onClick={() => (snd.open(), setBook('papan'))} aria-label="buku toko">
        <Icon name="note" size={24} />
        <small>buku</small>
      </button>
      <button
        className="tk-round"
        disabled={resting}
        aria-label="istirahat, kembali ke desa"
        onClick={() => {
          snd.close()
          rest()
          setTimeout(exitToko, 900)
        }}
      >
        <Icon name="home" size={24} />
        <small>istirahat</small>
      </button>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------- pelanggan
function Customers() {
  const custs = useShop((r) => r.custs)
  const sel = useShop((r) => r.sel)
  const shelf = useGame((s) => s.lapak.shelf)
  const regs = useGame((s) => s.shop?.bunga?.regs)
  const selShelf = sel?.kind === 'shelf' ? shelf[sel.i] : null
  return (
    <>
      {custs.map((c) => (
        <CustTag key={c.key} c={c} on={sel?.kind === 'cust' && sel.key === c.key} glow={!!selShelf && canServe(c) && fits(c, selShelf)} stamp={c.reg ? (regs?.[c.reg] ?? 0) : null} />
      ))}
    </>
  )
}
function CustTag({ c, on, glow, stamp }: { c: Cust; on: boolean; glow: boolean; stamp: number | null }) {
  const live = canServe(c)
  // gelembung melebar MENJAUH dari Putri & pelanggan lain (titik kiri & bangku ke kiri, depan & kanan ke kanan);
  // jangkarnya dijepit supaya gelembung (maks 200 px) tetap utuh di layar
  const left = c.stand === 0 || c.seat >= 0
  return (
    <>
      <div ref={tagRef('h:' + c.key)} className="tk-anchor" data-clamp="110" data-cl={left ? 196 : 44} data-cr={left ? 44 : 196} data-clampy="96">
        <div className={`tk-bubble st-${c.state} ${left ? 'to-l' : 'to-r'}` + (on ? ' on' : '')}>
          <b>
            {c.who}
            {stamp !== null && <small> · kartu {stamp}/{CAP_MAX}</small>}
          </b>
          <p>{c.line}</p>
          {live && (
            <span className="tk-want">
              {c.want ? <MenuIcon id={c.want} /> : <Icon name="flower" size={16} />}
              {c.want ? menuOf(c.want).name.toLowerCase() : 'buket apa saja'}
              {c.big && <em>besar</em>}
            </span>
          )}
        </div>
      </div>
      {live && (
        <div ref={tagRef('c:' + c.key)} className="tk-anchor">
          <button className={'tk-cust' + (on ? ' on' : '') + (glow ? ' glow' : '')} aria-label={`layani ${c.who}`} aria-pressed={on} onClick={() => feedback(tapCust(c.key))} />
        </div>
      )}
    </>
  )
}

// ---------------------------------------------------------------------------------------------- etalase
function Shelf() {
  const shelf = useGame((s) => s.lapak.shelf)
  useGame((s) => s.shop?.bunga?.served) // kapasitas ikut level
  const sel = useShop((r) => r.sel)
  const custs = useShop((r) => r.custs)
  const cap = shelfCap()
  const selC = sel?.kind === 'cust' ? custs.find((c) => c.key === sel.key) : undefined
  const waiting = custs.filter(canServe)
  // di-dock di tepi layar (bukan di atas etalase 3D, supaya buket 3D tetap terlihat); posisi lewat CSS per orientasi
  return (
    <div className="tk-shelf-dock">
      <b className="tk-shelf-title" aria-hidden>
        etalase {shelf.length}/{cap}
      </b>
      <div className="tk-shelf" role="group" aria-label={`etalase ${shelf.length} dari ${cap}`}>
        {Array.from({ length: cap }, (_, i) => {
          const b = shelf[i]
          const glow = !!b && !!selC && fits(selC, b)
          const hint = !!b && !selC && waiting.some((c) => fits(c, b))
          const picked = sel?.kind === 'shelf' && sel.i === i
          return (
            <button
              key={i}
              className={'tk-slot' + (b ? ' full' : '') + (glow ? ' glow' : '') + (hint ? ' hint' : '') + (picked ? ' on' : '') + (b?.fresh ? ' fresh' : '')}
              disabled={!b}
              aria-label={b ? `buket ${bqName(b)} ${b.stars} bintang` : 'slot kosong'}
              onClick={() => feedback(tapShelf(i))}
            >
              {b && (
                <>
                  <MenuIcon id={b.f} />
                  <small>
                    {b.big ? 'B' : 'K'} {'★'.repeat(b.stars)}
                  </small>
                </>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------- meja rangkai
function Tray() {
  const prep = useShop((r) => r.prep)
  const big = useShop((r) => r.big)
  const sel = useShop((r) => r.sel)
  const custs = useShop((r) => r.custs)
  const barn = useGame((s) => s.lapak.barn)
  useGame((s) => s.shop?.bunga?.served)
  const shelfN = useGame((s) => s.lapak.shelf.length)
  const [pickFlower, setPickFlower] = useState(false)
  const menu = openMenu()
  const selC = sel?.kind === 'cust' ? custs.find((c) => c.key === sel.key) : undefined
  const wantHint = selC?.want && !useGame.getState().lapak.shelf.some((b) => fits(selC, b)) ? selC : undefined
  const f = prep.f
  const step = !f || pickFlower ? 'bunga' : !prep.paper ? 'kertas' : 'pita'
  const M = f ? menuOf(f) : null
  const fresh = f ? freshOk(f, big) : false
  return (
    <section className="tk-tray" aria-label="meja rangkai">
      <header>
        <b>Meja rangkai</b>
        <span className="tk-steps" aria-hidden>
          <i className={step === 'bunga' ? 'on' : ''}>ember</i>
          <i className={step === 'kertas' ? 'on' : ''}>kertas</i>
          <i className={step === 'pita' ? 'on' : ''}>pita</i>
        </span>
        {wantHint ? (
          <small className="tk-hintline">
            untuk {wantHint.who}: {menuOf(wantHint.want!).name.toLowerCase()}
            {wantHint.big ? ' besar' : ''}
          </small>
        ) : (
          <small>
            etalase {shelfN}/{shelfCap()}
          </small>
        )}
      </header>
      <div className="tk-row">
        {step === 'bunga' &&
          menu.map((m) => {
            const stems = m.seed ? (barn[m.id as keyof typeof barn] ?? 0) : 0
            return (
              <button
                key={m.id}
                className={'tk-pick' + (f === m.id ? ' on' : '') + (wantHint?.want === m.id ? ' glow' : '')}
                onClick={() => {
                  if (tapBucket(m.id)) snd.tap()
                  setPickFlower(false)
                  if (wantHint?.big) toggleBig(true)
                }}
                aria-label={`ember ${m.name}${stems >= STEMS.kecil ? `, ${stems} tangkai kebun` : ''}`}
              >
                <MenuIcon id={m.id} />
                <span>{m.name}</span>
                {stems >= STEMS.kecil && <em className="tk-leaf">{stems}</em>}
              </button>
            )
          })}
        {step !== 'bunga' && M && (
          <>
            <button className="tk-pick on" onClick={() => setPickFlower(true)} aria-label={`ganti bunga (sekarang ${M.name})`}>
              <MenuIcon id={M.id} />
              <span>{M.name}</span>
            </button>
            <span className="tk-seg" role="group" aria-label="ukuran">
              <button className={!big ? 'on' : ''} onClick={() => toggleBig(false)}>
                kecil
              </button>
              <button className={big ? 'on' : ''} onClick={() => toggleBig(true)}>
                besar
              </button>
            </span>
          </>
        )}
        {step === 'kertas' &&
          M &&
          papersOpen().map((p) => (
            <button key={p.id} className="tk-sw" style={{ background: p.color }} onClick={() => tapPaper(p.id) && snd.tap()} aria-label={`kertas ${p.name}${M.match[0] === p.id ? ', pas menurut Bu Melati' : ''}`}>
              {M.match[0] === p.id && <b className="tk-star">★</b>}
              <span>{p.name}</span>
            </button>
          ))}
        {step === 'pita' && M && prep.paper && (
          <>
            <button className="tk-sw on" style={{ background: paperOf(prep.paper).color }} onClick={() => useShop.setState({ prep: { f: M.id, paper: null } })} aria-label="ganti kertas">
              <span>{paperOf(prep.paper).name}</span>
            </button>
            {ribbonsOpen().map((p) => (
              <button
                key={p.id}
                className="tk-sw rib"
                style={{ background: p.color }}
                aria-label={`pita ${p.name}${M.match[1] === p.id ? ', pas menurut Bu Melati' : ''}`}
                onClick={() => {
                  const b = tapRibbon(p.id)
                  if (b && b !== 'penuh') snd.sparkle()
                  else if (b === 'penuh') snd.pop()
                }}
              >
                {M.match[1] === p.id && <b className="tk-star">★</b>}
                <span>{p.name}</span>
              </button>
            ))}
          </>
        )}
      </div>
      {M && step !== 'bunga' && (
        <p className="tk-note">
          Bu Melati: {M.name.toLowerCase()} paling manis dengan kertas {paperOf(M.match[0]).name.toLowerCase()} & pita {ribbonOf(M.match[1]).name.toLowerCase()}
          {fresh ? ' · tangkai kebun dipakai: buket ★ segar' : ''}
        </p>
      )}
    </section>
  )
}

// ---------------------------------------------------------------------------------------------- pop melayang
function Pops() {
  const pops = useShop((r) => r.pops)
  return (
    <>
      {pops.slice(-5).map((p) => (
        <div key={p.id} ref={tagRef(`${p.at === 'putri' || p.at === 'etalase' || p.at === 'meja' ? p.at : 'h:' + p.at}#${p.id}`)} className="tk-anchor" data-clamp="120" data-clampy="80">
          <span className={'tk-pop k-' + p.kind}>{p.text}</span>
        </div>
      ))}
    </>
  )
}

// ---------------------------------------------------------------------------------------------- buku toko
const TABS: [Exclude<Book, null>, string][] = [
  ['papan', 'Papan'],
  ['langganan', 'Langganan'],
  ['khusus', 'Pesanan khusus'],
  ['level', 'Level'],
  ['dekor', 'Dekor'],
]
function BookPanel({ book }: { book: Exclude<Book, null> }) {
  return (
    <div className="tk-book-wrap" role="dialog" aria-label="buku toko">
      <div className="tk-book hr">
        <nav className="hr-tabs" role="tablist">
          {TABS.map(([k, t]) => (
            <button key={k} role="tab" aria-selected={book === k} className={book === k ? 'on' : ''} onClick={() => (snd.page(), setBook(k))}>
              {t}
            </button>
          ))}
        </nav>
        <div className="tk-book-body">
          {book === 'papan' && <Papan />}
          {book === 'langganan' && <Langganan />}
          {book === 'khusus' && <Khusus />}
          {book === 'level' && <Level />}
          {book === 'dekor' && <Dekor />}
        </div>
        <footer className="hr-foot">
          <span className="hr-dim">waktu toko berhenti selama buku dibuka</span>
          <button className="px-btn primary" onClick={() => (snd.close(), setBook(null))}>
            tutup buku
          </button>
        </footer>
      </div>
    </div>
  )
}

function Papan() {
  const board = useGame((s) => s.lapak.board)
  const shelf = useGame((s) => s.lapak.shelf)
  if (!board.length) return <p className="hr-empty">papan pesanan kosong. pesanan baru ditempel satu tiap hari, dan tidak pernah kedaluwarsa.</p>
  return (
    <ul className="tk-list">
      {board.map((o) => {
        // buket terbaik di etalase yang cocok (bintang paling banyak)
        let best = -1
        shelf.forEach((b, i) => {
          if (boardFits(o, b) && (best < 0 || b.stars + (b.fresh ? 2 : 0) > shelf[best].stars + (shelf[best].fresh ? 2 : 0))) best = i
        })
        return (
          <li key={o.id}>
            <MenuIcon id={o.f} />
            <div>
              <b>{REGULARS[o.who].name}</b>
              <span>buket {bqName(o)}</span>
              <small>hadiah 2× harga + 1 bibit · ditempel {o.id.slice(5).split('-').reverse().join('/')}</small>
            </div>
            <button
              className="px-btn primary"
              disabled={best < 0}
              onClick={() => {
                const r = fulfill(o.id, best)
                if (!r) return
                snd.sparkle()
                markPlayDay()
                toast(`pesanan papan selesai · ${r.pay ? `+${r.pay} ✿` : '+1 cap toko'} · +1 bibit ${FARM_SEEDS[r.seed].name.toLowerCase()}`, 3000)
              }}
            >
              {best >= 0 ? 'penuhi' : 'rangkai dulu'}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function Langganan() {
  const regs = useGame((s) => s.shop?.bunga?.regs ?? {})
  return (
    <ul className="tk-list tk-regs">
      {REG_IDS.map((k) => {
        const R = REGULARS[k]
        const n = regs[k] ?? 0
        return (
          <li key={k}>
            <MenuIcon id={R.fav} />
            <div>
              <b>{R.name}</b>
              <small>suka {menuOf(R.fav).name.toLowerCase()}</small>
              <span className="hr-stamps tk-stamps" aria-label={`kartu ${n} dari ${CAP_MAX}`}>
                {Array.from({ length: CAP_MAX }, (_, i) => (
                  <i key={i} className={(i < n ? 'on' : '') + ((CAP_AT as readonly number[]).includes(i + 1) ? ' gift' : '')} />
                ))}
              </span>
              {CAP_AT.map((at, j) => n >= at && <q key={at}>{R.cap[j]}</q>)}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function Khusus() {
  const g = useGame()
  const open = ordersOpen(g)
  const o = g.orders.melati
  if (!open || !o)
    return <p className="hr-empty">pesanan khusus Bu Melati mulai datang setelah urusan Antar Pesanan dengan Pak Roti selesai.</p>
  const on = g.orders.taken === 'melati'
  return (
    <div className="tk-khusus">
      <p>
        <b>{o.who}</b> {bouquetText(o)}
      </p>
      <small className="hr-dim">dirangkai di toko Bu Melati di desa · dibayar penuh 25-40 ✿ untuk pesanan khusus pertama tiap hari · tidak pernah kedaluwarsa</small>
      {on ? (
        <div className="hr-acts">
          <span className="hr-chip">sudah kamu ambil · datangi Bu Melati</span>
          <button className="px-btn" onClick={() => takeOrder(null)}>
            nanti saja
          </button>
        </div>
      ) : (
        <button className="px-btn primary" onClick={() => (takeOrder('melati'), snd.confirm(), toast('pesanan dicatat · datangi Bu Melati di desa untuk merangkainya', 2800))}>
          ambil pesanan
        </button>
      )}
    </div>
  )
}

function Level() {
  const served = useGame((s) => s.shop?.bunga?.served ?? 0)
  const lvl = levelOf(served)
  return (
    <div>
      <p className="tk-lead">
        <b>Level {lvl}</b> · {served} pelanggan dilayani{LEVELS[lvl] !== undefined ? ` · level ${lvl + 1} di ${LEVELS[lvl]}` : ' · level tertinggi'}
      </p>
      <ul className="tk-levels">
        {LEVELS.map((at, i) => (
          <li key={i} className={i + 1 <= lvl ? 'on' : ''}>
            <b>{i + 1}</b>
            <span>{UNLOCKS[i + 1]}</span>
            <small>{at} pelanggan</small>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Dekor() {
  const save = useGame((s) => s.shop?.bunga)
  const kelopak = useGame((s) => s.kelopak)
  const lvl = levelOf(save?.served ?? 0)
  return (
    <div className="tk-dekor">
      <p className="hr-dim">
        beli sekali, langsung terpasang di toko. pilihan lama tetap milikmu dan bisa dipasang lagi gratis. ✿ {kelopak}
      </p>
      {SHOP_DECOR.bunga.map((sl) => {
        const now = decorPick(save?.decor ?? {}, sl)
        return (
          <section key={sl.id}>
            <h3>
              {sl.name} <small>· {sl.where}</small>
            </h3>
            <div className="tk-opts">
              {sl.opts.map((o) => {
                const own = decorOwned(sl.id, o.id)
                const locked = !own && !!o.level && lvl < o.level
                const state = now === o.id ? 'terpasang' : own ? 'pasang' : locked ? `level ${o.level}` : o.price ? `${o.price} ✿` : 'gratis'
                return (
                  <button
                    key={o.id}
                    className={'tk-opt' + (now === o.id ? ' on' : '')}
                    disabled={now === o.id || locked}
                    onClick={() => {
                      const r = setShopDecor(sl.id, o.id)
                      if (r === 'ok') snd.sparkle()
                      else if (r === 'kurang') toast(`kelopaknya belum cukup · butuh ${o.price} ✿, tabung pelan-pelan saja`, 2600)
                    }}
                  >
                    <span className="tk-swatch" aria-hidden>
                      {o.sw.length ? o.sw.map((c) => <i key={c} style={{ background: c }} />) : <i className="none" />}
                    </span>
                    <span>{o.name}</span>
                    <small>{state}</small>
                  </button>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------------------------------------- akar
export default function TokoHud() {
  const book = useShop((r) => r.book)
  const fade = useShop((r) => r.on)
  if (!fade) return null
  return (
    <div className="tk-hud">
      <div className="tk-layer" aria-live="polite">
        <Shelf />
        <Customers />
        <Pops />
      </div>
      <Head />
      <Side />
      <Tray />
      {book && <BookPanel book={book} />}
    </div>
  )
}
