import { EVIDENCE, flowerOf, PLACES, SECRETS } from '../content'
import { allReels, allSolved, useGame } from '../store'
import { HEARTS, LAYOUT, SECRET_AT, TOYS, toysGot, where } from '../world/layout'
import { STICKERS } from '../stickers'
import { Icon, type IconName } from '../ui/icons'
import { useJournalTab, type JournalTab } from '../ui/journalTab'
import { IkanPage, KoleksiPage, MisiPage, PesananPage } from './JournalPages'
import { AlbumPage, HiasPage } from './Fase3Pages'

const TABS: [JournalTab, string, IconName][] = [
  ['cerita', 'Cerita', 'journal'],
  ['misi', 'Misi', 'target'],
  ['ikan', 'Buku Ikan', 'fish'],
  ['pesanan', 'Pesanan', 'bag'],
  ['koleksi', 'Koleksi', 'star'],
  ['hias', 'Hias', 'home'],
  ['album', 'Album', 'camera'],
]
export default function Journal({ now }: { now: string | null }) {
  const tab = useJournalTab((t) => t.tab)
  const unseen = useGame((s) => !s.daily.seen)
  return (
    <>
      <div className="jt" role="tablist">
        {TABS.map(([id, name, icon]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} data-sfx="open" onClick={() => useJournalTab.setState({ tab: id })}>
            <Icon name={icon} size={19} /> {name}
            {id === 'misi' && unseen && <i className="dot" aria-hidden />}
          </button>
        ))}
      </div>
      <div className="jt-page" key={tab} role="tabpanel">
        {tab === 'cerita' ? <Story now={now} /> : tab === 'misi' ? <MisiPage /> : tab === 'ikan' ? <IkanPage /> : tab === 'pesanan' ? <PesananPage /> : tab === 'hias' ? <HiasPage /> : tab === 'album' ? <AlbumPage /> : <KoleksiPage />}
      </div>
    </>
  )
}

// Jurnal petualangan: semua tujuan dan kemajuannya, supaya cerita yang bercabang tetap jelas.
function Story({ now }: { now: string | null }) {
  const g = useGame()
  const cotton =
    g.mochi === 'unknown'
      ? 'Bu Melati tahu dia di mana, tanya di toko bunga'
      : g.mochi === 'lost'
        ? `ketiduran di taman · barang kesukaan ${toysGot(g.flags)}/${TOYS.length}`
        : g.mochi === 'following'
          ? 'sudah bangun, kabari Bu Melati'
          : 'menemanimu bersama Choco ♥'
  const flower = flowerOf(g.flower)
  const Row = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => <li className={ok ? 'ok' : ''}>{children}</li>
  return (
    <div className="journal">
      {now && (
        <p className="journal-now">
          <span>tujuan sekarang</span>
          {now}
        </p>
      )}
      <section>
        <h3>
          Kode pintu rumah <small>{g.solved.length}/4</small>
        </h3>
        <ul>
          {EVIDENCE.map((e) => (
            <Row key={e.id} ok={g.solved.includes(e.id)}>
              {PLACES[e.id]} <em>{g.solved.includes(e.id) ? `angka ${e.digit}` : '?'}</em>
            </Row>
          ))}
        </ul>
      </section>
      <section>
        <h3>
          Gulungan film <small>{g.reels.length}/3</small>
        </h3>
        <ul>
          <Row ok={g.reels.includes('roti')}>
            Pak Roti · Toko Kue <em>{g.reels.includes('roti') ? 'didapat' : 'nyangkut di adonan'}</em>
          </Row>
          <Row ok={g.reels.includes('laut')}>
            Kakek Laut · Pantai Selatan <em>{g.reels.includes('laut') ? 'didapat' : 'jatuh ke laut'}</em>
          </Row>
          <Row ok={g.reels.includes('cotton')}>
            {g.mochi === 'unknown' ? '??? · mungkin ada yang tahu di taman bunga' : 'dipeluk Cotton'} <em>{g.reels.includes('cotton') ? 'didapat' : ''}</em>
          </Row>
        </ul>
      </section>
      <section>
        <h3>Teman-teman</h3>
        <ul>
          <Row ok={g.mochi === 'home'}>
            Cotton <em>{cotton}</em>
          </Row>
          <Row ok={!!flower}>
            Bunga titipan Galih <em>{flower ? flower.name : 'di Toko Bunga Bu Melati'}</em>
          </Row>
          {g.reels.includes('roti') && (
            <Row ok={g.errand === 'done'}>
              Antar pesanan (opsional){' '}
              <em>{g.errand === null ? 'Pak Roti mau minta tolong' : g.errand === 'roti' ? 'roti hangat → Kakek Laut' : g.errand === 'kerang' ? 'kerang → Bu Melati' : 'selesai ♥'}</em>
            </Row>
          )}
        </ul>
      </section>
      <section>
        <h3>Rumah Kita</h3>
        <ul>
          <Row ok={g.unlocked}>
            Masuk ruang nonton <em>{g.unlocked ? 'terbuka' : allSolved(g.solved) && allReels(g.reels) && flower ? 'semua siap!' : 'butuh kode, 3 gulungan, dan bunga'}</em>
          </Row>
          <Row ok={g.watched}>Nonton film bersama Galih</Row>
        </ul>
      </section>
      <section>
        <h3>
          Peta desa <small>{['taman', 'pantai', 'candi', 'kebun'].filter((r) => g.flags.includes('visit-' + r)).length + 1}/5 wilayah</small>
        </h3>
        <MapView flags={g.flags} solved={g.solved} />
      </section>
      <section>
        <h3>
          Amplop rahasia <small>{SECRETS.filter((_, i) => g.flags.includes('secret-' + i)).length}/{SECRETS.length}</small>
        </h3>
        <ul>
          {SECRETS.map((sc, i) => {
            const got = g.flags.includes('secret-' + i)
            return (
              <Row key={i} ok={got}>
                {got ? <>“{sc.text}”</> : '??? · ada di sudut desa yang jarang dilewati'}
              </Row>
            )
          })}
        </ul>
      </section>
      <section className="journal-stickers">
        <h3>
          Buku Stiker <small>{g.stickers.length}/{STICKERS.length}</small>
        </h3>
        <div className="stk-grid">
          {STICKERS.map((st) => {
            const got = g.stickers.includes(st.id)
            return (
              <div key={st.id} className={'stk' + (got ? ' got' : '')} style={got ? { background: st.color } : undefined} title={got ? st.name : st.hint}>
                <span className="stk-g">{got ? st.glyph : '?'}</span>
                <span className="stk-n">{got ? st.name : st.hint}</span>
              </div>
            )
          })}
        </div>
      </section>
      <p className="journal-foot">
        hati kecil tersembunyi: {g.hearts.length}/{HEARTS.length} · kalau Choco mengeong, mungkin ada di dekatmu
      </p>
    </div>
  )
}

// Peta kecil: pulau-pulau, wilayah yang belum dikunjungi masih berkabut, tanda bukti & amplop, posisimu.
const X0 = -33
const Z0 = -32
const W = 70
function MapView({ flags, solved }: { flags: string[]; solved: string[] }) {
  const P = (x: number, z: number) => [((x - X0) / W) * 220, ((z - Z0) / W) * 220] as const
  const seen = (r: string) => r === 'desa' || flags.includes('visit-' + r)
  const fog: [string, number, number, number, number][] = [
    ['taman', 17.2, -11, 36, 11],
    ['pantai', -11, 24.2, 11, 37],
    ['candi', -32, -32, -17.5, -12.5],
    ['kebun', -14, -32, 4, -17],
  ]
  const [px, pz] = P(where.x, where.z)
  const spots = LAYOUT.village.spots.filter((s) => EVIDENCE.some((e) => e.id === s.id))
  return (
    <svg className="jn-map" viewBox="0 0 220 220" role="img" aria-label="peta desa">
      <rect width="220" height="220" rx="14" fill="#9fd6e6" />
      {/* pulau utama, taman, pantai, jembatan */}
      <rect x={P(-31, -31)[0]} y={P(-31, -31)[1]} width={(44.5 / W) * 220} height={(44.5 / W) * 220} rx="26" fill="#a8d88a" stroke="#e8d7a8" strokeWidth="3" />
      <ellipse cx={P(26.5, 0)[0]} cy={P(26.5, 0)[1]} rx={(9.6 / W) * 220} ry={(10 / W) * 220} fill="#b6e09a" stroke="#e8d7a8" strokeWidth="3" />
      <rect x={P(-10.6, 24.3)[0]} y={P(-10.6, 24.3)[1]} width={(21.2 / W) * 220} height={(12.3 / W) * 220} rx="12" fill="#f4e2b6" />
      <rect x={P(12.5, 0)[0]} y={P(12.5, 0)[1]} width={(5.6 / W) * 220} height={(2 / W) * 220} fill="#b98a5e" />
      <rect x={P(-1, 12.6)[0]} y={P(-1, 12.6)[1]} width={(2 / W) * 220} height={(11.8 / W) * 220} fill="#b98a5e" />
      {/* rumah */}
      <rect x={P(-3.2, -10.4)[0]} y={P(-3.2, -10.4)[1]} width={(6.4 / W) * 220} height={(5.5 / W) * 220} rx="2" fill="#e07a5f" />
      {fog.map(([r, x0, z0, x1, z1]) =>
        seen(r) ? null : (
          <rect key={r} x={P(x0, z0)[0]} y={P(x0, z0)[1]} width={((x1 - x0) / W) * 220} height={((z1 - z0) / W) * 220} rx="8" fill="#f3ece0" opacity="0.92" />
        ),
      )}
      {spots.map((s) => {
        const [x, y] = P(s.at[0], s.at[1])
        const ok = solved.includes(s.id)
        return (
          <text key={s.id} x={x} y={y + 4} textAnchor="middle" fontSize="12" fill={ok ? '#3a8f5a' : '#d48a12'}>
            {ok ? '✓' : '✦'}
          </text>
        )
      })}
      {SECRET_AT.map(([x0, z0], i) => {
        if (!flags.includes('secret-' + i)) return null
        const [x, y] = P(x0, z0)
        return (
          <text key={i} x={x} y={y + 4} textAnchor="middle" fontSize="10">
            ✉
          </text>
        )
      })}
      <circle cx={px} cy={pz} r="5" fill="#ff5b8a" stroke="#fff" strokeWidth="2" />
    </svg>
  )
}
