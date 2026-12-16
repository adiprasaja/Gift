import { useEffect } from 'react'
import { motion } from 'motion/react'
import { catDo, closeCatMenu, useCatMenu } from '../catmenu'
import { cozyApi } from '../cozy'
import { useGame } from '../store'
import { useDialog } from '../dialog'
import { BOND_GIFTS, giftOpen, type WearId } from '../bond'
import { catOwnedWear, catWear, itemOf } from '../lemari'

const INFO = {
  choco: { name: 'Choco', sub: 'kucing oren, teman jalanmu', play: 'lempar bola', color: '#e08a2e' },
  cotton: { name: 'Cotton', sub: 'kucing putih, si pemalu', play: 'main benang', color: '#8a8fa3' },
}
const MOOD = ['masih malu-malu', 'mulai kenal', 'suka sama kamu', 'akrab', 'sayang banget', 'sahabat sejati ♥']

// Menu interaksi saat kucing diketuk dari dekat.
export default function CatMenu() {
  const cat = useCatMenu((s) => s.cat)
  const busy = useCatMenu((s) => s.busy)
  const bond = useGame((s) => (cat ? s.bond[cat] : 0))
  const treats = useGame((s) => s.treats)
  const max = useGame((s) => s.bondMax)
  const wear = useGame((s) => (cat ? s.wear[cat] : null))
  const lemari = useGame((s) => s.lemari)
  const phase = useGame((s) => s.phase)
  // pindah adegan: menu ditutup
  useEffect(() => closeCatMenu(), [phase])
  const talk = useDialog((s) => s.lines.length > 0)
  // petak umpet (Fase 2 C2): setelah Cotton pulang, hanya di desa
  const hideOpen = useGame((s) => s.mochi === 'home' && s.phase === 'world')
  if (!cat || talk) return null
  const i = INFO[cat]
  const lvl = Math.floor(bond)
  const accs = BOND_GIFTS.filter((g) => g.cat === cat && g.kind === 'acc')
  // SATU aksesori per kucing: hadiah bond & aksesori leher lemari berbagi slot yang sama
  const put = (id: WearId | null) => catWear(cat, id)
  const bought = catOwnedWear(lemari)
  return (
    <motion.div className="cat-menu" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} role="dialog" aria-label={`main dengan ${i.name}`}>
      <div className="cm-head">
        <b style={{ color: i.color }}>{i.name}</b>
        <span className="cm-bond" aria-label={`kedekatan ${lvl} dari 5`}>
          {[0, 1, 2, 3, 4].map((k) => (
            <i key={k} className={k < lvl ? 'on' : k < bond ? 'half' : ''}>
              ♥
            </i>
          ))}
        </span>
        <small>{MOOD[Math.min(5, lvl)]}</small>
        <button className="cm-x" onClick={closeCatMenu} aria-label="tutup">
          ×
        </button>
      </div>
      <div className="cm-acts">
        <button disabled={busy} onClick={() => catDo(cat, 'pet')}>
          elus
        </button>
        <button disabled={busy} onClick={() => catDo(cat, 'treat')} data-n={treats}>
          camilan <em>{treats}</em>
        </button>
        <button disabled={busy} onClick={() => catDo(cat, 'play')}>
          {i.play}
        </button>
        <button disabled={busy || bond < 2} onClick={() => catDo(cat, 'jump')} title={bond < 2 ? 'butuh kedekatan 2♥' : ''}>
          {bond < 2 ? '🔒 ' : ''}lompat!
        </button>
        <button disabled={busy || bond < 4} onClick={() => catDo(cat, 'roll')} title={bond < 4 ? 'butuh kedekatan 4♥' : ''}>
          {bond < 4 ? '🔒 ' : ''}guling!
        </button>
        {lemari.salmon > 0 && (
          <button disabled={busy} onClick={() => catDo(cat, 'salmon')}>
            salmon <em>{lemari.salmon}</em>
          </button>
        )}
        {hideOpen && (
          <button
            disabled={busy}
            onClick={() => {
              closeCatMenu()
              cozyApi.startHide()
            }}
          >
            petak umpet
          </button>
        )}
      </div>
      <div className="cm-wear" role="group" aria-label={`aksesori ${i.name}`}>
        {accs.map((g) => {
          const open = giftOpen(g, max)
          const on = wear === g.id
          return (
            <button key={g.id} className={on ? 'on' : ''} disabled={!open} aria-pressed={on} onClick={() => put(on ? null : (g.id as WearId))}>
              {open ? g.name : `🔒 bond ${g.lvl}♥`}
            </button>
          )
        })}
        {bought.map((w) => {
          const on = wear === w
          return (
            <button key={w} className={on ? 'on' : ''} aria-pressed={on} onClick={() => put(on ? null : w)}>
              {itemOf(`kucing:${w}`)?.name}
            </button>
          )
        })}
      </div>
    </motion.div>
  )
}
