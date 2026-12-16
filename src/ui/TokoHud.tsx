import { useEffect, useState } from 'react'
import { snd } from '../audio'
import { FlowerIcon } from '../apps/Florist'
import type { FlowerId } from '../content'
import { markPlayDay } from '../daily'
import { boardFits, FARM_SEEDS, fulfill, STEMS } from '../lapak'
import { bouquetText, cakeText, ensureOrders, ordersOpen, takeOrder } from '../orders'
import {
  canServe,
  decorOwned,
  fitsItem,
  freshOk,
  isBread,
  itemLabel,
  openMenuBunga,
  openMenuRoti,
  ovenLive,
  papersOpen,
  rest,
  ribbonsOpen,
  setBook,
  setShopDecor,
  setTop,
  shelfCap,
  shelfOf,
  tapBucket,
  tapCust,
  tapDough,
  tapOven,
  tapPaper,
  tapRibbon,
  tapShelf,
  toggleBig,
  topsOpen,
  useShop,
  type Book,
  type Cust,
  type Item,
  type TapResult,
} from '../shop'
import {
  BAKE_SEC,
  CAP_AT,
  CAP_MAX,
  decorPick,
  isRoti,
  itemName,
  LEVELS,
  levelOf,
  menuOf,
  paperOf,
  REGULARS,
  ribbonOf,
  rotiOf,
  SHOP_DECOR,
  SHOPS,
  topOf,
  type MenuId,
  type RotiId,
  type ShopId,
} from '../shopData'
import { useGame } from '../store'
import { toast } from '../toast'
import { exitToko, tagRef } from '../world/tokoView'
import { Icon } from './icons'
import './toko.css'

// HUD toko (SPEC Fase 3-4, Fase 5a). Satu HUD untuk semua toko: Toko Bunga (meja rangkai) & Toko Roti (oven).
// Semua target ≥56 px, ditempel ke titik 3D lewat tokoView.tags (adegan menulis posisi tiap frame).
// Alur layani: ketuk pelanggan → ketuk barang yang berpendar (atau langsung barangnya kalau hanya satu pelanggan
// cocok). Rangkai: ember → kertas → pita. Oven: ketuk adonan → matang 20 dtk → ketuk slot = ke etalase.
// Tidak ada timer, angka kombo, atau kata gagal. Roti tidak pernah gosong.

const SEEDS = new Set<string>(['mawar', 'tulip', 'melati', 'matahari', 'lavender'])
/** ikon 2D roti (SVG di DOM, bukan tekstur WebGL) */
function RotiIcon({ id }: { id: RotiId }) {
  const [a, b] = rotiOf(id).colors
  const ink = { stroke: '#0003', strokeWidth: 1.5 }
  return (
    <svg viewBox="0 0 64 64" aria-hidden>
      <ellipse cx="32" cy="52" rx="24" ry="6" fill="#fffaf2" {...ink} />
      {id === 'sobek' && [20, 32, 44].map((x, i) => <circle key={i} cx={x} cy={i === 1 ? 34 : 40} r="11" fill={a} {...ink} />)}
      {id === 'tawar' && (
        <>
          <rect x="14" y="30" width="36" height="20" rx="3" fill={b} {...ink} />
          <ellipse cx="32" cy="30" rx="19" ry="10" fill={a} {...ink} />
        </>
      )}
      {id === 'donat' && (
        <>
          <circle cx="32" cy="38" r="17" fill={a} {...ink} />
          <circle cx="32" cy="36" r="13" fill={b} />
          <circle cx="32" cy="38" r="5" fill="#fffaf2" {...ink} />
        </>
      )}
      {id === 'croissant' && <path d="M10 44 Q32 14 54 44 Q44 38 32 40 Q20 38 10 44Z" fill={a} {...ink} />}
      {id === 'pandan' && (
        <>
          <path d="M14 48 L18 26 H46 L50 48Z" fill={a} {...ink} />
          <ellipse cx="32" cy="26" rx="14" ry="4" fill={b} {...ink} />
        </>
      )}
      {id === 'abon' && (
        <>
          <ellipse cx="32" cy="42" rx="20" ry="11" fill={a} {...ink} />
          <ellipse cx="32" cy="34" rx="13" ry="6" fill={b} />
        </>
      )}
      {id === 'lapis' && [0, 1, 2, 3, 4].map((k) => <rect key={k} x="16" y={26 + k * 5} width="32" height="5" fill={k % 2 ? b : a} />)}
      {(id === 'klepon' || id === 'onde') &&
        [
          [22, 42],
          [42, 42],
          [32, 32],
        ].map(([x, y], i) => (
          <g key={i}>
            <circle cx={x} cy={y} r="9" fill={a} {...ink} />
            <circle cx={x - 3} cy={y - 3} r="1.6" fill={b} />
            <circle cx={x + 3} cy={y - 1} r="1.6" fill={b} />
          </g>
        ))}
    </svg>
  )
}
function ItemIcon({ id }: { id: string }) {
  if (isRoti(id)) return <RotiIcon id={id} />
  if (SEEDS.has(id)) return <FlowerIcon id={id as FlowerId} />
  const c = menuOf(id as MenuId).colors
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

function feedback(r: TapResult) {
  if (r.kind === 'served') {
    snd.good()
    snd.combo(Math.min(8, useShop.getState().streak))
  } else if (r.kind === 'select') snd.tap()
  else if (r.kind === 'none') snd.pop()
}
const useShopId = () => useShop((r) => r.shop)

// ---------------------------------------------------------------------------------------------- kepala & tombol
function Head({ shop }: { shop: ShopId }) {
  const served = useGame((s) => s.shop?.[shop]?.served ?? 0)
  const kelopak = useGame((s) => s.kelopak)
  const lvl = levelOf(served)
  const next = LEVELS[lvl]
  const prev = LEVELS[lvl - 1]
  const k = next === undefined ? 1 : (served - prev) / (next - prev)
  return (
    <div className="tk-head">
      <span className="tk-title">
        <Icon name={shop === 'roti' ? 'bread' : 'flower'} size={18} /> {SHOPS[shop].name} · level {lvl}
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
      <button className="tk-round" onClick={() => (snd.open(), setBook(useShop.getState().shop === 'roti' ? 'langganan' : 'papan'))} aria-label="buku toko">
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
function Customers({ shop }: { shop: ShopId }) {
  const custs = useShop((r) => r.custs)
  const sel = useShop((r) => r.sel)
  const shelf = useGame((s) => shelfOf(shop, s))
  const regs = useGame((s) => s.shop?.[shop]?.regs)
  const selShelf = sel?.kind === 'shelf' ? shelf[sel.i] : null
  return (
    <>
      {custs.map((c) => (
        <CustTag key={c.key} c={c} on={sel?.kind === 'cust' && sel.key === c.key} glow={!!selShelf && canServe(c) && fitsItem(c, selShelf)} stamp={c.reg ? (regs?.[c.reg] ?? 0) : null} roti={shop === 'roti'} />
      ))}
    </>
  )
}
function CustTag({ c, on, glow, stamp, roti }: { c: Cust; on: boolean; glow: boolean; stamp: number | null; roti: boolean }) {
  const live = canServe(c)
  // gelembung melebar MENJAUH dari Putri & pelanggan lain (titik kiri & bangku ke kiri, depan & kanan ke kanan);
  // jangkarnya dijepit supaya gelembung (maks 200 px) tetap utuh di layar
  const left = c.stand === 0 || c.seat >= 0
  // titik depan-tengah (stand 1) berdiri tepat di depan Putri: gelembungnya turun ke samping kepala (lihat toko.css)
  return (
    <>
      <div ref={tagRef('h:' + c.key)} className="tk-anchor" data-clamp="110" data-cl={left ? 196 : 44} data-cr={left ? 44 : 196} data-clampy="96">
        <div className={`tk-bubble st-${c.state} ${left ? 'to-l' : 'to-r'}` + (c.stand === 1 && c.seat < 0 ? ' front' : '') + (on ? ' on' : '')}>
          <b>
            {c.who}
            {stamp !== null && (
              <small>
                {' '}
                · kartu {stamp}/{CAP_MAX}
              </small>
            )}
          </b>
          <p>{c.line}</p>
          {live && (
            <span className="tk-want">
              {c.want ? <ItemIcon id={c.want} /> : <Icon name={roti ? 'bread' : 'flower'} size={16} />}
              {c.want ? itemName(c.want).toLowerCase() : roti ? 'roti apa saja' : 'buket apa saja'}
              {c.big && <em>besar</em>}
              {c.top && <em>{topOf(c.top)!.name.toLowerCase()}</em>}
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
const slotText = (b: Item) => (isBread(b) ? (b.top ? topOf(b.top)!.name.slice(0, 5) : 'polos') : b.big ? 'B' : 'K')
function Shelf({ shop }: { shop: ShopId }) {
  const shelf = useGame((s) => shelfOf(shop, s))
  useGame((s) => s.shop?.[shop]?.served) // kapasitas ikut level
  const sel = useShop((r) => r.sel)
  const custs = useShop((r) => r.custs)
  const cap = shelfCap(shop)
  const selC = sel?.kind === 'cust' ? custs.find((c) => c.key === sel.key) : undefined
  const waiting = custs.filter(canServe)
  // di-dock di tepi layar (bukan di atas etalase 3D, supaya barang 3D tetap terlihat); posisi lewat CSS per orientasi
  return (
    <div className="tk-shelf-dock">
      <b className="tk-shelf-title" aria-hidden>
        etalase {shelf.length}/{cap}
      </b>
      <div className="tk-shelf" role="group" aria-label={`etalase ${shelf.length} dari ${cap}`}>
        {Array.from({ length: cap }, (_, i) => {
          const b = shelf[i]
          const glow = !!b && !!selC && fitsItem(selC, b)
          const hint = !!b && !selC && waiting.some((c) => fitsItem(c, b))
          const picked = sel?.kind === 'shelf' && sel.i === i
          return (
            <button
              key={i}
              className={'tk-slot' + (b ? ' full' : '') + (glow ? ' glow' : '') + (hint ? ' hint' : '') + (picked ? ' on' : '') + (b?.fresh ? ' fresh' : '')}
              disabled={!b}
              aria-label={b ? `${isBread(b) ? '' : 'buket '}${itemLabel(b)} ${b.stars} bintang` : 'slot kosong'}
              onClick={() => feedback(tapShelf(i))}
            >
              {b && (
                <>
                  <ItemIcon id={b.f} />
                  <small>
                    {slotText(b)} {'★'.repeat(b.stars)}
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

// ---------------------------------------------------------------------------------------------- meja rangkai (bunga)
function Tray() {
  const prep = useShop((r) => r.prep)
  const big = useShop((r) => r.big)
  const sel = useShop((r) => r.sel)
  const custs = useShop((r) => r.custs)
  const barn = useGame((s) => s.lapak.barn)
  useGame((s) => s.shop?.bunga?.served)
  const shelfN = useGame((s) => s.lapak.shelf.length)
  const [pickFlower, setPickFlower] = useState(false)
  const menu = openMenuBunga()
  const selC = sel?.kind === 'cust' ? custs.find((c) => c.key === sel.key) : undefined
  const wantHint = selC?.want && !useGame.getState().lapak.shelf.some((b) => fitsItem(selC, b)) ? selC : undefined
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
            untuk {wantHint.who}: {itemName(wantHint.want!).toLowerCase()}
            {wantHint.big ? ' besar' : ''}
          </small>
        ) : (
          <small>
            etalase {shelfN}/{shelfCap('bunga')}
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
                <ItemIcon id={m.id} />
                <span>{m.name}</span>
                {stems >= STEMS.kecil && <em className="tk-leaf">{stems}</em>}
              </button>
            )
          })}
        {step !== 'bunga' && M && (
          <>
            <button className="tk-pick on" onClick={() => setPickFlower(true)} aria-label={`ganti bunga (sekarang ${M.name})`}>
              <ItemIcon id={M.id} />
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

// ---------------------------------------------------------------------------------------------- oven (roti)
/** cincin progres di atas mulut oven (ditempel ke titik 3D slot). Matang = berkilau, tetap hangat selamanya. */
function OvenRings() {
  // dibulatkan ke 0,25 dtk supaya HUD tidak dirender ulang tiap frame
  useShop((r) => r.heat.map((h) => Math.ceil(h * 4)).join(','))
  useGame((s) => s.shop?.roti?.oven)
  const o = ovenLive()
  return (
    <>
      {o.map((x, i) => (
        <div key={i} ref={tagRef('oven:' + i)} className="tk-anchor" data-clamp="36">
          {x && (
            <button
              className={'tk-ovenring' + (x.left <= 0 ? ' ready' : '')}
              style={{ ['--k' as string]: String(1 - x.left / BAKE_SEC) }}
              aria-label={x.left > 0 ? `${itemName(x.f)} sedang dipanggang` : `${itemName(x.f)} matang, pindahkan ke etalase`}
              onClick={() => ovenTap(i)}
            >
              <RotiIcon id={x.f} />
            </button>
          )}
        </div>
      ))}
    </>
  )
}
function ovenTap(i: number) {
  const r = tapOven(i)
  if (r && typeof r === 'object') snd.sparkle()
  else if (r === 'penuh' || r === 'belum') snd.pop()
}
function OvenTray() {
  const sel = useShop((r) => r.sel)
  const custs = useShop((r) => r.custs)
  const top = useShop((r) => r.top)
  useShop((r) => r.heat.map((h) => (h > 0 ? 1 : 0)).join(','))
  useGame((s) => s.shop?.roti?.oven)
  const flour = useGame((s) => s.shop?.roti?.flour ?? 0)
  const stockN = useGame((s) => s.shop?.roti?.stock?.length ?? 0)
  useGame((s) => s.shop?.roti?.served)
  const menu = openMenuRoti()
  const tops = topsOpen()
  const o = ovenLive()
  const selC = sel?.kind === 'cust' ? custs.find((c) => c.key === sel.key) : undefined
  const wantHint = selC?.want && !shelfOf('roti').some((b) => fitsItem(selC, b)) ? selC : undefined
  const full = o.every((x) => x)
  return (
    <section className="tk-tray" aria-label="oven roti">
      <header>
        <b>Oven</b>
        <span className="tk-tops" role="group" aria-label="taburan saat roti matang dipindah ke etalase">
          <small>taburan</small>
          <button className={'tk-sw rib' + (top === '' ? ' on' : '')} style={{ background: '#fffaf2' }} onClick={() => (setTop(''), snd.tap())} aria-pressed={top === ''}>
            <span>polos</span>
          </button>
          {tops.map((t) => (
            <button key={t.id} className={'tk-sw rib' + (top === t.id ? ' on' : '') + (wantHint?.top === t.id ? ' glow' : '')} style={{ background: t.color }} onClick={() => (setTop(t.id), snd.tap())} aria-pressed={top === t.id}>
              <span>{t.name}</span>
            </button>
          ))}
        </span>
        {wantHint ? (
          <small className="tk-hintline">
            untuk {wantHint.who}: {itemName(wantHint.want!).toLowerCase()}
            {wantHint.top ? ` + ${topOf(wantHint.top)!.name.toLowerCase()}` : ''}
          </small>
        ) : (
          <small>
            <span className="tk-flour" aria-label={`${flour} sak tepung kincir`}>
              tepung kincir {flour}
            </span>{' '}
            · etalase {stockN}/{shelfCap('roti')}
          </small>
        )}
      </header>
      <div className="tk-row">
        {o.map((x, i) => (
          <button
            key={'o' + i}
            className={'tk-oven' + (x ? (x.left <= 0 ? ' ready' : ' baking') : '')}
            style={x ? { ['--k' as string]: String(1 - x.left / BAKE_SEC) } : undefined}
            disabled={!x}
            onClick={() => ovenTap(i)}
            aria-label={x ? (x.left > 0 ? `slot ${i + 1}: ${itemName(x.f)} sedang dipanggang` : `slot ${i + 1}: ${itemName(x.f)} matang, ketuk untuk ke etalase`) : `slot ${i + 1} kosong`}
          >
            {x ? <RotiIcon id={x.f} /> : <Icon name="flame" size={18} />}
            <span>{x ? (x.left > 0 ? 'memanggang' : 'hangat') : 'kosong'}</span>
            {x?.fresh && <em className="tk-leaf">★</em>}
          </button>
        ))}
        <span className="tk-sep" aria-hidden />
        {menu.map((m) => (
          <button
            key={m.id}
            className={'tk-pick' + (wantHint?.want === m.id ? ' glow' : '')}
            disabled={full}
            onClick={() => {
              if (tapDough(m.id) !== false) snd.tap()
              else snd.pop()
              if (wantHint?.top && wantHint.want === m.id) setTop(wantHint.top)
            }}
            aria-label={`adonan ${m.name}${full ? ', oven penuh' : ''}`}
          >
            <RotiIcon id={m.id} />
            <span>{m.name}</span>
          </button>
        ))}
      </div>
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
function BookPanel({ book, shop }: { book: Exclude<Book, null>; shop: ShopId }) {
  // Toko Roti tidak punya papan pesanan (papan milik Toko Bunga & kebun)
  const tabs = TABS.filter(([k]) => shop === 'bunga' || k !== 'papan')
  return (
    <div className="tk-book-wrap" role="dialog" aria-label="buku toko">
      <div className="tk-book hr">
        <nav className="hr-tabs" role="tablist">
          {tabs.map(([k, t]) => (
            <button key={k} role="tab" aria-selected={book === k} className={book === k ? 'on' : ''} onClick={() => (snd.page(), setBook(k))}>
              {t}
            </button>
          ))}
        </nav>
        <div className="tk-book-body">
          {book === 'papan' && shop === 'bunga' && <Papan />}
          {book === 'langganan' && <Langganan shop={shop} />}
          {book === 'khusus' && (shop === 'roti' ? <KhususRoti /> : <Khusus />)}
          {book === 'level' && <Level shop={shop} />}
          {book === 'dekor' && <Dekor shop={shop} />}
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
            <ItemIcon id={o.f} />
            <div>
              <b>{REGULARS[o.who].name}</b>
              <span>buket {`${itemName(o.f).toLowerCase()} ${o.big ? 'besar' : 'kecil'}`}</span>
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

function Langganan({ shop }: { shop: ShopId }) {
  const regs = useGame((s) => s.shop?.[shop]?.regs ?? {})
  const D = SHOPS[shop]
  return (
    <ul className="tk-list tk-regs">
      {D.regIds.map((k) => {
        const R = D.regulars[k]
        const n = regs[k] ?? 0
        return (
          <li key={k}>
            <ItemIcon id={R.fav} />
            <div>
              <b>{R.name}</b>
              <small>suka {itemName(R.fav).toLowerCase()}</small>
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
  if (!open || !o) return <p className="hr-empty">pesanan khusus Bu Melati mulai datang setelah urusan Antar Pesanan dengan Pak Roti selesai.</p>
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

/** pesanan khusus Toko Roti: kue lewat dapur Bakery.tsx yang ada (overlay di atas toko; waktu toko ikut berhenti) */
function KhususRoti() {
  const g = useGame()
  const open = ordersOpen(g)
  const o = g.orders.roti
  useEffect(() => {
    if (open && !o) ensureOrders()
  }, [open, o])
  if (!open) return <p className="hr-empty">pesanan kue khusus datang setelah urusan Antar Pesanan dengan Pak Roti selesai.</p>
  if (!o) return null
  return (
    <div className="tk-khusus">
      <p>
        <b>{o.who}</b> pesan {cakeText(o)}
      </p>
      <small className="hr-dim">dimasak di dapur Pak Roti · dibayar penuh 25-40 ✿ untuk pesanan khusus pertama tiap hari (ikut batas jualan gabungan) · tidak pernah kedaluwarsa</small>
      <button
        className="px-btn primary"
        onClick={() => {
          snd.confirm()
          setBook(null)
          useGame.getState().show('bakery')
        }}
      >
        masak di dapur
      </button>
    </div>
  )
}

function Level({ shop }: { shop: ShopId }) {
  const served = useGame((s) => s.shop?.[shop]?.served ?? 0)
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
            <span>{SHOPS[shop].unlocks[i + 1]}</span>
            <small>{at} pelanggan</small>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Dekor({ shop }: { shop: ShopId }) {
  const save = useGame((s) => s.shop?.[shop])
  const kelopak = useGame((s) => s.kelopak)
  const lvl = levelOf(save?.served ?? 0)
  return (
    <div className="tk-dekor">
      <p className="hr-dim">beli sekali, langsung terpasang di toko. pilihan lama tetap milikmu dan bisa dipasang lagi gratis. ✿ {kelopak}</p>
      {SHOP_DECOR[shop].map((sl) => {
        const now = decorPick(save?.decor ?? {}, sl)
        return (
          <section key={sl.id}>
            <h3>
              {sl.name} <small>· {sl.where}</small>
            </h3>
            <div className="tk-opts">
              {sl.opts.map((o) => {
                const own = decorOwned(sl.id, o.id, undefined, shop)
                const locked = !own && !!o.level && lvl < o.level
                const state = now === o.id ? 'terpasang' : own ? 'pasang' : locked ? `level ${o.level}` : o.price ? `${o.price} ✿` : 'gratis'
                return (
                  <button
                    key={o.id}
                    className={'tk-opt' + (now === o.id ? ' on' : '')}
                    disabled={now === o.id || locked}
                    onClick={() => {
                      const r = setShopDecor(sl.id, o.id, shop)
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
  const shop = useShopId()
  if (!fade) return null
  return (
    <div className={'tk-hud tk-' + shop}>
      <div className="tk-layer" aria-live="polite">
        <Shelf shop={shop} />
        {/* cincin oven di bawah gelembung pelanggan (gelembung tidak tertutup cincin) */}
        {shop === 'roti' && <OvenRings />}
        <Customers shop={shop} />
        <Pops />
      </div>
      <Head shop={shop} />
      <Side />
      {shop === 'roti' ? <OvenTray /> : <Tray />}
      {book && <BookPanel book={book} shop={shop} />}
    </div>
  )
}
