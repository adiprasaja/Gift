import { useState } from 'react'
import { decorated, owns, pickOf, setDecor, SLOTS, type DecorScene } from '../decor'
import { MAX_PHOTOS, removePhoto, reqDone, setFav, todayReqs, usePhotos } from '../photo'
import { snd } from '../audio'
import { useGame } from '../store'
import { toast } from '../toast'
import { Icon } from '../ui/icons'

// Halaman Jurnal Fase 3: Hias Rumah & Taman (C5) dan Album Foto (C4).

const AREA: [DecorScene, string, string][] = [
  ['room', 'Di dalam rumah', '8 titik hias. Area sofa, layar, dan meja tetap kosong untuk nonton bareng.'],
  ['yard', 'Taman depan rumah', '6 titik di rumput & teras, jalan ke pintu tetap lapang.'],
]

export function HiasPage() {
  const g = useGame()
  const n = decorated(g.decor)
  const pick = (slot: string, opt: string, price: number, has: boolean) => {
    const r = setDecor(slot, opt)
    if (r === 'hadiah') return toast('belum punya · didapat dari Festival Lentera (setelah cerita tamat)', 3000)
    if (r === 'kurang') return toast(`butuh ${price} hati bonus (punya ${g.coins}). dapat dari pesanan, petak umpet, antaran & foto`, 3000)
    snd.pop()
    if (!has && price) toast(`terpasang ♥ −${price} hati bonus`, 2000)
  }
  return (
    <div className="jp f3-hias">
      <p className="jp-lead">
        <b>Hias Rumah &amp; Taman</b>
        <span>
          <Icon name="heart" size={16} /> {g.coins} hati bonus · {n} titik dihias
        </span>
      </p>
      <p className="jp-note">Beli sekali, ganti kapan saja. Setelah nonton bareng, Choco suka tidur di puncak menara kucing (kalau ada), Cotton pindah ke kasurnya.</p>
      {AREA.map(([scene, title, sub]) => (
        <section key={scene}>
          <h3>
            {title} <small>{sub}</small>
          </h3>
          <ul className="f3-slots">
            {SLOTS.filter((s) => s.scene === scene).map((s) => {
              const cur = pickOf(g.decor, s)
              return (
                <li key={s.id}>
                  <div>
                    <b>{s.name}</b>
                    <small>{s.where}</small>
                  </div>
                  <div className="f3-opts">
                    {s.opts.map((o) => {
                      const has = owns(g.owned, s, o)
                      const on = cur === o.id
                      return (
                        <button key={o.id} className={on ? 'on' : ''} aria-pressed={on} onClick={() => !on && pick(s.id, o.id, o.price, has)}>
                          <span className="f3-sw">
                            {o.sw.length ? o.sw.map((c) => <i key={c} style={{ background: c }} />) : <i className="none" />}
                          </span>
                          {o.name}
                          <small>{on ? 'terpasang' : has ? 'punya' : o.gift ? o.gift : `${o.price} ♥`}</small>
                        </button>
                      )
                    })}
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}

export function AlbumPage() {
  const g = useGame()
  const list = usePhotos((s) => s.list)
  const [ask, setAsk] = useState<string | null>(null)
  const reqs = todayReqs(g)
  const save = (url: string, id: string) => {
    const a = document.createElement('a')
    a.href = url
    a.download = `desa-kecil-${id}.jpg`
    a.click()
  }
  return (
    <div className="jp f3-album">
      <p className="jp-lead">
        <b>Album Kenangan</b>
        <span>
          {list.length}/{MAX_PHOTOS} foto
        </span>
      </p>
      <p className="f3-warn" role="note">
        <Icon name="cloud" size={18} />
        <span>
          <b>Foto hanya tersimpan di perangkat ini.</b> Foto TIDAK ikut cloud save, kode simpanan, maupun ekspor/impor (batas simpanan 256 KB). Kalau pindah iPad atau data browser dihapus, fotonya hilang. Unduh foto yang ingin disimpan dengan tombol ⬇.
        </span>
      </p>
      <section>
        <h3>
          Permintaan foto hari ini <small>buka kamera dari tombol 📷 di layar, tidak ada batas waktu</small>
        </h3>
        <ul className="f3-req">
          {reqs.map((r) => (
            <li key={r.id} className={reqDone(g, r.id) ? 'ok' : ''}>
              <span aria-hidden>{reqDone(g, r.id) ? '✓' : r.icon}</span> {r.text} <em>{reqDone(g, r.id) ? 'sudah' : '+1 ♥'}</em>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3>
          Foto <small>★ = dipajang di dinding rumah</small>
        </h3>
        {!list.length && <p className="jp-note">Belum ada foto. Tekan tombol kamera di layar desa atau rumah, lalu jepret.</p>}
        <div className="f3-grid">
          {list.map((p) => {
            const fav = g.photo.fav === p.id
            return (
              <figure key={p.id} className={fav ? 'fav' : ''}>
                <img src={p.url} alt={'foto ' + new Date(p.at).toLocaleDateString('id-ID')} loading="lazy" />
                <figcaption>
                  <small>{new Date(p.at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}</small>
                  <button onClick={() => setFav(fav ? null : p.id)} aria-pressed={fav} title="pajang di rumah">
                    {fav ? '★' : '☆'}
                  </button>
                  <button onClick={() => save(p.url, p.id)} title="unduh">
                    ⬇
                  </button>
                  {ask === p.id ? (
                    <button className="del" onClick={() => (removePhoto(p.id), setAsk(null))}>
                      hapus?
                    </button>
                  ) : (
                    <button onClick={() => setAsk(p.id)} title="hapus">
                      ✕
                    </button>
                  )}
                </figcaption>
              </figure>
            )
          })}
        </div>
      </section>
    </div>
  )
}
