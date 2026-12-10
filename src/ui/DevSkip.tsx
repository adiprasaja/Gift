// ─── TOMBOL SKIP KHUSUS DEV ───────────────────────────────────────────────
// Melewati apa pun yang sedang aktif (dialog, puzzle, mini game, film, langkah cerita).
// Untuk menghapus: hapus file ini + baris `<DevSkip />` dan import-nya di App.tsx
// (dan blok `.dev-skip` di akhir index.css). Atau set DEV_SKIP = false.
import { useState } from 'react'
import { CODE, EVIDENCE, STORY } from '../content'
import { useDialog, nextLine, say } from '../dialog'
import { useGame } from '../store'
import { cancelChallenge, useCh } from '../world/chState'
import { earn } from '../stickers'
import { startAmbient } from '../ambient'
import { finaleStep, useFinale, useTheater } from '../theater'
import { endFinale, finishBakery, finishFishing, gainReel, startFinale, startShow } from '../world/actions'

// Hanya muncul dengan ?debug=<kunci> di URL + kata sandi (sekali per sesi), dan tidak ikut build produksi.
const DEBUG_KEY = 'desa26'
const DEBUG_PASS = '2611galih'
function debugAllowed() {
  if (!import.meta.env.DEV) return false
  if (new URLSearchParams(location.search).get('debug') !== DEBUG_KEY) return false
  if (sessionStorage.getItem('gift-debug') === '1') return true
  const ok = window.prompt('kata sandi debug') === DEBUG_PASS
  if (ok) sessionStorage.setItem('gift-debug', '1')
  return ok
}
export const DEV_SKIP = debugAllowed()

type G = ReturnType<typeof useGame.getState>

// Apa yang akan dilewati, sekaligus aksinya. null = tidak ada yang bisa dilewati.
function plan(g: G): [string, () => void] | null {
  if (useDialog.getState().lines.length) return ['dialog', skipDialog]
  if (useFinale.getState().step !== 'off' && g.phase === 'interior') return ['finale', endFinale]
  const ch = useCh.getState().id
  if (ch && g.phase === 'world')
    return [
      'tantangan',
      () => {
        cancelChallenge(true)
        useGame.setState({ active: ch })
        useGame.getState().solve()
      },
    ]
  switch (g.phase) {
    case 'start':
    case 'end':
      return ['judul', () => g.go('intro')]
    case 'intro':
      return ['prolog', () => g.go('world')]
    case 'puzzle':
      return ['puzzle', () => g.solve()]
    case 'solved':
      return ['kartu angka', () => g.back()]
    case 'lock':
      return ['gembok', () => [...CODE].forEach((d, i) => g.setDigit(i, Number(d)))]
    case 'film':
      return [
        'film',
        () => {
          startAmbient()
          g.set({ watched: true })
          g.go('interior')
        },
      ]
    case 'conclusion':
      return [
        'penutup',
        () => {
          finaleStep('off')
          startAmbient()
          g.go('interior')
        },
      ]
    case 'desktop':
    case 'archive':
      return ['ke rumah', () => g.go('interior')]
  }
  if (g.overlay) return overlay(g)
  if (g.phase === 'world') return world(g)
  if (g.phase === 'interior') return interior(g)
  return null
}

function skipDialog() {
  // jalankan sampai baris terakhir supaya callback cerita (done) tetap terpanggil
  for (let k = 0; k < 60 && useDialog.getState().lines.length; k++) nextLine()
}

function overlay(g: G): [string, () => void] {
  switch (g.overlay) {
    case 'florist':
      return [
        'toko bunga',
        () => {
          g.set({ flower: g.flower ?? 'mawar', bouquet: g.bouquet ?? { stems: ['mawar', 'baby', 'mawar', 'daun', 'mawar', 'baby', 'mawar'], paper: '#ffe1ea', ribbon: '#e63950', card: 'Selamat ulang tahun!' } })
          g.show(null)
          if (!g.flags.includes('ticket')) {
            g.flag('ticket')
            setTimeout(() => say(STORY.floristTicket), 300)
          }
        },
      ]
    case 'bakery':
      return ['dapur', () => finishBakery({ recipe: 'bolu', stars: 3, design: { frost: '#ffc4d6', tops: [] } })]
    case 'fishing':
      return [
        'mancing',
        () => {
          g.addTreat(1)
          finishFishing()
        },
      ]
    case 'wish':
      return [
        'tiup lilin',
        () => {
          useGame.setState({ wished: true, overlay: null })
          setTimeout(() => say(STORY.afterWish), 300)
        },
      ]
    case 'letter':
      return [
        'surat',
        () => {
          useGame.setState({ letterRead: true, overlay: null })
          if (!g.flags.includes('concluded')) startFinale()
        },
      ]
    default:
      return ['tutup', () => g.show(null)]
  }
}

// Satu langkah cerita di desa, urut seperti questText di App.tsx.
function world(g: G): [string, () => void] | null {
  if (g.mochi === 'unknown' || g.mochi === 'lost')
    return [
      'bangunkan Cotton',
      () => {
        g.flag('oyen')
        for (const t of ['yarn', 'fish', 'feather']) g.flag('toy-' + t)
        g.set({ mochi: 'following' })
        gainReel('cotton')
      },
    ]
  if (g.mochi === 'following') return ['kabari Bu Melati', () => g.set({ mochi: 'home' })]
  if (!g.reels.includes('roti')) return ['dapur', () => g.show('bakery')]
  if (!g.reels.includes('laut')) return ['mancing', () => g.show('fishing')]
  const next = EVIDENCE.find((e) => !g.solved.includes(e.id))
  if (next) return [`puzzle ${next.id}`, () => g.open(next.id)]
  if (!g.flower) return ['toko bunga', () => g.show('florist')]
  // side quest yang sedang berjalan: langsung selesaikan
  if (g.errand === 'roti' || g.errand === 'kerang')
    return [
      'antar pesanan',
      () => {
        g.set({ errand: 'done' })
        g.flag('satin')
        g.addTreat(2)
        earn('courier')
      },
    ]
  if (!g.unlocked) return ['ke gembok', () => g.go('lock')]
  return ['masuk rumah', () => g.go('interior')]
}

function interior(g: G): [string, () => void] | null {
  if (!g.gave) return ['sapa Galih', () => g.set({ gave: true })]
  if (!g.watched) return useTheater.getState().stage === 'idle' ? ['nonton', () => startShow()] : null
  if (!g.wished) return ['tiup lilin', () => g.show('wish')]
  if (!g.letterRead) return ['surat', () => g.show('letter')]
  return ['laptop', () => g.go('desktop')]
}

export default function DevSkip() {
  // render ulang saat state game/dialog berubah supaya labelnya selalu benar
  useGame()
  useDialog()
  useTheater()
  useFinale()
  const [, bump] = useState(0)
  if (!DEV_SKIP) return null
  const p = plan(useGame.getState())
  if (!p) return null
  return (
    <button
      className="dev-skip"
      title="skip (khusus dev)"
      onClick={(e) => {
        e.stopPropagation()
        p[1]()
        bump((n) => n + 1)
      }}
    >
      ⏭ <span>{p[0]}</span>
    </button>
  )
}
