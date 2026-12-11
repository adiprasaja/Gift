import { Icon, type IconName } from './icons'

// Nota pesanan pelanggan: dipakai di dapur, toko bunga, dan Jurnal.
export function OrderCard({ who, text, icon, onTake, note }: { who: string; text: string; icon: IconName; onTake?: () => void; note?: string }) {
  return (
    <div className="order-card">
      <i aria-hidden>
        <Icon name={icon} size={24} />
      </i>
      <div>
        <b>Pesanan {who}</b>
        <span>{text}</span>
        {note && <small>{note}</small>}
      </div>
      {onTake && (
        <button className="px-btn primary" onClick={onTake}>
          ambil pesanan
        </button>
      )}
    </div>
  )
}
