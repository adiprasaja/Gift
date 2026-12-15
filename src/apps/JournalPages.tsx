import { useEffect, type ReactNode } from 'react'
import { snd } from '../audio'
import { BOND_GIFTS, giftOpen, giftsOpen } from '../bond'
import { FLOWERS } from '../content'
import { CHEST, spend } from '../econ'
import { CHEST_AT, giveSticker, MISSIONS, missionName, REWARD, rewardOf, playDays } from '../daily'
import { angler, FISH, fishKinds, fishOdds, RARITY, spOf, type Rarity } from '../fishdata'
import { bouquetText, cakeText, ordersOpen, takeOrder, type Shop } from '../orders'
import { CAKE_KINDS, PAPERS } from '../recipes'
import { EXTRAS, extrasLeft, STICKERS, type Sticker } from '../stickers'
import { useGame } from '../store'
import { toast } from '../toast'
import { FishIcon } from '../ui/FishIcon'
import { Icon, type IconName } from '../ui/icons'
import { OrderCard } from '../ui/OrderCard'

// Halaman Jurnal untuk mekanik endless: Misi Harian, Buku Ikan, Pesanan, Koleksi.

const pct = (v: number) => Math.round(v * 100)
const Bar = ({ v }: { v: number }) => (
  <span className="jp-bar">
    <i style={{ width: `${Math.min(100, v * 100)}%` }} />
  </span>
)

// ---------------------------------------------------------------- misi harian
export function MisiPage() {
  const d = useGame((s) => s.daily)
  // tanpa hitung mundur (cozy v2): misi yang belum selesai tidak hangus, nilainya terbawa ke hari berikutnya
  useEffect(() => {
    if (!d.seen) useGame.setState((s) => ({ daily: { ...s.daily, seen: true } }))
  }, [d.seen, d.date])
  const days = playDays(d)
  const stamps = days ? ((days - 1) % 7) + 1 : 0
  return (
    <div className="jp">
      <p className="jp-lead">
        <b>Misi hari ini</b>
        <span>santai saja, yang belum selesai terbawa ke besok</span>
      </p>
      <ul className="ms-list">
        {d.ids.map((id) => {
          const m = MISSIONS[id]
          const ok = d.done.includes(id)
          const n = ok ? m.goal : (d.prog[id] ?? 0)
          const r = REWARD[rewardOf(d.date, id)]
          return (
            <li key={id} className={ok ? 'ok' : ''}>
              <i className="ms-ico" aria-hidden>
                <Icon name={ok ? 'check' : m.icon} size={26} stroke={ok ? 3.2 : 2.2} />
              </i>
              <div className="ms-main">
                <b>{missionName(id, d)}</b>
                <span>{m.where}</span>
                <span className="ms-prog">
                  <Bar v={n / m.goal} />
                  <em>
                    {n}/{m.goal}
                  </em>
                </span>
              </div>
              <div className="ms-gift">
                <Icon name={r.icon} size={20} />
                <small>{ok ? 'diterima' : r.text}</small>
              </div>
            </li>
          )
        })}
      </ul>
      <div className={'ms-chest' + (d.chest ? ' ok' : '')}>
        <Icon name="gift" size={30} />
        <div>
          <b>{d.chest ? 'Peti hari ini sudah dibuka!' : `Selesaikan ${CHEST_AT} misi (${d.done.length}/${CHEST_AT})`}</b>
          <span>{d.chest ? 'misi yang belum selesai tetap ada nilainya besok, ya' : `hadiah: ${CHEST} ✿${extrasLeft('langka') ? ' + 1 stiker langka' : ''}`}</span>
        </div>
      </div>
      <section className="ms-streak">
        <h3>
          <span>
            <Icon name="sun" size={20} /> Hari ke-{days} di desa
          </span>
        </h3>
        <div className="ms-stamps">
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i} className={(i < stamps ? 'on' : '') + (i === 6 ? ' gold' : '')}>
              {i === 6 ? <Icon name="star" size={22} /> : i < stamps ? <Icon name="check" size={20} stroke={3} /> : i + 1}
            </span>
          ))}
        </div>
        <p>tiap hari kamu mampir (selesai misi, panen, atau berjualan) tercatat. tidak harus berturut-turut dan tidak pernah berkurang. tiap 7 hari main ada hadiah 100 ✿.</p>
      </section>
    </div>
  )
}

// ---------------------------------------------------------------- buku ikan
export function IkanPage() {
  const book = useGame((s) => s.fishBook)
  const story = useGame((s) => !s.reels.includes('laut'))
  const odds = useGame((s) => fishOdds(playDays(s.daily), (s.bond.choco + s.bond.cotton) / 2).langka)
  const n = fishKinds(book)
  return (
    <div className="jp">
      <p className="jp-lead">
        <b>{angler(n)}</b>
        <span>
          <b>
            {n}/{FISH.length}
          </b>{' '}
          jenis ikan
        </span>
      </p>
      <Bar v={n / FISH.length} />
      <p className="jp-note">
        {story ? 'selesaikan dulu cerita Si Emas di Pantai Selatan, setelah itu ikan jenis lain mulai muncul.' : `peluang ikan langka sekarang ${pct(odds)}%. naik seiring hari main dan bond kucingmu.`}
        {n < FISH.length ? ' lengkapi semua untuk stiker & gelar Kolektor Laut.' : ''}
      </p>
      {(['biasa', 'jarang', 'langka'] as Rarity[]).map((r) => {
        const list = FISH.filter((s) => s.rarity === r)
        return (
          <section key={r}>
            <h3>
              <span className="fish-rar" style={{ background: RARITY[r].color }}>
                {RARITY[r].name}
              </span>
              <small>
                {list.filter((s) => s.id in book).length}/{list.length}
              </small>
            </h3>
            <div className="jp-fish">
              {list.map((sp) => {
                const cm = book[sp.id]
                const known = cm !== undefined
                return (
                  <div key={sp.id} className={'fish-entry' + (known ? '' : ' unknown')}>
                    <FishIcon sp={sp} known={known} />
                    <b>{known ? sp.name : '???'}</b>
                    <span>{known ? `terbesar ${cm} cm` : sp.depth[0] >= 180 ? 'di laut dalam' : sp.zone[0] >= 280 ? 'jauh dari dermaga' : 'di dekat permukaan'}</span>
                    {known && <small>{sp.note}</small>}
                  </div>
                )
              })}
            </div>
          </section>
        )
      })}
      {'bot' in book && <p className="jp-note">bonus: {spOf('bot').name} juga pernah tersangkut kailmu.</p>}
    </div>
  )
}

// ---------------------------------------------------------------- pesanan pelanggan
export function PesananPage() {
  const g = useGame()
  const o = g.orders
  if (!ordersOpen(g) || !o.roti || !o.melati)
    return (
      <div className="jp jp-empty">
        <Icon name="bag" size={54} stroke={1.8} />
        <b>Belum ada pesanan pelanggan</b>
        <p>{g.reels.includes('roti') ? 'bantu Pak Roti dulu di misi Antar Pesanan. setelah itu pelanggan mulai berdatangan.' : 'selesaikan dulu urusan Pak Roti di Toko Kue.'}</p>
      </div>
    )
  const row = (shop: Shop, who: string, text: string, icon: IconName, place: string) => {
    const on = o.taken === shop
    return (
      <div className="od-row">
        <h3>
          {place} {on && <small>sedang kamu kerjakan</small>}
        </h3>
        <OrderCard who={who} text={text} icon={icon} note={on ? `datangi ${shop === 'roti' ? 'Pak Roti' : 'Bu Melati'} untuk membuatnya` : 'hadiah: 25-40 ✿ (pesanan pertama hari ini di toko itu)'} onTake={on ? undefined : () => takeOrder(shop)} />
        {on && (
          <button className="px-btn od-drop" onClick={() => takeOrder(null)}>
            nanti saja
          </button>
        )}
      </div>
    )
  }
  return (
    <div className="jp">
      <p className="jp-lead">
        <b>Pesanan pelanggan</b>
        <span>
          <b>{o.total}</b> selesai
        </span>
      </p>
      {row('roti', o.roti.who, cakeText(o.roti), 'cake', 'Toko Kue Pak Roti')}
      {row('melati', o.melati.who, bouquetText(o.melati), 'flower', 'Toko Bunga Bu Melati')}
      <p className="jp-note">begitu satu pesanan selesai, pesanan baru langsung datang. tiap 5 pesanan ada bonus stiker ({5 - (o.total % 5)} lagi).</p>
    </div>
  )
}

// ---------------------------------------------------------------- koleksi
const BUNGA = FLOWERS.flatMap((f) => PAPERS.map((p) => ({ key: `${f.id}:${p.id}`, name: `${f.name} · kertas ${p.name.toLowerCase()}` })))

function Stickers({ list, got }: { list: Sticker[]; got: string[] }) {
  return (
    <div className="stk-grid">
      {list.map((s) => {
        const ok = got.includes(s.id)
        return (
          <div key={s.id} className={'stk' + (ok ? ' got' : '')} style={ok ? { background: s.color } : undefined}>
            <span className="stk-g">{ok ? s.glyph : '?'}</span>
            <span className="stk-n">{ok ? s.name : s.hint}</span>
          </div>
        )
      })}
    </div>
  )
}

export function KoleksiPage() {
  const g = useGame()
  const { cakes, bouquets } = g.stats
  const nGift = giftsOpen(g.bondMax)
  const nextStk = [...STICKERS.filter((s) => !g.stickers.includes(s.id)), ...EXTRAS.filter((s) => !g.extras.includes(s.id))][0]
  const nextFish = FISH.find((s) => !(s.id in g.fishBook))
  const nextGift = BOND_GIFTS.find((x) => !giftOpen(x, g.bondMax))
  const rows: { name: string; icon: IconName; n: number; of: number; next: ReactNode }[] = [
    { name: 'Stiker', icon: 'star', n: g.stickers.length + g.extras.length, of: STICKERS.length + EXTRAS.length, next: nextStk?.hint },
    { name: 'Ikan', icon: 'fish', n: fishKinds(g.fishBook), of: FISH.length, next: nextFish && `satu ikan ${RARITY[nextFish.rarity].name} lagi` },
    { name: 'Resep kue', icon: 'cake', n: CAKE_KINDS.filter((c) => cakes.includes(c.key)).length, of: CAKE_KINDS.length, next: CAKE_KINDS.find((c) => !cakes.includes(c.key))?.name },
    { name: 'Buket', icon: 'flower', n: BUNGA.filter((c) => bouquets.includes(c.key)).length, of: BUNGA.length, next: BUNGA.find((c) => !bouquets.includes(c.key))?.name },
    { name: 'Hadiah bond', icon: 'cat', n: nGift, of: BOND_GIFTS.length, next: nextGift && `${nextGift.name} (${nextGift.cat === 'choco' ? 'Choco' : 'Cotton'} ${nextGift.lvl}♥)` },
  ]
  const all = rows.reduce((s, r) => s + r.n / r.of, 0) / rows.length
  const buy = (cost: number, what: 'camilan' | 'stiker') => {
    if (what === 'stiker' && !extrasLeft('harian')) return
    if (!spend(cost)) return
    if (what === 'camilan') {
      g.addTreat(2)
      toast('dapat 2 camilan kucing')
    } else toast(`dapat ${giveSticker('harian', 0, `tukar-${Date.now()}`)}`)
    snd.sticker()
  }
  return (
    <div className="jp">
      <p className="jp-lead">
        <b>Koleksi desa</b>
        <span>
          <b>{Math.floor(all * 100)}%</b> lengkap
        </span>
      </p>
      <ul className="kl-list">
        {rows.map((r) => (
          <li key={r.name} className={r.n >= r.of ? 'ok' : ''}>
            <Icon name={r.icon} size={24} />
            <b>{r.name}</b>
            <Bar v={r.n / r.of} />
            <em>{Math.floor((r.n / r.of) * 100)}%</em>
            <small>
              {r.n}/{r.of}
              {r.n >= r.of ? ' · lengkap!' : r.next ? <> · berikutnya: {r.next}</> : null}
            </small>
          </li>
        ))}
      </ul>
      <section>
        <h3>
          Hadiah bond <small>Choco {Math.floor(g.bond.choco)}/5 · Cotton {Math.floor(g.bond.cotton)}/5</small>
        </h3>
        <div className="kl-gifts">
          {BOND_GIFTS.map((x) => {
            const ok = giftOpen(x, g.bondMax)
            return (
              <div key={x.id} className={ok ? 'ok' : ''}>
                <Icon name={ok ? (x.kind === 'acc' ? 'gift' : 'camera') : 'lock'} size={20} />
                <b>{x.name}</b>
                <small>{ok ? (x.kind === 'acc' ? 'pakaikan lewat menu kucing' : 'pose di Photobooth') : `${x.cat === 'choco' ? 'Choco' : 'Cotton'} ${x.lvl}♥`}</small>
              </div>
            )
          })}
        </div>
      </section>
      <section className="kl-coins">
        <h3>
          <span>
            <span aria-hidden>✿</span> Kelopak
          </span>
          <small>punya {g.kelopak}</small>
        </h3>
        <div>
          <button className="px-btn" disabled={g.kelopak < 20} onClick={() => buy(20, 'camilan')}>
            20 ✿ → 2 camilan
          </button>
          <button className="px-btn" disabled={g.kelopak < 80 || !extrasLeft('harian')} onClick={() => buy(80, 'stiker')}>
            {extrasLeft('harian') ? '80 ✿ → 1 stiker' : 'stiker acak sudah lengkap'}
          </button>
        </div>
      </section>
      <section>
        <h3>
          Stiker tambahan{' '}
          <small>
            {g.extras.length}/{EXTRAS.length}
          </small>
        </h3>
        <Stickers list={EXTRAS} got={g.extras} />
        <p className="jp-note">17 stiker cerita ada di halaman Cerita.</p>
      </section>
    </div>
  )
}
