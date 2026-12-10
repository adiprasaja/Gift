import { motion } from 'motion/react'
import { useEffect } from 'react'
import { snd } from '../audio'
import { confetti } from './confetti'
import { Icon } from './icons'

// Bintang hasil minigame: muncul satu per satu dengan "pop", nada naik tiap bintang,
// dan hujan konfeti kecil kalau sempurna.
export function StarRating({ n, of = 3, delay = 0.25 }: { n: number; of?: number; delay?: number }) {
  useEffect(() => {
    const ids: ReturnType<typeof setTimeout>[] = []
    for (let i = 0; i < n; i++) ids.push(setTimeout(() => snd.star(i), (delay + i * 0.28) * 1000))
    if (n >= of) ids.push(setTimeout(() => confetti({ x: 0.5, y: 0.35, n: 70, power: 0.85 }), (delay + of * 0.28) * 1000))
    return () => ids.forEach(clearTimeout)
  }, [n, of, delay])
  return (
    <div className="star-rating" role="img" aria-label={`${n} dari ${of} bintang`}>
      {Array.from({ length: of }, (_, i) => (
        <motion.span
          key={i}
          className={i < n ? 'on' : ''}
          initial={{ scale: 0, rotate: -40 }}
          animate={{ scale: 1, rotate: i === 1 ? 0 : i === 0 ? -10 : 10 }}
          transition={{ delay: delay + i * 0.28, type: 'spring', stiffness: 520, damping: 14 }}
          style={{ translate: i === 1 ? '0 -8px' : '0 0' }}
        >
          <Icon name="star" size={i === 1 ? 46 : 38} stroke={2} />
        </motion.span>
      ))}
    </div>
  )
}
