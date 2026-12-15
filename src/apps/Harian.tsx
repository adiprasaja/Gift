import { useEffect, useMemo, useState } from 'react'
import { snd } from '../audio'
import { useLapakTab } from '../world/harian'
import { markPlayDay } from '../daily'
import { festAdd } from '../festival'
import {
  arrange,
  boardFits,
  buySeed,
  canArrange,
  clock,
  FARM_SEEDS,
  fits,
  fulfill,
  harvest,
  harvestAll,
  LAPAK_PAPERS,
  LAPAK_RIBBONS,
  LEVELS,
  levelOf,
  lp,
  MATCH,
  openStall,
  pass,
  plant,
  PRICE,
  ready,
  REG_IDS,
  REGULARS,
  seenNews,
  SEED_IDS,
  serve,
  SHELF_MAX,
  STEMS,
  starsOf,
  tickLapak,
  useStall,
  visibleCustomers,
  water,
  waterAll,
  WEATHER_NAME,
  withShop,
  AWAY_GIFT,
  seedStock,
  type Customer,
  type News,
} from '../lapak'
import { sfx } from '../sfx'
import { useGame, type Bq, type Plot, type SeedId } from '../store'
import { toast } from '../toast'
import { Icon } from '../ui/icons'
import { BouquetArt, FlowerIcon } from './Florist'

// Panel 2D dunia harian (Fase 1). Semuanya tanpa waktu, tanpa gagal, tanpa barang hilang.
// Panel ini menutupi layar → dunia 3D berhenti digambar (Stage `covered`).

// served/regs tinggal di shop.bunga (cozy v2): digabung di sini supaya panel tetap membaca L.served / L.regs
const useLapak = () => {
  const L = useGame((s) => s.lapak)
  const b = useGame((s) => s.shop.bunga)
  return useMemo(() => withShop(L, b), [L, b])
}
const seedName = (s: SeedId) => FARM_SEEDS[s].name

// sekali per sesi lapak: menyalakan satu lentera festival (sama seperti kegiatan Pulau Cemara)
let festDone = false
function onSold() {
  markPlayDay()
  if (!festDone) {
    festDone = true
    festAdd('lapak')
  }
}

// saldo dompet kelopak ✿ (satu dompet untuk barang, cozy v2)
function Kelopak() {
  const n = useGame((s) => s.kelopak)
  return (
    <span className="hr-keping" aria-label={`${n} kelopak`}>
      <i aria-hidden>✿</i>
      {n}
    </span>
  )
}

// gambar petak: tanah → tunas → kuncup → mekar
function PlotArt({ p }: { p: Plot }) {
  const wet = p.w === clock.today()
  if (!p.s)
    return (
      <svg viewBox="0 0 64 64" className="hr-plot-art" aria-hidden>
        <ellipse cx="32" cy="50" rx="26" ry="9" fill={wet ? '#6b4a33' : '#8a6446'} />
        <path d="M14 48 h36" stroke="#a37a55" strokeWidth="2" strokeLinecap="round" strokeDasharray="3 5" />
      </svg>
    )
  const S = FARM_SEEDS[p.s]
  const t = p.g / S.need
  if (t >= 1)
    return (
      <span className="hr-plot-art bloom">
        <FlowerIcon id={p.s} />
      </span>
    )
  return (
    <svg viewBox="0 0 64 64" className="hr-plot-art" aria-hidden>
      <ellipse cx="32" cy="50" rx="26" ry="9" fill={wet ? '#6b4a33' : '#8a6446'} />
      <path d={`M32 48 C32 ${44 - t * 18} 31 ${40 - t * 20} 32 ${36 - t * 22}`} stroke="#4f9a4a" strokeWidth="3" fill="none" />
      <path d={`M32 ${44 - t * 8} C24 ${40 - t * 8} 21 ${42 - t * 8} 19 ${45 - t * 8} C25 ${47 - t * 8} 29 ${46 - t * 8} 32 ${44 - t * 8}Z`} fill="#63b25c" />
      {t >= 0.5 && <circle cx="32" cy={34 - t * 22} r="5" fill={S.color} stroke={S.center} strokeWidth="1.5" />}
    </svg>
  )
}

function plotStatus(p: Plot) {
  if (!p.s) return 'kosong · tanam bibit'
  const S = FARM_SEEDS[p.s]
  if (ready(p)) return 'siap panen'
  const left = S.need - p.g
  const today = clock.today()
  const wet = p.w === today
  // tiap hari +1, siram hari ini +1 → perkiraan ramah (tanpa jam, tanpa hitung mundur)
  const days = wet ? left : Math.ceil(left / 2)
  return `${wet ? 'sudah disiram · ' : ''}${days <= 1 ? 'mekar besok' : `mekar ±${days} hari lagi`}`
}

// ---------------------------------------------------------------------------------------------- kebun
export function KebunPanel({ onClose }: { onClose: () => void }) {
  const L = useLapak()
  const [pick, setSel] = useState<SeedId>(() => SEED_IDS.find((s) => (lp().seeds[s] ?? 0) > 0) ?? 'mawar')
  // bibit terpilih habis → pakai bibit lain yang masih ada (tombol "tanam" tidak mati padahal kantong masih berisi)
  const sel = (L.seeds[pick] ?? 0) > 0 ? pick : (SEED_IDS.find((s) => (L.seeds[s] ?? 0) > 0) ?? pick)
  const [shop, setShop] = useState(false)
  useEffect(() => tickLapak(), [])
  const lvl = levelOf(L.served)
  const anyWater = L.plots.some((p) => p.s && !ready(p) && p.w !== clock.today())
  const anyReady = L.plots.some(ready)
  const doHarvest = (n: number) => {
    if (!n) return
    snd.sparkle()
    toast(`panen ${n} tangkai · disimpan di keranjang, tidak akan layu`, 2400)
    markPlayDay()
  }
  return (
    <div className="hr hr-kebun">
      <header className="hr-top">
        <span className="hr-chip">
          <Icon name="flower" size={16} /> Kebun Bukit Kincir
        </span>
        <Kelopak />
      </header>
      <div className="hr-acts">
        <button className="px-btn" disabled={!anyWater} onClick={() => (waterAll() ? (sfx('fx_pop', 0.4), toast('kebun sudah disiram · tumbuh lebih cepat hari ini', 2200)) : null)}>
          siram semua
        </button>
        <button className="px-btn primary" disabled={!anyReady} onClick={() => doHarvest(harvestAll())}>
          panen semua
        </button>
      </div>
      <ul className="hr-plots">
        {L.plots.map((p, i) => (
          <li key={i} className={'hr-plot' + (ready(p) ? ' ready' : '') + (p.w === clock.today() ? ' wet' : '')}>
            <PlotArt p={p} />
            <b>{p.s ? seedName(p.s) : `Petak ${i + 1}`}</b>
            <small>{plotStatus(p)}</small>
            {ready(p) ? (
              <button className="hr-mini primary" onClick={() => doHarvest(harvest(i))}>
                panen
              </button>
            ) : p.s ? (
              <button className="hr-mini" disabled={p.w === clock.today()} onClick={() => water(i) && sfx('fx_pop', 0.35)}>
                {p.w === clock.today() ? 'basah' : 'siram'}
              </button>
            ) : (
              <button className="hr-mini" disabled={(L.seeds[sel] ?? 0) < 1} onClick={() => plant(i, sel) && sfx('fx_pop', 0.35)}>
                tanam {seedName(sel).toLowerCase()}
              </button>
            )}
          </li>
        ))}
      </ul>
      <section className="hr-sec">
        <h3>Bibit</h3>
        <div className="hr-seeds">
          {SEED_IDS.filter((s) => lvl >= FARM_SEEDS[s].level || (L.seeds[s] ?? 0) > 0).map((s) => (
            <button key={s} className={'hr-seed' + (sel === s ? ' on' : '')} onClick={() => setSel(s)}>
              <FlowerIcon id={s} />
              <span>{seedName(s)}</span>
              <em>{L.seeds[s] ?? 0}</em>
            </button>
          ))}
        </div>
        <button className="hr-link" onClick={() => setShop((v) => !v)}>
          {shop ? 'tutup kios bibit' : 'ambil bibit gratis di kios Mbak Sekar'}
        </button>
        {shop && (
          <div className="hr-buy">
            {SEED_IDS.map((s) => {
              const S = FARM_SEEDS[s]
              const locked = lvl < S.level
              const full = (L.seeds[s] ?? 0) >= seedStock()
              return (
                <button key={s} className="hr-buy-row" disabled={locked || full} onClick={() => buySeed(s) && snd.pop()}>
                  <span>{S.name}</span>
                  <small>{locked ? `terbuka di level lapak ${S.level}` : `mekar dalam ${S.need === 2 ? '1-2' : '2-4'} hari · panen ${S.yield} tangkai`}</small>
                  <span className="hr-free">{full ? 'cukup dulu' : 'gratis'}</span>
                </button>
              )
            })}
          </div>
        )}
      </section>
      <section className="hr-sec">
        <h3>Keranjang panen</h3>
        <p className="hr-barn">
          {SEED_IDS.filter((s) => (L.barn[s] ?? 0) > 0).map((s) => (
            <span key={s}>
              {seedName(s)} <b>{L.barn[s]}</b>
            </span>
          ))}
          {!SEED_IDS.some((s) => (L.barn[s] ?? 0) > 0) && <span className="hr-dim">masih kosong. bunga hasil panen tidak pernah layu.</span>}
        </p>
      </section>
      <footer className="hr-foot">
        <span className="hr-dim">bunga tetap tumbuh walau tidak disiram, hanya lebih pelan. tidak ada yang layu.</span>
        <button className="px-btn" onClick={onClose}>
          selesai
        </button>
      </footer>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------- lapak
type Tab = 'rangkai' | 'jual' | 'papan' | 'langganan'
export function LapakPanel({ onClose }: { onClose: () => void }) {
  const L = useLapak()
  const [tab, setTab] = useState<Tab>(() => useLapakTab.getState().tab ?? (lp().shelf.length ? 'jual' : 'rangkai'))
  useEffect(() => tickLapak(), [])
  const lvl = levelOf(L.served)
  const next = LEVELS[lvl]
  return (
    <div className="hr hr-lapak">
      <header className="hr-top">
        <span className="hr-chip">
          <Icon name="bag" size={16} /> Lapak Bunga · level {lvl}
          {next !== undefined && <small> · {L.served}/{next} pelanggan</small>}
        </span>
        <Kelopak />
      </header>
      <nav className="hr-tabs" role="tablist">
        {(
          [
            ['rangkai', 'Rangkai'],
            ['jual', `Jualan (${L.shelf.length}/${SHELF_MAX})`],
            ['papan', `Papan (${L.board.length})`],
            ['langganan', 'Langganan'],
          ] as [Tab, string][]
        ).map(([k, t]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
            {t}
          </button>
        ))}
      </nav>
      {tab === 'rangkai' && <Rangkai onSell={() => setTab('jual')} />}
      {tab === 'jual' && <Jual onRangkai={() => setTab('rangkai')} />}
      {tab === 'papan' && <Papan />}
      {tab === 'langganan' && <Langganan />}
      <footer className="hr-foot">
        <span className="hr-dim">harga tetap · buket di rak tidak pernah layu · tutup kapan saja</span>
        <button className="px-btn" onClick={onClose}>
          tutup lapak
        </button>
      </footer>
    </div>
  )
}

function ShelfRow({ shelf, pick, can }: { shelf: Bq[]; pick?: (i: number) => void; can?: (b: Bq) => boolean }) {
  return (
    <ul className="hr-shelf">
      {Array.from({ length: SHELF_MAX }, (_, i) => {
        const b = shelf[i]
        const ok = b && can ? can(b) : false
        return (
          <li key={i} className={(b ? 'full' : '') + (ok ? ' fit' : '')}>
            {b ? (
              <button disabled={!pick || !ok} onClick={() => pick?.(i)} aria-label={`${b.big ? 'buket besar' : 'buket kecil'} ${seedName(b.f)}`}>
                <FlowerIcon id={b.f} />
                <small>
                  {b.big ? 'besar' : 'kecil'} · {'★'.repeat(b.stars)}
                </small>
              </button>
            ) : (
              <span className="hr-dim">kosong</span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function Rangkai({ onSell }: { onSell: () => void }) {
  const L = useLapak()
  const have = SEED_IDS.filter((s) => (L.barn[s] ?? 0) >= STEMS.kecil)
  const [f, setF] = useState<SeedId | null>(have[0] ?? null)
  const [big, setBig] = useState(false)
  const [paper, setPaper] = useState(LAPAK_PAPERS[0].id)
  const [ribbon, setRibbon] = useState(LAPAK_RIBBONS[0].id)
  const [made, setMade] = useState<Bq | null>(null)
  const stems = useMemo(() => {
    if (!f) return Array(7).fill(null)
    const n = big ? 5 : 3
    // slot 0 (atas) & tepi diisi bunga utama, sisanya pengisi
    const order = big ? [0, 1, 2, 5, 6] : [0, 5, 6]
    return Array.from({ length: 7 }, (_, i) => (order.includes(i) ? f : i < n + 2 ? 'baby' : 'daun'))
  }, [f, big])
  if (!SEED_IDS.some((s) => (L.barn[s] ?? 0) > 0) && !L.shelf.length)
    return <p className="hr-empty">keranjang panen masih kosong. petik bunga dulu di kebun Bukit Kincir (lewat jembatan kayu di selatan taman).</p>
  const P = LAPAK_PAPERS.find((x) => x.id === paper)!
  const R = LAPAK_RIBBONS.find((x) => x.id === ribbon)!
  const stars = f ? starsOf(f, paper, ribbon) : 1
  const ok = !!f && canArrange(f, big)
  const go = () => {
    if (!f) return
    const b = arrange(f, big, paper, ribbon)
    if (!b) return
    snd.sparkle()
    setMade(b)
    setTimeout(() => setMade(null), 1400)
  }
  return (
    <div className="hr-rangkai">
      <div className="hr-art">
        <BouquetArt stems={stems} paper={P.color} ribbon={R.color} />
        {made && <span className="hr-pop">+1 buket ke rak {'★'.repeat(made.stars)}</span>}
      </div>
      <div className="hr-opts">
        <h3>Bunga</h3>
        <div className="hr-seeds">
          {SEED_IDS.map((s) => (
            <button key={s} className={'hr-seed' + (f === s ? ' on' : '')} disabled={(L.barn[s] ?? 0) < STEMS.kecil} onClick={() => setF(s)}>
              <FlowerIcon id={s} />
              <span>{seedName(s)}</span>
              <em>{L.barn[s] ?? 0}</em>
            </button>
          ))}
        </div>
        <h3>Ukuran</h3>
        <div className="hr-seg">
          <button className={!big ? 'on' : ''} onClick={() => setBig(false)}>
            kecil · {STEMS.kecil} tangkai · {PRICE.kecil} ✿
          </button>
          <button className={big ? 'on' : ''} onClick={() => setBig(true)}>
            besar · {STEMS.besar} tangkai · {PRICE.besar} ✿
          </button>
        </div>
        <h3>Kertas & pita</h3>
        <div className="hr-swatches">
          {LAPAK_PAPERS.map((x) => (
            <button key={x.id} className={paper === x.id ? 'on' : ''} style={{ background: x.color }} onClick={() => setPaper(x.id)} aria-label={'kertas ' + x.name} />
          ))}
          <i className="hr-sep" />
          {LAPAK_RIBBONS.map((x) => (
            <button key={x.id} className={'rib' + (ribbon === x.id ? ' on' : '')} style={{ background: x.color }} onClick={() => setRibbon(x.id)} aria-label={'pita ' + x.name} />
          ))}
        </div>
        {f && (
          <p className="hr-hint">
            Bu Melati: “{seedName(f).toLowerCase()} paling manis dengan kertas {LAPAK_PAPERS.find((x) => x.id === MATCH[f][0])!.name.toLowerCase()} dan pita {LAPAK_RIBBONS.find((x) => x.id === MATCH[f][1])!.name.toLowerCase()}.” · {'★'.repeat(stars)}
            {'☆'.repeat(3 - stars)} (bintang = tip)
          </p>
        )}
        <div className="hr-acts">
          <button className="px-btn primary" disabled={!ok} onClick={go}>
            {L.shelf.length >= SHELF_MAX ? 'rak penuh' : f && (L.barn[f] ?? 0) < STEMS[big ? 'besar' : 'kecil'] ? 'tangkai kurang' : 'rangkai'}
          </button>
          <button className="px-btn" disabled={!L.shelf.length} onClick={onSell}>
            ke jualan ({L.shelf.length})
          </button>
        </div>
      </div>
    </div>
  )
}

function Jual({ onRangkai }: { onRangkai: () => void }) {
  const L = useLapak()
  const st = useStall()
  const [pickFor, setPickFor] = useState<string | null>(null)
  const [bubble, setBubble] = useState<Record<string, string>>({})
  const vis = visibleCustomers()
  const open = st.queue.length > 0
  const done = open && vis.length === 0
  const give = (c: Customer, i: number) => {
    const r = serve(c, i)
    if (!r) return
    snd.good()
    sfx('fx_ting_1.26', 0.3)
    setPickFor(null)
    onSold()
    // setelah batas jualan hari ini: kelopak tidak pernah "+0", yang tampil kemajuan toko (tanpa kata "penuh")
    let msg = `${c.who}: “makasih ya!” · ${r.pay ? `+${r.pay} ✿` : '+1 cap toko'}`
    if (r.card) msg += ` · kartu langganan ${r.card.n}/5`
    toast(msg, 2600)
    if (r.card?.gift) {
      const R = REGULARS[r.card.reg]
      setTimeout(() => toast(`${R.name}: “${R.gifts[r.card!.n === 3 ? 0 : 1]}” · hadiah: ${r.card!.gift}`, 6000), 2700)
    }
  }
  if (!open || done)
    return (
      <div className="hr-jual-idle">
        {done && <p className="hr-done">lapak sepi lagi. semua pelanggan sudah mampir, terima kasih!</p>}
        <ShelfRow shelf={L.shelf} />
        <div className="hr-acts">
          <button className="px-btn primary" disabled={!L.shelf.length} onClick={() => (openStall(), snd.pop())}>
            {done ? 'buka lapak lagi' : 'buka lapak'}
          </button>
          <button className="px-btn" onClick={onRangkai}>
            rangkai lagi
          </button>
        </div>
        {!L.shelf.length && <p className="hr-dim">rak masih kosong. rangkai buket dulu, ya.</p>}
      </div>
    )
  return (
    <div className="hr-jual">
      <ul className="hr-cust">
        {vis.map((c) => {
          const any = L.shelf.some((b) => fits(c, b))
          return (
            <li key={c.key} className={pickFor === c.key ? 'pick' : ''}>
              <b>
                {c.who}
                {c.reg && <small> · langganan {L.regs[c.reg] ?? 0}/5</small>}
              </b>
              <p>“{bubble[c.key] ?? c.line}”</p>
              <span className="hr-want">
                {c.want ? <FlowerIcon id={c.want} /> : <Icon name="flower" size={18} />}
                {c.big ? 'buket besar' : 'buket'} {c.want ? seedName(c.want).toLowerCase() : 'apa saja'}
              </span>
              <div className="hr-acts">
                <button className="hr-mini primary" disabled={!any} onClick={() => setPickFor(pickFor === c.key ? null : c.key)}>
                  {any ? 'pilih buket' : 'belum ada'}
                </button>
                <button
                  className="hr-mini"
                  onClick={() => {
                    setBubble((b) => ({ ...b, [c.key]: 'tidak apa-apa, besok saja ya!' }))
                    setTimeout(() => pass(c), 900)
                  }}
                >
                  besok saja
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      <p className="hr-dim">{pickFor ? 'ketuk buket yang cocok di rak' : `rak lapak · ${st.queue.length - st.served.length - st.left.length} pelanggan lagi`}</p>
      <ShelfRow shelf={L.shelf} can={(b) => !!pickFor && fits(st.queue.find((c) => c.key === pickFor)!, b)} pick={(i) => pickFor && give(st.queue.find((c) => c.key === pickFor)!, i)} />
    </div>
  )
}

function Papan() {
  const L = useLapak()
  const [pickFor, setPickFor] = useState<string | null>(null)
  if (!L.board.length) return <p className="hr-empty">papan pesanan kosong. pesanan baru ditempel satu tiap hari, dan tidak pernah kedaluwarsa.</p>
  return (
    <div className="hr-papan">
      <ul className="hr-board">
        {L.board.map((o) => {
          const any = L.shelf.some((b) => boardFits(o, b))
          return (
            <li key={o.id} className={pickFor === o.id ? 'pick' : ''}>
              <b>{REGULARS[o.who].name}</b>
              <span className="hr-want">
                <FlowerIcon id={o.f} />
                buket {o.big ? 'besar' : 'kecil'} {seedName(o.f).toLowerCase()}
              </span>
              <small>hadiah 2× harga + 1 bibit · ditempel {o.id.slice(5).split('-').reverse().join('/')}</small>
              <button className="hr-mini primary" disabled={!any} onClick={() => setPickFor(pickFor === o.id ? null : o.id)}>
                {any ? 'penuhi' : 'belum ada buketnya'}
              </button>
            </li>
          )
        })}
      </ul>
      <ShelfRow
        shelf={L.shelf}
        can={(b) => !!pickFor && boardFits(L.board.find((o) => o.id === pickFor)!, b)}
        pick={(i) => {
          if (!pickFor) return
          const r = fulfill(pickFor, i)
          if (!r) return
          setPickFor(null)
          snd.sparkle()
          onSold()
          toast(`pesanan papan selesai · ${r.pay ? `+${r.pay} ✿` : '+1 cap toko'} · +1 bibit ${seedName(r.seed).toLowerCase()}`, 3000)
        }}
      />
    </div>
  )
}

function Langganan() {
  const L = useLapak()
  return (
    <ul className="hr-regs">
      {REG_IDS.map((k) => {
        const R = REGULARS[k]
        const n = L.regs[k] ?? 0
        return (
          <li key={k}>
            <FlowerIcon id={R.fav} />
            <div>
              <b>{R.name}</b>
              <small>suka {seedName(R.fav).toLowerCase()}</small>
              <span className="hr-stamps" aria-label={`kartu ${n} dari 5`}>
                {Array.from({ length: 5 }, (_, i) => (
                  <i key={i} className={(i < n ? 'on' : '') + (i === 2 || i === 4 ? ' gift' : '')} />
                ))}
              </span>
              {n >= 3 && <q>{R.gifts[0]}</q>}
              {n >= 5 && <q>{R.gifts[1]}</q>}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

// ---------------------------------------------------------------------------------------------- kabar desa
const WEATHER_LINE = {
  cerah: 'langit cerah, angin pelan. hari yang enak buat berkebun.',
  berawan: 'awan tebal lewat pelan-pelan. coba lihat bentuknya.',
  gerimis: 'gerimis tipis sejak pagi. kebun sudah tersiram sendiri.',
}
export function KabarCard({ news, onClose }: { news: News; onClose: () => void }) {
  const R = REGULARS[news.visitor]
  const close = () => {
    seenNews(news)
    if (news.away >= 3) setTimeout(() => toast(`hadiah kecil karena sudah mampir lagi · +${AWAY_GIFT} ✿`, 2600), 300)
    onClose()
  }
  return (
    <div className="hr hr-kabar">
      <p className="hr-weather">
        <Icon name={news.weather === 'cerah' ? 'sun' : 'cloud'} size={30} />
        <span>
          <b>{WEATHER_NAME[news.weather]}</b>
          {WEATHER_LINE[news.weather]}
        </span>
      </p>
      {news.away >= 3 && <p className="hr-away">selama kamu pergi, Mbak Sekar ikut melirik kebunmu. semuanya masih di tempatnya, tidak ada yang layu.</p>}
      <ul className="hr-news">
        <li>
          <Icon name="flower" size={18} />
          {news.readyPlots ? `${news.readyPlots} petak di Bukit Kincir siap dipanen` : news.growing ? `${news.growing} petak sedang tumbuh` : 'kebun menunggu bibit baru'}
        </li>
        {news.newOrder && (
          <li>
            <Icon name="note" size={18} />
            pesanan baru di papan: {REGULARS[news.newOrder.who].name} ingin buket {seedName(news.newOrder.f).toLowerCase()}
          </li>
        )}
        <li>
          <Icon name="chat" size={18} />
          {R.name} katanya mau mampir ke lapak hari ini
        </li>
      </ul>
      <div className="hr-acts">
        <button className="px-btn primary" onClick={close}>
          oke, jalan-jalan dulu
        </button>
      </div>
    </div>
  )
}
