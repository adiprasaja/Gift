import { motion } from 'motion/react'
import { StarRating } from '../ui/StarRating'
import { earn } from '../stickers'
import { useEffect, useRef, useState } from 'react'
import { snd } from '../audio'
import { FLOWERS, type FlowerId } from '../content'
import { sfx } from '../sfx'
import { useGame } from '../store'
import { toast } from '../toast'
import { gameNow } from '../settings'
import { noteBouquet } from '../world/actions'
import { bouquetText, fillerName, ordersOpen, takeOrder, type BouquetOrder } from '../orders'
import { PAPERS, RIBBONS } from '../recipes'
import { OrderCard } from '../ui/OrderCard'

// Kepala bunga (pusatnya di 32,24 dalam kotak 64×64)
function headOf(id: FlowerId) {
  const f = FLOWERS.find((x) => x.id === id)!
  let head
  switch (id) {
    case 'mawar':
      head = (
        <g>
          <circle cx="32" cy="24" r="12" fill={f.color} />
          <path d="M26 22 C30 16 38 18 37 25 C36 30 28 30 28 25 C28 22 33 21 33 25" stroke={f.center} strokeWidth="2.2" fill="none" />
        </g>
      )
      break
    case 'tulip':
      head = <path d="M21 16 L26 22 L32 13 L38 22 L43 16 C44 30 40 36 32 36 C24 36 20 30 21 16Z" fill={f.color} stroke={f.center} strokeWidth="1.5" />
      break
    case 'matahari':
      head = (
        <g>
          {Array.from({ length: 12 }, (_, i) => (
            <ellipse key={i} cx="32" cy="12" rx="4" ry="8" fill={f.color} transform={`rotate(${i * 30} 32 24)`} />
          ))}
          <circle cx="32" cy="24" r="7" fill={f.center} />
        </g>
      )
      break
    case 'melati':
      head = (
        <g>
          {Array.from({ length: 5 }, (_, i) => (
            <ellipse key={i} cx="32" cy="15" rx="5" ry="8" fill="#fff" stroke="#e6dccb" strokeWidth="1" transform={`rotate(${i * 72} 32 24)`} />
          ))}
          <circle cx="32" cy="24" r="4" fill={f.center} />
        </g>
      )
      break
    case 'lavender':
      head = (
        <g>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <ellipse key={i} cx={32 + (i % 2 ? 3 : -3)} cy={8 + i * 5} rx="4" ry="3.2" fill={i % 2 ? f.center : f.color} />
          ))}
        </g>
      )
      break
  }
  return head
}

// Gambar bunga sederhana untuk kartu pilihan.
export function FlowerIcon({ id }: { id: FlowerId }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden>
      <path d="M32 34 C31 44 33 52 32 62" stroke="#4f9a4a" strokeWidth="3" fill="none" />
      <path d="M32 50 C24 46 20 48 18 52 C24 54 28 53 32 50Z" fill="#63b25c" />
      {headOf(id)}
    </svg>
  )
}

// Rangkai buket di toko Bu Melati:
//   pilih bunga utama → rangkai 7 tangkai → potong batang tepat di garis → bungkus & ikat pita → tulis kartu
// Hasilnya disimpan (store.bouquet) dan dibawa ke rumah Galih.

const SLOTS: [number, number][] = [
  [100, 44],
  [70, 54],
  [130, 54],
  [48, 76],
  [152, 76],
  [82, 84],
  [118, 84],
]
const CARDS = ['Untuk Galih: makasih sudah nunggu aku.', 'Selamat menonton berdua ♥', 'Dari adek kecil, yang juga paling beruntung.']
const BLADE_SPEED = 60 // px per detik, tetap
const CUT_OK = 10 // ±10 px dari garis = tepat
type Step = 'pilih' | 'rangkai' | 'potong' | 'bungkus' | 'kartu' | 'hasil'
const STEPS: Step[] = ['pilih', 'rangkai', 'potong', 'bungkus', 'kartu']

function Filler({ kind }: { kind: string }) {
  if (kind === 'baby')
    return (
      <g>
        {[
          [0, 0],
          [-6, 4],
          [6, 3],
          [-3, -5],
          [4, -6],
          [-8, -2],
          [8, -3],
        ].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={2.6} fill="#fff" stroke="#d8d2c8" strokeWidth={0.8} />
        ))}
      </g>
    )
  return (
    <g>
      {[-30, 0, 30].map((r) => (
        <ellipse key={r} cx={0} cy={-6} rx={4} ry={9} fill="#6fbf62" stroke="#3f8a3a" strokeWidth={1} transform={`rotate(${r})`} />
      ))}
    </g>
  )
}

// Gambar buket (dipakai saat merangkai dan di hasil akhir)
export function BouquetArt({ stems, paper, ribbon, cut = 3, onSlot, sel }: { stems: (string | null)[]; paper?: string; ribbon?: string; cut?: number; onSlot?: (i: number) => void; sel?: number }) {
  const len = 52 - Math.min(cut, 3) * 6
  return (
    <svg viewBox="0 0 200 200" className="bq-art">
      {SLOTS.map(([x, y], i) => (
        <line key={'s' + i} x1={100} y1={150 + len - 40} x2={x} y2={y + 6} stroke="#4f9a4a" strokeWidth={3} />
      ))}
      {SLOTS.map(([x, y], i) => {
        const k = stems[i]
        return (
          <g key={i} onClick={() => onSlot?.(i)} className={'bq-slot' + (onSlot ? ' live' : '') + (sel === i ? ' sel' : '')}>
            <circle cx={x} cy={y} r={17} className="bq-hit" />
            {k === 'baby' || k === 'daun' ? (
              <g transform={`translate(${x} ${y})`}>
                <Filler kind={k} />
              </g>
            ) : k ? (
              <g transform={`translate(${x - 32 * 0.8} ${y - 24 * 0.8}) scale(0.8)`}>{headOf(k as FlowerId)}</g>
            ) : (
              <text x={x} y={y + 5} textAnchor="middle" className="bq-empty">
                +
              </text>
            )}
          </g>
        )
      })}
      {paper && (
        <>
          <path d="M40 92 L100 178 L160 92 L132 104 L100 96 L68 104 Z" fill={paper} stroke="#3b2a4a" strokeWidth={3} strokeLinejoin="round" />
          <path d="M68 104 L100 178 L132 104" fill="none" stroke="rgba(59,42,74,.25)" strokeWidth={2} />
        </>
      )}
      {ribbon && (
        <g transform="translate(100 140)">
          <path d="M0 0 C-18 -14 -26 2 -14 8 Z M0 0 C18 -14 26 2 14 8 Z" fill={ribbon} stroke="#3b2a4a" strokeWidth={2} />
          <path d="M-3 2 L-10 24 M3 2 L10 24" stroke={ribbon} strokeWidth={4} strokeLinecap="round" />
          <circle r={5} fill={ribbon} stroke="#3b2a4a" strokeWidth={2} />
        </g>
      )}
    </svg>
  )
}

export default function Florist({ onDone, onOrder }: { onDone: () => void; onOrder: (stars: number) => void }) {
  // pesanan pelanggan baru ditawarkan setelah buket untuk Galih sudah ada
  const offer = useGame((s) => (s.flower && ordersOpen(s) ? s.orders.melati : null))
  const [order, setOrder] = useState<BouquetOrder | null>(null)
  const current = useGame((s) => s.flower)
  const [step, setStep] = useState<Step>('pilih')
  const [sel, setSel] = useState<FlowerId>(current ?? 'mawar')
  const f = FLOWERS.find((x) => x.id === sel)!
  const [stems, setStems] = useState<(string | null)[]>(Array(7).fill(null))
  const [brush, setBrush] = useState<string>('mawar')
  const [msg, setMsg] = useState('')
  const [scores, setScores] = useState<number[]>([])
  // potong
  const [cuts, setCuts] = useState<number[]>([])
  const [blade, setBlade] = useState(0) // posisi gunting (px dari atas kotak)
  const bladeRef = useRef(0)
  const cutBox = useRef<HTMLDivElement>(null)
  // bungkus
  const [paper, setPaper] = useState(PAPERS[1])
  const [ribbon, setRibbon] = useState(RIBBONS[0])
  // hadiah side quest "Antar Pesanan": pita satin dari Bu Melati
  const ribbons = useGame((g) => g.flags.includes('satin')) ? [...RIBBONS, { id: 'satin', name: 'Satin ✦', color: '#e9b949' }] : RIBBONS
  const [tie, setTie] = useState(0)
  const tying = useRef(false)
  const tieRef = useRef(0)
  const [tied, setTied] = useState(false)
  const [card, setCard] = useState(CARDS[0])

  const say = (m: string) => {
    setMsg(m)
    setTimeout(() => setMsg((x) => (x === m ? '' : x)), 1800)
  }
  const go = (s: Step, score?: number) => {
    if (score != null) setScores((v) => [...v, score])
    setStep(s)
  }

  // gunting naik-turun saat memotong
  useEffect(() => {
    if (step !== 'potong') return
    let raf = 0
    const t0 = gameNow()
    const tick = () => {
      const h = cutBox.current?.clientHeight ?? 200
      const lo = h * 0.12
      const span = h * 0.76
      // gelombang segitiga: naik-turun dengan kecepatan tetap
      const d = (((gameNow() - t0) / 1000) * BLADE_SPEED) % (span * 2)
      const y = lo + (d < span ? d : span * 2 - d)
      bladeRef.current = y
      setBlade(y)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [step, cuts.length])
  // tali pita mengencang selama ditahan
  useEffect(() => {
    if (step !== 'bungkus' || tied) return
    let raf = 0
    let last = gameNow()
    const tick = (now: number) => {
      const dt = (now - last) / 1000
      last = now
      if (tying.current) {
        tieRef.current = Math.min(1, tieRef.current + dt * 0.6)
        setTie(tieRef.current)
        if (tieRef.current >= 1) {
          tying.current = false
          snd.good()
          setTied(true)
          say('simpulnya rapi!')
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [step, tied])

  const place = (i: number) => {
    const n = [...stems]
    n[i] = brush
    setStems(n)
    snd.pop()
  }
  const arranged = () => {
    const main = stems.filter((k) => k === sel).length
    const filler = stems.filter((k) => k === 'baby' || k === 'daun').length
    // aturan = persis teks petunjuk: 7 tempat terisi, minimal 3 bunga utama, sisanya bebas
    const empty = stems.filter((k) => !k).length
    if (empty) return say(`masih ada ${empty} tempat kosong`)
    if (order) {
      if (main < order.count) return say(`pesanan ${order.who}: ${f.name.toLowerCase()}-nya ${order.count} tangkai`)
      if (!stems.includes(order.filler)) return say(`pesanan ${order.who}: tambah 1 ${fillerName(order.filler)}`)
    }
    if (main < 3) return say(`Bu Melati: ${f.name.toLowerCase()}-nya minimal tiga tangkai, ya`)
    void filler
    const others = new Set(stems.filter((k) => k !== sel && k !== 'baby' && k !== 'daun')).size
    snd.good()
    go('potong', others <= 1 ? 3 : 2)
  }
  const snip = () => {
    // dinilai jujur dalam piksel: jarak gunting ke garis putus-putus (tengah kotak)
    const h = cutBox.current?.clientHeight ?? 200
    const off = Math.abs(bladeRef.current - h / 2)
    const g = off <= CUT_OK ? 3 : off <= CUT_OK * 2.2 ? 2 : 1
    const n = [...cuts, g]
    setCuts(n)
    snd.whoosh()
    say(g === 3 ? 'kres! pas di garis' : g === 2 ? 'hampir pas' : 'kepanjangan sedikit…')
    if (n.length === 3) setTimeout(() => go('bungkus', Math.round(n.reduce((a, b) => a + b, 0) / 3)), 600)
  }
  // dilepas sebelum penuh: tidak apa-apa, kemajuannya tetap, tinggal tahan lagi
  const release = () => {
    if (!tying.current) return
    tying.current = false
    if (tie < 1) say('tahan lagi sampai lingkarannya penuh')
  }
  const stars = scores.length ? Math.max(1, Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)) : 3
  const finish = () => {
    useGame.getState().set({ flower: sel, bouquet: { stems: stems as string[], paper: paper.color, ribbon: ribbon.color, card } })
    sfx('fx_chime', 0.4)
    toast(`kamu membawa buket ${f.name.toLowerCase()}. sekarang ke rumah!`, 3200)
    noteBouquet(sel, paper.id)
    if (stars >= 3) setTimeout(() => earn('florist3'), 1200)
    onDone()
  }

  const startOrder = (o: BouquetOrder) => {
    takeOrder('melati')
    setOrder(o)
    setSel(o.flower)
    setBrush(o.flower)
    snd.pickup()
    go('rangkai')
  }
  const wrapped = () => {
    if (!order) return go('kartu', 3)
    if (paper.id !== order.paper) return say(`pesanan ${order.who}: kertasnya ${PAPERS.find((p) => p.id === order.paper)!.name.toLowerCase()}`)
    if (ribbon.id !== order.ribbon) return say(`pesanan ${order.who}: pitanya ${RIBBONS.find((p) => p.id === order.ribbon)!.name.toLowerCase()}`)
    snd.fanfare()
    go('hasil', 3)
  }
  // pesanan pelanggan tidak menimpa buket yang dibawa untuk Galih
  const deliver = () => {
    noteBouquet(sel, paper.id)
    if (stars >= 3) setTimeout(() => earn('florist3'), 1200)
    onOrder(stars)
  }

  const steps = order ? STEPS.filter((s) => s !== 'kartu') : STEPS
  const idx = steps.indexOf(step)
  return (
    <div className="florist">
      <ol className="kit-steps fl-steps">
        {steps.map((s, i) => (
          <li key={s} className={i < idx || step === 'hasil' ? 'ok' : i === idx ? 'now' : ''}>
            {s}
          </li>
        ))}
      </ol>
      {order && step !== 'hasil' && (
        <p className="fl-order">
          <b>Pesanan {order.who}:</b> {bouquetText(order)}
        </p>
      )}

      {step === 'pilih' && (
        <>
          {offer && <OrderCard who={offer.who} text={bouquetText(offer)} onTake={() => startOrder(offer)} icon="flower" />}
          <p className="florist-lead">Pilih bunga utama buketmu. Tiap bunga punya artinya sendiri.</p>
          <div className="florist-grid" role="radiogroup" aria-label="pilih bunga">
            {FLOWERS.map((x) => (
              <button
                key={x.id}
                role="radio"
                aria-checked={sel === x.id}
                className={'florist-card' + (sel === x.id ? ' on' : '')}
                onClick={() => {
                  setSel(x.id)
                  setBrush(x.id)
                  sfx('fx_paper_tap', 0.3)
                }}
              >
                <FlowerIcon id={x.id} />
                <span>{x.name}</span>
              </button>
            ))}
          </div>
          <motion.div key={sel} className="florist-meaning" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
            <b>{f.name}</b> · {f.meaning}
          </motion.div>
          <button className="px-btn primary" onClick={() => (setBrush(sel), go('rangkai'))}>
            rangkai buket ♥
          </button>
        </>
      )}

      {step === 'rangkai' && (
        <div className="fl-row">
          <BouquetArt stems={stems} onSlot={place} />
          <div className="fl-side">
            <p className="fl-rule">
              Isi semua 7 tempat — minimal {order?.count ?? 3} {f.name.toLowerCase()} · {stems.filter(Boolean).length}/7
            </p>
            <p>pilih tangkai, lalu ketuk tempat di buket. sisanya bebas: bunga lain, baby's breath, atau daun</p>
            <div className="fl-palette">
              {[sel, ...FLOWERS.map((x) => x.id).filter((x) => x !== sel), 'baby', 'daun'].map((k) => (
                <button key={k} className={'fl-tool' + (brush === k ? ' on' : '')} data-k={k} onClick={() => setBrush(k)}>
                  {k === 'baby' || k === 'daun' ? (
                    <svg viewBox="-16 -16 32 32">
                      <Filler kind={k} />
                    </svg>
                  ) : (
                    <FlowerIcon id={k as FlowerId} />
                  )}
                  <span>{k === 'baby' ? "baby's breath" : k === 'daun' ? 'daun' : FLOWERS.find((x) => x.id === k)!.name}</span>
                </button>
              ))}
            </div>
            <button className="px-btn primary" onClick={arranged}>
              rangkaian selesai
            </button>
          </div>
        </div>
      )}

      {step === 'potong' && (
        <div className="fl-row">
          <div className="fl-cut" ref={cutBox}>
            <div className="fl-stem" />
            <div className="fl-mark" />
            <div className="fl-blade" style={{ top: blade }}>
              ✂
            </div>
          </div>
          <div className="fl-side">
            <p>rapikan batangnya: potong saat gunting tepat di garis putus-putus (±10 px) · {cuts.length}/3</p>
            <button className="px-btn primary" onPointerDown={snip}>
              potong!
            </button>
          </div>
        </div>
      )}

      {step === 'bungkus' && (
        <div className="fl-row">
          <BouquetArt stems={stems} paper={paper.color} ribbon={tied ? ribbon.color : undefined} />
          <div className="fl-side">
            <div className="kit-chips">
              {PAPERS.map((x) => (
                <button key={x.id} className={'kit-frost' + (paper.id === x.id ? ' on' : '')} onClick={() => setPaper(x)}>
                  <i style={{ background: x.color }} />
                  {x.name}
                </button>
              ))}
            </div>
            <div className="kit-chips">
              {ribbons.map((x) => (
                <button key={x.id} className={'kit-frost' + (ribbon.id === x.id ? ' on' : '')} onClick={() => setRibbon(x)}>
                  <i style={{ background: x.color }} />
                  pita {x.name.toLowerCase()}
                </button>
              ))}
            </div>
            {!tied ? (
              <>
                <svg className="kit-ring" viewBox="0 0 64 64" width="72" height="72" aria-label={`pita ${Math.round(tie * 100)}%`}>
                  <circle cx="32" cy="32" r="26" fill="none" stroke="rgba(62,39,35,.15)" strokeWidth="8" />
                  <circle cx="32" cy="32" r="26" fill="none" stroke={ribbon.color} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${163.4 * tie} 164`} transform="rotate(-90 32 32)" />
                  <text x="32" y="38" textAnchor="middle" fontSize="16">
                    🎀
                  </text>
                </svg>
                <button
                  className="px-btn primary kit-pour-btn"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture?.(e.pointerId)
                    tying.current = true
                  }}
                  onPointerUp={release}
                  onPointerCancel={release}
                >
                  tahan untuk ikat pita
                </button>
              </>
            ) : (
              <button className="px-btn primary" onClick={wrapped}>
                {order ? 'selesaikan pesanan' : 'lanjut tulis kartu'}
              </button>
            )}
          </div>
        </div>
      )}

      {step === 'kartu' && (
        <div className="fl-row">
          <div className="fl-card">
            <small>kartu kecil</small>
            <p>{card}</p>
          </div>
          <div className="fl-side">
            <p>pilih tulisan untuk kartunya, atau tulis sendiri</p>
            <input
              className="fl-cardinput"
              maxLength={80}
              placeholder="tulis pesanmu…"
              value={CARDS.includes(card) ? '' : card}
              onChange={(e) => setCard(e.target.value || CARDS[0])}
              aria-label="tulis pesan kartu sendiri"
            />
            {CARDS.map((c) => (
              <button key={c} className={'fl-cardopt' + (card === c ? ' on' : '')} onClick={() => setCard(c)}>
                {c}
              </button>
            ))}
            <button className="px-btn primary" onClick={() => (snd.fanfare(), go('hasil'))}>
              selipkan kartunya
            </button>
          </div>
        </div>
      )}

      {step === 'hasil' && (
        <div className="fl-row">
          <div className="kit-result">
            <div className="kit-shine" />
            <BouquetArt stems={stems} paper={paper.color} ribbon={ribbon.color} />
          </div>
          <div className="fl-side">
            <StarRating n={stars} />
            <p>
              Bu Melati: {stars >= 3 ? 'cantik sekali! kamu berbakat merangkai.' : stars === 2 ? (order ? `manis! ${order.who} pasti suka.` : 'manis! Galih pasti suka.') : 'yang penting dari hati, kan?'}
            </p>
            <button className="px-btn primary" onClick={order ? deliver : finish}>
              {order ? 'serahkan pesanan ♥' : 'bawa buket ini ♥'}
            </button>
          </div>
        </div>
      )}
      {msg && <div className="kit-msg">{msg}</div>}
    </div>
  )
}
