import { say } from '../dialog'
import { useGame, ISLE0, KITE0, FEST0 } from '../store'
import { toast } from '../toast'
import { snd } from '../audio'
import { sfx } from '../sfx'
import { earnExtra } from '../stickers'
import { earnBonus } from '../econ'
import { fishSpot } from '../fishdata'
import { usePhotoMode } from '../photo'
import { festAdd, festApi, festHeldThisWeek, festOpen, festReady, FEST_NEED, useFest } from '../festival'
import { daytime } from './daytime'
import { burst } from './fx'
import { LIGHTHOUSE, LOOKOUT, spotOf, type SpotId } from './layout'
import { nav } from './nav'

// Interaksi Fase 4: Pulau Cemara (warga, kolam, serangga, bangku bukit, bingkai foto),
// layang-layang Dek Bintang (C7) dan lapak lentera festival (C6). Tidak menyentuh cerita.

export const ISLE_SPOTS = ['rimba', 'kolam', 'serangga', 'bukit', 'bingkai', 'layang', 'festival'] as const
export type IsleSpot = (typeof ISLE_SPOTS)[number]
export const isIsle = (id: SpotId): id is IsleSpot => (ISLE_SPOTS as readonly string[]).includes(id)

type G = ReturnType<typeof useGame.getState>
const isle = (g: G) => g.isle ?? ISLE0

const RIMBA_FIRST: [ 'rimba', string ][] = [
  ['rimba', 'Eh, ada tamu! Selamat datang di Pulau Cemara. Aku Rimba, yang jaga mercusuar kecil itu.'],
  ['rimba', 'Di sini sepi, tapi enak. Ada kolam ikan, bangku di bukit, dan serangga yang ganti-ganti tiap waktu.'],
  ['rimba', 'Santai saja, ya. Pulau ini tidak ke mana-mana.'],
]
const RIMBA_LINES = [
  'Capung suka kolam waktu siang. Kupu biru muncul sore. Kunang-kunang? Tunggu malam di tepi hutan.',
  'Kalau duduk di bangku bukit, kamu bisa lihat pulau batu di utara. Dulu mercusuar ini di sana, lho.',
  'Ikan di kolam itu malu-malu. Mas Koki Pita cuma keluar kalau kamu sabar.',
  'Bunyi cemara kena angin itu seperti laut kecil. Coba diam sebentar.',
  'Bingkai kayu di dekat jalan itu kubuat sendiri. Pas buat foto mercusuar.',
  'Lampu mercusuar ini tidak pernah padam. Jadi kalau kamu pulang malam, tidak bakal tersesat.',
]

// kegiatan pulau mengisi lentera festival paling banyak sekali per sesi (supaya tidak jadi "grinding")
const once = new Set<string>()
const festOnce = (k: 'cemara' | 'serangga') => {
  if (once.has(k)) return
  once.add(k)
  festAdd(k)
}

function checkCemaraSticker() {
  const s = isle(useGame.getState())
  if (s.rimba > 0 && s.sat > 0) earnExtra('cemara')
}

export function isleLive(id: IsleSpot, g: G): boolean {
  switch (id) {
    case 'layang':
      return g.flags.includes('kid') // setelah menyapa Dek Bintang
    case 'festival':
      return festOpen(g) // lapak lentera hanya ada setelah tamat
    default:
      return true
  }
}

export function isleMarked(id: IsleSpot, g: G): boolean {
  switch (id) {
    case 'rimba':
      return isle(g).rimba === 0
    case 'layang':
      return g.flags.includes('kid') && (g.kite ?? KITE0).plays === 0
    case 'festival':
      return festReady(g) && !useFest.getState().on
    default:
      return false
  }
}

export type BugId = 'capung' | 'kupu' | 'kunang'
export const BUGS: Record<BugId, { name: string; when: string; line: string }> = {
  capung: { name: 'Capung', when: 'siang', line: 'capung hijau melayang di atas kolam, sayapnya berkilau ✦' },
  kupu: { name: 'Kupu Biru', when: 'sore', line: 'kupu-kupu biru hinggap di bunga liar, pelan sekali 🦋' },
  kunang: { name: 'Kunang-kunang', when: 'malam', line: 'kunang-kunang menyala satu per satu di antara cemara ✧' },
}
/** serangga yang sedang keluar (ikut waktu di desa) */
export const bugNow = (): BugId => (daytime.v < 0.5 ? 'capung' : daytime.v < 1.45 ? 'kupu' : 'kunang')

export function isleLabel(id: IsleSpot): string {
  const g = useGame.getState()
  switch (id) {
    case 'rimba':
      return 'ngobrol · Kak Rimba'
    case 'kolam':
      return 'mancing · Kolam Cemara'
    case 'serangga':
      return `amati · ${BUGS[bugNow()].name}`
    case 'bukit':
      return nav.sit ? 'duduk · menikmati laut' : 'duduk · bangku bukit'
    case 'bingkai':
      return 'foto · bingkai mercusuar'
    case 'layang':
      return 'main · layang-layang'
    case 'festival': {
      if (useFest.getState().on) return 'festival · sedang berlangsung'
      if (festReady(g)) return 'mulai · Festival Lentera'
      const f = g.fest ?? FEST0
      return festHeldThisWeek(g) ? 'lapak lentera · sampai minggu depan' : `lapak lentera · ${f.fill}/${FEST_NEED}`
    }
  }
}

export function isleInteract(id: IsleSpot) {
  const g = useGame.getState()
  switch (id) {
    case 'rimba': {
      const s = isle(g)
      const lines: [ 'rimba', string ][] = s.rimba === 0 ? RIMBA_FIRST : [['rimba', RIMBA_LINES[(s.rimba - 1) % RIMBA_LINES.length]]]
      say(lines, () => {
        const cur = isle(useGame.getState())
        useGame.setState({ isle: { ...cur, rimba: cur.rimba + 1 } })
        if (cur.rimba === 0) {
          snd.sparkle()
          setTimeout(() => toast('Kak Rimba: kalau sudah duduk di bangku bukit, kamu resmi warga Pulau Cemara!', 3200), 400)
        }
        checkCemaraSticker()
      })
      return
    }
    case 'kolam':
      sfx('fx_pop', 0.4)
      fishSpot.at = 'kolam'
      g.show('fishing')
      return
    case 'serangga': {
      const b = bugNow()
      const s = isle(g)
      toast(BUGS[b].line, 3200)
      const at = spotOf('serangga').at
      burst(at[0], 1, at[1])
      if (!s.bugs.includes(b)) {
        const bugs = [...s.bugs, b]
        useGame.setState({ isle: { ...s, bugs } })
        const pay = earnBonus(10)
        snd.sparkle()
        setTimeout(() => toast(`catatan serangga baru: ${BUGS[b].name} (${bugs.length}/3)${pay ? ` · +${pay} ✿` : ''}`, 2800), 3300)
        if (bugs.length >= 3) setTimeout(() => earnExtra('serangga'), 6200)
        else {
          const left = (Object.keys(BUGS) as BugId[]).filter((k) => !bugs.includes(k)).map((k) => `${BUGS[k].name} (${BUGS[k].when})`)
          setTimeout(() => toast(`belum terlihat: ${left.join(', ')}`, 2800), 6300)
        }
      }
      festOnce('serangga')
      return
    }
    case 'bukit': {
      // duduk di bangku menghadap laut utara; berdiri lagi begitu bergerak
      nav.pos.set(LOOKOUT[0], 0, LOOKOUT[1] + 0.32)
      nav.heading = Math.PI
      nav.camSnap = 0
      nav.target = null
      nav.path = []
      nav.sit = true
      const s = isle(g)
      useGame.setState({ isle: { ...s, sat: s.sat + 1 } })
      if (s.sat === 0) {
        const pay = earnBonus(10)
        setTimeout(() => toast(`pertama kali duduk di bangku bukit${pay ? ` · +${pay} ✿` : ''}`, 2600), 2800)
      }
      toast(daytime.v > 1.45 ? 'lampu mercusuar berputar pelan di atas laut malam ☾' : 'angin laut, bunyi cemara, dan pulau batu di kejauhan…', 2800)
      checkCemaraSticker()
      festOnce('cemara')
      return
    }
    case 'bingkai': {
      // kamera diputar menghadap mercusuar, lalu mode foto dibuka
      const dx = LIGHTHOUSE[0] - nav.pos.x
      const dz = LIGHTHOUSE[1] - nav.pos.z
      nav.camSnap = Math.atan2(-dx, -dz)
      nav.heading = Math.atan2(dx, dz)
      sfx('fx_pop', 0.4)
      setTimeout(() => usePhotoMode.setState({ on: true }), 350)
      return
    }
    case 'layang':
      sfx('fx_pop', 0.4)
      g.show('kite')
      return
    case 'festival':
      if (useFest.getState().on) return toast('festivalnya sedang berlangsung · lepas lentera dari panel di atas ♥', 2600)
      if (festReady(g)) return festApi.start()
      if (festHeldThisWeek(g)) return toast('festival minggu ini sudah selesai. lenteranya disimpan untuk minggu depan 🏮', 3000)
      return toast(`lentera desa ${(g.fest ?? FEST0).fill}/${FEST_NEED} · menyala dari pesanan, ikan, petak umpet, foto, antaran, layangan & Pulau Cemara`, 3600)
  }
}
