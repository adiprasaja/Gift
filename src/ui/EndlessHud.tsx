import { useEffect } from 'react'
import { ensureDaily, streakNow } from '../daily'
import { useDialog } from '../dialog'
import { bouquetText, cakeText, ensureOrders, ordersOpen } from '../orders'
import { useGame } from '../store'
import { useCh } from '../world/chState'
import { Icon } from './icons'
import { openJournal } from './journalTab'

// Penjaga tanggal: misi berganti tepat setelah jam 00:00 walau halaman dibiarkan terbuka.
export function useEndlessClock() {
  useEffect(() => {
    const run = () => {
      ensureDaily()
      ensureOrders()
    }
    run()
    const id = setInterval(run, 15000)
    const vis = () => document.visibilityState === 'visible' && run()
    document.addEventListener('visibilitychange', vis)
    // urutan cerita berubah (errand selesai, main ulang): pesanan & misi ikut
    const off = useGame.subscribe((s, p) => {
      if (s.errand !== p.errand || s.mochi !== p.mochi) run()
    })
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', vis)
      off()
    }
  }, [])
}

// HUD desa: tombol "misi n/3" + nota pesanan yang sedang dikerjakan.
export function EndlessHud() {
  const d = useGame((s) => s.daily)
  const met = useGame((s) => s.flags.includes('meet'))
  const orders = useGame((s) => (ordersOpen(s) ? s.orders : null))
  const talk = useDialog((s) => s.lines.length > 0)
  const ch = useCh((c) => !!c.id)
  if (!met || talk || ch || !d.ids.length) return null
  const streak = streakNow(d)
  const t = orders?.taken
  return (
    <>
      <button className={'mission-chip' + (d.done.length >= 3 ? ' ok' : '')} data-sfx="open" onClick={() => openJournal('misi')} aria-label={`misi harian ${d.done.length} dari 3, streak ${streak} hari`}>
        <Icon name={d.done.length >= 3 ? 'check' : 'target'} size={18} />
        <span>
          misi {d.done.length}/{d.ids.length}
        </span>
        {streak > 0 && (
          <em>
            <Icon name="flame" size={15} /> {streak}
          </em>
        )}
        {!d.seen && <i className="dot" aria-hidden />}
      </button>
      {orders && t && orders[t] && (
        <button className="order-chip" data-sfx="open" onClick={() => openJournal('pesanan')}>
          <Icon name={t === 'roti' ? 'cake' : 'flower'} size={20} />
          <span>
            <b>{orders[t].who}</b> {t === 'roti' ? cakeText(orders.roti!) : bouquetText(orders.melati!)}
          </span>
        </button>
      )}
    </>
  )
}
