import { useEffect, useState } from 'react'
import { LETTER } from '../content'

// Isi surat yang mengetik sendiri. Ketuk kertasnya untuk menampilkan semuanya sekaligus.
const CPS = 55 // huruf per detik

export function LetterBody({ instant = false, onDone }: { instant?: boolean; onDone?: () => void }) {
  const full = LETTER.body.join('\n\n')
  const [n, setN] = useState(instant ? full.length : 0)
  const done = n >= full.length
  useEffect(() => {
    if (done) {
      onDone?.()
      return
    }
    const id = setInterval(() => setN((v) => Math.min(full.length, v + 2)), 2000 / CPS)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, full.length])
  const shown = full.slice(0, n)
  return (
    <div className="letter" onClick={() => !done && setN(full.length)}>
      <h3 className="letter-title">{LETTER.title}</h3>
      <p className="letter-greet">{LETTER.greeting}</p>
      {shown.split('\n\n').map((p, i) => (
        <p key={i}>
          {p}
          {!done && i === shown.split('\n\n').length - 1 && <span className="caret" />}
        </p>
      ))}
      {done && (
        <p className="letter-sign hand">
          {LETTER.sign.split('\n').map((l, i) => (
            <span key={i}>{l}</span>
          ))}
        </p>
      )}
      {!done && <small className="letter-skip">ketuk untuk tampilkan semua</small>}
    </div>
  )
}
