import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { CHAPTERS, SPEAKERS } from '../content'
import { emotionOf, nextLine, useChapter, useDialog, voice } from '../dialog'
import { sfx } from '../sfx'
import { snd } from '../audio'
import { useSettings } from '../settings'
import { skipDialog } from './GameUi'
import { Icon, type IconName } from './icons'

const EASE = [0.22, 1, 0.36, 1] as const

// nada ketikan tiap pembicara: Galih rendah, kucing tinggi
// ikon kecil di papan nama tiap pembicara
const WHO_ICON: Record<string, IconName> = { me: 'heart', melati: 'flower', oyen: 'cat', mochi: 'cat', note: 'letter', secret: 'letter', tag: 'letter', roti: 'bread', laut: 'fish', bintang: 'star' }

const PITCH: Record<string, number> = { me: 0.75, melati: 1.15, oyen: 1.5, mochi: 1.7, narrator: 1, note: 0.9, tag: 0.9, roti: 0.85, laut: 0.65, bintang: 1.35 }

function useTyped(text: string, who: string, pitch = 1) {
  const [n, setN] = useState(0)
  useEffect(() => {
    setN(0)
    let k = 0
    voice.who = who
    voice.emo = emotionOf(text)
    voice.typing = true
    // 40 huruf per detik (dikali pengaturan kecepatan teks)
    const ms = 1000 / (40 * useSettings.getState().text)
    const id = setInterval(() => {
      k++
      if (k < text.length && k % 3 === 0 && /[a-z0-9]/i.test(text[k])) snd.type(pitch, who, text[k])
      // gerak bibir tokoh 3D mengikuti huruf yang sedang diketik
      voice.ch = text[k] ?? ''
      voice.typing = k < text.length
      setN((v) => (v >= text.length ? v : v + 1))
    }, ms)
    return () => {
      clearInterval(id)
      voice.typing = false
    }
  }, [text, who, pitch])
  return [
    text.slice(0, n),
    n >= text.length,
    () => {
      voice.typing = false
      setN(text.length)
    },
  ] as const
}

export function Dialog() {
  const { lines, i } = useDialog()
  const line = lines[i]
  return (
    <AnimatePresence>
      {line && (
        <motion.div
          className="dlg-wrap"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          transition={{ duration: 0.28, ease: EASE }}
        >
          <Box key={i + line[1]} who={line[0]} text={line[1]} last={i === lines.length - 1} />
          <button className="dlg-skip" onClick={skipDialog} aria-label="lewati percakapan">
            lewati <Icon name="arrow" size={14} stroke={2.6} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function Box({ who, text, last }: { who: keyof typeof SPEAKERS; text: string; last: boolean }) {
  const [shown, full, finish] = useTyped(text, who, PITCH[who] ?? 1)
  const sp = SPEAKERS[who]
  const tap = () => {
    if (!full) return finish()
    sfx('fx_paper_tap', 0.3)
    nextLine()
  }
  const emo = emotionOf(text)
  return (
    <button
      className={'dlg emo-' + emo + (who === 'narrator' ? ' narr' : '') + (who === 'note' || who === 'tag' || who === 'secret' ? ' note' : '')}
      style={{ ['--sp' as string]: sp.color }}
      onClick={tap}
      data-sfx="none"
      aria-live="polite"
    >
      {sp.name && (
        <span className="dlg-name">
          {WHO_ICON[who] && <Icon name={WHO_ICON[who]} size={15} stroke={2.4} />}
          {sp.name}
        </span>
      )}
      <p>
        {full ? (
          shown
        ) : (
          <>
            {shown.split('').map((c, k) => (
              <span key={k} className="dlg-ch">
                {c}
              </span>
            ))}
          </>
        )}
        <span className="dlg-ghost">{text.slice(shown.length)}</span>
      </p>
      <i className={'dlg-next' + (full ? ' on' : '')} aria-hidden>
        {full && <Icon name={last ? 'check' : 'play'} size={14} stroke={2.6} />}
      </i>
    </button>
  )
}

export function ChapterCard() {
  const id = useChapter((s) => s.id)
  const ch = CHAPTERS.find((c) => c.id === id)
  useEffect(() => {
    if (!id) return
    snd.chapter()
    const t = setTimeout(() => useChapter.setState({ id: null }), 3000)
    return () => clearTimeout(t)
  }, [id])
  return (
    <AnimatePresence>
      {ch && (
        <motion.div
          key={ch.id}
          className="chapter"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5 }}
          aria-live="polite"
        >
          <div>
            <motion.small initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
              {ch.n}
            </motion.small>
            <h2 aria-label={ch.title}>
              {ch.title.split(' ').map((word, w, all) => {
                const start = all.slice(0, w).join(' ').length + (w ? 1 : 0)
                return (
                  <span key={w} className="ch-word" aria-hidden>
                    {word.split('').map((c, i) => (
                      <motion.span
                        key={i}
                        style={{ display: 'inline-block' }}
                        initial={{ opacity: 0, y: 22, scale: 0.6 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ delay: 0.15 + (start + i) * 0.035, type: 'spring', stiffness: 320, damping: 16 }}
                      >
                        {c}
                      </motion.span>
                    ))}
                  </span>
                )
              })}
            </h2>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 + ch.title.length * 0.035, duration: 0.6 }}>
              {ch.sub}
            </motion.p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
