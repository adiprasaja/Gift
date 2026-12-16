import { useEffect, useMemo, useState } from 'react'
import { snd } from '../audio'
import { markPlayDay } from '../daily'
import { AWAY_GIFT, clock, FARM_SEEDS, harvest, harvestAll, lp, plant, ready, REGULARS, seedOpen, seedStock, seenNews, SEED_IDS, tickLapak, water, waterAll, WEATHER_NAME, withShop, buySeed, type News } from '../lapak'
import { sfx } from '../sfx'
import { useGame, type Plot, type SeedId } from '../store'
import { toast } from '../toast'
import { Icon } from '../ui/icons'
import { FlowerIcon } from './Florist'

// Panel 2D dunia harian. Cozy v2 Fase 3: rangkai/jual/papan/langganan pindah ke adegan 3D Toko Bunga
// (world/Toko.tsx + ui/TokoHud.tsx). Panel 2D yang tersisa hanya Kebun dan kartu Kabar Desa.
// Semuanya tanpa waktu, tanpa gagal, tanpa barang hilang. Panel ini menutupi layar → dunia 3D berhenti digambar.

// served/regs tinggal di shop.bunga (cozy v2): digabung di sini supaya panel tetap membaca L.served / L.regs
const useLapak = () => {
  const L = useGame((s) => s.lapak)
  const b = useGame((s) => s.shop.bunga)
  return useMemo(() => withShop(L, b), [L, b])
}
const seedName = (s: SeedId) => FARM_SEEDS[s].name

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
  useGame((s) => s.shop.bunga.recipes) // render ulang saat resep (lavender) terbuka
  const [pick, setSel] = useState<SeedId>(() => SEED_IDS.find((s) => (lp().seeds[s] ?? 0) > 0) ?? 'mawar')
  // bibit terpilih habis → pakai bibit lain yang masih ada (tombol "tanam" tidak mati padahal kantong masih berisi)
  const sel = (L.seeds[pick] ?? 0) > 0 ? pick : (SEED_IDS.find((s) => (L.seeds[s] ?? 0) > 0) ?? pick)
  const [shop, setShop] = useState(false)
  useEffect(() => tickLapak(), [])
  const anyWater = L.plots.some((p) => p.s && !ready(p) && p.w !== clock.today())
  const anyReady = L.plots.some(ready)
  const doHarvest = (n: number) => {
    if (!n) return
    snd.sparkle()
    toast(`panen ${n} tangkai · disimpan di keranjang, jadi buket ★ segar di Toko Bunga`, 2600)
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
          {SEED_IDS.filter((s) => seedOpen(s) || (L.seeds[s] ?? 0) > 0).map((s) => (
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
              const locked = !seedOpen(s)
              const full = (L.seeds[s] ?? 0) >= seedStock()
              return (
                <button key={s} className="hr-buy-row" disabled={locked || full} onClick={() => buySeed(s) && snd.pop()}>
                  <span>{S.name}</span>
                  <small>{locked ? `terbuka di level toko ${S.level}` : `mekar dalam ${S.need === 2 ? '1-2' : '2-4'} hari · panen ${S.yield} tangkai`}</small>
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
          {R.name} katanya mau mampir ke Toko Bunga hari ini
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
