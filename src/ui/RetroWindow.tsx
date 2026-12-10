import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { Icon } from './icons'

// Jendela ala OS jadul: bilah judul, tombol tutup, bingkai timbul. Dipakai semua app dan puzzle.
export default function RetroWindow({
  title,
  onClose,
  children,
  className = '',
  tone = 'cream',
  closeLabel = 'tutup',
}: {
  title: ReactNode
  onClose?: () => void
  children: ReactNode
  className?: string
  tone?: 'cream' | 'night'
  closeLabel?: string
}) {
  return (
    <motion.div
      className="rw-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
    >
      <motion.section
        className={`rw rw-${tone} ${className}`}
        role="dialog"
        aria-label={typeof title === 'string' ? title : undefined}
        initial={{ opacity: 0, y: 36, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.95, transition: { duration: 0.2 } }}
        transition={{ type: 'spring', stiffness: 380, damping: 28 }}
      >
        <header className="rw-bar">
          <span className="rw-dots" aria-hidden>
            <i />
            <i />
            <i />
          </span>
          <h2>{title}</h2>
          {onClose ? (
            <button className="rw-x" onClick={onClose} aria-label={closeLabel} data-sfx="close">
              <Icon name="close" size={18} stroke={2.8} />
            </button>
          ) : (
            <span className="rw-x-space" />
          )}
        </header>
        <div className="rw-body">{children}</div>
      </motion.section>
    </motion.div>
  )
}
