import { useCozy } from '../cozy'
import { startRide } from './Cozy'
import { CHAPTERS, EVIDENCE, flowerOf, HEART_LINES, PLACES, STORY, TEXT, type ChapterId, type EvidenceId } from '../content'
import { earn } from '../stickers'
import { CH_INFO, cancelChallenge, startChallenge, useCh } from './chState'
import { say, useChapter } from '../dialog'
import { holdFilm, primeFilm } from '../film'
import { stopAmbient } from '../ambient'
import { COUNTDOWN_MS, cue, finaleStep, setShow, useFinale } from '../theater'
import { meow, sfx } from '../sfx'
import { projectorHum, snd } from '../audio'
import { allReels, allSolved, useGame, type ReelId } from '../store'
import { showBanner } from '../banner'
import { toast } from '../toast'
import { burst, lockShake } from './fx'
import type { KitchenResult } from '../apps/Bakery'
import { giveSticker, progress } from '../daily'
import { bouquetText, cakeText, ensureOrders, nextOrder, ordersOpen, type Shop } from '../orders'
import { earnExtra } from '../stickers'
import { destOf, offerDelivery, THANKS as DELIVER_THANKS, wobbleLine } from '../delivery'
import { HEARTS, LEMARI_STAND, spotOf, TOYS, toysGot, type SpotId } from './layout'
import { useLemari } from '../lemari'
import { nav } from './nav'
import { fishSpot } from '../fishdata'
import { festAdd } from '../festival'
import { earnBonus, earnSpecial } from '../econ'
import { isIsle, isleInteract, isleLabel, isleLive, isleMarked } from './isle'
import { harianInteract, harianLabel, harianLive, harianMarked, isHarian } from './harian'
import { enterToko } from './tokoView'

type G = ReturnType<typeof useGame.getState>
/** Toko Roti (Fase 5a) terbuka setelah cerita tamat dan titipan Pak Roti sudah pernah dimulai */
export const rotiShopOpen = (g: G) => g.flags.includes('concluded') && g.errand !== null
const isEvidence = (id: SpotId): id is EvidenceId => EVIDENCE.some((e) => e.id === id)
function pick<T>(a: readonly T[]) {
  return a[Math.floor(Math.random() * a.length)]
}

// Tampilkan kartu judul bab, sekali saja.
export function chapter(id: ChapterId) {
  const g = useGame.getState()
  if (g.flags.includes(id)) return
  g.flag(id)
  useChapter.setState({ id })
}
export const chapterSeen = (id: ChapterId) => useGame.getState().flags.includes(id)
export { CHAPTERS }


// Spot yang bisa diperiksa sekarang (tombol "periksa" muncul).
export function spotLive(id: SpotId, g: G): boolean {
  if (isEvidence(id)) return !g.solved.includes(id)
  if (isIsle(id)) return isleLive(id, g)
  if (isHarian(id)) return harianLive(id, g)
  switch (id) {
    case 'house':
      return allSolved(g.solved) || g.unlocked
    case 'arcade':
    case 'photobooth':
    case 'in-door':
    case 'in-popcorn':
    case 'florist':
      return true
    case 'in-lemari':
      return g.flags.includes('concluded') // lemari = barang ekonomi cozy, terbuka setelah cerita tamat
    case 'mochi':
      return g.mochi === 'lost'
    case 'roti':
    case 'laut':
    case 'kid':
      return true
    case 'in-me':
      return !g.gave
    case 'in-tv':
      return g.gave
    case 'in-cake':
      return g.watched && !g.wished
    case 'in-letter':
      return g.wished && !g.letterRead
    case 'in-laptop':
      return g.letterRead
    case 'bench':
      return g.flags.includes('concluded')
    case 'ride':
      return g.solved.includes('route') && !useCozy.getState().ride
    case 'antar':
      return false // bukan tempat tetap: diserahkan otomatis saat pemain sampai (world/Delivery.tsx)
  }
}

// Tanda ✦ hanya untuk yang penting buat cerita saat ini.
export function spotMarked(id: SpotId, g: G): boolean {
  if (isIsle(id)) return isleMarked(id, g)
  if (isHarian(id)) return harianMarked(id, g)
  switch (id) {
    case 'florist':
      return g.mochi === 'unknown' || g.mochi === 'following' || (g.mochi === 'home' && !g.flower) || (g.mochi === 'home' && g.errand === 'kerang')
    case 'roti':
      return !g.reels.includes('roti') || g.errand === null
    case 'laut':
      return !g.reels.includes('laut') || (g.errand === 'roti' && g.flags.includes('laut'))
    case 'kid':
      return !g.flags.includes('kid')
    case 'house':
      return (allSolved(g.solved) && !!g.flower && allReels(g.reels)) || g.unlocked
    case 'in-tv':
      return g.gave && !g.watched
    case 'in-popcorn':
      return false
    case 'in-lemari':
      return g.flags.includes('concluded') && !g.flags.includes('lemari-seen')
    case 'bench':
      // tanda ✦ sampai ketiga waktu pernah dilihat
      return g.flags.includes('concluded') && ![0, 1, 2].every((k) => g.flags.includes('tod-' + k))
    case 'ride':
      return false
    default:
      return spotLive(id, g)
  }
}

export function spotLabel(id: SpotId): string {
  if (isEvidence(id)) return PLACES[id]
  if (isIsle(id)) return isleLabel(id)
  if (isHarian(id)) return harianLabel(id)
  switch (id) {
    case 'house':
      return useGame.getState().unlocked ? 'masuk · Ruang Nonton' : PLACES[id]
    case 'arcade':
    case 'photobooth':
      return PLACES[id]
    case 'florist':
      return 'ngobrol · Bu Melati'
    case 'mochi':
      return 'bangunkan · Cotton'
    case 'roti':
      return rotiShopOpen(useGame.getState()) ? `masuk · Toko Roti (${(useGame.getState().shop.roti?.stock ?? []).length} roti di etalase)` : 'ngobrol · Pak Roti'
    case 'laut':
      return 'ngobrol · Kakek Laut'
    case 'kid':
      return 'ngobrol · Dek Bintang'
    case 'in-me':
      return 'sapa · Galih'
    case 'in-letter':
      return 'Surat'
    case 'in-cake':
      return 'Kue'
    case 'in-laptop':
      return 'Laptop'
    case 'in-tv':
      return useGame.getState().watched ? 'duduk · nonton lagi' : 'duduk · mulai nonton'
    case 'in-door':
      return 'Keluar'
    case 'in-popcorn':
      return 'ambil · Popcorn'
    case 'in-lemari':
      return 'buka · Lemari'
    case 'bench':
      return 'duduk · pilih waktu'
    case 'ride':
      return 'naik · Motor'
    case 'antar':
      return 'antar pesanan'
  }
}

function fxAt(id: SpotId, y = 0.8) {
  const s = spotOf(id)
  burst(s.at[0], y, s.at[1])
}

// popcorn yang meletup di gerobak (dibaca animasi di Interior)
export const popcorn = { t: -99, n: 0 }

export function interact(id: SpotId) {
  const g = useGame.getState()
  if (isEvidence(id)) {
    if (g.solved.includes(id)) {
      const ev = EVIDENCE.find((e) => e.id === id)!
      toast(`sudah terpecahkan: angka ${ev.digit}`)
      return
    }
    // tiket: sobekan sudah dikejar → tinggal gosok nodanya di panel singkat
    if (id === 'ticket' && g.flags.includes('ch-ticket')) {
      sfx('fx_paper_tap')
      g.open(id)
      return
    }
    if (useCh.getState().busy) return
    const on = useCh.getState().id
    if (on === id) return toast(`${CH_INFO[on].title}: ${useCh.getState().got}/${CH_INFO[on].total} ${CH_INFO[on].unit}`)
    if (on) cancelChallenge(true)
    sfx('fx_paper_tap')
    startChallenge(id)
    return
  }
  if (isIsle(id)) return isleInteract(id)
  if (isHarian(id)) return harianInteract(id)
  switch (id) {
    case 'house':
      if (g.unlocked) {
        sfx('fx_page_flip', 0.5)
        g.go('interior')
      } else if (!allSolved(g.solved)) {
        lockShake.t = performance.now()
        snd.locked()
        say([['narrator', TEXT.doorLocked(g.solved.length)]])
      }
      else if (!g.flower || !allReels(g.reels)) {
        sfx('fx_paper_tap')
        g.flag('door-note')
        const missing: string[] = []
        if (!allReels(g.reels)) missing.push(`${3 - g.reels.length} gulungan film lagi`)
        if (!g.flower) missing.push('titipanku di Toko Bunga Bu Melati, seberang jembatan')
        say(STORY.doorMissing(missing))
      } else {
        sfx('fx_paper_tap')
        g.go('lock')
      }
      return
    case 'bench':
      sfx('fx_pop', 0.4)
      useCozy.setState({ picker: true })
      return
    case 'ride':
      startRide()
      return
    case 'arcade':
    case 'photobooth':
      sfx('fx_pop', 0.5)
      g.show(id)
      return
    case 'florist':
      if (g.mochi === 'unknown') {
        say(STORY.floristFirst, () => {
          const s = useGame.getState()
          s.set({ mochi: 'lost' })
          s.flag('oyen')
          chapter('ch2')
        })
      } else if (g.mochi === 'lost') say(STORY.floristWaiting)
      else if (g.mochi === 'following') {
        say(STORY.floristThanks, () => {
          useGame.getState().set({ mochi: 'home' })
          fxAt('florist', 1)
          chapter('ch3')
          setTimeout(() => useGame.getState().show('florist'), 900)
        })
      } else if (g.errand === 'kerang') {
        say(STORY.errandMelati, () => {
          const s = useGame.getState()
          s.set({ errand: 'done', ...(s.bouquet ? { bouquet: { ...s.bouquet, ribbon: '#e9b949' } } : {}) })
          s.flag('satin')
          s.addTreat(2)
          snd.fanfare()
          fxAt('florist', 1)
          earn('courier')
        })
      } else if (!g.flower) g.show('florist')
      else if (ordersOpen(g)) {
        ensureOrders()
        const o = useGame.getState().orders.melati!
        say([['melati', `Ada pesanan dari ${o.who}: ${bouquetText(o)}. Mau bantu rangkai?`]], () => useGame.getState().show('florist'))
      }
      else say(STORY.floristAgain, () => useGame.getState().show('florist'))
      return
    case 'mochi':
      if (g.mochi !== 'lost') return
      if (toysGot(g.flags) < TOYS.length) {
        say(STORY.cottonSleepy(toysGot(g.flags)))
        return
      }
      fxAt('mochi', 0.5)
      meow(1.4)
      say(STORY.mochiFound, () => {
        useGame.getState().set({ mochi: 'following' })
        gainReel('cotton')
      })
      return
    case 'roti':
      // side quest: setelah gulungan didapat, Pak Roti titip roti hangat
      if (g.reels.includes('roti') && g.errand === null) {
        say(STORY.errandStart, () => {
          useGame.getState().set({ errand: 'roti' })
          snd.pickup()
        })
        return
      }
      // Fase 5a cozy v2: setelah tamat, Pak Roti titip tokonya tiap sore → adegan 3D Toko Roti (fade sama dengan
      // Toko Bunga). Pesanan khusus kue tetap lewat dapur Bakery.tsx (tombol di buku toko, halaman Pesanan khusus).
      if (rotiShopOpen(g)) {
        sfx('fx_pop', 0.4)
        enterToko(null, 'roti')
        return
      }
      if (g.reels.includes('roti') && ordersOpen(g)) {
        ensureOrders()
        const o = useGame.getState().orders.roti!
        say([['roti', `Pas sekali! ${o.who} pesan ${cakeText(o)}. Dapurnya siap, masak bebas juga boleh.`]], () => useGame.getState().show('bakery'))
        return
      }
      say(g.reels.includes('roti') ? STORY.rotiFree : g.flags.includes('roti') ? STORY.rotiAgain : STORY.rotiFirst, () => {
        useGame.getState().flag('roti')
        useGame.getState().show('bakery')
      })
      return
    case 'laut':
      // titipan roti baru diterima setelah Kakek pernah berkenalan (dialog pertamanya tidak terlewat)
      if (g.errand === 'roti' && g.flags.includes('laut')) {
        say(STORY.errandLaut, () => {
          useGame.getState().set({ errand: 'kerang' })
          snd.pickup()
        })
        return
      }
      say(g.reels.includes('laut') ? (g.flags.includes('night') ? STORY.lautNight : STORY.lautFree) : g.flags.includes('laut') ? STORY.lautAgain : STORY.lautFirst, () => {
        useGame.getState().flag('laut')
        fishSpot.at = 'laut'
        useGame.getState().show('fishing')
      })
      return
    case 'kid':
      if (!g.flags.includes('kid')) say(STORY.kidFirst, () => useGame.getState().flag('kid'))
      else say([['bintang', pick(STORY.kidAgain)]])
      return
    case 'in-me': {
      const f = flowerOf(g.flower)
      if (g.gave) return chatMe()
      say(STORY.meGreet(f?.name ?? 'bunga', f?.reply ?? 'Makasih udah datang.', g.bouquet?.card), () => {
        useGame.getState().set({ gave: true })
        fxAt('in-me', 1.2)
      })
      return
    }
    case 'in-tv':
      if (!g.gave) return toast('sapa Galih dulu, ya')
      startShow()
      return
    case 'in-lemari':
      openLemari()
      return
    case 'in-popcorn': {
      popcorn.t = performance.now() / 1000
      popcorn.n++
      snd.pop()
      setTimeout(() => snd.pop(), 140)
      setTimeout(() => snd.pop(), 300)
      fxAt('in-popcorn', 1.4)
      toast(STORY.popcornLines[(popcorn.n - 1) % STORY.popcornLines.length], 2400)
      return
    }
    case 'in-door':
      sfx('fx_page_flip', 0.5)
      g.go('world')
      return
    case 'in-cake':
      if (!g.watched) return toast('filmnya dulu, ya')
      g.show('wish')
      return
    case 'in-letter':
      if (!g.wished) return toast('tiup lilinnya dulu, ya')
      sfx('fx_paper_tap')
      g.show('letter')
      return
    case 'in-laptop':
      if (!g.letterRead) return toast(g.wished ? 'baca suratnya dulu, ya' : 'nanti dulu, ya')
      sfx('fx_pop', 0.5)
      g.go('desktop')
      return
  }
}

// Gulungan film didapat: spanduk + fanfare.
export function gainReel(r: ReelId) {
  const g = useGame.getState()
  if (g.reels.includes(r)) return
  g.addReel(r)
  const n = useGame.getState().reels.length
  snd.fanfare()
  cue('reel', 2800)
  showBanner('Gulungan Film', n >= 3 ? 'lengkap 3/3! proyektornya siap' : `${n}/3 ditemukan`, '◉')
}

// Selesai mini game: lanjutkan cerita pemberi gulungan.
export function finishBakery(r: KitchenResult) {
  const g = useGame.getState()
  g.show(null)
  // stiker dapur
  const recipes = g.stats.recipes.includes(r.recipe) ? g.stats.recipes : [...g.stats.recipes, r.recipe]
  const kind = r.frost ? `${r.recipe}:${r.frost}` : ''
  g.stat({ recipes, ...(kind && !g.stats.cakes.includes(kind) ? { cakes: [...g.stats.cakes, kind] } : {}) })
  progress('kue')
  if (r.recipe === 'bolu' && r.stars >= 3) setTimeout(() => earn('chef3'), 600)
  if (recipes.length >= 3) setTimeout(() => earn('chefAll'), 900)
  if (r.order) return finishOrder('roti', r.stars)
  if (g.reels.includes('roti')) {
    setTimeout(() => toast(STORY.rotiServed(r.stars)), 300)
    return
  }
  if (r.recipe === 'bolu') g.set({ cake: r.design })
  setTimeout(() => say(STORY.rotiDone(r.stars), () => gainReel('roti')), 500)
}
// Buket jadi (untuk Galih maupun pelanggan): catat variasi bunga + kertas
export function noteBouquet(flower: string, paper: string) {
  const g = useGame.getState()
  const k = `${flower}:${paper}`
  if (!g.stats.bouquets.includes(k)) g.stat({ bouquets: [...g.stats.bouquets, k] })
  progress('buket')
}
// Pesanan pelanggan selesai: hadiah, lalu pesanan baru langsung dibacakan.
const THANKS = ['Wah, persis seperti yang dipesan!', 'Cepat sekali! Pelanggannya pasti senang.', 'Cantiknya… langsung aku antar, ya.', 'Terima kasih! Tokoku jadi ramai berkat kamu.']
export function finishOrder(shop: Shop, stars: number) {
  useGame.getState().show(null)
  // pesanan khusus: 25-40 ✿, ikut batas jualan (PLAN 2b); hanya yang pertama per toko per hari dibayar penuh
  const pay = earnSpecial(shop === 'roti' ? 'roti' : 'bunga', stars)
  festAdd('pesanan')
  const done = useGame.getState().orders[shop]
  nextOrder(shop)
  const { orders } = useGame.getState()
  // tiap pesanan ke-5 ada bonus stiker
  const bonus = orders.total % 5 === 0 ? giveSticker('harian', 0, `pesanan-${orders.seed}-${orders.total}`) || null : null
  if (orders.total >= 5) earnExtra('order5')
  if (orders.total >= 25) earnExtra('order25')
  snd.fanfare()
  fxAt(shop === 'roti' ? 'roti' : 'florist', 1)
  progress('pesanan')
  const next = shop === 'roti' ? cakeText(orders.roti!) : bouquetText(orders.melati!)
  const who = orders[shop]!.who
  setTimeout(
    () =>
      say([
        [shop, pick(THANKS)],
        ['narrator', `${pay ? `Kamu dapat ${pay} kelopak ✿${bonus ? ` dan ${bonus}` : ''}.` : bonus ? `Kamu dapat ${bonus}.` : 'Pelanggannya senang sekali, +1 cap toko.'} (${orders.total} pesanan selesai)`],
        [shop, `Eh, ada pesanan baru dari ${who}: ${next}. Mampir lagi kalau sempat, ya!`],
      ], () => {
        // C3: boleh diantar sendiri (opsional). Hadiah di atas sudah final, tidak bergantung pada antaran.
        if (done && !offerDelivery({ who: done.who, kind: shop === 'roti' ? 'kue' : 'buket', stars })) toast(`pesanan untuk ${done.who} dibawa Pak Pos ya, kamu masih membawa antaran lain`, 2800)
      }),
    500,
  )
}

// C3: pesanan sampai di tangan penerima (dipanggil world/Delivery.tsx saat pemain tiba)
export function finishDelivery(peak: number) {
  const g = useGame.getState()
  const d = g.delivery
  if (!d) return
  const n = g.delivered + 1
  useGame.setState({ delivery: null, delivered: n })
  festAdd('antar')
  const pay = earnBonus(10)
  snd.fanfare()
  const [x, z] = destOf(d.who)
  burst(x, 1, z)
  if (n >= 5) earnExtra('antar5')
  say([
    ['narrator', DELIVER_THANKS[d.who] ?? `${d.who} senang sekali menerima pesanannya!`],
    ['narrator', `${wobbleLine(d.kind, peak)}${pay ? ` · +${pay} ✿` : ''} (${n} kali mengantar sendiri)`],
  ])
}
export function giveToPost() {
  const d = useGame.getState().delivery
  if (!d) return
  useGame.setState({ delivery: null })
  toast(`pesanan untuk ${d.who} dititipkan ke Pak Pos. tetap sampai, tetap senang ♥`, 2800)
}
export function finishFishing() {
  const g = useGame.getState()
  g.show(null)
  if (g.reels.includes('laut')) return
  setTimeout(() => say(STORY.lautDone, () => {
    gainReel('laut')
    earn('goldfish')
  }), 500)
}

// Duduk di sofa: lampu meredup, proyektor menyala, hitung mundur, lalu film diputar.
// primeFilm harus jalan langsung di ketukan (aturan audio iOS), lalu dijeda sampai film mulai.
export function startShow() {
  primeFilm()
  void holdFilm()
  stopAmbient()
  setShow('seated') // Stage mendudukkan pemain di sofa
  projectorHum(true)
  snd.whoosh()
  setTimeout(() => setShow('countdown'), 1600)
  // bip 3-2-1 mengikuti pita hitung mundur di layar
  ;[0, 1000, 2000].forEach((ms, i) => setTimeout(() => snd.beep(i === 2), 1600 + ms))
  setTimeout(() => {
    projectorHum(false)
    useGame.getState().go('film')
    setShow('idle')
  }, 1600 + COUNTDOWN_MS)
}

// Ngobrol lagi dengan Galih setelah bunganya diberikan.
export function chatMe() {
  toast(`Galih: ${pick(STORY.meLater)}`)
}

// hati harian (misi) setelah 8 hati cerita habis: hanya menghitung misi
export function collectDailyHeart(i: number) {
  progress('hati')
  snd.pickup()
  snd.sparkle()
  burst(HEARTS[i][0], 0.8, HEARTS[i][1])
}
export function collectHeart(i: number) {
  const g = useGame.getState()
  if (g.hearts.includes(i)) return
  g.collect(i)
  progress('hati')
  snd.pickup()
  snd.sparkle()
  burst(HEARTS[i][0], 0.8, HEARTS[i][1])
  toast(HEART_LINES[i] ?? '♥', 3800)
  if (useGame.getState().hearts.length === HEARTS.length) {
    setTimeout(() => say(STORY.allHearts), 1500)
    earn('hearts')
  }
}

// Finale setelah surat ditutup: lampu padam, layar tergulung, kembang api & lagu ulang tahun,
// ucapan dari Galih, kembang api hati, lalu kartu "kasus ditutup".
let finaleTimers: ReturnType<typeof setTimeout>[] = []
const later = (ms: number, fn: () => void) => finaleTimers.push(setTimeout(fn, ms))
export function startFinale() {
  const g = useGame.getState()
  if (useFinale.getState().step !== 'off') return
  g.show(null)
  stopAmbient()
  snd.door()
  finaleStep('dim')
  later(2400, () =>
    say(STORY.finaleDark, () => {
      finaleStep('reveal')
      snd.whoosh()
      later(600, () => snd.sparkle())
      later(3800, () => {
        finaleStep('show')
        const dur = snd.birthday(0.48)
        later(dur * 1000 + 1200, () => {
          finaleStep('talk')
          say(STORY.finaleWish, () => {
            finaleStep('outro')
            later(900, () => snd.fanfare())
            later(4200, () => endFinale())
          })
        })
      })
    }),
  )
}
export function endFinale() {
  finaleTimers.forEach(clearTimeout)
  finaleTimers = []
  // baru dianggap selesai di sini: kalau halaman dimuat ulang di tengah finale, finale diulang
  useGame.getState().flag('concluded')
  setTimeout(() => earn('finale'), 2500)
  // kembang api tetap menyala di balik layar penutup; dimatikan saat kembali ke rumah
  if (useFinale.getState().step !== 'outro') finaleStep('outro')
  useGame.getState().go('conclusion')
}

// Fase 5b: lemari Putri. Canvas UTAMA (bukan Canvas kedua): Putri dipindah ke depan lemari menghadap kamera,
// CameraRig (Stage.tsx) mendekat ke Putri selama useLemari.on. Tidak ada adegan/tekstur/render target baru.
export function openLemari() {
  const g = useGame.getState()
  if (!g.flags.includes('concluded') || useLemari.getState().on) return
  nav.pos.set(LEMARI_STAND[0], 0, LEMARI_STAND[1])
  nav.target = null
  nav.path = []
  nav.heading = 0
  if (!g.flags.includes('lemari-seen')) g.flag('lemari-seen')
  sfx('fx_page_flip', 0.5)
  useLemari.setState({ on: true, pick: '' })
}
export function closeLemari() {
  if (!useLemari.getState().on) return
  useLemari.setState({ on: false, pick: '' })
  sfx('fx_pop', 0.4)
}
